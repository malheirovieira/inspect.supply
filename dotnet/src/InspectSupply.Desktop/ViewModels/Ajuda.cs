namespace InspectSupply.Desktop.ViewModels;

// Painel "Ajuda" da barra lateral (pedido de 01/12/2026): atalhos de teclado e dicas.
public sealed record Atalho(string Acao, string Tecla);

public static class Ajuda
{
    public static IReadOnlyList<Atalho> Atalhos { get; } =
    [
        new("Pesquisar telas", "Ctrl+K"),
        new("Incluir registro", "Insert"),
        new("Editar registro", "Enter"),
        new("Excluir registro", "Delete"),
        new("Atualizar a lista", "F5"),
        new("Fechar a aba", "Ctrl+W"),
    ];

    public static IReadOnlyList<string> Dicas { get; } =
    [
        "Clique com o botão direito numa aba para fechar as outras ou as da direita.",
        "Na grade, arraste o título de uma coluna para a faixa de cima para agrupar.",
        "Arraste a borda do título para mudar a largura da coluna.",
        "Dê dois cliques no nome de um módulo para recolher ou fixar a faixa de ícones.",
    ];
}
