import "server-only";
import type { Prisma } from "@prisma/client";
import { assertNotificationType } from "@/lib/notifications";
import { AUDIENCE_PATH, audiences, notificationText, type Audience } from "@/lib/requisicoes/notify";
import type { ApprovalStage, Status } from "@/lib/requisicoes/lifecycle";

// Avisos no sino das Requisições (fase F). Roda dentro da transação da
// mudança de status: aviso e histórico entram juntos. Só pessoas ativas;
// quem fez a ação não recebe aviso.

export type RequisitionChange = {
  companyId: string;
  requisitionId: string;
  number: string | null;
  businessUnitId: string;
  departmentId: string;
  requesterId: string;
  actorId: string;
  from: Status | null;
  to: Status;
  stage: ApprovalStage | null;
};

async function peopleFor(tx: Prisma.TransactionClient, change: RequisitionChange, audience: Audience): Promise<string[]> {
  const active = { active: true };
  switch (audience) {
    case "REQUESTER": return [change.requesterId];
    case "MANAGERS": {
      const rows = await tx.departmentMember.findMany({
        where: { companyId: change.companyId, departmentId: change.departmentId, user: active, isManager: true },
        select: { userId: true },
      });
      return rows.map((r) => r.userId);
    }
    // Diretoria, Compras e Recebimento valem para a empresa inteira.
    case "DIRECTORS":
    case "BUYERS":
    case "RECEIVERS": {
      const flag = audience === "DIRECTORS" ? { isDirector: true } : audience === "BUYERS" ? { canBuy: true } : { canReceive: true };
      const rows = await tx.businessUnitMember.findMany({
        where: { companyId: change.companyId, businessUnitId: change.businessUnitId, user: active, ...flag },
        select: { userId: true },
      });
      return rows.map((r) => r.userId);
    }
  }
}

export async function notifyRequisitionChange(tx: Prisma.TransactionClient, change: RequisitionChange): Promise<void> {
  const type = "REQUISITION_STATUS";
  assertNotificationType(type);
  const { title, message } = notificationText(change.number, change.to, change.stage, change.from === change.to);
  const links = new Map<string, string>();
  for (const audience of audiences(change.to, change.stage, change.from)) {
    for (const userId of await peopleFor(tx, change, audience)) {
      if (userId !== change.actorId && !links.has(userId)) links.set(userId, `${AUDIENCE_PATH[audience]}?editar=${change.requisitionId}`);
    }
  }
  if (links.size === 0) return;
  await tx.notification.createMany({
    data: [...links].map(([userId, link]) => ({ companyId: change.companyId, userId, type, title, message, link })),
  });
}
