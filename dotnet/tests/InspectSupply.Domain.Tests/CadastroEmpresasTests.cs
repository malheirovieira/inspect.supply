using InspectSupply.Domain.Contracts;
using C = InspectSupply.Domain.Empresas.Cadastro;

namespace InspectSupply.Domain.Tests;

public class CadastroEmpresasTests
{
    private static readonly EnderecoDados SemEndereco = new(null, null, null, null, null, null);

    private static EmpresaDados Empresa(int? codigo = 1, string razao = "EngeBag Indústria de Embalagens Ltda", string fantasia = "EngeBag",
        string sigla = "eng", string? cnpj = "11.222.333/0001-81", string? ie = null, EnderecoDados? endereco = null,
        string? tel = null, string? email = null) =>
        new(codigo, razao, fantasia, sigla, cnpj, ie, endereco ?? SemEndereco, tel, email);

    [Theory]
    [InlineData("11222333000181", true)]
    [InlineData("11222333000182", false)]
    [InlineData("11111111111111", false)]
    [InlineData("1122233300018", false)]
    [InlineData(null, false)]
    public void Cnpj_confere_os_digitos_verificadores(string? cnpj, bool valido) => Assert.Equal(valido, C.CnpjValido(cnpj));

    [Fact]
    public void Empresa_valida_normaliza_os_campos()
    {
        var r = C.ValidarEmpresa(Empresa(ie: " isento ", endereco: new("01310-100", " Av.  Paulista ", "1000", "Bela Vista", "São Paulo", "sp"),
            tel: "(11) 98765-4321", email: " compras@engebag.com.br "));
        Assert.True(r.Ok);
        var v = r.Valor!;
        Assert.Equal("ENG", v.Sigla);
        Assert.Equal("11222333000181", v.Cnpj);
        Assert.Equal("ISENTO", v.InscricaoEstadual);
        Assert.Equal("01310100", v.Endereco.Cep);
        Assert.Equal("Av. Paulista", v.Endereco.Rua);
        Assert.Equal("SP", v.Endereco.Uf);
        Assert.Equal("11987654321", v.Telefone);
        Assert.Equal("compras@engebag.com.br", v.Email);
    }

    [Fact]
    public void Opcionais_vazios_viram_null()
    {
        var r = C.ValidarEmpresa(Empresa(cnpj: " ", ie: "", tel: "", email: "  "));
        Assert.True(r.Ok);
        Assert.Null(r.Valor!.Cnpj);
        Assert.Null(r.Valor.InscricaoEstadual);
        Assert.Null(r.Valor.Telefone);
        Assert.Null(r.Valor.Email);
    }

    [Fact]
    public void Empresa_invalida_aponta_cada_campo()
    {
        var r = C.ValidarEmpresa(Empresa(codigo: null, razao: " ", fantasia: "E", sigla: "ENGEBAG", cnpj: "11.222.333/0001-82",
            ie: "1a", endereco: new("123", null, null, null, null, "XX"), tel: "1234", email: "sem-arroba"));
        Assert.False(r.Ok);
        Assert.Null(r.Valor);
        Assert.Equal(
            ["cep", "cnpj", "codigo", "email", "inscricaoEstadual", "nomeFantasia", "razaoSocial", "sigla", "telefone", "uf"],
            r.Erros.Keys.Order());
    }

    [Theory]
    [InlineData(0)]
    [InlineData(10000)]
    public void Codigo_vai_de_1_a_9999(int codigo) => Assert.True(C.ValidarEmpresa(Empresa(codigo: codigo)).Erros.ContainsKey("codigo"));

    [Fact]
    public void Grupo_exige_so_o_nome()
    {
        Assert.True(C.ValidarGrupo(new GrupoDados("Grupo EngeBag", null, null, null, SemEndereco, null, null)).Ok);
        var r = C.ValidarGrupo(new GrupoDados(" ", "X", null, null, SemEndereco, null, null));
        Assert.Equal(["nome", "razaoSocial"], r.Erros.Keys.Order());
    }

    [Fact]
    public void Formatos_de_exibicao()
    {
        Assert.Equal("11.222.333/0001-81", C.FormatarCnpj("11222333000181"));
        Assert.Equal("01310-100", C.FormatarCep("01310100"));
        Assert.Equal("(11) 98765-4321", C.FormatarTelefone("11987654321"));
        Assert.Equal("(11) 3456-7890", C.FormatarTelefone("1134567890"));
    }

    [Fact]
    public void Topo_usa_a_razao_social_ou_o_nome_fantasia()
    {
        Assert.Equal("EngeBag Indústria Ltda", C.NomeNoTopo(new EmpresaResumo(Guid.NewGuid(), 1, "EngeBag Indústria Ltda", "EngeBag", "ENG", null)));
        Assert.Equal("EngeBag", C.NomeNoTopo(new EmpresaResumo(Guid.NewGuid(), 1, "", "EngeBag", "ENG", null)));
    }
}
