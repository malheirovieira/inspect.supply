using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;
using P = InspectSupply.Domain.Perfil.Perfil;

namespace InspectSupply.Desktop.ViewModels;

// Foto escolhida no computador (bytes + nome + tipo).
public sealed record FotoEscolhida(byte[] Bytes, string NomeArquivo);

// "Meu perfil" (docs/design/prototipo/PerfilMenu.dc.html, especificação 5.1): nome de
// exibição, foto e troca de senha. Setor e perfil de acesso são só leitura (definidos pela TI).
// O que depende da API ou do Windows chega por funções, para o ViewModel ser testável.
public sealed partial class PerfilViewModel : ObservableObject
{
    private readonly Func<string, (byte[] Bytes, string FileName, string ContentType)?, bool, Task<ProfileResult>> _salvarPerfil;
    private readonly Func<string, string, Task<string?>> _trocarSenha;
    private readonly Func<FotoEscolhida?> _escolherFoto;
    private readonly string _nomeInicial;
    private readonly string? _fotoInicial;

    public PerfilViewModel(
        MeResponse me,
        Func<string, (byte[] Bytes, string FileName, string ContentType)?, bool, Task<ProfileResult>> salvarPerfil,
        Func<string, string, Task<string?>> trocarSenha,
        Func<FotoEscolhida?> escolherFoto)
    {
        _salvarPerfil = salvarPerfil;
        _trocarSenha = trocarSenha;
        _escolherFoto = escolherFoto;
        _nomeInicial = me.DisplayName;
        _fotoInicial = me.AvatarUrl;
        _nome = me.DisplayName;
        Email = me.Email;
        PerfilAcesso = Roles.Labels.TryGetValue(me.Role, out var papel) ? papel : me.Role;
        Setor = me.Departments is { Count: > 0 } setores ? string.Join(", ", setores) : PerfilAcesso;
        _foto = me.AvatarUrl;
    }

    public string Email { get; }
    public string Setor { get; }
    public string PerfilAcesso { get; }
    public string SeloPerfil => $"Perfil: {PerfilAcesso}";
    public string Subtitulo => $"{(string.IsNullOrWhiteSpace(Nome) ? _nomeInicial : Nome.Trim())} · {Setor}";
    public string SetorEPerfil => Setor == PerfilAcesso ? PerfilAcesso : $"{Setor} · {PerfilAcesso}";

    public event Action? Fechou;
    public event Action<ProfileResult>? Salvou;
    public event Action? PediuSair;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(Subtitulo))]
    private string _nome;

    // Foto mostrada: URL (a salva) ou bytes (a escolhida agora, antes de salvar).
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(TemFoto))]
    private object? _foto;

    private FotoEscolhida? _fotoNova;
    private bool _removerFoto;

    public bool TemFoto => Foto is not null;

    [ObservableProperty] private string _senhaAtual = "";
    [ObservableProperty] private string _novaSenha = "";
    [ObservableProperty] private string _confirmacaoSenha = "";

    [ObservableProperty] private string? _erro;
    [ObservableProperty] private string? _erroFoto;
    [ObservableProperty] private string? _erroSenhaAtual;
    [ObservableProperty] private string? _erroNovaSenha;
    [ObservableProperty] private string? _erroConfirmacao;

    [ObservableProperty]
    [NotifyCanExecuteChangedFor(nameof(SalvarCommand))]
    private bool _salvando;

    [RelayCommand]
    private void EnviarFoto()
    {
        ErroFoto = null;
        if (_escolherFoto() is not { } escolhida) return;
        if (escolhida.Bytes.Length > P.MaxBytesFoto) { ErroFoto = "A foto precisa ter até 2 MB."; return; }
        if (P.TipoDaImagem(escolhida.Bytes) is null) { ErroFoto = "Use uma imagem PNG, JPG ou WEBP."; return; }
        _fotoNova = escolhida;
        _removerFoto = false;
        Foto = escolhida.Bytes;
    }

    [RelayCommand]
    private void RemoverFoto()
    {
        ErroFoto = null;
        _fotoNova = null;
        _removerFoto = _fotoInicial is not null;
        Foto = null;
    }

    [RelayCommand]
    private void Fechar() => Fechou?.Invoke();

    [RelayCommand]
    private void Sair() => PediuSair?.Invoke();

    private bool PodeSalvar() => !Salvando;

    [RelayCommand(CanExecute = nameof(PodeSalvar))]
    private async Task SalvarAsync()
    {
        Erro = ErroFoto = ErroSenhaAtual = ErroNovaSenha = ErroConfirmacao = null;

        var nome = P.LerNomeExibicao(Nome);
        if (!nome.Ok) { Erro = nome.Erro; return; }
        if (P.ValidarTrocaDeSenha(SenhaAtual, NovaSenha, ConfirmacaoSenha) is { } erroSenha)
        {
            switch (erroSenha.Campo)
            {
                case "atual": ErroSenhaAtual = erroSenha.Mensagem; break;
                case "nova": ErroNovaSenha = erroSenha.Mensagem; break;
                default: ErroConfirmacao = erroSenha.Mensagem; break;
            }
            return;
        }

        Salvando = true;
        try
        {
            var mudouPerfil = (nome.Valor ?? "") != _nomeInicial.Trim() || _fotoNova is not null || _removerFoto;
            ProfileResult? resultado = null;
            if (mudouPerfil)
            {
                (byte[], string, string)? arquivo = _fotoNova is { } f ? (f.Bytes, f.NomeArquivo, P.TipoDaImagem(f.Bytes)!) : null;
                resultado = await _salvarPerfil(nome.Valor ?? "", arquivo, _removerFoto);
                if (!resultado.Ok) { Erro = resultado.Error; return; }
            }

            if (P.QuerTrocarSenha(SenhaAtual, NovaSenha, ConfirmacaoSenha))
            {
                var erro = await _trocarSenha(NovaSenha, SenhaAtual);
                if (erro is not null)
                {
                    if (erro.Contains("atual", StringComparison.OrdinalIgnoreCase)) ErroSenhaAtual = erro; else ErroNovaSenha = erro;
                    if (resultado is not null) Salvou?.Invoke(resultado); // o nome/foto já foram salvos
                    return;
                }
            }

            if (resultado is not null) Salvou?.Invoke(resultado);
            Fechou?.Invoke();
        }
        finally
        {
            Salvando = false;
        }
    }
}
