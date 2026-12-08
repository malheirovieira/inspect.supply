using InspectSupply.Domain.Contracts;
using InspectSupply.Domain.Requisicoes;

namespace InspectSupply.Domain.Permissoes;

// Permissões por tela e ação (Cadastros › Usuários, decisões de 03/12/2026):
// - o grupo do usuário (users.role: Administrador, Comprador, Requisitante) é o modelo;
// - na ficha, cada usuário pode ganhar ou perder ações em relação ao grupo; só as diferenças
//   são gravadas (tabela user_permissions, migration 0008);
// - Administrador tem sempre tudo (não dá para tirar);
// - empresa e setor (business_unit_members, department_members) continuam dizendo ONDE a
//   pessoa age; a ação diz O QUE ela pode fazer na tela.
// Cadastros › Usuários e Parametrização são exclusivos do Administrador e ficam fora da grade.

public static class Acao
{
    public const string Consultar = "CONSULTAR";
    public const string Incluir = "INCLUIR";
    public const string Alterar = "ALTERAR";
    public const string Excluir = "EXCLUIR";
    public const string Cancelar = "CANCELAR";
    public const string Aprovar = "APROVAR";

    public static readonly IReadOnlyList<string> Todas = [Consultar, Incluir, Alterar, Excluir, Cancelar, Aprovar];

    public static string Rotulo(string acao) => acao switch
    {
        Consultar => "Consultar",
        Incluir => "Incluir",
        Alterar => "Alterar",
        Excluir => "Excluir",
        Cancelar => "Cancelar",
        Aprovar => "Aprovar",
        _ => acao,
    };
}

// Uma tela na grade de permissões. Detalhe: o que cada ação faz nas telas já prontas.
public sealed record TelaDePermissao(string Chave, string ModuloId, string Modulo, string Nome, IReadOnlyList<string> Acoes, string? Detalhe = null);

// Diferença do usuário em relação ao grupo: Permitido = true concede, false retira.
public sealed record PermissaoExcecao(string Tela, string Acao, bool Permitido);

public static class Permissoes
{
    // ---- Telas (a mesma chave fica no menu do app: Navegacao/CatalogoTelas) ----
    public const string Requisicoes = "compras.requisicoes";
    public const string Cotacao = "compras.cotacao";
    public const string PedidoCompra = "compras.pedido";
    public const string AprovacaoCompras = "compras.aprovacao";
    public const string Entregas = "compras.entregas";
    public const string Movimentacoes = "estoque.movimentacoes";
    public const string CorrecaoLote = "estoque.correcao_lote";
    public const string SituacaoEstoque = "estoque.situacao";
    public const string Inventario = "estoque.inventario";
    public const string PlanejamentoCarga = "logistica.planejamento";
    public const string Agendamento = "logistica.agendamento";
    public const string Checklist = "logistica.checklist";
    public const string Expedicao = "logistica.expedicao";
    public const string ConferenciaFisica = "recebimento.conferencia";
    public const string Descarga = "recebimento.descarga";
    public const string Fornecedores = "cadastros.fornecedores";
    public const string Produtos = "cadastros.produtos";
    public const string Clientes = "cadastros.clientes";
    public const string Transportadoras = "cadastros.transportadoras";
    public const string RelComprasFornecedor = "relatorios.compras_fornecedor";
    public const string RelPosicaoEstoque = "relatorios.posicao_estoque";
    public const string RelRecebimentos = "relatorios.recebimentos";
    public const string RelCargas = "relatorios.cargas";

    private static readonly string[] Cadastro = [Acao.Consultar, Acao.Incluir, Acao.Alterar, Acao.Excluir];
    private static readonly string[] SoConsulta = [Acao.Consultar];

    public static readonly IReadOnlyList<TelaDePermissao> Telas =
    [
        new(Requisicoes, "compras", "Compras", "Requisições", Cadastro,
            "Incluir: criar e enviar. Alterar: mudar o rascunho ou a devolvida. Excluir: apagar o rascunho."),
        new(Cotacao, "compras", "Compras", "Cotação", [Acao.Consultar, Acao.Incluir, Acao.Alterar, Acao.Excluir, Acao.Cancelar]),
        new(PedidoCompra, "compras", "Compras", "Pedido de compra", [Acao.Consultar, Acao.Incluir, Acao.Alterar, Acao.Cancelar],
            "Incluir: registrar a compra. Alterar: devolver, mudar a previsão e reabrir. Cancelar: cancelar a requisição."),
        new(AprovacaoCompras, "compras", "Compras", "Aprovação de pedidos", [Acao.Consultar, Acao.Aprovar],
            "Aprovar: aprovar, devolver para correção e recusar, nos setores em que a pessoa é gestor e nas empresas em que é Diretoria."),
        new(Entregas, "compras", "Compras", "Acompanhamento de entregas", SoConsulta),
        new(Movimentacoes, "estoque", "Estoque", "Movimentações", Cadastro),
        new(CorrecaoLote, "estoque", "Estoque", "Correção de lote", [Acao.Consultar, Acao.Alterar]),
        new(SituacaoEstoque, "estoque", "Estoque", "Situação de estoque", SoConsulta),
        new(Inventario, "estoque", "Estoque", "Inventário", Cadastro),
        new(PlanejamentoCarga, "logistica", "Logística", "Planejamento de carga", Cadastro),
        new(Agendamento, "logistica", "Logística", "Agendamento", [Acao.Consultar, Acao.Incluir, Acao.Alterar, Acao.Excluir, Acao.Cancelar]),
        new(Checklist, "logistica", "Logística", "Checklist de carregamento", [Acao.Consultar, Acao.Incluir, Acao.Alterar]),
        new(Expedicao, "logistica", "Logística", "Expedição", [Acao.Consultar, Acao.Incluir, Acao.Alterar, Acao.Cancelar]),
        new(ConferenciaFisica, "recebimento", "Recebimento", "Conferência física", [Acao.Consultar, Acao.Incluir, Acao.Cancelar],
            "Incluir: lançar o recebimento. Cancelar: desfazer o último recebimento."),
        new(Descarga, "recebimento", "Recebimento", "Descarga", [Acao.Consultar, Acao.Incluir, Acao.Alterar]),
        new(Fornecedores, "cadastros", "Cadastros", "Fornecedores", Cadastro),
        new(Produtos, "cadastros", "Cadastros", "Produtos e materiais", Cadastro),
        new(Clientes, "cadastros", "Cadastros", "Clientes", Cadastro),
        new(Transportadoras, "cadastros", "Cadastros", "Transportadoras e cidades", Cadastro),
        new(RelComprasFornecedor, "relatorios", "Relatórios", "Compras por fornecedor", SoConsulta),
        new(RelPosicaoEstoque, "relatorios", "Relatórios", "Posição de estoque", SoConsulta),
        new(RelRecebimentos, "relatorios", "Relatórios", "Recebimentos do período", SoConsulta),
        new(RelCargas, "relatorios", "Relatórios", "Cargas expedidas", SoConsulta),
    ];

    private static readonly Dictionary<string, TelaDePermissao> PorChave = Telas.ToDictionary(t => t.Chave);

    public static string Chave(string tela, string acao) => $"{tela}:{acao}";

    public static bool Existe(string tela, string acao) => PorChave.TryGetValue(tela, out var t) && t.Acoes.Contains(acao);

    public static TelaDePermissao? Tela(string chave) => PorChave.GetValueOrDefault(chave);

    private static IEnumerable<string> TodasAsChaves() => Telas.SelectMany(t => t.Acoes.Select(a => Chave(t.Chave, a)));

    // Requisitante: faz e acompanha as requisições, aprova nos setores em que for gestor ou
    // diretor, acompanha as entregas e consulta o estoque.
    private static readonly IReadOnlySet<string> PadraoRequisitante = new HashSet<string>
    {
        Chave(Requisicoes, Acao.Consultar), Chave(Requisicoes, Acao.Incluir), Chave(Requisicoes, Acao.Alterar), Chave(Requisicoes, Acao.Excluir),
        Chave(AprovacaoCompras, Acao.Consultar), Chave(AprovacaoCompras, Acao.Aprovar),
        Chave(Entregas, Acao.Consultar),
        Chave(SituacaoEstoque, Acao.Consultar),
    };

    // Permissões que o grupo dá. Administrador e Comprador: todas as telas da grade (a diferença
    // do Administrador está em Usuários, Parametrização e em agir nas requisições dos outros).
    public static IReadOnlySet<string> Padrao(string grupo) => grupo switch
    {
        Roles.Admin or Roles.Buyer => TodasAsChaves().ToHashSet(),
        Roles.Requester => PadraoRequisitante,
        _ => new HashSet<string>(),
    };

    // O que vale para a pessoa: o grupo mais as exceções (o Administrador tem sempre tudo).
    public static IReadOnlySet<string> Efetivas(string grupo, IEnumerable<PermissaoExcecao> excecoes)
    {
        var valem = Padrao(grupo).ToHashSet();
        if (grupo == Roles.Admin) return valem;
        foreach (var e in excecoes)
        {
            if (!Existe(e.Tela, e.Acao)) continue;
            if (e.Permitido) valem.Add(Chave(e.Tela, e.Acao));
            else valem.Remove(Chave(e.Tela, e.Acao));
        }
        return valem;
    }

    // Das caixas marcadas na ficha, só o que difere do grupo vira exceção. Chave desconhecida
    // é ignorada; o Administrador não guarda exceções.
    public static IReadOnlyList<PermissaoExcecao> Excecoes(string grupo, IEnumerable<string>? marcadas)
    {
        if (grupo == Roles.Admin || marcadas is null) return [];
        var desejadas = marcadas.ToHashSet();
        var padrao = Padrao(grupo);
        var lista = new List<PermissaoExcecao>();
        foreach (var t in Telas)
            foreach (var a in t.Acoes)
            {
                var chave = Chave(t.Chave, a);
                var quer = desejadas.Contains(chave);
                if (quer != padrao.Contains(chave)) lista.Add(new PermissaoExcecao(t.Chave, a, quer));
            }
        return lista;
    }

    // Explicação do grupo na ficha: uma linha por módulo, com as telas e as ações.
    public static IReadOnlyList<(string Modulo, string Texto)> Descrever(string grupo)
    {
        var padrao = Padrao(grupo);
        var linhas = Telas.GroupBy(t => t.Modulo)
            .Select(m => (m.Key, Texto: string.Join(" · ", m
                .Select(t => (t.Nome, Acoes: t.Acoes.Where(a => padrao.Contains(Chave(t.Chave, a))).Select(a => Acao.Rotulo(a).ToLowerInvariant()).ToList()))
                .Where(t => t.Acoes.Count > 0)
                .Select(t => $"{t.Nome} ({string.Join(", ", t.Acoes)})"))))
            .Where(l => l.Texto.Length > 0)
            .ToList();
        if (grupo == Roles.Admin)
        {
            linhas.Add(("Acesso", "Usuários e permissões, Parametrização e o cadastro das empresas e do grupo (exclusivos do administrador)"));
            linhas.Add(("Requisições", "Todas as empresas e setores; aprova o próprio pedido e age nas requisições dos outros"));
        }
        return linhas;
    }

    // ---- Ações das telas prontas ----

    // Ação da fila de compras -> ação de permissão na tela Pedido de compra.
    public static string AcaoDeCompra(string acaoComprador) => acaoComprador switch
    {
        BuyerAction.Comprar => Acao.Incluir,
        BuyerAction.Cancelar => Acao.Cancelar,
        _ => Acao.Alterar,                    // devolver, alterar previsão e reabrir
    };

    public static string AcaoDeRecebimento(string acaoRecebedor) =>
        acaoRecebedor == ReceiverAction.Receber ? Acao.Incluir : Acao.Cancelar;

    public static bool Pode(this IReadOnlySet<string>? permissoes, string tela, string acao) =>
        permissoes is null || permissoes.Contains(Chave(tela, acao));

    // No app: sem a lista (API antiga), não esconde nada; a API confere de novo.
    public static bool Pode(this MeResponse me, string tela, string acao) =>
        me.Permissoes is null || me.Permissoes.Contains(Chave(tela, acao));

    // Editar a requisição (itens, observação, enviar): incluir (a nova) ou alterar (a existente).
    public static bool PodeEditarRequisicao(this IReadOnlySet<string>? p) => p.Pode(Requisicoes, Acao.Incluir) || p.Pode(Requisicoes, Acao.Alterar);
}
