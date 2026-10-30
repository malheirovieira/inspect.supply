// Destino depois do login (ajuste "abrir em Novidades", 2026-10-26). Puro —
// testado em tests/unit/postLogin.test.ts. Quem decide é a página
// app/auth/destino (servidor, com a sessão e a chave redesignShell):
//   - chave desligada: /dashboard, como sempre (a rota de retorno não muda nada);
//   - chave ligada: a rota de retorno pedida, se for válida; senão ADMIN/RH
//     abrem em /novidades e o colaborador no Início (/dashboard).
// "Fechar todas" continua levando à Home (/dashboard), que não redireciona.

import { sanitizeRoute } from "@/lib/navigation/openTabs";

export const POST_LOGIN_PATH = "/auth/destino";
export const HOME_PATH = "/dashboard";
export const STAFF_LANDING = "/novidades";

// Caminhos que não servem de retorno: login e fluxos de conta
// (evita laço) e a própria Home/raiz (são o padrão).
const NOT_RETURNABLE = [/^\/login(\/|$)/, /^\/auth(\/|$)/, /^\/trocar-senha(\/|$)/, /^\/recuperar-senha(\/|$)/, /^\/api(\/|$)/];

// Só caminho local: começa com "/" (não "//" nem "/\"), sem esquema, sem
// controle e até 512 caracteres — nunca um endereço de fora (open redirect).
// Dos parâmetros, só os de lista fechada (a MESMA lista das abas abertas,
// sanitizeRoute): q, busca, responsável e qualquer texto livre são descartados.
export function safeReturnPath(raw: string | null | undefined): string | null {
  if (!raw || raw.length > 512) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
  if (/[\u0000-\u001f\\]/.test(raw) || /^\/[^/?#]*:/.test(raw)) return null;
  const path = raw.split(/[?#]/, 1)[0];
  if (path === "/" || path === HOME_PATH) return null;
  if (NOT_RETURNABLE.some((re) => re.test(path))) return null;
  return sanitizeRoute(raw);
}

// Login a partir de uma tela protegida: guarda a tela para voltar depois.
export function loginPathFor(currentPath: string | null | undefined): string {
  const back = safeReturnPath(currentPath);
  return back ? `/login?next=${encodeURIComponent(back)}` : "/login";
}

// Para onde o formulário de login manda depois de entrar (o servidor decide).
export function postLoginHref(next: string | null | undefined): string {
  const back = safeReturnPath(next);
  return back ? `${POST_LOGIN_PATH}?next=${encodeURIComponent(back)}` : POST_LOGIN_PATH;
}

export function landingFor(p: { next: string | null | undefined }): string {
  return safeReturnPath(p.next) ?? STAFF_LANDING;
}
