import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { TABS_STORAGE_PREFIX } from "@/lib/navigation/openTabs";

// Depois de sair, retorna à tela de login.
export const AFTER_SIGN_OUT_PATH = "/login";

// Evento que o app desktop (Electron) dispara quando a pessoa escolhe "Sair da
// conta" no X do aplicativo; a barra do topo escuta e chama signOutAndLeave.
export const DESKTOP_SIGN_OUT_EVENT = "supply:desktop-sign-out";

// Sai da conta e vai pra tela de login com navegação COMPLETA (não o
// router do Next): limpa tudo que ficou em memória da sessão e evita o erro
// de código desatualizado ao trocar de tela depois de um deploy/reinício.
export async function signOutAndLeave(): Promise<void> {
  await createSupabaseBrowserClient().auth.signOut();
  clearOpenTabs();
  window.location.assign(AFTER_SIGN_OUT_PATH);
}

// Abas de telas abertas da casca nova (sessionStorage): sair e entrar de
// novo começa sem abas. Chamado no logout e ao abrir a tela de login (cobre
// sessão expirada).
export function clearOpenTabs(): void {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(TABS_STORAGE_PREFIX)) sessionStorage.removeItem(key);
  } catch {
    // sem acesso ao sessionStorage: nada a limpar
  }
}

