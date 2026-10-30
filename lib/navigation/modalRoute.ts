// Ficha em modal por rota interceptada (redesign, Fase 4): enquanto o slot
// @modal do layout do dashboard está ativo, a página por baixo continua a
// mesma — não remonta (PageTransition), a aba aberta não muda de rota
// (OpenTabs) e a lista não perde filtros, página nem rolagem. Puro; testado
// em tests/unit/modalRoute.test.ts.

// Recebe useSelectedLayoutSegments("modal") — o caminho inteiro do slot. Nas
// telas comuns o slot cai no pega-tudo [...slug] (["children", "novidades"]);
// com a ficha aberta por navegação interna aparece o segmento interceptado
// (["children", "(.)colaboradores", id, "editar"]). Modal aberto = SÓ quando
// há um segmento com o marcador "(.)"/"(..)" (correção de 2026-10-26: antes
// qualquer segmento contava, e as abas paravam de acompanhar a rota).
export function isModalSegmentActive(segments: readonly string[] | null | undefined): boolean {
  return Boolean(segments?.some((s) => /^\(\.{1,3}\)/.test(s)));
}

// Chave da página: com o modal aberto, fica a da página de baixo.
export function pageKeyFor(prevKey: string | null, pathname: string, modalActive: boolean): string {
  return modalActive && prevKey ? prevKey : pathname;
}

// A aba aberta só segue a rota quando não há modal por cima.
export function shouldTrackRoute(modalActive: boolean): boolean {
  return !modalActive;
}
