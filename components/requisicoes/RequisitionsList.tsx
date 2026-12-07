"use client";

import { PlusIcon } from "@/components/layout/shellIcons";
import { EmptyState } from "@/components/ui/EmptyState";
import { DataTable, type DataColumn } from "@/components/ui/redesign/DataTable";
import { FilterBar } from "@/components/ui/redesign/FilterBar";
import { ListPage } from "@/components/ui/redesign/ListPage";
import { Alert } from "@/components/ui/redesign/Alert";
import { StatusBadge } from "@/components/ui/redesign/StatusBadge";
import { NEW_RECORD, useEditParam } from "@/components/requisicoes/setup/shared";
import { formatMoney } from "@/lib/requisicoes/setup";
import { STATUS_TONES } from "@/lib/requisicoes/items";
import { STATUSES, STATUS_LABELS } from "@/lib/requisicoes/lifecycle";
import type { RequestOption } from "@/lib/requisicoes/access";
import type { BuyerAction } from "@/lib/requisicoes/purchase";
import type { ReceiverAction } from "@/lib/requisicoes/receipt";
import type { RequisitionDetail, RequisitionRow } from "@/services/requisicoes";
import { NewRequisitionForm } from "./NewRequisitionForm";
import { RequisitionEditor } from "./RequisitionEditor";

const dateFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });

export function statusLabel(row: Pick<RequisitionRow, "status" | "stage">): string {
  if (row.status === "EM_APROVACAO" && row.stage) return `Em aprovação (${row.stage === "GESTOR" ? "gestor" : "Diretoria"})`;
  return STATUS_LABELS[row.status];
}

// Compras › Requisições (fase B, lado de quem pede). Lista no padrão da casca
// (fechada até a lupa); "Nova requisição" e a ficha abrem em janela.
export function RequisitionsList({ rows, gate, options, requesterName, today, detail, editable, deletable, approvable, buyer, receiver }: {
  rows: RequisitionRow[];
  gate: boolean;
  options: RequestOption[];
  requesterName: string;
  today: string;
  detail: RequisitionDetail | null;
  editable: boolean;
  deletable: boolean;
  approvable: boolean;
  buyer: BuyerAction[];
  receiver: ReceiverAction[];
}) {
  const { editing, hrefFor, open, close } = useEditParam();
  const creating = editing === NEW_RECORD;
  const canCreate = options.length > 0;

  const columns: DataColumn<RequisitionRow>[] = [
    { key: "number", label: "Número", width: "minmax(120px,0.9fr)", render: (r) => <span className="font-medium">{r.number ?? "Rascunho"}</span> },
    { key: "unit", label: "Empresa", width: "minmax(120px,1fr)", render: (r) => r.unitName },
    { key: "department", label: "Setor", width: "minmax(120px,1fr)", render: (r) => r.departmentName },
    { key: "requester", label: "Solicitante", width: "minmax(150px,1.2fr)", render: (r) => <>{r.requesterName}{r.mine && <span className="supply-you"> (você)</span>}</> },
    { key: "items", label: "Itens", width: "70px", align: "end", render: (r) => r.itemCount },
    { key: "total", label: "Total estimado", width: "minmax(130px,1fr)", align: "end", render: (r) => formatMoney(r.estimatedTotalCents, true) },
    { key: "date", label: "Data", width: "110px", render: (r) => dateFmt.format(new Date(r.submittedAt ?? r.createdAt)) },
    { key: "status", label: "Situação", width: "minmax(170px,1.2fr)", render: (r) => <StatusBadge tone={STATUS_TONES[r.status]}>{statusLabel(r)}</StatusBadge> },
  ];

  const dialog = creating && canCreate
    ? { title: "Nova requisição", onClose: close, content: <NewRequisitionForm options={options} requesterName={requesterName} /> }
    : detail
      ? { title: detail.number ? `Requisição ${detail.number}` : "Requisição (rascunho)", onClose: close, content: <RequisitionEditor key={detail.id} requisition={detail} editable={editable} deletable={deletable} approvable={approvable} buyer={buyer} receiver={receiver} today={today} /> }
      : undefined;

  return (
    <ListPage
      title="Requisições"
      subtitle="Peça os itens que o seu setor precisa e acompanhe cada requisição até a chegada."
      label="Requisições"
      gate={gate}
      actions={
        <button type="button" className="shell-btn shell-btn--primary supply-btn" onClick={() => open(NEW_RECORD)} disabled={!canCreate} title={canCreate ? undefined : "Você ainda não tem permissão para pedir em nenhuma empresa e setor. Fale com o administrador."} data-new-record>
          <PlusIcon size={14} strokeWidth={2} />Nova requisição
        </button>
      }
      filters={
        <FilterBar
          gate
          title="Requisições"
          searchPlaceholder="Número, produto, solicitante ou observação"
          display={{ key: "status", options: [{ value: "", label: "Todas" }, ...STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))] }}
          screen="requisicoes"
        />
      }
      dialog={dialog}
      notice={canCreate ? undefined : (
        <Alert prefix="Sem permissão para pedir:" role="status">
          você ainda não está liberado em nenhuma empresa e setor. Peça ao administrador para marcar você com “pedir” em Parametrização › Empresas do grupo e com “criar” em Setores e permissões (num setor ligado a essa empresa).
        </Alert>
      )}
    >
      {rows.length === 0 ? (
        <EmptyState variant="inline" title="Nenhuma requisição encontrada" description={canCreate ? "Clique em Nova requisição para pedir o que o seu setor precisa." : "As requisições que você pode acompanhar aparecem aqui."} />
      ) : (
        <DataTable label="Requisições" columns={columns} rows={rows} rowKey={(r) => r.id} rowHref={(r) => hrefFor(r.id)} rowLabel={(r) => r.number ?? "Rascunho"} linkColumn="number" minWidth={1080} />
      )}
    </ListPage>
  );
}
