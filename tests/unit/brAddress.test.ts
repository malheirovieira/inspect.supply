import { describe, expect, it } from "vitest";
import { addressIssues, formatCep, hasInvalidAddress, isAddressValidAndComplete, isValidCep, isValidUf } from "@/lib/br/address";

describe("CEP e UF (Dados da empresa)", () => {
  it("máscara do CEP", () => {
    expect(formatCep("13480000")).toBe("13480-000");
    expect(formatCep("1348")).toBe("1348");
    expect(formatCep("13480-000123")).toBe("13480-000");
  });
  it("CEP válido = 8 dígitos; UF = sigla de estado", () => {
    expect(isValidCep("13480-000")).toBe(true);
    expect(isValidCep("123")).toBe(false);
    expect(isValidUf("sp")).toBe(true);
    expect(isValidUf("12")).toBe(false);
    expect(isValidUf("XX")).toBe(false);
  });
  it("problemas só do que está preenchido (endereço é opcional)", () => {
    expect(addressIssues({ addressZip: "123", addressState: "12" })).toEqual({
      addressZip: "CEP inválido — use 8 dígitos.",
      addressState: "UF inválida — use a sigla do estado (ex.: SP).",
    });
    expect(addressIssues({})).toEqual({});
    expect(addressIssues({ addressZip: "123", addressCountry: "PT" })).toEqual({});
  });
});
