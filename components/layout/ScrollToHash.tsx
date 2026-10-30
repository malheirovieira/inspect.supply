"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

// Links com âncora (ex.: busca "Endereço da empresa" → /configuracoes#endereco,
// itens do checklist) — a página rola DENTRO da área de conteúdo (não a
// janela) e chega com a animação de entrada, então a rolagem automática do
// Next não acha a seção a tempo. Aqui: ao trocar de tela (ou de âncora),
// espera a seção existir e rola até ela.
export function ScrollToHash() {
  const pathname = usePathname();
  // Troca de aba (?aba=…) com âncora: mesma página, outra busca.
  const search = useSearchParams().toString();

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function scrollToCurrentHash() {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const started = Date.now();
      const attempt = () => {
        if (cancelled) return;
        const target = document.getElementById(id);
        if (target) {
          target.scrollIntoView({ block: "start", behavior: "smooth" });
          return;
        }
        // Conteúdo ainda carregando: tenta de novo por até 3s.
        if (Date.now() - started < 3000) timer = setTimeout(attempt, 100);
      };
      // Depois da animação de entrada da página.
      timer = setTimeout(attempt, 350);
    }

    scrollToCurrentHash();
    window.addEventListener("hashchange", scrollToCurrentHash);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener("hashchange", scrollToCurrentHash);
    };
  }, [pathname, search]);

  return null;
}
