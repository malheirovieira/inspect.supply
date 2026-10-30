import { describe, expect, it } from "vitest";
import { fold, matchesCustom, sortRows } from "@/lib/list/localFilter";

type Row = { name: string; dept: string | null; date: Date | null };
const rows: Row[] = [
  { name: "Érica", dept: "Financeiro", date: new Date("2026-01-10") },
  { name: "ana", dept: null, date: new Date("2026-03-01") },
  { name: "Bruno", dept: "RH", date: null },
];
const fields = { nome: (r: Row) => r.name, setor: (r: Row) => r.dept };

describe("listas padronizadas — filtro personalizado (funil)", () => {
  it("compara sem acento nem maiúsculas", () => {
    expect(fold("  Érica ")).toBe("erica");
    expect(matchesCustom(rows[0], "nome", "eri", fields)).toBe(true);
    expect(matchesCustom(rows[0], "setor", "FINAN", fields)).toBe(true);
    expect(matchesCustom(rows[1], "setor", "fin", fields)).toBe(false);
  });

  it("sem campo conhecido ou sem texto, não filtra", () => {
    expect(matchesCustom(rows[1], "", "x", fields)).toBe(true);
    expect(matchesCustom(rows[1], "nome", "  ", fields)).toBe(true);
    expect(matchesCustom(rows[1], "constructor", "x", fields)).toBe(true);
  });
});

describe("listas padronizadas — Ordenar", () => {
  const sorts = {
    nome: { value: (r: Row) => r.name },
    recentes: { value: (r: Row) => r.date, desc: true },
  };

  it("ordena por texto sem acento e por data, vazios por último", () => {
    expect(sortRows(rows, "nome", sorts).map((r) => r.name)).toEqual(["ana", "Bruno", "Érica"]);
    expect(sortRows(rows, "recentes", sorts).map((r) => r.name)).toEqual(["ana", "Érica", "Bruno"]);
  });

  it("chave vazia ou desconhecida mantém a ordem padrão (e não altera a lista)", () => {
    expect(sortRows(rows, "", sorts)).toEqual(rows);
    expect(sortRows(rows, "hasOwnProperty", sorts)).toEqual(rows);
    expect(sortRows(rows, "nome", sorts)).not.toBe(rows);
  });
});
