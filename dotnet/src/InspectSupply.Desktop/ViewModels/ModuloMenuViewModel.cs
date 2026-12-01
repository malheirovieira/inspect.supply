using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using InspectSupply.Desktop.Navegacao;
using InspectSupply.Desktop.Views;

namespace InspectSupply.Desktop.ViewModels;

// Item do painel de um módulo. "Selo" é o texto da pílula ("Em breve", "Sem acesso")
// ou null quando a tela está pronta e liberada para a pessoa.
public sealed partial class TelaItemViewModel(ModuloMenuViewModel modulo, TelaCatalogo tela, bool permitida, Action<TelaItemViewModel> abrir)
    : ObservableObject
{
    public ModuloMenuViewModel Modulo { get; } = modulo;
    public string Nome => tela.Nome;
    public string Descricao => tela.Descricao;
    public ListMode? Lista => tela.Lista;
    public bool Pronta => tela.Lista is not null;
    public bool Habilitada => !Pronta || permitida;
    public string? Selo => !Pronta ? "Em breve" : permitida ? null : "Sem acesso";
    public bool TemSelo => Selo is not null;

    [RelayCommand(CanExecute = nameof(Habilitada))]
    private void Abrir() => abrir(this);
}

// Módulo da barra (Compras, Estoque...). Só um painel fica aberto por vez: ao abrir,
// avisa a janela principal (Abriu), que fecha os outros.
public sealed partial class ModuloMenuViewModel : ObservableObject
{
    public ModuloMenuViewModel(ModuloCatalogo modulo, Func<ListMode, bool> permitida, Action<TelaItemViewModel> abrir)
    {
        Id = modulo.Id;
        Nome = modulo.Nome;
        Descricao = modulo.Descricao;
        Icone = modulo.Icone;
        AlinharDireita = modulo.AlinharDireita;
        SepararAntes = modulo.SepararAntes;
        Itens = modulo.Telas.Select(t => new TelaItemViewModel(this, t, t.Lista is { } l && permitida(l), abrir)).ToList();
    }

    public string Id { get; }
    public string Nome { get; }
    public string Descricao { get; }
    public string Icone { get; }
    public bool AlinharDireita { get; }
    public bool SepararAntes { get; }
    public IReadOnlyList<TelaItemViewModel> Itens { get; }

    public event Action<ModuloMenuViewModel>? Abriu;

    [ObservableProperty]
    private bool _menuAberto;

    [ObservableProperty]
    private bool _ativo;

    partial void OnMenuAbertoChanged(bool value)
    {
        if (value) Abriu?.Invoke(this);
    }
}
