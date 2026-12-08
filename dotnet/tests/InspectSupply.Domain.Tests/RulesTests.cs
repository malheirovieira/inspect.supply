using InspectSupply.Domain.Common;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Domain.Tests;

public class MoneyAndQuantityTests
{
    [Theory]
    [InlineData("1.234,56", 123456L)]
    [InlineData("1234,56", 123456L)]
    [InlineData("1234.56", 123456L)]
    [InlineData("R$ 500", 50000L)]
    [InlineData("500", 50000L)]
    [InlineData("1.234", 123400L)]
    [InlineData("12.5", 1250L)]
    [InlineData("0,01", 1L)]
    public void Parse_money(string raw, long cents) => Assert.Equal(cents, Money.Parse(raw));

    [Theory]
    [InlineData("")]
    [InlineData("abc")]
    [InlineData("1,234")]
    [InlineData("12.34.5")]
    [InlineData("2000000000")]
    public void Parse_money_invalid(string raw) => Assert.Null(Money.Parse(raw));

    [Fact]
    public void Format_money()
    {
        Assert.Equal("1.234,56", Money.Format(123456));
        Assert.Equal("R$ 0,05", Money.Format(5, currency: true));
    }

    [Theory]
    [InlineData("1", 1000L)]
    [InlineData("1,5", 1500L)]
    [InlineData("1.5", 1500L)]
    [InlineData("1.250,75", 1250750L)]
    [InlineData("0,001", 1L)]
    public void Parse_quantity(string raw, long milli) => Assert.Equal(milli, Items.ParseQuantity(raw));

    [Theory]
    [InlineData("0")]
    [InlineData("")]
    [InlineData("1,2345")]
    [InlineData("-1")]
    public void Parse_quantity_invalid(string raw) => Assert.Null(Items.ParseQuantity(raw));

    [Fact]
    public void Format_quantity_and_line_total()
    {
        Assert.Equal("1,5", Items.FormatQuantity(1500));
        Assert.Equal("2", Items.FormatQuantity(2000));
        Assert.Equal("1.250", Items.FormatQuantity(1_250_000));
        Assert.Equal(1875, Items.LineTotal(1500, 1250)); // 1,5 × R$ 12,50
        Assert.Equal(3, Items.LineTotal(333, 10)); // arredonda ao centavo
        Assert.Equal(3875, Items.RequisitionTotal([(1500, 1250), (1000, 2000)]));
    }
}

public class ItemValidationTests
{
    private static ItemInput Valid(string quantity = "2", string needDate = "2026-11-10") =>
        new(Guid.NewGuid().ToString(), quantity, "12,50", needDate, "", "Marca X", "Galpão 2", "Manutenção da linha");

    [Fact]
    public void Item_valido()
    {
        var r = Items.Validate(Valid(), "2026-11-04", "UN");
        Assert.True(r.Ok);
        Assert.Equal(2000, r.Data!.QuantityMilli);
        Assert.Equal(1250, r.Data.UnitPriceCents);
        Assert.Null(r.Data.Equipment);
    }

    [Fact]
    public void Item_invalido()
    {
        var r = Items.Validate(Valid(quantity: "1,5", needDate: "2026-11-01") with { BrandModel = "", ProductId = "x" }, "2026-11-04", "UN");
        Assert.False(r.Ok);
        Assert.Contains("product", r.Errors.Keys);
        Assert.Contains("inteiro", r.Errors["quantity"]);
        Assert.Contains("passado", r.Errors["needDate"]);
        Assert.Contains("brandModel", r.Errors.Keys);
    }

    [Fact] public void Kg_aceita_fracao() => Assert.True(Items.Validate(Valid(quantity: "1,5"), "2026-11-04", "KG").Ok);

    [Fact]
    public void Foto()
    {
        Assert.Null(Items.ValidatePhoto("image/png", 100));
        Assert.NotNull(Items.ValidatePhoto("image/gif", 100));
        Assert.NotNull(Items.ValidatePhoto("image/png", 6 * 1024 * 1024));
        Assert.Equal("image/png", Items.SniffImageType([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
        Assert.Equal("image/jpeg", Items.SniffImageType([0xff, 0xd8, 0xff, 0xe0]));
        Assert.Null(Items.SniffImageType("GIF89a"u8.ToArray()));
    }
}

public class AccessTests
{
    private static readonly Guid U1 = Guid.NewGuid(), U2 = Guid.NewGuid(), D1 = Guid.NewGuid(), D2 = Guid.NewGuid(), Me = Guid.NewGuid(), Other = Guid.NewGuid();

    private static Membership Member(bool canRequest = true, bool canCreate = true, bool viewSector = false, bool manager = false, bool buy = false, bool diretoria = false, bool receive = false) =>
        new([new UnitMembership(U1, canRequest, buy, receive, diretoria)], [new DepartmentMembership(D1, canCreate, viewSector, manager)]);

    [Fact]
    public void Opcoes_de_abertura()
    {
        var options = Access.RequestOptions(Member(),
            [new UnitOption(U1, "Engebag", "ENG", true), new UnitOption(U2, "Bag Cleaner", "BAG", true)],
            [new DepartmentOption(D1, "Manutenção", true, [U1, U2]), new DepartmentOption(D2, "TI", true, [U1])]);
        var only = Assert.Single(options);
        Assert.Equal(U1, only.Unit.Id);
        Assert.Equal(D1, Assert.Single(only.Departments).Id);
    }

    [Fact]
    public void Pode_pedir_em()
    {
        Assert.True(Access.CanRequestIn(Member(), U1, D1, [U1]));
        Assert.False(Access.CanRequestIn(Member(), U1, D1, [U2]));
        Assert.False(Access.CanRequestIn(Member(canCreate: false), U1, D1, [U1]));
    }

    [Fact]
    public void Visao()
    {
        var plain = Access.ViewScopes(Me, Roles.Requester, Member());
        Assert.True(Access.CanView(Me, Status.Rascunho, D1, U1, plain));
        Assert.False(Access.CanView(Other, Status.EmAprovacao, D1, U1, plain));

        var sector = Access.ViewScopes(Me, Roles.Requester, Member(viewSector: true));
        Assert.True(Access.CanView(Other, Status.EmAprovacao, D1, U1, sector));
        Assert.False(Access.CanView(Other, Status.Rascunho, D1, U1, sector));

        // Comprador vê a empresa inteira em qualquer etapa (pedido de 08/12/2026), menos o rascunho
        // alheio e as outras empresas.
        var buyer = Access.ViewScopes(Me, Roles.Buyer, Member(buy: true));
        Assert.True(Access.CanView(Other, Status.AguardandoCompra, D2, U1, buyer));
        Assert.True(Access.CanView(Other, Status.EmAprovacao, D2, U1, buyer));
        Assert.True(Access.CanView(Other, Status.Recusada, D2, U1, buyer));
        Assert.False(Access.CanView(Other, Status.Rascunho, D2, U1, buyer));
        Assert.False(Access.CanView(Other, Status.EmAprovacao, D2, U2, buyer));
        // Quem só recebe vê a partir da compra aprovada.
        var receiver = Access.ViewScopes(Me, Roles.Requester, Member(receive: true));
        Assert.True(Access.CanView(Other, Status.Comprada, D2, U1, receiver));
        Assert.False(Access.CanView(Other, Status.EmAprovacao, D2, U1, receiver));
        Assert.False(Access.CanView(Other, Status.Recusada, D2, U1, receiver));

        // Diretoria vê a empresa inteira (todos os setores), menos o rascunho alheio.
        var diretoria = Access.ViewScopes(Me, Roles.Requester, Member(diretoria: true));
        Assert.True(Access.CanView(Other, Status.EmAprovacao, D2, U1, diretoria));
        Assert.False(Access.CanView(Other, Status.Rascunho, D2, U1, diretoria));
        Assert.False(Access.CanView(Other, Status.EmAprovacao, D2, U2, diretoria));

        var admin = Access.ViewScopes(Me, Roles.Admin, Member());
        Assert.True(Access.CanView(Other, Status.Devolvida, D2, U2, admin));
        Assert.True(Access.CanView(Other, Status.Rascunho, D2, U2, admin));   // vê tudo (decisão de 03/12/2026)
    }

    [Fact]
    public void Aguarda_minha_aprovacao()
    {
        var gestor = Member(manager: true);
        Assert.True(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Gestor, Other, D1, U1, Me, gestor));
        Assert.False(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Gestor, Me, D1, U1, Me, gestor));
        Assert.False(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Diretor, Other, D1, U1, Me, gestor));
        Assert.False(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Gestor, Other, D2, U1, Me, gestor));

        // Diretoria: qualquer setor da empresa, menos se já aprovou como gestor nesta rodada.
        var diretoria = Member(diretoria: true);
        Assert.True(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Diretor, Other, D2, U1, Me, diretoria));
        Assert.False(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Diretor, Other, D2, U2, Me, diretoria));
        Assert.False(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Gestor, Other, D1, U1, Me, diretoria));
        Assert.False(Access.AwaitsMyApproval(Status.EmAprovacao, Stage.Diretor, Other, D1, U1, Me, Member(manager: true, diretoria: true), managerApproverId: Me));
    }

    [Fact]
    public void Botoes_do_comprador()
    {
        Assert.Equal([BuyerAction.Comprar, BuyerAction.Devolver, BuyerAction.Cancelar], Purchase.BuyerActionsFor(Status.AguardandoCompra, U1, Member(buy: true)));
        Assert.Empty(Purchase.BuyerActionsFor(Status.AguardandoCompra, U1, Member()));
        Assert.Equal([BuyerAction.AlterarPrevisao], Purchase.BuyerActions(Status.Comprada, anyReceived: true));
        Assert.Equal([BuyerAction.AlterarPrevisao, BuyerAction.Reabrir], Purchase.BuyerActions(Status.Comprada, anyReceived: false));
    }
}

public class PurchaseValidationTests
{
    private static readonly Guid I1 = Guid.NewGuid(), I2 = Guid.NewGuid();

    [Fact]
    public void Compra_valida_soma_os_itens()
    {
        var (data, errors) = Purchase.Validate(new PurchaseInput("2026-11-04", "2026-11-10", new Dictionary<Guid, string> { [I1] = "10,00", [I2] = "2,50" }),
            [(I1, 2000), (I2, 1500)], "2026-11-04");
        Assert.Empty(errors);
        Assert.Equal(2000 + 375, data!.Total);
    }

    [Fact]
    public void Compra_invalida()
    {
        var (data, errors) = Purchase.Validate(new PurchaseInput("2026-11-05", "2026-11-01", new Dictionary<Guid, string> { [I1] = "0" }), [(I1, 1000), (I2, 1000)], "2026-11-04");
        Assert.Null(data);
        Assert.Contains("purchaseDate", errors.Keys);
        Assert.Contains("forecastDate", errors.Keys);
        Assert.Contains($"price:{I1}", errors.Keys);
        Assert.Contains($"price:{I2}", errors.Keys);
    }

    [Fact]
    public void Previsao_antes_da_compra()
    {
        var (_, errors) = Purchase.Validate(new PurchaseInput("2026-11-04", "2026-11-04", new Dictionary<Guid, string> { [I1] = "1" }), [(I1, 1000)], "2026-11-04");
        Assert.Empty(errors);
        var (_, late) = Purchase.Validate(new PurchaseInput("2026-11-03", "2026-11-04", new Dictionary<Guid, string> { [I1] = "1" }), [(I1, 1000)], "2026-11-05");
        Assert.Contains("passado", late["forecastDate"]);
    }
}

public class ReceiptTests
{
    private static readonly Guid I1 = Guid.NewGuid(), I2 = Guid.NewGuid();

    [Fact]
    public void Status_pelo_recebido_de_cada_item()
    {
        Assert.Equal(Status.Comprada, Receipt.StatusFor([new(I1, 1000, 0), new(I2, 1000, 0)]));
        Assert.Equal(Status.RecebidaParcial, Receipt.StatusFor([new(I1, 1000, 1000), new(I2, 1000, 0)]));
        // Concluída só com TODO item completo, não pela soma geral.
        Assert.Equal(Status.RecebidaParcial, Receipt.StatusFor([new(I1, 1000, 3000), new(I2, 1000, 0)]));
        Assert.Equal(Status.Concluida, Receipt.StatusFor([new(I1, 1000, 1000), new(I2, 1000, 1500)]));
    }

    [Fact]
    public void Aplica_lancamentos_e_avisa_excesso()
    {
        var (items, over, error) = Receipt.ApplyEntries([new(I1, 1000, 0), new(I2, 1000, 0)], [new(I1, 1500)]);
        Assert.Null(error);
        Assert.Equal(1500, items![0].Received);
        Assert.Equal([I1], over);
        Assert.NotNull(Receipt.ApplyEntries([new(I1, 1000, 0)], [new(Guid.NewGuid(), 1)]).Error);
        Assert.NotNull(Receipt.ApplyEntries([new(I1, 1000, 0)], []).Error);
    }

    [Fact]
    public void Valida_formulario()
    {
        var items = new List<(Guid, string)> { (I1, "UN"), (I2, "KG") };
        var ok = Receipt.Validate(new ReceiptInput("2026-11-04", new Dictionary<Guid, string> { [I1] = "2", [I2] = "" }), items, "2026-11-04", "2026-11-01");
        Assert.Equal("2026-11-04", ok.ReceivedOn);
        Assert.Single(ok.Entries);

        var bad = Receipt.Validate(new ReceiptInput("2026-10-30", new Dictionary<Guid, string> { [I1] = "1,5" }), items, "2026-11-04", "2026-11-01");
        Assert.Null(bad.ReceivedOn);
        Assert.Contains("antes da compra", bad.Errors["receivedOn"]);
        Assert.Contains("inteiro", bad.Errors[$"qty:{I1}"]);

        var empty = Receipt.Validate(new ReceiptInput("2026-11-04", new Dictionary<Guid, string>()), items, "2026-11-04", null);
        Assert.Contains("form", empty.Errors.Keys);
    }

    [Fact]
    public void Ultimo_recebimento_desfazivel()
    {
        var r1 = new ReceiptRecord(Guid.NewGuid(), Receipt.KindRecebimento, null, DateTimeOffset.Parse("2026-11-01T10:00:00Z"));
        var r2 = new ReceiptRecord(Guid.NewGuid(), Receipt.KindRecebimento, null, DateTimeOffset.Parse("2026-11-02T10:00:00Z"));
        var undo2 = new ReceiptRecord(Guid.NewGuid(), Receipt.KindEstorno, r2.Id, DateTimeOffset.Parse("2026-11-03T10:00:00Z"));
        Assert.Equal(r2.Id, Receipt.LastUndoable([r1, r2])!.Id);
        Assert.Equal(r1.Id, Receipt.LastUndoable([r1, r2, undo2])!.Id);
        Assert.Null(Receipt.LastUndoable([]));
    }

    [Fact]
    public void Receber_tudo() =>
        Assert.Equal([new ReceiptEntry(I2, 600)], Receipt.RemainingEntries([new(I1, 1000, 1000), new(I2, 1000, 400)]));
}

public class NumberNotifyCnpjTests
{
    [Fact]
    public void Numero_da_requisicao()
    {
        Assert.Equal("ENG-0001/26", RequisitionNumber.Build("ENG", 1, 2026));
        Assert.Equal("BAG-1234/30", RequisitionNumber.Build("BAG", 1234, 2030));
        Assert.Throws<ArgumentException>(() => RequisitionNumber.Build("e", 1, 2026));
        Assert.Equal("ENGE", RequisitionNumber.NormalizePrefix(" enge "));
        Assert.Equal("ACAO", RequisitionNumber.NormalizePrefix("Ação"));
        Assert.Null(RequisitionNumber.NormalizePrefix("A"));
    }

    [Fact]
    public void Publicos_do_aviso()
    {
        Assert.Equal([Audience.Managers], Notify.Audiences(Status.EmAprovacao, Stage.Gestor, Status.Rascunho));
        Assert.Equal([Audience.Directors], Notify.Audiences(Status.EmAprovacao, Stage.Diretor, Status.Rascunho));
        Assert.Equal([Audience.Buyers], Notify.Audiences(Status.AguardandoCompra, null, Status.Rascunho));
        Assert.Equal([Audience.Buyers, Audience.Requester], Notify.Audiences(Status.AguardandoCompra, null, Status.EmAprovacao));
        Assert.Equal([Audience.Receivers, Audience.Requester], Notify.Audiences(Status.Comprada, null, Status.AguardandoCompra));
        Assert.Empty(Notify.Audiences(Status.Rascunho, null, null));
        Assert.Equal("ENG-0001/26: aguardando aprovação do gestor", Notify.Text("ENG-0001/26", Status.EmAprovacao, Stage.Gestor, false).Title);
        Assert.Equal("ENG-0001/26: previsão alterada", Notify.Text("ENG-0001/26", Status.Comprada, null, true).Title);
        // Gestor aprovou (Em aprovação → Em aprovação): avisa a Diretoria, não é previsão alterada.
        Assert.Equal("ENG-0001/26: aguardando aprovação da Diretoria", Notify.Text("ENG-0001/26", Status.EmAprovacao, Stage.Diretor, true).Title);
        Assert.Equal([Audience.Directors], Notify.Audiences(Status.EmAprovacao, Stage.Diretor, Status.EmAprovacao));
        // Recusada (08/12/2026): o solicitante; se foi a Diretoria, também o gestor que aprovou.
        Assert.Equal([Audience.Requester], Notify.Audiences(Status.Recusada, Stage.Gestor, Status.EmAprovacao));
        Assert.Equal([Audience.Requester, Audience.Managers], Notify.Audiences(Status.Recusada, Stage.Diretor, Status.EmAprovacao));
        Assert.Equal("ENG-0001/26: recusada", Notify.Text("ENG-0001/26", Status.Recusada, Stage.Diretor, false).Title);
    }

    [Fact]
    public void Cnpj()
    {
        Assert.True(Common.Cnpj.IsValid("11.222.333/0001-81"));
        Assert.False(Common.Cnpj.IsValid("11.222.333/0001-82"));
        Assert.False(Common.Cnpj.IsValid("00000000000000"));
        Assert.Equal("11.222.333/0001-81", Common.Cnpj.Format("11222333000181"));
    }

    [Fact]
    public void Datas()
    {
        Assert.True(Dates.IsIsoDate("2026-02-28"));
        Assert.False(Dates.IsIsoDate("2026-02-30"));
        Assert.Equal("20/11/2026", Dates.Br("2026-11-20"));
        Assert.Equal("2026-11-27", Dates.TodayIso(DateTimeOffset.Parse("2026-11-28T02:00:00Z"))); // 23h em São Paulo
    }
}
