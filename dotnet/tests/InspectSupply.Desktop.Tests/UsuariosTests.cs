using InspectSupply.Desktop.Navegacao;
using InspectSupply.Desktop.ViewModels;
using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Permissoes;
using InspectSupply.Domain.Requisicoes;
using P = InspectSupply.Domain.Permissoes.Permissoes;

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

        public SenhaUsuarioRequest? SenhaDefinida { get; private set; }

        public CadastroUsuarioViewModel Criar(Guid? id = null) => new(id, new CadastroUsuarioViewModel.Api(
            () => Task.FromResult<UsuarioFicha?>(Ficha),
            d => { Gravado = d; return Task.FromResult(Resposta); },
            () => Task.FromResult(new UsuarioSalvo(true, id, SenhaTemporaria: "Sp-nova2345678a")),
            r => { SenhaDefinida = r; return Task.FromResult(new UsuarioSalvo(true, id, "Senha alterada.")); }));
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
        vm.Empresas[1].Diretoria = true;
        vm.Setores[0].Gestor = true;
        await vm.SalvarCommand.ExecuteAsync(null);

        Assert.Equal("maria@engebag.com.br", api.Gravado!.Email);
        Assert.Equal([new PermissaoEmpresa(Eng.Id, true, false, false), new PermissaoEmpresa(Bag.Id, false, false, false, Diretoria: true)], api.Gravado.Empresas);
        Assert.Equal([new PermissaoSetor(Ti.Id, false, false, true)], api.Gravado.Setores);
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
                [new PermissaoEmpresa(Bag.Id, false, true, true, Diretoria: true)], [new PermissaoSetor(Ti.Id, true, true, false)]),
                [Eng, Bag], [Ti], EuMesmo: true, UltimoAcesso: null),
            Resposta = new UsuarioSalvo(true, id),
        };
        var vm = api.Criar(id);
        await vm.CarregarAsync();
        Assert.True(vm.EhAdministrador);
        Assert.True(vm.Empresas[1].Comprar);
        Assert.False(vm.Empresas[0].Pedir);
        Assert.True(vm.Empresas[1].Diretoria);
        Assert.True(vm.Setores[0].VerSetor);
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

    [Fact]
    public void Todo_item_do_menu_tem_a_sua_tela_na_grade_de_permissoes()
    {
        // Usuários e Setores são só do Administrador e ficam fora da grade.
        var chaves = CatalogoTelas.Modulos.SelectMany(m => m.Telas)
            .Where(t => t.Propria is not (TelaPropria.Usuarios or TelaPropria.Setores) && t.Nome != "Parâmetros do sistema")
            .Select(t => t.Chave).ToList();
        Assert.DoesNotContain(null, chaves);
        // Pedidos pendentes e Pedidos recusados são consultas das Requisições: usam a mesma chave.
        Assert.Equal(P.Telas.Select(t => t.Chave).Order(), chaves.Distinct().Order());
        Assert.Equal(3, chaves.Count(c => c == P.Requisicoes));
    }

    private static CelulaPermissao Celula(CadastroUsuarioViewModel vm, string tela, string acao) =>
        vm.ModulosPermissao.SelectMany(m => m.Telas).SelectMany(t => t.Celulas).Single(c => c.Tela == tela && c.Acao == acao);

    [Fact]
    public async Task Ajuste_por_usuario_vai_na_gravacao_e_trocar_o_grupo_volta_ao_padrao()
    {
        var api = new Api();
        var vm = api.Criar();
        await vm.CarregarAsync();
        Assert.Equal(0, vm.Ajustes);
        Assert.Contains(vm.DescricaoGrupo, l => l.Modulo == "Compras");

        var comprar = Celula(vm, P.PedidoCompra, Acao.Incluir);
        Assert.False(comprar.Marcada);
        comprar.Marcada = true;
        Assert.True(comprar.Ajustada);
        Assert.Equal(1, vm.Ajustes);
        Assert.Contains(P.Chave(P.PedidoCompra, Acao.Incluir), vm.Dados().Telas!);

        vm.Papel = vm.Papeis.Single(p => p.Valor == Roles.Buyer);
        Assert.Equal(0, vm.Ajustes);
        Assert.True(Celula(vm, P.Inventario, Acao.Excluir).Marcada);

        vm.Papel = vm.Papeis.Single(p => p.Valor == Roles.Admin);
        Assert.All(vm.ModulosPermissao.SelectMany(m => m.Telas).SelectMany(t => t.Celulas), c => Assert.True(c.Marcada && c.Travada));
        Assert.Null(vm.Dados().Telas);
    }

    [Fact]
    public async Task Ficha_marca_as_telas_que_valem_hoje_e_conta_os_ajustes()
    {
        var id = Guid.NewGuid();
        var telas = P.Padrao(Roles.Requester).Where(k => k != P.Chave(P.Requisicoes, Acao.Excluir)).ToList();
        var api = new Api { Ficha = new UsuarioFicha(id, new UsuarioDados("Ana Souza", "ana@x.com", Roles.Requester, true, [], [], telas), [Eng], [Ti], false, null) };
        var vm = api.Criar(id);
        await vm.CarregarAsync();
        Assert.False(Celula(vm, P.Requisicoes, Acao.Excluir).Marcada);
        Assert.Equal(1, vm.Ajustes);
        vm.RestaurarGrupoCommand.Execute(null);
        Assert.Equal(0, vm.Ajustes);
    }

    [Fact]
    public async Task Alterar_senha_valida_e_manda_pedir_troca()
    {
        var id = Guid.NewGuid();
        var api = new Api { Ficha = new UsuarioFicha(id, new UsuarioDados("Ana Souza", "ana@x.com", Roles.Buyer, true, [], []), [Eng], [], false, null) };
        var vm = api.Criar(id);
        await vm.CarregarAsync();
        vm.AbrirAlterarSenhaCommand.Execute(null);
        Assert.True(vm.AlterandoSenha);
        (vm.NovaSenha, vm.ConfirmacaoSenha) = ("Engebag2026", "Outra2026");
        await vm.SalvarSenhaCommand.ExecuteAsync(null);
        Assert.Null(api.SenhaDefinida);
        Assert.NotNull(vm.ErroSenha);

        vm.ConfirmacaoSenha = "Engebag2026";
        await vm.SalvarSenhaCommand.ExecuteAsync(null);
        Assert.Equal(new SenhaUsuarioRequest("Engebag2026", true), api.SenhaDefinida);
        Assert.False(vm.AlterandoSenha);
        Assert.Equal("Senha alterada.", vm.AvisoAcesso);
        Assert.Equal("", vm.NovaSenha);
    }
}
