"use client";

import { EmptyState } from "@/components/ui/EmptyState";
import { Alert } from "@/components/ui/redesign/Alert";
import { DataTable, type DataColumn } from "@/components/ui/redesign/DataTable";
import { FilterBar } from "@/components/ui/redesign/FilterBar";
import { ListPage } from "@/components/ui/redesign/ListPage";
import { StatusBadge } from "@/components/ui/redesign/StatusBadge";
import { useEditParam } from "@/components/requisicoes/setup/shared";
import { STATUS_TONES, brDate } from "@/lib/requisicoes/items";
import { STATUS_LABELS } from "@/lib/requisicoes/lifecycle";
import { RECEIPT_QUEUE_STATUSES, type ReceiverAction } from "@/lib/requisicoes/receipt";
import type { RequisitionDetail, RequisitionRow } from "@/services/requisicoes";
import { RequisitionEditor } from "./RequisitionEditor";
import { statusLabel } from "./RequisitionsList";

// Logística › Recebimento (fase E). Lista no padrão da casca (fechada até a
// lupa); a linha abre a ficha com a conferência por item.
export function ReceiptQueue({ rows, gate, receiver, today, detail, actions }: {
  rows: RequisitionRow[];
  gate: boolean;
  receiver: boolean;
  today: string;
  detail: RequisitionDetail | null;
  actions: ReceiverAction[];
}) {
  const { hrefFor, close } = useEditParam();

  const columns: DataColumn<RequisitionRow>[] = [
    { key: "number", label: "Número", width: "minmax(120px,0.9fr)", render: (r) => <span className="font-medium">{r.number}</span> },
    { key: "unit", label: "Empresa", width: "minmax(120px,1fr)", render: (r) => r.unitName },
    { key: "department", label: "Setor", width: "minmax(110px,0.9fr)", render: (r) => r.departmentName },
    { key: "requester", label: "Solicitante", width: "minmax(140px,1.1fr)", render: (r) => r.requesterName },
    { key: "items", label: "Itens", width: "64px", align: "end", render: (r) => r.itemCount },
    { key: "forecast", label: "Previsão", width: "110px", render: (r) => (r.forecastDate ? brDate(r.forecastDate) : "—") },
    { key: "status", label: "Situação", width: "minmax(170px,1.1fr)", render: (r) => <StatusBadge tone={STATUS_TONES[r.status]}>{statusLabel(r)}</StatusBadge> },
  ];

  const dialog = detail
    ? { title: `Requisição ${detail.number ?? ""}`.trim(), onClose: close, content: <RequisitionEditor key={detail.id} requisition={detail} editable={false} deletable={false} receiver={actions} today={today} /> }
    : undefined;

  return (
    <ListPage
      title="Recebimento"
      subtitle="Confira o que chegou de cada requisição comprada, nas empresas em que você recebe."
      label="Recebimento"
      gate={gate}
      dialog={dialog}
      notice={receiver ? undefined : (
        <Alert prefix="Você não recebe em nenhuma empresa:" role="status">
          quem recebe é marcado pelo administrador com “receber” em Parametrização › Empresas do grupo.
        </Alert>
      )}
      filters={
        <FilterBar
          gate
          title="Recebimento"
          searchPlaceholder="Número, produto, solicitante ou observação"
          display={{ key: "status", options: [{ value: "", label: "Todas" }, ...RECEIPT_QUEUE_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))] }}
          screen="recebimento"
        />
      }
    >
      {rows.length === 0 ? (
        <EmptyState variant="inline" title="Nada para receber" description="As requisições compradas das empresas em que você recebe aparecem aqui." />
      ) : (
        <DataTable label="Recebimento" columns={columns} rows={rows} rowKey={(r) => r.id} rowHref={(r) => hrefFor(r.id)} rowLabel={(r) => r.number ?? "Requisição"} linkColumn="number" minWidth={1000} />
      )}
    </ListPage>
  );
}
