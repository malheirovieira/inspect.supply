using InspectSupply.Desktop.Navegacao;
using InspectSupply.Desktop.ViewModels;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Desktop.Tests;

// Cadastros › Usuários (pedido de 03/12/2026).
public class UsuariosTests
{
    private static readonly OpcaoEmpresa Eng = new(Guid.NewGuid(), 1, "EngeBag", "ENG", true);
    private static readonly OpcaoEmpresa Bag = new(Guid.NewGuid(), 2, "Bag Cleaner", "BAG", false);
    private static readonly OpcaoSetor Ti = new(Guid.NewGuid(), "TI", "BAG, ENG", true);

    private sealed class Api
    {
        public UsuarioDados? Gravado { get; private set; }
        public UsuarioSalvo Resposta { get; set; } = new(true, Guid.NewGuid(), SenhaTemporaria: "Sp-abcDEF234xyz");
        public UsuarioFicha Ficha { get; set; } = new(null, null, [Eng, Bag], [Ti], false, null);

        public CadastroUsuarioViewModel Criar(Guid? id = null) => new(id, new CadastroUsuarioViewModel.Api(
            () => Task.FromResult<UsuarioFicha?>(Ficha),
            d => { Gravado = d; return Task.FromResult(Resposta); },
            () => Task.FromResult(new UsuarioSalvo(true, id, SenhaTemporaria: "Sp-nova2345678a"))));
    }

    [Fact]
    public void Usuarios_fica_em_Cadastros_e_saiu_da_Parametrizacao()
    {
        var cadastros = CatalogoTelas.Modulos.Single(m => m.Id == "cadastros");
        Assert.Contains(cadastros.Telas, t => t.Propria == TelaPropria.Usuarios && t.Pronta);
        Assert.DoesNotContain(CatalogoTelas.Modulos.Single(m => m.Id == "param").Telas, t => t.Nome.StartsWith("Usuários"));
    }

    [Fact]
    public async Task Novo_usuario_grava_so_as_marcacoes_e_mostra_a_senha_uma_vez()
    {
        var api = new Api();
        var vm = api.Criar();
        var salvou = 0;
        vm.Salvou += () => salvou++;
        await vm.CarregarAsync();
        Assert.Equal(2, vm.Empresas.Count);
        Assert.Equal("Bag Cleaner (inativa)", vm.Empresas[1].Nome);
        Assert.Equal(Roles.Requester, vm.Papel.Valor);

        vm.Nome = "Maria da Silva";
        vm.Email = "Maria@EngeBag.com.br";
        vm.Empresas[0].Pedir = true;
        vm.Setores[0].Gestor = true;
        await vm.SalvarCommand.ExecuteAsync(null);

        Assert.Equal("maria@engebag.com.br", api.Gravado!.Email);
        Assert.Equal([new PermissaoEmpresa(Eng.Id, true, false, false)], api.Gravado.Empresas);
        Assert.Equal([new PermissaoSetor(Ti.Id, false, false, true, false)], api.Gravado.Setores);
        Assert.Equal(1, salvou);
        Assert.True(vm.MostrandoSenha);
        Assert.Equal("Sp-abcDEF234xyz", vm.SenhaTemporaria);

        string? copiada = null;
        vm.Copiar = s => copiada = s;
        vm.CopiarSenhaCommand.Execute(null);
        Assert.Equal("Sp-abcDEF234xyz", copiada);
        Assert.True(vm.Copiou);

        var fechou = false;
        vm.Fechou += () => fechou = true;
        vm.ConcluirSenhaCommand.Execute(null);
        Assert.True(fechou);
    }

    [Fact]
    public async Task Campo_invalido_volta_para_a_secao_Dados_e_nao_chama_a_API()
    {
        var api = new Api();
        var vm = api.Criar();
        await vm.CarregarAsync();
        vm.IrParaCommand.Execute(CadastroUsuarioViewModel.SecaoPermissoes);
        Assert.True(vm.EmPermissoes);
        vm.Nome = "Al";
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.Null(api.Gravado);
        Assert.True(vm.EmDados);
        Assert.NotNull(vm.Erros["nome"]);
        Assert.NotNull(vm.Erros["email"]);
    }

    [Fact]
    public async Task Erro_da_API_aparece_e_a_janela_continua_aberta()
    {
        var api = new Api { Resposta = new UsuarioSalvo(false, Message: "Confira os campos destacados.", Errors: new Dictionary<string, string> { ["email"] = "Esta pessoa já está cadastrada." }) };
        var vm = api.Criar();
        await vm.CarregarAsync();
        (vm.Nome, vm.Email) = ("Maria da Silva", "maria@engebag.com.br");
        var fechou = false;
        vm.Fechou += () => fechou = true;
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.False(fechou);
        Assert.Equal("Esta pessoa já está cadastrada.", vm.Erros["email"]);
        Assert.False(vm.MostrandoSenha);
    }

    [Fact]
    public async Task Ficha_existente_carrega_as_permissoes_e_a_propria_pessoa_nao_se_desativa()
    {
        var id = Guid.NewGuid();
        var api = new Api
        {
            Ficha = new UsuarioFicha(id, new UsuarioDados("Ana Souza", "ana@engebag.com.br", Roles.Admin, true,
                [new PermissaoEmpresa(Bag.Id, false, true, true)], [new PermissaoSetor(Ti.Id, true, true, false, true)]),
                [Eng, Bag], [Ti], EuMesmo: true, UltimoAcesso: null),
            Resposta = new UsuarioSalvo(true, id),
        };
        var vm = api.Criar(id);
        await vm.CarregarAsync();
        Assert.True(vm.EhAdministrador);
        Assert.True(vm.Empresas[1].Comprar);
        Assert.False(vm.Empresas[0].Pedir);
        Assert.True(vm.Setores[0].Diretor);
        Assert.False(vm.PodeDesativar);
        Assert.False(vm.PodeGerarSenha);

        var fechou = false;
        vm.Fechou += () => fechou = true;
        await vm.SalvarCommand.ExecuteAsync(null);
        Assert.True(fechou);                      // sem senha nova: fecha direto
    }

    [Fact]
    public async Task Nova_senha_aparece_e_concluir_volta_ao_formulario()
    {
        var id = Guid.NewGuid();
        var api = new Api { Ficha = new UsuarioFicha(id, new UsuarioDados("Ana Souza", "ana@engebag.com.br", Roles.Buyer, true, [], []), [Eng], [], false, null) };
        var vm = api.Criar(id);
        await vm.CarregarAsync();
        Assert.True(vm.PodeGerarSenha);
        vm.PedirSenhaCommand.Execute(null);
        Assert.True(vm.ConfirmandoSenha);
        await vm.GerarSenhaCommand.ExecuteAsync(null);
        Assert.Equal("Sp-nova2345678a", vm.SenhaTemporaria);
        vm.ConcluirSenhaCommand.Execute(null);
        Assert.False(vm.MostrandoSenha);
    }

    [Fact]
    public async Task Lista_mostra_situacao_e_resumo_das_permissoes()
    {
        var linhas = new List<UsuarioLinha>
        {
            new(Guid.NewGuid(), "Ana", "ana@x.com", Roles.Admin, true, false, DateTimeOffset.UtcNow, 0, 0),
            new(Guid.NewGuid(), "Bruno", "bruno@x.com", Roles.Buyer, true, true, null, 1, 2),
            new(Guid.NewGuid(), "Carla", "carla@x.com", Roles.Requester, false, false, null, 0, 0),
        };
        string? busca = null;
        var tela = new TelaUsuariosViewModel(new TelaUsuariosViewModel.Api(q => { busca = q; return Task.FromResult<IReadOnlyList<UsuarioLinha>?>(linhas); }));
        tela.Busca = "  an ";
        await tela.CarregarAsync();
        Assert.Equal("an", busca);
        Assert.Equal(["ativo", "pendente", "inativo"], tela.Linhas.Select(l => l.Tom));
        Assert.Equal("Todas (administrador)", tela.Linhas[0].Permissoes);
        Assert.Equal("1 empresa · 2 setores", tela.Linhas[1].Permissoes);
        Assert.Equal("Nunca entrou", tela.Linhas[1].UltimoAcesso);
        Assert.Equal("3 usuários, 2 ativo(s).", tela.Rodape);

        Guid? pedido = Guid.Empty;
        tela.PediuCadastro += id => pedido = id;
        tela.IncluirCommand.Execute(null);
        Assert.Null(pedido);
        tela.AbrirCommand.Execute(tela.Linhas[2]);
        Assert.Equal(linhas[2].Id, pedido);
    }
}
