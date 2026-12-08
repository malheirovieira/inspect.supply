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
        bool sectorHasManager = true, int itemCount = 2, long estimated = 200_000, long? approved = null, bool anyReceived = false, long? purchase = null) =>
        new(status, stage, requester ?? Ana, role ?? Plain, sectorHasManager, itemCount, estimated, approved, anyReceived, purchase);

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

    // ---- Envio: gestor do setor e depois Diretoria (decisão de 04/12/2026) ----

    private static readonly RequesterRole AsManager = new(true, false), AsDirector = new(false, true);

    [Fact]
    public void Primeira_etapa_do_envio()
    {
        Assert.Equal(Route.Gestor, Lifecycle.SubmissionRoute(Plain, sectorHasManager: true));
        Assert.Equal(Route.Diretor, Lifecycle.SubmissionRoute(AsManager, sectorHasManager: true));   // gestor não aprova o próprio pedido
        Assert.Equal(Route.Diretor, Lifecycle.SubmissionRoute(Plain, sectorHasManager: false));      // setor sem gestor
        Assert.Equal(Route.Comprador, Lifecycle.SubmissionRoute(AsDirector, sectorHasManager: true)); // diretor: direto a Compras (04/11, mantida)
    }

    [Theory]
    [InlineData(1L)]            // dentro do limite do comprador
    [InlineData(200_000L)]      // faixa do gestor
    [InlineData(99_000_000L)]   // acima do limite do gestor
    public void Todo_valor_vai_primeiro_para_o_gestor(long total)
    {
        var d = Next(Req(estimated: total), Requester, new A.Enviar());
        Assert.Equal((Status.EmAprovacao, Stage.Gestor), (d.NextStatus, d.NextStage));
        Assert.Contains("gestor do setor", d.Event);
    }

    [Fact]
    public void Pedido_do_gestor_ou_de_setor_sem_gestor_vai_para_a_Diretoria()
    {
        var gestor = Next(Req(requester: Gil, role: AsManager), Manager, new A.Enviar());
        Assert.Equal((Status.EmAprovacao, Stage.Diretor), (gestor.NextStatus, gestor.NextStage));
        Assert.Contains("Diretoria", gestor.Event);
        var semGestor = Next(Req(sectorHasManager: false), Requester, new A.Enviar());
        Assert.Equal((Status.EmAprovacao, Stage.Diretor), (semGestor.NextStatus, semGestor.NextStage));
    }

    [Fact]
    public void Pedido_do_diretor_vai_direto_para_Compras()
    {
        var d = Next(Req(requester: Dora, role: AsDirector, estimated: 5_000_000), Director, new A.Enviar());
        Assert.Equal((Status.AguardandoCompra, (string?)null), (d.NextStatus, d.NextStage));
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

    // ---- Aprovação em duas etapas ----

    private static RequisitionState WaitingManager => Req(Status.EmAprovacao, Stage.Gestor);
    private static RequisitionState WaitingDirector => Req(Status.EmAprovacao, Stage.Diretor);

    [Fact]
    public void Gestor_aprova_e_segue_para_a_Diretoria()
    {
        var d = Next(WaitingManager, Manager, new A.Aprovar());
        Assert.Equal((Status.EmAprovacao, Stage.Diretor), (d.NextStatus, d.NextStage));
        Assert.Equal("Aprovada pelo gestor do setor. Segue para aprovação da Diretoria.", d.Event);
    }

    [Fact]
    public void Diretoria_aprova_e_libera_para_Compras()
    {
        var d = Next(WaitingDirector, Director, new A.Aprovar());
        Assert.Equal((Status.AguardandoCompra, (string?)null), (d.NextStatus, d.NextStage));
        Assert.Equal("Aprovada pela Diretoria. Liberada para Compras.", d.Event);
    }

    [Fact]
    public void Fluxo_completo_do_envio_ate_Compras()
    {
        var sent = Next(Req(), Requester, new A.Enviar());
        var afterManager = Next(Req(sent.NextStatus, sent.NextStage), Manager, new A.Aprovar());
        var afterDirector = Next(Req(afterManager.NextStatus, afterManager.NextStage), Director, new A.Aprovar());
        Assert.Equal(
            [(Status.EmAprovacao, Stage.Gestor), (Status.EmAprovacao, Stage.Diretor), (Status.AguardandoCompra, (string?)null)],
            new[] { (sent.NextStatus, sent.NextStage), (afterManager.NextStatus, afterManager.NextStage), (afterDirector.NextStatus, afterDirector.NextStage) });
    }

    [Fact]
    public void Fora_da_etapa_ou_sem_permissao_nao_aprova()
    {
        // Diretor não pula a etapa do gestor, e o gestor não aprova pela Diretoria.
        Assert.Contains("gestor do setor", Error(WaitingManager, Director, new A.Aprovar()));
        Assert.Contains("Diretoria", Error(WaitingDirector, Manager, new A.Aprovar()));
        // Sem papel no setor (o comprador, o solicitante comum).
        Assert.Contains("gestor do setor", Error(WaitingManager, Buyer, new A.Aprovar()));
        Assert.Contains("Diretoria", Error(WaitingDirector, Buyer, new A.Reprovar(Reason)));
        // Fora de Em aprovação não há o que aprovar: alguém já decidiu.
        Assert.Contains("já foi decidida", Error(Req(Status.AguardandoCompra), Director, new A.Aprovar()));
        Assert.Contains("já foi decidida", Error(Req(Status.Devolvida), Manager, new A.Aprovar()));
        Assert.Contains("aguardando aprovação", Error(Req(Status.Rascunho), Manager, new A.Aprovar()));
    }

    [Fact]
    public void Ninguem_aprova_o_proprio_pedido()
    {
        Assert.Contains("próprio pedido", Error(WaitingManager, Requester with { IsManager = true }, new A.Aprovar()));
        Assert.Contains("próprio pedido", Error(Req(Status.EmAprovacao, Stage.Diretor, requester: Dora), Director, new A.Aprovar()));
    }

    [Fact]
    public void Devolver_para_correcao_em_qualquer_etapa_com_o_motivo()
    {
        var byManager = Next(WaitingManager, Manager, new A.Reprovar(Reason));
        Assert.Equal((Status.Devolvida, (string?)null), (byManager.NextStatus, byManager.NextStage));
        Assert.Equal($"Devolvida para correção pelo gestor do setor. Motivo: {Reason}", byManager.Event);
        var byDirector = Next(WaitingDirector, Director, new A.Reprovar(Reason));
        Assert.Equal(Status.Devolvida, byDirector.NextStatus);
        Assert.Equal($"Devolvida para correção pela Diretoria. Motivo: {Reason}", byDirector.Event);
        Assert.Contains("motivo", Error(WaitingManager, Manager, new A.Reprovar("  não ")));
    }

    // Recusa (decisão de 08/12/2026): encerra o pedido e guarda a etapa.
    [Fact]
    public void Recusar_encerra_o_pedido_e_guarda_a_etapa()
    {
        var byManager = Next(WaitingManager, Manager, new A.Recusar(Reason));
        Assert.Equal((Status.Recusada, Stage.Gestor), (byManager.NextStatus, byManager.NextStage));
        Assert.Equal($"Recusada pelo gestor do setor. Motivo: {Reason}", byManager.Event);
        var byDirector = Next(WaitingDirector, Director, new A.Recusar(Reason));
        Assert.Equal((Status.Recusada, Stage.Diretor), (byDirector.NextStatus, byDirector.NextStage));
        Assert.Equal($"Recusada pela Diretoria. Motivo: {Reason}", byDirector.Event);
        // Motivo obrigatório; só quem decide a etapa recusa; ninguém recusa o próprio pedido.
        Assert.Contains("motivo", Error(WaitingDirector, Director, new A.Recusar("ok")));
        Assert.Contains("Diretoria", Error(WaitingDirector, Manager, new A.Recusar(Reason)));
        Assert.Contains("gestor do setor", Error(WaitingManager, Buyer, new A.Recusar(Reason)));
        Assert.Contains("próprio pedido", Error(Req(Status.EmAprovacao, Stage.Diretor, requester: Dora), Director, new A.Recusar(Reason)));
    }

    [Fact]
    public void Recusada_nao_volta_para_aprovacao_nem_chega_a_Compras()
    {
        var refused = Req(Status.Recusada, Stage.Diretor);
        Assert.Contains("já foi decidida", Error(refused, Director, new A.Aprovar()));
        Assert.Contains("já foi decidida", Error(refused, Director, new A.Recusar(Reason)));
        Assert.Contains("rascunho ou uma requisição devolvida", Error(refused, Requester, new A.Enviar()));
        Assert.Contains("aguardando compra", Error(refused, Buyer, Buy(200_000)));
        Assert.Contains("comprada ou cancelada", Error(refused, Buyer, new A.Reabrir(Reason)));
        Assert.Contains("em aprovação ou aguardando compra", Error(refused, Buyer, new A.Cancelar(Reason)));
        Assert.False(Lifecycle.CanEdit(Status.Recusada, Ana, Ana));
    }

    // Duas pessoas com a mesma requisição aberta: a segunda decisão avisa que já foi decidida.
    [Fact]
    public void Segunda_decisao_sobre_a_mesma_etapa_avisa_que_ja_foi_decidida()
    {
        // Emilson aprovou pela Diretoria; Amilton tenta aprovar ou recusar a mesma requisição.
        var approved = Next(WaitingDirector, Director, new A.Aprovar(Stage.Diretor));
        var after = Req(approved.NextStatus, approved.NextStage);
        Assert.Equal("Esta requisição já foi decidida e agora está: Aguardando compra.", Error(after, Director, new A.Aprovar(Stage.Diretor)));
        Assert.Contains("já foi decidida", Error(after, Director, new A.Recusar(Reason, Stage.Diretor)));
        // O gestor aprovou; outro gestor do setor, com a tela antiga (etapa do gestor), tenta decidir.
        var nowDirector = Req(Status.EmAprovacao, Stage.Diretor);
        Assert.Equal("Esta requisição já foi decidida pelo gestor e agora está: Aguardando aprovação da diretoria.",
            Error(nowDirector, Manager with { IsDirector = true }, new A.Aprovar(Stage.Gestor)));
        // Sem a etapa vista (chamada antiga), vale a regra de quem decide a etapa atual.
        Assert.Equal(Status.AguardandoCompra, Next(nowDirector, Director, new A.Aprovar()).NextStatus);
    }

    [Fact]
    public void Devolvida_reenviada_recomeca_pelo_gestor()
    {
        // Devolvida pela Diretoria, corrigida e reenviada: a aprovação recomeça pelo gestor.
        var returned = Next(WaitingDirector, Director, new A.Reprovar(Reason));
        var resent = Next(Req(returned.NextStatus, estimated: 2_000_000), Requester, new A.Enviar());
        Assert.Equal((Status.EmAprovacao, Stage.Gestor), (resent.NextStatus, resent.NextStage));
    }

    [Fact]
    public void Diretoria_sempre_outra_pessoa()
    {
        // Gil é gestor e também Diretoria: aprovou como gestor, não aprova (nem reprova) pela Diretoria.
        var gilBoth = Manager with { IsDirector = true };
        var afterGil = Req(Status.EmAprovacao, Stage.Diretor) with { ManagerApproverId = Gil };
        Assert.Contains("outra pessoa", Error(afterGil, gilBoth, new A.Aprovar()));
        Assert.Contains("outra pessoa", Error(afterGil, gilBoth, new A.Reprovar(Reason)));
        // Vale também para o administrador.
        Assert.Contains("outra pessoa", Error(afterGil, gilBoth with { IsAdmin = true }, new A.Aprovar()));
        // Outra pessoa da Diretoria aprova normalmente.
        Assert.Equal(Status.AguardandoCompra, Next(afterGil, Director, new A.Aprovar()).NextStatus);
        // Sem aprovação de gestor nesta rodada (gestor que pediu), Gil pode decidir pela Diretoria.
        Assert.Equal(Status.AguardandoCompra, Next(Req(Status.EmAprovacao, Stage.Diretor, requester: Ana), gilBoth, new A.Aprovar()).NextStatus);
    }

    [Fact]
    public void Quem_aprovou_como_gestor_vem_do_historico_da_rodada_atual()
    {
        (string?, string, Guid?) E(string? from, string to, Guid who) => (from, to, who);
        // Envio, Gil aprova como gestor: a Diretoria não pode ser o Gil.
        Assert.Equal(Gil, Lifecycle.ManagerApprover([E(Status.Rascunho, Status.EmAprovacao, Ana), E(Status.EmAprovacao, Status.EmAprovacao, Gil)]));
        // Devolvida e reenviada: a rodada recomeça, a aprovação antiga não conta.
        Assert.Null(Lifecycle.ManagerApprover([
            E(Status.Rascunho, Status.EmAprovacao, Ana), E(Status.EmAprovacao, Status.EmAprovacao, Gil),
            E(Status.EmAprovacao, Status.Devolvida, Dora), E(Status.Devolvida, Status.EmAprovacao, Ana)]));
        // Enviada direto à Diretoria (pedido de gestor): ninguém aprovou como gestor.
        Assert.Null(Lifecycle.ManagerApprover([E(Status.Rascunho, Status.EmAprovacao, Gil)]));
        Assert.Null(Lifecycle.ManagerApprover([]));
    }

    [Fact]
    public void Etapa_na_ficha()
    {
        Assert.Equal("Aguardando aprovação do gestor (1ª aprovação; depois vai para a Diretoria)", Lifecycle.StepText(Status.EmAprovacao, Stage.Gestor));
        Assert.Equal("Aguardando aprovação da diretoria (última aprovação antes de Compras)", Lifecycle.StepText(Status.EmAprovacao, Stage.Diretor));
        Assert.Equal("Aprovada: liberada para Compras (cotação e compra)", Lifecycle.StepText(Status.AguardandoCompra, null));
        Assert.StartsWith("Valor da compra acima do aprovado", Lifecycle.StepText(Status.EmAprovacao, Stage.Gestor, reapproval: true));
        Assert.Equal("Recusada pelo gestor do setor: pedido encerrado", Lifecycle.StepText(Status.Recusada, Stage.Gestor));
        Assert.Equal("Recusada pela Diretoria: pedido encerrado", Lifecycle.StepText(Status.Recusada, Stage.Diretor));
        Assert.Equal("Comprada: aguardando a entrega", Lifecycle.StepText(Status.Comprada, null));
        Assert.Null(Lifecycle.StepText(Status.Rascunho, null));
    }

    [Fact]
    public void Situacao_na_lista_diz_de_quem_e_a_vez()
    {
        Assert.Equal("Aguardando aprovação do gestor", Lifecycle.StatusText(Status.EmAprovacao, Stage.Gestor));
        Assert.Equal("Aguardando aprovação da diretoria", Lifecycle.StatusText(Status.EmAprovacao, Stage.Diretor));
        Assert.Equal("Recusada", Lifecycle.StatusText(Status.Recusada, Stage.Gestor));
        Assert.Equal("Aguardando compra", Lifecycle.StatusText(Status.AguardandoCompra, null));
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
    public void Nova_aprovacao_da_compra_tem_uma_etapa_so()
    {
        // Gestor aprova o valor da compra: volta para Compras, sem passar pela Diretoria.
        var d = Next(Req(Status.EmAprovacao, Stage.Gestor, approved: 200_000, purchase: 250_000), Manager, new A.Aprovar());
        Assert.Equal((Status.AguardandoCompra, (string?)null), (d.NextStatus, d.NextStage));
        Assert.Contains("Valor da compra aprovado pelo gestor do setor", d.Event);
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
        // Cancelada reaberta: recomeça pelo gestor em qualquer valor (decisão de 04/12/2026).
        var cancelled = Next(Req(Status.Cancelada), Buyer, new A.Reabrir(Reason));
        Assert.Equal((Status.EmAprovacao, Stage.Gestor), (cancelled.NextStatus, cancelled.NextStage));
        var small = Next(Req(Status.Cancelada, estimated: 10_000), Buyer, new A.Reabrir(Reason));
        Assert.Equal((Status.EmAprovacao, Stage.Gestor), (small.NextStatus, small.NextStage));
        Assert.Equal(Status.AguardandoCompra, Next(Req(Status.Cancelada, role: AsDirector), Buyer, new A.Reabrir(Reason)).NextStatus);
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
