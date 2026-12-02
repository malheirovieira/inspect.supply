"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/session";
import {
  cleanDepartmentMembers, cleanUnitMembers, validateBusinessUnit, validateDepartment,
  type BusinessUnitField, type DepartmentField,
} from "@/lib/requisicoes/setup";

// Parametrização › Empresas do grupo e Setores e permissões (só ADMIN).
// A conta é SEMPRE a da sessão; ids vindos do formulário (registro, usuários,
// empresas) são conferidos contra a conta antes de gravar.

export type SaveResult<K extends string> = { ok: true; id: string } | { ok: false; errors: Partial<Record<K, string>>; message?: string };

const duplicate = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

async function companyUserIds(companyId: string, ids: string[]): Promise<boolean> {
  if (ids.length === 0) return true;
  const found = await prisma.user.count({ where: { companyId, id: { in: ids } } });
  return found === new Set(ids).size;
}

export async function saveBusinessUnit(input: { id?: string; values: Record<string, unknown>; members: unknown }): Promise<SaveResult<BusinessUnitField>> {
  const session = await requireRole(["ADMIN"]);
  const result = validateBusinessUnit(input.values ?? {});
  if (!result.ok) return { ok: false, errors: result.errors };
  const members = cleanUnitMembers(input.members);
  if (!(await companyUserIds(session.companyId, members.map((m) => m.userId)))) return { ok: false, errors: {}, message: "Há pessoas que não são desta conta." };
  const { buyerLimitCents, managerLimitCents, ...rest } = result.data;
  const data = { ...rest, buyerLimitCents: BigInt(buyerLimitCents), managerLimitCents: BigInt(managerLimitCents) };

  try {
    const id = await prisma.$transaction(async (tx) => {
      let unitId = input.id;
      if (unitId) {
        const updated = await tx.businessUnit.updateMany({ where: { id: unitId, companyId: session.companyId }, data: { ...data, updatedAt: new Date() } });
        if (updated.count === 0) throw new Error("not-found");
      } else {
        unitId = (await tx.businessUnit.create({ data: { ...data, companyId: session.companyId }, select: { id: true } })).id;
      }
      await tx.businessUnitMember.deleteMany({ where: { businessUnitId: unitId, companyId: session.companyId } });
      if (members.length > 0) await tx.businessUnitMember.createMany({ data: members.map((m) => ({ ...m, businessUnitId: unitId!, companyId: session.companyId })) });
      return unitId;
    });
    revalidatePath("/configuracoes");
    return { ok: true, id };
  } catch (error) {
    if (duplicate(error)) return { ok: false, errors: { prefix: "Já existe uma empresa com esta sigla ou este nome." } };
    if (error instanceof Error && error.message === "not-found") return { ok: false, errors: {}, message: "Empresa não encontrada." };
    return { ok: false, errors: {}, message: "Não foi possível salvar. Tente novamente." };
  }
}

export async function saveDepartment(input: { id?: string; values: Record<string, unknown>; members: unknown }): Promise<SaveResult<DepartmentField>> {
  const session = await requireRole(["ADMIN"]);
  const result = validateDepartment(input.values ?? {});
  if (!result.ok) return { ok: false, errors: result.errors };
  const members = cleanDepartmentMembers(input.members);
  const { businessUnitIds, ...data } = result.data;
  const units = await prisma.businessUnit.count({ where: { companyId: session.companyId, id: { in: businessUnitIds } } });
  if (units !== businessUnitIds.length) return { ok: false, errors: { businessUnits: "Empresa inválida." } };
  if (!(await companyUserIds(session.companyId, members.map((m) => m.userId)))) return { ok: false, errors: {}, message: "Há pessoas que não são desta conta." };

  try {
    const id = await prisma.$transaction(async (tx) => {
      let departmentId = input.id;
      if (departmentId) {
        const updated = await tx.department.updateMany({ where: { id: departmentId, companyId: session.companyId }, data: { ...data, updatedAt: new Date() } });
        if (updated.count === 0) throw new Error("not-found");
      } else {
        departmentId = (await tx.department.create({ data: { ...data, companyId: session.companyId }, select: { id: true } })).id;
      }
      await tx.departmentBusinessUnit.deleteMany({ where: { departmentId, companyId: session.companyId } });
      await tx.departmentBusinessUnit.createMany({ data: businessUnitIds.map((businessUnitId) => ({ departmentId: departmentId!, businessUnitId, companyId: session.companyId })) });
      await tx.departmentMember.deleteMany({ where: { departmentId, companyId: session.companyId } });
      if (members.length > 0) await tx.departmentMember.createMany({ data: members.map((m) => ({ ...m, departmentId: departmentId!, companyId: session.companyId })) });
      return departmentId;
    });
    revalidatePath("/configuracoes");
    return { ok: true, id };
  } catch (error) {
    if (duplicate(error)) return { ok: false, errors: { name: "Já existe um setor com este nome." } };
    if (error instanceof Error && error.message === "not-found") return { ok: false, errors: {}, message: "Setor não encontrado." };
    return { ok: false, errors: {}, message: "Não foi possível salvar. Tente novamente." };
  }
}
