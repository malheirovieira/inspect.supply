using InspectSupply.Domain.Requisicoes;
using E = InspectSupply.Domain.Requisicoes.Etapas;

namespace InspectSupply.Domain.Tests;

// Etapas da requisição na ficha (pedido de 08/12/2026).
public class EtapasTests
{
    private static readonly DateTimeOffset T0 = new(2026, 12, 8, 9, 0, 0, TimeSpan.Zero);
    private static int _min;

    private static EventoEtapa Ev(string? from, string to, string who, string? stage = null, string? reason = null, string message = "") =>
        new(from, to, stage, reason, who, T0.AddMinutes(_min++), message.Length > 0 ? message : $"{from} → {to}");

    private static EventoEtapa Rascunho => Ev(null, Status.Rascunho, "Sol");
    private static EventoEtapa EnvioGestor => Ev(Status.Rascunho, Status.EmAprovacao, "Sol", Stage.Gestor);
    private static EventoEtapa AprovaGestor => Ev(Status.EmAprovacao, Status.EmAprovacao, "Gestor", Stage.Gestor);

    private static (string Nome, string Situacao, string? Quem)[] Resumo(IReadOnlyList<EtapaLinha> linhas) =>
        linhas.Select(l => (l.Nome, l.Situacao, l.Quem)).ToArray();

    [Fact]
    public void Aguardando_o_gestor()
    {
        var linhas = E.Montar(Status.EmAprovacao, Stage.Gestor, [Rascunho, EnvioGestor]);
        Assert.Equal(
        [
            (E.Solicitacao, E.Concluida, "Sol"), (E.Gestor, E.Atual, null), (E.Diretoria, E.Aguardando, null),
            (E.Compras, E.Aguardando, null), (E.Entrega, E.Aguardando, null),
        ], Resumo(linhas));
    }

    [Fact]
    public void Gestor_aprovou_e_aguarda_a_Diretoria()
    {
        var linhas = E.Montar(Status.EmAprovacao, Stage.Diretor, [Rascunho, EnvioGestor, AprovaGestor]);
        Assert.Equal((E.Gestor, E.Concluida, "Gestor"), Resumo(linhas)[1]);
        Assert.Equal((E.Diretoria, E.Atual, null), Resumo(linhas)[2]);
        Assert.NotNull(linhas[1].Quando);
    }

    [Fact]
    public void Aprovada_pela_Diretoria_e_comprada()
    {
        var linhas = E.Montar(Status.Comprada, null,
        [
            Rascunho, EnvioGestor, AprovaGestor,
            Ev(Status.EmAprovacao, Status.AguardandoCompra, "Emilson", Stage.Diretor),
            Ev(Status.AguardandoCompra, Status.Comprada, "Comprador", message: "Comprada em 08/12/2026."),
        ], forecastDate: "2026-12-20");
        Assert.Equal(
        [
            (E.Solicitacao, E.Concluida, "Sol"), (E.Gestor, E.Concluida, "Gestor"), (E.Diretoria, E.Concluida, "Emilson"),
            (E.Compras, E.Concluida, "Comprador"), (E.Entrega, E.Atual, null),
        ], Resumo(linhas));
        Assert.Contains("20/12/2026", linhas[4].Detalhe);
    }

    [Fact]
    public void Recusada_pela_Diretoria_bloqueia_Compras_com_motivo()
    {
        var linhas = E.Montar(Status.Recusada, Stage.Diretor,
        [
            Rascunho, EnvioGestor, AprovaGestor,
            Ev(Status.EmAprovacao, Status.Recusada, "Amilton", Stage.Diretor, "Fora do orçamento"),
        ]);
        Assert.Equal((E.Diretoria, E.Recusada, "Amilton"), Resumo(linhas)[2]);
        Assert.Equal("Fora do orçamento", linhas[2].Detalhe);
        Assert.Equal((E.Compras, E.NaoChegou, null), Resumo(linhas)[3]);
        Assert.Equal((E.Entrega, E.NaoChegou, null), Resumo(linhas)[4]);
    }

    [Fact]
    public void Recusada_pelo_gestor_nao_chega_a_Diretoria()
    {
        var linhas = E.Montar(Status.Recusada, Stage.Gestor,
            [Rascunho, EnvioGestor, Ev(Status.EmAprovacao, Status.Recusada, "Gestor", Stage.Gestor, "Não é prioridade")]);
        Assert.Equal((E.Gestor, E.Recusada, "Gestor"), Resumo(linhas)[1]);
        Assert.Equal("Não é prioridade", linhas[1].Detalhe);
        Assert.Equal((E.Diretoria, E.NaoChegou, null), Resumo(linhas)[2]);
    }

    [Fact]
    public void Devolvida_e_reenviada_mostra_so_a_rodada_atual()
    {
        var linhas = E.Montar(Status.EmAprovacao, Stage.Gestor,
        [
            Rascunho, EnvioGestor, Ev(Status.EmAprovacao, Status.Devolvida, "Gestor", Stage.Gestor, "Falta a foto"),
            Ev(Status.Devolvida, Status.EmAprovacao, "Sol", Stage.Gestor),
        ]);
        Assert.Equal((E.Gestor, E.Atual, null), Resumo(linhas)[1]);
    }

    [Fact]
    public void Gestor_que_pede_vai_direto_a_Diretoria_e_Diretoria_que_pede_vai_a_Compras()
    {
        var gestorPede = E.Montar(Status.EmAprovacao, Stage.Diretor, [Rascunho, Ev(Status.Rascunho, Status.EmAprovacao, "Gestor", Stage.Diretor)]);
        Assert.Equal((E.Gestor, E.NaoSeAplica, null), Resumo(gestorPede)[1]);
        Assert.Equal((E.Diretoria, E.Atual, null), Resumo(gestorPede)[2]);

        var diretoriaPede = E.Montar(Status.AguardandoCompra, null, [Rascunho, Ev(Status.Rascunho, Status.AguardandoCompra, "Emilson")]);
        Assert.Equal([E.Concluida, E.NaoSeAplica, E.NaoSeAplica, E.Atual, E.Aguardando], diretoriaPede.Select(l => l.Situacao));
    }

    // Registros antigos: sem a etapa nas colunas, nada é inventado.
    [Fact]
    public void Historico_antigo_sem_etapa_fica_sem_registro()
    {
        var linhas = E.Montar(Status.AguardandoCompra, null,
            [Ev(null, Status.Rascunho, "Sol"), Ev(Status.Rascunho, Status.EmAprovacao, "Sol"), Ev(Status.EmAprovacao, Status.AguardandoCompra, "Renato")]);
        Assert.Equal((E.Gestor, E.SemRegistro, null), Resumo(linhas)[1]);
        Assert.Equal((E.Diretoria, E.Concluida, "Renato"), Resumo(linhas)[2]);
        Assert.Contains("não registra a etapa", linhas[2].Detalhe);
        Assert.Equal((E.Compras, E.Atual, null), Resumo(linhas)[3]);

        // Motivo antigo: só no texto da mensagem.
        Assert.Equal("Sem verba", E.Motivo(Ev(Status.EmAprovacao, Status.Devolvida, "Gil", message: "Reprovada pela Diretoria. Motivo: Sem verba")));
    }

    [Fact]
    public void Rascunho_ainda_nao_enviado()
    {
        var linhas = E.Montar(Status.Rascunho, null, [Rascunho]);
        Assert.Equal(E.Atual, linhas[0].Situacao);
        Assert.All(linhas.Skip(1), l => Assert.Equal(E.Aguardando, l.Situacao));
    }
}
