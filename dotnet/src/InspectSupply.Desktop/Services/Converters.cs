using System.Globalization;
using System.Windows;
using System.Windows.Data;
using System.Windows.Media;
using InspectSupply.Domain.Common;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Desktop.Services;

// Formatos da tela (pt-BR): dinheiro em centavos, quantidade em milésimos,
// dia AAAA-MM-DD e status com rótulo e cor.
public static class Fmt
{
    public static string Money(long? cents) => cents is { } c ? InspectSupply.Domain.Common.Money.Format(c, currency: true) : "—";
    public static string Quantity(long milli) => Items.FormatQuantity(milli);
    public static string Day(string? iso) => string.IsNullOrEmpty(iso) ? "—" : Dates.Br(iso);
    public static string When(DateTimeOffset? value) => value is { } v ? v.ToLocalTime().ToString("dd/MM/yyyy HH:mm", Domain.Common.Money.PtBr) : "—";

    public static string StatusLabel(string status, string? stage) =>
        status == Status.EmAprovacao && stage is not null ? $"Em aprovação ({(stage == Stage.Gestor ? "gestor" : "Diretoria")})" : Status.Label(status);

    // Mesmos tons de lib/requisicoes/items.ts (STATUS_TONES).
    public static (Brush Fore, Brush Back) Tone(string status) => status switch
    {
        Status.Devolvida => (Brush("#B91C1C"), Brush("#FEF2F2")),
        Status.EmAprovacao or Status.AguardandoCompra or Status.Comprada or Status.RecebidaParcial => (Brush("#0F5BA8"), Brush("#E8F1FB")),
        Status.Concluida => (Brush("#107C10"), Brush("#EAF6EA")),
        _ => (Brush("#4B5563"), Brush("#ECEEF0")),
    };

    private static readonly Dictionary<string, SolidColorBrush> Brushes = [];
    private static SolidColorBrush Brush(string hex)
    {
        if (!Brushes.TryGetValue(hex, out var brush))
        {
            brush = new SolidColorBrush((Color)ColorConverter.ConvertFromString(hex));
            brush.Freeze();
            Brushes[hex] = brush;
        }
        return brush;
    }
}

public sealed class MoneyConverter : IValueConverter
{
    public object Convert(object? value, Type targetType, object? parameter, CultureInfo culture) => Fmt.Money(value as long?);
    public object ConvertBack(object? value, Type targetType, object? parameter, CultureInfo culture) => DependencyProperty.UnsetValue;
}

public sealed class DayConverter : IValueConverter
{
    public object Convert(object? value, Type targetType, object? parameter, CultureInfo culture) => Fmt.Day(value as string);
    public object ConvertBack(object? value, Type targetType, object? parameter, CultureInfo culture) => DependencyProperty.UnsetValue;
}

public sealed class WhenConverter : IValueConverter
{
    public object Convert(object? value, Type targetType, object? parameter, CultureInfo culture) => Fmt.When(value as DateTimeOffset?);
    public object ConvertBack(object? value, Type targetType, object? parameter, CultureInfo culture) => DependencyProperty.UnsetValue;
}

public sealed class BoolToVisibility : IValueConverter
{
    public object Convert(object? value, Type targetType, object? parameter, CultureInfo culture)
    {
        var visible = value switch { bool b => b, int i => i > 0, string s => s.Length > 0, null => false, _ => true };
        if (parameter as string == "invert") visible = !visible;
        return visible ? Visibility.Visible : Visibility.Collapsed;
    }
    public object ConvertBack(object? value, Type targetType, object? parameter, CultureInfo culture) => DependencyProperty.UnsetValue;
}
