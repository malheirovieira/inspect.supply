import "server-only";
import { prisma } from "@/lib/prisma";

// Consultas da fase A das Requisições. Sempre pela conta da sessão
// (companyId); BigInt vira number antes de ir para o navegador.

export type SetupUser = { id: string; name: string; email: string };

export type UserRow = {
  id: string; name: string; email: string; role: string; active: boolean;
  mustChangePassword: boolean; lastAccessAt: string | null;
};

// Parametrização › Usuários e acesso: todas as pessoas da conta, ativas ou não.
export async function listUsers(companyId: string): Promise<UserRow[]> {
  const users = await prisma.user.findMany({
    where: { companyId },
    select: { id: true, name: true, email: true, role: true, active: true, mustChangePassword: true, lastAccessAt: true },
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });
  return users.map((u) => ({ ...u, lastAccessAt: u.lastAccessAt?.toISOString() ?? null }));
}

export type BusinessUnitRow = {
  id: string; name: string; prefix: string; cnpj: string | null; active: boolean;
  buyerLimitCents: number; managerLimitCents: number;
  members: { userId: string; canRequest: boolean; canBuy: boolean; canReceive: boolean }[];
};

export type DepartmentRow = {
  id: string; name: string; active: boolean; businessUnitIds: string[];
  members: { userId: string; canCreate: boolean; canViewSector: boolean; isManager: boolean; isDirector: boolean }[];
};

export type ProductRow = {
  id: string; code: string; description: string; unit: string; category: string | null;
  referencePriceCents: number | null; active: boolean; businessUnitIds: string[];
};

export async function listSetupUsers(companyId: string): Promise<SetupUser[]> {
  const users = await prisma.user.findMany({ where: { companyId, active: true }, select: { id: true, name: true, displayName: true, email: true }, orderBy: { name: "asc" } });
  return users.map((u) => ({ id: u.id, name: u.displayName?.trim() || u.name, email: u.email }));
}

export async function listBusinessUnits(companyId: string): Promise<BusinessUnitRow[]> {
  const units = await prisma.businessUnit.findMany({
    where: { companyId },
    include: { members: { select: { userId: true, canRequest: true, canBuy: true, canReceive: true } } },
    orderBy: { name: "asc" },
  });
  return units.map((u) => ({
    id: u.id, name: u.name, prefix: u.prefix, cnpj: u.cnpj, active: u.active,
    buyerLimitCents: Number(u.buyerLimitCents), managerLimitCents: Number(u.managerLimitCents), members: u.members,
  }));
}

export async function listDepartments(companyId: string): Promise<DepartmentRow[]> {
  const departments = await prisma.department.findMany({
    where: { companyId },
    include: {
      businessUnits: { select: { businessUnitId: true } },
      members: { select: { userId: true, canCreate: true, canViewSector: true, isManager: true, isDirector: true } },
    },
    orderBy: { name: "asc" },
  });
  return departments.map((d) => ({ id: d.id, name: d.name, active: d.active, businessUnitIds: d.businessUnits.map((b) => b.businessUnitId), members: d.members }));
}

// conditions: filtro do funil já convertido (lib/requisicoes/productFilters.ts).
export type ProductFilters = { q?: string; status?: "ativos" | "inativos" | "todos"; businessUnitId?: string; id?: string; conditions?: Record<string, unknown>[] };

export async function listProducts(companyId: string, filters: ProductFilters, take = 200): Promise<ProductRow[]> {
  const q = filters.q?.trim();
  const products = await prisma.product.findMany({
    where: {
      companyId,
      ...(filters.status === "inativos" ? { active: false } : filters.status === "todos" ? {} : { active: true }),
      ...(q ? { OR: [{ code: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { category: { contains: q, mode: "insensitive" } }] } : {}),
      ...(filters.businessUnitId ? { businessUnits: { some: { businessUnitId: filters.businessUnitId } } } : {}),
      ...(filters.id ? { id: filters.id } : {}),
      ...(filters.conditions?.length ? { AND: filters.conditions } : {}),
    },
    include: { businessUnits: { select: { businessUnitId: true } } },
    orderBy: { code: "asc" },
    take,
  });
  return products.map((p) => ({
    id: p.id, code: p.code, description: p.description, unit: p.unit, category: p.category,
    referencePriceCents: p.referencePriceCents == null ? null : Number(p.referencePriceCents), active: p.active,
    businessUnitIds: p.businessUnits.map((b) => b.businessUnitId),
  }));
}

// Quem mexe no catálogo: o administrador ou quem compra em alguma empresa do grupo.
export async function canManageCatalog(session: { companyId: string; userId: string; role: string }): Promise<boolean> {
  if (session.role === "ADMIN") return true;
  const buyer = await prisma.businessUnitMember.findFirst({ where: { companyId: session.companyId, userId: session.userId, canBuy: true }, select: { userId: true } });
  return Boolean(buyer);
}
