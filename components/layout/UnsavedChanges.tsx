"use client";

import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

// Alteração não salva (casca nova, Fase 2 — docs/redesign/
// 02-especificacao-e-roadmap.md, seção 5.6). Confirma QUALQUER saída da tela
// com alteração pendente:
// - links (<a>/<Link>: trilho, painel, resultados da busca, sino, páginas):
//   clique capturado no document, antes do onClick do Link;
// - navegação por código da casca (Enter na busca, abas): useLeaveGuard();
// - trocar aba preserva o documento; fechar e limpar abas confirmam só
//   os documentos que serão descartados (WorkTabsProvider);
// - fechar/recarregar o navegador: beforeunload (aviso nativo).
// O Voltar/Avançar do navegador NÃO é interceptado (limitação conhecida —
// não há como cancelar o popstate no App Router de forma confiável).
//
// Detecção sem mexer nas páginas: qualquer input/change num campo dentro de
// um <form> da área da página marca "alterado" — exceto busca
// (role="search", SearchInput, form method=get), campos em <dialog> (o
// modal cuida de si) e [data-unsaved-ignore]. Limpa no submit e na mudança
// de rota; o próximo input arma de novo. Telas que guardam o estado fora de
// <form> (SettingsForm) informam pelo useUnsavedChanges(dirty).

type Guard = (leave: () => void) => void;
type Ctx = { guard: Guard; register: (id: string, dirty: boolean) => void };
const UnsavedChangesContext = createContext<Ctx | null>(null);
const UnsavedStateContext = createContext(false);
export const useUnsavedState = () => useContext(UnsavedStateContext);

const LEAVE_TITLE = "Sair sem salvar?";
const LEAVE_MESSAGE = "Há alterações não salvas nesta tela. Se sair agora, elas serão perdidas.";

function countsAsEdit(target: EventTarget | null): boolean {
  const el = target instanceof Element ? target : null;
  if (!el || !el.closest('[data-slot="sidebar-inset"]')) return false;
  if (el.closest('.shell-header, dialog, [role="search"], [data-unsaved-ignore]')) return false;
  const form = el.closest("form");
  if (!form || form.classList.contains("fin-search") || form.getAttribute("method")?.toLowerCase() === "get") return false;
  return true;
}

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";
  const domDirty = useRef(false);
  const registered = useRef(new Map<string, boolean>());
  const pending = useRef<(() => void) | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [dirtyState, setDirtyState] = useState(false);

  const isDirty = useCallback(() => domDirty.current || [...registered.current.values()].some(Boolean), []);
  const syncDirty = useCallback(() => setDirtyState(isDirty()), [isDirty]);
  const clear = useCallback(() => {
    domDirty.current = false;
    for (const id of registered.current.keys()) registered.current.set(id, false);
    setDirtyState(false);
  }, []);

  const guard = useCallback<Guard>(
    (leave) => {
      if (!isDirty()) return leave();
      pending.current = leave;
      dialogRef.current?.showModal();
    },
    [isDirty]
  );

  // Mudou de rota: a tela nova começa limpa.
  useLayoutEffect(() => {
    domDirty.current = false;
    syncDirty();
  }, [pathname, search, syncDirty]);

  useEffect(() => {
    const onEdit = (e: Event) => {
      if (countsAsEdit(e.target)) { domDirty.current = true; syncDirty(); }
    };
    const onSubmit = (e: Event) => {
      if (countsAsEdit(e.target instanceof HTMLFormElement ? e.target.elements[0] ?? e.target : e.target)) { domDirty.current = false; syncDirty(); }
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !isDirty()) return;
      const anchor = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Só a âncora (#seção) muda: não sai da tela.
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      guard(() => router.push(`${url.pathname}${url.search}${url.hash}`));
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      // A moldura protege todas as abas de trabalho de uma vez.
      if (window.parent !== window) return;
      if (!isDirty()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    document.addEventListener("input", onEdit, true);
    document.addEventListener("change", onEdit, true);
    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("input", onEdit, true);
      document.removeEventListener("change", onEdit, true);
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [guard, isDirty, router, syncDirty]);

  const value = useMemo<Ctx>(
    () => ({
      guard,
      register: (id, dirty) => {
        if (dirty) registered.current.set(id, true);
        else registered.current.delete(id);
        syncDirty();
      },
    }),
    [guard, syncDirty]
  );

  return (
    <UnsavedChangesContext.Provider value={value}>
      <UnsavedStateContext.Provider value={dirtyState}>
      {children}
      <ConfirmDialog
        ref={dialogRef}
        title={LEAVE_TITLE}
        message={LEAVE_MESSAGE}
        confirmLabel="Sair sem salvar"
        cancelLabel="Continuar editando"
        variant="warning"
        onConfirm={() => {
          const leave = pending.current;
          pending.current = null;
          clear();
          leave?.();
        }}
      />
      </UnsavedStateContext.Provider>
    </UnsavedChangesContext.Provider>
  );
}

// Confirma antes de sair da tela quando há alteração pendente. Fora da casca
// nova (sem provedor), sai direto.
export function useLeaveGuard(): Guard {
  return useContext(UnsavedChangesContext)?.guard ?? ((leave) => leave());
}

// Tela que sabe o próprio estado (fora de <form>) informa aqui. Devolve true
// quando a casca nova cuida da confirmação (a tela não precisa da dela).
export function useUnsavedChanges(dirty: boolean): boolean {
  const ctx = useContext(UnsavedChangesContext);
  const id = useId();
  useEffect(() => {
    ctx?.register(id, dirty);
    return () => ctx?.register(id, false);
  }, [ctx, id, dirty]);
  return Boolean(ctx);
}
