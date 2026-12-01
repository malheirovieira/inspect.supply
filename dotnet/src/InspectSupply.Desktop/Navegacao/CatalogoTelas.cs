using InspectSupply.Desktop.Views;

namespace InspectSupply.Desktop.Navegacao;

// Módulos e telas do SUPPLY. Cada tela fica num grupo da faixa de ícones do módulo
// ("Movimentos", "Controle"...; pedido de 01/12/2026, faixa no estilo do TOTVS RM).
// "Lista" diz qual tela de Requisições já pronta o item abre; sem ela, a tela está
// pendente ("Em breve").
public sealed record TelaCatalogo(string Nome, string Descricao, string Grupo, string Icone, ListMode? Lista = null);

public sealed record ModuloCatalogo(
    string Id, string Nome, string Descricao, string Icone, IReadOnlyList<TelaCatalogo> Telas,
    bool SepararAntes = false);

public static class CatalogoTelas
{
    public const string AgendaDescricao = "Carregamentos, descargas e compromissos.";
    public const string Requisicoes = "Requisições";

    public static readonly IReadOnlyList<ModuloCatalogo> Modulos =
    [
        new("compras", "Compras", "Solicitações, cotações, pedidos e aprovações de compra.", "Icone.Compras",
        [
            new(Requisicoes, "Pedidos de material feitos pelas áreas.", "Movimentos", "Icone.Requisicoes", ListMode.Requisitions),
            new("Cotação", "Cotações com fornecedores e comparação de preços.", "Movimentos", "Icone.Cotacao"),
            new("Pedido de compra", "Emissão e acompanhamento dos pedidos.", "Movimentos", "Icone.Compras", ListMode.PurchaseQueue),
            new("Aprovação de compras", "Aprovação de solicitações e pedidos por alçada.", "Controle", "Icone.Aprovacao", ListMode.Approvals),
            new("Acompanhamento de entregas", "Prazos de entrega e pendências por fornecedor.", "Controle", "Icone.Relogio"),
        ]),
        new("estoque", "Estoque", "Saldos, lotes, movimentações e ajustes de estoque.", "Icone.Estoque",
        [
            new("Movimentações", "Entradas, saídas e transferências entre locais.", "Movimentos", "Icone.Movimentacoes"),
            new("Correção de lote", "Ajustes nos dados de um lote.", "Movimentos", "Icone.Editar"),
            new("Situação de estoque", "Saldos por cliente e lote ainda não expedidos.", "Controle", "Icone.Estoque"),
            new("Inventário", "Contagem física e acerto de saldos.", "Controle", "Icone.Inventario"),
        ]),
        new("logistica", "Logística", "Planejamento, carregamento e saída das cargas.", "Icone.Logistica",
        [
            new("Planejamento de carga", "Montagem das cargas por transportadora e data.", "Planejamento", "Icone.Lote"),
            new("Agendamento", "Agenda de carregamentos e descarregamentos.", "Planejamento", "Icone.Agenda"),
            new("Checklist de carregamento", "Inspeção do caminhão antes de carregar.", "Operação", "Icone.Inventario"),
            new("Expedição", "Conferência dos volumes e saída da carga.", "Operação", "Icone.Logistica"),
        ]),
        new("recebimento", "Recebimento", "Conferência e descarga dos materiais recebidos.", "Icone.Recebimento",
        [
            new("Conferência física", "Quantidade recebida conferida com o pedido de compra.", "Movimentos", "Icone.Inventario", ListMode.ReceiptQueue),
            new("Descarga", "Preparo e conferência do descarregamento.", "Movimentos", "Icone.Recebimento"),
        ]),
        new("cadastros", "Cadastros", "Fornecedores, produtos, clientes e transportadoras.", "Icone.Cadastros",
        [
            new("Fornecedores", "Dados, contatos e condições de pagamento.", "Cadastros", "Icone.Empresa"),
            new("Produtos e materiais", "Itens comprados, unidades e grupos.", "Cadastros", "Icone.Lote"),
            new("Clientes", "Dados e locais de entrega dos clientes.", "Cadastros", "Icone.Cliente"),
            new("Transportadoras e cidades", "Cidades atendidas por transportadora.", "Cadastros", "Icone.Logistica"),
        ]),
        new("relatorios", "Relatórios", "Compras, estoque, recebimentos e cargas.", "Icone.Relatorios",
        [
            new("Compras por fornecedor", "Valores e quantidades compradas por período.", "Relatórios", "Icone.Relatorios"),
            new("Posição de estoque", "Saldos por produto, lote e local.", "Relatórios", "Icone.Relatorios"),
            new("Recebimentos do período", "Materiais recebidos e divergências de conferência.", "Relatórios", "Icone.Relatorios"),
            new("Cargas expedidas", "Saídas por transportadora e data.", "Relatórios", "Icone.Relatorios"),
        ]),
        new("param", "Parametrização", "Usuários, perfis de acesso e parâmetros do sistema.", "Icone.Parametrizacao",
        [
            new("Usuários e perfis", "Quem acessa cada processo.", "Acesso", "Icone.Usuario"),
            new("Parâmetros do sistema", "Movimentos, séries e configurações.", "Sistema", "Icone.Parametrizacao"),
        ], SepararAntes: true),
    ];
}
