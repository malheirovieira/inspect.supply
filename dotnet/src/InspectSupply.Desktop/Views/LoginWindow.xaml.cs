using System.Windows;
using InspectSupply.Desktop.Services;

namespace InspectSupply.Desktop.Views;

public partial class LoginWindow : Window
{
    public event Action? SignedIn;

    public LoginWindow()
    {
        InitializeComponent();
        Loaded += (_, _) => Email.Focus();
    }

    private async void OnSignIn(object sender, RoutedEventArgs e)
    {
        Error.Text = "";
        var email = Email.Text.Trim();
        if (email.Length == 0 || Password.Password.Length == 0) { Error.Text = "Informe e-mail e senha."; return; }
        SignIn.IsEnabled = false;
        SignIn.Content = "Entrando...";
        var error = await ApiClient.Current.LoginAsync(email, Password.Password, Remember.IsChecked == true);
        SignIn.IsEnabled = true;
        SignIn.Content = "Entrar";
        if (error is not null) { Error.Text = error; Password.Clear(); Password.Focus(); return; }
        SignedIn?.Invoke();
    }

    private void OnForgot(object sender, RoutedEventArgs e)
    {
        Heading.Text = "Recuperar senha";
        Subheading.Text = "Enviaremos um link para você criar uma nova senha.";
        RecoverEmail.Text = Email.Text;
        LoginPanel.Visibility = Visibility.Collapsed;
        RecoverPanel.Visibility = Visibility.Visible;
        RecoverInfo.Visibility = Visibility.Collapsed;
        RecoverEmail.Focus();
    }

    private void OnBack(object sender, RoutedEventArgs e)
    {
        Heading.Text = "Entrar";
        Subheading.Text = "Use o e-mail e a senha da sua conta Inspect.";
        RecoverPanel.Visibility = Visibility.Collapsed;
        LoginPanel.Visibility = Visibility.Visible;
    }

    private async void OnSendLink(object sender, RoutedEventArgs e)
    {
        var email = RecoverEmail.Text.Trim();
        if (!email.Contains('@')) { RecoverInfo.Text = "Informe um e-mail válido."; RecoverInfo.Visibility = Visibility.Visible; return; }
        SendLink.IsEnabled = false;
        RecoverInfo.Text = await ApiClient.Current.RecoverAsync(email) ?? "";
        RecoverInfo.Visibility = Visibility.Visible;
        SendLink.IsEnabled = true;
    }
}
