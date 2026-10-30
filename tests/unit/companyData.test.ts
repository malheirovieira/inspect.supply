import { describe, expect, it } from "vitest";
import { validateCompanyData } from "@/lib/company/companyData";

const base = { name: "Inspect", legalName: "", cnpj: "", contactEmail: "", contactPhone: "", addressZip: "", addressStreet: "", addressNumber: "", addressCity: "", addressState: "" };

describe("dados da empresa", () => {
  it("só o nome é obrigatório; vazio vira nulo", () => {
    const r = validateCompanyData(base);
    expect(r).toEqual({ ok: true, data: { name: "Inspect", legalName: null, cnpj: null, contactEmail: null, contactPhone: null, addressZip: null, addressStreet: null, addressNumber: null, addressCity: null, addressState: null } });
    expect(validateCompanyData({ ...base, name: "  " })).toMatchObject({ ok: false, errors: { name: "Informe o nome da empresa." } });
  });

  it("guarda só os dígitos do CNPJ, telefone e CEP; e-mail em minúsculas; UF em maiúsculas", () => {
    const r = validateCompanyData({ ...base, cnpj: "11.222.333/0001-81", contactPhone: "(19) 99702-0016", addressZip: "13480-000", contactEmail: "Compras@Empresa.com.br", addressState: "sp" });
    expect(r).toMatchObject({ ok: true, data: { cnpj: "11222333000181", contactPhone: "19997020016", addressZip: "13480000", contactEmail: "compras@empresa.com.br", addressState: "SP" } });
  });

  it("recusa CNPJ, e-mail, telefone, CEP e UF inválidos", () => {
    const r = validateCompanyData({ ...base, cnpj: "11.222.333/0001-00", contactEmail: "compras@", contactPhone: "123", addressZip: "1234", addressState: "XX" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["addressState", "addressZip", "cnpj", "contactEmail", "contactPhone"]);
  });

  it("limita o tamanho dos textos", () => {
    expect(validateCompanyData({ ...base, addressStreet: "x".repeat(161) })).toMatchObject({ ok: false, errors: { addressStreet: "Use no máximo 160 caracteres." } });
  });

  it("ignora campos que não são da lista e valores que não são texto", () => {
    const r = validateCompanyData({ ...base, companyId: "outra", legalName: 42 } as Record<string, unknown>);
    expect(r).toMatchObject({ ok: true, data: { legalName: null } });
    if (r.ok) expect("companyId" in r.data).toBe(false);
  });
});
