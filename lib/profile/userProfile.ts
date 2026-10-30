// Perfil do usuário (modal "Meu perfil") — regras puras, sem banco, usadas
// na tela e na Server Action.
//
// Decisão do usuário (2026-10-05): o nome de exibição é um campo SEPARADO
// (users.display_name) do nome legal (users.name, o mesmo da ficha do
// colaborador). O perfil nunca altera o nome legal.

export const MAX_DISPLAY_NAME = 80;
export const AVATAR_BUCKET = "user-avatars";

// Únicas chaves que o formulário do perfil pode enviar. Qualquer outra
// (role, email, name, companyId…) faz o servidor recusar a requisição
// inteira — não basta a tela esconder.
export const PROFILE_FORM_FIELDS = ["displayName", "avatar", "removeAvatar"] as const;

export function forbiddenProfileFields(keys: Iterable<string>): string[] {
  const allowed = new Set<string>(PROFILE_FORM_FIELDS);
  // "$ACTION_…" são chaves internas do Next em envios de <form action>.
  return [...new Set(keys)].filter((key) => !allowed.has(key) && !key.startsWith("$ACTION"));
}

// Nome mostrado no sistema: o de exibição, ou o legal quando vazio — nunca
// em branco.
export function effectiveName(legalName: string, displayName: string | null | undefined): string {
  return displayName?.trim() || legalName.trim();
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export type DisplayNameResult = { ok: true; value: string | null } | { ok: false; error: string };

// Vazio = null (volta a usar o nome legal).
export function parseDisplayName(raw: string): DisplayNameResult {
  const text = raw.trim().replace(/\s+/g, " ");
  if (!text) return { ok: true, value: null };
  if (text.length > MAX_DISPLAY_NAME) return { ok: false, error: `Use até ${MAX_DISPLAY_NAME} caracteres.` };
  return { ok: true, value: text };
}

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrador",
  HR: "RH",
  EMPLOYEE: "Colaborador",
  SUPERADMIN: "Super admin",
};

// Caminho do objeto dentro do bucket, a partir da URL pública salva.
export function avatarPathFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${AVATAR_BUCKET}/`;
  const index = url.indexOf(marker);
  return index === -1 ? null : decodeURIComponent(url.slice(index + marker.length));
}
