using System.Windows;
using System.Windows.Controls;

namespace InspectSupply.Desktop.Controles;

// O PasswordBox não deixa ligar a senha por binding (por segurança). Esta propriedade
// anexada faz a ponte: c:Senha.Valor="{Binding NovaSenha, Mode=TwoWay}".
public static class Senha
{
    public static readonly DependencyProperty ValorProperty = DependencyProperty.RegisterAttached(
        "Valor", typeof(string), typeof(Senha),
        // Padrão null: o primeiro "" vindo do binding já conta como mudança e liga o evento.
        new FrameworkPropertyMetadata(null, FrameworkPropertyMetadataOptions.BindsTwoWayByDefault, AoMudarValor));

    private static readonly DependencyProperty LigadoProperty =
        DependencyProperty.RegisterAttached("Ligado", typeof(bool), typeof(Senha), new PropertyMetadata(false));

    public static string? GetValor(DependencyObject d) => (string?)d.GetValue(ValorProperty);
    public static void SetValor(DependencyObject d, string? value) => d.SetValue(ValorProperty, value);

    private static void AoMudarValor(DependencyObject d, DependencyPropertyChangedEventArgs e)
    {
        if (d is not PasswordBox caixa) return;
        if (!(bool)caixa.GetValue(LigadoProperty))
        {
            caixa.SetValue(LigadoProperty, true);
            caixa.PasswordChanged += (_, _) => SetValor(caixa, caixa.Password);
        }
        var novo = e.NewValue as string ?? "";
        if (caixa.Password != novo) caixa.Password = novo;
    }
}
