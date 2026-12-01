using InspectSupply.Desktop.ViewModels;
using InspectSupply.Domain.Contracts;

namespace InspectSupply.Desktop.Tests;

public class PesquisaTests
{
    private static (PesquisaViewModel vm, List<string> abertos) Criar(
        Func<string, CancellationToken, Task<IReadOnlyList<ResultadoPesquisa>>>? api = null)
    {
        var abertos = new List<string>();
        ResultadoPesquisa Tela(string nome, string modulo, string desc) =>
            PesquisaViewModel.Tela(nome, modulo, desc, "Icone.Compras", () => abertos.Add(nome));
        var telas = new List<ResultadoPesquisa>
        {
            Tela("Agenda", "Carregamentos e descargas", "Carregamentos, descargas e compromissos."),
            Tela("Solicitação de compra", "Compras", "Pedidos de material feitos pelas áreas."),
            Tela("Cotação", "Compras · em breve", "Cotações com fornecedores e comparação de preços."),
            Tela("Situação de estoque", "Estoque · em breve", "Saldos por cliente e lote ainda não expedidos."),
        };
        return (new PesquisaViewModel(telas, [telas[0], telas[1]], api), abertos);
    }

    private static IEnumerable<string> Nomes(PesquisaViewModel vm) => vm.Grupos.SelectMany(g => g.Itens).Select(r => r.Nome);

    [Fact]
    public void Sem_texto_mostra_sugestoes_com_a_primeira_selecionada()
    {
        var (vm, _) = Criar();
        vm.Abrir();
        Assert.Equal("Sugestões", Assert.Single(vm.Grupos).Titulo);
        Assert.Equal(["Agenda", "Solicitação de compra"], Nomes(vm));
        Assert.Equal("Agenda", vm.Selecionado?.Nome);
    }

    [Theory]
    [InlineData("solicitacao", "Solicitação de compra")]
    [InlineData("COTAÇÃO", "Cotação")]
    [InlineData("expedidos", "Situação de estoque")] // procura também na descrição
    public void Ignora_acentos_e_maiusculas(string termo, string esperado)
    {
        var (vm, _) = Criar();
        vm.Termo = termo;
        Assert.Equal("Telas", Assert.Single(vm.Grupos).Titulo);
        Assert.Contains(esperado, Nomes(vm));
    }

    [Fact]
    public void Sem_resultado_mostra_a_mensagem_com_o_termo()
    {
        var (vm, _) = Criar();
        vm.Termo = "zzz";
        Assert.Empty(vm.Grupos);
        Assert.True(vm.SemResultado);
        Assert.Equal("Nada encontrado para “zzz”.", vm.TextoSemResultado);
    }

    [Fact]
    public void Setas_circulam_e_Enter_abre_e_fecha()
    {
        var (vm, abertos) = Criar();
        vm.Abrir();
        vm.AnteriorCommand.Execute(null); // de Agenda volta para a última
        Assert.Equal("Solicitação de compra", vm.Selecionado?.Nome);
        vm.ProximoCommand.Execute(null);
        Assert.Equal("Agenda", vm.Selecionado?.Nome);
        vm.ProximoCommand.Execute(null);
        vm.AbrirSelecionadoCommand.Execute(null);
        Assert.Equal(["Solicitação de compra"], abertos);
        Assert.False(vm.Aberta);
        Assert.Equal("", vm.Termo);
    }

    [Fact]
    public async Task Requisicoes_da_api_entram_num_grupo_proprio()
    {
        var row = new RequisitionRow(Guid.NewGuid(), "ENG-0042/26", "COMPRADA", null, "Engebag", "ENG", "Manutenção", "Ana Lima", false, 2, 100, DateTimeOffset.Now, null, null);
        var (vm, _) = Criar((termo, _) => Task.FromResult<IReadOnlyList<ResultadoPesquisa>>([PesquisaViewModel.Requisicao(row, () => { })]));
        vm.Termo = "ENG-0042";
        Assert.True(vm.Buscando);
        Assert.False(vm.SemResultado); // não pisca "nada encontrado" enquanto busca
        await Task.Delay(600);
        Assert.False(vm.Buscando);
        var grupo = Assert.Single(vm.Grupos);
        Assert.Equal("Requisições", grupo.Titulo);
        Assert.Equal("Requisição ENG-0042/26", Assert.Single(grupo.Itens).Nome);
    }
}
