import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PURCHASING_STATUSES, type ApprovalScopes, type DepartmentOption, type Membership, type Scopes, type UnitOption } from "@/lib/requisicoes/access";
import { PHOTO_BUCKET } from "@/lib/requisicoes/items";
import { lastUndoable } from "@/lib/requisicoes/receipt";
import { managerApprover, type ApprovalStage, type Status } from "@/lib/requisicoes/lifecycle";

// Consultas da fase B das Requisições. Sempre pela conta da sessão; a visão
// segue lib/requisicoes/access.ts. BigInt vira number antes do navegador.

const day = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

export async function loadMembership(companyId: string, userId: string): Promise<Membership> {
  const [units, departments] = await Promise.all([
    prisma.businessUnitMember.findMany({ where: { companyId, userId }, select: { businessUnitId: true, canRequest: true, canBuy: true, canReceive: true, isDirector: true } }),
    prisma.departmentMember.findMany({ where: { companyId, userId }, select: { departmentId: true, canCreate: true, canViewSector: true, isManager: true } }),
  ]);
  return { units, departments };
}

export async function loadStructure(companyId: string): Promise<{ units: UnitOption[]; departments: DepartmentOption[] }> {
  const [units, departments] = await Promise.all([
    prisma.businessUnit.findMany({ where: { companyId }, select: { id: true, name: true, prefix: true, active: true }, orderBy: { name: "asc" } }),
    prisma.department.findMany({ where: { companyId }, select: { id: true, name: true, active: true, businessUnits: { select: { businessUnitId: true } } }, orderBy: { name: "asc" } }),
  ]);
  return { units, departments: departments.map((d) => ({ id: d.id, name: d.name, active: d.active, businessUnitIds: d.businessUnits.map((b) => b.businessUnitId) })) };
}

// A mesma regra de canView, em forma de consulta.
function visibleWhere(companyId: string, scopes: Scopes): Prisma.RequisitionWhereInput {
  const others: Prisma.RequisitionWhereInput = scopes.admin
    ? { status: { not: "RASCUNHO" } }
    : {
        status: { not: "RASCUNHO" },
        OR: [
          { departmentId: { in: scopes.departmentIds } },
          { businessUnitId: { in: scopes.directorUnitIds } },
          { businessUnitId: { in: scopes.purchasingUnitIds }, status: { in: [...PURCHASING_STATUSES] } },
        ],
      };
  return { companyId, OR: [{ requesterId: scopes.userId }, others] };
}

export type RequisitionRow = {
  id: string; number: string | null; status: Status; stage: ApprovalStage | null;
  unitName: string; unitPrefix: string; departmentName: string; requesterName: string; mine: boolean;
  itemCount: number; estimatedTotalCents: number; createdAt: string; submittedAt: string | null; forecastDate: string | null;
};

export type RequisitionFilters = { q?: string; status?: string; id?: string };

// Fila de Aprovações: Em aprovação na etapa em que a pessoa aprova (gestor no setor,
// Diretoria na empresa), menos os próprios pedidos (a mesma regra de awaitsMyApproval).
// Quem aprovou como gestor sai depois, em withoutOwnManagerApprovals.
export function approvalWhere(companyId: string, userId: string, scopes: ApprovalScopes): Prisma.RequisitionWhereInput {
  return {
    companyId, status: "EM_APROVACAO", requesterId: { not: userId },
    OR: [
      { stage: "GESTOR", departmentId: { in: scopes.GESTOR } },
      { stage: "DIRETOR", businessUnitId: { in: scopes.DIRETOR } },
    ],
  };
}

// Tira da fila da Diretoria o que a própria pessoa aprovou como gestor nesta rodada
// (sempre duas pessoas, decisão de 04/12/2026).
export async function withoutOwnManagerApprovals(companyId: string, userId: string, rows: RequisitionRow[]): Promise<RequisitionRow[]> {
  const ids = rows.filter((r) => r.stage === "DIRETOR").map((r) => r.id);
  if (ids.length === 0) return rows;
  const events = await prisma.requisitionEvent.findMany({
    where: { companyId, requisitionId: { in: ids } },
    select: { requisitionId: true, fromStatus: true, toStatus: true, actorId: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const mine = new Set(ids.filter((id) => managerApprover(events.filter((e) => e.requisitionId === id)) === userId));
  return rows.filter((r) => !mine.has(r.id));
}

export async function listRequisitions(companyId: string, scopes: Scopes, filters: RequisitionFilters, take = 200, base?: Prisma.RequisitionWhereInput): Promise<RequisitionRow[]> {
  const q = filters.q?.trim();
  const rows = await prisma.requisition.findMany({
    where: {
      AND: [
        base ?? visibleWhere(companyId, scopes),
        filters.status ? { status: filters.status } : {},
        filters.id ? { id: filters.id } : {},
        q ? { OR: [
          { number: { contains: q, mode: "insensitive" } },
          { notes: { contains: q, mode: "insensitive" } },
          { requester: { name: { contains: q, mode: "insensitive" } } },
          { items: { some: { OR: [{ productCode: { contains: q, mode: "insensitive" } }, { productDescription: { contains: q, mode: "insensitive" } }] } } },
        ] } : {},
      ],
    },
    select: {
      id: true, number: true, status: true, stage: true, requesterId: true, estimatedTotalCents: true, createdAt: true, submittedAt: true, forecastDate: true,
      businessUnit: { select: { name: true, prefix: true } },
      department: { select: { name: true } },
      requester: { select: { name: true, displayName: true } },
      _count: { select: { items: true } },
    },
    orderBy: { createdAt: "desc" },
    take,
  });
  return rows.map((r) => ({
    id: r.id, number: r.number, status: r.status as Status, stage: r.stage as ApprovalStage | null,
    unitName: r.businessUnit.name, unitPrefix: r.businessUnit.prefix, departmentName: r.department.name,
    requesterName: r.requester.displayName?.trim() || r.requester.name, mine: r.requesterId === scopes.userId,
    itemCount: r._count.items, estimatedTotalCents: Number(r.estimatedTotalCents),
    createdAt: r.createdAt.toISOString(), submittedAt: r.submittedAt?.toISOString() ?? null, forecastDate: day(r.forecastDate),
  }));
}

// Filas de Compras e de Recebimento: as requisições das empresas em que a
// pessoa compra (ou recebe), nos status da fila.
export function unitQueueWhere(companyId: string, unitIds: string[], statuses: readonly string[]): Prisma.RequisitionWhereInput {
  return { companyId, businessUnitId: { in: unitIds }, status: { in: [...statuses] } };
}

// Agenda: previsões de chegada das compradas (e parciais) que a pessoa vê,
// de 2 meses atrás a 4 meses à frente.
export type DeliveryForecast = { id: string; number: string; date: string; unitName: string };

export async function listDeliveryForecasts(companyId: string, scopes: Scopes, today: string): Promise<DeliveryForecast[]> {
  const base = new Date(`${today}T00:00:00Z`);
  const from = new Date(base); from.setUTCMonth(from.getUTCMonth() - 2);
  const to = new Date(base); to.setUTCMonth(to.getUTCMonth() + 4);
  const rows = await prisma.requisition.findMany({
    where: { AND: [visibleWhere(companyId, scopes), { status: { in: ["COMPRADA", "RECEBIDA_PARCIAL"] }, forecastDate: { gte: from, lte: to } }] },
    select: { id: true, number: true, forecastDate: true, businessUnit: { select: { name: true } } },
    orderBy: { forecastDate: "asc" },
    take: 300,
  });
  return rows.map((r) => ({ id: r.id, number: r.number ?? "Requisição", date: day(r.forecastDate)!, unitName: r.businessUnit.name }));
}

export type RequisitionItemRow = {
  id: string; productId: string; productCode: string; productDescription: string; unit: string;
  quantityMilli: number; receivedMilli: number; unitPriceCents: number; purchaseUnitPriceCents: number | null; needDate: string; equipment: string | null;
  brandModel: string; useLocation: string; useDescription: string; photoUrl: string | null;
};

export type RequisitionEventRow = { id: string; actorName: string | null; fromStatus: string | null; toStatus: string; message: string; createdAt: string };

export type RequisitionDetail = Omit<RequisitionRow, "itemCount"> & {
  requesterId: string; businessUnitId: string; departmentId: string; notes: string;
  approvedTotalCents: number | null; purchaseTotalCents: number | null; purchaseDate: string | null; arrivalDate: string | null;
  // Fase E: há recebimento que pode ser desfeito (o último ainda não estornado).
  canUndoReceipt: boolean;
  // Quem aprovou a etapa do gestor nesta rodada: não decide pela Diretoria (04/12/2026).
  managerApproverId: string | null;
  items: RequisitionItemRow[]; events: RequisitionEventRow[];
};

const PHOTO_LINK_SECONDS = 60 * 60;

// Uma requisição que a pessoa pode ver (null = não existe ou não pode).
export async function getRequisition(companyId: string, scopes: Scopes, id: string): Promise<RequisitionDetail | null> {
  const r = await prisma.requisition.findFirst({
    where: { AND: [visibleWhere(companyId, scopes), { id }] },
    include: {
      businessUnit: { select: { name: true, prefix: true } },
      department: { select: { name: true } },
      requester: { select: { name: true, displayName: true } },
      items: { orderBy: { createdAt: "asc" }, include: { receiptLines: { select: { quantityMilli: true } } } },
      receipts: { select: { id: true, kind: true, reversesId: true, createdAt: true } },
      events: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], include: { actor: { select: { name: true, displayName: true } } } },
    },
  });
  if (!r) return null;

  // Fotos: bucket privado, link temporário só para quem pode ver.
  const paths = r.items.map((i) => i.photoPath).filter((p): p is string => Boolean(p));
  const links = new Map<string, string>();
  if (paths.length > 0) {
    const { data } = await createSupabaseAdminClient().storage.from(PHOTO_BUCKET).createSignedUrls(paths, PHOTO_LINK_SECONDS);
    for (const link of data ?? []) if (link.path && link.signedUrl) links.set(link.path, link.signedUrl);
  }

  return {
    id: r.id, number: r.number, status: r.status as Status, stage: r.stage as ApprovalStage | null,
    requesterId: r.requesterId, businessUnitId: r.businessUnitId, departmentId: r.departmentId, notes: r.notes,
    unitName: r.businessUnit.name, unitPrefix: r.businessUnit.prefix, departmentName: r.department.name,
    requesterName: r.requester.displayName?.trim() || r.requester.name, mine: r.requesterId === scopes.userId,
    estimatedTotalCents: Number(r.estimatedTotalCents), createdAt: r.createdAt.toISOString(), submittedAt: r.submittedAt?.toISOString() ?? null,
    approvedTotalCents: r.approvedTotalCents == null ? null : Number(r.approvedTotalCents),
    purchaseTotalCents: r.purchaseTotalCents == null ? null : Number(r.purchaseTotalCents),
    purchaseDate: day(r.purchaseDate), forecastDate: day(r.forecastDate), arrivalDate: day(r.arrivalDate),
    canUndoReceipt: lastUndoable(r.receipts.map((x) => ({ ...x, createdAt: x.createdAt.toISOString() }))) != null,
    managerApproverId: managerApprover(r.events),
    items: r.items.map((i) => ({
      id: i.id, productId: i.productId, productCode: i.productCode, productDescription: i.productDescription, unit: i.unit,
      quantityMilli: Number(i.quantityMilli), receivedMilli: i.receiptLines.reduce((sum, l) => sum + Number(l.quantityMilli), 0), unitPriceCents: Number(i.unitPriceCents),
      purchaseUnitPriceCents: i.purchaseUnitPriceCents == null ? null : Number(i.purchaseUnitPriceCents), needDate: day(i.needDate)!,
      equipment: i.equipment, brandModel: i.brandModel, useLocation: i.useLocation, useDescription: i.useDescription,
      photoUrl: i.photoPath ? links.get(i.photoPath) ?? null : null,
    })),
    events: r.events.map((e) => ({
      id: String(e.id), actorName: e.actor ? e.actor.displayName?.trim() || e.actor.name : null,
      fromStatus: e.fromStatus, toStatus: e.toStatus, message: e.message, createdAt: e.createdAt.toISOString(),
    })),
  };
}

export type ProductOption = { id: string; code: string; description: string; unit: string; referencePriceCents: number | null };

// Busca do item: só ativos que a empresa da requisição pode comprar.
export async function searchProductsFor(companyId: string, businessUnitId: string, q: string, take = 20): Promise<ProductOption[]> {
  const products = await prisma.product.findMany({
    where: {
      companyId, active: true,
      businessUnits: { some: { businessUnitId } },
      OR: [{ code: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }],
    },
    select: { id: true, code: true, description: true, unit: true, referencePriceCents: true },
    orderBy: { description: "asc" },
    take,
  });
  return products.map((p) => ({ ...p, referencePriceCents: p.referencePriceCents == null ? null : Number(p.referencePriceCents) }));
}
