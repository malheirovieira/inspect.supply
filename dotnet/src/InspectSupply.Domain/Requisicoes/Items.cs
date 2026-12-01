using System.Globalization;
using System.Text.RegularExpressions;
using InspectSupply.Domain.Common;

namespace InspectSupply.Domain.Requisicoes;

// Itens e cabeçalho da requisição (especificação, seção 4). Pura — as MESMAS
// regras no formulário e no endpoint. Quantidade em milésimos (1,5 = 1500) e
// dinheiro em centavos.

public sealed record ItemInput(
    string? ProductId, string? Quantity, string? UnitPrice, string? NeedDate,
    string? Equipment, string? BrandModel, string? UseLocation, string? UseDescription);

public sealed record ItemData(
    Guid ProductId, long QuantityMilli, long UnitPriceCents, string NeedDate,
    string? Equipment, string BrandModel, string UseLocation, string UseDescription);

public sealed record ItemResult(ItemData? Data, IReadOnlyDictionary<string, string> Errors)
{
    public bool Ok => Data is not null;
}

public static partial class Items
{
    public const int MaxDrafts = 3;
    public const int MaxNotes = 1000;
    public const int MinProductSearch = 3;
    public const long PhotoMaxBytes = 5 * 1024 * 1024;
    public const string PhotoBucket = "requisition-photos";

    private const long MaxQuantityMilli = 1_000_000_000_000; // 1 bilhão de unidades

    [GeneratedRegex(@"\s")] private static partial Regex Spaces();
    [GeneratedRegex(@"^[0-9]{1,3}(\.[0-9]{3})*,[0-9]{1,3}$|^[0-9]+,[0-9]{1,3}$")] private static partial Regex CommaFormat();
    [GeneratedRegex(@"^[0-9]+(\.[0-9]{1,3})?$")] private static partial Regex DotFormat();

    private static string Text(string? value) => (value ?? "").Trim();

    // "1", "1,5", "1.5", "1.250,75" → milésimos. Até 3 casas; vazio, zero ou inválido: null.
    public static long? ParseQuantity(string? raw)
    {
        var value = Spaces().Replace(raw ?? "", "");
        if (value.Length == 0) return null;
        string normalized;
        if (value.Contains(','))
        {
            if (!CommaFormat().IsMatch(value)) return null;
            normalized = value.Replace(".", "").Replace(",", ".");
        }
        else
        {
            if (!DotFormat().IsMatch(value)) return null;
            normalized = value;
        }
        if (!decimal.TryParse(normalized, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var amount)) return null;
        if (amount > MaxQuantityMilli / 1000m) return null;
        var milli = (long)Math.Round(amount * 1000m, MidpointRounding.AwayFromZero);
        return milli > 0 && milli <= MaxQuantityMilli ? milli : null;
    }

    // 1500 → "1,5"; 2000 → "2"; 1250000 → "1.250".
    public static string FormatQuantity(long milli) => (milli / 1000m).ToString("#,##0.###", Money.PtBr);

    // Valor da linha: quantidade × valor unitário, arredondado ao centavo.
    public static long LineTotal(long quantityMilli, long unitPriceCents) =>
        (long)Math.Round(quantityMilli * (decimal)unitPriceCents / 1000m, MidpointRounding.AwayFromZero);

    public static long RequisitionTotal(IEnumerable<(long QuantityMilli, long UnitPriceCents)> items) =>
        items.Sum(i => LineTotal(i.QuantityMilli, i.UnitPriceCents));

    // unit: a unidade do produto escolhido. "UN" só aceita número inteiro (regra
    // herdada do sistema antigo: ninguém pede meia unidade).
    public static ItemResult Validate(ItemInput input, string today, string? unit)
    {
        var errors = new Dictionary<string, string>();
        var productText = Text(input.ProductId);
        var hasProduct = Guid.TryParse(productText, out var productId);
        if (!hasProduct || unit is null) errors["product"] = "Escolha um produto da lista.";

        var quantity = ParseQuantity(Text(input.Quantity));
        if (quantity is null) errors["quantity"] = "Informe uma quantidade maior que zero (até 3 casas decimais).";
        else if (string.Equals(unit, "UN", StringComparison.OrdinalIgnoreCase) && quantity % 1000 != 0) errors["quantity"] = "Para a unidade UN, use um número inteiro.";

        var price = Money.Parse(Text(input.UnitPrice));
        if (price is null or <= 0) errors["unitPrice"] = "Informe o valor unitário estimado (ex.: 12,50).";

        var needDate = Text(input.NeedDate);
        if (!Dates.IsIsoDate(needDate)) errors["needDate"] = "Informe a data de necessidade.";
        else if (string.CompareOrdinal(needDate, today) < 0) errors["needDate"] = "A data de necessidade não pode ser no passado.";

        var equipment = Text(input.Equipment);
        if (equipment.Length > 60) errors["equipment"] = "Use no máximo 60 caracteres.";
        var brandModel = Text(input.BrandModel);
        if (brandModel.Length == 0 || brandModel.Length > 120) errors["brandModel"] = "Informe marca, modelo ou observação (até 120 caracteres).";
        var useLocation = Text(input.UseLocation);
        if (useLocation.Length == 0 || useLocation.Length > 60) errors["useLocation"] = "Informe o local de uso (até 60 caracteres).";
        var useDescription = Text(input.UseDescription);
        if (useDescription.Length == 0 || useDescription.Length > 160) errors["useDescription"] = "Descreva o uso do item (até 160 caracteres).";

        if (errors.Count > 0) return new ItemResult(null, errors);
        return new ItemResult(
            new ItemData(productId, quantity!.Value, price!.Value, needDate, equipment.Length == 0 ? null : equipment, brandModel, useLocation, useDescription),
            errors);
    }

    public static (bool Ok, string Value, string? Error) ValidateNotes(string? raw)
    {
        var value = Text(raw);
        return value.Length > MaxNotes ? (false, value, $"Use no máximo {MaxNotes} caracteres.") : (true, value, null);
    }

    // Foto do item: tipo e tamanho informados (a assinatura dos bytes é conferida por SniffImageType).
    public static string? ValidatePhoto(string contentType, long size)
    {
        if (contentType is not ("image/png" or "image/jpeg" or "image/webp")) return "Use uma foto PNG, JPG ou WebP.";
        if (size == 0) return "O arquivo está vazio.";
        if (size > PhotoMaxBytes) return "A foto precisa ter até 5 MB.";
        return null;
    }

    // Tipo real pela assinatura dos bytes (não confia na extensão nem no tipo informado).
    public static string? SniffImageType(ReadOnlySpan<byte> bytes)
    {
        if (bytes.Length >= 8 && bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4e && bytes[3] == 0x47) return "image/png";
        if (bytes.Length >= 3 && bytes[0] == 0xff && bytes[1] == 0xd8 && bytes[2] == 0xff) return "image/jpeg";
        if (bytes.Length >= 12 && bytes[..4].SequenceEqual("RIFF"u8) && bytes[8..12].SequenceEqual("WEBP"u8)) return "image/webp";
        return null;
    }

    public static string ExtensionFor(string contentType) => contentType switch
    {
        "image/png" => "png",
        "image/jpeg" => "jpg",
        "image/webp" => "webp",
        _ => "bin",
    };
}
