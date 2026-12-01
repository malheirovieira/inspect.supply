using System.Globalization;
using System.Text.RegularExpressions;

namespace InspectSupply.Domain.Common;

// Dinheiro: "1.234,56" ↔ 123456 centavos (mesma regra de lib/requisicoes/setup.ts).
public static partial class Money
{
    public const long MaxCents = 100_000_000_000; // R$ 1 bilhão
    public static readonly CultureInfo PtBr = CultureInfo.GetCultureInfo("pt-BR");

    [GeneratedRegex(@"R\$|\s")] private static partial Regex Noise();
    [GeneratedRegex(@"^[0-9]{1,3}(\.[0-9]{3})*,[0-9]{1,2}$|^[0-9]+,[0-9]{1,2}$")] private static partial Regex CommaFormat();
    [GeneratedRegex(@"^[0-9]{1,3}(\.[0-9]{3})+$|^[0-9]+(\.[0-9]{1,2})?$")] private static partial Regex DotFormat();
    [GeneratedRegex(@"^[0-9]{1,3}(\.[0-9]{3})+$")] private static partial Regex ThousandsOnly();

    // Aceita "1.234,56", "1234,56", "1234.56", "R$ 500" e "500". Vazio ou inválido: null.
    public static long? Parse(string? raw)
    {
        var value = Noise().Replace(raw ?? "", "");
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
            // "1.234" (milhar) vs "12.5" (decimal): três dígitos depois do ponto = milhar.
            normalized = ThousandsOnly().IsMatch(value) ? value.Replace(".", "") : value;
        }
        if (!decimal.TryParse(normalized, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var amount)) return null;
        var cents = (long)Math.Round(amount * 100m, MidpointRounding.AwayFromZero);
        return cents <= MaxCents ? cents : null;
    }

    // 123456 → "1.234,56" (para campos); com `currency`, "R$ 1.234,56".
    public static string Format(long cents, bool currency = false)
    {
        var value = (cents / 100m).ToString("N2", PtBr);
        return currency ? $"R$ {value}" : value;
    }
}
