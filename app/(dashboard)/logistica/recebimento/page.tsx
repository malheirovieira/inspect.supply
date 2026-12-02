import type { Metadata } from "next";
import { requireSession } from "@/lib/session";
import { todayIso } from "@/lib/agenda/calendar";
import { gateValue, isGated } from "@/lib/list/gate";
import { viewScopes } from "@/lib/requisicoes/access";
import { RECEIPT_QUEUE_STATUSES, receiverActionsFor } from "@/lib/requisicoes/receipt";
import { getRequisition, listRequisitions, loadMembership, unitQueueWhere } from "@/services/requisicoes";
import { ReceiptQueue } from "@/components/requisicoes/ReceiptQueue";

export const metadata: Metadata = { title: "Recebimento - Supply" };

// Logística › Recebimento (fase E): Comprada, Recebida parcialmente e
// Concluída, das empresas em que a pessoa tem "receber". Lista fechada até a
// lupa; ?editar=<id> abre a ficha com Registrar recebimento e Desfazer.
export default async function RecebimentoPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const session = await requireSession();
  const param = (key: string) => (typeof searchParams[key] === "string" ? (searchParams[key] as string) : "");
  const status = param("status");
  const q = param("q");
  const gate = isGated(true, status, [q]);

  const member = await loadMembership(session.companyId, session.userId);
  const scopes = viewScopes(session.userId, session.role, member);
  const receiveUnits = member.units.filter((u) => u.canReceive).map((u) => u.businessUnitId);
  const chosen = gateValue(status);
  const statuses = chosen && (RECEIPT_QUEUE_STATUSES as readonly string[]).includes(chosen) ? [chosen] : RECEIPT_QUEUE_STATUSES;
  const rows = gate || receiveUnits.length === 0 ? [] : await listRequisitions(session.companyId, scopes, { q }, 200, unitQueueWhere(session.companyId, receiveUnits, statuses));

  const editing = param("editar");
  const detail = /^[0-9a-f-]{36}$/i.test(editing) ? await getRequisition(session.companyId, scopes, editing) : null;

  return (
    <ReceiptQueue
      rows={rows}
      gate={gate}
      receiver={receiveUnits.length > 0}
      today={todayIso()}
      detail={detail}
      actions={detail ? receiverActionsFor(detail, member) : []}
    />
  );
}
