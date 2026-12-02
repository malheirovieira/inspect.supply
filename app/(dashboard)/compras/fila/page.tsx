import type { Metadata } from "next";
import { requireSession } from "@/lib/session";
import { todayIso } from "@/lib/agenda/calendar";
import { gateValue, isGated } from "@/lib/list/gate";
import { viewScopes } from "@/lib/requisicoes/access";
import { QUEUE_STATUSES, buyerActionsFor } from "@/lib/requisicoes/purchase";
import { receiverActionsFor } from "@/lib/requisicoes/receipt";
import { getRequisition, listRequisitions, loadMembership, unitQueueWhere } from "@/services/requisicoes";
import { PurchaseQueue } from "@/components/requisicoes/PurchaseQueue";

export const metadata: Metadata = { title: "Fila de compras - Supply" };

// Compras › Fila de compras (fase D): Aguardando compra, Comprada, Recebida
// parcialmente e Cancelada, das empresas em que a pessoa tem "comprar".
// Lista fechada até a lupa; ?editar=<id> abre a ficha com as ações.
export default async function FilaComprasPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const session = await requireSession();
  const param = (key: string) => (typeof searchParams[key] === "string" ? (searchParams[key] as string) : "");
  const status = param("status");
  const q = param("q");
  const gate = isGated(true, status, [q]);

  const member = await loadMembership(session.companyId, session.userId);
  const scopes = viewScopes(session.userId, session.role, member);
  const buyUnits = member.units.filter((u) => u.canBuy).map((u) => u.businessUnitId);
  const chosen = gateValue(status);
  const statuses = chosen && (QUEUE_STATUSES as readonly string[]).includes(chosen) ? [chosen] : QUEUE_STATUSES;
  const rows = gate || buyUnits.length === 0 ? [] : await listRequisitions(session.companyId, scopes, { q }, 200, unitQueueWhere(session.companyId, buyUnits, statuses));

  const editing = param("editar");
  const detail = /^[0-9a-f-]{36}$/i.test(editing) ? await getRequisition(session.companyId, scopes, editing) : null;

  return (
    <PurchaseQueue
      rows={rows}
      gate={gate}
      buyer={buyUnits.length > 0}
      today={todayIso()}
      detail={detail}
      actions={detail ? buyerActionsFor(detail, member, detail.items.some((i) => i.receivedMilli > 0)) : []}
      receiver={detail ? receiverActionsFor(detail, member) : []}
    />
  );
}
