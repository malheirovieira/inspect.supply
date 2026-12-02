// Novidades do Supply publicadas pelo CÓDIGO: cards do Supply News sobre o
// que acabou de chegar ao sistema. Versionadas junto com o que anunciam, sem
// gravar nada no banco. Funcionalidade nova relevante: acrescentar aqui, a
// mais recente primeiro; texto que deixou de ser novidade: tirar. Puro;
// testado em tests/unit/releaseNotes.test.ts.

export type ReleaseNote = {
  id: string;
  date: string;
  tag: string | null;
  title: string;
  body: string;
  ctaLabel: string | null;
  linkUrl: string | null;
};

export const RELEASE_NOTES: readonly ReleaseNote[] = [
  {
    id: "release-2026-10-30-agenda",
    date: "2026-10-30",
    tag: null,
    title: "Agenda de suprimentos: tudo num só calendário",
    body: "Entregas, prazos de pedido, inventários e reuniões com fornecedores num só lugar.",
    ctaLabel: "Abrir a agenda",
    linkUrl: "/agenda",
  },
  {
    id: "release-2026-10-30-sia",
    date: "2026-10-30",
    tag: null,
    title: "Conheça a Sia, a assistente de IA do Supply",
    body: "A Sia ajuda no dia a dia de suprimentos: consulta pedidos e fornecedores, compara cotações, mostra os indicadores de estoque e explica o sistema — e só muda algo com a sua confirmação.",
    ctaLabel: "Conhecer os planos",
    linkUrl: "/assistente",
  },
  {
    id: "release-2026-10-30-janelas",
    date: "2026-10-30",
    tag: "Novo",
    title: "Telas em janelas, como no navegador",
    body: "Cada tela abre numa janela com abas, voltar, recarregar e a trilha de onde você está. Restaure, arraste e redimensione; arraste até a borda para usar meia tela. Alt+Q alterna entre as janelas abertas.",
    ctaLabel: null,
    linkUrl: null,
  },
  {
    id: "release-2026-10-30-listas",
    date: "2026-10-30",
    tag: "Novo",
    title: "Listas com filtro personalizado",
    body: "Todas as listas têm a mesma barra: pesquisar, ordenar e exibir. O funil monta condições (campo, condição e valor) e guarda filtros com nome para você usar de novo.",
    ctaLabel: "Ver fornecedores",
    linkUrl: "/fornecedores",
  },
  {
    id: "release-2026-10-30-cadastros",
    date: "2026-10-30",
    tag: "Novo",
    title: "Cadastros em janela, sem sair da lista",
    body: "Cadastrar fornecedor em 4 etapas, criar pedido de compra e abrir a ficha do fornecedor numa janela sobre a lista, que você redimensiona e maximiza.",
    ctaLabel: "Cadastrar fornecedor",
    linkUrl: "/fornecedores",
  },
  {
    id: "release-2026-10-30-estoque",
    date: "2026-10-30",
    tag: "Estoque",
    title: "Contagens e inventário para a equipe",
    body: "Publique as contagens de estoque e acompanhe quem já conferiu, as divergências e os ajustes. O operador consulta tudo na área do item, junto com as movimentações e os dados cadastrais.",
    ctaLabel: "Publicar contagens",
    linkUrl: "/em-breve/estoque",
  },
];

// Mais recentes primeiro; sem repetir o mesmo id.
export function releaseNotes(notes: readonly ReleaseNote[] = RELEASE_NOTES): ReleaseNote[] {
  const seen = new Set<string>();
  return [...notes]
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((n) => (seen.has(n.id) ? false : (seen.add(n.id), true)));
}
