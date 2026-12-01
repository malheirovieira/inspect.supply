using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

namespace InspectSupply.Desktop.ViewModels;

// Tela de login no estilo do TOTVS (pedido de 01/12/2026): usuário ou e-mail, senha com
// olho, "Manter conectado", Entrar, Cancelar (fecha o SUPPLY), "Esqueceu sua senha?" e
// Suporte. A API entra por funções para os testes não dependerem do servidor.
public sealed partial class LoginViewModel : ObservableObject
{
    public const string MensagemSemSuporte = "Para suporte, fale com o administrador do SUPPLY.";

    private readonly Func<string, string, bool, Task<string?>> _entrar;
    private readonly Func<string, Task<string?>> _recuperar;
    private readonly string? _urlSuporte;

    // Pedidos para a janela (só visual ou do Windows).
    public event Action? Entrou;
    public event Action? PediuFechar;
    public event Action? PediuFocoSenha;
    public event Action<string>? PediuAbrirLink;

    public LoginViewModel(Func<string, string, bool, Task<string?>> entrar, Func<string, Task<string?>> recuperar, string? urlSuporte)
    {
        _entrar = entrar;
        _recuperar = recuperar;
        _urlSuporte = string.IsNullOrWhiteSpace(urlSuporte) ? null : urlSuporte.Trim();
    }

    [ObservableProperty] private string _email = "";
    [ObservableProperty] private string _senha = "";
    [ObservableProperty] private bool _lembrar;
    [ObservableProperty] private bool _senhaVisivel;
    [ObservableProperty] private string? _erro;
    [ObservableProperty] private string? _aviso;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(TextoEntrar))]
    [NotifyCanExecuteChangedFor(nameof(EntrarCommand))]
    private bool _entrando;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(Entrada), nameof(TextoCancelar), nameof(RotuloEmail), nameof(Saudacao))]
    private bool _recuperando;

    [ObservableProperty]
    [NotifyCanExecuteChangedFor(nameof(EnviarLinkCommand))]
    private bool _enviando;

    public bool Entrada => !Recuperando;
    public string TextoEntrar => Entrando ? "Entrando..." : "Entrar";
    public string TextoCancelar => Recuperando ? "Voltar" : "Cancelar";
    public string Saudacao => Recuperando ? "Recuperar senha" : "Boas-vindas";
    public string RotuloEmail => Recuperando ? "Insira seu E-mail" : "Insira seu Usuário ou E-mail";
    public string DicaOlho => SenhaVisivel ? "Ocultar senha" : "Mostrar senha";

    partial void OnSenhaVisivelChanged(bool value) => OnPropertyChanged(nameof(DicaOlho));
    partial void OnEmailChanged(string value) => Erro = null;
    partial void OnSenhaChanged(string value) { if (!Entrando) Erro = null; }

    private bool PodeEntrar() => !Entrando;

    [RelayCommand(CanExecute = nameof(PodeEntrar))]
    private async Task EntrarAsync()
    {
        Erro = null;
        Aviso = null;
        var email = Email.Trim();
        if (email.Length == 0 || Senha.Length == 0) { Erro = "Informe o usuário ou e-mail e a senha."; return; }
        Entrando = true;
        string? erro;
        try { erro = await _entrar(email, Senha, Lembrar); }
        finally { Entrando = false; }
        if (erro is not null)
        {
            Senha = "";
            Erro = erro;
            PediuFocoSenha?.Invoke();
            return;
        }
        Senha = "";
        Entrou?.Invoke();
    }

    [RelayCommand]
    private void AlternarSenha() => SenhaVisivel = !SenhaVisivel;

    // Cancelar fecha o SUPPLY; na recuperação de senha, volta para o login.
    [RelayCommand]
    private void Cancelar()
    {
        if (Recuperando) { Recuperando = false; Erro = null; Aviso = null; return; }
        PediuFechar?.Invoke();
    }

    [RelayCommand]
    private void EsqueciSenha()
    {
        Recuperando = true;
        Erro = null;
        Aviso = null;
    }

    private bool PodeEnviar() => !Enviando;

    // Envia o link de redefinição para o e-mail digitado.
    [RelayCommand(CanExecute = nameof(PodeEnviar))]
    private async Task EnviarLinkAsync()
    {
        Erro = null;
        Aviso = null;
        var email = Email.Trim();
        if (!email.Contains('@')) { Erro = "Informe um e-mail válido."; return; }
        Enviando = true;
        try { Aviso = await _recuperar(email); }
        finally { Enviando = false; }
    }

    [RelayCommand]
    private void Suporte()
    {
        if (_urlSuporte is null) { Erro = null; Aviso = MensagemSemSuporte; return; }
        PediuAbrirLink?.Invoke(_urlSuporte);
    }
}
