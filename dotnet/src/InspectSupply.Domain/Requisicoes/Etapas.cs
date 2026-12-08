using InspectSupply.Domain.Common;

namespace InspectSupply.Domain.Requisicoes;

// Etapas da requisição na ficha (pedido de 08/12/2026): Solicitação → Gestor do setor →
// Diretoria → Compras (cotação e compra) → Entrega, cada uma com a situação, quem decidiu,
// quando e o motivo, a partir do histórico da rodada atual (do último envio em diante).
// Pura: o servidor passa o histórico em ordem.
//
// Dados antigos: os eventos anteriores a 08/12/2026 não têm a etapa nem o motivo em colunas
// próprias. A etapa é deduzida só do que o histórico mostra (a aprovação do gestor é o evento
// Em aprovação → Em aprovação); o motivo vem do texto "Motivo: …" da mensagem. Quando não dá
// para saber, a etapa fica "Sem registro": nunca se inventa aprovador nem data.

// Uma linha do histórico. Stage e Reason: vazios nos eventos antigos.
public sealed record EventoEtapa(string? From, string To, string? Stage, string? Reason, string? ActorName, DateTimeOffset At, string Message);

// Uma etapa na ficha. Quem e Quando: só quando a etapa foi decidida.
public sealed record EtapaLinha(string Nome, string Situacao, string? Quem = null, DateTimeOffset? Quando = null, string? Detalhe = null);

public static class Etapas
{
    public const string Solicitacao = "Solicitação";
    public const string Gestor = "Gestor do setor";
    public const string Diretoria = "Diretoria";
    public const string Compras = "Compras (cotação e compra)";
    public const string Entrega = "Entrega";

    // Situações.
    public const string Concluida = "Concluída";
    public const string Atual = "Em andamento";
    public const string Aguardando = "Aguardando";
    public const string Recusada = "Recusada";
    public const string Devolvida = "Devolvida para correção";
    public const string Cancelada = "Cancelada";
    public const string NaoSeAplica = "Não se aplica";
    public const string NaoChegou = "Não chegou a esta etapa";
    public const string SemRegistro = "Sem registro";

    private static readonly string[] Envio = [Status.Rascunho, Status.Devolvida, Status.Cancelada];

    // Motivo da decisão: a coluna própria ou, nos eventos antigos, o texto depois de "Motivo:".
    public static string? Motivo(EventoEtapa e)
    {
        if (!string.IsNullOrWhiteSpace(e.Reason)) return e.Reason.Trim();
        var i = e.Message.IndexOf("Motivo:", StringComparison.Ordinal);
        return i < 0 ? null : e.Message[(i + "Motivo:".Length)..].Trim();
    }

    public static IReadOnlyList<EtapaLinha> Montar(string status, string? stage, IReadOnlyList<EventoEtapa> eventos, string? forecastDate = null, string? arrivalDate = null)
    {
        // Rodada atual: o último envio (rascunho, devolvida ou reabertura de cancelada).
        var inicio = -1;
        for (var i = 0; i < eventos.Count; i++)
            if (eventos[i].From is { } from && Envio.Contains(from) && eventos[i].To is Status.EmAprovacao or Status.AguardandoCompra) inicio = i;

        if (inicio < 0)
        {
            var rascunho = status == Status.Rascunho;
            return
            [
                new(Solicitacao, rascunho ? Atual : SemRegistro, Detalhe: rascunho ? "Rascunho: ainda não enviada." : "O histórico não registra o envio."),
                new(Gestor, rascunho ? Aguardando : SemRegistro),
                new(Diretoria, rascunho ? Aguardando : SemRegistro),
                new(Compras, rascunho ? Aguardando : SemRegistro),
                new(Entrega, rascunho ? Aguardando : SemRegistro),
            ];
        }

        var envio = eventos[inicio];
        var rodada = eventos.Skip(inicio + 1).ToList();
        var linhas = new List<EtapaLinha> { new(Solicitacao, Concluida, envio.ActorName, envio.At, "Enviada para aprovação.") };

        // Pedido de quem é Diretoria: vai direto a Compras, sem as duas aprovações.
        var diretoACompras = envio.To == Status.AguardandoCompra;
        var aprovacaoGestor = rodada.FirstOrDefault(e => e.From == Status.EmAprovacao && e.To == Status.EmAprovacao);
        // Fim da fase de aprovação: aprovada pela Diretoria, devolvida, recusada ou cancelada.
        var decisao = rodada.FirstOrDefault(e => e.From == Status.EmAprovacao && e.To != Status.EmAprovacao);
        var entrada = diretoACompras ? null
            : envio.Stage
              ?? (aprovacaoGestor is not null ? Stage.Gestor
                  : decisao?.Stage
                  ?? (status == Status.EmAprovacao && decisao is null ? stage : null));
        var etapaDaDecisao = decisao is null ? null : decisao.Stage ?? (aprovacaoGestor is not null ? Stage.Diretor : entrada);
        var aprovada = decisao?.To == Status.AguardandoCompra;

        EtapaLinha Decidida(string nome, EventoEtapa e) => e.To switch
        {
            Status.AguardandoCompra or Status.EmAprovacao => new(nome, Concluida, e.ActorName, e.At, "Aprovada."),
            Status.Recusada => new(nome, Recusada, e.ActorName, e.At, Motivo(e)),
            Status.Devolvida => new(nome, Devolvida, e.ActorName, e.At, Motivo(e)),
            Status.Cancelada => new(nome, Cancelada, e.ActorName, e.At, Motivo(e)),
            _ => new(nome, SemRegistro),
        };

        // ---- Gestor do setor ----
        if (diretoACompras) linhas.Add(new(Gestor, NaoSeAplica, Detalhe: "Pedido de quem é Diretoria: vai direto a Compras."));
        else if (entrada == Stage.Diretor) linhas.Add(new(Gestor, NaoSeAplica, Detalhe: "Enviada direto à Diretoria (quem pediu é gestor do setor ou o setor não tem gestor)."));
        else if (aprovacaoGestor is not null) linhas.Add(Decidida(Gestor, aprovacaoGestor));
        else if (entrada == Stage.Gestor && decisao is not null) linhas.Add(Decidida(Gestor, decisao));
        else if (entrada == Stage.Gestor && status == Status.EmAprovacao) linhas.Add(new(Gestor, Atual, Detalhe: "Aguardando aprovação do gestor."));
        else linhas.Add(new(Gestor, SemRegistro, Detalhe: "O histórico não registra esta etapa."));

        // ---- Diretoria ----
        var paradaNoGestor = decisao is not null && !aprovada && etapaDaDecisao == Stage.Gestor;
        if (diretoACompras) linhas.Add(new(Diretoria, NaoSeAplica, Detalhe: "Pedido de quem é Diretoria: vai direto a Compras."));
        else if (paradaNoGestor) linhas.Add(new(Diretoria, NaoChegou));
        else if (decisao is not null && etapaDaDecisao == Stage.Diretor) linhas.Add(Decidida(Diretoria, decisao));
        else if (decisao is not null) linhas.Add(Decidida(Diretoria, decisao) with { Detalhe = "Aprovada; o histórico antigo não registra a etapa." });
        else if (status == Status.EmAprovacao && stage == Stage.Diretor) linhas.Add(new(Diretoria, Atual, Detalhe: "Aguardando aprovação da diretoria."));
        else linhas.Add(new(Diretoria, status == Status.EmAprovacao ? Aguardando : SemRegistro));

        // ---- Compras (cotação e compra) ----
        var liberada = diretoACompras || aprovada;
        var compra = rodada.LastOrDefault(e => e.From == Status.AguardandoCompra && e.To == Status.Comprada);
        var cancelamento = rodada.LastOrDefault(e => e.To == Status.Cancelada);
        if (!liberada) linhas.Add(new(Compras, decisao is null ? Aguardando : NaoChegou, Detalhe: decisao is null ? null : "Bloqueada: o pedido não foi aprovado."));
        else if (status == Status.Cancelada && cancelamento is not null) linhas.Add(Decidida(Compras, cancelamento));
        else if (status == Status.AguardandoCompra) linhas.Add(new(Compras, Atual, Detalhe: "Liberada para cotação e compra."));
        else if (status == Status.EmAprovacao) linhas.Add(new(Compras, Atual, Detalhe: "Valor da compra acima do aprovado: em nova aprovação."));
        else if (compra is not null) linhas.Add(new(Compras, Concluida, compra.ActorName, compra.At, compra.Message));
        else linhas.Add(new(Compras, SemRegistro));

        // ---- Entrega ----
        var recebimento = rodada.LastOrDefault(e => e.To is Status.Concluida or Status.RecebidaParcial);
        var previsao = forecastDate is null ? "" : $" Previsão de chegada: {Dates.Br(forecastDate)}.";
        linhas.Add(status switch
        {
            Status.Concluida => new(Entrega, Concluida, recebimento?.ActorName, recebimento?.At, arrivalDate is null ? "Todos os itens chegaram." : $"Todos os itens chegaram. Última chegada: {Dates.Br(arrivalDate)}."),
            Status.RecebidaParcial => new(Entrega, Atual, recebimento?.ActorName, recebimento?.At, $"Parte dos itens recebida.{previsao}"),
            Status.Comprada => new(Entrega, Atual, Detalhe: $"Aguardando o fornecedor.{previsao}"),
            _ when !liberada && decisao is not null => new(Entrega, NaoChegou),
            Status.Cancelada => new(Entrega, NaoChegou),
            _ => new(Entrega, Aguardando),
        });
        return linhas;
    }
}
