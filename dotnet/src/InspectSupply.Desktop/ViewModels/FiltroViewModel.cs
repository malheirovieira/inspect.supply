using System.Collections.ObjectModel;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Filtros;

namespace InspectSupply.Desktop.ViewModels;

// Operador mostrado na lista ("igual a", "entre"...).
public sealed record OperadorOpcao(string Valor, string Rotulo);

// Uma condição em edição: campo, operador e valor(es) como a pessoa digita.
public sealed partial class CondicaoLinhaViewModel : ObservableObject
{
    public CondicaoLinhaViewModel(IReadOnlyList<CampoFiltro> campos, Action<CondicaoLinhaViewModel> remover, Condicao? inicial = null)
    {
        Campos = campos;
        RemoverCommand = new RelayCommand(() => remover(this));
        var campo = inicial is null ? campos[0] : campos.FirstOrDefault(c => c.Id == inicial.Campo) ?? campos[0];
        _campo = campo;
        AtualizarOperadores();
        if (inicial is not null)
        {
            Operador = Operadores.FirstOrDefault(o => o.Valor == inicial.Operador) ?? Operadores[0];
            if (campo.Tipo == TipoCampo.Lista) Opcao = campo.Opcoes.FirstOrDefault(o => o.Valor == inicial.Valor);
            else
            {
                Valor = Exibir(inicial.Valor);
                Valor2 = Exibir(inicial.Valor2);
            }
        }
    }

    public IReadOnlyList<CampoFiltro> Campos { get; }
    public IRelayCommand RemoverCommand { get; }

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(EhLista), nameof(EhDigitado), nameof(Dica))]
    private CampoFiltro _campo;

    [ObservableProperty]
    private IReadOnlyList<OperadorOpcao> _operadores = [];

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(TemSegundoValor))]
    private OperadorOpcao? _operador;

    [ObservableProperty] private OpcaoFiltro? _opcao;
    [ObservableProperty] private string _valor = "";
    [ObservableProperty] private string _valor2 = "";

    public bool EhLista => Campo.Tipo == TipoCampo.Lista;
    public bool EhDigitado => !EhLista;
    public bool TemSegundoValor => Operador is { } o && InspectSupply.Domain.Filtros.Operadores.PrecisaSegundoValor(o.Valor);
    public string Dica => Campo.Tipo switch
    {
        TipoCampo.Data => "dd/mm/aaaa",
        TipoCampo.Valor => "0,00",
        _ => "Valor",
    };

    partial void OnCampoChanged(CampoFiltro value)
    {
        AtualizarOperadores();
        Opcao = null;
        Valor = Valor2 = "";
    }

    private void AtualizarOperadores()
    {
        Operadores = InspectSupply.Domain.Filtros.Operadores.Para(Campo.Tipo)
            .Select(o => new OperadorOpcao(o, InspectSupply.Domain.Filtros.Operadores.Rotulo(o, Campo.Tipo))).ToList();
        Operador = Operadores.FirstOrDefault();
    }

    private string Exibir(string? valor) => Campo.Tipo == TipoCampo.Texto ? valor ?? "" : string.IsNullOrEmpty(valor) ? "" : Filtros.Exibir(Campo, valor);

    // Converte o que foi digitado (dd/mm/aaaa, 1.234,56) para a condição normalizada.
    public (Condicao? Condicao, string? Erro) ParaCondicao()
    {
        var op = Operador?.Valor ?? "";
        string? Ler(string texto) => Campo.Tipo switch
        {
            TipoCampo.Data => Filtros.LerDataBr(texto),
            TipoCampo.Valor => Filtros.LerValor(texto.Replace("R$", "").Trim()),
            _ => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim(),
        };
        var v1 = EhLista ? Opcao?.Valor : Ler(Valor);
        var v2 = TemSegundoValor ? Ler(Valor2) : null;
        if (v1 is null || (TemSegundoValor && v2 is null))
            return (null, Campo.Tipo == TipoCampo.Data ? $"Use datas no formato dd/mm/aaaa em {Campo.Rotulo}." : $"Informe o valor de {Campo.Rotulo}.");
        return (new Condicao(Campo.Id, op, v1, v2), null);
    }
}

// Janela de filtros (estilo TOTVS): filtros salvos da tela à esquerda; à direita, o nome e as
// condições. Aplicar filtra a lista; Salvar grava para todos os usuários da empresa.
public sealed partial class FiltroViewModel : ObservableObject
{
    public sealed record Api(
        Func<string, Task<IReadOnlyList<FiltroSalvoDto>>> Listar,
        Func<SalvarFiltroRequest, Task<ActionResult>> Criar,
        Func<Guid, SalvarFiltroRequest, Task<ActionResult>> Atualizar,
        Func<Guid, Task<ActionResult>> Excluir);

    private readonly Api _api;
    private readonly IReadOnlyList<CampoFiltro> _campos;

    public FiltroViewModel(string tela, string tituloTela, IReadOnlyList<Condicao> atuais, string? nomeAtual, Api api)
    {
        Tela = tela;
        TituloTela = tituloTela;
        _api = api;
        _campos = Filtros.Telas[tela];
        _nome = nomeAtual ?? "";
        Salvos.CollectionChanged += (_, _) => OnPropertyChanged(nameof(SemSalvos));
        foreach (var c in atuais) Linhas.Add(NovaLinha(c));
        if (Linhas.Count == 0) Linhas.Add(NovaLinha());
    }

    public string Tela { get; }
    public string TituloTela { get; }
    public ObservableCollection<FiltroSalvoDto> Salvos { get; } = [];
    public ObservableCollection<CondicaoLinhaViewModel> Linhas { get; } = [];

    public event Action? Fechou;
    public event Action<IReadOnlyList<Condicao>, string?>? Aplicou;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(PodeExcluir), nameof(TextoSalvar))]
    private FiltroSalvoDto? _selecionado;

    [ObservableProperty] private string _nome;
    [ObservableProperty] private string? _erro;
    [ObservableProperty] private string? _mensagem;
    [ObservableProperty] private bool _ocupado;
    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(SemSalvos))]
    private bool _carregando;

    public bool PodeExcluir => Selecionado?.PodeEditar == true;
    public string TextoSalvar => Selecionado?.PodeEditar == true ? "Salvar alterações" : "Salvar filtro";
    public bool SemSalvos => !Carregando && Salvos.Count == 0;

    private CondicaoLinhaViewModel NovaLinha(Condicao? c = null) => new(_campos, l => { Linhas.Remove(l); if (Linhas.Count == 0) Linhas.Add(NovaLinha()); }, c);

    public async Task CarregarAsync()
    {
        Carregando = true;
        try
        {
            var lista = await _api.Listar(Tela);
            Salvos.Clear();
            foreach (var f in lista) Salvos.Add(f);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            Erro = "Não foi possível carregar os filtros salvos.";
        }
        finally
        {
            Carregando = false;
            OnPropertyChanged(nameof(SemSalvos));
        }
    }

    // Escolher um filtro salvo na lista carrega o nome e as condições dele.
    partial void OnSelecionadoChanged(FiltroSalvoDto? value)
    {
        if (value is null) return;
        var filtro = value;
        Nome = filtro.Nome;
        Linhas.Clear();
        foreach (var c in filtro.Condicoes) Linhas.Add(NovaLinha(c));
        if (Linhas.Count == 0) Linhas.Add(NovaLinha());
        Erro = Mensagem = null;
    }

    [RelayCommand]
    private void NovoFiltro()
    {
        Selecionado = null;
        Nome = "";
        Linhas.Clear();
        Linhas.Add(NovaLinha());
        Erro = Mensagem = null;
    }

    [RelayCommand]
    private void AdicionarCondicao()
    {
        if (Linhas.Count >= Filtros.MaxCondicoes) { Erro = $"Use no máximo {Filtros.MaxCondicoes} condições."; return; }
        Linhas.Add(NovaLinha());
    }

    // Condições válidas (ignora linhas de texto totalmente vazias) ou o primeiro erro.
    private (IReadOnlyList<Condicao>? Condicoes, string? Erro) Montar()
    {
        var lista = new List<Condicao>();
        foreach (var linha in Linhas)
        {
            if (linha.EhDigitado && string.IsNullOrWhiteSpace(linha.Valor) && string.IsNullOrWhiteSpace(linha.Valor2)) continue;
            if (linha.EhLista && linha.Opcao is null) continue;
            var (c, erro) = linha.ParaCondicao();
            if (erro is not null) return (null, erro);
            lista.Add(c!);
        }
        return Filtros.Validar(_campos, lista) is { } e ? (null, e) : (lista, null);
    }

    [RelayCommand]
    private void Aplicar()
    {
        Erro = Mensagem = null;
        var (condicoes, erro) = Montar();
        if (erro is not null) { Erro = erro; return; }
        var nome = condicoes!.Count == 0 ? null : Selecionado is not null && Selecionado.Nome == Nome.Trim() ? Selecionado.Nome : (string.IsNullOrWhiteSpace(Nome) ? null : Nome.Trim());
        Aplicou?.Invoke(condicoes, nome);
        Fechou?.Invoke();
    }

    [RelayCommand]
    private void LimparFiltro()
    {
        Aplicou?.Invoke([], null);
        Fechou?.Invoke();
    }

    [RelayCommand]
    private Task SalvarAsync() => GravarAsync(comoNovo: false);

    [RelayCommand]
    private Task SalvarComoNovoAsync() => GravarAsync(comoNovo: true);

    private async Task GravarAsync(bool comoNovo)
    {
        Erro = Mensagem = null;
        if (Filtros.ValidarNome(Nome) is { } erroNome) { Erro = erroNome; return; }
        var (condicoes, erro) = Montar();
        if (erro is not null) { Erro = erro; return; }
        if (condicoes!.Count == 0) { Erro = "Adicione pelo menos uma condição."; return; }

        Ocupado = true;
        try
        {
            var req = new SalvarFiltroRequest(Tela, Nome.Trim(), condicoes);
            var atualizar = !comoNovo && Selecionado is { PodeEditar: true };
            var resultado = atualizar ? await _api.Atualizar(Selecionado!.Id, req) : await _api.Criar(req);
            if (!resultado.Ok) { Erro = resultado.Message; return; }
            var id = atualizar ? Selecionado!.Id : resultado.Id ?? Guid.Empty;
            await CarregarAsync();
            Selecionado = Salvos.FirstOrDefault(f => f.Id == id);
            Mensagem = atualizar ? "Filtro atualizado. Ele está disponível para todos os usuários." : "Filtro salvo. Ele está disponível para todos os usuários.";
        }
        finally
        {
            Ocupado = false;
        }
    }

    [RelayCommand]
    private async Task ExcluirAsync()
    {
        if (Selecionado is not { PodeEditar: true } filtro) return;
        Erro = Mensagem = null;
        Ocupado = true;
        try
        {
            var resultado = await _api.Excluir(filtro.Id);
            if (!resultado.Ok) { Erro = resultado.Message; return; }
            await CarregarAsync();
            NovoFiltro();
            Mensagem = "Filtro excluído.";
        }
        finally
        {
            Ocupado = false;
        }
    }

    [RelayCommand]
    private void Fechar() => Fechou?.Invoke();
}
