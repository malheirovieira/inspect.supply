import { requisitionTotal } from "./items";
import { parseMoney } from "./setup";
import type { Status } from "./lifecycle";
import type { Membership } from "./access";

// Fila de compras (fase D, especificação seção 5). Puro — testado em
// tests/unit/requisicoesPurchase.test.ts. A transição de status continua em
// lifecycle.decide; aqui ficam os dados da compra e os botões de cada status.

export type BuyerAction = "COMPRAR" | "DEVOLVER" | "CANCELAR" | "ALTERAR_PREVISAO" | "REABRIR";

export const BUYER_ACTION_LABELS: Record<BuyerAction, string> = {
  COMPRAR: "Registrar compra",
  DEVOLVER: "Devolver ao solicitante",
  CANCELAR: "Cancelar requisição",
  ALTERAR_PREVISAO: "Alterar previsão",
  REABRIR: "Reabrir",
};

// O que o comprador pode fazer em cada status (a regra final é do decide).
// Comprada só reabre se nada foi recebido; parcial nunca reabre.
export function buyerActions(status: Status, anyReceived: boolean): BuyerAction[] {
  switch (status) {
    case "AGUARDANDO_COMPRA": return ["COMPRAR", "DEVOLVER", "CANCELAR"];
    case "EM_APROVACAO": return ["CANCELAR"];
    case "COMPRADA": return anyReceived ? ["ALTERAR_PREVISAO"] : ["ALTERAR_PREVISAO", "REABRIR"];
    case "RECEBIDA_PARCIAL": return ["ALTERAR_PREVISAO"];
    case "CANCELADA": return ["REABRIR"];
    default: return [];
  }
}

// Botões para quem tem "comprar" na empresa da requisição; os demais, nenhum.
export function buyerActionsFor(req: { status: Status; businessUnitId: string }, member: Membership, anyReceived = false): BuyerAction[] {
  return member.units.some((u) => u.businessUnitId === req.businessUnitId && u.canBuy) ? buyerActions(req.status, anyReceived) : [];
}

// Status que aparecem na Fila de compras.
export const QUEUE_STATUSES: readonly Status[] = ["AGUARDANDO_COMPRA", "COMPRADA", "RECEBIDA_PARCIAL", "CANCELADA"];

export type PurchaseInput = { purchaseDate: string; forecastDate: string; prices: Record<string, string> };
export type PurchaseErrors = { purchaseDate?: string; forecastDate?: string; prices?: Record<string, string> };
export type PurchaseData = { purchaseDate: string; forecastDate: string; prices: Record<string, number>; total: number };

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

// Data da compra (hoje ou antes), previsão (hoje ou depois) e o valor
// unitário da compra de TODO item da requisição. O total sai dos itens.
export function validatePurchase(input: PurchaseInput, items: { id: string; quantityMilli: number }[], today: string): { ok: true; data: PurchaseData } | { ok: false; errors: PurchaseErrors } {
  const errors: PurchaseErrors = {};
  if (!isDate(input.purchaseDate) || input.purchaseDate > today) errors.purchaseDate = "Informe a data da compra (hoje ou antes).";
  if (!isDate(input.forecastDate) || input.forecastDate < today) errors.forecastDate = "A previsão de chegada não pode ser no passado.";
  else if (!errors.purchaseDate && input.forecastDate < input.purchaseDate) errors.forecastDate = "A previsão não pode ser antes da compra.";

  const prices: Record<string, number> = {};
  const priceErrors: Record<string, string> = {};
  for (const item of items) {
    const cents = parseMoney(input.prices[item.id] ?? "");
    if (cents == null || cents <= 0) priceErrors[item.id] = "Informe o valor unitário da compra.";
    else prices[item.id] = cents;
  }
  if (Object.keys(priceErrors).length > 0) errors.prices = priceErrors;
  if (errors.purchaseDate || errors.forecastDate || errors.prices) return { ok: false, errors };

  const total = requisitionTotal(items.map((i) => ({ quantityMilli: i.quantityMilli, unitPriceCents: prices[i.id] })));
  return { ok: true, data: { purchaseDate: input.purchaseDate, forecastDate: input.forecastDate, prices, total } };
}
