using InspectSupply.Domain.Common;

namespace InspectSupply.Domain.Requisicoes;

// Máquina de status das Requisições (docs/docs/requisicoes-especificacao.md,
// seções 3 e 5). Pura — testada em InspectSupply.Domain.Tests/LifecycleTests.
// O endpoint monta o contexto com dados do banco e da sessão, chama `Decide`
// e só grava se vier Ok; o UPDATE repete o status esperado no WHERE.
// Valores em centavos (long); datas em AAAA-MM-DD.

public static class Status
{
    public const string Rascunho = "RASCUNHO";
    public const string Devolvida = "DEVOLVIDA";
    public const string EmAprovacao = "EM_APROVACAO";
    public const string AguardandoCompra = "AGUARDANDO_COMPRA";
    public const string Comprada = "COMPRADA";
    public const string RecebidaParcial = "RECEBIDA_PARCIAL";
    public const string Concluida = "CONCLUIDA";
    public const string Cancelada = "CANCELADA";
    // Recusada pelo gestor ou pela Diretoria (decisão de 08/12/2026): encerra o pedido; a etapa
    // da recusa fica em `stage`. Não volta para aprovação nem chega a Compras.
    public const string Recusada = "RECUSADA";

    public static readonly IReadOnlyList<string> All =
        [Rascunho, Devolvida, EmAprovacao, AguardandoCompra, Comprada, RecebidaParcial, Concluida, Cancelada, Recusada];

    public static readonly IReadOnlyDictionary<string, string> Labels = new Dictionary<string, string>
    {
        [Rascunho] = "Rascunho",
        [Devolvida] = "Devolvida",
        [EmAprovacao] = "Em aprovação",
        [AguardandoCompra] = "Aguardando compra",
        [Comprada] = "Comprada",
        [RecebidaParcial] = "Recebida parcialmente",
        [Concluida] = "Concluída",
        [Cancelada] = "Cancelada",
        [Recusada] = "Recusada",
    };

    public static bool IsValid(string? value) => value is not null && All.Contains(value);
    public static string Label(string status) => Labels.TryGetValue(status, out var label) ? label : status;
}

// Quem aprova uma requisição Em aprovação. No envio, a aprovação tem duas etapas
// (decisão de 04/12/2026): primeiro o gestor (chefe) do setor, depois a Diretoria
// da empresa (UnitMembership.IsDirector), sempre por duas pessoas diferentes. Na nova aprovação por compra acima do aprovado vale
// uma etapa só, pela faixa do valor.
public static class Stage
{
    public const string Gestor = "GESTOR";
    public const string Diretor = "DIRETOR";

    // Nome da etapa nas telas e no histórico.
    public static string Label(string? stage) => stage == Gestor ? "gestor do setor" : "Diretoria";

    // Nome curto da etapa nas listas ("Etapa da recusa").
    public static string Name(string? stage) => stage switch { Gestor => "Gestor do setor", Diretor => "Diretoria", _ => "—" };
}

// Para onde a requisição vai depois de enviada (ou de uma compra acima do aprovado).
public enum Route { Comprador, Gestor, Diretor }

// Alçadas da empresa, em centavos (Parametrização › Alçadas).
public sealed record Limits(long Buyer, long Manager);

// Papel do solicitante na requisição, guardado no envio: gestor do setor e Diretoria da empresa.
public sealed record RequesterRole(bool IsManager, bool IsDirector);

// Quem está agindo, com as permissões já resolvidas para o setor e a empresa da requisição.
public sealed record Actor(
    Guid UserId,
    bool CanCreate = false,   // no setor da requisição
    bool IsManager = false,   // gestor do setor da requisição
    bool IsDirector = false,  // Diretoria da empresa da requisição
    bool CanBuy = false,      // na empresa da requisição
    bool CanReceive = false,  // na empresa da requisição
    bool IsAdmin = false);    // administrador: age também nas requisições dos outros (decisão de 03/12/2026)

// O que a regra precisa saber da requisição.
public sealed record RequisitionState(
    string Status,
    string? Stage,
    Guid RequesterId,
    RequesterRole RequesterRole,
    bool SectorHasManager,
    int ItemCount,
    long EstimatedTotal,      // centavos
    long? ApprovedTotal,      // centavos; null antes da primeira aprovação
    bool AnyReceived,         // algum item com recebimento lançado (saldo > 0)
    long? PurchaseTotal = null, // centavos; em Em aprovação, preenchido = nova aprovação por compra acima do aprovado
    Guid? ManagerApproverId = null) // quem aprovou a etapa do gestor nesta rodada (Lifecycle.ManagerApprover)
{
    // Em aprovação por causa de uma compra acima do aprovado (uma etapa só).
    public bool Reapproval => PurchaseTotal is not null;
}

// Receber e DesfazerRecebimento trazem o status já calculado por Receipt.
public abstract record LifecycleAction
{
    public sealed record Enviar : LifecycleAction;
    // Decisões da aprovação. Stage: a etapa que a pessoa viu na tela; se mudou, alguém já decidiu.
    public sealed record Aprovar(string? Stage = null) : LifecycleAction;
    // Devolver para correção: volta ao solicitante como Devolvida (pode ser reenviada).
    public sealed record Reprovar(string Reason, string? Stage = null) : LifecycleAction;
    // Recusar: encerra o pedido como Recusada (decisão de 08/12/2026).
    public sealed record Recusar(string Reason, string? Stage = null) : LifecycleAction;
    public sealed record Comprar(string PurchaseDate, string ForecastDate, long PurchaseTotal) : LifecycleAction;
    public sealed record Devolver(string Reason) : LifecycleAction;
    public sealed record Cancelar(string Reason) : LifecycleAction;
    public sealed record AlterarPrevisao(string ForecastDate, string Reason) : LifecycleAction;
    public sealed record Reabrir(string Reason) : LifecycleAction;
    public sealed record Receber(string Next) : LifecycleAction;
    public sealed record DesfazerRecebimento(string Reason, string Next) : LifecycleAction;
}

public sealed record LifecycleContext(string Today, Limits Limits);

// Ok: próximo estado + texto do histórico. Reapproval = compra acima do aprovado
// voltou para aprovação (o endpoint guarda os valores da compra como os aprovados).
public sealed record Decision(bool Ok, string NextStatus, string? NextStage, string Event, bool Reapproval, string? Error)
{
    public static Decision Fail(string error) => new(false, "", null, "", false, error);
    public static Decision Go(string status, string @event, string? stage = null, bool reapproval = false) => new(true, status, stage, @event, reapproval, null);
}

public static class Lifecycle
{
    public const int MinReason = 5;
    public static readonly string ReasonError = $"Informe o motivo (pelo menos {MinReason} caracteres).";

    // Faixa de aprovação (seção 3 e regras 1 e 2 da seção 5):
    // - diretor que pede: direto ao comprador, em qualquer valor;
    // - até o limite do comprador: o comprador (inclusive no próprio pedido);
    // - gestor que pede: direto ao diretor;
    // - até o limite do gestor: o gestor do setor (sem gestor, o diretor);
    // - acima: só o diretor.
    public static Route ApprovalRoute(long total, Limits limits, RequesterRole requester, bool sectorHasManager)
    {
        if (requester.IsDirector) return Route.Comprador;
        if (total <= limits.Buyer) return Route.Comprador;
        if (requester.IsManager) return Route.Diretor;
        if (total <= limits.Manager) return sectorHasManager ? Route.Gestor : Route.Diretor;
        return Route.Diretor;
    }

    // Primeira etapa no envio, no reenvio e na reabertura de uma cancelada
    // (decisões de 04/12/2026): todo valor passa pelo gestor e depois pela Diretoria.
    // - diretor que pede: direto a Compras, sem aprovação (decisão de 04/11/2026, mantida);
    // - gestor que pede (não aprova o próprio pedido) ou setor sem gestor: direto à Diretoria;
    // - os demais: o gestor do setor.
    public static Route SubmissionRoute(RequesterRole requester, bool sectorHasManager)
    {
        if (requester.IsDirector) return Route.Comprador;
        if (requester.IsManager || !sectorHasManager) return Route.Diretor;
        return Route.Gestor;
    }

    // Quem aprovou a etapa do gestor na rodada atual de aprovação, a partir do histórico
    // (em ordem). A rodada começa no último evento que entrou em Em aprovação vindo de outro
    // status (envio, reenvio, reabertura, compra acima do aprovado); a aprovação do gestor é o
    // evento Em aprovação → Em aprovação depois dele. null = ninguém aprovou como gestor.
    public static Guid? ManagerApprover(IEnumerable<(string? From, string To, Guid? ActorId)> events)
    {
        Guid? approver = null;
        foreach (var e in events)
        {
            if (e.To != Status.EmAprovacao) { approver = null; continue; }
            approver = e.From == Status.EmAprovacao ? e.ActorId : null;
        }
        return approver;
    }

    // Etapa em que a requisição está, para a ficha e a lista do solicitante.
    // null nos status em que não há etapa a mostrar.
    public static string? StepText(string status, string? stage, bool reapproval = false) => status switch
    {
        Status.EmAprovacao when reapproval => $"Valor da compra acima do aprovado: aguardando {(stage == Stage.Gestor ? "o gestor do setor" : "a Diretoria")}",
        Status.EmAprovacao when stage == Stage.Gestor => "Aguardando aprovação do gestor (1ª aprovação; depois vai para a Diretoria)",
        Status.EmAprovacao => "Aguardando aprovação da diretoria (última aprovação antes de Compras)",
        Status.AguardandoCompra => "Aprovada: liberada para Compras (cotação e compra)",
        Status.Devolvida => "Devolvida ao solicitante para correção",
        Status.Recusada => $"Recusada {(stage == Stage.Gestor ? "pelo gestor do setor" : "pela Diretoria")}: pedido encerrado",
        Status.Comprada => "Comprada: aguardando a entrega",
        Status.RecebidaParcial => "Entrega parcial: ainda faltam itens",
        Status.Concluida => "Entregue: todos os itens chegaram",
        _ => null,
    };

    // Situação na lista: em aprovação, diz de quem é a vez (pedido de 08/12/2026).
    public static string StatusText(string status, string? stage) => status switch
    {
        Status.EmAprovacao when stage == Stage.Gestor => "Aguardando aprovação do gestor",
        Status.EmAprovacao when stage is not null => "Aguardando aprovação da diretoria",
        _ => Status.Label(status),
    };

    // Decisão sobre uma requisição que já saiu da etapa que a pessoa viu (outra pessoa decidiu
    // antes, ou clique duplo). null = a etapa continua a mesma.
    public static string? AlreadyDecided(string status, string? stage, string? expectedStage)
    {
        if (status == Status.Rascunho) return "Esta requisição não está aguardando aprovação.";
        if (status != Status.EmAprovacao || stage is null) return $"Esta requisição já foi decidida e agora está: {StatusText(status, stage)}.";
        if (expectedStage is not null && expectedStage != stage) return $"Esta requisição já foi decidida pelo gestor e agora está: {StatusText(status, stage)}.";
        return null;
    }

    // Limites cadastráveis: não negativos e o do gestor ≥ o do comprador.
    public static bool ValidLimits(Limits limits) => limits.Buyer >= 0 && limits.Manager >= limits.Buyer;

    private static (string Status, string? Stage) RouteTarget(Route route) => route switch
    {
        Route.Comprador => (Status.AguardandoCompra, null),
        Route.Gestor => (Status.EmAprovacao, Stage.Gestor),
        _ => (Status.EmAprovacao, Stage.Diretor),
    };

    private static bool ReasonOk(string reason) => reason.Trim().Length >= MinReason;

    // Edição de cabeçalho e itens: o dono (ou o administrador), em Rascunho ou Devolvida.
    public static bool CanEdit(string status, Guid requesterId, Guid userId, bool admin = false) =>
        (requesterId == userId || admin) && (status == Status.Rascunho || status == Status.Devolvida);

    // Exclusão: só o Rascunho (ainda sem número), pelo dono ou pelo administrador.
    public static bool CanDelete(string status, Guid requesterId, Guid userId, bool admin = false) =>
        (requesterId == userId || admin) && status == Status.Rascunho;

    // Decide se a ação pode acontecer agora e qual o próximo estado.
    // `ctx.Today` vem do servidor (São Paulo, Calendar.TodayIso).
    public static Decision Decide(RequisitionState req, Actor actor, LifecycleAction action, LifecycleContext ctx)
    {
        var own = req.RequesterId == actor.UserId;
        // Faixa de valor: só a nova aprovação por compra acima do aprovado.
        (string Status, string? Stage) Next(long total) => RouteTarget(ApprovalRoute(total, ctx.Limits, req.RequesterRole, req.SectorHasManager));
        // Envio, reenvio e reabertura: gestor e depois Diretoria.
        var submission = RouteTarget(SubmissionRoute(req.RequesterRole, req.SectorHasManager));

        switch (action)
        {
            case LifecycleAction.Enviar:
            {
                if (req.Status != Status.Rascunho && req.Status != Status.Devolvida) return Decision.Fail("Só um rascunho ou uma requisição devolvida pode ser enviada.");
                if ((!own && !actor.IsAdmin) || !actor.CanCreate) return Decision.Fail("Só quem criou a requisição pode enviá-la.");
                if (req.ItemCount < 1) return Decision.Fail("Adicione ao menos um item antes de enviar.");
                if (req.EstimatedTotal <= 0) return Decision.Fail("O total estimado precisa ser maior que zero.");
                var total = Money.Format(req.EstimatedTotal, currency: true);
                return submission.Stage is null
                    ? Decision.Go(submission.Status, $"Enviada pelo diretor do setor direto para Compras (sem aprovação). Total estimado: {total}.")
                    : Decision.Go(submission.Status, $"Enviada para aprovação {(submission.Stage == Stage.Gestor ? "do gestor do setor" : "da Diretoria")}. Total estimado: {total}.", submission.Stage);
            }

            case LifecycleAction.Aprovar or LifecycleAction.Reprovar or LifecycleAction.Recusar:
            {
                var expected = action switch { LifecycleAction.Aprovar a => a.Stage, LifecycleAction.Reprovar r => r.Stage, LifecycleAction.Recusar r => r.Stage, _ => null };
                if (AlreadyDecided(req.Status, req.Stage, expected) is { } decided) return Decision.Fail(decided);
                // Administrador aprova também o próprio pedido (decisão de 03/12/2026).
                if (own && !actor.IsAdmin) return Decision.Fail("Quem pede não aprova o próprio pedido.");
                var gestor = req.Stage == Stage.Gestor;
                var allowed = gestor ? actor.IsManager : actor.IsDirector;
                if (!allowed) return Decision.Fail(gestor ? "Só o gestor do setor aprova esta etapa." : "Só a Diretoria da empresa aprova esta etapa.");
                // Sempre duas pessoas: quem aprovou como gestor não decide pela Diretoria, nem o administrador.
                if (!gestor && req.ManagerApproverId is { } approver && approver == actor.UserId)
                    return Decision.Fail("Você já aprovou esta requisição como gestor: a Diretoria precisa ser outra pessoa.");
                // O histórico diz a etapa; quem decidiu e quando ficam no próprio registro do evento.
                var by = gestor ? "pelo gestor do setor" : "pela Diretoria";
                if (action is LifecycleAction.Reprovar reject)
                {
                    if (!ReasonOk(reject.Reason)) return Decision.Fail(ReasonError);
                    return Decision.Go(Status.Devolvida, $"Devolvida para correção {by}. Motivo: {reject.Reason.Trim()}");
                }
                // Recusa: o pedido termina aqui; a etapa da recusa fica guardada.
                if (action is LifecycleAction.Recusar refuse)
                {
                    if (!ReasonOk(refuse.Reason)) return Decision.Fail(ReasonError);
                    return Decision.Go(Status.Recusada, $"Recusada {by}. Motivo: {refuse.Reason.Trim()}", req.Stage);
                }
                // Nova aprovação por compra acima do aprovado: uma etapa só (regra de compra preservada).
                if (req.Reapproval) return Decision.Go(Status.AguardandoCompra, $"Valor da compra aprovado {by}. Liberada para Compras.");
                // Envio: o gestor aprova e a requisição segue para a Diretoria.
                if (gestor) return Decision.Go(Status.EmAprovacao, "Aprovada pelo gestor do setor. Segue para aprovação da Diretoria.", Stage.Diretor);
                return Decision.Go(Status.AguardandoCompra, "Aprovada pela Diretoria. Liberada para Compras.");
            }

            case LifecycleAction.Comprar buy:
            {
                if (req.Status != Status.AguardandoCompra) return Decision.Fail("Só uma requisição aguardando compra pode ser comprada.");
                if (!actor.CanBuy) return Decision.Fail("Você não tem permissão para comprar nesta empresa.");
                if (!Dates.IsIsoDate(buy.PurchaseDate) || string.CompareOrdinal(buy.PurchaseDate, ctx.Today) > 0) return Decision.Fail("Informe a data da compra (hoje ou antes).");
                if (!Dates.IsIsoDate(buy.ForecastDate) || string.CompareOrdinal(buy.ForecastDate, ctx.Today) < 0) return Decision.Fail("A previsão de chegada não pode ser no passado.");
                if (buy.PurchaseTotal <= 0) return Decision.Fail("Informe o valor da compra de cada item.");
                var reference = req.ApprovedTotal ?? req.EstimatedTotal;
                var bought = $"Comprada em {Dates.Br(buy.PurchaseDate)}. Previsão de chegada: {Dates.Br(buy.ForecastDate)}. Total da compra: {Money.Format(buy.PurchaseTotal, currency: true)}.";
                // Acima do aprovado: nova aprovação pela faixa do valor da compra; na
                // faixa do comprador (ou pedido de diretor), a compra segue.
                if (buy.PurchaseTotal > reference)
                {
                    var next = Next(buy.PurchaseTotal);
                    if (next.Stage is not null)
                        return Decision.Go(next.Status, $"Valor da compra ({Money.Format(buy.PurchaseTotal, currency: true)}) acima do aprovado ({Money.Format(reference, currency: true)}): nova aprovação.", next.Stage, reapproval: true);
                }
                return Decision.Go(Status.Comprada, bought);
            }

            case LifecycleAction.Devolver giveBack:
            {
                if (req.Status != Status.AguardandoCompra) return Decision.Fail("Só uma requisição aguardando compra pode ser devolvida.");
                if (!actor.CanBuy) return Decision.Fail("Você não tem permissão para devolver requisições desta empresa.");
                if (!ReasonOk(giveBack.Reason)) return Decision.Fail(ReasonError);
                return Decision.Go(Status.Devolvida, $"Devolvida por Compras. Motivo: {giveBack.Reason.Trim()}");
            }

            case LifecycleAction.Cancelar cancel:
            {
                if (req.Status != Status.AguardandoCompra && req.Status != Status.EmAprovacao) return Decision.Fail("Só uma requisição em aprovação ou aguardando compra pode ser cancelada.");
                if (!actor.CanBuy) return Decision.Fail("Você não tem permissão para cancelar requisições desta empresa.");
                if (!ReasonOk(cancel.Reason)) return Decision.Fail(ReasonError);
                return Decision.Go(Status.Cancelada, $"Cancelada. Motivo: {cancel.Reason.Trim()}");
            }

            case LifecycleAction.AlterarPrevisao change:
            {
                if (req.Status != Status.Comprada && req.Status != Status.RecebidaParcial) return Decision.Fail("Só uma requisição comprada tem previsão de chegada.");
                if (!actor.CanBuy) return Decision.Fail("Você não tem permissão para alterar a previsão.");
                if (!Dates.IsIsoDate(change.ForecastDate) || string.CompareOrdinal(change.ForecastDate, ctx.Today) < 0) return Decision.Fail("A previsão de chegada não pode ser no passado.");
                if (!ReasonOk(change.Reason)) return Decision.Fail(ReasonError);
                return Decision.Go(req.Status, $"Previsão alterada para {Dates.Br(change.ForecastDate)}. Motivo: {change.Reason.Trim()}");
            }

            case LifecycleAction.Reabrir reopen:
            {
                if (!actor.CanBuy) return Decision.Fail("Você não tem permissão para reabrir requisições desta empresa.");
                if (!ReasonOk(reopen.Reason)) return Decision.Fail(ReasonError);
                // Parcial sempre tem algo recebido: reabrir só depois de desfazer os recebimentos.
                if (req.Status == Status.RecebidaParcial) return Decision.Fail("Já há itens recebidos: desfaça os recebimentos antes de reabrir.");
                if (req.Status == Status.Comprada)
                {
                    if (req.AnyReceived) return Decision.Fail("Já há itens recebidos: desfaça os recebimentos antes de reabrir.");
                    return Decision.Go(Status.AguardandoCompra, $"Reaberta para nova compra. Motivo: {reopen.Reason.Trim()}");
                }
                // Cancelada: a aprovação recomeça como num reenvio (decisão de 04/12/2026).
                if (req.Status == Status.Cancelada)
                    return Decision.Go(submission.Status, $"Reaberta após cancelamento. Motivo: {reopen.Reason.Trim()}", submission.Stage);
                return Decision.Fail("Só uma requisição comprada ou cancelada pode ser reaberta.");
            }

            case LifecycleAction.Receber receive:
            {
                if (req.Status != Status.Comprada && req.Status != Status.RecebidaParcial) return Decision.Fail("Só uma requisição comprada pode receber material.");
                if (!actor.CanReceive) return Decision.Fail("Você não tem permissão para registrar recebimentos nesta empresa.");
                if (receive.Next != Status.RecebidaParcial && receive.Next != Status.Concluida) return Decision.Fail("Informe a quantidade recebida de ao menos um item.");
                return Decision.Go(receive.Next, receive.Next == Status.Concluida ? "Recebimento registrado. Todos os itens chegaram." : "Recebimento parcial registrado.");
            }

            case LifecycleAction.DesfazerRecebimento undo:
            {
                if (req.Status != Status.Concluida && req.Status != Status.RecebidaParcial) return Decision.Fail("Não há recebimento para desfazer.");
                if (!actor.CanReceive) return Decision.Fail("Você não tem permissão para desfazer recebimentos nesta empresa.");
                if (!ReasonOk(undo.Reason)) return Decision.Fail(ReasonError);
                if (undo.Next != Status.Comprada && undo.Next != Status.RecebidaParcial) return Decision.Fail("Não foi possível recalcular o recebimento.");
                return Decision.Go(undo.Next, $"Último recebimento desfeito. Motivo: {undo.Reason.Trim()}");
            }

            default:
                return Decision.Fail("Ação desconhecida.");
        }
    }
}
