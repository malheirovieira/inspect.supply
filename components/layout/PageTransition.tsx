"use client";

import { useRef } from "react";
import { usePathname, useSelectedLayoutSegments } from "next/navigation";
import { isModalSegmentActive, pageKeyFor } from "@/lib/navigation/modalRoute";

// CSS puro (não framer-motion) de propósito: com Server Components/streaming,
// o HTML final pinta na tela antes do JS de uma lib de animação ter chance
// de aplicar o estado inicial — dá um "flash" do conteúdo em opacidade
// cheia antes de sumir e reaparecer animado. Uma classe CSS com
// animation-fill-mode "both" não tem essa corrida: o navegador já aplica o
// keyframe inicial (invisível) antes do primeiro paint, então nunca pisca.
//
// Troca de aba aberta (casca nova, Fase 2): SEM animação (pedido de
// 2026-10-23). A faixa de abas marca a rota de destino antes de trocar
// (markInstantNavigation) e a página dessa rota entra direto. A marca vale
// alguns segundos e só para aquele pathname — não é consumida, para não
// depender de quantas vezes o React renderiza.
let instant: { pathname: string; until: number } | null = null;

export function markInstantNavigation(route: string): void {
  instant = { pathname: route.split(/[?#]/, 1)[0], until: Date.now() + 4000 };
}

function isInstant(pathname: string): boolean {
  return Boolean(instant && instant.pathname === pathname && Date.now() < instant.until);
}

// Ficha em modal (rota interceptada, Fase 4): com o slot @modal ativo a
// chave fica a da página de baixo — a lista NÃO remonta (filtros, página e
// rolagem continuam).
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const modalActive = isModalSegmentActive(useSelectedLayoutSegments("modal"));
  const keyRef = useRef<string | null>(null);
  keyRef.current = pageKeyFor(keyRef.current, pathname, modalActive);
  const pageKey = keyRef.current;

  return (
    <div key={pageKey} className={isInstant(pageKey) ? "fin-page-enter fin-page-enter--instant" : "fin-page-enter"}>
      {children}
    </div>
  );
}
