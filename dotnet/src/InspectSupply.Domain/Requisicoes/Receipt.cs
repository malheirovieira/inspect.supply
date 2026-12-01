using InspectSupply.Domain.Common;

namespace InspectSupply.Domain.Requisicoes;

// Recebimento por item (especificação, seção 7). Pura. Cada chegada é um
// lançamento; o recebido do item é a soma dos lançamentos (estorno = lançamento
// negativo). Quantidades em milésimos (inteiros), para não somar decimais.

public sealed record ReceiptItem(Guid Id, long Ordered, long Received);
public sealed record ReceiptEntry(Guid ItemId, long Quantity);
public sealed record ReceiptInput(string ReceivedOn, IReadOnlyDictionary<Guid, string> Quantities);
public sealed record ReceiptRecord(Guid Id, string Kind, Guid? ReversesId, DateTimeOffset CreatedAt);

public static class ReceiverAction
{
    public const string Receber = "RECEBER";
    public const string Desfazer = "DESFAZER";

    public static readonly IReadOnlyDictionary<string, string> Labels = new Dictionary<string, string>
    {
        [Receber] = "Registrar recebimento",
        [Desfazer] = "Desfazer último recebimento",
    };
}

public static class Receipt
{
    public const string KindRecebimento = "RECEBIMENTO";
    public const string KindEstorno = "ESTORNO";

    public static readonly IReadOnlyList<string> QueueStatuses = [Status.Comprada, Status.RecebidaParcial, Status.Concluida];

    // Concluída só quando TODO item recebeu ao menos o pedido; com algum
    // recebido, parcial; sem nada, comprada.
    public static string StatusFor(IReadOnlyCollection<ReceiptItem> items)
    {
        if (items.Count > 0 && items.All(i => i.Received >= i.Ordered)) return Status.Concluida;
        return items.Any(i => i.Received > 0) ? Status.RecebidaParcial : Status.Comprada;
    }

    // Aplica os lançamentos e devolve os itens atualizados e os que passaram do
    // pedido (aceito, com aviso no histórico).
    public static (IReadOnlyList<ReceiptItem>? Items, IReadOnlyList<Guid> Over, string? Error) ApplyEntries(
        IReadOnlyList<ReceiptItem> items, IReadOnlyList<ReceiptEntry> entries)
    {
        var byId = items.ToDictionary(i => i.Id);
        foreach (var entry in entries)
        {
            if (!byId.TryGetValue(entry.ItemId, out var item)) return (null, [], "Item não pertence a esta requisição.");
            if (entry.Quantity <= 0) return (null, [], "A quantidade recebida precisa ser maior que zero.");
            byId[entry.ItemId] = item with { Received = item.Received + entry.Quantity };
        }
        if (entries.Count == 0) return (null, [], "Informe a quantidade recebida de ao menos um item.");
        var next = items.Select(i => byId[i.Id]).ToList();
        return (next, next.Where(i => i.Received > i.Ordered).Select(i => i.Id).ToList(), null);
    }

    // Formulário: uma data de chegada (entre a compra e hoje) e a quantidade de
    // cada item que chegou; item em branco não entra. "UN" só aceita inteiro.
    // Erros: "receivedOn", "qty:<itemId>" e "form".
    public static (string? ReceivedOn, IReadOnlyList<ReceiptEntry> Entries, IReadOnlyDictionary<string, string> Errors) Validate(
        ReceiptInput input, IReadOnlyList<(Guid Id, string Unit)> items, string today, string? purchaseDate)
    {
        var errors = new Dictionary<string, string>();
        var date = input.ReceivedOn;
        if (!Dates.IsIsoDate(date) || string.CompareOrdinal(date, today) > 0) errors["receivedOn"] = "Informe a data da chegada (hoje ou antes).";
        else if (purchaseDate is not null && string.CompareOrdinal(date, purchaseDate) < 0) errors["receivedOn"] = "A chegada não pode ser antes da compra.";

        var entries = new List<ReceiptEntry>();
        var qtyErrors = 0;
        foreach (var item in items)
        {
            var raw = (input.Quantities.TryGetValue(item.Id, out var value) ? value : "").Trim();
            if (raw.Length == 0) continue;
            var milli = Items.ParseQuantity(raw);
            if (milli is null) { errors[$"qty:{item.Id}"] = "Quantidade inválida."; qtyErrors++; }
            else if (string.Equals(item.Unit, "UN", StringComparison.OrdinalIgnoreCase) && milli % 1000 != 0) { errors[$"qty:{item.Id}"] = "Unidade UN aceita só número inteiro."; qtyErrors++; }
            else entries.Add(new ReceiptEntry(item.Id, milli.Value));
        }
        if (qtyErrors == 0 && entries.Count == 0) errors["form"] = "Informe a quantidade recebida de ao menos um item.";
        return errors.Count > 0 ? (null, [], errors) : (date, entries, errors);
    }

    // "Desfazer último recebimento": o recebimento mais recente ainda não estornado.
    public static ReceiptRecord? LastUndoable(IEnumerable<ReceiptRecord> receipts)
    {
        var list = receipts.ToList();
        var reversed = list.Where(r => r.Kind == KindEstorno && r.ReversesId is not null).Select(r => r.ReversesId!.Value).ToHashSet();
        return list.Where(r => r.Kind == KindRecebimento && !reversed.Contains(r.Id)).MaxBy(r => r.CreatedAt);
    }

    public static IReadOnlyList<string> ReceiverActionsFor(string status, Guid businessUnitId, bool canUndoReceipt, Membership member)
    {
        if (!member.CanReceiveIn(businessUnitId)) return [];
        var actions = new List<string>();
        if (status is Status.Comprada or Status.RecebidaParcial) actions.Add(ReceiverAction.Receber);
        if ((status is Status.RecebidaParcial or Status.Concluida) && canUndoReceipt) actions.Add(ReceiverAction.Desfazer);
        return actions;
    }

    // "Receber tudo": o que falta de cada item.
    public static IReadOnlyList<ReceiptEntry> RemainingEntries(IEnumerable<ReceiptItem> items) =>
        items.Where(i => i.Received < i.Ordered).Select(i => new ReceiptEntry(i.Id, i.Ordered - i.Received)).ToList();
}
