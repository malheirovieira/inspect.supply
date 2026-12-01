using InspectSupply.Desktop.Views;

namespace InspectSupply.Desktop.ViewModels;

// Conteúdo mostrado na área de trabalho. Cada tipo tem um DataTemplate na janela principal.
// (Na Fase 4 passam a abrir em janelas internas.)

// Lista de Requisições já pronta (Solicitação de compra, Aprovação, Pedido, Conferência).
public sealed record TelaRequisicoesViewModel(ListMode Modo);

// Tela ainda não desenhada ("Em breve").
public sealed record TelaPendenteViewModel(string Titulo, string Modulo, string Descricao);
