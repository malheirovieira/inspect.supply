import type { Metadata } from "next";
import { Suspense } from "react";
import { requireSession } from "@/lib/session";
import { AgendaView } from "@/components/agenda/AgendaView";
import { todayIso } from "@/lib/agenda/calendar";
import { viewScopes } from "@/lib/requisicoes/access";
import { listDeliveryForecasts, loadMembership } from "@/services/requisicoes";

export const metadata: Metadata = { title: "Agenda - Supply" };

// Agenda: compromissos de exemplo e, de verdade, as previsões de chegada das
// requisições compradas que a pessoa pode ver (fase F).
export default async function AgendaPage() {
  const session = await requireSession();
  const today = todayIso();
  const member = await loadMembership(session.companyId, session.userId);
  const deliveries = await listDeliveryForecasts(session.companyId, viewScopes(session.userId, session.role, member), today);
  return (
    <Suspense>
      <AgendaView today={today} deliveries={deliveries} />
    </Suspense>
  );
}
