// Recebimento por item (docs/docs/requisicoes-especificacao.md, seção 7).
// Puro — testado em tests/unit/requisicoesReceipt.test.ts. Cada chegada é um
// lançamento; o recebido do item é a soma dos lançamentos (estorno = lançamento
// negativo). Quantidades em milésimos (inteiros), para não somar decimais.

import { parseQuantity } from "./items";
import type { Status } from "./lifecycle";
import type { Membership } from "./access";

export type ReceiptItem = { id: string; ordered: number; received: number };
export type ReceiptStatus = "COMPRADA" | "RECEBIDA_PARCIAL" | "CONCLUIDA";

// Concluída só quando TODO item recebeu ao menos o pedido (e não pela soma
// geral, como no PHP); com algum recebido, parcial; sem nada, comprada.
export function receiptStatus(items: readonly ReceiptItem[]): ReceiptStatus {
  if (items.length > 0 && items.every((item) => item.received >= item.ordered)) return "CONCLUIDA";
  return items.some((item) => item.received > 0) ? "RECEBIDA_PARCIAL" : "COMPRADA";
}

export type ReceiptEntry = { itemId: string; quantity: number };

// Aplica os lançamentos e devolve os itens atualizados e os que passaram do
// pedido (aceito, com aviso na tela e no histórico).
export function applyEntries(items: readonly ReceiptItem[], entries: readonly ReceiptEntry[]): { items: ReceiptItem[]; over: string[] } | { error: string } {
  const byId = new Map(items.map((item) => [item.id, { ...item }]));
  for (const entry of entries) {
    const item = byId.get(entry.itemId);
    if (!item) return { error: "Item não pertence a esta requisição." };
    if (!Number.isInteger(entry.quantity) || entry.quantity <= 0) return { error: "A quantidade recebida precisa ser maior que zero." };
    item.received += entry.quantity;
  }
  if (entries.length === 0) return { error: "Informe a quantidade recebida de ao menos um item." };
  const next = items.map((item) => byId.get(item.id)!);
  return { items: next, over: next.filter((item) => item.received > item.ordered).map((item) => item.id) };
}

// Formulário de recebimento (fase E): uma data de chegada (entre a compra e
// hoje) e a quantidade de cada item que chegou; item em branco não entra.
// Unidade "UN" só aceita inteiro, como no pedido.
export type ReceiptInput = { receivedOn: string; quantities: Record<string, string> };
export type ReceiptErrors = { receivedOn?: string; quantities?: Record<string, string>; form?: string };

export function validateReceipt(
  input: ReceiptInput,
  items: readonly { id: string; unit: string }[],
  ctx: { today: string; purchaseDate: string | null },
): { ok: true; receivedOn: string; entries: ReceiptEntry[] } | { ok: false; errors: ReceiptErrors } {
  const errors: ReceiptErrors = {};
  const date = input.receivedOn;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || date > ctx.today) errors.receivedOn = "Informe a data da chegada (hoje ou antes).";
  else if (ctx.purchaseDate && date < ctx.purchaseDate) errors.receivedOn = "A chegada não pode ser antes da compra.";

  const entries: ReceiptEntry[] = [];
  const quantities: Record<string, string> = {};
  for (const item of items) {
    const raw = (input.quantities[item.id] ?? "").trim();
    if (!raw) continue;
    const milli = parseQuantity(raw);
    if (milli == null) quantities[item.id] = "Quantidade inválida.";
    else if (item.unit.toUpperCase() === "UN" && milli % 1000 !== 0) quantities[item.id] = "Unidade UN aceita só número inteiro.";
    else entries.push({ itemId: item.id, quantity: milli });
  }
  if (Object.keys(quantities).length > 0) errors.quantities = quantities;
  else if (entries.length === 0) errors.form = "Informe a quantidade recebida de ao menos um item.";
  if (errors.receivedOn || errors.quantities || errors.form) return { ok: false, errors };
  return { ok: true, receivedOn: date, entries };
}

// "Desfazer último recebimento": o recebimento mais recente que ainda não foi
// estornado (null = nada a desfazer).
export function lastUndoable<T extends { id: string; kind: string; reversesId: string | null; createdAt: string }>(receipts: readonly T[]): T | null {
  const reversed = new Set(receipts.filter((r) => r.kind === "ESTORNO").map((r) => r.reversesId));
  const open = receipts.filter((r) => r.kind === "RECEBIMENTO" && !reversed.has(r.id));
  return open.reduce<T | null>((last, r) => (!last || r.createdAt > last.createdAt ? r : last), null);
}

// Botões do recebedor (quem tem "receber" na empresa da requisição).
export type ReceiverAction = "RECEBER" | "DESFAZER";
export const RECEIVER_ACTION_LABELS: Record<ReceiverAction, string> = { RECEBER: "Registrar recebimento", DESFAZER: "Desfazer último recebimento" };
export const RECEIPT_QUEUE_STATUSES: readonly Status[] = ["COMPRADA", "RECEBIDA_PARCIAL", "CONCLUIDA"];

export function receiverActionsFor(req: { status: Status; businessUnitId: string; canUndoReceipt: boolean }, member: Membership): ReceiverAction[] {
  if (!member.units.some((u) => u.businessUnitId === req.businessUnitId && u.canReceive)) return [];
  const actions: ReceiverAction[] = [];
  if (req.status === "COMPRADA" || req.status === "RECEBIDA_PARCIAL") actions.push("RECEBER");
  if ((req.status === "RECEBIDA_PARCIAL" || req.status === "CONCLUIDA") && req.canUndoReceipt) actions.push("DESFAZER");
  return actions;
}

// "Receber tudo": o que falta de cada item.
export function remainingEntries(items: readonly ReceiptItem[]): ReceiptEntry[] {
  return items.filter((item) => item.received < item.ordered).map((item) => ({ itemId: item.id, quantity: item.ordered - item.received }));
}
