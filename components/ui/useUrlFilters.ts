"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useFilterDraft } from "./redesign/filterDraft";

// Filtros de lista guardados no endereço (dá pra compartilhar e voltar):
// `setParam` troca um parâmetro na hora; a busca (`q`) navega com debounce,
// pra não recarregar a cada tecla. Usado pelo FilterBar.
export function useUrlFilters({ resetPage = false }: { resetPage?: boolean } = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const draft = useFilterDraft();
  const currentQ = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(currentQ);

  const setParam = useCallback((key: string, value: string) => {
    if (draft) { draft.setParam(key, value, resetPage); return; }
    const params = new URLSearchParams(searchParams.toString());
    if (resetPage) params.delete("page");
    if (value) params.set(key, value);
    else params.delete(key);
    const next = params.toString();
    router.push(next ? `${pathname}?${next}` : pathname);
  }, [pathname, router, searchParams, resetPage, draft]);

  useEffect(() => { setQuery(currentQ); }, [currentQ]);

  useEffect(() => {
    if (draft || query === currentQ) return;
    const timeout = setTimeout(() => setParam("q", query), 350);
    return () => clearTimeout(timeout);
  }, [query, currentQ, setParam, draft]);

  return { query: draft ? draft.params.get("q") ?? "" : query, setQuery: draft ? (value: string) => draft.setParam("q", value, resetPage) : setQuery, getParam: (key: string) => (draft?.params ?? searchParams).get(key) ?? "", setParam };
}
