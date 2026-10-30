import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ActiveTabIntoView } from "./ActiveTabIntoView";

// Abas sublinhadas — padrão ÚNICO de abas dentro de uma tela (extraído em
// 2026-10-06 das abas do Banco de Talentos, que estava escrito à mão também
// na tela da Vaga). Texto 14px/600; aba ativa na cor da barra lateral
// (--nav-ink, desde 2026-10-08) com sublinhado de 2px; sem caixa de fundo;
// linha fina embaixo da barra; contador opcional entre parênteses. Cada aba é um link (?tab=/?aba=), então
// dá pra abrir uma aba direto pelo endereço. Em tela estreita as abas rolam
// na horizontal; `trailing` (ex.: selo/menu à direita) fica FORA da área que
// rola, pra menus suspensos não serem cortados. A aba ativa é trazida pra
// dentro da área visível da barra (ActiveTabIntoView).
export type UnderlineTab = { key: string; label: string; href: string; count?: number };

export function TabsUnderline({
  tabs,
  active,
  ariaLabel,
  trailing,
  scroll,
}: {
  tabs: UnderlineTab[];
  active: string;
  ariaLabel: string;
  trailing?: ReactNode;
  // false = trocar de aba não rola a página pro topo (Configurações).
  scroll?: boolean;
}) {
  return (
    <div className="flex items-end border-b border-[var(--border)]">
      <div data-tabs-scroll className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <nav aria-label={ariaLabel} className="flex w-max gap-1">
          {tabs.map((tab) => {
            const isActive = tab.key === active;
            return (
              <Link
                key={tab.key}
                href={tab.href}
                scroll={scroll}
                data-tab={tab.key}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold outline-none transition-colors focus-visible:rounded-t-md focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                  isActive ? "border-[var(--nav-ink)] text-[var(--nav-ink)]" : "border-transparent text-tertiary-label hover:text-label"
                )}
              >
                {tab.label}
                {tab.count !== undefined && ` (${tab.count})`}
              </Link>
            );
          })}
        </nav>
      </div>
      {trailing && <div className="flex shrink-0 items-center gap-2 pb-1 pl-3">{trailing}</div>}
      <ActiveTabIntoView />
    </div>
  );
}
