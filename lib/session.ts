import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "./supabase/server";
import { prisma } from "./prisma";
import { effectiveName } from "./profile/userProfile";
import { loginPathFor } from "./auth/postLogin";
import type { SupplyRole } from "./config/supplyModules";

export type Role = SupplyRole;

export type Session = {
  userId: string;
  companyId: string;
  role: Role;
  // Nome do cadastro (users.name).
  name: string;
  // Nome mostrado no sistema: o de exibição do perfil, ou o do cadastro.
  displayName: string;
  avatarUrl: string | null;
  email: string;
  mustChangePassword: boolean;
  createdAt: Date;
  signedInAt?: string | null;
};

// Única fonte de {userId, companyId, role} usada pelo resto da aplicação.
// Nunca aceitar esses valores vindos de formulário/query string/body.
// cache(): layout + página + serviços da mesma renderização reusam o resultado.
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const dbUser = await prisma.user.findUnique({ where: { id: user.id }, include: { company: { select: { active: true } } } });
  // Usuário desativado ou empresa inativa: sem acesso (os dados ficam).
  if (!dbUser || !dbUser.active || !dbUser.company.active) return null;

  // Último acesso: no máximo uma gravação a cada 15 minutos por pessoa.
  if (!dbUser.lastAccessAt || Date.now() - dbUser.lastAccessAt.getTime() > 15 * 60_000) {
    await prisma.user.update({ where: { id: dbUser.id }, data: { lastAccessAt: new Date() }, select: { id: true } }).catch(() => null);
  }

  return {
    userId: dbUser.id,
    companyId: dbUser.companyId,
    role: dbUser.role as Role,
    name: dbUser.name,
    displayName: effectiveName(dbUser.name, dbUser.displayName),
    avatarUrl: dbUser.avatarUrl,
    email: dbUser.email,
    mustChangePassword: dbUser.mustChangePassword,
    createdAt: dbUser.createdAt,
    signedInAt: user.last_sign_in_at ?? null,
  };
});

// Sem sessão: vai ao login guardando a tela pedida (?next=) para voltar a ela.
async function currentPath(): Promise<string | null> {
  try {
    const h = await headers();
    const path = h.get("x-pathname");
    if (!path) return null;
    const params = new URLSearchParams(h.get("x-search") ?? "");
    params.delete("_rsc");
    const search = params.toString();
    return search ? `${path}?${search}` : path;
  } catch {
    return null; // fora de uma requisição (testes, scripts)
  }
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect(loginPathFor(await currentPath()));
  return session;
}

export async function requireRole(roles: Role[]): Promise<Session> {
  const session = await requireSession();
  if (!roles.includes(session.role)) redirect("/dashboard");
  return session;
}
