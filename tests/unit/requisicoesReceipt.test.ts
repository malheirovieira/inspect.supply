import { describe, expect, it } from "vitest";
import { applyEntries, lastUndoable, receiptStatus, receiverActionsFor, remainingEntries, validateReceipt } from "@/lib/requisicoes/receipt";
import type { Status } from "@/lib/requisicoes/lifecycle";
import { normalizePrefix, requisitionNumber } from "@/lib/requisicoes/number";

// Quantidades em milésimos: 10 un = 10_000.
const items = [
  { id: "parafuso", ordered: 10_000, received: 0 },
  { id: "motor", ordered: 2_000, received: 0 },
];

describe("status pelo recebimento (por item)", () => {
  it("nada recebido: continua comprada", () => {
    expect(receiptStatus(items)).toBe("COMPRADA");
  });

  it("o exemplo do PHP: 12 parafusos e nenhum motor NÃO conclui", () => {
    expect(receiptStatus([{ id: "parafuso", ordered: 10_000, received: 12_000 }, { id: "motor", ordered: 2_000, received: 0 }])).toBe("RECEBIDA_PARCIAL");
  });

  it("conclui só quando todo item chegou", () => {
    expect(receiptStatus([{ id: "parafuso", ordered: 10_000, received: 10_000 }, { id: "motor", ordered: 2_000, received: 2_000 }])).toBe("CONCLUIDA");
  });

  it("requisição sem itens nunca conclui", () => {
    expect(receiptStatus([])).toBe("COMPRADA");
  });
});

describe("lançamentos de recebimento", () => {
  it("soma ao já recebido e aponta o que passou do pedido", () => {
    const first = applyEntries(items, [{ itemId: "parafuso", quantity: 4_000 }]);
    expect("items" in first && first.items[0].received).toBe(4_000);
    const second = "items" in first ? applyEntries(first.items, [{ itemId: "parafuso", quantity: 8_000 }]) : first;
    expect("items" in second && second.over).toEqual(["parafuso"]);
  });

  it("recusa item de outra requisição, quantidade zero ou negativa e lista vazia", () => {
    expect(applyEntries(items, [{ itemId: "outro", quantity: 1_000 }])).toEqual({ error: "Item não pertence a esta requisição." });
    expect(applyEntries(items, [{ itemId: "motor", quantity: 0 }])).toMatchObject({ error: expect.stringContaining("maior que zero") });
    expect(applyEntries(items, [{ itemId: "motor", quantity: -1 }])).toMatchObject({ error: expect.stringContaining("maior que zero") });
    expect(applyEntries(items, [])).toMatchObject({ error: expect.stringContaining("ao menos um item") });
  });

  it("receber tudo preenche só o que falta", () => {
    expect(remainingEntries([{ id: "parafuso", ordered: 10_000, received: 4_000 }, { id: "motor", ordered: 2_000, received: 2_000 }])).toEqual([{ itemId: "parafuso", quantity: 6_000 }]);
  });
});

describe("formulário de recebimento", () => {
  const list = [{ id: "parafuso", unit: "UN" }, { id: "cabo", unit: "M" }];
  const ctx = { today: "2026-11-06", purchaseDate: "2026-11-03" };

  it("item em branco não entra; quantidades viram milésimos", () => {
    expect(validateReceipt({ receivedOn: "2026-11-05", quantities: { parafuso: "4", cabo: "" } }, list, ctx)).toEqual({ ok: true, receivedOn: "2026-11-05", entries: [{ itemId: "parafuso", quantity: 4_000 }] });
    expect(validateReceipt({ receivedOn: "2026-11-06", quantities: { cabo: "12,5" } }, list, ctx)).toMatchObject({ ok: true, entries: [{ itemId: "cabo", quantity: 12_500 }] });
  });
  it("data no futuro ou antes da compra é recusada", () => {
    expect(validateReceipt({ receivedOn: "2026-11-07", quantities: { cabo: "1" } }, list, ctx)).toMatchObject({ ok: false, errors: { receivedOn: expect.stringContaining("hoje ou antes") } });
    expect(validateReceipt({ receivedOn: "2026-11-02", quantities: { cabo: "1" } }, list, ctx)).toMatchObject({ ok: false, errors: { receivedOn: expect.stringContaining("antes da compra") } });
  });
  it("UN só inteiro; quantidade inválida; nada preenchido", () => {
    expect(validateReceipt({ receivedOn: "2026-11-05", quantities: { parafuso: "1,5" } }, list, ctx)).toMatchObject({ ok: false, errors: { quantities: { parafuso: expect.stringContaining("inteiro") } } });
    expect(validateReceipt({ receivedOn: "2026-11-05", quantities: { cabo: "0" } }, list, ctx)).toMatchObject({ ok: false, errors: { quantities: { cabo: "Quantidade inválida." } } });
    expect(validateReceipt({ receivedOn: "2026-11-05", quantities: {} }, list, ctx)).toMatchObject({ ok: false, errors: { form: expect.stringContaining("ao menos um item") } });
  });
});

describe("desfazer o último recebimento", () => {
  const r = (id: string, kind: string, createdAt: string, reversesId: string | null = null) => ({ id, kind, createdAt, reversesId });
  it("pega o recebimento mais recente ainda não estornado", () => {
    expect(lastUndoable([r("a", "RECEBIMENTO", "2026-11-01"), r("b", "RECEBIMENTO", "2026-11-03")])?.id).toBe("b");
    expect(lastUndoable([r("a", "RECEBIMENTO", "2026-11-01"), r("b", "RECEBIMENTO", "2026-11-03"), r("x", "ESTORNO", "2026-11-04", "b")])?.id).toBe("a");
  });
  it("tudo estornado ou nada lançado: nada a desfazer", () => {
    expect(lastUndoable([r("a", "RECEBIMENTO", "2026-11-01"), r("x", "ESTORNO", "2026-11-02", "a")])).toBeNull();
    expect(lastUndoable([])).toBeNull();
  });
});

describe("botões do recebedor", () => {
  const member = (canReceive: boolean, businessUnitId = "eng") => ({ units: [{ businessUnitId, canRequest: false, canBuy: false, canReceive, isDirector: false }], departments: [] });
  const req = (status: Status, canUndoReceipt = true) => ({ status, businessUnitId: "eng", canUndoReceipt });
  it("por status, só para quem recebe na empresa", () => {
    expect(receiverActionsFor(req("COMPRADA", false), member(true))).toEqual(["RECEBER"]);
    expect(receiverActionsFor(req("RECEBIDA_PARCIAL"), member(true))).toEqual(["RECEBER", "DESFAZER"]);
    expect(receiverActionsFor(req("CONCLUIDA"), member(true))).toEqual(["DESFAZER"]);
    expect(receiverActionsFor(req("CONCLUIDA", false), member(true))).toEqual([]);
    expect(receiverActionsFor(req("AGUARDANDO_COMPRA"), member(true))).toEqual([]);
    expect(receiverActionsFor(req("COMPRADA"), member(false))).toEqual([]);
    expect(receiverActionsFor(req("COMPRADA"), member(true, "bag"))).toEqual([]);
  });
});

describe("número da requisição", () => {
  it("SIGLA-NNNN/AA", () => {
    expect(requisitionNumber("ENG", 42, 2026)).toBe("ENG-0042/26");
    expect(requisitionNumber("BAG", 12345, 2030)).toBe("BAG-12345/30");
  });

  it("recusa sigla ou sequência inválidas", () => {
    expect(() => requisitionNumber("eng", 1, 2026)).toThrow();
    expect(() => requisitionNumber("ENG", 0, 2026)).toThrow();
  });

  it("normaliza a sigla digitada", () => {
    expect(normalizePrefix(" Engé ")).toBe("ENGE");
    expect(normalizePrefix("b")).toBeNull();
    expect(normalizePrefix("BAGCLEANER")).toBeNull();
  });
});
