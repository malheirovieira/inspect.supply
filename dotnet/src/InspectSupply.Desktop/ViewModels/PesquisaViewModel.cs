using System.Collections.ObjectModel;
using System.Globalization;
using System.Text;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using InspectSupply.Desktop.Services;
using InspectSupply.Domain.Contracts;

namespace InspectSupply.Desktop.ViewModels;

// Um resultado da pesquisa: nome, complemento (" · Compras"), ícone e o que fazer ao abrir.
public sealed partial class ResultadoPesquisa(string nome, string detalhe, string icone, Action abrir) : ObservableObject
{
    public string Nome { get; } = nome;
    public string Detalhe { get; } = detalhe;
    public string Icone { get; } = icone;
    internal string Chave { get; init; } = "";

    [ObservableProperty]
    private bool _selecionado;

    internal void Executar() => abrir();
}

public sealed record GrupoPesquisa(string Titulo, IReadOnlyList<ResultadoPesquisa> Itens);

// Pesquisa global (Ctrl+K), seção 4 da especificação. Grupos: SUGESTÕES (sem texto),
// TELAS (até 5, do catálogo) e REQUISIÇÕES (até 4, da API, pelo número, produto ou
// solicitante). Ignora acentos e maiúsculas. ↑/↓ circulam, Enter abre e Esc fecha.
public sealed partial class PesquisaViewModel : ObservableObject
{
    private const int MaxTelas = 5;
    private const int MaxRequisicoes = 4;
    private const int MinimoParaApi = 2;

    private readonly IReadOnlyList<ResultadoPesquisa> _telas;
    private readonly IReadOnlyList<ResultadoPesquisa> _sugestoes;
    private readonly Func<string, CancellationToken, Task<IReadOnlyList<ResultadoPesquisa>>>? _buscarRequisicoes;
    private CancellationTokenSource? _buscaAtual;
    private List<ResultadoPesquisa> _lista = [];

    public PesquisaViewModel(
        IReadOnlyList<ResultadoPesquisa> telas,
        IReadOnlyList<ResultadoPesquisa> sugestoes,
        Func<string, CancellationToken, Task<IReadOnlyList<ResultadoPesquisa>>>? buscarRequisicoes)
    {
        _telas = telas;
        _sugestoes = sugestoes;
        _buscarRequisicoes = buscarRequisicoes;
        Montar([new GrupoPesquisa("Sugestões", _sugestoes)]);
    }

    public ObservableCollection<GrupoPesquisa> Grupos { get; } = [];

    [ObservableProperty]
    private bool _aberta;

    [ObservableProperty]
    private string _termo = "";

    [ObservableProperty]
    private bool _semResultado;

    [ObservableProperty]
    private bool _buscando;

    public string TextoSemResultado => $"Nada encontrado para “{Termo.Trim()}”.";

    public ResultadoPesquisa? Selecionado => _lista.FirstOrDefault(r => r.Selecionado);

    [RelayCommand]
    public void Abrir()
    {
        Termo = "";
        Aberta = true;
    }

    [RelayCommand]
    public void Fechar()
    {
        _buscaAtual?.Cancel();
        Aberta = false;
        Termo = "";
    }

    [RelayCommand]
    private void Proximo() => Mover(1);

    [RelayCommand]
    private void Anterior() => Mover(-1);

    [RelayCommand]
    private void AbrirSelecionado()
    {
        if (Selecionado is { } r) AbrirResultado(r);
    }

    [RelayCommand]
    private void AbrirResultado(ResultadoPesquisa? resultado)
    {
        if (resultado is null) return;
        Fechar();
        resultado.Executar();
    }

    partial void OnTermoChanged(string value) => _ = AtualizarAsync(value);

    private async Task AtualizarAsync(string termo)
    {
        _buscaAtual?.Cancel();
        var q = Normalizar(termo.Trim());
        OnPropertyChanged(nameof(TextoSemResultado));
        if (q.Length == 0)
        {
            Buscando = false;
            Montar([new GrupoPesquisa("Sugestões", _sugestoes)]);
            return;
        }

        var telas = _telas.Where(t => t.Chave.Contains(q, StringComparison.Ordinal)).Take(MaxTelas).ToList();
        var consultarApi = _buscarRequisicoes is not null && q.Length >= MinimoParaApi;
        Buscando = consultarApi;
        Montar([new GrupoPesquisa("Telas", telas)]);
        if (!consultarApi) return;

        var cancelar = _buscaAtual = new CancellationTokenSource();
        try
        {
            await Task.Delay(250, cancelar.Token); // espera a pessoa parar de digitar
            var requisicoes = await _buscarRequisicoes!(termo.Trim(), cancelar.Token);
            if (cancelar.IsCancellationRequested) return;
            Montar([new GrupoPesquisa("Telas", telas), new GrupoPesquisa("Requisições", requisicoes.Take(MaxRequisicoes).ToList())]);
        }
        catch (OperationCanceledException) { }
        catch (ApiException) { }
        finally
        {
            if (ReferenceEquals(_buscaAtual, cancelar)) Buscando = false;
        }
    }

    private void Montar(IEnumerable<GrupoPesquisa> grupos)
    {
        foreach (var r in _lista) r.Selecionado = false;
        Grupos.Clear();
        foreach (var g in grupos.Where(g => g.Itens.Count > 0)) Grupos.Add(g);
        _lista = Grupos.SelectMany(g => g.Itens).ToList();
        if (_lista.Count > 0) _lista[0].Selecionado = true;
        SemResultado = Termo.Trim().Length > 0 && _lista.Count == 0 && !Buscando;
        OnPropertyChanged(nameof(Selecionado));
    }

    private void Mover(int passo)
    {
        if (_lista.Count == 0) return;
        var atual = _lista.FindIndex(r => r.Selecionado);
        var novo = ((atual < 0 ? 0 : atual + passo) % _lista.Count + _lista.Count) % _lista.Count;
        if (atual >= 0) _lista[atual].Selecionado = false;
        _lista[novo].Selecionado = true;
        OnPropertyChanged(nameof(Selecionado));
    }

    partial void OnBuscandoChanged(bool value) =>
        SemResultado = !value && Termo.Trim().Length > 0 && _lista.Count == 0;

    // Sem acento e em minúsculas, para "solicitacao" achar "Solicitação".
    public static string Normalizar(string texto)
    {
        var decomposto = texto.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposto.Length);
        foreach (var ch in decomposto)
            if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark) sb.Append(ch);
        return sb.ToString().Normalize(NormalizationForm.FormC).ToLowerInvariant();
    }

    // Resultado de tela: a chave junta nome, módulo e descrição (já normalizados).
    public static ResultadoPesquisa Tela(string nome, string detalhe, string descricao, string icone, Action abrir) =>
        new(nome, detalhe, icone, abrir) { Chave = Normalizar($"{nome} {detalhe} {descricao}") };

    public static ResultadoPesquisa Requisicao(RequisitionRow linha, Action abrir) =>
        new($"Requisição {linha.Number ?? "rascunho"}", $"{linha.RequesterName} · {linha.DepartmentName}", "Icone.Compras", abrir);
}
