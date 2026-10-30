"use client";

import { createContext, useContext } from "react";

// Rascunho dos filtros de lista (barra e modal do funil): os campos escrevem
// aqui e só a lupa/Aplicar leva ao endereço.
export type FilterDraft = { params: URLSearchParams; setParam: (key: string, value: string, resetPage?: boolean) => void };
export const FilterDraftContext = createContext<FilterDraft | null>(null);
export const useFilterDraft = () => useContext(FilterDraftContext);
