"use client";

import { useEffect, useRef, useState } from "react";

// Aviso curto de sucesso da casca nova (redesign, Fase 4, decisão 4):
// qualquer tela chama showShellNotice("…") e o ShellNoticeHost (montado uma
// vez no AppShell com a chave ligada) mostra o texto por alguns segundos.
// role="status" (o leitor de tela anuncia sem tirar o foco). Fica na camada
// do topo (popover) para aparecer por cima de um <dialog> aberto — a ficha
// em modal usa no "Salvar". Não depende de nenhuma tela por baixo.

const EVENT = "supply:shell-notice";
export const SHELL_NOTICE_MS = 4000;

export function showShellNotice(text: string): void {
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: text }));
}

export function ShellNoticeHost() {
  const [notice, setNotice] = useState<{ text: string; n: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onNotice = (e: Event) => setNotice((prev) => ({ text: (e as CustomEvent<string>).detail, n: (prev?.n ?? 0) + 1 }));
    window.addEventListener(EVENT, onNotice);
    return () => window.removeEventListener(EVENT, onNotice);
  }, []);

  useEffect(() => {
    const el = ref.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!notice || !el) return;
    // Reabre na camada do topo: fica acima de um modal aberto depois dele.
    try {
      el.hidePopover?.();
      el.showPopover?.();
    } catch {}
    const t = setTimeout(() => setNotice(null), SHELL_NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    const el = ref.current as (HTMLDivElement & { hidePopover?: () => void }) | null;
    if (!notice && el) {
      try {
        el.hidePopover?.();
      } catch {}
    }
  }, [notice]);

  return (
    <div ref={ref} {...{ popover: "manual" }} className="shell-notice" role="status" aria-live="polite" data-shell-notice>
      {notice?.text}
    </div>
  );
}
