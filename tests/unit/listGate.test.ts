import { describe, expect, it } from "vitest";
import { ALL_VALUE, gateHref, gateValue, isGated } from "@/lib/list/gate";

describe("listas padronizadas — Selecione", () => {
  it("fechada só com a casca nova, sem opção e sem busca/filtro", () => {
    expect(isGated(true, undefined)).toBe(true);
    expect(isGated(true, "", ["", undefined, "  "])).toBe(true);
    expect(isGated(false, undefined)).toBe(false);
    expect(isGated(true, "todos")).toBe(false);
    expect(isGated(true, "abertas")).toBe(false);
    expect(isGated(true, undefined, ["maria"])).toBe(false);
  });

  it("'todos' = sem filtro na consulta", () => {
    expect(gateValue(ALL_VALUE)).toBeUndefined();
    expect(gateValue(undefined)).toBeUndefined();
    expect(gateValue("")).toBeUndefined();
    expect(gateValue("abertas")).toBe("abertas");
  });

  it("atalho leva ao filtro escolhido; vazio vira 'todos'", () => {
    expect(gateHref("/atestados", "status", "PENDING")).toBe("/atestados?status=PENDING");
    expect(gateHref("/recrutamento/vagas", "status", "")).toBe("/recrutamento/vagas?status=todos");
  });
});
