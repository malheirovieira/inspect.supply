using InspectSupply.Desktop.Navegacao;
using InspectSupply.Desktop.ViewModels;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Desktop.Tests;

// Cadastros › Setores (pedido de 07/12/2026).
public class SetoresTests
{
    private static readonly OpcaoEmpresa Eng = new(Guid.NewGuid(), 1, "EngeBag", "ENG", true);
    private static readonly OpcaoEmpresa Bag = new(Guid.NewGuid(), 2, "Bag Cleaner", "BAG", true);
    private static readonly OpcaoEmpresa Antiga = new(Guid.NewGuid(), 3, "Antiga", "ANT", false);
    private static readonly OpcaoPessoa Ana = new(Guid.NewGuid(), "Ana Souza", "ana@engebag.com.br", Roles.Requester, true);
    private static readonly OpcaoPessoa Gil = new(Guid.NewGuid(), "Gil Ramos", "gil@engebag.com.br", Roles.Admin, false);

    private sealed class Api
    {
        public SetorDados? Gravado { get; private set; }
        public SetorSalvo Resposta { get; set; } = new(true, Guid.NewGuid());
        public SetorFicha Ficha { get; set; } = new(null, null, [Eng, Bag, Antiga], [Ana, Gil]);

        public CadastroSetorViewModel Criar(Guid? id = null) => new(id, new CadastroSetorViewModel.Api(
            () => Task.FromResult<SetorFicha?>(Ficha),
            d => { Gravado = d; return Task.FromResult(Resposta); }));
    }

    [Fact]
    public void Setores_fica_em_Cadastros_ao_lado_de_Usuarios()
    {
        var cadastros = CatalogoTelas.Modulos.Single(m => m.Id == "cadastros");
        var setores = Assert.Single(cadastros.Telas, t => t.Propria == TelaPropria.Setores);
        Assert.True(setores.Pronta);
        Assert.Equal("Acesso", setores.Grupo);
        Assert.Equal(CatalogoTelas.Setores, setores.Nome);
    }

    [Fact]
    public async Task Novo_setor_grava_as_empresas_e_so_as_pessoas_marcadas()
    {
        var api = new Api();
        var vm = api.Criar();
        var (salvou, fechou) = (0, false);
        vm.Salvou += () => salvou++;
        vm.Fechou += () => fechou = true;
        await vm.CarregarAsync();
        Assert.Equal("Novo setor", vm.Titulo);
        Assert.Equal("Antiga (inativa)", vm.Empresas[2].Nome);
        Assert.Equal("Gil Ramos (desativado)", vm.Pessoas[1].Nome);
        Assert.Equal("Administrador", vm.Pessoas[1].Grupo);
        Assert.All(vm.Empresas, e => Assert.False(e.Marcada));   // duas empresas ativas: nenhuma vem marcada

        vm.Nome = " Manutenção ";
        vm.Empresas[0].Marcada = true;
        vm.Pessoas[0].Criar = true;
        await vm.SalvarCommand.ExecuteAsync(null);

        Assert.Equal("Manutenção", api.Gravado!.Nome);
        Assert.True(api.Gravado.Ativo);
        Assert.Equal([Eng.Id], api.Gravado.Empresas);
        Assert.Equal([new MembroSetor(Ana.Id, true, false, false)], api.Gravado.Pessoas);
        Assert.Equal(1, salvou);
        Assert.True(fechou);
    }

    [Fact]
    public async Task Grupo_com_uma_empresa_ativa_ja_vem_marcado()
    {
        var api = new Api { Ficha = new SetorFicha(null, null, [Eng, Antiga], [Ana]) };
        var vm = api.Criar();
        await vm.CarregarAsync();
        Assert.True(vm.Empresas[0].Marcada);
        Assert.False(vm.Empresas[1].Marcada);
    }

    [Fact]
    public async Task Sem_empresa_ou_nome_volta_para_Dados_e_nao_chama_a_API()
    {
        var api = new Api();
        var vm = api.Criar();
        await vm.CarregarAsync();
        vm.IrParaCommand.Execute(CadastroSetorViewModel.SecaoPessoas);
        Assert.True(vm.EmPessoas);
        vm.Nome = "T";
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.Null(api.Gravado);
        Assert.True(vm.EmDados);
        Assert.NotNull(vm.Erros["nome"]);
        Assert.NotNull(vm.Erros["empresas"]);
    }

    [Fact]
    public async Task Nome_repetido_aparece_no_campo_e_a_janela_continua_aberta()
    {
        var api = new Api { Resposta = new SetorSalvo(false, Message: "Confira os campos destacados.", Errors: new Dictionary<string, string> { ["nome"] = "Já existe um setor com este nome." }) };
        var vm = api.Criar();
        await vm.CarregarAsync();
        vm.Nome = "TI";
        vm.Empresas[1].Marcada = true;
        var fechou = false;
        vm.Fechou += () => fechou = true;
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.False(fechou);
        Assert.Equal("Já existe um setor com este nome.", vm.Erros["nome"]);
        Assert.Equal("Confira os campos destacados.", vm.Erro);
    }

    [Fact]
    public async Task Ficha_existente_carrega_as_marcacoes_e_avisa_quando_fica_sem_gestor()
    {
        var id = Guid.NewGuid();
        var api = new Api
        {
            Ficha = new SetorFicha(id, new SetorDados("TI", false, [Bag.Id], [new MembroSetor(Ana.Id, true, true, Gestor: true)]), [Eng, Bag], [Ana, Gil]),
        };
        var vm = api.Criar(id);
        await vm.CarregarAsync();
        Assert.Equal("Dados do setor", vm.Titulo);
        Assert.Equal("TI", vm.Nome);
        Assert.False(vm.Ativo);
        Assert.False(vm.Empresas[0].Marcada);
        Assert.True(vm.Empresas[1].Marcada);
        Assert.True(vm.Pessoas[0].VerSetor);
        Assert.False(vm.SemGestor);

        var avisos = new List<string?>();
        vm.PropertyChanged += (_, e) => avisos.Add(e.PropertyName);
        vm.Pessoas[0].Gestor = false;
        Assert.True(vm.SemGestor);
        Assert.Contains(nameof(CadastroSetorViewModel.SemGestor), avisos);
    }

    [Fact]
    public async Task Lista_mostra_empresas_gestor_pessoas_e_situacao()
    {
        var tela = new TelaSetoresViewModel(new TelaSetoresViewModel.Api(_ => Task.FromResult<IReadOnlyList<SetorLinha>?>(
        [
            new SetorLinha(Guid.NewGuid(), "Manutenção", "BAG, ENG", true, 3, "Ana Souza"),
            new SetorLinha(Guid.NewGuid(), "Antigo", "", false, 0, ""),
        ])));
        await tela.CarregarAsync();
        Assert.Equal(["BAG, ENG", "Nenhuma empresa"], tela.Linhas.Select(l => l.Empresas));
        Assert.Equal(["Ana Souza", "Sem gestor (vai direto à Diretoria)"], tela.Linhas.Select(l => l.Gestores));
        Assert.Equal(["3 pessoas", "Ninguém"], tela.Linhas.Select(l => l.Pessoas));
        Assert.Equal(["Ativo", "Inativo"], tela.Linhas.Select(l => l.Situacao));
        Assert.Equal("2 setores, 1 ativo(s).", tela.Rodape);
        Assert.False(tela.Vazio);

        Guid? pedido = Guid.Empty;
        tela.PediuCadastro += id => pedido = id;
        tela.IncluirCommand.Execute(null);
        Assert.Null(pedido);
    }
}
