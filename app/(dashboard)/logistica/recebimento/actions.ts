"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { todayIso } from "@/lib/agenda/calendar";
import { formatQuantity } from "@/lib/requisicoes/items";
import { decide, type ApprovalStage, type Status } from "@/lib/requisicoes/lifecycle";
import { applyEntries, lastUndoable, receiptStatus, validateReceipt } from "@/lib/requisicoes/receipt";
import { loadMembership } from "@/services/requisicoes";
import { notifyRequisitionChange, type RequisitionChange } from "@/services/requisicoesNotify";
import type { ActionResult } from "@/app/(dashboard)/compras/requisicoes/actions";

// LogÃ­stica â€º Recebimento (fase E). Confere no servidor a sessÃ£o, a
// permissÃ£o "receber" na empresa da requisiÃ§Ã£o (carregada agora) e o status
// (lifecycle.decide, com o prÃ³ximo status calculado por receipt.ts a partir
// dos lanÃ§amentos). O UPDATE repete o status esperado; o lanÃ§amento, as
// linhas e o histÃ³rico entram na mesma transaÃ§Ã£o. Nada Ã© apagado: desfazer
// grava um estorno.

const PATHS = ["/logistica/recebimento", "/compras/fila", "/compras/requisicoes"];
const date = (iso: string) => new Date(`${iso}T00:00:00Z`);
const brDate = (iso: string) => iso.split("-").reverse().join("/");

async function load(companyId: string, userId: string, id: unknown) {
  if (typeof id !== "string" || !id) return null;
  const req = await prisma.requisition.findFirst({
    where: { id, companyId },
    select: {
      id: true, number: true, status: true, stage: true, requesterId: true, businessUnitId: true, departmentId: true,
      requesterIsManager: true, requesterIsDirector: true, estimatedTotalCents: true, approvedTotalCents: true, purchaseDate: true,
      businessUnit: { select: { buyerLimitCents: true, managerLimitCents: true } },
      items: { orderBy: { createdAt: "asc" }, select: { id: true, productCode: true, unit: true, quantityMilli: true, receiptLines: { select: { quantityMilli: true } } } },
      receipts: { select: { id: true, kind: true, reversesId: true, createdAt: true, lines: { select: { requisitionItemId: true, quantityMilli: true } } } },
    },
  });
  if (!req) return null;
  const member = await loadMembership(companyId, userId);
  const canReceive = member.units.some((u) => u.businessUnitId === req.businessUnitId && u.canReceive);
  const items = req.items.map((i) => ({ id: i.id, code: i.productCode, unit: i.unit, ordered: Number(i.quantityMilli), received: i.receiptLines.reduce((s, l) => s + Number(l.quantityMilli), 0) }));
  return { req, canReceive, items };
}

function ruleCheck(req: NonNullable<Awaited<ReturnType<typeof load>>>["req"], userId: string, canReceive: boolean, action: Parameters<typeof decide>[2]) {
  return decide(
    {
      status: req.status as Status, stage: req.stage as ApprovalStage | null, requesterId: req.requesterId,
      requesterRole: { isManager: req.requesterIsManager, isDirector: req.requesterIsDirector }, sectorHasManager: true,
      itemCount: req.items.length, estimatedTotal: Number(req.estimatedTotalCents),
      approvedTotal: req.approvedTotalCents == null ? null : Number(req.approvedTotalCents), anyReceived: true,
    },
    { userId, canCreate: false, isManager: false, isDirector: false, canBuy: false, canReceive },
    action,
    { today: todayIso(), limits: { buyer: Number(req.businessUnit.buyerLimitCents), manager: Number(req.businessUnit.managerLimitCents) } },
  );
}

type Loaded = NonNullable<Awaited<ReturnType<typeof load>>>["req"];
const notice = (req: Loaded, session: { companyId: string; userId: string }, to: Status): RequisitionChange => ({
  companyId: session.companyId, actorId: session.userId, requisitionId: req.id, number: req.number, businessUnitId: req.businessUnitId, departmentId: req.departmentId,
  requesterId: req.requesterId, from: req.status as Status, to, stage: null,
});

const finish = (id: string, message: string): ActionResult<string> => {
  for (const path of PATHS) revalidatePath(path);
  return { ok: true, id, message };
};
const changed = (error: unknown): ActionResult<string> =>
  error instanceof Error && error.message === "changed"
    ? { ok: false, message: "A requisiÃ§Ã£o mudou enquanto vocÃª trabalhava nela. Abra de novo e confira." }
    : { ok: false, message: "NÃ£o foi possÃ­vel registrar. Tente novamente." };

// ---- Registrar recebimento ----

export async function registerReceipt(input: { id: string; receivedOn: string; quantities: Record<string, string> }): Promise<ActionResult<string>> {
  const session = await requireSession();
  const loaded = await load(session.companyId, session.userId, input?.id);
  if (!loaded) return { ok: false, message: "RequisiÃ§Ã£o nÃ£o encontrada." };
  const { req, canReceive, items } = loaded;

  const quantities = input?.quantities && typeof input.quantities === "object"
    ? Object.fromEntries(Object.entries(input.quantities).map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 30) : ""]))
    : {};
  const check = validateReceipt(
    { receivedOn: typeof input?.receivedOn === "string" ? input.receivedOn.slice(0, 10) : "", quantities },
    items,
    { today: todayIso(), purchaseDate: req.purchaseDate ? req.purchaseDate.toISOString().slice(0, 10) : null },
  );
  if (!check.ok) {
    const errors: Record<string, string> = {};
    if (check.errors.receivedOn) errors.receivedOn = check.errors.receivedOn;
    for (const [id, message] of Object.entries(check.errors.quantities ?? {})) errors[`qty:${id}`] = message;
    return { ok: false, message: check.errors.form ?? "Confira os campos destacados.", errors };
  }
  const applied = applyEntries(items, check.entries);
  if ("error" in applied) return { ok: false, message: applied.error };
  const next = receiptStatus(applied.items);
  const decision = ruleCheck(req, session.userId, canReceive, { type: "RECEBER", next });
  if (!decision.ok) return { ok: false, message: decision.error };

  const code = new Map(items.map((i) => [i.id, `${i.code} (${i.unit})`]));
  const lines = check.entries.map((e) => `${code.get(e.itemId)}: ${formatQuantity(e.quantity)}`).join("; ");
  const over = applied.over.filter((id) => check.entries.some((e) => e.itemId === id)).map((id) => code.get(id)).join(", ");
  const message = `${decision.event} Chegada em ${brDate(check.receivedOn)}. ${lines}.${over ? ` Acima do pedido: ${over}.` : ""}`;

  try {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.requisition.updateMany({
        where: { id: req.id, companyId: session.companyId, status: req.status },
        data: { status: next, arrivalDate: next === "CONCLUIDA" ? date(check.receivedOn) : null, updatedAt: new Date() },
      });
      if (updated.count === 0) throw new Error("changed");
      await tx.requisitionReceipt.create({
        data: {
          requisitionId: req.id, companyId: session.companyId, kind: "RECEBIMENTO", receivedOn: date(check.receivedOn), actorId: session.userId,
          lines: { create: check.entries.map((e) => ({ requisitionItemId: e.itemId, companyId: session.companyId, quantityMilli: BigInt(e.quantity) })) },
        },
      });
      await tx.requisitionEvent.create({ data: { requisitionId: req.id, companyId: session.companyId, actorId: session.userId, fromStatus: req.status, toStatus: next, message } });
      await notifyRequisitionChange(tx, notice(req, session, next));
    });
  } catch (error) {
    return changed(error);
  }
  return finish(req.id, next === "CONCLUIDA" ? `${req.number ?? "RequisiÃ§Ã£o"} concluÃ­da: tudo chegou.` : "Recebimento registrado.");
}

// ---- Desfazer Ãºltimo recebimento (estorno com motivo) ----

export async function undoLastReceipt(input: { id: string; reason: string }): Promise<ActionResult<string>> {
  const session = await requireSession();
  const loaded = await load(session.companyId, session.userId, input?.id);
  if (!loaded) return { ok: false, message: "RequisiÃ§Ã£o nÃ£o encontrada." };
  const { req, canReceive, items } = loaded;
  const reason = typeof input?.reason === "string" ? input.reason.trim().slice(0, 500) : "";

  const target = lastUndoable(req.receipts.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })));
  if (!target) return { ok: false, message: "NÃ£o hÃ¡ recebimento para desfazer." };
  const back = new Map(target.lines.map((l) => [l.requisitionItemId, Number(l.quantityMilli)]));
  const next = receiptStatus(items.map((i) => ({ ...i, received: i.received - (back.get(i.id) ?? 0) })));
  const decision = ruleCheck(req, session.userId, canReceive, { type: "DESFAZER_RECEBIMENTO", reason, next });
  if (!decision.ok) return { ok: false, message: decision.error, errors: decision.error.startsWith("Informe o motivo") ? { reason: decision.error } : undefined };

  const code = new Map(items.map((i) => [i.id, `${i.code} (${i.unit})`]));
  const lines = target.lines.map((l) => `${code.get(l.requisitionItemId)}: ${formatQuantity(Number(l.quantityMilli))}`).join("; ");

  try {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.requisition.updateMany({
        where: { id: req.id, companyId: session.companyId, status: req.status },
        data: { status: next, arrivalDate: null, updatedAt: new Date() },
      });
      if (updated.count === 0) throw new Error("changed");
      await tx.requisitionReceipt.create({
        data: {
          requisitionId: req.id, companyId: session.companyId, kind: "ESTORNO", receivedOn: date(todayIso()), actorId: session.userId, reason, reversesId: target.id,
          lines: { create: target.lines.map((l) => ({ requisitionItemId: l.requisitionItemId, companyId: session.companyId, quantityMilli: -l.quantityMilli })) },
        },
      });
      await tx.requisitionEvent.create({ data: { requisitionId: req.id, companyId: session.companyId, actorId: session.userId, fromStatus: req.status, toStatus: next, message: `${decision.event} Estornado: ${lines}.` } });
      await notifyRequisitionChange(tx, notice(req, session, next));
    });
  } catch (error) {
    return changed(error);
  }
  return finish(req.id, "Ãšltimo recebimento desfeito.");
}
