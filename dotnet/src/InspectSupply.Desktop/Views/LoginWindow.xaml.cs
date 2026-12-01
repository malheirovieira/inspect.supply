using System.Diagnostics;
using System.Windows;
using InspectSupply.Desktop.Services;
using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Views;

// Janela de login. A lógica está no LoginViewModel; aqui fica só o que é da janela:
// foco nos campos, minimizar, fechar e abrir os links no navegador.
public partial class LoginWindow : Window
{
    public event Action? SignedIn;

    private readonly LoginViewModel _vm;

    // url: chave do appsettings.json ("Suporte:UrlTicket", "Links:Contrato"...) -> URL ou null.
    public LoginWindow(Func<string, string?> url)
    {
        InitializeComponent();
        DataContext = _vm = new LoginViewModel(
            (email, senha, lembrar) => ApiClient.Current.LoginAsync(email, senha, lembrar),
            email => ApiClient.Current.RecoverAsync(email),
            url);
        _vm.Entrou += () => SignedIn?.Invoke();
        _vm.PediuFocoSenha += FocarSenha;
        _vm.PediuAbrirLink += AbrirLink;
        Loaded += (_, _) => Email.Focus();
    }

    private void FocarSenha()
    {
        if (_vm.SenhaVisivel) SenhaAberta.Focus();
        else Senha.Focus();
    }

    // Depois de mostrar/ocultar a senha, o cursor continua no campo, no fim do texto.
    private void OnOlho(object sender, RoutedEventArgs e) =>
        Dispatcher.BeginInvoke(() =>
        {
            FocarSenha();
            SenhaAberta.CaretIndex = SenhaAberta.Text.Length;
        }, System.Windows.Threading.DispatcherPriority.Input);

    private static void AbrirLink(string url)
    {
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
        catch (Exception ex) when (ex is System.ComponentModel.Win32Exception or InvalidOperationException) { }
    }

    private void OnMinimizar(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;

    private void OnFechar(object sender, RoutedEventArgs e) => Close();
}
