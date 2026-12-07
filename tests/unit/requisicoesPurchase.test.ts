import { describe, expect, it } from "vitest";
import { buyerActions, buyerActionsFor, validatePurchase } from "@/lib/requisicoes/purchase";

const today = "2026-11-06";
const items = [{ id: "a", quantityMilli: 2000 }, { id: "b", quantityMilli: 1500 }];

describe("botões do comprador por status", () => {
  it.each([
    ["AGUARDANDO_COMPRA", false, ["COMPRAR", "DEVOLVER", "CANCELAR"]],
    ["EM_APROVACAO", false, ["CANCELAR"]],
    ["COMPRADA", false, ["ALTERAR_PREVISAO", "REABRIR"]],
    ["COMPRADA", true, ["ALTERAR_PREVISAO"]],
    ["RECEBIDA_PARCIAL", true, ["ALTERAR_PREVISAO"]],
    ["CANCELADA", false, ["REABRIR"]],
    ["RASCUNHO", false, []],
    ["DEVOLVIDA", false, []],
    ["CONCLUIDA", true, []],
  ] as const)("%s (recebido: %s)", (status, received, expected) => {
    expect(buyerActions(status, received)).toEqual(expected);
  });
});

describe("botões só para quem compra na empresa", () => {
  const member = (canBuy: boolean, businessUnitId = "eng") => ({ units: [{ businessUnitId, canRequest: true, canBuy, canReceive: false, isDirector: false }], departments: [] });
  it("comprar na empresa da requisição libera; outra empresa ou sem comprar, nada", () => {
    expect(buyerActionsFor({ status: "AGUARDANDO_COMPRA", businessUnitId: "eng" }, member(true))).toEqual(["COMPRAR", "DEVOLVER", "CANCELAR"]);
    expect(buyerActionsFor({ status: "AGUARDANDO_COMPRA", businessUnitId: "eng" }, member(false))).toEqual([]);
    expect(buyerActionsFor({ status: "AGUARDANDO_COMPRA", businessUnitId: "eng" }, member(true, "bag"))).toEqual([]);
  });
});

describe("dados da compra", () => {
  it("valida e soma pelos valores da compra (quantidade × valor)", () => {
    const result = validatePurchase({ purchaseDate: today, forecastDate: "2026-11-10", prices: { a: "10,00", b: "1.000,50" } }, items, today);
    expect(result).toEqual({ ok: true, data: { purchaseDate: today, forecastDate: "2026-11-10", prices: { a: 1000, b: 100050 }, total: 2000 + 150075 } });
  });
  it("compra no futuro e previsão no passado são recusadas", () => {
    const result = validatePurchase({ purchaseDate: "2026-11-07", forecastDate: "2026-11-05", prices: { a: "1", b: "1" } }, items, today);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(["forecastDate", "purchaseDate"]);
  });
  it("previsão antes da compra é recusada; previsão hoje vale", () => {
    expect(validatePurchase({ purchaseDate: today, forecastDate: today, prices: { a: "1", b: "1" } }, items, today).ok).toBe(true);
  });
  it("todo item precisa de valor maior que zero", () => {
    const result = validatePurchase({ purchaseDate: today, forecastDate: today, prices: { a: "0", b: "abc" } }, items, today);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.prices).toEqual({ a: "Informe o valor unitário da compra.", b: "Informe o valor unitário da compra." });
  });
  it("data inválida é recusada", () => {
    expect(validatePurchase({ purchaseDate: "06/11/2026", forecastDate: "2026-13-40", prices: { a: "1", b: "1" } }, items, today).ok).toBe(false);
  });
});
