using InspectSupply.Domain.Common;

namespace InspectSupply.Domain.Requisicoes;

// Fila de compras (fase D, especificação seção 5). Pura. A transição de status
// continua em Lifecycle.Decide; aqui ficam os dados da compra e os botões de cada status.

public static class BuyerAction
{
    public const string Comprar = "COMPRAR";
    public const string Devolver = "DEVOLVER";
    public const string Cancelar = "CANCELAR";
    public const string AlterarPrevisao = "ALTERAR_PREVISAO";
    public const string Reabrir = "REABRIR";

    public static readonly IReadOnlyDictionary<string, string> Labels = new Dictionary<string, string>
    {
        [Comprar] = "Registrar compra",
        [Devolver] = "Devolver ao solicitante",
        [Cancelar] = "Cancelar requisição",
        [AlterarPrevisao] = "Alterar previsão",
        [Reabrir] = "Reabrir",
    };
}

public sealed record PurchaseInput(string PurchaseDate, string ForecastDate, IReadOnlyDictionary<Guid, string> Prices);
public sealed record PurchaseData(string PurchaseDate, string ForecastDate, IReadOnlyDictionary<Guid, long> Prices, long Total);

public static class Purchase
{
    // Status que aparecem na Fila de compras.
    public static readonly IReadOnlyList<string> QueueStatuses = [Status.AguardandoCompra, Status.Comprada, Status.RecebidaParcial, Status.Cancelada];

    // O que o comprador pode fazer em cada status (a regra final é do Decide).
    // Comprada só reabre se nada foi recebido; parcial nunca reabre.
    public static IReadOnlyList<string> BuyerActions(string status, bool anyReceived) => status switch
    {
        Status.AguardandoCompra => [BuyerAction.Comprar, BuyerAction.Devolver, BuyerAction.Cancelar],
        Status.EmAprovacao => [BuyerAction.Cancelar],
        Status.Comprada => anyReceived ? [BuyerAction.AlterarPrevisao] : [BuyerAction.AlterarPrevisao, BuyerAction.Reabrir],
        Status.RecebidaParcial => [BuyerAction.AlterarPrevisao],
        Status.Cancelada => [BuyerAction.Reabrir],
        _ => [],
    };

    // Botões para quem tem "comprar" na empresa da requisição; os demais, nenhum.
    public static IReadOnlyList<string> BuyerActionsFor(string status, Guid businessUnitId, Membership member, bool anyReceived = false) =>
        member.CanBuyIn(businessUnitId) ? BuyerActions(status, anyReceived) : [];

    // Data da compra (hoje ou antes), previsão (hoje ou depois) e o valor
    // unitário da compra de TODO item. O total sai dos itens.
    // Erros: "purchaseDate", "forecastDate" e "price:<itemId>".
    public static (PurchaseData? Data, IReadOnlyDictionary<string, string> Errors) Validate(
        PurchaseInput input, IReadOnlyList<(Guid Id, long QuantityMilli)> items, string today)
    {
        var errors = new Dictionary<string, string>();
        if (!Dates.IsIsoDate(input.PurchaseDate) || string.CompareOrdinal(input.PurchaseDate, today) > 0) errors["purchaseDate"] = "Informe a data da compra (hoje ou antes).";
        if (!Dates.IsIsoDate(input.ForecastDate) || string.CompareOrdinal(input.ForecastDate, today) < 0) errors["forecastDate"] = "A previsão de chegada não pode ser no passado.";
        else if (!errors.ContainsKey("purchaseDate") && string.CompareOrdinal(input.ForecastDate, input.PurchaseDate) < 0) errors["forecastDate"] = "A previsão não pode ser antes da compra.";

        var prices = new Dictionary<Guid, long>();
        foreach (var item in items)
        {
            var cents = Money.Parse(input.Prices.TryGetValue(item.Id, out var raw) ? raw : "");
            if (cents is null or <= 0) errors[$"price:{item.Id}"] = "Informe o valor unitário da compra.";
            else prices[item.Id] = cents.Value;
        }
        if (errors.Count > 0) return (null, errors);

        var total = Items.RequisitionTotal(items.Select(i => (i.QuantityMilli, prices[i.Id])));
        return (new PurchaseData(input.PurchaseDate, input.ForecastDate, prices, total), errors);
    }
}
