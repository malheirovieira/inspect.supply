using InspectSupply.Domain.Contracts;
using S = InspectSupply.Domain.Setores.Setores;

namespace InspectSupply.Domain.Tests;

// Cadastros › Setores (pedido de 07/12/2026): as mesmas regras da versão web.
public class SetoresTests
{
    private static readonly Guid Eng = Guid.NewGuid(), Bag = Guid.NewGuid();
    private static readonly Guid Ana = Guid.NewGuid(), Gil = Guid.NewGuid();

    [Fact]
    public void Valida_e_limpa_o_nome_e_as_empresas()
    {
        var r = S.Validar(new SetorDados("  Manutenção   Elétrica ", true, [Eng, Eng, Guid.Empty, Bag], []));
        Assert.True(r.Ok);
        Assert.Equal("Manutenção Elétrica", r.Valor!.Nome);
        Assert.Equal([Eng, Bag], r.Valor.Empresas);
    }

    [Theory]
    [InlineData("")]
    [InlineData("T")]
    [InlineData("   ")]
    public void Recusa_nome_curto(string nome)
    {
        var r = S.Validar(new SetorDados(nome, true, [Eng], []));
        Assert.False(r.Ok);
        Assert.Equal(["nome"], r.Erros.Keys);
    }

    [Fact]
    public void Recusa_nome_acima_de_80_caracteres()
    {
        Assert.True(S.Validar(new SetorDados(new string('a', 80), true, [Eng], [])).Ok);
        Assert.Equal(["nome"], S.Validar(new SetorDados(new string('a', 81), true, [Eng], [])).Erros.Keys);
    }

    [Fact]
    public void Exige_ao_menos_uma_empresa()
    {
        var r = S.Validar(new SetorDados("TI", true, [Guid.Empty], []));
        Assert.False(r.Ok);
        Assert.Equal(["empresas"], r.Erros.Keys);
    }

    [Fact]
    public void Guarda_so_as_pessoas_com_alguma_marcacao_uma_vez_cada()
    {
        var r = S.Validar(new SetorDados("TI", false, [Eng],
        [
            new MembroSetor(Ana, Criar: true, VerSetor: false, Gestor: false),
            new MembroSetor(Gil, false, false, false),                      // sem marcação: sai
            new MembroSetor(Ana, false, false, true),                       // repetida: vale a primeira
            new MembroSetor(Guid.Empty, true, true, true),                  // sem pessoa: sai
            new MembroSetor(Gil, false, false, Gestor: true),
        ]));
        Assert.True(r.Ok);
        Assert.False(r.Valor!.Ativo);
        Assert.Equal([new MembroSetor(Ana, true, false, false), new MembroSetor(Gil, false, false, true)], r.Valor.Pessoas);
    }
}
