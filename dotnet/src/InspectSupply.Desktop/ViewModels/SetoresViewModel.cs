using System.Collections.ObjectModel;
using System.Globalization;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using InspectSupply.Domain.Contracts;
using S = InspectSupply.Domain.Setores.Setores;
using U = InspectSupply.Domain.Usuarios.Usuarios;

namespace InspectSupply.Desktop.ViewModels;

// ================= Cadastros › Setores (pedido de 07/12/2026; só ADMIN) =================

// Linha da lista já formatada. Tom do selo: "ativo" ou "inativo".
public sealed class SetorLinhaView(SetorLinha linha)
{
    public SetorLinha Linha { get; } = linha;
    public Guid Id => Linha.Id;
    public string Nome => Linha.Nome;
    public string Empresas => Linha.Empresas.Length > 0 ? Linha.Empresas : "Nenhuma empresa";
    public string Gestores => Linha.Gestores.Length > 0 ? Linha.Gestores : "Sem gestor (vai direto à Diretoria)";
    public string Pessoas => Linha.Pessoas == 0 ? "Ninguém" : Linha.Pessoas == 1 ? "1 pessoa" : $"{Linha.Pessoas} pessoas";
    public string Tom => Linha.Ativo ? "ativo" : "inativo";
    public string Situacao => Linha.Ativo ? "Ativo" : "Inativo";
}

// A aba da lista: busca, + (Incluir) e duplo clique/Enter para abrir a ficha.
public sealed partial class TelaSetoresViewModel(TelaSetoresViewModel.Api api) : ObservableObject, ITelaAtualizavel
{
    public sealed record Api(Func<string, Task<IReadOnlyList<SetorLinha>?>> Listar);

    public ObservableCollection<SetorLinhaView> Linhas { get; } = [];

    // Pede a janela de cadastro: null = setor novo.
    public event Action<Guid?>? PediuCadastro;

    [ObservableProperty] private string _busca = "";
    [ObservableProperty] private SetorLinhaView? _selecionada;
    [ObservableProperty] private string _rodape = "";
    [ObservableProperty] private bool _vazio;
    [ObservableProperty] private string _tituloVazio = "";
    [ObservableProperty] private string _textoVazio = "";

    private bool _carregando;
    private bool _carregou;

    public void Atualizar() => _ = CarregarAsync();

    // A aba carrega na primeira vez que aparece; ao voltar para ela, mantém a lista (F5 recarrega).
    public Task AbriuAsync() => _carregou ? Task.CompletedTask : CarregarAsync();

    [RelayCommand]
    public async Task CarregarAsync()
    {
        if (_carregando) return;
        _carregando = true;
        Rodape = "Carregando...";
        try
        {
            var linhas = await api.Listar(Busca.Trim());
            if (linhas is null) { Rodape = "Não foi possível carregar os setores."; return; }
            _carregou = true;
            var manter = Selecionada?.Id;
            Linhas.Clear();
            foreach (var l in linhas) Linhas.Add(new SetorLinhaView(l));
            Selecionada = Linhas.FirstOrDefault(l => l.Id == manter);
            Vazio = Linhas.Count == 0;
            (TituloVazio, TextoVazio) = Busca.Trim().Length > 0
                ? ("Nada encontrado", "Nenhum setor com esse nome.")
                : ("Nenhum setor", "Clique em + para cadastrar o primeiro setor e marcar quem cria, acompanha e aprova as requisições.");
            var ativos = Linhas.Count(l => l.Linha.Ativo);
            Rodape = Linhas.Count == 0 ? "" : Linhas.Count == 1 ? "1 setor." : $"{Linhas.Count} setores, {ativos} ativo(s).";
        }
        finally { _carregando = false; }
    }

    [RelayCommand]
    private void Incluir() => PediuCadastro?.Invoke(null);

    [RelayCommand]
    private void Abrir(SetorLinhaView? linha)
    {
        if ((linha ?? Selecionada) is { } l) PediuCadastro?.Invoke(l.Id);
    }

    [RelayCommand]
    private Task LimparAsync()
    {
        Busca = "";
        return CarregarAsync();
    }
}

// Uma empresa do grupo na seção Dados: marcada = o setor existe nela.
public sealed partial class EmpresaDoSetorLinha(OpcaoEmpresa empresa) : ObservableObject
{
    public Guid Id => empresa.Id;
    public string Codigo => empresa.Codigo?.ToString(CultureInfo.InvariantCulture) ?? "";
    public string Nome => empresa.Ativa ? empresa.Nome : $"{empresa.Nome} (inativa)";
    public string Sigla => empresa.Sigla;
    public bool Ativa => empresa.Ativa;

    [ObservableProperty] private bool _marcada;
}

// Uma pessoa na seção Pessoas, com o que ela faz no setor.
public sealed partial class PessoaDoSetorLinha(OpcaoPessoa pessoa, Action mudou) : ObservableObject
{
    public Guid Id => pessoa.Id;
    public string Nome => pessoa.Ativa ? pessoa.Nome : $"{pessoa.Nome} (desativado)";
    public string Email => pessoa.Email;
    public string Grupo => U.Rotulo(pessoa.Papel);

    [ObservableProperty] private bool _criar;
    [ObservableProperty] private bool _verSetor;
    [ObservableProperty] private bool _gestor;

    partial void OnGestorChanged(bool value) => mudou();

    public MembroSetor ParaGravar() => new(Id, Criar, VerSetor, Gestor);
}

// Janela "Novo setor" / "Dados do setor": seções Dados e Pessoas à esquerda; no rodapé,
// Cancelar e Salvar. Mesma moldura da ficha do usuário.
public sealed partial class CadastroSetorViewModel : ObservableObject
{
    public const string SecaoDados = "dados";
    public const string SecaoPessoas = "pessoas";

    public sealed record Api(Func<Task<SetorFicha?>> Carregar, Func<SetorDados, Task<SetorSalvo>> Salvar);

    private readonly Api _api;

    public CadastroSetorViewModel(Guid? id, Api api)
    {
        Id = id;
        _api = api;
    }

    public Guid? Id { get; }
    public bool Novo => Id is null;
    public string Chave => Id?.ToString() ?? "novo";
    public string Titulo => Novo ? "Novo setor" : "Dados do setor";
    public string Subtitulo => Novo
        ? "Dê um nome ao setor, marque as empresas do grupo em que ele existe e, em Pessoas, quem cria, acompanha e aprova as requisições dele."
        : "Setor inativo não aparece para novas requisições; as que já existem continuam.";
    public string TextoSalvar => Novo ? "Cadastrar setor" : "Salvar alterações";
    public string AvisoSemGestor => S.AvisoSemGestor;

    public ObservableCollection<EmpresaDoSetorLinha> Empresas { get; } = [];
    public ObservableCollection<PessoaDoSetorLinha> Pessoas { get; } = [];

    public bool SemEmpresas => Empresas.Count == 0;
    public bool SemPessoas => Pessoas.Count == 0;
    // Aviso amarelo em Pessoas: ninguém marcado como gestor.
    public bool SemGestor => !Carregando && !Pessoas.Any(p => p.Gestor);

    public event Action? Fechou;
    public event Action? Salvou;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(EmDados), nameof(EmPessoas))]
    private string _secao = SecaoDados;

    public bool EmDados => Secao == SecaoDados;
    public bool EmPessoas => Secao == SecaoPessoas;

    [RelayCommand]
    private void IrPara(string? secao) => Secao = secao == SecaoPessoas ? SecaoPessoas : SecaoDados;

    [ObservableProperty] private string _nome = "";
    [ObservableProperty] private bool _ativo = true;

    [ObservableProperty] private string? _erro;
    [ObservableProperty] private ErrosCampos _erros = ErrosCampos.Nenhum;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(SemGestor))]
    private bool _carregando = true;

    [ObservableProperty]
    [NotifyCanExecuteChangedFor(nameof(SalvarCommand))]
    private bool _salvando;

    public async Task CarregarAsync()
    {
        Carregando = true;
        var ficha = await _api.Carregar();
        if (ficha is null || (!Novo && ficha.Dados is null)) { Carregando = false; Erro = "Não foi possível carregar os dados do setor."; return; }

        Empresas.Clear();
        Pessoas.Clear();
        foreach (var e in ficha.Empresas) Empresas.Add(new EmpresaDoSetorLinha(e));
        foreach (var p in ficha.Pessoas) Pessoas.Add(new PessoaDoSetorLinha(p, () => OnPropertyChanged(nameof(SemGestor))));
        OnPropertyChanged(nameof(SemEmpresas));
        OnPropertyChanged(nameof(SemPessoas));

        if (ficha.Dados is { } d)
        {
            Nome = d.Nome;
            Ativo = d.Ativo;
            foreach (var e in Empresas) e.Marcada = d.Empresas.Contains(e.Id);
            foreach (var m in d.Pessoas)
                if (Pessoas.FirstOrDefault(p => p.Id == m.UsuarioId) is { } linha)
                    (linha.Criar, linha.VerSetor, linha.Gestor) = (m.Criar, m.VerSetor, m.Gestor);
        }
        else if (Empresas.Count(e => e.Ativa) == 1)
        {
            // Grupo com uma empresa ativa só: o setor novo já vem nela.
            Empresas.First(e => e.Ativa).Marcada = true;
        }
        Carregando = false;
    }

    public SetorDados Dados() => new(Nome, Ativo,
        Empresas.Where(e => e.Marcada).Select(e => e.Id).ToList(),
        Pessoas.Select(p => p.ParaGravar()).ToList());

    private bool Livre() => !Salvando;

    [RelayCommand(CanExecute = nameof(Livre))]
    private async Task SalvarAsync()
    {
        Erro = null;
        var lido = S.Validar(Dados());
        Erros = new ErrosCampos(lido.Erros);
        if (!lido.Ok) { Erro = "Confira os campos destacados."; Secao = SecaoDados; return; }

        Salvando = true;
        SetorSalvo r;
        try { r = await _api.Salvar(lido.Valor!); }
        finally { Salvando = false; }
        if (!r.Ok)
        {
            Erros = new ErrosCampos(r.Errors);
            Erro = r.Message ?? "Não foi possível salvar.";
            if (Erros.Count > 0) Secao = SecaoDados;
            return;
        }
        Salvou?.Invoke();
        Fechou?.Invoke();
    }

    [RelayCommand]
    private void Fechar() => Fechou?.Invoke();
}
