using InspectSupply.Desktop.Navegacao;
using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Tests;

public class FaixaTests
{
    private static FaixaViewModel Criar() =>
        new(CatalogoTelas.Modulos.Select(m => new ModuloMenuViewModel(m, _ => true, _ => { })).ToList());

    [Fact]
    public void Comeca_recolhida_e_sem_modulo_selecionado()
    {
        var f = Criar();
        Assert.False(f.Fixa);
        Assert.False(f.Flutuante);
        Assert.DoesNotContain(f.Modulos, m => m.Selecionado);
    }

    [Fact]
    public void Um_clique_abre_por_cima_e_o_mesmo_modulo_fecha()
    {
        var f = Criar();
        var compras = f.Modulos[0];
        f.SelecionarCommand.Execute(compras);
        Assert.True(f.Flutuante);
        Assert.True(compras.Selecionado);

        f.SelecionarCommand.Execute(compras);
        Assert.False(f.Flutuante);
        Assert.False(compras.Selecionado);
    }

    [Fact]
    public void Outro_modulo_troca_a_faixa_aberta()
    {
        var f = Criar();
        f.SelecionarCommand.Execute(f.Modulos[0]);
        f.SelecionarCommand.Execute(f.Modulos[1]);
        Assert.True(f.Flutuante);
        Assert.Same(f.Modulos[1], f.Modulo);
        Assert.False(f.Modulos[0].Selecionado);
        Assert.True(f.Modulos[1].Selecionado);
    }

    [Fact]
    public void Escolher_tela_ou_clicar_fora_fecha_a_faixa_flutuante()
    {
        var f = Criar();
        f.SelecionarCommand.Execute(f.Modulos[0]);
        f.Fechar();
        Assert.False(f.Flutuante);
        Assert.DoesNotContain(f.Modulos, m => m.Selecionado);
    }

    [Fact]
    public void Dois_cliques_fixam_e_a_faixa_fica_aberta_ao_escolher_tela()
    {
        var f = Criar();
        var estoque = f.Modulos[1];
        // O primeiro clique do duplo abre por cima; o segundo fixa.
        f.SelecionarCommand.Execute(estoque);
        f.AlternarFixaCommand.Execute(estoque);
        Assert.True(f.Fixa);
        Assert.False(f.Flutuante);
        Assert.True(estoque.Selecionado);

        f.Fechar();
        Assert.True(estoque.Selecionado);

        // Fixa: um clique só troca o módulo.
        f.SelecionarCommand.Execute(f.Modulos[0]);
        Assert.True(f.Fixa);
        Assert.False(f.Flutuante);
        Assert.Same(f.Modulos[0], f.Modulo);
    }

    [Fact]
    public void Dois_cliques_com_a_faixa_fixa_recolhem()
    {
        var f = Criar();
        f.AlternarFixaCommand.Execute(f.Modulos[0]);
        f.SelecionarCommand.Execute(f.Modulos[0]);
        f.AlternarFixaCommand.Execute(f.Modulos[0]);
        Assert.False(f.Fixa);
        Assert.False(f.Flutuante);
        Assert.Equal("Fixar a faixa de ícones", f.Dica);
    }
}
