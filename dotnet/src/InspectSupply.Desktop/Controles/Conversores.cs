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

// Texto em caixa baixa (abas dos módulos e faixa, pedido de 02/12/2026): o nome continua
// com maiúscula no ViewModel e na pesquisa; só a barra mostra tudo minúsculo.
public sealed class CaixaBaixaConverter : IValueConverter
{
    public object? Convert(object? value, Type targetType, object? parameter, CultureInfo culture) =>
        value is string texto ? texto.ToLower(CultureInfo.GetCultureInfo("pt-BR")) : value;

    public object ConvertBack(object? value, Type targetType, object? parameter, CultureInfo culture) => DependencyProperty.UnsetValue;
}

// Foto: URL (string) ou bytes (byte[]) -> imagem. Falha de carga vira "sem foto".
public sealed class ImagemConverter : IValueConverter
{
    public object? Convert(object? value, Type targetType, object? parameter, CultureInfo culture)
    {
        try
        {
            var imagem = new System.Windows.Media.Imaging.BitmapImage();
            imagem.BeginInit();
            imagem.CacheOption = System.Windows.Media.Imaging.BitmapCacheOption.OnLoad;
            switch (value)
            {
                case byte[] bytes: imagem.StreamSource = new System.IO.MemoryStream(bytes); break;
                case string url when Uri.TryCreate(url, UriKind.Absolute, out var uri): imagem.UriSource = uri; break;
                default: return null;
            }
            imagem.EndInit();
            return imagem;
        }
        catch (Exception ex) when (ex is NotSupportedException or System.IO.IOException or ArgumentException or InvalidOperationException)
        {
            return null;
        }
    }

    public object ConvertBack(object? value, Type targetType, object? parameter, CultureInfo culture) => DependencyProperty.UnsetValue;
}

public sealed class InverterBoolConverter : IValueConverter
{
    public object Convert(object? value, Type targetType, object? parameter, CultureInfo culture) => value is not true;
    public object ConvertBack(object? value, Type targetType, object? parameter, CultureInfo culture) => value is not true;
}

// Deslocamento horizontal de um Popup: alinha a borda esquerda do painel (largura P) com a
// do botão, ou a direita com a direita (Relatórios, Parametrização, sino).
// Valores: [larguraBotao, alinharDireita, P]. (Medido: a margem da sombra não desloca o painel.)
public sealed class DeslocamentoPainelConverter : IMultiValueConverter
{
    public object Convert(object[] values, Type targetType, object? parameter, CultureInfo culture)
    {
        var botao = values.Length > 0 && values[0] is double b ? b : 0;
        var direita = values.Length > 1 && values[1] is true;
        var painel = values.Length > 2 && values[2] is double p ? p : 0;
        return direita ? botao - painel : 0.0;
    }

    public object[] ConvertBack(object value, Type[] targetTypes, object? parameter, CultureInfo culture) => throw new NotSupportedException();
}
