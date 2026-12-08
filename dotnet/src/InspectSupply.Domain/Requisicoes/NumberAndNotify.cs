using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace InspectSupply.Domain.Requisicoes;

// Número da requisição (especificação, seção 4): SIGLA-NNNN/AA, sequência por
// empresa e ano, gerada no envio e nunca reaproveitada (o contador fica no banco).
public static partial class RequisitionNumber
{
    [GeneratedRegex("^[A-Z0-9]{2,6}$")] private static partial Regex PrefixShape();
    [GeneratedRegex("[^A-Z0-9]")] private static partial Regex NotAlnum();

    public static string Build(string prefix, int sequence, int year)
    {
        if (!PrefixShape().IsMatch(prefix)) throw new ArgumentException("Sigla da empresa inválida.");
        if (sequence < 1) throw new ArgumentException("Sequência inválida.");
        return $"{prefix}-{sequence.ToString("D4", CultureInfo.InvariantCulture)}/{(year % 100).ToString("D2", CultureInfo.InvariantCulture)}";
    }

    // Sigla digitada no cadastro: sem acento, maiúscula, 2 a 6 caracteres.
    public static string? NormalizePrefix(string? raw)
    {
        var decomposed = (raw ?? "").Normalize(NormalizationForm.FormD);
        var noAccents = new string(decomposed.Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark).ToArray());
        var value = NotAlnum().Replace(noAccents.ToUpperInvariant(), "");
        return value.Length is >= 2 and <= 6 ? value : null;
    }
}

// Aviso no sino a cada mudança de status (especificação, seção 8), para quem
// precisa agir ou acompanhar. O servidor resolve cada público em pessoas, tira
// quem fez a ação e grava um aviso pessoal com o link da tela certa.
public enum Audience { Requester, Managers, Directors, Buyers, Receivers }

public static class Notify
{
    public const string Type = "REQUISITION_STATUS";

    // Tela que cada público usa para agir (as mesmas rotas da versão web).
    public static string PathFor(Audience audience) => audience switch
    {
        Audience.Requester => "/compras/requisicoes",
        Audience.Managers or Audience.Directors => "/compras/aprovacoes",
        Audience.Buyers => "/compras/fila",
        _ => "/logistica/recebimento",
    };

    // Quem avisar quando a requisição chega a `to`. A ordem conta: quem aparece
    // em dois públicos recebe o link do primeiro.
    public static IReadOnlyList<Audience> Audiences(string to, string? stage, string? from) => to switch
    {
        Status.EmAprovacao => [stage == Stage.Diretor ? Audience.Directors : Audience.Managers],
        Status.AguardandoCompra => from is Status.Rascunho or Status.Devolvida ? [Audience.Buyers] : [Audience.Buyers, Audience.Requester],
        Status.Devolvida => [Audience.Requester],
        Status.Comprada => [Audience.Receivers, Audience.Requester],
        Status.RecebidaParcial => [Audience.Requester],
        Status.Concluida => [Audience.Requester, Audience.Buyers],
        Status.Cancelada => [Audience.Requester],
        // Recusada: o solicitante e, se foi a Diretoria, o gestor do setor (que já tinha aprovado).
        Status.Recusada => stage == Stage.Diretor ? [Audience.Requester, Audience.Managers] : [Audience.Requester],
        _ => [],
    };

    // Título e texto curtos (sem valores nem motivos: o detalhe fica na ficha).
    // Em aprovação → Em aprovação é a passagem do gestor para a Diretoria, não uma previsão.
    public static (string Title, string Message) Text(string? number, string to, string? stage, bool sameStatus)
    {
        var name = number ?? "Requisição";
        if (sameStatus && to != Status.EmAprovacao) return ($"{name}: previsão alterada", "A previsão de chegada mudou. Abra a requisição para ver a nova data.");
        var label = to == Status.EmAprovacao && stage is not null
            ? $"aguardando aprovação {(stage == Stage.Gestor ? "do gestor" : "da Diretoria")}"
            : Status.Label(to).ToLowerInvariant();
        return ($"{name}: {label}", $"A requisição {name} agora está {label}.");
    }
}
