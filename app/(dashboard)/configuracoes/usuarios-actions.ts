"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { accessChangeError, temporaryPassword, validateUser, type UserField } from "@/lib/users/userAccess";

// Parametrização › Usuários e acesso (só ADMIN). A conta é SEMPRE a da sessão;
// a pessoa alvo é conferida contra ela. O login fica no Supabase Auth; o
// cadastro e o papel, em public.users. A senha temporária volta UMA vez para a
// tela e não é gravada em lugar nenhum além do Auth.

export type UserResult = { ok: true; id: string; temporaryPassword?: string } | { ok: false; errors: Partial<Record<UserField, string>>; message?: string };

const BANNED = "876000h"; // ~100 anos: login bloqueado até reativar
const newPassword = () => temporaryPassword(randomBytes(12));

async function activeAdmins(companyId: string) {
  return prisma.user.count({ where: { companyId, role: "ADMIN", active: true } });
}

export async function inviteUser(input: { values: Record<string, unknown> }): Promise<UserResult> {
  const session = await requireRole(["ADMIN"]);
  const result = validateUser(input.values ?? {});
  if (!result.ok) return { ok: false, errors: result.errors };
  const { name, email, role } = result.data;
  if (await prisma.user.findFirst({ where: { companyId: session.companyId, email }, select: { id: true } })) {
    return { ok: false, errors: { email: "Esta pessoa já está cadastrada." } };
  }

  const password = newPassword();
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
  if (error || !data.user) {
    const taken = /already|registered|exists/i.test(error?.message ?? "");
    return taken ? { ok: false, errors: { email: "Este e-mail já tem acesso ao Supply em outra conta." } } : { ok: false, errors: {}, message: "Não foi possível criar o acesso. Tente novamente." };
  }

  try {
    await prisma.user.create({ data: { id: data.user.id, companyId: session.companyId, name, email, role, mustChangePassword: true } });
  } catch {
    await admin.auth.admin.deleteUser(data.user.id).catch(() => {});
    return { ok: false, errors: {}, message: "Não foi possível gravar o cadastro. Nada foi criado." };
  }
  revalidatePath("/configuracoes");
  return { ok: true, id: data.user.id, temporaryPassword: password };
}

export async function updateUser(input: { id: string; values: Record<string, unknown> }): Promise<UserResult> {
  const session = await requireRole(["ADMIN"]);
  const target = await prisma.user.findFirst({ where: { id: input.id, companyId: session.companyId }, select: { id: true, email: true, role: true, active: true } });
  if (!target) return { ok: false, errors: {}, message: "Pessoa não encontrada." };
  // O e-mail é o login: não muda por aqui.
  const result = validateUser({ ...input.values, email: target.email });
  if (!result.ok) return { ok: false, errors: result.errors };
  const { name, role, active } = result.data;

  const blocked = accessChangeError({ actorId: session.userId, targetId: target.id, current: target, next: { role, active }, activeAdmins: await activeAdmins(session.companyId) });
  if (blocked) return { ok: false, errors: {}, message: blocked };

  const admin = createSupabaseAdminClient();
  if (active !== target.active) {
    const { error } = await admin.auth.admin.updateUserById(target.id, { ban_duration: active ? "none" : BANNED });
    if (error) return { ok: false, errors: {}, message: "Não foi possível alterar o acesso. Tente novamente." };
  }
  try {
    await prisma.user.update({ where: { id: target.id }, data: { name, role, active, updatedAt: new Date() } });
  } catch {
    if (active !== target.active) await admin.auth.admin.updateUserById(target.id, { ban_duration: target.active ? "none" : BANNED }).catch(() => {});
    return { ok: false, errors: {}, message: "Não foi possível salvar. Tente novamente." };
  }
  revalidatePath("/configuracoes");
  return { ok: true, id: target.id };
}

export async function resetUserPassword(input: { id: string }): Promise<UserResult> {
  const session = await requireRole(["ADMIN"]);
  if (input.id === session.userId) return { ok: false, errors: {}, message: "Para a sua senha, use Trocar senha no Meu perfil." };
  const target = await prisma.user.findFirst({ where: { id: input.id, companyId: session.companyId }, select: { id: true, active: true } });
  if (!target) return { ok: false, errors: {}, message: "Pessoa não encontrada." };
  if (!target.active) return { ok: false, errors: {}, message: "Reative o acesso antes de gerar uma nova senha." };

  const password = newPassword();
  const { error } = await createSupabaseAdminClient().auth.admin.updateUserById(target.id, { password });
  if (error) return { ok: false, errors: {}, message: "Não foi possível gerar a senha. Tente novamente." };
  await prisma.user.update({ where: { id: target.id }, data: { mustChangePassword: true, updatedAt: new Date() } });
  revalidatePath("/configuracoes");
  return { ok: true, id: target.id, temporaryPassword: password };
}
