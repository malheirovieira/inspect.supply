"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { todayIso } from "@/lib/agenda/calendar";
import { decide, type Action, type ApprovalStage, type Decision, type Status } from "@/lib/requisicoes/lifecycle";
import { validatePurchase, type PurchaseErrors } from "@/lib/requisicoes/purchase";
import { loadMembership } from "@/services/requisicoes";
import { notifyRequisitionChange } from "@/services/requisicoesNotify";
import type { ActionResult } from "@/app/(dashboard)/compras/requisicoes/actions";

// Compras › Fila de compras (fase D): comprar, devolver, cancelar, alterar a
// previsão e reabrir. Confere no servidor a sessão, a permissão "comprar" na
// empresa da requisição (carregada agora do banco) e o status
// (lifecycle.decide); o UPDATE repete o status esperado e a mudança grava o
// histórico na mesma transação. "Algo recebido" vem dos lançamentos da fase E.

const PATHS = ["/compras/fila", "/compras/requisicoes", "/compras/aprovacoes"];
type Tx = Prisma.TransactionClient;
type Loaded = NonNullable<Awaited<ReturnType<typeof loadRequisition>>>;

const date = (iso: string) => new Date(`${iso}T00:00:00Z`);
const text = (value: unknown, max = 500) => (typeof value === "string" ? value.trim().slice(0, max) : "");

async function loadRequisition(companyId: string, id: unknown) {
  if (typeof id !== "string" || !id) return null;
  return prisma.requisition.findFirst({
    where: { id, companyId },
    select: {
      id: true, number: true, status: true, stage: true, requesterId: true, businessUnitId: true, departmentId: true,
      requesterIsManager: true, requesterIsDirector: true, estimatedTotalCents: true, approvedTotalCents: true, forecastDate: true,
      businessUnit: { select: { buyerLimitCents: true, managerLimitCents: true } },
      items: { select: { id: true, quantityMilli: true, receiptLines: { select: { quantityMilli: true } } } },
    },
  });
}

// Decide com as permissões de agora e grava: `write` recebe a decisão e faz o
// UPDATE (com o status esperado) dentro da transação.
async function run(
  id: unknown,
  action: Action,
  write: (tx: Tx, req: Loaded, decision: Extract<Decision, { ok: true }>, session: { companyId: string; userId: string }) => Promise<number>,
  done: (req: Loaded, decision: Extract<Decision, { ok: true }>) => string,
  eventText?: (req: Loaded, event: string) => string,
): Promise<ActionResult<string>> {
  const session = await requireSession();
  const req = await loadRequisition(session.companyId, id);
  if (!req) return { ok: false, message: "Requisição não encontrada." };
  const [member, managers] = await Promise.all([
    loadMembership(session.companyId, session.userId),
    prisma.departmentMember.count({ where: { companyId: session.companyId, departmentId: req.departmentId, isManager: true, user: { active: true } } }),
  ]);
  const canBuy = member.units.some((u) => u.businessUnitId === req.businessUnitId && u.canBuy);
  const decision = decide(
    {
      status: req.status as Status, stage: req.stage as ApprovalStage | null, requesterId: req.requesterId,
      requesterRole: { isManager: req.requesterIsManager, isDirector: req.requesterIsDirector }, sectorHasManager: managers > 0,
      itemCount: req.items.length, estimatedTotal: Number(req.estimatedTotalCents),
      approvedTotal: req.approvedTotalCents == null ? null : Number(req.approvedTotalCents),
      anyReceived: req.items.some((i) => i.receiptLines.reduce((sum, l) => sum + Number(l.quantityMilli), 0) > 0),
    },
    { userId: session.userId, canCreate: false, isManager: false, isDirector: false, canBuy, canReceive: false },
    action,
    { today: todayIso(), limits: { buyer: Number(req.businessUnit.buyerLimitCents), manager: Number(req.businessUnit.managerLimitCents) } },
  );
  if (!decision.ok) return { ok: false, message: decision.error, errors: "reason" in action && decision.error.startsWith("Informe o motivo") ? { reason: decision.error } : undefined };

  try {
    await prisma.$transaction(async (tx) => {
      const count = await write(tx, req, decision, session);
      if (count === 0) throw new Error("changed");
      await tx.requisitionEvent.create({
        data: { requisitionId: req.id, companyId: session.companyId, actorId: session.userId, fromStatus: req.status, toStatus: decision.status, message: eventText ? eventText(req, decision.event) : decision.event },
      });
      await notifyRequisitionChange(tx, {
        companyId: session.companyId, requisitionId: req.id, number: req.number, businessUnitId: req.businessUnitId, departmentId: req.departmentId,
        requesterId: req.requesterId, actorId: session.userId, from: req.status as Status, to: decision.status, stage: decision.stage,
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "changed") return { ok: false, message: "A requisição mudou enquanto você trabalhava nela. Abra de novo e confira." };
    return { ok: false, message: "Não foi possível registrar. Tente novamente." };
  }
  for (const path of PATHS) revalidatePath(path);
  return { ok: true, id: req.id, message: done(req, decision) };
}

// Limpa os dados da compra (requisição e itens) quando ela volta ao solicitante.
async function clearPurchase(tx: Tx, requisitionId: string, companyId: string) {
  await tx.requisitionItem.updateMany({ where: { requisitionId, companyId }, data: { purchaseUnitPriceCents: null } });
}

const label = (req: Loaded) => req.number ?? "A requisição";

// ---- Comprar ----

export async function purchaseRequisition(input: { id: string; purchaseDate: string; forecastDate: string; prices: Record<string, string> }): Promise<ActionResult<string>> {
  const session = await requireSession();
  const req = await loadRequisition(session.companyId, input?.id);
  if (!req) return { ok: false, message: "Requisição não encontrada." };
  const prices = input?.prices && typeof input.prices === "object" ? Object.fromEntries(Object.entries(input.prices).map(([k, v]) => [k, text(v, 30)])) : {};
  const check = validatePurchase(
    { purchaseDate: text(input?.purchaseDate, 10), forecastDate: text(input?.forecastDate, 10), prices },
    req.items.map((i) => ({ id: i.id, quantityMilli: Number(i.quantityMilli) })),
    todayIso(),
  );
  if (!check.ok) return { ok: false, message: "Confira os campos destacados.", errors: flatErrors(check.errors) };
  const data = check.data;

  return run(req.id, { type: "COMPRAR", purchaseDate: data.purchaseDate, forecastDate: data.forecastDate, purchaseTotal: data.total }, async (tx, r, decision, s) => {
    const updated = await tx.requisition.updateMany({
      where: { id: r.id, companyId: s.companyId, status: "AGUARDANDO_COMPRA" },
      data: {
        status: decision.status, stage: decision.stage, updatedAt: new Date(),
        purchaseDate: date(data.purchaseDate), forecastDate: date(data.forecastDate), purchaseTotalCents: BigInt(data.total),
      },
    });
    if (updated.count === 0) return 0;
    for (const item of r.items) {
      await tx.requisitionItem.updateMany({ where: { id: item.id, requisitionId: r.id, companyId: s.companyId }, data: { purchaseUnitPriceCents: BigInt(data.prices[item.id]), updatedAt: new Date() } });
    }
    return updated.count;
  }, (r, decision) => decision.reapproval
    ? `Valor acima do aprovado: ${label(r)} voltou para aprovação ${decision.stage === "GESTOR" ? "do gestor do setor" : "da Diretoria"}.`
    : `${label(r)} comprada.`);
}

// Erros por item viram "price:<id>" para a tela marcar o campo certo.
function flatErrors(errors: PurchaseErrors): Record<string, string> {
  const flat: Record<string, string> = {};
  if (errors.purchaseDate) flat.purchaseDate = errors.purchaseDate;
  if (errors.forecastDate) flat.forecastDate = errors.forecastDate;
  for (const [id, message] of Object.entries(errors.prices ?? {})) flat[`price:${id}`] = message;
  return flat;
}

// ---- Devolver ao solicitante ----

export async function returnRequisition(input: { id: string; reason: string }): Promise<ActionResult<string>> {
  return run(input?.id, { type: "DEVOLVER", reason: text(input?.reason) }, async (tx, r, decision, s) => {
    const updated = await tx.requisition.updateMany({
      where: { id: r.id, companyId: s.companyId, status: "AGUARDANDO_COMPRA" },
      data: { status: decision.status, stage: null, approvedTotalCents: null, purchaseTotalCents: null, purchaseDate: null, forecastDate: null, updatedAt: new Date() },
    });
    if (updated.count > 0) await clearPurchase(tx, r.id, s.companyId);
    return updated.count;
  }, (r) => `${label(r)} devolvida ao solicitante.`);
}

// ---- Cancelar ----

export async function cancelRequisition(input: { id: string; reason: string }): Promise<ActionResult<string>> {
  return run(input?.id, { type: "CANCELAR", reason: text(input?.reason) }, async (tx, r, decision, s) => {
    const updated = await tx.requisition.updateMany({
      where: { id: r.id, companyId: s.companyId, status: r.status, stage: r.stage },
      data: { status: decision.status, stage: null, updatedAt: new Date() },
    });
    return updated.count;
  }, (r) => `${label(r)} cancelada.`);
}

// ---- Alterar previsão ----

export async function changeForecast(input: { id: string; forecastDate: string; reason: string }): Promise<ActionResult<string>> {
  const forecastDate = text(input?.forecastDate, 10);
  return run(input?.id, { type: "ALTERAR_PREVISAO", forecastDate, reason: text(input?.reason) }, async (tx, r, _decision, s) => {
    const updated = await tx.requisition.updateMany({
      where: { id: r.id, companyId: s.companyId, status: r.status },
      data: { forecastDate: date(forecastDate), updatedAt: new Date() },
    });
    return updated.count;
  }, () => "Previsão de chegada alterada.", (r, event) => r.forecastDate
    ? `${event} Previsão anterior: ${r.forecastDate.toISOString().slice(0, 10).split("-").reverse().join("/")}.`
    : event);
}

// ---- Reabrir ----
// Comprada → Aguardando compra: limpa a compra (os valores dos itens ficam
// como sugestão para a nova compra). Cancelada → recomeça pelo gestor do setor.

export async function reopenRequisition(input: { id: string; reason: string }): Promise<ActionResult<string>> {
  return run(input?.id, { type: "REABRIR", reason: text(input?.reason) }, async (tx, r, decision, s) => {
    const fromPurchase = r.status === "COMPRADA";
    const updated = await tx.requisition.updateMany({
      where: { id: r.id, companyId: s.companyId, status: r.status },
      data: fromPurchase
        ? { status: decision.status, stage: null, purchaseDate: null, forecastDate: null, purchaseTotalCents: null, updatedAt: new Date() }
        : {
            status: decision.status, stage: decision.stage, updatedAt: new Date(),
            approvedTotalCents: decision.status === "AGUARDANDO_COMPRA" ? r.estimatedTotalCents : null,
            purchaseDate: null, forecastDate: null, purchaseTotalCents: null,
          },
    });
    return updated.count;
  }, (r, decision) => decision.status === "EM_APROVACAO" ? `${label(r)} reaberta: voltou para aprovação.` : `${label(r)} reaberta e aguardando compra.`);
}
