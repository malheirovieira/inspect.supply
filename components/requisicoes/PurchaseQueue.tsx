"use client";

import { EmptyState } from "@/components/ui/EmptyState";
import { Alert } from "@/components/ui/redesign/Alert";
import { DataTable, type DataColumn } from "@/components/ui/redesign/DataTable";
import { FilterBar } from "@/components/ui/redesign/FilterBar";
import { ListPage } from "@/components/ui/redesign/ListPage";
import { StatusBadge } from "@/components/ui/redesign/StatusBadge";
import { useEditParam } from "@/components/requisicoes/setup/shared";
import { formatMoney } from "@/lib/requisicoes/setup";
import { STATUS_TONES, brDate } from "@/lib/requisicoes/items";
import { STATUS_LABELS } from "@/lib/requisicoes/lifecycle";
import { QUEUE_STATUSES, type BuyerAction } from "@/lib/requisicoes/purchase";
import type { ReceiverAction } from "@/lib/requisicoes/receipt";
import type { RequisitionDetail, RequisitionRow } from "@/services/requisicoes";
import { RequisitionEditor } from "./RequisitionEditor";
import { statusLabel } from "./RequisitionsList";

const dateFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });

// Compras › Fila de compras (fase D). Lista no padrão da casca (fechada até a
// lupa); a linha abre a ficha com Registrar compra, Devolver, Cancelar,
// Alterar previsão ou Reabrir, conforme o status.
export function PurchaseQueue({ rows, gate, buyer, today, detail, actions, receiver = [] }: {
  rows: RequisitionRow[];
  gate: boolean;
  buyer: boolean;
  today: string;
  detail: RequisitionDetail | null;
  actions: BuyerAction[];
  receiver?: ReceiverAction[];
}) {
  const { hrefFor, close } = useEditParam();

  const columns: DataColumn<RequisitionRow>[] = [
    { key: "number", label: "Número", width: "minmax(120px,0.9fr)", render: (r) => <span className="font-medium">{r.number}</span> },
    { key: "unit", label: "Empresa", width: "minmax(120px,1fr)", render: (r) => r.unitName },
    { key: "department", label: "Setor", width: "minmax(110px,0.9fr)", render: (r) => r.departmentName },
    { key: "requester", label: "Solicitante", width: "minmax(140px,1.1fr)", render: (r) => r.requesterName },
    { key: "items", label: "Itens", width: "64px", align: "end", render: (r) => r.itemCount },
    { key: "total", label: "Total estimado", width: "minmax(120px,1fr)", align: "end", render: (r) => formatMoney(r.estimatedTotalCents, true) },
    { key: "date", label: "Enviada em", width: "110px", render: (r) => dateFmt.format(new Date(r.submittedAt ?? r.createdAt)) },
    { key: "forecast", label: "Previsão", width: "100px", render: (r) => (r.forecastDate ? brDate(r.forecastDate) : "—") },
    { key: "status", label: "Situação", width: "minmax(160px,1.1fr)", render: (r) => <StatusBadge tone={STATUS_TONES[r.status]}>{statusLabel(r)}</StatusBadge> },
  ];

  const dialog = detail
    ? { title: `Requisição ${detail.number ?? ""}`.trim(), onClose: close, content: <RequisitionEditor key={detail.id} requisition={detail} editable={false} deletable={false} buyer={actions} receiver={receiver} today={today} /> }
    : undefined;

  return (
    <ListPage
      title="Fila de compras"
      subtitle="Requisições aprovadas para comprar e as compradas aguardando chegada, nas empresas em que você compra."
      label="Fila de compras"
      gate={gate}
      dialog={dialog}
      notice={buyer ? undefined : (
        <Alert prefix="Você não compra em nenhuma empresa:" role="status">
          quem compra é marcado pelo administrador com “comprar” em Parametrização › Empresas do grupo.
        </Alert>
      )}
      filters={
        <FilterBar
          gate
          title="Fila de compras"
          searchPlaceholder="Número, produto, solicitante ou observação"
          display={{ key: "status", options: [{ value: "", label: "Toda a fila" }, ...QUEUE_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))] }}
          screen="fila-compras"
        />
      }
    >
      {rows.length === 0 ? (
        <EmptyState variant="inline" title="Nada na fila" description="As requisições aprovadas das empresas em que você compra aparecem aqui." />
      ) : (
        <DataTable label="Fila de compras" columns={columns} rows={rows} rowKey={(r) => r.id} rowHref={(r) => hrefFor(r.id)} rowLabel={(r) => r.number ?? "Requisição"} linkColumn="number" minWidth={1180} />
      )}
    </ListPage>
  );
}
