import { describe, expect, it } from "vitest";
import { formatQuantity, lineTotal, parseQuantity, requisitionTotal, validateItem, validateNotes, validatePhoto } from "@/lib/requisicoes/items";

const today = "2026-11-04";
const valid = {
  productId: "p1", quantity: "2", unitPrice: "12,50", needDate: "2026-11-10",
  equipment: "", brandModel: "Tramontina", useLocation: "Galpão 2", useDescription: "Troca das tomadas da linha 3",
};

describe("quantidade", () => {
  it("aceita inteiros e até 3 casas, com vírgula ou ponto", () => {
    expect(parseQuantity("2")).toBe(2000);
    expect(parseQuantity("1,5")).toBe(1500);
    expect(parseQuantity("1.5")).toBe(1500);
    expect(parseQuantity("0,125")).toBe(125);
    expect(parseQuantity("1.250,75")).toBe(1_250_750);
  });
  it("recusa zero, vazio, negativo e mais de 3 casas", () => {
    for (const raw of ["", "0", "0,000", "-1", "1,2345", "abc", "1.2.3"]) expect(parseQuantity(raw)).toBeNull();
  });
  it("mostra sem zeros à direita", () => {
    expect(formatQuantity(1500)).toBe("1,5");
    expect(formatQuantity(2000)).toBe("2");
    expect(formatQuantity(1_250_750)).toBe("1.250,75");
  });
});

describe("totais", () => {
  it("multiplica quantidade por valor e arredonda ao centavo", () => {
    expect(lineTotal(2000, 1250)).toBe(2500);
    expect(lineTotal(1500, 333)).toBe(500); // 4,995 → 5,00
    expect(requisitionTotal([{ quantityMilli: 2000, unitPriceCents: 1250 }, { quantityMilli: 500, unitPriceCents: 1000 }])).toBe(3000);
    expect(requisitionTotal([])).toBe(0);
  });
});

describe("item", () => {
  it("aceita um item completo", () => {
    const r = validateItem(valid, { today, unit: "UN" });
    expect(r).toEqual({ ok: true, data: { productId: "p1", quantityMilli: 2000, unitPriceCents: 1250, needDate: "2026-11-10", equipment: null, brandModel: "Tramontina", useLocation: "Galpão 2", useDescription: "Troca das tomadas da linha 3" } });
  });
  it("exige produto escolhido da lista", () => {
    const r = validateItem({ ...valid, productId: "" }, { today, unit: null });
    expect(r.ok === false && r.errors.product).toBeTruthy();
  });
  it("UN só aceita número inteiro; outras unidades aceitam decimal", () => {
    const un = validateItem({ ...valid, quantity: "1,5" }, { today, unit: "UN" });
    expect(un.ok === false && un.errors.quantity).toMatch(/inteiro/);
    expect(validateItem({ ...valid, quantity: "1,5" }, { today, unit: "KG" }).ok).toBe(true);
  });
  it("valor estimado é obrigatório e maior que zero", () => {
    for (const unitPrice of ["", "0", "0,00", "abc"]) {
      const r = validateItem({ ...valid, unitPrice }, { today, unit: "UN" });
      expect(r.ok === false && r.errors.unitPrice).toBeTruthy();
    }
  });
  it("data de necessidade: hoje ou depois", () => {
    expect(validateItem({ ...valid, needDate: today }, { today, unit: "UN" }).ok).toBe(true);
    const past = validateItem({ ...valid, needDate: "2026-11-03" }, { today, unit: "UN" });
    expect(past.ok === false && past.errors.needDate).toMatch(/passado/);
    const none = validateItem({ ...valid, needDate: "" }, { today, unit: "UN" });
    expect(none.ok === false && none.errors.needDate).toBeTruthy();
  });
  it("marca/modelo, local e descrição de uso são obrigatórios e têm limite", () => {
    const r = validateItem({ ...valid, brandModel: " ", useLocation: "x".repeat(61), useDescription: "y".repeat(161), equipment: "z".repeat(61) }, { today, unit: "UN" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["brandModel", "equipment", "useDescription", "useLocation"]);
  });
  it("equipamento é opcional e guardado sem espaços", () => {
    const r = validateItem({ ...valid, equipment: "  EQ-12 " }, { today, unit: "UN" });
    expect(r.ok && r.data.equipment).toBe("EQ-12");
  });
});

describe("observação e foto", () => {
  it("observação até 1.000 caracteres", () => {
    expect(validateNotes("  ok ")).toEqual({ ok: true, value: "ok" });
    expect(validateNotes("a".repeat(1001)).ok).toBe(false);
    expect(validateNotes(undefined)).toEqual({ ok: true, value: "" });
  });
  it("foto: PNG, JPG ou WebP até 5 MB", () => {
    expect(validatePhoto({ type: "image/jpeg", size: 1000 })).toBeNull();
    expect(validatePhoto({ type: "image/gif", size: 1000 })).toMatch(/PNG/);
    expect(validatePhoto({ type: "image/png", size: 5 * 1024 * 1024 + 1 })).toMatch(/5 MB/);
    expect(validatePhoto({ type: "image/png", size: 0 })).toMatch(/vazio/);
  });
});
