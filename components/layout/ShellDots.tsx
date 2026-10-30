"use client";

import { createContext, useContext } from "react";
import { useWorkTabs } from "./WorkTabsProvider";

// Pontos de novidade da casca nova, por id (módulo do trilho e aba): hoje só
// a Maju usa — resposta que terminou enquanto a pessoa estava em outra tela
// (components/maju-tela/MajuScreenProvider.tsx). O trilho e a faixa de abas
// leem daqui; sem provedor, nenhum ponto.
const ShellDotsContext = createContext<Partial<Record<string, boolean>>>({});

export const ShellDotsProvider = ShellDotsContext.Provider;

export function useShellDots(): Partial<Record<string, boolean>> {
  const local = useContext(ShellDotsContext);
  const workspace = useWorkTabs();
  return { ...local, ...workspace?.dots };
}
