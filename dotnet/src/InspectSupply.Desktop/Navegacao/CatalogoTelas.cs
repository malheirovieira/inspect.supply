using InspectSupply.Desktop.Views;
using P = InspectSupply.Domain.Permissoes.Permissoes;

namespace InspectSupply.Desktop.Navegacao;

// Módulos e telas do SUPPLY. Cada tela fica num grupo da faixa de ícones do módulo
// ("Movimentos", "Controle"...; pedido de 01/12/2026, faixa no estilo do TOTVS RM).
// "Lista" diz qual tela de Requisições já pronta o item abre e "Propria", qual outra tela
// pronta; sem nenhuma das duas, a tela está pendente ("Em breve"). "Chave" liga a tela à grade
// de permissões (Domain/Permissoes): sem "Consultar" nela, a tela fica "Sem acesso".
public sealed record TelaCatalogo(string Nome, string Descricao, string Grupo, string Icone, ListMode? Lista = null, TelaPropria? Propria = null, string? Chave = null)
{
    public bool Pronta => Lista is not null || Propria is not null;
}

// Telas prontas que não são listas de requisições.
public enum TelaPropria { Usuarios, Setores }

public sealed record ModuloCatalogo(
    string Id, string Nome, string Descricao, string Icone, IReadOnlyList<TelaCatalogo> Telas,
    bool SepararAntes = false);

public static class CatalogoTelas
{
    public const string AgendaDescricao = "Carregamentos, descargas e compromissos.";
    public const string Requisicoes = "Requisições";
    public const string Usuarios = "Usuários";
    public const string Setores = "Setores";
    public const string AprovacaoPedidos = "Aprovação de pedidos";

    public static readonly IReadOnlyList<ModuloCatalogo> Modulos =
    [
        new("compras", "Compras", "Solicitações, cotações, pedidos e aprovações de compra.", "Icone.Compras",
        [
            new(Requisicoes, "Pedidos de material feitos pelas áreas.", "Movimentos", "Icone.Requisicoes", ListMode.Requisitions, Chave: P.Requisicoes),
            new("Cotação", "Cotações com fornecedores e comparação de preços.", "Movimentos", "Icone.Cotacao", Chave: P.Cotacao),
            new("Pedido de compra", "Emissão e acompanhamento dos pedidos.", "Movimentos", "Icone.Compras", ListMode.PurchaseQueue, Chave: P.PedidoCompra),
            new(AprovacaoPedidos, "Pedidos que aguardam a sua decisão: gestor do setor ou diretoria.", "Controle", "Icone.Aprovacao", ListMode.Approvals, Chave: P.AprovacaoCompras),
            // Pedido de 08/12/2026: consultas no escopo de cada pessoa (próprios, setor, diretoria, Compras).
            new("Pedidos pendentes", "Pedidos aguardando a aprovação do gestor ou da diretoria.", "Controle", "Icone.Relogio", ListMode.Pending, Chave: P.Requisicoes),
            new("Pedidos recusados", "Pedidos recusados, com a etapa, quem recusou, quando e o motivo.", "Controle", "Icone.Fechar", ListMode.Rejected, Chave: P.Requisicoes),
            new("Acompanhamento de entregas", "Pedidos comprados: previsão de chegada e recebimento.", "Controle", "Icone.Relogio", ListMode.Deliveries, Chave: P.Entregas),
        ]),
        new("estoque", "Estoque", "Saldos, lotes, movimentações e ajustes de estoque.", "Icone.Estoque",
        [
            new("Movimentações", "Entradas, saídas e transferências entre locais.", "Movimentos", "Icone.Movimentacoes", Chave: P.Movimentacoes),
            new("Correção de lote", "Ajustes nos dados de um lote.", "Movimentos", "Icone.Editar", Chave: P.CorrecaoLote),
            new("Situação de estoque", "Saldos por cliente e lote ainda não expedidos.", "Controle", "Icone.Estoque", Chave: P.SituacaoEstoque),
            new("Inventário", "Contagem física e acerto de saldos.", "Controle", "Icone.Inventario", Chave: P.Inventario),
        ]),
        new("logistica", "Logística", "Planejamento, carregamento e saída das cargas.", "Icone.Logistica",
        [
            new("Planejamento de carga", "Montagem das cargas por transportadora e data.", "Planejamento", "Icone.Lote", Chave: P.PlanejamentoCarga),
            new("Agendamento", "Agenda de carregamentos e descarregamentos.", "Planejamento", "Icone.Agenda", Chave: P.Agendamento),
            new("Checklist de carregamento", "Inspeção do caminhão antes de carregar.", "Operação", "Icone.Inventario", Chave: P.Checklist),
            new("Expedição", "Conferência dos volumes e saída da carga.", "Operação", "Icone.Logistica", Chave: P.Expedicao),
        ]),
        new("recebimento", "Recebimento", "Conferência e descarga dos materiais recebidos.", "Icone.Recebimento",
        [
            new("Conferência física", "Quantidade recebida conferida com o pedido de compra.", "Movimentos", "Icone.Inventario", ListMode.ReceiptQueue, Chave: P.ConferenciaFisica),
            new("Descarga", "Preparo e conferência do descarregamento.", "Movimentos", "Icone.Recebimento", Chave: P.Descarga),
        ]),
        new("cadastros", "Cadastros", "Usuários, fornecedores, produtos, clientes e transportadoras.", "Icone.Cadastros",
        [
            // Usuários e permissões (pedido de 03/12/2026; antes em Parametrização › Usuários e perfis).
            new(Usuarios, "Quem acessa o SUPPLY, o papel e as permissões por empresa e setor.", "Acesso", "Icone.Usuario", Propria: TelaPropria.Usuarios),
            // Setores (pedido de 07/12/2026; antes só na versão web, em Parametrização › Setores e permissões).
            new(Setores, "Setores do grupo, as empresas de cada um e quem cria, acompanha e aprova as requisições.", "Acesso", "Icone.Setor", Propria: TelaPropria.Setores),
            new("Fornecedores", "Dados, contatos e condições de pagamento.", "Cadastros", "Icone.Empresa", Chave: P.Fornecedores),
            new("Produtos e materiais", "Itens comprados, unidades e grupos.", "Cadastros", "Icone.Lote", Chave: P.Produtos),
            new("Clientes", "Dados e locais de entrega dos clientes.", "Cadastros", "Icone.Cliente", Chave: P.Clientes),
            new("Transportadoras e cidades", "Cidades atendidas por transportadora.", "Cadastros", "Icone.Logistica", Chave: P.Transportadoras),
        ]),
        new("relatorios", "Relatórios", "Compras, estoque, recebimentos e cargas.", "Icone.Relatorios",
        [
            new("Compras por fornecedor", "Valores e quantidades compradas por período.", "Relatórios", "Icone.Relatorios", Chave: P.RelComprasFornecedor),
            new("Posição de estoque", "Saldos por produto, lote e local.", "Relatórios", "Icone.Relatorios", Chave: P.RelPosicaoEstoque),
            new("Recebimentos do período", "Materiais recebidos e divergências de conferência.", "Relatórios", "Icone.Relatorios", Chave: P.RelRecebimentos),
            new("Cargas expedidas", "Saídas por transportadora e data.", "Relatórios", "Icone.Relatorios", Chave: P.RelCargas),
        ]),
        new("param", "Parametrização", "Parâmetros do sistema.", "Icone.Parametrizacao",
        [
            new("Parâmetros do sistema", "Movimentos, séries e configurações.", "Sistema", "Icone.Parametrizacao"),
        ], SepararAntes: true),
    ];
}
