using System.Globalization;
using System.Text.RegularExpressions;

namespace InspectSupply.Domain.Common;

// Datas de negócio em AAAA-MM-DD, no horário de São Paulo.
public static partial class Dates
{
    [GeneratedRegex(@"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")] private static partial Regex IsoShape();

    private static readonly TimeZoneInfo SaoPaulo = FindSaoPaulo();

    private static TimeZoneInfo FindSaoPaulo()
    {
        try { return TimeZoneInfo.FindSystemTimeZoneById("America/Sao_Paulo"); }
        catch (TimeZoneNotFoundException) { return TimeZoneInfo.FindSystemTimeZoneById("E. South America Standard Time"); }
    }

    // Hoje em São Paulo, AAAA-MM-DD.
    public static string TodayIso(DateTimeOffset? now = null) =>
        TimeZoneInfo.ConvertTime(now ?? DateTimeOffset.UtcNow, SaoPaulo).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    // Formato e dia existente no calendário.
    public static bool IsIsoDate(string? value) =>
        value is not null && IsoShape().IsMatch(value) &&
        DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);

    public static DateOnly ToDate(string iso) => DateOnly.ParseExact(iso, "yyyy-MM-dd", CultureInfo.InvariantCulture);
    public static string ToIso(DateOnly date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    public static string? ToIso(DateOnly? date) => date is { } d ? ToIso(d) : null;

    // Dia AAAA-MM-DD → DD/MM/AAAA.
    public static string Br(string iso) => string.Join('/', iso.Split('-').Reverse());
}
