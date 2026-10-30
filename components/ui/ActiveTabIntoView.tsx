"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// Em tela estreita as abas sublinhadas rolam na horizontal; ao abrir uma aba
// do fim da barra (ex.: Configurações › Tarefas, por link direto), ela ficaria
// fora de vista. Isto rola só a barra de abas (não a página) até a aba ativa.
export function ActiveTabIntoView() {
  const ref = useRef<HTMLSpanElement>(null);
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    const box = ref.current?.parentElement?.querySelector<HTMLElement>("[data-tabs-scroll]");
    const tab = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!box || !tab) return;
    const b = box.getBoundingClientRect();
    const t = tab.getBoundingClientRect();
    if (t.left < b.left || t.right > b.right) {
      box.scrollLeft += t.left - b.left - (b.width - t.width) / 2;
    }
  }, [pathname, search]);

  return <span ref={ref} hidden />;
}
