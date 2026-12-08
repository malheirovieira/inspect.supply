import { parseMoney } from "./setup";
import type { Status } from "./lifecycle";
import type { StatusTone } from "@/components/ui/redesign/StatusBadge";

// Itens e cabeçalho da requisição (docs/docs/requisicoes-especificacao.md,
// seção 4). Puro — as MESMAS regras no formulário e na Server Action; testado
// em tests/unit/requisicoesItems.test.ts. Quantidade em milésimos (1,5 = 1500)
// e dinheiro em centavos.

export const MAX_DRAFTS = 3;
export const MAX_NOTES = 1000;
export const MIN_PRODUCT_SEARCH = 3;
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_BUCKET = "requisition-photos";

const MAX_QUANTITY_MILLI = 1_000_000_000_000; // 1 bilhão de unidades
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

// "1", "1,5", "1.5", "1.250,75" → milésimos. Até 3 casas; vazio, zero ou inválido: null.
export function parseQuantity(raw: string): number | null {
  const value = raw.replace(/\s/g, "");
  if (!value) return null;
  let normalized: string;
  if (value.includes(",")) {
    if (!/^\d{1,3}(\.\d{3})*,\d{1,3}$|^\d+,\d{1,3}$/.test(value)) return null;
    normalized = value.replace(/\./g, "").replace(",", ".");
  } else {
    if (!/^\d+(\.\d{1,3})?$/.test(value)) return null;
    normalized = value;
  }
  const milli = Math.round(Number(normalized) * 1000);
  return Number.isFinite(milli) && milli > 0 && milli <= MAX_QUANTITY_MILLI ? milli : null;
}

// 1500 → "1,5"; 2000 → "2".
export function formatQuantity(milli: number): string {
  return (milli / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

// Valor da linha: quantidade × valor unitário, arredondado ao centavo.
export function lineTotal(quantityMilli: number, unitPriceCents: number): number {
  return Math.round((quantityMilli * unitPriceCents) / 1000);
}

export function requisitionTotal(items: { quantityMilli: number; unitPriceCents: number }[]): number {
  return items.reduce((sum, item) => sum + lineTotal(item.quantityMilli, item.unitPriceCents), 0);
}

// ---- Item ----

export type ItemField = "product" | "quantity" | "unitPrice" | "needDate" | "equipment" | "brandModel" | "useLocation" | "useDescription" | "photo";
export type ItemData = {
  productId: string;
  quantityMilli: number;
  unitPriceCents: number;
  needDate: string; // AAAA-MM-DD
  equipment: string | null;
  brandModel: string;
  useLocation: string;
  useDescription: string;
};
export type ItemResult = { ok: true; data: ItemData } | { ok: false; errors: Partial<Record<ItemField, string>> };

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

// unit: a unidade do produto escolhido. "UN" só aceita número inteiro (regra
// herdada do sistema antigo: ninguém pede meia unidade).
export function validateItem(input: Record<string, unknown>, ctx: { today: string; unit: string | null }): ItemResult {
  const errors: Partial<Record<ItemField, string>> = {};
  const productId = text(input.productId);
  if (!productId || !ctx.unit) errors.product = "Escolha um produto da lista.";

  const quantity = parseQuantity(text(input.quantity));
  if (quantity === null) errors.quantity = "Informe uma quantidade maior que zero (até 3 casas decimais).";
  else if (ctx.unit?.toUpperCase() === "UN" && quantity % 1000 !== 0) errors.quantity = "Para a unidade UN, use um número inteiro.";

  const price = parseMoney(text(input.unitPrice));
  if (price === null || price <= 0) errors.unitPrice = "Informe o valor unitário estimado (ex.: 12,50).";

  const needDate = text(input.needDate);
  if (!isDate(needDate)) errors.needDate = "Informe a data de necessidade.";
  else if (needDate < ctx.today) errors.needDate = "A data de necessidade não pode ser no passado.";

  const equipment = text(input.equipment);
  if (equipment.length > 60) errors.equipment = "Use no máximo 60 caracteres.";
  const brandModel = text(input.brandModel);
  if (!brandModel || brandModel.length > 120) errors.brandModel = "Informe marca, modelo ou observação (até 120 caracteres).";
  const useLocation = text(input.useLocation);
  if (!useLocation || useLocation.length > 60) errors.useLocation = "Informe o local de uso (até 60 caracteres).";
  const useDescription = text(input.useDescription);
  if (!useDescription || useDescription.length > 160) errors.useDescription = "Descreva o uso do item (até 160 caracteres).";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { productId, quantityMilli: quantity!, unitPriceCents: price!, needDate, equipment: equipment || null, brandModel, useLocation, useDescription } };
}

export function validateNotes(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const value = text(raw);
  return value.length > MAX_NOTES ? { ok: false, error: `Use no máximo ${MAX_NOTES} caracteres.` } : { ok: true, value };
}

// Foto do item: tipo e tamanho informados (a assinatura dos bytes é conferida no servidor).
export function validatePhoto(file: { type: string; size: number }): string | null {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return "Use uma foto PNG, JPG ou WebP.";
  if (file.size === 0) return "O arquivo está vazio.";
  if (file.size > PHOTO_MAX_BYTES) return "A foto precisa ter até 5 MB.";
  return null;
}

// ---- Tela ----

export const STATUS_TONES: Record<Status, StatusTone> = {
  RASCUNHO: "neutral",
  DEVOLVIDA: "danger",
  EM_APROVACAO: "info",
  AGUARDANDO_COMPRA: "info",
  COMPRADA: "info",
  RECEBIDA_PARCIAL: "info",
  CONCLUIDA: "success",
  CANCELADA: "neutral",
  RECUSADA: "danger",
};

// Dia AAAA-MM-DD → DD/MM/AAAA.
export const brDate = (iso: string) => iso.split("-").reverse().join("/");
