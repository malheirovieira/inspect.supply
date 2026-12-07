import { describe, expect, it } from "vitest";
import {
  cleanDepartmentMembers, cleanUnitMembers, formatMoney, parseMoney, validateBusinessUnit, validateDepartment, validateProduct,
} from "@/lib/requisicoes/setup";

describe("valores em reais", () => {
  it("lê os formatos comuns", () => {
    expect(parseMoney("1.234,56")).toBe(123_456);
    expect(parseMoney("1234,5")).toBe(123_450);
    expect(parseMoney("R$ 500")).toBe(50_000);
    expect(parseMoney("1234.56")).toBe(123_456);
    expect(parseMoney("10.000")).toBe(1_000_000);
    expect(parseMoney("0")).toBe(0);
  });

  it("recusa texto, sinal e casas a mais", () => {
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("abc")).toBeNull();
    expect(parseMoney("-5")).toBeNull();
    expect(parseMoney("1,234")).toBeNull();
    expect(parseMoney("12.34.5")).toBeNull();
  });

  it("formata para o campo e para a tela", () => {
    expect(formatMoney(123_456)).toBe("1.234,56");
    expect(formatMoney(50_000, true)).toBe("R$ 500,00");
  });
});

describe("empresa do grupo", () => {
  const base = { name: "Engebag", prefix: "eng", cnpj: "", buyerLimit: "500,00", managerLimit: "10.000,00" };

  it("normaliza sigla e guarda as alçadas em centavos", () => {
    expect(validateBusinessUnit(base)).toEqual({ ok: true, data: { name: "Engebag", prefix: "ENG", cnpj: null, buyerLimitCents: 50_000, managerLimitCents: 1_000_000, active: true } });
  });

  it("limite do gestor nunca abaixo do do comprador", () => {
    expect(validateBusinessUnit({ ...base, managerLimit: "100" })).toMatchObject({ ok: false, errors: { managerLimit: expect.stringContaining("gestor") } });
  });

  it("recusa nome curto, sigla inválida, CNPJ inválido e valor ilegível", () => {
    const result = validateBusinessUnit({ name: "E", prefix: "X", cnpj: "11111111111111", buyerLimit: "abc", managerLimit: "" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(["buyerLimit", "cnpj", "name", "prefix"]);
  });

  it("membros: sem permissão nenhuma a linha sai; usuário repetido vale a última", () => {
    expect(cleanUnitMembers([
      { userId: "a", canRequest: true },
      { userId: "b" },
      { userId: "a", canBuy: true },
      { canBuy: true },
    ])).toEqual([{ userId: "a", canRequest: false, canBuy: true, canReceive: false, isDirector: false }]);
  });

  it("membros: só Diretoria já conta como permissão na empresa", () => {
    expect(cleanUnitMembers([{ userId: "d", isDirector: true }])).toEqual([{ userId: "d", canRequest: false, canBuy: false, canReceive: false, isDirector: true }]);
  });
});

describe("setor", () => {
  it("exige nome e ao menos uma empresa", () => {
    expect(validateDepartment({ name: "T.I.", businessUnitIds: ["u1", "u1"] })).toEqual({ ok: true, data: { name: "T.I.", active: true, businessUnitIds: ["u1"] } });
    expect(validateDepartment({ name: "T", businessUnitIds: [] })).toMatchObject({ ok: false, errors: { name: expect.any(String), businessUnits: expect.any(String) } });
  });

  it("membros só com alguma permissão; aceita valores não booleanos como falso", () => {
    expect(cleanDepartmentMembers([{ userId: "g", isManager: true, canCreate: "sim" }, { userId: "x" }])).toEqual([
      { userId: "g", canCreate: false, canViewSector: false, isManager: true },
    ]);
  });
});

describe("produto do catálogo", () => {
  const base = { code: " prd-001 ", description: "Parafuso sextavado M8", unit: "un", category: "", referencePrice: "", businessUnitIds: ["eng"] };

  it("normaliza código e unidade; preço de referência é opcional", () => {
    expect(validateProduct(base)).toEqual({ ok: true, data: { code: "PRD-001", description: "Parafuso sextavado M8", unit: "UN", category: null, referencePriceCents: null, active: true, businessUnitIds: ["eng"] } });
    expect(validateProduct({ ...base, referencePrice: "12,90" })).toMatchObject({ ok: true, data: { referencePriceCents: 1_290 } });
  });

  it("exige ao menos uma empresa e recusa preço zero", () => {
    expect(validateProduct({ ...base, businessUnitIds: [] })).toMatchObject({ ok: false, errors: { businessUnits: expect.any(String) } });
    expect(validateProduct({ ...base, referencePrice: "0" })).toMatchObject({ ok: false, errors: { referencePrice: expect.any(String) } });
  });
});

describe("filtro do funil do catálogo", () => {
  it("converte condições conhecidas e ignora campos fora da lista", async () => {
    const { productConditions } = await import("@/lib/requisicoes/productFilters");
    const params = new URLSearchParams();
    params.append("f", "codigo~comeca~PRD");
    params.append("f", "categoria~vazio~");
    params.append("f", "senha~contem~x");
    expect(productConditions(params)).toEqual([
      { code: { startsWith: "PRD", mode: "insensitive" } },
      { OR: [{ category: null }, { category: "" }] },
    ]);
  });

  it("junta valores repetidos do Next num URLSearchParams", async () => {
    const { toSearchParams } = await import("@/lib/requisicoes/productFilters");
    expect(toSearchParams({ f: ["a", "b"], q: "x", vazio: undefined }).toString()).toBe("f=a&f=b&q=x");
  });
});
