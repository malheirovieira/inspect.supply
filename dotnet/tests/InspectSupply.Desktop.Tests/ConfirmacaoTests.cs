using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Tests;

public class ConfirmacaoTests
{
    [Fact]
    public async Task Fechar_o_supply_confirma()
    {
        var vm = new ConfirmacaoViewModel("Sair do SUPPLY?", "texto", "Fechar o SUPPLY", alternativa: "Sair da conta", perigo: false);
        Assert.True(vm.TemAlternativa);
        Assert.True(vm.Primario);
        vm.ConfirmarCommand.Execute(null);
        Assert.Equal(EscolhaConfirmacao.Confirmar, await vm.Escolha);
        Assert.True(await vm.Resposta);
    }

    [Fact]
    public async Task Sair_da_conta_escolhe_a_alternativa_e_nao_confirma()
    {
        var vm = new ConfirmacaoViewModel("Sair do SUPPLY?", "texto", "Fechar o SUPPLY", alternativa: "Sair da conta", perigo: false);
        vm.EscolherAlternativaCommand.Execute(null);
        Assert.Equal(EscolhaConfirmacao.Alternativa, await vm.Escolha);
        Assert.False(await vm.Resposta);
    }

    [Fact]
    public async Task Cancelar_e_a_confirmacao_antiga_continuam_iguais()
    {
        var vm = new ConfirmacaoViewModel("Fechar a aba?", "texto", "Fechar sem salvar");
        Assert.False(vm.TemAlternativa);
        Assert.True(vm.Perigo);
        vm.CancelarCommand.Execute(null);
        vm.ConfirmarCommand.Execute(null); // depois de responder, não muda mais
        Assert.Equal(EscolhaConfirmacao.Cancelar, await vm.Escolha);
        Assert.False(await vm.Resposta);
    }
}
