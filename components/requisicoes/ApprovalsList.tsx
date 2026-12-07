"use client";

import { EmptyState } from "@/components/ui/EmptyState";
import { Alert } from "@/components/ui/redesign/Alert";
import { DataTable, type DataColumn } from "@/components/ui/redesign/DataTable";
import { ListPage } from "@/components/ui/redesign/ListPage";
import { StatusBadge } from "@/components/ui/redesign/StatusBadge";
import { useEditParam } from "@/components/requisicoes/setup/shared";
import { formatMoney } from "@/lib/requisicoes/setup";
import { STATUS_TONES } from "@/lib/requisicoes/items";
import type { RequisitionDetail, RequisitionRow } from "@/services/requisicoes";
import { RequisitionEditor } from "./RequisitionEditor";
import { statusLabel } from "./RequisitionsList";

const dateFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });

// Compras › Aprovações (fase C). Clicar na linha abre a ficha (itens, fotos e
// histórico) com Aprovar e Reprovar no rodapé: quem aprova vê o pedido antes.
export function ApprovalsList({ rows, approver, today, detail, approvable }: {
  rows: RequisitionRow[];
  approver: boolean;
  today: string;
  detail: RequisitionDetail | null;
  approvable: boolean;
}) {
  const { hrefFor, close } = useEditParam();

  const columns: DataColumn<RequisitionRow>[] = [
    { key: "number", label: "Número", width: "minmax(120px,0.9fr)", render: (r) => <span className="font-medium">{r.number}</span> },
    { key: "unit", label: "Empresa", width: "minmax(120px,1fr)", render: (r) => r.unitName },
    { key: "department", label: "Setor", width: "minmax(120px,1fr)", render: (r) => r.departmentName },
    { key: "requester", label: "Solicitante", width: "minmax(150px,1.2fr)", render: (r) => r.requesterName },
    { key: "items", label: "Itens", width: "70px", align: "end", render: (r) => r.itemCount },
    { key: "total", label: "Total estimado", width: "minmax(130px,1fr)", align: "end", render: (r) => formatMoney(r.estimatedTotalCents, true) },
    { key: "date", label: "Enviada em", width: "110px", render: (r) => dateFmt.format(new Date(r.submittedAt ?? r.createdAt)) },
    { key: "status", label: "Etapa", width: "minmax(170px,1.2fr)", render: (r) => <StatusBadge tone={STATUS_TONES[r.status]}>{statusLabel(r)}</StatusBadge> },
  ];

  const dialog = detail
    ? { title: `Requisição ${detail.number ?? ""}`.trim(), onClose: close, content: <RequisitionEditor key={detail.id} requisition={detail} editable={false} deletable={false} approvable={approvable} today={today} /> }
    : undefined;

  const count = rows.length;
  return (
    <ListPage
      title="Aprovações"
      subtitle={approver ? (count === 0 ? "Nada aguardando a sua aprovação." : `${count} ${count === 1 ? "requisição aguarda" : "requisições aguardam"} a sua aprovação.`) : "Requisições que aguardam a sua aprovação como gestor do setor ou Diretoria."}
      label="Aprovações"
      dialog={dialog}
      notice={approver ? undefined : (
        <Alert prefix="Você não aprova em nenhum setor:" role="status">
          quem aprova é o gestor do setor (Parametrização › Setores e permissões) e depois a Diretoria da empresa (Parametrização › Empresas do grupo).
        </Alert>
      )}
    >
      {count === 0 ? (
        <EmptyState variant="inline" title="Nenhuma requisição para aprovar" description="Quando alguém do seu setor enviar uma requisição na sua faixa de aprovação, ela aparece aqui." />
      ) : (
        <DataTable label="Requisições para aprovar" columns={columns} rows={rows} rowKey={(r) => r.id} rowHref={(r) => hrefFor(r.id)} rowLabel={(r) => r.number ?? "Requisição"} linkColumn="number" minWidth={1080} />
      )}
    </ListPage>
  );
}
