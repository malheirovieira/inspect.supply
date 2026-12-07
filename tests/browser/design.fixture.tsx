// Moldura e telas reais do Supply, sem autenticação nem banco, para comparar
// com o design (docs/supply-design/). Usado por scripts/check-design-screens.cjs.
import React from "react";
import { createRoot } from "react-dom/client";
import { usePathname, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { NotificationsProvider } from "@/components/layout/NotificationsProvider";
import { AgendaView } from "@/components/agenda/AgendaView";
import { AssistantView } from "@/components/assistente/AssistantView";
import { SuppliersList } from "@/components/fornecedores/SuppliersList";
import { HomeBlank } from "@/components/inicio/HomeBlank";
import { NewsBoard } from "@/components/novidades/NewsBoard";
import { releaseNotes } from "@/lib/novidades/releaseNotes";
import { BusinessUnitsPanel } from "@/components/requisicoes/setup/BusinessUnitsPanel";
import { DepartmentsPanel } from "@/components/requisicoes/setup/DepartmentsPanel";
import { ProductsList } from "@/components/requisicoes/setup/ProductsList";
import { UsersPanel } from "@/components/configuracoes/UsersPanel";
import { RequisitionsList } from "@/components/requisicoes/RequisitionsList";
import { ApprovalsList } from "@/components/requisicoes/ApprovalsList";
import { PurchaseQueue } from "@/components/requisicoes/PurchaseQueue";
import { buyerActions } from "@/lib/requisicoes/purchase";
import { ReceiptQueue } from "@/components/requisicoes/ReceiptQueue";
import { receiverActionsFor } from "@/lib/requisicoes/receipt";
import type { RequisitionDetail, RequisitionRow } from "@/services/requisicoes";

// Dados de exemplo dos cadastros das Requisições (sem banco).
const users = [
  { id: "u1", name: "Ana Souza", email: "ana@exemplo.com" },
  { id: "u2", name: "Gil Ramos", email: "gil@exemplo.com" },
  { id: "u3", name: "Dora Lima", email: "dora@exemplo.com" },
];
const units = [
  { id: "eng", name: "Engebag", prefix: "ENG", cnpj: "11222333000181", active: true, buyerLimitCents: 50_000, managerLimitCents: 1_000_000, members: [{ userId: "u1", canRequest: true, canBuy: true, canReceive: true, isDirector: false }, { userId: "u3", canRequest: false, canBuy: false, canReceive: false, isDirector: true }] },
  { id: "bag", name: "Bag Cleaner", prefix: "BAG", cnpj: null, active: true, buyerLimitCents: 30_000, managerLimitCents: 500_000, members: [] },
];
const departments = [
  { id: "ti", name: "T.I.", active: true, businessUnitIds: ["eng", "bag"], members: [{ userId: "u1", canCreate: true, canViewSector: false, isManager: false }, { userId: "u2", canCreate: true, canViewSector: true, isManager: true }, { userId: "u3", canCreate: false, canViewSector: true, isManager: false }] },
  { id: "rh", name: "RH", active: false, businessUnitIds: ["eng"], members: [] },
];
const products = [
  { id: "p1", code: "PRD-001", description: "Parafuso sextavado M8 x 30", unit: "UN", category: "Fixação", referencePriceCents: 129, active: true, businessUnitIds: ["eng", "bag"] },
  { id: "p2", code: "SRV-010", description: "Manutenção preventiva de compressor", unit: "SV", category: "Serviços", referencePriceCents: 85_000, active: true, businessUnitIds: ["eng"] },
];

// Requisições de exemplo (fase B).
const reqOptions = [
  { unit: { id: "eng", name: "Engebag", prefix: "ENG", active: true }, departments: [{ id: "ti", name: "T.I.", active: true, businessUnitIds: ["eng", "bag"] }, { id: "man", name: "Manutenção", active: true, businessUnitIds: ["eng"] }] },
  { unit: { id: "bag", name: "Bag Cleaner", prefix: "BAG", active: true }, departments: [{ id: "ti", name: "T.I.", active: true, businessUnitIds: ["eng", "bag"] }] },
];
const reqBase = { unitName: "Engebag", unitPrefix: "ENG", departmentName: "T.I.", requesterName: "Pessoa de Teste", mine: true, stage: null, submittedAt: null, createdAt: "2026-11-04T12:00:00Z", forecastDate: null };
const reqRows: RequisitionRow[] = [
  { ...reqBase, id: "r1", number: null, status: "RASCUNHO", itemCount: 2, estimatedTotalCents: 85_258 },
  { ...reqBase, id: "r2", number: "ENG-0007/26", status: "DEVOLVIDA", itemCount: 1, estimatedTotalCents: 12_900, submittedAt: "2026-11-03T15:10:00Z" },
  { ...reqBase, id: "r3", number: "ENG-0006/26", status: "EM_APROVACAO", stage: "GESTOR", itemCount: 3, estimatedTotalCents: 640_000, submittedAt: "2026-11-02T11:00:00Z", requesterName: "Gil Ramos", mine: false },
  { ...reqBase, id: "r4", number: "BAG-0003/26", status: "AGUARDANDO_COMPRA", itemCount: 1, estimatedTotalCents: 25_800, unitName: "Bag Cleaner", unitPrefix: "BAG", submittedAt: "2026-10-30T09:00:00Z" },
  { ...reqBase, id: "r5", number: "ENG-0004/26", status: "COMPRADA", itemCount: 1, estimatedTotalCents: 25_800, submittedAt: "2026-10-28T09:00:00Z", forecastDate: "2026-11-10", requesterName: "Gil Ramos", mine: false },
  { ...reqBase, id: "r6", number: "ENG-0003/26", status: "RECEBIDA_PARCIAL", itemCount: 2, estimatedTotalCents: 110_800, submittedAt: "2026-10-26T09:00:00Z", forecastDate: "2026-11-09" },
];
const reqItems = [
  { id: "i1", productId: "p1", productCode: "PRD-001", productDescription: "Parafuso sextavado M8 x 30", unit: "UN", quantityMilli: 200_000, receivedMilli: 0, unitPriceCents: 129, purchaseUnitPriceCents: null as number | null, needDate: "2026-11-12", equipment: null, brandModel: "Ciser ou similar", useLocation: "Galpão 2", useDescription: "Fixação das proteções da linha 3", photoUrl: null },
  { id: "i2", productId: "p2", productCode: "SRV-010", productDescription: "Manutenção preventiva de compressor", unit: "SV", quantityMilli: 1000, receivedMilli: 0, unitPriceCents: 85_000, purchaseUnitPriceCents: null as number | null, needDate: "2026-11-20", equipment: "CMP-04", brandModel: "Schulz 40 pés", useLocation: "Casa de máquinas", useDescription: "Revisão semestral do compressor principal", photoUrl: "/logo-s.png" },
];
function reqDetail(id: string | null): RequisitionDetail | null {
  const row = reqRows.find((r) => r.id === id);
  if (!row) return null;
  const items = row.id === "r1" ? reqItems
    : row.id === "r5" ? [{ ...reqItems[0], purchaseUnitPriceCents: 118 }]
    : row.id === "r6" ? [{ ...reqItems[0], purchaseUnitPriceCents: 129, receivedMilli: 120_000 }, { ...reqItems[1], purchaseUnitPriceCents: 85_000 }]
    : reqItems.slice(0, 1);
  const purchase = row.status === "COMPRADA" || row.status === "RECEBIDA_PARCIAL"
    ? { approvedTotalCents: row.estimatedTotalCents, purchaseTotalCents: row.id === "r5" ? 23_600 : row.estimatedTotalCents, purchaseDate: "2026-11-03" }
    : { approvedTotalCents: row.status === "AGUARDANDO_COMPRA" ? row.estimatedTotalCents : null, purchaseTotalCents: null, purchaseDate: null };
  const events: RequisitionDetail["events"] = [{ id: "e1", actorName: "Pessoa de Teste", fromStatus: null, toStatus: "RASCUNHO", message: "Rascunho criado.", createdAt: "2026-11-03T14:00:00Z" }];
  if (row.status === "DEVOLVIDA") events.push(
    { id: "e2", actorName: "Pessoa de Teste", fromStatus: "RASCUNHO", toStatus: "EM_APROVACAO", message: "Enviada para o gestor. Total estimado: R$ 129,00.", createdAt: "2026-11-03T15:10:00Z" },
    { id: "e3", actorName: "Gil Ramos", fromStatus: "EM_APROVACAO", toStatus: "DEVOLVIDA", message: "Reprovada pelo gestor. Motivo: informe a medida exata do parafuso.", createdAt: "2026-11-04T09:30:00Z" },
  );
  return { ...row, ...purchase, arrivalDate: null, canUndoReceipt: row.status === "RECEBIDA_PARCIAL", managerApproverId: null, requesterId: row.mine ? "teste" : "u2", businessUnitId: "eng", departmentId: "ti", notes: "", items, events };
}

const embedded = window.parent !== window;

function Screen() {
  const path = usePathname();
  const search = useSearchParams();
  if (path === "/configuracoes" && search.get("aba") === "usuarios") return <UsersPanel users={[
    { id: "u1", name: "Ana Souza", email: "ana@exemplo.com", role: "ADMIN", active: true, mustChangePassword: false, lastAccessAt: "2026-11-04T13:20:00Z" },
    { id: "u2", name: "Gil Ramos", email: "gil@exemplo.com", role: "BUYER", active: true, mustChangePassword: true, lastAccessAt: null },
    { id: "u3", name: "Dora Lima", email: "dora@exemplo.com", role: "REQUESTER", active: false, mustChangePassword: false, lastAccessAt: "2026-10-01T10:00:00Z" },
  ]} units={units} departments={departments} currentUserId="u1" />;
  if (path === "/configuracoes" && search.get("aba") === "setores") return <DepartmentsPanel departments={departments} units={units} users={users} />;
  if (path === "/configuracoes") return <BusinessUnitsPanel units={units} users={users} />;
  if (path === "/estoque/produtos") return <ProductsList products={search.get("status") ? products : []} units={units} gate={!search.get("status")} canManage />;
  if (path === "/compras/requisicoes") {
    const detail = reqDetail(search.get("editar"));
    const editable = Boolean(detail?.mine && (detail.status === "RASCUNHO" || detail.status === "DEVOLVIDA"));
    // ?sem=1: pessoa sem permissão para pedir (aviso no topo).
    return <RequisitionsList rows={search.get("status") ? reqRows : []} gate={!search.get("status")} options={search.get("sem") ? [] : reqOptions} requesterName="Pessoa de Teste" today="2026-11-04" detail={detail} editable={editable} deletable={editable && detail?.status === "RASCUNHO"} approvable={detail?.status === "EM_APROVACAO"} buyer={[]} receiver={[]} />;
  }
  if (path === "/logistica/recebimento") {
    const detail = reqDetail(search.get("editar"));
    const queue = reqRows.filter((r) => ["COMPRADA", "RECEBIDA_PARCIAL"].includes(r.status));
    const member = { units: [{ businessUnitId: "eng", canRequest: false, canBuy: false, canReceive: true, isDirector: false }], departments: [] };
    return <ReceiptQueue rows={search.get("status") ? queue : []} gate={!search.get("status")} receiver today="2026-11-06" detail={detail} actions={detail ? receiverActionsFor(detail, member) : []} />;
  }
  if (path === "/compras/fila") {
    const detail = reqDetail(search.get("editar"));
    const queue = reqRows.filter((r) => ["AGUARDANDO_COMPRA", "COMPRADA"].includes(r.status));
    return <PurchaseQueue rows={search.get("status") ? queue : []} gate={!search.get("status")} buyer today="2026-11-04" detail={detail} actions={detail ? buyerActions(detail.status, false) : []} />;
  }
  if (path === "/compras/aprovacoes") {
    const detail = reqDetail(search.get("editar"));
    const queue = search.get("sem") ? [] : reqRows.filter((r) => r.status === "EM_APROVACAO");
    return <ApprovalsList rows={queue} approver={!search.get("sem")} today="2026-11-04" detail={detail} approvable={detail?.status === "EM_APROVACAO"} />;
  }
  if (path === "/novidades") return <NewsBoard notes={releaseNotes()} today="2026-10-30" management />;
  if (path === "/agenda") return <AgendaView today="2026-10-30" deliveries={[{ id: "r5", number: "ENG-0004/26", date: "2026-10-29", unitName: "Engebag" }]} />;
  if (path === "/assistente") return <AssistantView />;
  if (path === "/fornecedores") return <SuppliersList />;
  return <HomeBlank />;
}

const profile = { legalName: "Pessoa de Teste", displayName: "Pessoa de Teste", avatarUrl: null, email: "teste@exemplo.com", companyName: "Nome da empresa", roleLabel: "Administrador", planName: null, createdAtLabel: "30 de outubro de 2026" };

createRoot(document.getElementById("root")!).render(
  <div className="shell-font">
    <NotificationsProvider enabled={false}>
      <AppShell profile={profile} companyName="Nome da empresa" role="ADMIN" userId="teste" companyId="teste" embeddedTab={embedded} signedInAt="active">
        <Screen />
      </AppShell>
    </NotificationsProvider>
  </div>,
);
