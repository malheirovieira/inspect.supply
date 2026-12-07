import type { Metadata } from "next";
import { requireSession } from "@/lib/session";
import { todayIso } from "@/lib/agenda/calendar";
import { approvalScopes, awaitsMyApproval, viewScopes } from "@/lib/requisicoes/access";
import { approvalWhere, getRequisition, listRequisitions, loadMembership, withoutOwnManagerApprovals } from "@/services/requisicoes";
import { ApprovalsList } from "@/components/requisicoes/ApprovalsList";

export const metadata: Metadata = { title: "Aprovações - Supply" };

// Compras › Aprovações (fase C): o que aguarda a etapa da pessoa (gestor do setor ou
// Diretoria da empresa), sem os próprios pedidos nem, na Diretoria, o que ela aprovou como gestor. É uma fila curta, então abre
// carregada (sem a lupa). ?editar=<id> abre a ficha com Aprovar e Reprovar.
export default async function AprovacoesPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const session = await requireSession();
  const member = await loadMembership(session.companyId, session.userId);
  const scopes = viewScopes(session.userId, session.role, member);
  const approval = approvalScopes(member);
  const approver = approval.GESTOR.length > 0 || approval.DIRETOR.length > 0;
  const rows = approver
    ? await withoutOwnManagerApprovals(session.companyId, session.userId, await listRequisitions(session.companyId, scopes, {}, 200, approvalWhere(session.companyId, session.userId, approval)))
    : [];

  const editing = typeof searchParams.editar === "string" ? searchParams.editar : "";
  const detail = /^[0-9a-f-]{36}$/i.test(editing) ? await getRequisition(session.companyId, scopes, editing) : null;

  return (
    <ApprovalsList
      rows={rows}
      approver={approver}
      today={todayIso()}
      detail={detail}
      approvable={detail ? awaitsMyApproval(detail, session.userId, member) : false}
    />
  );
}
