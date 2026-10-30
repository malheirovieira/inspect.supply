import { describe, expect, it } from "vitest";
import { normalizeSavedName, sanitizeSavedParams } from "@/lib/list/savedFilters";

describe("filtros salvos — o que pode ser guardado", () => {
  it("só as chaves da tela, nunca q nem página", () => {
    expect(sanitizeSavedParams("vagas", "status=abertas&q=maria&pagina=2&setor=RH&hack=1&f=titulo~contem~dev")).toBe(
      "status=abertas&setor=RH&f=titulo%7Econtem%7Edev"
    );
  });

  it("tela desconhecida é recusada", () => {
    expect(sanitizeSavedParams("constructor", "status=x")).toBeNull();
    expect(sanitizeSavedParams("outra", "status=x")).toBeNull();
  });

  it("no máximo 5 condições e uma de cada chave comum", () => {
    const raw = Array.from({ length: 8 }, (_, i) => `f=nome~contem~${i}`).join("&") + "&status=a&status=b";
    const out = new URLSearchParams(sanitizeSavedParams("colaboradores", raw)!);
    expect(out.getAll("f")).toHaveLength(5);
    expect(out.getAll("status")).toEqual(["a"]);
  });

  it("nome aparado, com limite", () => {
    expect(normalizeSavedName("  Setor   RH ")).toBe("Setor RH");
    expect(normalizeSavedName("   ")).toBeNull();
    expect(normalizeSavedName("x".repeat(61))).toBeNull();
  });
});
