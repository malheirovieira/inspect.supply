using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using InspectSupply.Desktop.Views;

namespace InspectSupply.Desktop.ViewModels;

// Conteúdo das abas. Cada tipo tem um DataTemplate na janela principal.

// Lista de Requisições já pronta (Solicitação de compra, Aprovação, Pedido, Conferência).
// A lista (ListPage) escuta PediuAtualizacao para recarregar pelo botão Atualizar / F5.
public sealed partial class TelaRequisicoesViewModel(ListMode modo) : ObservableObject, ITelaAtualizavel
{
    public ListMode Modo { get; } = modo;

    // Chave da tela na janela de filtros (filtros salvos são por tela).
    public string Tela => Modo switch
    {
        ListMode.Approvals => Domain.Filtros.Filtros.TelaAprovacao,
        ListMode.PurchaseQueue => Domain.Filtros.Filtros.TelaPedido,
        ListMode.ReceiptQueue => Domain.Filtros.Filtros.TelaConferencia,
        ListMode.Pending => Domain.Filtros.Filtros.TelaPendentes,
        ListMode.Rejected => Domain.Filtros.Filtros.TelaRecusados,
        ListMode.Deliveries => Domain.Filtros.Filtros.TelaEntregas,
        _ => Domain.Filtros.Filtros.TelaSolicitacao,
    };

    public event Action? PediuAtualizacao;
    public event Action<TelaRequisicoesViewModel>? PediuFiltro;

    public void Atualizar() => PediuAtualizacao?.Invoke();

    // Filtro aplicado (condições da janela de filtros) e o nome, se veio de um filtro salvo.
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(TemFiltro), nameof(ResumoFiltro))]
    private IReadOnlyList<Domain.Filtros.Condicao> _filtro = [];

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(ResumoFiltro))]
    private string? _nomeFiltro;

    public bool TemFiltro => Filtro.Count > 0;

    // "Filtro: Compras do mês" ou "2 condições" (dica com as condições por extenso).
    public string ResumoFiltro => !TemFiltro ? "" : NomeFiltro is { Length: > 0 } nome ? nome : Filtro.Count == 1 ? "1 condição" : $"{Filtro.Count} condições";
    public string DescricaoFiltro => string.Join("\n", Filtro.Select(c => Domain.Filtros.Filtros.Descrever(Domain.Filtros.Filtros.CamposRequisicoes, c)));

    // Dica do botão de filtro: "Filtros" ou o filtro aplicado com as condições.
    public string DicaFiltro => !TemFiltro ? "Filtros" : $"Filtro aplicado: {ResumoFiltro}\n{DescricaoFiltro}";

    [RelayCommand]
    private void AbrirFiltro() => PediuFiltro?.Invoke(this);

    public void AplicarFiltro(IReadOnlyList<Domain.Filtros.Condicao> condicoes, string? nome)
    {
        Filtro = condicoes;
        NomeFiltro = condicoes.Count == 0 ? null : nome;
        OnPropertyChanged(nameof(DescricaoFiltro));
        OnPropertyChanged(nameof(DicaFiltro));
        Atualizar();
    }
}

// Tela ainda não desenhada ("Em breve"): caminho, título, descrição e o cartão tracejado.
public sealed partial class TelaPendenteViewModel(string titulo, string modulo, string descricao) : ObservableObject, ITelaComAlteracoes
{
    public string Titulo { get; } = titulo;
    public string Modulo { get; } = modulo;
    public string Descricao { get; } = descricao;
    public string Caminho => Modulo == Titulo ? Titulo : $"{Modulo} › {Titulo}";

    // Botão "Simular uma alteração não salva" só na compilação Debug (para testar a confirmação).
#if DEBUG
    public bool MostrarSimulacao => true;
#else
    public bool MostrarSimulacao => false;
#endif

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(TextoSimulacao))]
    private bool _alterada;

    public string TextoSimulacao => Alterada ? "Salvar alterações" : "Simular uma alteração não salva";

    [RelayCommand]
    private void AlternarAlteracao() => Alterada = !Alterada;
}

// Diálogo de confirmação (seção 5.2). Responder() fecha e devolve a escolha.
// O que a pessoa escolheu na confirmação.
public enum EscolhaConfirmacao { Cancelar, Confirmar, Alternativa }

// Confirmação no meio da janela. "alternativa" acrescenta um segundo botão de ação (ex.: "Sair
// da conta" ao fechar o SUPPLY). "perigo": o botão principal fica vermelho (perde dados) ou laranja.
public sealed partial class ConfirmacaoViewModel(string titulo, string texto, string botao, string? alternativa = null, bool perigo = true)
    : ObservableObject
{
    private readonly TaskCompletionSource<EscolhaConfirmacao> _escolha = new();

    public string Titulo { get; } = titulo;
    public string Texto { get; } = texto;
    public string Botao { get; } = botao;
    public string? Alternativa { get; } = alternativa;
    public bool TemAlternativa => Alternativa is not null;
    public bool Perigo { get; } = perigo;
    public bool Primario => !Perigo;
    public Task<EscolhaConfirmacao> Escolha => _escolha.Task;
    public Task<bool> Resposta => _escolha.Task.ContinueWith(t => t.Result == EscolhaConfirmacao.Confirmar, TaskContinuationOptions.ExecuteSynchronously);

    [RelayCommand]
    private void Confirmar() => _escolha.TrySetResult(EscolhaConfirmacao.Confirmar);

    [RelayCommand]
    private void EscolherAlternativa() => _escolha.TrySetResult(EscolhaConfirmacao.Alternativa);

    [RelayCommand]
    private void Cancelar() => _escolha.TrySetResult(EscolhaConfirmacao.Cancelar);
}
