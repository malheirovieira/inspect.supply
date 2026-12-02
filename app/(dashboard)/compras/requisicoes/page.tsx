import type { Metadata } from "next";
import { requireSession } from "@/lib/session";
import { todayIso } from "@/lib/agenda/calendar";
import { isGated } from "@/lib/list/gate";
import { awaitsMyApproval, requestOptions, viewScopes } from "@/lib/requisicoes/access";
import { canEdit, canDelete, STATUSES, type Status } from "@/lib/requisicoes/lifecycle";
import { buyerActionsFor } from "@/lib/requisicoes/purchase";
import { receiverActionsFor } from "@/lib/requisicoes/receipt";
import { getRequisition, listRequisitions, loadMembership, loadStructure } from "@/services/requisicoes";
import { RequisitionsList } from "@/components/requisicoes/RequisitionsList";

export const metadata: Metadata = { title: "Requisições - Supply" };

// Compras › Requisições: as minhas e as que posso ver (setor, Compras,
// Administrador). Lista fechada até a lupa; ?editar=novo abre "Nova
// requisição" e ?editar=<id> abre a ficha, mesmo com a lista fechada.
export default async function RequisicoesPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const session = await requireSession();
  const param = (key: string) => (typeof searchParams[key] === "string" ? (searchParams[key] as string) : "");
  const status = param("status");
  const q = param("q");
  const gate = isGated(true, status, [q]);

  const [member, structure] = await Promise.all([loadMembership(session.companyId, session.userId), loadStructure(session.companyId)]);
  const scopes = viewScopes(session.userId, session.role, member);
  const statusFilter = (STATUSES as readonly string[]).includes(status) ? status : undefined;
  const rows = gate ? [] : await listRequisitions(session.companyId, scopes, { q, status: statusFilter });

  const editing = param("editar");
  const detail = /^[0-9a-f-]{36}$/i.test(editing) ? await getRequisition(session.companyId, scopes, editing) : null;
  const who = { userId: session.userId };

  return (
    <RequisitionsList
      rows={rows}
      gate={gate}
      options={requestOptions(member, structure.units, structure.departments)}
      requesterName={session.displayName}
      today={todayIso()}
      detail={detail}
      editable={detail ? canEdit({ status: detail.status as Status, requesterId: detail.requesterId }, who) : false}
      deletable={detail ? canDelete({ status: detail.status as Status, requesterId: detail.requesterId }, who) : false}
      approvable={detail ? awaitsMyApproval(detail, session.userId, member) : false}
      buyer={detail ? buyerActionsFor(detail, member, detail.items.some((i) => i.receivedMilli > 0)) : []}
      receiver={detail ? receiverActionsFor(detail, member) : []}
    />
  );
}
