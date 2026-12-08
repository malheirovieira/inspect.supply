using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using InspectSupply.Desktop.Navegacao;
using InspectSupply.Desktop.Views;

namespace InspectSupply.Desktop.ViewModels;

// Botão da faixa de ícones de um módulo. "Selo" é "Em breve" ou "Sem acesso", ou null
// quando a tela está pronta e liberada para a pessoa.
// "Permitida" muda quando o administrador dá ou tira o acesso (ApiClient.MeMudou).
public sealed partial class TelaItemViewModel(ModuloMenuViewModel modulo, TelaCatalogo tela, bool permitida, Action<TelaItemViewModel> abrir)
    : ObservableObject
{
    public ModuloMenuViewModel Modulo { get; } = modulo;
    public TelaCatalogo Tela => tela;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(Habilitada), nameof(Selo), nameof(TemSelo), nameof(Dica))]
    [NotifyCanExecuteChangedFor(nameof(AbrirCommand))]
    private bool _permitida = permitida;

    public string Nome => tela.Nome;
    public string Descricao => tela.Descricao;
    public string Grupo => tela.Grupo;
    public string Icone => tela.Icone;
    public ListMode? Lista => tela.Lista;
    public TelaPropria? Propria => tela.Propria;
    public bool Pronta => tela.Pronta;
    public bool Habilitada => !Pronta || Permitida;
    public string? Selo => !Pronta ? "Em breve" : Permitida ? null : "Sem acesso";
    public bool TemSelo => Selo is not null;
    public string Dica => Selo is { } selo ? $"{Descricao} ({selo})" : Descricao;

    [RelayCommand(CanExecute = nameof(Habilitada))]
    private void Abrir() => abrir(this);
}

// Grupo da faixa ("Movimentos", "Controle"): botões grandes com o nome do grupo embaixo.
public sealed record GrupoFaixa(string Nome, IReadOnlyList<TelaItemViewModel> Itens);

// Módulo da barra (Compras, Estoque...). O selecionado mostra a sua faixa de ícones.
public sealed partial class ModuloMenuViewModel : ObservableObject
{
    public ModuloMenuViewModel(ModuloCatalogo modulo, Func<TelaCatalogo, bool> permitida, Action<TelaItemViewModel> abrir)
    {
        Id = modulo.Id;
        Nome = modulo.Nome;
        Descricao = modulo.Descricao;
        Icone = modulo.Icone;
        SepararAntes = modulo.SepararAntes;
        Itens = modulo.Telas.Select(t => new TelaItemViewModel(this, t, t.Pronta && permitida(t), abrir)).ToList();
        Grupos = Itens.GroupBy(i => i.Grupo).Select(g => new GrupoFaixa(g.Key, g.ToList())).ToList();
    }

    public string Id { get; }
    public string Nome { get; }
    public string Descricao { get; }
    public string Icone { get; }
    public bool SepararAntes { get; }
    public IReadOnlyList<TelaItemViewModel> Itens { get; }
    public IReadOnlyList<GrupoFaixa> Grupos { get; }

    // Permissões novas da pessoa: cada botão da faixa libera ou trava na hora.
    public void AplicarPermissoes(Func<TelaCatalogo, bool> permitida)
    {
        foreach (var item in Itens) item.Permitida = item.Pronta && permitida(item.Tela);
    }

    // Módulo cuja faixa está à vista.
    [ObservableProperty]
    private bool _selecionado;
}

// Item do painel "Ações rápidas" (Abrir e Telas recentes): ícone, nome e módulo à direita.
public sealed class AcaoRapida(string id, string nome, string detalhe, string icone, Action abrir)
{
    public string Id { get; } = id;
    public string Nome { get; } = nome;
    public string Detalhe { get; } = detalhe;
    public string Icone { get; } = icone;
    public IRelayCommand AbrirCommand { get; } = new RelayCommand(abrir);
}
