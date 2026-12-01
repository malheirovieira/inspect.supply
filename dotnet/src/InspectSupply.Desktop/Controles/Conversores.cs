using System.Globalization;
using System.Windows;
using System.Windows.Data;

namespace InspectSupply.Desktop.Controles;

// Nome de recurso (ex.: "Icone.Compras", vindo do ViewModel) -> o recurso do tema.
public sealed class RecursoConverter : IValueConverter
{
    public object? Convert(object? value, Type targetType, object? parameter, CultureInfo culture) =>
        value is string chave ? Application.Current.TryFindResource(chave) : null;

    public object ConvertBack(object? value, Type targetType, object? parameter, CultureInfo culture) => DependencyProperty.UnsetValue;
}

public sealed class InverterBoolConverter : IValueConverter
{
    public object Convert(object? value, Type targetType, object? parameter, CultureInfo culture) => value is not true;
    public object ConvertBack(object? value, Type targetType, object? parameter, CultureInfo culture) => value is not true;
}

// Deslocamento horizontal de um Popup cujo painel (largura P) tem margem m em volta
// para a sombra: alinha a borda esquerda do painel com a do botão, ou a direita com a
// direita (Relatórios, Parametrização, sino). Valores: [larguraBotao, alinharDireita, P, m].
public sealed class DeslocamentoPainelConverter : IMultiValueConverter
{
    public object Convert(object[] values, Type targetType, object? parameter, CultureInfo culture)
    {
        var botao = values.Length > 0 && values[0] is double b ? b : 0;
        var direita = values.Length > 1 && values[1] is true;
        var painel = values.Length > 2 && values[2] is double p ? p : 0;
        var margem = values.Length > 3 && values[3] is Thickness t ? t.Left : 0;
        return direita ? botao - painel - margem : -margem;
    }

    public object[] ConvertBack(object value, Type[] targetTypes, object? parameter, CultureInfo culture) => throw new NotSupportedException();
}
