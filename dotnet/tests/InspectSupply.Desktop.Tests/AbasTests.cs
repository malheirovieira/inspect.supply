using InspectSupply.Desktop.ViewModels;

namespace InspectSupply.Desktop.Tests;

public class AbasTests
{
    private sealed class Confirmador
    {
        public bool Resposta { get; set; } = true;
        public List<(IReadOnlyList<AbaViewModel> Abas, bool Varias)> Perguntas { get; } = [];

        public Task<bool> Perguntar(IReadOnlyList<AbaViewModel> abas, bool varias)
        {
            Perguntas.Add((abas, varias));
            return Task.FromResult(Resposta);
        }
    }

    private static AbaViewModel Aba(string id, bool alterada = false)
    {
        var tela = new TelaPendenteViewModel(id, "Compras", "");
        tela.Alterada = alterada;
        return new AbaViewModel(id, id, "compras", "Compras", "Icone.Compras", tela);
    }

    private static (GerenciadorAbas abas, Confirmador conf) Criar(int limite = 12)
    {
        var conf = new Confirmador();
        return (new GerenciadorAbas(conf.Perguntar, limite), conf);
    }

    private static IEnumerable<string> Ids(GerenciadorAbas g) => g.Abas.Select(a => a.Id);

    [Fact]
    public void Cada_tela_abre_uma_aba_e_a_nova_fica_ativa()
    {
        var (g, _) = Criar();
        g.Abrir("agenda", () => Aba("agenda"));
        g.Abrir("cadastro", () => Aba("cadastro"));
        var pedido = g.Abrir("pedido", () => Aba("pedido"));
        Assert.Equal(["agenda", "cadastro", "pedido"], Ids(g));
        Assert.Same(pedido, g.Ativa);
        Assert.Equal([false, false, true], g.Abas.Select(a => a.Ativa));
        Assert.Equal("3 abas abertas", g.Resumo);
    }

    [Fact]
    public void Abrir_tela_ja_aberta_so_ativa_a_aba_dela()
    {
        var (g, _) = Criar();
        var agenda = g.Abrir("agenda", () => Aba("agenda"));
        g.Abrir("pedido", () => Aba("pedido"));
        var criou = false;
        var mesma = g.Abrir("agenda", () => { criou = true; return Aba("agenda"); });
        Assert.False(criou);
        Assert.Same(agenda, mesma);
        Assert.Same(agenda, g.Ativa);
        Assert.Equal(2, g.Abas.Count);
    }

    [Fact]
    public void Passar_do_limite_avisa_e_nao_abre()
    {
        var (g, _) = Criar(limite: 2);
        string? aviso = null;
        g.Aviso += t => aviso = t;
        g.Abrir("a", () => Aba("a"));
        g.Abrir("b", () => Aba("b"));
        Assert.Null(g.Abrir("c", () => Aba("c")));
        Assert.Equal(2, g.Abas.Count);
        Assert.Equal("Limite de 2 abas. Feche uma aba para abrir outra.", aviso);
    }

    [Fact]
    public async Task Fechar_a_ativa_ativa_a_vizinha_da_esquerda_ou_a_da_direita()
    {
        var (g, _) = Criar();
        var a = g.Abrir("a", () => Aba("a"))!;
        var b = g.Abrir("b", () => Aba("b"))!;
        var c = g.Abrir("c", () => Aba("c"))!;
        g.Ativar(b);
        await g.FecharAsync(b);
        Assert.Same(a, g.Ativa);            // esquerda
        await g.FecharAsync(a);
        Assert.Same(c, g.Ativa);            // sem esquerda: direita
        await g.FecharAsync(c);
        Assert.Null(g.Ativa);               // nenhuma: Início
        Assert.False(g.TemAbas);
    }

    [Fact]
    public async Task Fechar_aba_inativa_mantem_a_ativa()
    {
        var (g, _) = Criar();
        var a = g.Abrir("a", () => Aba("a"))!;
        var b = g.Abrir("b", () => Aba("b"))!;
        await g.FecharAsync(a);
        Assert.Same(b, g.Ativa);
    }

    [Fact]
    public async Task Aba_alterada_pede_confirmacao_e_cancelar_mantem()
    {
        var (g, conf) = Criar();
        var a = g.Abrir("a", () => Aba("a", alterada: true))!;
        Assert.True(a.Alterada);
        conf.Resposta = false;
        Assert.False(await g.FecharAsync(a));
        Assert.Single(g.Abas);
        conf.Resposta = true;
        Assert.True(await g.FecharAsync(a));
        Assert.Empty(g.Abas);
        Assert.All(conf.Perguntas, p => Assert.False(p.Varias));
    }

    [Fact]
    public async Task Aba_sem_alteracao_fecha_sem_perguntar()
    {
        var (g, conf) = Criar();
        var a = g.Abrir("a", () => Aba("a"))!;
        await g.FecharAsync(a);
        Assert.Empty(conf.Perguntas);
    }

    [Fact]
    public async Task Fechar_outras_e_todas_perguntam_uma_vez_so()
    {
        var (g, conf) = Criar();
        g.Abrir("a", () => Aba("a", alterada: true));
        g.Abrir("b", () => Aba("b", alterada: true));
        var c = g.Abrir("c", () => Aba("c"))!;
        await g.FecharOutrasAsync(c);
        Assert.Equal(["c"], Ids(g));
        Assert.Same(c, g.Ativa);
        var pergunta = Assert.Single(conf.Perguntas);
        Assert.True(pergunta.Varias);
        Assert.Equal(["a", "b"], pergunta.Abas.Select(x => x.Id));

        await g.FecharTodasAsync();
        Assert.Empty(g.Abas);
        Assert.Null(g.Ativa);
    }

    [Fact]
    public async Task Fechar_as_da_direita_mantem_a_aba_e_as_anteriores()
    {
        var (g, _) = Criar();
        g.Abrir("a", () => Aba("a"));
        var b = g.Abrir("b", () => Aba("b"))!;
        g.Abrir("c", () => Aba("c"));
        g.Abrir("d", () => Aba("d"));
        await g.FecharDireitaAsync(b);
        Assert.Equal(["a", "b"], Ids(g));
        Assert.Same(b, g.Ativa);
    }

    [Fact]
    public void Alteracao_na_tela_acende_a_bolinha_da_aba()
    {
        var tela = new TelaPendenteViewModel("Pedido de compra", "Compras", "");
        var aba = new AbaViewModel("p", "Pedido de compra", "compras", "Compras", "Icone.Compras", tela);
        Assert.False(aba.Alterada);
        tela.AlternarAlteracaoCommand.Execute(null);
        Assert.True(aba.Alterada);
        Assert.Equal("Compras › Pedido de compra", aba.Caminho);
    }

    [Fact]
    public async Task Voltar_retorna_pela_ordem_de_ativacao_e_pula_abas_fechadas()
    {
        var (g, _) = Criar();
        Assert.False(g.PodeVoltar);
        var a = g.Abrir("a", () => Aba("a"))!;   // histórico: Início
        var b = g.Abrir("b", () => Aba("b"))!;   // histórico: Início, a
        var c = g.Abrir("c", () => Aba("c"))!;   // histórico: Início, a, b
        Assert.True(g.PodeVoltar);
        await g.FecharAsync(c);                  // ativa b (vizinha); c entra no histórico, mas está fechada
        Assert.Same(b, g.Ativa);
        g.Voltar();                              // pula c (fechada) e b (atual): volta para a
        Assert.Same(a, g.Ativa);
        g.Voltar();                              // Início
        Assert.Null(g.Ativa);
        Assert.False(g.PodeVoltar);
    }

    [Fact]
    public void Inicio_desativa_e_setas_circulam()
    {
        var (g, _) = Criar();
        var a = g.Abrir("a", () => Aba("a"))!;
        var b = g.Abrir("b", () => Aba("b"))!;
        g.MostrarInicio();
        Assert.Null(g.Ativa);
        Assert.Equal(2, g.Abas.Count);
        g.Proxima();
        Assert.Same(a, g.Ativa);
        g.Proxima();
        Assert.Same(b, g.Ativa);
        g.Proxima();
        Assert.Same(a, g.Ativa);
        g.Anterior();
        Assert.Same(b, g.Ativa);
    }
}
