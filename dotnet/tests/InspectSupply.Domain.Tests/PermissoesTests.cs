using InspectSupply.Domain.Permissoes;
using InspectSupply.Domain.Requisicoes;
using P = InspectSupply.Domain.Permissoes.Permissoes;
using U = InspectSupply.Domain.Usuarios.Usuarios;

namespace InspectSupply.Domain.Tests;

// Permissões por tela e ação: grupo como modelo, ajuste por usuário (decisões de 03/12/2026).
public class PermissoesTests
{
    private static readonly string IncluirRequisicao = P.Chave(P.Requisicoes, Acao.Incluir);
    private static readonly string ComprarPedido = P.Chave(P.PedidoCompra, Acao.Incluir);

    [Fact]
    public void Cada_tela_tem_consultar_e_chave_unica()
    {
        Assert.All(P.Telas, t => Assert.Contains(Acao.Consultar, t.Acoes));
        Assert.Equal(P.Telas.Count, P.Telas.Select(t => t.Chave).Distinct().Count());
        Assert.All(P.Telas, t => Assert.Matches(@"^[a-z]+\.[a-z_]+$", t.Chave));   // o mesmo check da migration 0008
    }

    [Fact]
    public void Requisitante_pede_e_aprova_mas_nao_compra()
    {
        var r = P.Padrao(Roles.Requester);
        Assert.Contains(IncluirRequisicao, r);
        Assert.Contains(P.Chave(P.AprovacaoCompras, Acao.Aprovar), r);
        Assert.DoesNotContain(ComprarPedido, r);
        Assert.Contains(ComprarPedido, P.Padrao(Roles.Buyer));
    }

    [Fact]
    public void Excecoes_guardam_so_o_que_difere_do_grupo_e_voltam_iguais()
    {
        var marcadas = P.Padrao(Roles.Requester).Where(k => k != IncluirRequisicao).Append(ComprarPedido).Append("inventada:CONSULTAR").ToList();
        var excecoes = P.Excecoes(Roles.Requester, marcadas);
        Assert.Equal(2, excecoes.Count);
        Assert.Contains(new PermissaoExcecao(P.Requisicoes, Acao.Incluir, false), excecoes);
        Assert.Contains(new PermissaoExcecao(P.PedidoCompra, Acao.Incluir, true), excecoes);

        var efetivas = P.Efetivas(Roles.Requester, excecoes);
        Assert.DoesNotContain(IncluirRequisicao, efetivas);
        Assert.Contains(ComprarPedido, efetivas);
        Assert.DoesNotContain("inventada:CONSULTAR", efetivas);
    }

    [Fact]
    public void Administrador_tem_tudo_sempre()
    {
        Assert.Empty(P.Excecoes(Roles.Admin, []));
        var efetivas = P.Efetivas(Roles.Admin, [new PermissaoExcecao(P.Requisicoes, Acao.Excluir, false)]);
        Assert.Contains(P.Chave(P.Requisicoes, Acao.Excluir), efetivas);
        Assert.Contains(P.Descrever(Roles.Admin), l => l.Modulo == "Acesso");
    }

    [Fact]
    public void Acao_que_nao_existe_na_tela_e_ignorada()
    {
        Assert.False(P.Existe(P.AprovacaoCompras, Acao.Excluir));
        var efetivas = P.Efetivas(Roles.Requester, [new PermissaoExcecao(P.AprovacaoCompras, Acao.Excluir, true)]);
        Assert.DoesNotContain(P.Chave(P.AprovacaoCompras, Acao.Excluir), efetivas);
    }

    [Fact]
    public void Descricao_do_grupo_lista_modulos_telas_e_acoes()
    {
        var compras = P.Descrever(Roles.Requester).Single(l => l.Modulo == "Compras");
        Assert.Contains("Requisições (consultar, incluir, alterar, excluir)", compras.Texto);
        Assert.Contains("Aprovação de pedidos (consultar, aprovar)", compras.Texto);
        Assert.DoesNotContain(P.Descrever(Roles.Requester), l => l.Modulo == "Logística");
    }

    [Fact]
    public void Acoes_da_ficha_viram_acoes_de_permissao()
    {
        Assert.Equal(Acao.Incluir, P.AcaoDeCompra(BuyerAction.Comprar));
        Assert.Equal(Acao.Cancelar, P.AcaoDeCompra(BuyerAction.Cancelar));
        Assert.Equal(Acao.Alterar, P.AcaoDeCompra(BuyerAction.Reabrir));
        Assert.Equal(Acao.Cancelar, P.AcaoDeRecebimento(ReceiverAction.Desfazer));
        IReadOnlySet<string> soAlterar = new HashSet<string> { P.Chave(P.Requisicoes, Acao.Alterar) };
        Assert.True(soAlterar.PodeEditarRequisicao());
        Assert.False(soAlterar.Pode(P.Requisicoes, Acao.Excluir));
    }

    [Theory]
    [InlineData("curta1", "curta1", "senha")]
    [InlineData("semnumeros", "semnumeros", "senha")]
    [InlineData("Senha1234", "Senha12345", "confirmacao")]
    public void Senha_definida_pelo_administrador(string senha, string confirmacao, string campo) =>
        Assert.Equal(campo, U.ValidarSenha(senha, confirmacao)?.Campo);

    [Fact]
    public void Senha_valida() => Assert.Null(U.ValidarSenha("Engebag2026", "Engebag2026"));
}
