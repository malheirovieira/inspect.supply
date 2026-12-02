import { describe, expect, it } from "vitest";
import { SUPPLIER_FORM } from "@/lib/content/supplyContent";
import { allFields, filledRequired, requiredTotal } from "@/lib/fornecedores/wizard";

describe("cadastro de fornecedor em etapas", () => {
  it("4 etapas e 10 obrigatórios, como no design", () => {
    expect(SUPPLIER_FORM.steps.map((s) => s.title)).toEqual(["Identificação", "Contato e documentos", "Condições comerciais", "Revisão"]);
    expect(requiredTotal()).toBe(10);
  });

  it("a etapa 1 tem os 4 obrigatórios que promete", () => {
    expect(allFields().filter((f) => f.required).map((f) => f.id)).toEqual(["razaoSocial", "cnpj", "tipo", "categoria"]);
  });

  it("conta só obrigatórios preenchidos, ignorando espaços e opcionais", () => {
    expect(filledRequired({})).toBe(0);
    expect(filledRequired({ razaoSocial: "ACME", cnpj: "   ", nomeFantasia: "Acme" })).toBe(1);
  });

  it("todo campo tem id único", () => {
    const ids = allFields().map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
