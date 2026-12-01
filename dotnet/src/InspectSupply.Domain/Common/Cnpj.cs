namespace InspectSupply.Domain.Common;

// CNPJ: máscara e validação pelos dígitos verificadores (módulo 11). Cálculo
// local: confirma que o número é bem formado, não que a empresa existe.
public static class Cnpj
{
    public static string Digits(string? value)
    {
        var digits = new string((value ?? "").Where(char.IsAsciiDigit).ToArray());
        return digits.Length > 14 ? digits[..14] : digits;
    }

    // 00.000.000/0000-00, montado conforme os dígitos vão sendo digitados.
    public static string Format(string? value)
    {
        var d = Digits(value);
        if (d.Length <= 2) return d;
        if (d.Length <= 5) return $"{d[..2]}.{d[2..]}";
        if (d.Length <= 8) return $"{d[..2]}.{d[2..5]}.{d[5..]}";
        if (d.Length <= 12) return $"{d[..2]}.{d[2..5]}.{d[5..8]}/{d[8..]}";
        return $"{d[..2]}.{d[2..5]}.{d[5..8]}/{d[8..12]}-{d[12..]}";
    }

    private static int CheckDigit(string baseDigits)
    {
        // Pesos 5..2,9..2 (12 dígitos) ou 6..2,9..2 (13 dígitos).
        var weight = baseDigits.Length - 7;
        var sum = 0;
        foreach (var ch in baseDigits)
        {
            sum += (ch - '0') * weight;
            weight = weight == 2 ? 9 : weight - 1;
        }
        var rest = sum % 11;
        return rest < 2 ? 0 : 11 - rest;
    }

    public static bool IsValid(string? value)
    {
        var d = new string((value ?? "").Where(char.IsAsciiDigit).ToArray());
        if (d.Length != 14) return false;
        // Sequências repetidas passam no cálculo mas não são CNPJ válidos.
        if (d.All(c => c == d[0])) return false;
        return CheckDigit(d[..12]) == d[12] - '0' && CheckDigit(d[..13]) == d[13] - '0';
    }
}
