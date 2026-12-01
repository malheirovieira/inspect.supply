using InspectSupply.Domain.Filtros;

namespace InspectSupply.Domain.Tests;

public class FiltrosTests
{
    private static readonly IReadOnlyList<CampoFiltro> Campos = Filtros.Filtros.CamposRequisicoes;
    private static string? Validar(params Condicao[] c) => Filtros.Filtros.Validar(Campos, c);

    [Fact]
    public void Condicoes_validas_passam()
    {
        Assert.Null(Validar(
            new Condicao("status", Operadores.Igual, "COMPRADA"),
            new Condicao("empresa", Operadores.Contem, "Engebag"),
            new Condicao("enviada", Operadores.Entre, "2026-11-01", "2026-11-30"),
            new Condicao("total", Operadores.APartir, "100000")));
        Assert.Null(Validar());
    }

    [Theory]
    [InlineData("xyz", "igual", "A", null, "Campo de filtro inválido.")]
    [InlineData("status", "contem", "COMPRADA", null, "Operador inválido para Status.")]
    [InlineData("status", "igual", "INEXISTENTE", null, "Informe um valor válido para Status.")]
    [InlineData("empresa", "contem", "  ", null, "Informe um valor válido para Empresa.")]
    [InlineData("enviada", "igual", "30/11/2026", null, "Informe um valor válido para Enviada em.")]
    [InlineData("enviada", "entre", "2026-11-01", null, "Informe os dois valores de Enviada em.")]
    [InlineData("enviada", "entre", "2026-12-01", "2026-11-01", "Em Enviada em, a primeira data deve ser anterior à segunda.")]
    [InlineData("total", "entre", "500", "100", "Em Total estimado, o primeiro valor deve ser menor que o segundo.")]
    [InlineData("total", "a_partir", "-5", null, "Informe um valor válido para Total estimado.")]
    public void Condicoes_invalidas_sao_recusadas(string campo, string op, string? v1, string? v2, string erro)
    {
        Assert.Equal(erro, Validar(new Condicao(campo, op, v1, v2)));
    }

    [Fact]
    public void Limite_de_condicoes()
    {
        var muitas = Enumerable.Repeat(new Condicao("empresa", Operadores.Contem, "a"), 11).ToArray();
        Assert.Equal("Use no máximo 10 condições.", Validar(muitas));
    }

    [Theory]
    [InlineData("a", "Dê um nome ao filtro (pelo menos 2 caracteres).")]
    [InlineData("Compras do mês", null)]
    public void Nome_do_filtro(string nome, string? erro) => Assert.Equal(erro, Filtros.Filtros.ValidarNome(nome));

    [Fact]
    public void Leitura_de_data_e_valor_digitados()
    {
        Assert.Equal("2026-11-30", Filtros.Filtros.LerDataBr("30/11/2026"));
        Assert.Equal("2026-01-05", Filtros.Filtros.LerDataBr("5/1/2026"));
        Assert.Null(Filtros.Filtros.LerDataBr("31/02/2026"));
        Assert.Equal("123456", Filtros.Filtros.LerValor("1.234,56"));
        Assert.Null(Filtros.Filtros.LerValor("abc"));
    }

    [Fact]
    public void Descricao_legivel()
    {
        Assert.Equal("Status igual a Comprada", Filtros.Filtros.Descrever(Campos, new Condicao("status", Operadores.Igual, "COMPRADA")));
        Assert.Equal("Enviada em entre 01/11/2026 e 30/11/2026", Filtros.Filtros.Descrever(Campos, new Condicao("enviada", Operadores.Entre, "2026-11-01", "2026-11-30")));
        Assert.Equal("Total estimado a partir de R$ 1.000,00", Filtros.Filtros.Descrever(Campos, new Condicao("total", Operadores.APartir, "100000")));
    }

    [Fact]
    public void Telas_conhecidas()
    {
        Assert.True(Filtros.Filtros.TelaValida(Filtros.Filtros.TelaPedido));
        Assert.False(Filtros.Filtros.TelaValida("outra/tela"));
        Assert.False(Filtros.Filtros.TelaValida(null));
    }
}
