"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { todayIso } from "@/lib/agenda/calendar";
import { decide, managerApprover, type ApprovalStage, type Status } from "@/lib/requisicoes/lifecycle";
import { isDirectorIn } from "@/lib/requisicoes/access";
import { loadMembership } from "@/services/requisicoes";
import { notifyRequisitionChange } from "@/services/requisicoesNotify";
import type { ActionResult } from "@/app/(dashboard)/compras/requisicoes/actions";

// Compras › Aprovações (fase C): o gestor do setor aprova e a requisição segue para a
// Diretoria (diretor do setor), que libera para Compras (decisão de 04/12/2026). Confere
// no servidor a sessão, o papel da pessoa no setor da requisição (carregado
// agora do banco) e o status/etapa (lifecycle.decide); o UPDATE repete o
// status e a etapa esperados, para duas pessoas não decidirem ao mesmo tempo.

const PATHS = ["/compras/aprovacoes", "/compras/requisicoes"];

async function decideApproval(id: unknown, action: { type: "APROVAR" } | { type: "REPROVAR"; reason: string }): Promise<ActionResult<"reason">> {
  const session = await requireSession();
  if (typeof id !== "string" || !id) return { ok: false, message: "Requisição não encontrada." };
  const req = await prisma.requisition.findFirst({
    where: { id, companyId: session.companyId },
    select: {
      id: true, number: true, status: true, stage: true, requesterId: true, departmentId: true, businessUnitId: true,
      requesterIsManager: true, requesterIsDirector: true, estimatedTotalCents: true, approvedTotalCents: true, purchaseTotalCents: true,
      businessUnit: { select: { buyerLimitCents: true, managerLimitCents: true } },
      _count: { select: { items: true } },
      events: { select: { fromStatus: true, toStatus: true, actorId: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
  });
  if (!req) return { ok: false, message: "Requisição não encontrada." };

  const member = await loadMembership(session.companyId, session.userId);
  const inSector = member.departments.find((d) => d.departmentId === req.departmentId);
  const total = Number(req.estimatedTotalCents);
  const decision = decide(
    {
      status: req.status as Status, stage: req.stage as ApprovalStage | null, requesterId: req.requesterId,
      requesterRole: { isManager: req.requesterIsManager, isDirector: req.requesterIsDirector }, sectorHasManager: true,
      itemCount: req._count.items, estimatedTotal: total,
      approvedTotal: req.approvedTotalCents == null ? null : Number(req.approvedTotalCents), anyReceived: false,
      purchaseTotal: req.purchaseTotalCents == null ? null : Number(req.purchaseTotalCents),
      // Sempre duas pessoas: quem aprovou como gestor nesta rodada não decide pela Diretoria.
      managerApproverId: managerApprover(req.events),
    },
    { userId: session.userId, canCreate: false, isManager: inSector?.isManager ?? false, isDirector: isDirectorIn(member, req.businessUnitId), canBuy: false, canReceive: false },
    action,
    { today: todayIso(), limits: { buyer: Number(req.businessUnit.buyerLimitCents), manager: Number(req.businessUnit.managerLimitCents) } },
  );
  if (!decision.ok) {
    return { ok: false, message: decision.error, errors: action.type === "REPROVAR" && decision.error.startsWith("Informe o motivo") ? { reason: decision.error } : undefined };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.requisition.updateMany({
        where: { id: req.id, companyId: session.companyId, status: "EM_APROVACAO", stage: req.stage },
        data: decision.status === "EM_APROVACAO"
          // Gestor aprovou: segue para a Diretoria, ainda sem total aprovado.
          ? { stage: decision.stage, updatedAt: new Date() }
          : decision.status === "AGUARDANDO_COMPRA"
            // Liberada para Compras: o estimado vira o aprovado (teto da compra). Na nova
            // aprovação por compra acima do aprovado, vale o total da compra.
            ? { status: decision.status, stage: null, updatedAt: new Date(), approvedTotalCents: req.purchaseTotalCents ?? BigInt(total) }
            // Reprovada: volta ao solicitante sem aprovação nem dados de compra.
            : { status: decision.status, stage: null, updatedAt: new Date(), approvedTotalCents: null, purchaseTotalCents: null, purchaseDate: null, forecastDate: null },
      });
      if (updated.count === 0) throw new Error("changed");
      if (decision.status === "DEVOLVIDA") {
        await tx.requisitionItem.updateMany({ where: { requisitionId: req.id, companyId: session.companyId }, data: { purchaseUnitPriceCents: null } });
      }
      await tx.requisitionEvent.create({
        data: { requisitionId: req.id, companyId: session.companyId, actorId: session.userId, fromStatus: req.status, toStatus: decision.status, message: decision.event },
      });
      await notifyRequisitionChange(tx, {
        companyId: session.companyId, requisitionId: req.id, number: req.number, businessUnitId: req.businessUnitId, departmentId: req.departmentId,
        requesterId: req.requesterId, actorId: session.userId, from: req.status as Status, to: decision.status, stage: decision.stage,
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "changed") return { ok: false, message: "A requisição mudou enquanto você decidia. Abra de novo e confira." };
    return { ok: false, message: "Não foi possível registrar a decisão. Tente novamente." };
  }
  for (const path of PATHS) revalidatePath(path);
  const label = req.number ?? "A requisição";
  const message = decision.status === "EM_APROVACAO" ? `${label} aprovada e enviada para a Diretoria.`
    : decision.status === "AGUARDANDO_COMPRA" ? `${label} aprovada e liberada para Compras.`
    : `${label} reprovada e devolvida ao solicitante.`;
  return { ok: true, id: req.id, message };
}

export async function approveRequisition(input: { id: string }): Promise<ActionResult<"reason">> {
  return decideApproval(input?.id, { type: "APROVAR" });
}

export async function rejectRequisition(input: { id: string; reason: string }): Promise<ActionResult<"reason">> {
  const reason = typeof input?.reason === "string" ? input.reason.trim().slice(0, 500) : "";
  return decideApproval(input?.id, { type: "REPROVAR", reason });
}
