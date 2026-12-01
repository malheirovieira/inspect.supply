using System.Windows;

namespace InspectSupply.Desktop.Controles;

// Propriedades anexadas usadas pelos estilos de Themes/Controls.xaml:
// Raio (canto do template), Placeholder (texto de exemplo do campo) e Ativo
// (módulo da janela ativa: só o texto fica laranja).
public static class Ui
{
    public static readonly DependencyProperty RaioProperty =
        DependencyProperty.RegisterAttached("Raio", typeof(CornerRadius), typeof(Ui), new FrameworkPropertyMetadata(default(CornerRadius)));

    public static CornerRadius GetRaio(DependencyObject d) => (CornerRadius)d.GetValue(RaioProperty);
    public static void SetRaio(DependencyObject d, CornerRadius value) => d.SetValue(RaioProperty, value);

    public static readonly DependencyProperty PlaceholderProperty =
        DependencyProperty.RegisterAttached("Placeholder", typeof(string), typeof(Ui), new FrameworkPropertyMetadata(null));

    public static string? GetPlaceholder(DependencyObject d) => (string?)d.GetValue(PlaceholderProperty);
    public static void SetPlaceholder(DependencyObject d, string? value) => d.SetValue(PlaceholderProperty, value);

    // Contorno dos campos ao passar o mouse e com foco (a busca usa cinza; os demais, laranja no foco).
    public static readonly DependencyProperty BordaHoverProperty =
        DependencyProperty.RegisterAttached("BordaHover", typeof(System.Windows.Media.Brush), typeof(Ui), new FrameworkPropertyMetadata(null));

    public static System.Windows.Media.Brush? GetBordaHover(DependencyObject d) => (System.Windows.Media.Brush?)d.GetValue(BordaHoverProperty);
    public static void SetBordaHover(DependencyObject d, System.Windows.Media.Brush? value) => d.SetValue(BordaHoverProperty, value);

    public static readonly DependencyProperty BordaFocoProperty =
        DependencyProperty.RegisterAttached("BordaFoco", typeof(System.Windows.Media.Brush), typeof(Ui), new FrameworkPropertyMetadata(null));

    public static System.Windows.Media.Brush? GetBordaFoco(DependencyObject d) => (System.Windows.Media.Brush?)d.GetValue(BordaFocoProperty);
    public static void SetBordaFoco(DependencyObject d, System.Windows.Media.Brush? value) => d.SetValue(BordaFocoProperty, value);

    public static readonly DependencyProperty AtivoProperty =
        DependencyProperty.RegisterAttached("Ativo", typeof(bool), typeof(Ui), new FrameworkPropertyMetadata(false));

    public static bool GetAtivo(DependencyObject d) => (bool)d.GetValue(AtivoProperty);
    public static void SetAtivo(DependencyObject d, bool value) => d.SetValue(AtivoProperty, value);
}
