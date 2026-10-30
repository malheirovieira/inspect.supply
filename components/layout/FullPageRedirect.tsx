"use client";

import { useEffect } from "react";

// Recarrega o endereço de verdade (replace: o Voltar continua levando à tela
// de origem) — usado quando a rota interceptada do @modal não sabe mostrar
// o pedido (ex.: tela "Em breve" que a pessoa não pode ver).
export function FullPageRedirect({ href }: { href: string }) {
  useEffect(() => {
    window.location.replace(href);
  }, [href]);
  return null;
}
