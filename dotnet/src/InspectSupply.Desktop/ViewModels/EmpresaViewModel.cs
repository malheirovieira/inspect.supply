using System.Collections.ObjectModel;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using InspectSupply.Domain.Contracts;
using C = InspectSupply.Domain.Empresas.Cadastro;

namespace InspectSupply.Desktop.ViewModels;

// Uma empresa na lista "Alterar empresa selecionada".
public sealed class EmpresaOpcao(EmpresaResumo empresa, bool selecionada)
{
    public EmpresaResumo Empresa { get; } = empresa;
    public string Codigo => Empresa.Codigo?.ToString() ?? "";
    public string Nome => C.NomeNoTopo(Empresa);
    public string Detalhe => Empresa.Cnpj is { } cnpj ? $"{Empresa.Sigla} · {C.FormatarCnpj(cnpj)}" : Empresa.Sigla;
    public bool Selecionada { get; } = selecionada;
}

// Botão da empresa na barra (pedido de 01/12/2026): mostra o código e a razão social da
// empresa selecionada; a setinha abre o menu com "Alterar dados da empresa", "Alterar
// empresa selecionada" (abre a lista no próprio menu) e "Alterar grupo empresarial".
// Trocar a empresa filtra as listas (a API usa a empresa gravada no usuário).
public sealed partial class EmpresaMenuViewModel : ObservableObject
{
    public sealed record Api(Func<Task<EmpresasResponse?>> Carregar, Func<Guid, Task<ActionResult>> Selecionar);

    private readonly Api _api;

    public EmpresaMenuViewModel(Api api, string grupo)
    {
        _api = api;
        _grupo = grupo;
    }

    public ObservableCollection<EmpresaOpcao> Empresas { get; } = [];

    // Pedidos para a janela principal.
    public event Action? Trocou;
    public event Action<Guid>? PediuDadosEmpresa;
    public event Action? PediuDadosGrupo;
    // Cadastrar empresa: leva o próximo código livre como sugestão.
    public event Action<int>? PediuNovaEmpresa;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(Nome), nameof(Codigo), nameof(TemCodigo), nameof(Cnpj), nameof(TemEmpresa))]
    [NotifyCanExecuteChangedFor(nameof(DadosEmpresaCommand))]
    private EmpresaResumo? _selecionada;

    [ObservableProperty]
    [NotifyPropertyChangedFor(nameof(Nome))]
    private string _grupo;

    [ObservableProperty]
    [NotifyCanExecuteChangedFor(nameof(DadosEmpresaCommand), nameof(DadosGrupoCommand), nameof(NovaEmpresaCommand))]
    [NotifyPropertyChangedFor(nameof(DicaEditar))]
    private bool _podeEditar;

    [ObservableProperty]
    private bool _aberto;

    [ObservableProperty]
    private bool _listaAberta;

    [ObservableProperty]
    private string? _erro;

    public bool TemEmpresa => Selecionada is not null;
    public string Nome => Selecionada is { } e ? C.NomeNoTopo(e) : Grupo;
    public string Codigo => Selecionada?.Codigo?.ToString() ?? "";
    public bool TemCodigo => Codigo.Length > 0;
    public string Cnpj => Selecionada?.Cnpj is { } c ? $"CNPJ {C.FormatarCnpj(c)}" : "";
    public string DicaEditar => PodeEditar ? "" : "Só administradores alteram os dados.";
    public bool VariasEmpresas => Empresas.Count > 1;
    public bool SemEmpresas => Empresas.Count == 0;
    public string TextoSemEmpresa => PodeEditar
        ? "Nenhuma empresa cadastrada no grupo. Use “Cadastrar empresa”."
        : "Nenhuma empresa liberada para você. Fale com o administrador.";
    // Próximo código livre: o maior usado + 1 (1 se ainda não há).
    public int ProximoCodigo => Empresas.Select(e => e.Empresa.Codigo ?? 0).DefaultIfEmpty(0).Max() + 1;

    partial void OnAbertoChanged(bool value)
    {
        if (!value) ListaAberta = false;
    }

    public async Task CarregarAsync()
    {
        var r = await _api.Carregar();
        if (r is null) { Erro = "Não foi possível carregar as empresas."; return; }
        Erro = null;
        Grupo = r.Grupo;
        PodeEditar = r.PodeEditar;
        Selecionada = r.Empresas.FirstOrDefault(e => e.Id == r.SelecionadaId);
        Empresas.Clear();
        foreach (var e in r.Empresas) Empresas.Add(new EmpresaOpcao(e, e.Id == r.SelecionadaId));
        OnPropertyChanged(nameof(VariasEmpresas));
        OnPropertyChanged(nameof(SemEmpresas));
        OnPropertyChanged(nameof(TextoSemEmpresa));
    }

    [RelayCommand]
    private void Alternar() => Aberto = !Aberto;

    [RelayCommand]
    private void Fechar() => Aberto = false;

    // "Alterar empresa selecionada": mostra (ou esconde) a lista dentro do menu.
    [RelayCommand]
    private void AlternarLista() => ListaAberta = !ListaAberta;

    [RelayCommand]
    private async Task SelecionarAsync(EmpresaOpcao? opcao)
    {
        if (opcao is null) return;
        if (opcao.Selecionada) { Aberto = false; return; }
        var r = await _api.Selecionar(opcao.Empresa.Id);
        if (!r.Ok) { Erro = r.Message ?? "Não foi possível trocar a empresa."; return; }
        Aberto = false;
        await CarregarAsync();
        Trocou?.Invoke();
    }

    [RelayCommand(CanExecute = nameof(PodeEditarEmpresa))]
    private void DadosEmpresa()
    {
        if (Selecionada is not { } e) return;
        Aberto = false;
        PediuDadosEmpresa?.Invoke(e.Id);
    }

    private bool PodeEditarEmpresa() => PodeEditar && Selecionada is not null;

    [RelayCommand(CanExecute = nameof(PodeEditar))]
    private void NovaEmpresa()
    {
        Aberto = false;
        PediuNovaEmpresa?.Invoke(ProximoCodigo);
    }

    [RelayCommand(CanExecute = nameof(PodeEditar))]
    private void DadosGrupo()
    {
        Aberto = false;
        PediuDadosGrupo?.Invoke();
    }
}

// Janela "Dados da empresa" / "Grupo empresarial": o mesmo formulário; a empresa tem
// código, nome fantasia e sigla a mais. A validação é a do Domain (a API valida de novo).
public sealed partial class CadastroEmpresaViewModel : ObservableObject
{
    public sealed record Api(Func<Task<object?>> Carregar, Func<object, Task<ActionResult>> Salvar);

    private readonly Api _api;

    // codigoSugerido: só na inclusão ("Cadastrar empresa"); o formulário abre vazio com ele.
    public CadastroEmpresaViewModel(bool grupo, Api api, int? codigoSugerido = null)
    {
        EhGrupo = grupo;
        _api = api;
        Nova = !grupo && codigoSugerido is not null;
        if (Nova) _codigo = codigoSugerido!.Value.ToString();
    }

    public bool EhGrupo { get; }
    public bool EhEmpresa => !EhGrupo;
    public bool Nova { get; }
    public string Titulo => EhGrupo ? "Grupo empresarial" : Nova ? "Nova empresa" : "Dados da empresa";
    public string Subtitulo => EhGrupo
        ? "Dados do grupo que reúne as empresas desta conta."
        : Nova
            ? "Cadastre uma empresa do grupo. A sigla numera as requisições dela (ex.: ENG-0042/26)."
            : "A razão social aparece no topo do SUPPLY. A sigla numera as requisições novas (ex.: ENG-0042/26).";
    public string TextoSalvar => Nova ? "Cadastrar empresa" : "Salvar alterações";

    public event Action? Fechou;
    public event Action? Salvou;

    [ObservableProperty] private string _codigo = "";
    [ObservableProperty] private string _nome = "";          // grupo: nome; empresa: nome fantasia
    [ObservableProperty] private string _razaoSocial = "";
    [ObservableProperty] private string _sigla = "";
    [ObservableProperty] private string _cnpj = "";
    [ObservableProperty] private string _inscricaoEstadual = "";
    [ObservableProperty] private string _cep = "";
    [ObservableProperty] private string _rua = "";
    [ObservableProperty] private string _numero = "";
    [ObservableProperty] private string _bairro = "";
    [ObservableProperty] private string _cidade = "";
    [ObservableProperty] private string _uf = "";
    [ObservableProperty] private string _telefone = "";
    [ObservableProperty] private string _email = "";

    [ObservableProperty] private string? _erro;
    [ObservableProperty] private bool _carregando = true;

    [ObservableProperty]
    [NotifyCanExecuteChangedFor(nameof(SalvarCommand))]
    private bool _salvando;

    // Erros por campo ("razaoSocial" -> mensagem): a tela liga em Erros[razaoSocial].
    [ObservableProperty]
    private ErrosCampos _erros = ErrosCampos.Nenhum;

    public async Task CarregarAsync()
    {
        if (Nova) { Carregando = false; return; }
        Carregando = true;
        var dados = await _api.Carregar();
        Carregando = false;
        switch (dados)
        {
            case EmpresaDados e:
                Codigo = e.Codigo?.ToString() ?? "";
                RazaoSocial = e.RazaoSocial; Nome = e.NomeFantasia; Sigla = e.Sigla;
                Preencher(e.Cnpj, e.InscricaoEstadual, e.Endereco, e.Telefone, e.Email);
                break;
            case GrupoDados g:
                Nome = g.Nome; RazaoSocial = g.RazaoSocial ?? "";
                Preencher(g.Cnpj, g.InscricaoEstadual, g.Endereco, g.Telefone, g.Email);
                break;
            default:
                Erro = "Não foi possível carregar os dados.";
                break;
        }
    }

    private void Preencher(string? cnpj, string? ie, EnderecoDados e, string? tel, string? email)
    {
        Cnpj = C.FormatarCnpj(cnpj); InscricaoEstadual = ie ?? "";
        Cep = C.FormatarCep(e.Cep); Rua = e.Rua ?? ""; Numero = e.Numero ?? ""; Bairro = e.Bairro ?? ""; Cidade = e.Cidade ?? ""; Uf = e.Uf ?? "";
        Telefone = C.FormatarTelefone(tel); Email = email ?? "";
    }

    private EnderecoDados Endereco => new(Cep, Rua, Numero, Bairro, Cidade, Uf);

    private bool PodeSalvar() => !Salvando;

    [RelayCommand(CanExecute = nameof(PodeSalvar))]
    private async Task SalvarAsync()
    {
        Erro = null;
        object dados;
        IReadOnlyDictionary<string, string> erros;
        if (EhGrupo)
        {
            var r = C.ValidarGrupo(new GrupoDados(Nome, RazaoSocial, Cnpj, InscricaoEstadual, Endereco, Telefone, Email));
            erros = r.Erros; dados = r.Valor!;
        }
        else
        {
            int? codigo = int.TryParse(Codigo.Trim(), out var c) ? c : null;
            var r = C.ValidarEmpresa(new EmpresaDados(codigo, RazaoSocial, Nome, Sigla, Cnpj, InscricaoEstadual, Endereco, Telefone, Email));
            erros = r.Erros; dados = r.Valor!;
        }
        Erros = new ErrosCampos(erros);
        if (erros.Count > 0) { Erro = "Confira os campos destacados."; return; }

        Salvando = true;
        ActionResult resultado;
        try { resultado = await _api.Salvar(dados); }
        finally { Salvando = false; }
        if (!resultado.Ok)
        {
            Erros = new ErrosCampos(resultado.Errors);
            Erro = resultado.Message ?? "Não foi possível salvar.";
            return;
        }
        Salvou?.Invoke();
        Fechou?.Invoke();
    }

    [RelayCommand]
    private void Fechar() => Fechou?.Invoke();
}

// Erros por campo para a tela: o indexador devolve null quando o campo está certo.
public sealed class ErrosCampos(IReadOnlyDictionary<string, string>? erros)
{
    public static readonly ErrosCampos Nenhum = new(null);
    public string? this[string campo] => erros is not null && erros.TryGetValue(campo, out var m) ? m : null;
    public int Count => erros?.Count ?? 0;
}
