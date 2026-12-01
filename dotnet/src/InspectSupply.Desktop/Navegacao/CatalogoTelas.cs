using InspectSupply.Desktop.Views;

namespace InspectSupply.Desktop.Navegacao;

// Módulos e telas do SUPPLY (docs/design/ESPECIFICACAO-UI.md, seção 2.3). Os textos são
// os do protótipo. "Lista" diz qual tela de Requisições já pronta o item abre; sem ela,
// a tela está pendente ("Em breve").
public sealed record TelaCatalogo(string Nome, string Descricao, ListMode? Lista = null);

public sealed record ModuloCatalogo(
    string Id, string Nome, string Descricao, string Icone, IReadOnlyList<TelaCatalogo> Telas,
    bool AlinharDireita = false, bool SepararAntes = false);

public static class CatalogoTelas
{
    public const string AgendaDescricao = "Carregamentos, descargas e compromissos.";

    public static readonly IReadOnlyList<ModuloCatalogo> Modulos =
    [
        new("compras", "Compras", "Solicitações, cotações, pedidos e aprovações de compra.", "Icone.Compras",
        [
            new("Solicitação de compra", "Pedidos de material feitos pelas áreas.", ListMode.Requisitions),
            new("Cotação", "Cotações com fornecedores e comparação de preços."),
            new("Pedido de compra", "Emissão e acompanhamento dos pedidos.", ListMode.PurchaseQueue),
            new("Aprovação de compras", "Aprovação de solicitações e pedidos por alçada.", ListMode.Approvals),
            new("Acompanhamento de entregas", "Prazos de entrega e pendências por fornecedor."),
        ]),
        new("estoque", "Estoque", "Saldos, lotes, movimentações e ajustes de estoque.", "Icone.Estoque",
        [
            new("Situação de estoque", "Saldos por cliente e lote ainda não expedidos."),
            new("Movimentações", "Entradas, saídas e transferências entre locais."),
            new("Inventário", "Contagem física e acerto de saldos."),
            new("Correção de lote", "Ajustes nos dados de um lote."),
        ]),
        new("logistica", "Logística", "Planejamento, carregamento e saída das cargas.", "Icone.Logistica",
        [
            new("Planejamento de carga", "Montagem das cargas por transportadora e data."),
            new("Agendamento", "Agenda de carregamentos e descarregamentos."),
            new("Checklist de carregamento", "Inspeção do caminhão antes de carregar."),
            new("Expedição", "Conferência dos volumes e saída da carga."),
        ]),
        new("recebimento", "Recebimento", "Conferência e descarga dos materiais recebidos.", "Icone.Recebimento",
        [
            new("Conferência física", "Quantidade recebida conferida com o pedido de compra.", ListMode.ReceiptQueue),
            new("Descarga", "Preparo e conferência do descarregamento."),
        ]),
        new("cadastros", "Cadastros", "Fornecedores, produtos, clientes e transportadoras.", "Icone.Cadastros",
        [
            new("Fornecedores", "Dados, contatos e condições de pagamento."),
            new("Produtos e materiais", "Itens comprados, unidades e grupos."),
            new("Clientes", "Dados e locais de entrega dos clientes."),
            new("Transportadoras e cidades", "Cidades atendidas por transportadora."),
        ]),
        new("relatorios", "Relatórios", "Compras, estoque, recebimentos e cargas.", "Icone.Relatorios",
        [
            new("Compras por fornecedor", "Valores e quantidades compradas por período."),
            new("Posição de estoque", "Saldos por produto, lote e local."),
            new("Recebimentos do período", "Materiais recebidos e divergências de conferência."),
            new("Cargas expedidas", "Saídas por transportadora e data."),
        ], AlinharDireita: true),
        new("param", "Parametrização", "Usuários, perfis de acesso e parâmetros do sistema.", "Icone.Parametrizacao",
        [
            new("Usuários e perfis", "Quem acessa cada processo."),
            new("Parâmetros do sistema", "Movimentos, séries e configurações."),
        ], AlinharDireita: true, SepararAntes: true),
    ];
}
