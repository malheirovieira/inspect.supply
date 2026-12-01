using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

namespace InspectSupply.Desktop.ViewModels;

// Link da tela de login. Sem URL configurada, aparece como texto comum.
public sealed record LinkLogin(string Texto, string? Url)
{
    public bool TemUrl => Url is not null;
}

// Login do protótipo (Main.dc.html; pedido de 01/12/2026: "exatamente assim"): Login, Senha
// com olho, "Esqueceu a senha?", Entrar, links de ticket/WhatsApp, termos e rodapé.
// As URLs vêm do appsettings.json; a API entra por funções para os testes.
public sealed partial class LoginViewModel : ObservableObject
{
    private readonly Func<string, string, bool, Task<string?>> _entrar;
    private readonly Func<string, Task<string?>> _recuperar;

    public event Action? Entrou;
    public event Action? PediuFocoSenha;
    public event Action<string>? PediuAbrirLink;

    // url: chave do appsettings ("Suporte:UrlTicket", "Links:Contrato"...) -> URL ou null.
    public LoginViewModel(Func<string, string, bool, Task<string?>> entrar, Func<string, Task<string?>> recuperar, Func<string, string?> url)
    {
        _entrar = entrar;
        _recuperar = recuperar;
        LinkLogin L(string texto, string chave) => new(texto, Limpar(url(chave)));
        Ticket = L("ticket", "Suporte:UrlTicket");
        WhatsApp = L("WhatsApp", "Suporte:UrlWhatsApp");
        Contrato = L("Contrato do Usuário", "Links:Contrato");
        Privacidade = L("Política de Privacidade", "Links:Privacidade");
        Cookies = L("Política de Cookies", "Links:Cookies");
        Rodape =
        [
            Contrato,
            L("Política de Privacidade do SUPPLY", "Links:Privacidade"),
            L("Diretrizes da Comunidade", "Links:Diretrizes"),
            Cookies,
            L("Política de Direitos Autorais", "Links:DireitosAutorais"),
            L("Enviar feedback", "Links:Feedback"),
        ];
    }

    private static string? Limpar(string? url) => string.IsNullOrWhiteSpace(url) ? null : url.Trim();

    public LinkLogin Ticket { get; }
    public LinkLogin WhatsApp { get; }
    public LinkLogin Contrato { get; }
    public LinkLogin Privacidade { get; }
    public LinkLogin Cookies { get; }
    public IReadOnlyList<LinkLogin> Rodape { get; }
    public string Direitos => $"SUPPLY © {DateTime.Now.Year}";

    [ObservableProperty] private string _email = "";
    [ObservableProperty] private string _senha = "";
    [ObservableProperty] private string? _erro;
    [ObservableProperty] private string? _aviso;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(DicaOlho))]
    private bool _senhaVisivel;

    [ObservableProperty]
    [NotifyCanExecuteChangedFor(nameof(EntrarCommand), nameof(EsqueciSenhaCommand))]
    private bool _ocupado;

    // A sessão fica salva neste computador (refresh token com DPAPI), como antes.
    public bool Lembrar { get; set; } = true;

    public string DicaOlho => SenhaVisivel ? "Ocultar senha" : "Mostrar senha";

    private bool Livre() => !Ocupado;

    [RelayCommand(CanExecute = nameof(Livre))]
    private async Task EntrarAsync()
    {
        Erro = null;
        Aviso = null;
        var email = Email.Trim();
        if (email.Length == 0 || Senha.Length == 0) { Erro = "Informe o login e a senha."; return; }
        Ocupado = true;
        string? erro;
        try { erro = await _entrar(email, Senha, Lembrar); }
        finally { Ocupado = false; }
        Senha = "";
        if (erro is not null)
        {
            Erro = erro;
            PediuFocoSenha?.Invoke();
            return;
        }
        Entrou?.Invoke();
    }

    [RelayCommand]
    private void AlternarSenha() => SenhaVisivel = !SenhaVisivel;

    // "Esqueceu a senha?": envia o link de redefinição para o e-mail digitado em Login.
    [RelayCommand(CanExecute = nameof(Livre))]
    private async Task EsqueciSenhaAsync()
    {
        Erro = null;
        Aviso = null;
        var email = Email.Trim();
        if (!email.Contains('@')) { Erro = "Digite seu e-mail no campo Login para receber o link de redefinição."; return; }
        Ocupado = true;
        try { Aviso = await _recuperar(email); }
        finally { Ocupado = false; }
    }

    private static bool PodeAbrir(LinkLogin? link) => link?.TemUrl == true;

    [RelayCommand(CanExecute = nameof(PodeAbrir))]
    private void AbrirLink(LinkLogin? link)
    {
        if (link?.Url is { } url) PediuAbrirLink?.Invoke(url);
    }
}
