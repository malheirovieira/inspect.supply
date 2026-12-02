import { ROLES, ROLE_LABELS, type SupplyRole } from "@/lib/config/supplyModules";

// Parametrização › Usuários e acesso. Puro — as MESMAS regras no formulário e
// na Server Action; testado em tests/unit/userAccess.test.ts.

export const ROLE_OPTIONS = ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));

export const ROLE_HINTS: Record<SupplyRole, string> = {
  ADMIN: "Tudo, inclusive a Parametrização (usuários, empresas, setores e alçadas).",
  BUYER: "Compras, catálogo, fornecedores, estoque e logística.",
  REQUESTER: "Faz requisições e acompanha as suas.",
};

export type UserField = "name" | "email" | "role";
export type UserData = { name: string; email: string; role: SupplyRole; active: boolean };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isRole = (value: unknown): value is SupplyRole => typeof value === "string" && (ROLES as readonly string[]).includes(value);

export function validateUser(input: Record<string, unknown>): { ok: true; data: UserData } | { ok: false; errors: Partial<Record<UserField, string>> } {
  const errors: Partial<Record<UserField, string>> = {};
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 3 || name.length > 120) errors.name = "Informe o nome completo (3 a 120 caracteres).";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!EMAIL.test(email) || email.length > 160) errors.email = "E-mail inválido.";
  if (!isRole(input.role)) errors.role = "Escolha o papel.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { name, email, role: input.role as SupplyRole, active: input.active !== false } };
}

// Travas para a conta nunca ficar sem administrador e para ninguém se
// trancar para fora: não dá para desativar a si mesmo nem tirar o próprio
// papel de administrador, e o último administrador ativo continua sendo.
export function accessChangeError(change: {
  actorId: string;
  targetId: string;
  current: { role: string; active: boolean };
  next: { role: string; active: boolean };
  activeAdmins: number;
}): string | null {
  const self = change.actorId === change.targetId;
  if (self && !change.next.active) return "Você não pode desativar o seu próprio acesso.";
  if (self && change.current.role === "ADMIN" && change.next.role !== "ADMIN") return "Você não pode tirar o seu próprio papel de administrador.";
  const losesAdmin = change.current.role === "ADMIN" && change.current.active && (change.next.role !== "ADMIN" || !change.next.active);
  if (losesAdmin && change.activeAdmins <= 1) return "A conta precisa de ao menos um administrador ativo.";
  return null;
}

// Senha temporária: 15 caracteres a partir de bytes aleatórios (quem chama
// passa os bytes, para a regra continuar pura e testável).
export function temporaryPassword(randomBytes: Uint8Array): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const body = Array.from(randomBytes.slice(0, 12), (byte) => alphabet[byte % alphabet.length]).join("");
  return `Sp-${body}`;
}
