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
    id: "release-2026-10-30-boas-vindas",
    date: "2026-10-30",
    tag: "Novo",
    title: "Bem-vindo ao Supply",
    body: "O sistema de compras da empresa: requisições, cotações e pedidos de compra num lugar só, com aprovação e histórico de cada etapa.",
    ctaLabel: null,
    linkUrl: null,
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
    id: "release-2026-10-30-roteiro",
    date: "2026-10-30",
    tag: "Em breve",
    title: "Os próximos módulos",
    body: "Primeiro os cadastros (produtos, fornecedores, unidades e centros de custo); depois requisições com aprovação, cotações com mapa comparativo e pedidos de compra. No menu, o que ainda não chegou aparece como “Em breve”.",
    ctaLabel: null,
    linkUrl: null,
  },
];

// Mais recentes primeiro; sem repetir o mesmo id.
export function releaseNotes(notes: readonly ReleaseNote[] = RELEASE_NOTES): ReleaseNote[] {
  const seen = new Set<string>();
  return [...notes]
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((n) => (seen.has(n.id) ? false : (seen.add(n.id), true)));
}
