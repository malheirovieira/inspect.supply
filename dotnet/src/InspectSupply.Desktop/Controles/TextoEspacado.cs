using System.Globalization;
using System.Windows;
using System.Windows.Documents;
using System.Windows.Media;

namespace InspectSupply.Desktop.Controles;

// Texto com espaçamento entre letras (letter-spacing do protótipo), que o TextBlock do
// WPF não tem. Espacamento em milésimos de em: 60 = 0,06em; -30 = -0,03em.
// Fonte, tamanho, peso e cor são herdados como num TextBlock.
public sealed class TextoEspacado : FrameworkElement
{
    public static readonly DependencyProperty TextoProperty = DependencyProperty.Register(
        nameof(Texto), typeof(string), typeof(TextoEspacado),
        new FrameworkPropertyMetadata("", FrameworkPropertyMetadataOptions.AffectsMeasure | FrameworkPropertyMetadataOptions.AffectsRender));

    public static readonly DependencyProperty EspacamentoProperty = DependencyProperty.Register(
        nameof(Espacamento), typeof(int), typeof(TextoEspacado),
        new FrameworkPropertyMetadata(0, FrameworkPropertyMetadataOptions.AffectsMeasure | FrameworkPropertyMetadataOptions.AffectsRender));

    public static readonly DependencyProperty MaiusculasProperty = DependencyProperty.Register(
        nameof(Maiusculas), typeof(bool), typeof(TextoEspacado),
        new FrameworkPropertyMetadata(false, FrameworkPropertyMetadataOptions.AffectsMeasure | FrameworkPropertyMetadataOptions.AffectsRender));

    public static readonly DependencyProperty FontFamilyProperty = TextElement.FontFamilyProperty.AddOwner(typeof(TextoEspacado),
        new FrameworkPropertyMetadata(SystemFonts.MessageFontFamily, FrameworkPropertyMetadataOptions.Inherits | FrameworkPropertyMetadataOptions.AffectsMeasure | FrameworkPropertyMetadataOptions.AffectsRender));

    public static readonly DependencyProperty FontSizeProperty = TextElement.FontSizeProperty.AddOwner(typeof(TextoEspacado),
        new FrameworkPropertyMetadata(SystemFonts.MessageFontSize, FrameworkPropertyMetadataOptions.Inherits | FrameworkPropertyMetadataOptions.AffectsMeasure | FrameworkPropertyMetadataOptions.AffectsRender));

    public static readonly DependencyProperty FontWeightProperty = TextElement.FontWeightProperty.AddOwner(typeof(TextoEspacado),
        new FrameworkPropertyMetadata(FontWeights.Normal, FrameworkPropertyMetadataOptions.Inherits | FrameworkPropertyMetadataOptions.AffectsMeasure | FrameworkPropertyMetadataOptions.AffectsRender));

    public static readonly DependencyProperty ForegroundProperty = TextElement.ForegroundProperty.AddOwner(typeof(TextoEspacado),
        new FrameworkPropertyMetadata(Brushes.Black, FrameworkPropertyMetadataOptions.Inherits | FrameworkPropertyMetadataOptions.AffectsRender));

    public string Texto { get => (string)GetValue(TextoProperty); set => SetValue(TextoProperty, value); }
    public int Espacamento { get => (int)GetValue(EspacamentoProperty); set => SetValue(EspacamentoProperty, value); }
    public bool Maiusculas { get => (bool)GetValue(MaiusculasProperty); set => SetValue(MaiusculasProperty, value); }
    public FontFamily FontFamily { get => (FontFamily)GetValue(FontFamilyProperty); set => SetValue(FontFamilyProperty, value); }
    public double FontSize { get => (double)GetValue(FontSizeProperty); set => SetValue(FontSizeProperty, value); }
    public FontWeight FontWeight { get => (FontWeight)GetValue(FontWeightProperty); set => SetValue(FontWeightProperty, value); }
    public Brush Foreground { get => (Brush)GetValue(ForegroundProperty); set => SetValue(ForegroundProperty, value); }

    private string Conteudo => Maiusculas ? (Texto ?? "").ToUpper(CultureInfo.CurrentCulture) : Texto ?? "";

    private FormattedText Formatar(string s) => new(
        s, CultureInfo.CurrentUICulture, FlowDirection.LeftToRight,
        new Typeface(FontFamily, FontStyles.Normal, FontWeight, FontStretches.Normal),
        FontSize, Foreground, VisualTreeHelper.GetDpi(this).PixelsPerDip);

    private double Extra => FontSize * Espacamento / 1000.0;

    protected override Size MeasureOverride(Size availableSize)
    {
        var texto = Conteudo;
        if (texto.Length == 0) return new Size(0, Formatar(" ").Height);
        var largura = 0.0;
        foreach (var ch in texto) largura += Formatar(ch.ToString()).WidthIncludingTrailingWhitespace;
        largura += Extra * (texto.Length - 1);
        return new Size(Math.Max(0, largura), Formatar(texto).Height);
    }

    protected override void OnRender(DrawingContext dc)
    {
        var x = 0.0;
        foreach (var ch in Conteudo)
        {
            var f = Formatar(ch.ToString());
            dc.DrawText(f, new Point(x, 0));
            x += f.WidthIncludingTrailingWhitespace + Extra;
        }
    }
}
