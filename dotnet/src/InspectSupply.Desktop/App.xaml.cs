using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Threading;
using InspectSupply.Desktop.Services;
using InspectSupply.Desktop.ViewModels;
using InspectSupply.Desktop.Views;
using InspectSupply.Desktop.Views.Shell;

namespace InspectSupply.Desktop;

// Início: tenta a sessão salva; sem ela, a tela de login. Com troca de senha
// obrigatória (primeiro acesso), pede a nova senha antes de abrir o sistema.
public partial class App : Application
{
    private MainWindow? _shell;

    protected override async void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        DispatcherUnhandledException += OnUnhandled;
        ApiClient.Initialize(ReadApiUrl());
        ApiClient.Current.SessionExpired += () => Dispatcher.InvokeAsync(ShowLogin);

        if (await ApiClient.Current.TryResumeAsync()) OpenShell();
        else ShowLogin();
    }

    // Endereço da API: variável SUPPLY_API_URL ou appsettings.json ao lado do .exe.
    private static Uri ReadApiUrl()
    {
        var fromEnv = Environment.GetEnvironmentVariable("SUPPLY_API_URL");
        if (Uri.TryCreate(fromEnv, UriKind.Absolute, out var envUri)) return envUri;
        try
        {
            var path = Path.Combine(AppContext.BaseDirectory, "appsettings.json");
            using var doc = JsonDocument.Parse(File.ReadAllText(path));
            if (doc.RootElement.TryGetProperty("ApiUrl", out var url) && Uri.TryCreate(url.GetString(), UriKind.Absolute, out var uri)) return uri;
        }
        catch (Exception ex) when (ex is IOException or JsonException) { }
        return new Uri("http://localhost:5180");
    }

    private void ShowLogin()
    {
        // Solta a referência antes de fechar, para o Closed da janela não encerrar o app.
        var shell = _shell;
        _shell = null;
        shell?.Close();
        if (Windows.OfType<LoginWindow>().Any()) return;
        var login = new LoginWindow();
        login.SignedIn += () => { login.Hide(); OpenShell(); login.Close(); };
        login.Closed += (_, _) => { if (_shell is null && !Windows.OfType<ChangePasswordWindow>().Any()) Shutdown(); };
        login.Show();
    }

    private void OpenShell()
    {
        if (ApiClient.Current.Me?.MustChangePassword == true)
        {
            var change = new ChangePasswordWindow(mandatory: true);
            if (change.ShowDialog() != true) { _ = ApiClient.Current.LogoutAsync(); Shutdown(); return; }
        }
        _shell = new MainWindow(new ShellViewModel(ApiClient.Current));
        _shell.SaiuDaConta += ShowLogin;
        _shell.Closed += (_, _) => { if (_shell is not null) Shutdown(); };
        _shell.Show();
    }

    private void OnUnhandled(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        var message = e.Exception is ApiException api ? api.Message : "Algo deu errado. Tente novamente.";
        MessageBox.Show(message, "SUPPLY", MessageBoxButton.OK, MessageBoxImage.Warning);
        e.Handled = true;
    }
}
