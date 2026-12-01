using InspectSupply.Desktop.ViewModels;
using InspectSupply.Domain.Contracts;

namespace InspectSupply.Desktop.Tests;

public class EmpresaTests
{
    private static readonly EmpresaResumo Engebag = new(Guid.NewGuid(), 1, "EngeBag Indústria de Embalagens Ltda", "EngeBag", "ENG", "11222333000181");
    private static readonly EmpresaResumo BagCleaner = new(Guid.NewGuid(), 2, "", "Bag Cleaner", "BAG", null);

    private sealed class Api
    {
        public Guid? Selecionada { get; set; } = Engebag.Id;
        public bool Admin { get; set; } = true;
        public List<Guid> Trocas { get; } = [];

        public EmpresaMenuViewModel Criar() => new(new EmpresaMenuViewModel.Api(
            () => Task.FromResult<EmpresasResponse?>(new EmpresasResponse("Grupo EngeBag", Selecionada, [Engebag, BagCleaner], Admin)),
            id => { Trocas.Add(id); Selecionada = id; return Task.FromResult(ActionResult.Success(id)); }),
            "Grupo EngeBag");
    }

    [Fact]
    public async Task Topo_mostra_codigo_e_razao_social_da_selecionada()
    {
        var vm = new Api().Criar();
        await vm.CarregarAsync();
        Assert.Equal("1", vm.Codigo);
        Assert.Equal("EngeBag Indústria de Embalagens Ltda", vm.Nome);
        Assert.Equal("CNPJ 11.222.333/0001-81", vm.Cnpj);
        Assert.True(vm.VariasEmpresas);
        Assert.Single(vm.Empresas, e => e.Selecionada);
    }

    [Fact]
    public async Task Sem_razao_social_usa_o_nome_fantasia_e_sem_empresa_o_grupo()
    {
        var api = new Api { Selecionada = BagCleaner.Id };
        var vm = api.Criar();
        await vm.CarregarAsync();
        Assert.Equal("Bag Cleaner", vm.Nome);

        api.Selecionada = null;
        await vm.CarregarAsync();
        Assert.Equal("Grupo EngeBag", vm.Nome);
        Assert.False(vm.TemCodigo);
    }

    [Fact]
    public async Task Trocar_empresa_grava_recarrega_fecha_e_avisa()
    {
        var api = new Api();
        var vm = api.Criar();
        await vm.CarregarAsync();
        var avisou = false;
        vm.Trocou += () => avisou = true;
        vm.AlternarCommand.Execute(null);
        vm.AlternarListaCommand.Execute(null);
        Assert.True(vm.ListaAberta);

        await vm.SelecionarCommand.ExecuteAsync(vm.Empresas[1]);
        Assert.Equal([BagCleaner.Id], api.Trocas);
        Assert.Equal("2", vm.Codigo);
        Assert.False(vm.Aberto);
        Assert.False(vm.ListaAberta);
        Assert.True(avisou);
    }

    [Fact]
    public async Task Escolher_a_mesma_empresa_so_fecha()
    {
        var api = new Api();
        var vm = api.Criar();
        await vm.CarregarAsync();
        vm.Aberto = true;
        await vm.SelecionarCommand.ExecuteAsync(vm.Empresas[0]);
        Assert.Empty(api.Trocas);
        Assert.False(vm.Aberto);
    }

    [Fact]
    public async Task So_administrador_altera_dados()
    {
        var vm = new Api { Admin = false }.Criar();
        await vm.CarregarAsync();
        Assert.False(vm.DadosEmpresaCommand.CanExecute(null));
        Assert.False(vm.DadosGrupoCommand.CanExecute(null));
        Assert.Equal("Só administradores alteram os dados.", vm.DicaEditar);

        var admin = new Api().Criar();
        await admin.CarregarAsync();
        Guid? pediu = null;
        admin.PediuDadosEmpresa += id => pediu = id;
        admin.Aberto = true;
        admin.DadosEmpresaCommand.Execute(null);
        Assert.Equal(Engebag.Id, pediu);
        Assert.False(admin.Aberto);
    }

    private static CadastroEmpresaViewModel Cadastro(bool grupo, Func<object, Task<ActionResult>> salvar, object? dados = null) =>
        new(grupo, new CadastroEmpresaViewModel.Api(() => Task.FromResult(dados), salvar));

    [Fact]
    public async Task Cadastro_carrega_formatado_e_salva_normalizado()
    {
        object? enviado = null;
        var dados = new EmpresaDados(1, "EngeBag Ltda", "EngeBag", "ENG", "11222333000181", null,
            new EnderecoDados("01310100", "Av. Paulista", "1000", null, "São Paulo", "SP"), "11987654321", null);
        var vm = Cadastro(false, d => { enviado = d; return Task.FromResult(ActionResult.Success(Guid.NewGuid())); }, dados);
        var fechou = false;
        vm.Fechou += () => fechou = true;
        await vm.CarregarAsync();
        Assert.Equal("11.222.333/0001-81", vm.Cnpj);
        Assert.Equal("01310-100", vm.Cep);
        Assert.Equal("(11) 98765-4321", vm.Telefone);

        vm.Sigla = "eng";
        await vm.SalvarCommand.ExecuteAsync(null);
        var salvo = Assert.IsType<EmpresaDados>(enviado);
        Assert.Equal("ENG", salvo.Sigla);
        Assert.Equal("11222333000181", salvo.Cnpj);
        Assert.True(fechou);
    }

    [Fact]
    public async Task Cadastro_com_erro_nao_chama_a_api_e_mostra_o_campo()
    {
        var chamou = false;
        var vm = Cadastro(true, _ => { chamou = true; return Task.FromResult(ActionResult.Success(Guid.NewGuid())); },
            new GrupoDados("Grupo", null, null, null, new EnderecoDados(null, null, null, null, null, null), null, null));
        await vm.CarregarAsync();
        vm.Nome = "";
        vm.Cnpj = "123";
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.False(chamou);
        Assert.NotNull(vm.Erros["nome"]);
        Assert.NotNull(vm.Erros["cnpj"]);
        Assert.Null(vm.Erros["email"]);
        Assert.Equal("Confira os campos destacados.", vm.Erro);
    }

    [Fact]
    public async Task Cadastro_mostra_os_erros_que_a_api_devolve()
    {
        var vm = Cadastro(false, _ => Task.FromResult(ActionResult.Fail("Confira os campos destacados.",
                new Dictionary<string, string> { ["sigla"] = "Outra empresa do grupo já usa esta sigla." })),
            new EmpresaDados(2, "Bag Cleaner Ltda", "Bag Cleaner", "BAG", null, null, new EnderecoDados(null, null, null, null, null, null), null, null));
        var fechou = false;
        vm.Fechou += () => fechou = true;
        await vm.CarregarAsync();
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.Equal("Outra empresa do grupo já usa esta sigla.", vm.Erros["sigla"]);
        Assert.False(fechou);
    }

    [Fact]
    public async Task Cadastrar_empresa_sugere_o_proximo_codigo()
    {
        var vm = new Api().Criar();
        await vm.CarregarAsync();
        int? sugerido = null;
        vm.PediuNovaEmpresa += c => sugerido = c;
        vm.Aberto = true;
        vm.NovaEmpresaCommand.Execute(null);
        Assert.Equal(3, sugerido);
        Assert.False(vm.Aberto);
    }

    [Fact]
    public async Task Sem_empresas_avisa_e_a_primeira_recebe_o_codigo_1()
    {
        var vm = new EmpresaMenuViewModel(new EmpresaMenuViewModel.Api(
            () => Task.FromResult<EmpresasResponse?>(new EmpresasResponse("Grupo EngeBag", null, [], true)),
            id => Task.FromResult(ActionResult.Success(id))), "Grupo EngeBag");
        await vm.CarregarAsync();
        Assert.True(vm.SemEmpresas);
        Assert.Equal("Nenhuma empresa cadastrada no grupo. Use “Cadastrar empresa”.", vm.TextoSemEmpresa);
        Assert.Equal(1, vm.ProximoCodigo);
        Assert.False(vm.DadosEmpresaCommand.CanExecute(null));
        Assert.True(vm.NovaEmpresaCommand.CanExecute(null));
    }

    [Fact]
    public async Task Nova_empresa_abre_vazia_com_o_codigo_e_envia_os_dados()
    {
        object? enviado = null;
        var carregou = false;
        var vm = new CadastroEmpresaViewModel(false, new CadastroEmpresaViewModel.Api(
            () => { carregou = true; return Task.FromResult<object?>(null); },
            d => { enviado = d; return Task.FromResult(ActionResult.Success(Guid.NewGuid())); }), codigoSugerido: 3);
        await vm.CarregarAsync();
        Assert.False(carregou);
        Assert.Null(vm.Erro);
        Assert.Equal("Nova empresa", vm.Titulo);
        Assert.Equal("Cadastrar empresa", vm.TextoSalvar);
        Assert.Equal("3", vm.Codigo);

        vm.RazaoSocial = "Bag Cleaner Higienização Ltda"; vm.Nome = "Bag Cleaner"; vm.Sigla = "bag";
        await vm.SalvarCommand.ExecuteAsync(null);
        var salvo = Assert.IsType<EmpresaDados>(enviado);
        Assert.Equal(3, salvo.Codigo);
        Assert.Equal("BAG", salvo.Sigla);
    }
}
