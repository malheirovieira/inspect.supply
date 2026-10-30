"use client";

import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CloseIcon, MaximizeIcon, RestoreIcon } from "@/components/layout/shellIcons";
import { useUnsavedChanges } from "@/components/layout/UnsavedChanges";
import {
  RECORD_EDGES,
  RECORD_SIZE_KEY,
  clampRecordRect,
  keyRecordRect,
  moveRecordRect,
  parseRecordView,
  resizeRecordRect,
  serializeRecordView,
  type RecordEdge,
  type RecordRect,
  type RecordSize,
  type RecordView,
} from "@/lib/ui/recordSize";

// Janela de registro da casca nova (redesign, Fase 4; protótipo
// Ficha.dc.html): <dialog> nativo com showModal — escurecimento cobrindo
// tudo (trilho, topo e busca ficam inertes), foco preso dentro e devolvido a
// quem abriu. Fecha por ×, Esc, clique fora ou pelo onClose do conteúdo
// (Cancelar); com alteração não salva pede confirmação (ConfirmDialog). O
// detector de alteração das abas ignora <dialog>, por isso a confirmação é
// daqui; o beforeunload continua pelo useUnsavedChanges.
// Esc com a confirmação aberta fecha SÓ a confirmação (o <dialog> de cima).
// Limitação conhecida: o Voltar do navegador fecha a janela sem confirmar.
// Como janela do Windows (pedido de 2026-10-28): redimensiona por qualquer
// borda ou canto, arrasta pela faixa do título (dois cliques maximizam) e
// maximizar ocupa a área inteira da aba; sempre dentro da aba
// (lib/ui/recordSize). Teclado: setas no puxador do canto. A preferência
// fica no navegador. No celular, tela cheia como antes.

export type RecordDialogHandle = { requestClose: () => void; closeNow: () => void };

const TABBABLE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';

// Elementos que recebem Tab dentro da janela, na ordem da página: visíveis,
// habilitados e fora de outros <dialog> (a confirmação cuida do próprio foco).
function tabbables(root: HTMLDialogElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(TABBABLE)).filter(
    (el) =>
      !(el as HTMLButtonElement).disabled &&
      el.tabIndex >= 0 &&
      el.closest("dialog") === root &&
      el.getClientRects().length > 0,
  );
}

export const RecordDialog = forwardRef<
  RecordDialogHandle,
  {
    label: string;
    header: ReactNode;
    dirty: boolean;
    onClose: () => void;
    closeLabel?: string;
    children: ReactNode;
  }
>(function RecordDialog({ label, header, dirty, onClose, closeLabel = "Fechar", children }, ref) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const confirmRef = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const closing = useRef(false);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const titleId = useId();
  const headRef = useRef<HTMLDivElement>(null);
  useUnsavedChanges(dirty);
  const [view, setView] = useState<RecordView>({ rect: null, maximized: false });
  // Arrasto em andamento: mover (título) ou redimensionar (borda/canto).
  const drag = useRef<{ kind: RecordEdge | "move"; x: number; y: number; start: RecordRect; last: RecordRect } | null>(null);

  useEffect(() => {
    try {
      setView(parseRecordView(localStorage.getItem(RECORD_SIZE_KEY)));
    } catch {}
  }, []);

  const saveView = useCallback((next: RecordView) => {
    setView(next);
    try {
      localStorage.setItem(RECORD_SIZE_KEY, serializeRecordView(next));
    } catch {}
  }, []);

  const viewport = (): RecordSize => ({ w: window.innerWidth, h: window.innerHeight });
  // Posição e tamanho atuais na tela (o padrão do CSS ou o já escolhido).
  const currentRect = (): RecordRect => {
    const r = dialogRef.current?.getBoundingClientRect();
    return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : { x: 0, y: 0, w: 1120, h: 780 };
  };

  // Começa a mover/redimensionar; quem recebe o ponteiro o captura.
  const startDrag = (kind: RecordEdge | "move", e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || view.maximized) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const start = clampRecordRect(currentRect(), viewport());
    drag.current = { kind, x: e.clientX, y: e.clientY, start, last: start };
  };
  const onDragMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    d.last = d.kind === "move" ? moveRecordRect(d.start, dx, dy, viewport()) : resizeRecordRect(d.start, d.kind, dx, dy, viewport());
    setView({ rect: d.last, maximized: false });
  };
  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    saveView({ rect: d.last, maximized: false });
  };
  const toggleMaximized = () => saveView({ ...view, maximized: !view.maximized });

  const closeNow = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    dialogRef.current?.close();
    onClose();
    // Devolve o foco a quem abriu (a linha da lista continua montada).
    const back = opener.current;
    setTimeout(() => {
      if (back && back.isConnected) back.focus({ preventScroll: true });
    }, 0);
  }, [onClose]);

  const requestClose = useCallback(() => {
    if (closing.current) return;
    if (dirtyRef.current) confirmRef.current?.showModal();
    else closeNow();
  }, [closeNow]);

  useImperativeHandle(ref, () => ({ requestClose, closeNow }), [requestClose, closeNow]);

  // Abre ao montar. Sem fechar na limpeza: tirar o <dialog> da página já o
  // tira da camada do topo, e um close() aqui dispararia o evento "close" (e
  // o Voltar) na remontagem do modo de desenvolvimento do React. Quem abriu
  // é guardado só na primeira vez (na remontagem o foco já está na janela).
  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (!opener.current && document.activeElement instanceof HTMLElement && !el.contains(document.activeElement)) {
      opener.current = document.activeElement;
    }
    if (!el.open) {
      el.showModal();
      // Foco inicial no título (não no botão de expandir): sem anel de foco
      // ao abrir e o leitor de tela anuncia a janela (pedido de 2026-10-28).
      headRef.current?.focus({ preventScroll: true });
    }
  }, []);

  const sizeStyle = view.rect && !view.maximized
    ? ({ "--record-x": `${view.rect.x}px`, "--record-y": `${view.rect.y}px`, "--record-w": `${view.rect.w}px`, "--record-h": `${view.rect.h}px` } as CSSProperties)
    : undefined;

  return (
    <dialog
      ref={dialogRef}
      className="shell-record"
      style={sizeStyle}
      data-placed={(view.rect && !view.maximized) || undefined}
      data-maximized={view.maximized || undefined}
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Esc: quem decide é requestClose (confirma se houver alteração). O Esc
        // da confirmação aberta é dela (evento de outro <dialog>).
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        requestClose();
      }}
      onClose={(e) => {
        if (e.target !== e.currentTarget) return;
        // O navegador pode fechar sozinho (Esc repetido sem interação —
        // regra anti-abuso do Chromium). Sem ter sido pedido aqui, reabre
        // e segue o caminho normal.
        if (closing.current) return;
        dialogRef.current?.showModal();
        requestClose();
      }}
      onClick={(e) => {
        // Clique no escurecimento (fora da caixa).
        if (e.target === e.currentTarget) requestClose();
      }}
      onKeyDown={(e) => {
        // Foco preso: o <dialog> nativo deixa o Tab sair para a barra do
        // navegador depois do último campo; aqui ele volta ao primeiro.
        if (e.key !== "Tab" || e.defaultPrevented) return;
        const root = dialogRef.current;
        if (!root || (e.target as HTMLElement).closest("dialog") !== root) return;
        const items = tabbables(root);
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      }}
      data-record-dialog
    >
      {/* Faixa do título: arrastar move a janela; dois cliques maximizam. */}
      <div
        className="shell-record__header"
        data-record-drag
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button, a, input, select, textarea")) return;
          startDrag("move", e);
        }}
        onPointerMove={onDragMove}
        onPointerUp={endDrag}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={(e) => {
          if (!(e.target as HTMLElement).closest("button")) toggleMaximized();
        }}
      >
        <div ref={headRef} tabIndex={-1} className="shell-record__header-main" id={titleId} aria-label={label}>
          {header}
        </div>
        {/* Expandir e fechar: pequenos, sem contorno, no canto superior direito. */}
        <div className="shell-record__actions">
          <button
            type="button"
            className="shell-record__close shell-record__maximize"
            aria-label={view.maximized ? "Restaurar tamanho da janela" : "Maximizar janela"}
            aria-pressed={view.maximized}
            onClick={toggleMaximized}
            data-record-maximize
          >
            {view.maximized ? <RestoreIcon size={14} strokeWidth={2} /> : <MaximizeIcon size={14} strokeWidth={2} />}
          </button>
          <button type="button" className="shell-record__close" aria-label={closeLabel} onClick={requestClose} data-record-close>
            <CloseIcon size={15} strokeWidth={2} />
          </button>
        </div>
      </div>
      {children}
      {!view.maximized && (
        <>
          {/* Bordas e cantos (invisíveis): arrastar redimensiona, como no Windows. */}
          {RECORD_EDGES.filter((edge) => edge !== "se").map((edge) => (
            <div
              key={edge}
              aria-hidden="true"
              className="shell-record__edge"
              data-edge={edge}
              onPointerDown={(e) => startDrag(edge, e)}
              onPointerMove={onDragMove}
              onPointerUp={endDrag}
              onPointerCancel={() => (drag.current = null)}
            />
          ))}
          {/* Canto inferior direito: também pelo teclado (setas); dois cliques voltam ao padrão. */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Redimensionar janela (arraste ou use as setas)"
            tabIndex={0}
            className="shell-record__resize"
            data-record-resize
            onPointerDown={(e) => startDrag("se", e)}
            onPointerMove={onDragMove}
            onPointerUp={endDrag}
            onPointerCancel={() => (drag.current = null)}
            onDoubleClick={() => saveView({ rect: null, maximized: false })}
            onKeyDown={(e) => {
              const next = keyRecordRect(clampRecordRect(currentRect(), viewport()), e.key, viewport());
              if (!next) return;
              e.preventDefault();
              saveView({ rect: next, maximized: false });
            }}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M11 4L4 11M11 8L8 11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
        </>
      )}
      <ConfirmDialog
        ref={confirmRef}
        title="Descartar alterações?"
        message="Há alterações que ainda não foram salvas. Se fechar agora, elas serão perdidas."
        confirmLabel="Descartar e fechar"
        cancelLabel="Continuar editando"
        onConfirm={closeNow}
      />
    </dialog>
  );
});
