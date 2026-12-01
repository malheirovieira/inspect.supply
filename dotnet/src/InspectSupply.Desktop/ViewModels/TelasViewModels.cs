using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using InspectSupply.Desktop.Views;

namespace InspectSupply.Desktop.ViewModels;

// Conteúdo das abas. Cada tipo tem um DataTemplate na janela principal.

// Lista de Requisições já pronta (Solicitação de compra, Aprovação, Pedido, Conferência).
// A lista (ListPage) escuta PediuAtualizacao para recarregar pelo botão Atualizar / F5.
public sealed class TelaRequisicoesViewModel(ListMode modo) : ITelaAtualizavel
{
    public ListMode Modo { get; } = modo;
    public event Action? PediuAtualizacao;
    public void Atualizar() => PediuAtualizacao?.Invoke();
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
public sealed partial class ConfirmacaoViewModel(string titulo, string texto, string botao) : ObservableObject
{
    private readonly TaskCompletionSource<bool> _resposta = new();

    public string Titulo { get; } = titulo;
    public string Texto { get; } = texto;
    public string Botao { get; } = botao;
    public Task<bool> Resposta => _resposta.Task;

    [RelayCommand]
    private void Confirmar() => _resposta.TrySetResult(true);

    [RelayCommand]
    private void Cancelar() => _resposta.TrySetResult(false);
}
