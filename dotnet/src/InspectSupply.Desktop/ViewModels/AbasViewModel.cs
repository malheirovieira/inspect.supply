using System.Collections.ObjectModel;
using System.ComponentModel;
using CommunityToolkit.Mvvm.ComponentModel;

namespace InspectSupply.Desktop.ViewModels;

// Conteúdo de aba que sabe recarregar os dados (botão Atualizar da barra de caminho e F5).
public interface ITelaAtualizavel
{
    void Atualizar();
}

// Conteúdo de aba que pode ter alterações não salvas (bolinha laranja; pede confirmação ao fechar).
public interface ITelaComAlteracoes : INotifyPropertyChanged
{
    bool Alterada { get; }
}

// Uma aba aberta: o que aparece no chip (ícone, título, bolinha) e o conteúdo da tela.
public sealed partial class AbaViewModel : ObservableObject
{
    public AbaViewModel(string id, string titulo, string moduloId, string moduloNome, string icone, object conteudo)
    {
        Id = id;
        Titulo = titulo;
        ModuloId = moduloId;
        ModuloNome = moduloNome;
        Icone = icone;
        Conteudo = conteudo;
        if (conteudo is ITelaComAlteracoes tela)
        {
            Alterada = tela.Alterada;
            tela.PropertyChanged += (_, e) => { if (e.PropertyName == nameof(ITelaComAlteracoes.Alterada)) Alterada = tela.Alterada; };
        }
    }

    public string Id { get; }
    public string Titulo { get; }
    public string ModuloId { get; }
    public string ModuloNome { get; }
    public string Icone { get; }
    public object Conteudo { get; }

    // Dica do chip: "Compras › Pedido de compra" (a Agenda é só "Agenda").
    public string Caminho => TemModulo ? $"{ModuloNome} › {Titulo}" : Titulo;
    public bool TemModulo => ModuloNome != Titulo;

    [ObservableProperty]
    private bool _ativa;

    [ObservableProperty]
    private bool _alterada;
}

// Regras das abas (docs/design/ESPECIFICACAO-UI.md, seção 3):
// - abrir uma tela já aberta só ativa a aba dela (nunca abre cópia);
// - limite de abas (12); ao passar, avisa e não abre;
// - fechar a ativa ativa a vizinha da esquerda; sem ela, a da direita; sem nenhuma, o Início;
// - aba com alterações não salvas pede confirmação antes de fechar (uma só para várias);
// - nenhuma aba ativa = Início (marca-d'água).
public sealed partial class GerenciadorAbas : ObservableObject
{
    public const int LimitePadrao = 12;

    private const int TamanhoHistorico = 20;

    private readonly Func<IReadOnlyList<AbaViewModel>, bool, Task<bool>> _confirmar;
    // Abas ativadas antes (null = Início), para o Voltar da barra de caminho.
    private readonly List<AbaViewModel?> _historico = [];
    private bool _voltando;

    // confirmar(abasAlteradas, variasAbas) -> true para fechar mesmo assim.
    public GerenciadorAbas(Func<IReadOnlyList<AbaViewModel>, bool, Task<bool>> confirmar, int limite = LimitePadrao)
    {
        _confirmar = confirmar;
        Limite = limite;
        Abas.CollectionChanged += (_, _) => { OnPropertyChanged(nameof(TemAbas)); OnPropertyChanged(nameof(Resumo)); OnPropertyChanged(nameof(PodeVoltar)); };
    }

    public int Limite { get; }
    public ObservableCollection<AbaViewModel> Abas { get; } = [];
    public bool TemAbas => Abas.Count > 0;
    public string Resumo => Abas.Count == 1 ? "1 aba aberta" : $"{Abas.Count} abas abertas";

    public event Action<string>? Aviso;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(TemAtiva))]
    private AbaViewModel? _ativa;

    public bool TemAtiva => Ativa is not null;

    partial void OnAtivaChanged(AbaViewModel? oldValue, AbaViewModel? newValue)
    {
        if (oldValue is not null) oldValue.Ativa = false;
        if (newValue is not null) newValue.Ativa = true;
        if (!_voltando && !ReferenceEquals(oldValue, newValue))
        {
            _historico.Add(oldValue);
            if (_historico.Count > TamanhoHistorico) _historico.RemoveAt(0);
        }
        OnPropertyChanged(nameof(PodeVoltar));
    }

    private bool Valida(AbaViewModel? h) => !ReferenceEquals(h, Ativa) && (h is null || Abas.Contains(h));

    public bool PodeVoltar => _historico.Any(Valida);

    // Volta para a aba ativada antes (ou para o Início), pulando abas já fechadas.
    public void Voltar()
    {
        while (_historico.Count > 0)
        {
            var anterior = _historico[^1];
            _historico.RemoveAt(_historico.Count - 1);
            if (!Valida(anterior)) continue;
            _voltando = true;
            try { Ativa = anterior; }
            finally { _voltando = false; }
            break;
        }
        OnPropertyChanged(nameof(PodeVoltar));
    }

    public AbaViewModel? Encontrar(string id) => Abas.FirstOrDefault(a => a.Id == id);

    // Abre (ou só ativa, se já existir). criar() só roda quando a aba é nova.
    public AbaViewModel? Abrir(string id, Func<AbaViewModel> criar)
    {
        if (Encontrar(id) is { } existente)
        {
            Ativa = existente;
            return existente;
        }
        if (Abas.Count >= Limite)
        {
            Aviso?.Invoke($"Limite de {Limite} abas. Feche uma aba para abrir outra.");
            return null;
        }
        var nova = criar();
        Abas.Add(nova);
        Ativa = nova;
        return nova;
    }

    public void Ativar(AbaViewModel? aba) => Ativa = aba is null || Abas.Contains(aba) ? aba : Ativa;

    public void MostrarInicio() => Ativa = null;

    public void Proxima() => Mover(1);
    public void Anterior() => Mover(-1);

    private void Mover(int passo)
    {
        if (Abas.Count == 0) return;
        var i = Ativa is null ? (passo > 0 ? -1 : 0) : Abas.IndexOf(Ativa);
        Ativa = Abas[((i + passo) % Abas.Count + Abas.Count) % Abas.Count];
    }

    public Task<bool> FecharAsync(AbaViewModel aba) => FecharVariasAsync([aba], varias: false);

    public Task<bool> FecharOutrasAsync(AbaViewModel manter) =>
        FecharVariasAsync(Abas.Where(a => !ReferenceEquals(a, manter)).ToList(), varias: true);

    public Task<bool> FecharDireitaAsync(AbaViewModel referencia) =>
        FecharVariasAsync(Abas.Skip(Abas.IndexOf(referencia) + 1).ToList(), varias: true);

    public Task<bool> FecharTodasAsync() => FecharVariasAsync(Abas.ToList(), varias: true);

    private async Task<bool> FecharVariasAsync(IReadOnlyList<AbaViewModel> fechar, bool varias)
    {
        fechar = fechar.Where(Abas.Contains).ToList();
        if (fechar.Count == 0) return true;
        var alteradas = fechar.Where(a => a.Alterada).ToList();
        if (alteradas.Count > 0 && !await _confirmar(alteradas, varias)) return false;

        var ativa = Ativa;
        foreach (var aba in fechar)
        {
            var indice = Abas.IndexOf(aba);
            Abas.RemoveAt(indice);
            if (ReferenceEquals(aba, ativa))
                ativa = Abas.Count == 0 ? null : Abas[Math.Max(0, indice - 1)];
        }
        Ativa = ativa is not null && Abas.Contains(ativa) ? ativa : null;
        return true;
    }
}
