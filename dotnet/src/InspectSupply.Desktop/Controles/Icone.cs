using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace InspectSupply.Desktop.Controles;

// Ícone de traço fino (Themes/Icons.xaml), desenhado na grade 16x16 e escalado para
// Tamanho. A cor vem do Foreground (herdado), e o visual está em Themes/Controls.xaml.
public sealed class Icone : Control
{
    static Icone()
    {
        FocusableProperty.OverrideMetadata(typeof(Icone), new FrameworkPropertyMetadata(false));
        IsHitTestVisibleProperty.OverrideMetadata(typeof(Icone), new FrameworkPropertyMetadata(false));
    }

    public static readonly DependencyProperty GeometriaProperty =
        DependencyProperty.Register(nameof(Geometria), typeof(Geometry), typeof(Icone), new PropertyMetadata(null));

    public static readonly DependencyProperty TamanhoProperty =
        DependencyProperty.Register(nameof(Tamanho), typeof(double), typeof(Icone), new PropertyMetadata(16.0));

    public static readonly DependencyProperty TracoProperty =
        DependencyProperty.Register(nameof(Traco), typeof(double), typeof(Icone), new PropertyMetadata(1.2));

    public Geometry? Geometria
    {
        get => (Geometry?)GetValue(GeometriaProperty);
        set => SetValue(GeometriaProperty, value);
    }

    public double Tamanho
    {
        get => (double)GetValue(TamanhoProperty);
        set => SetValue(TamanhoProperty, value);
    }

    public double Traco
    {
        get => (double)GetValue(TracoProperty);
        set => SetValue(TracoProperty, value);
    }
}
