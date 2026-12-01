using InspectSupply.Domain.Requisicoes;
using A = InspectSupply.Domain.Requisicoes.LifecycleAction;

namespace InspectSupply.Domain.Tests;

// Porte de tests/unit/requisicoesLifecycle.test.ts.
public class LifecycleTests
{
    private static readonly Limits Limits = new(50_000, 1_000_000); // R$ 500 e R$ 10.000
    private static readonly LifecycleContext Ctx = new("2026-11-04", Limits);
    private static readonly RequesterRole Plain = new(false, false);

    private static readonly Guid Ana = Guid.NewGuid(), Gil = Guid.NewGuid(), Dora = Guid.NewGuid(), Caio = Guid.NewGuid();
    private const string Reason = "Fornecedor sem estoque";

    private static RequisitionState Req(string status = Status.Rascunho, string? stage = null, Guid? requester = null, RequesterRole? role = null,
        bool sectorHasManager = true, int itemCount = 2, long estimated = 200_000, long? approved = null, bool anyReceived = false) =>
        new(status, stage, requester ?? Ana, role ?? Plain, sectorHasManager, itemCount, estimated, approved, anyReceived);

    private static readonly Actor Requester = new(Ana, CanCreate: true);
    private static readonly Actor Manager = new(Gil, CanCreate: true, IsManager: true);
    private static readonly Actor Director = new(Dora, CanCreate: true, IsDirector: true);
    private static readonly Actor Buyer = new(Caio, CanCreate: true, CanBuy: true, CanReceive: true);

    private static Decision Next(RequisitionState r, Actor a, LifecycleAction action)
    {
        var d = Lifecycle.Decide(r, a, action, Ctx);
        Assert.True(d.Ok, d.Error);
        return d;
    }

    private static string Error(RequisitionState r, Actor a, LifecycleAction action)
    {
        var d = Lifecycle.Decide(r, a, action, Ctx);
        Assert.False(d.Ok, $"deveria bloquear, foi para {d.NextStatus}");
        return d.Error!;
    }

    // ---- Faixa de aprovação ----

    [Fact]
    public void Ate_o_limite_do_comprador_vai_direto_para_Compras()
    {
        Assert.Equal(Route.Comprador, Lifecycle.ApprovalRoute(50_000, Limits, Plain, true));
        Assert.Equal(Route.Comprador, Lifecycle.ApprovalRoute(1, Limits, Plain, true));
    }

    [Fact]
    public void Acima_do_comprador_e_ate_o_gestor_o_gestor()
    {
        Assert.Equal(Route.Gestor, Lifecycle.ApprovalRoute(50_001, Limits, Plain, true));
        Assert.Equal(Route.Gestor, Lifecycle.ApprovalRoute(1_000_000, Limits, Plain, true));
    }

    [Fact] public void Acima_do_gestor_so_o_diretor() => Assert.Equal(Route.Diretor, Lifecycle.ApprovalRoute(1_000_001, Limits, Plain, true));

    [Fact]
    public void Gestor_que_pede_vai_ao_diretor()
    {
        var role = new RequesterRole(true, false);
        Assert.Equal(Route.Diretor, Lifecycle.ApprovalRoute(60_000, Limits, role, true));
        Assert.Equal(Route.Comprador, Lifecycle.ApprovalRoute(40_000, Limits, role, true));
    }

    [Fact] public void Diretor_que_pede_vai_ao_comprador() => Assert.Equal(Route.Comprador, Lifecycle.ApprovalRoute(99_000_000, Limits, new RequesterRole(false, true), true));
    [Fact] public void Setor_sem_gestor_vai_ao_diretor() => Assert.Equal(Route.Diretor, Lifecycle.ApprovalRoute(60_000, Limits, Plain, false));

    [Fact]
    public void Limites_validos()
    {
        Assert.True(Lifecycle.ValidLimits(Limits));
        Assert.True(Lifecycle.ValidLimits(new Limits(0, 0)));
        Assert.False(Lifecycle.ValidLimits(new Limits(2_000, 1_000)));
        Assert.False(Lifecycle.ValidLimits(new Limits(-1, 10)));
    }

    // ---- Envio ----

    [Fact]
    public void Rascunho_na_faixa_do_gestor_vai_para_o_gestor()
    {
        var d = Next(Req(), Requester, new A.Enviar());
        Assert.Equal((Status.EmAprovacao, Stage.Gestor), (d.NextStatus, d.NextStage));
    }

    [Fact]
    public void Na_faixa_do_comprador_vai_para_Aguardando_compra()
    {
        var d = Next(Req(estimated: 30_000), Requester, new A.Enviar());
        Assert.Equal((Status.AguardandoCompra, (string?)null), (d.NextStatus, d.NextStage));
    }

    [Fact]
    public void Devolvida_reenviada_recalcula_a_faixa()
    {
        var d = Next(Req(Status.Devolvida, estimated: 2_000_000), Requester, new A.Enviar());
        Assert.Equal((Status.EmAprovacao, Stage.Diretor), (d.NextStatus, d.NextStage));
    }

    [Fact]
    public void Envio_bloqueado()
    {
        Assert.Contains("ao menos um item", Error(Req(itemCount: 0), Requester, new A.Enviar()));
        Assert.Contains("maior que zero", Error(Req(estimated: 0), Requester, new A.Enviar()));
        Assert.Contains("Só quem criou", Error(Req(), Manager, new A.Enviar()));
        Assert.Contains("Só quem criou", Error(Req(), Requester with { CanCreate = false }, new A.Enviar()));
        Assert.Contains("rascunho", Error(Req(Status.EmAprovacao, Stage.Gestor), Requester, new A.Enviar()));
    }

    // ---- Aprovação ----

    private static RequisitionState WaitingManager => Req(Status.EmAprovacao, Stage.Gestor);
    private static RequisitionState WaitingDirector => Req(Status.EmAprovacao, Stage.Diretor);

    [Fact]
    public void Cada_etapa_aprovada_por_quem_deve()
    {
        Assert.Equal(Status.AguardandoCompra, Next(WaitingManager, Manager, new A.Aprovar()).NextStatus);
        Assert.Equal(Status.AguardandoCompra, Next(WaitingDirector, Director, new A.Aprovar()).NextStatus);
        Assert.Contains("gestor do setor", Error(WaitingManager, Director, new A.Aprovar()));
        Assert.Contains("diretor", Error(WaitingDirector, Manager, new A.Aprovar()));
        Assert.Contains("gestor do setor", Error(WaitingManager, Buyer, new A.Aprovar()));
    }

    [Fact] public void Ninguem_aprova_o_proprio_pedido() => Assert.Contains("próprio pedido", Error(WaitingManager, Requester with { IsManager = true }, new A.Aprovar()));

    [Fact]
    public void Reprovar_devolve_e_exige_motivo()
    {
        var d = Next(WaitingManager, Manager, new A.Reprovar(Reason));
        Assert.Equal((Status.Devolvida, (string?)null), (d.NextStatus, d.NextStage));
        Assert.Contains("motivo", Error(WaitingManager, Manager, new A.Reprovar("  não ")));
        Assert.Contains("aguardando aprovação", Error(Req(Status.AguardandoCompra), Manager, new A.Aprovar()));
    }

    // ---- Compra ----

    private static RequisitionState Waiting => Req(Status.AguardandoCompra, approved: 200_000);
    private static A.Comprar Buy(long total, string purchase = "2026-11-04", string forecast = "2026-11-20") => new(purchase, forecast, total);

    [Fact]
    public void Compra_dentro_do_aprovado()
    {
        var d = Next(Waiting, Buyer, Buy(200_000));
        Assert.Equal(Status.Comprada, d.NextStatus);
        Assert.Contains("20/11/2026", d.Event);
        Assert.Contains("R$ 2.000,00", d.Event);
    }

    [Fact]
    public void Compra_bloqueada()
    {
        Assert.Contains("permissão para comprar", Error(Waiting, Requester, Buy(200_000)));
        Assert.Contains("passado", Error(Waiting, Buyer, Buy(200_000, forecast: "2026-11-03")));
        Assert.Contains("data da compra", Error(Waiting, Buyer, Buy(200_000, purchase: "2026-11-05")));
        Assert.Contains("valor da compra", Error(Waiting, Buyer, Buy(0)));
    }

    [Fact]
    public void Acima_do_aprovado_volta_para_aprovacao()
    {
        var gestor = Next(Waiting, Buyer, Buy(250_000));
        Assert.Equal((Status.EmAprovacao, Stage.Gestor, true), (gestor.NextStatus, gestor.NextStage, gestor.Reapproval));
        var diretor = Next(Waiting, Buyer, Buy(1_500_000));
        Assert.Equal((Status.EmAprovacao, Stage.Diretor, true), (diretor.NextStatus, diretor.NextStage, diretor.Reapproval));
    }

    [Fact]
    public void Acima_do_aprovado_na_faixa_do_comprador_segue() =>
        Assert.Equal(Status.Comprada, Next(Req(Status.AguardandoCompra, estimated: 30_000), Buyer, Buy(45_000)).NextStatus);

    [Fact]
    public void Pedido_de_diretor_nao_volta_para_aprovacao() =>
        Assert.Equal(Status.Comprada, Next(Req(Status.AguardandoCompra, role: new RequesterRole(false, true), approved: 5_000_000), Buyer, Buy(9_000_000)).NextStatus);

    [Fact]
    public void Comprador_compra_o_proprio_pedido_na_alcada() =>
        Assert.Equal(Status.Comprada, Next(Req(Status.AguardandoCompra, requester: Caio, estimated: 40_000), Buyer, Buy(40_000)).NextStatus);

    // ---- Devolver, cancelar, previsão, reabrir ----

    [Fact]
    public void Devolver_e_cancelar()
    {
        Assert.Equal(Status.Devolvida, Next(Req(Status.AguardandoCompra), Buyer, new A.Devolver(Reason)).NextStatus);
        Assert.Contains("aguardando compra", Error(Req(Status.Comprada), Buyer, new A.Devolver(Reason)));
        Assert.Equal(Status.Cancelada, Next(Req(Status.EmAprovacao, Stage.Gestor), Buyer, new A.Cancelar(Reason)).NextStatus);
        Assert.Equal(Status.Cancelada, Next(Req(Status.AguardandoCompra), Buyer, new A.Cancelar(Reason)).NextStatus);
        Assert.Contains("cancelada", Error(Req(Status.Comprada), Buyer, new A.Cancelar(Reason)));
        Assert.Contains("permissão", Error(Req(Status.AguardandoCompra), Requester, new A.Cancelar(Reason)));
        Assert.Contains("motivo", Error(Req(Status.AguardandoCompra), Buyer, new A.Cancelar("")));
    }

    [Fact]
    public void Altera_previsao_mantendo_status()
    {
        var action = new A.AlterarPrevisao("2026-12-01", Reason);
        Assert.Equal(Status.Comprada, Next(Req(Status.Comprada), Buyer, action).NextStatus);
        Assert.Equal(Status.RecebidaParcial, Next(Req(Status.RecebidaParcial), Buyer, action).NextStatus);
        Assert.Contains("passado", Error(Req(Status.Comprada), Buyer, action with { ForecastDate = "2026-11-01" }));
    }

    [Fact]
    public void Reabrir()
    {
        Assert.Equal(Status.AguardandoCompra, Next(Req(Status.Comprada), Buyer, new A.Reabrir(Reason)).NextStatus);
        Assert.Contains("desfaça os recebimentos", Error(Req(Status.RecebidaParcial, anyReceived: true), Buyer, new A.Reabrir(Reason)));
        Assert.Contains("desfaça os recebimentos", Error(Req(Status.Comprada, anyReceived: true), Buyer, new A.Reabrir(Reason)));
        var cancelled = Next(Req(Status.Cancelada), Buyer, new A.Reabrir(Reason));
        Assert.Equal((Status.EmAprovacao, Stage.Gestor), (cancelled.NextStatus, cancelled.NextStage));
        Assert.Equal(Status.AguardandoCompra, Next(Req(Status.Cancelada, estimated: 10_000), Buyer, new A.Reabrir(Reason)).NextStatus);
        Assert.Contains("comprada ou cancelada", Error(Req(Status.Concluida, anyReceived: true), Buyer, new A.Reabrir(Reason)));
    }

    // ---- Recebimento ----

    [Fact]
    public void Receber_e_desfazer()
    {
        Assert.Equal(Status.RecebidaParcial, Next(Req(Status.Comprada), Buyer, new A.Receber(Status.RecebidaParcial)).NextStatus);
        Assert.Equal(Status.Concluida, Next(Req(Status.RecebidaParcial), Buyer, new A.Receber(Status.Concluida)).NextStatus);
        Assert.Contains("permissão", Error(Req(Status.Comprada), Requester, new A.Receber(Status.Concluida)));
        Assert.Contains("comprada", Error(Req(Status.AguardandoCompra), Buyer, new A.Receber(Status.Concluida)));
        Assert.Contains("ao menos um item", Error(Req(Status.Comprada), Buyer, new A.Receber(Status.Comprada)));
        Assert.Equal(Status.Comprada, Next(Req(Status.Concluida), Buyer, new A.DesfazerRecebimento(Reason, Status.Comprada)).NextStatus);
        Assert.Contains("motivo", Error(Req(Status.Concluida), Buyer, new A.DesfazerRecebimento("x", Status.Comprada)));
    }

    // ---- Edição ----

    [Fact]
    public void So_o_dono_edita_e_exclui()
    {
        Assert.True(Lifecycle.CanEdit(Status.Rascunho, Ana, Ana));
        Assert.True(Lifecycle.CanEdit(Status.Devolvida, Ana, Ana));
        Assert.False(Lifecycle.CanEdit(Status.EmAprovacao, Ana, Ana));
        Assert.False(Lifecycle.CanEdit(Status.Rascunho, Ana, Gil));
        Assert.True(Lifecycle.CanDelete(Status.Rascunho, Ana, Ana));
        Assert.False(Lifecycle.CanDelete(Status.Devolvida, Ana, Ana));
    }

    [Fact] public void Todo_status_tem_rotulo() => Assert.All(Status.All, s => Assert.NotEqual(s, Status.Label(s)));
}
