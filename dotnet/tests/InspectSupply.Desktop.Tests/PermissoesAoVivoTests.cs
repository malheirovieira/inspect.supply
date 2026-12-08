using InspectSupply.Desktop.Navegacao;
using InspectSupply.Desktop.Services;
using InspectSupply.Desktop.ViewModels;
using InspectSupply.Domain.Contracts;

namespace InspectSupply.Desktop.Tests;

// Permissões ao vivo (pedido de 08/12/2026): o menu e o + acompanham o que o
// administrador libera, sem sair e entrar de novo.
public class PermissoesAoVivoTests
{
    private static MeResponse Me(bool podePedir = false, string[]? setores = null, string[]? permissoes = null) => new(
        Guid.Empty, Guid.Empty, "EngeBag", "REQUESTER", "Ana", "Ana", "ana@engebag.com.br", null, false,
        podePedir, false, false, false, setores ?? ["Compras"], permissoes ?? ["compras.requisicoes:CONSULTAR"]);

    [Fact]
    public void Mesmo_me_compara_as_listas_pelo_conteudo()
    {
        Assert.True(ApiClient.MesmoMe(Me(), Me()));
        Assert.True(ApiClient.MesmoMe(null, null));
        Assert.False(ApiClient.MesmoMe(Me(), null));
        Assert.False(ApiClient.MesmoMe(Me(), Me(podePedir: true)));
        Assert.False(ApiClient.MesmoMe(Me(), Me(setores: ["Compras", "TI"])));
        Assert.False(ApiClient.MesmoMe(Me(), Me(permissoes: ["compras.requisicoes:CONSULTAR", "compras.requisicoes:INCLUIR"])));
        Assert.False(ApiClient.MesmoMe(Me(), Me() with { DisplayName = "Ana Souza" }));
    }

    [Fact]
    public void Faixa_libera_e_trava_o_botao_na_hora()
    {
        var aprovacoes = CatalogoTelas.Modulos.SelectMany(m => m.Telas).First(t => t.Lista == Views.ListMode.Approvals);
        var modulo = new ModuloMenuViewModel(CatalogoTelas.Modulos.First(m => m.Telas.Contains(aprovacoes)), _ => false, _ => { });
        var item = modulo.Itens.Single(i => i.Tela == aprovacoes);
        Assert.False(item.Habilitada);
        Assert.Equal("Sem acesso", item.Selo);

        var avisos = new List<string?>();
        item.PropertyChanged += (_, e) => avisos.Add(e.PropertyName);
        var podeAbrir = 0;
        item.AbrirCommand.CanExecuteChanged += (_, _) => podeAbrir++;
        modulo.AplicarPermissoes(_ => true);

        Assert.True(item.Habilitada);
        Assert.Null(item.Selo);
        Assert.True(item.AbrirCommand.CanExecute(null));
        Assert.Contains(nameof(TelaItemViewModel.Habilitada), avisos);
        Assert.Contains(nameof(TelaItemViewModel.Selo), avisos);
        Assert.True(podeAbrir > 0);

        modulo.AplicarPermissoes(_ => false);
        Assert.False(item.AbrirCommand.CanExecute(null));
    }

    [Fact]
    public void Tela_em_breve_continua_em_breve()
    {
        var modulo = new ModuloMenuViewModel(CatalogoTelas.Modulos[0], _ => false, _ => { });
        modulo.AplicarPermissoes(_ => true);
        Assert.All(modulo.Itens.Where(i => !i.Pronta), i => Assert.Equal("Em breve", i.Selo));
    }
}
