import { describe, expect, it } from "vitest";
import { MAX_CONDITIONS, clearedListParams, funnelFilterCount, matchesCondition, matchesConditions, parseConditions, serializeCondition, type Condition } from "@/lib/list/conditions";

const params = (entries: [string, string][]) => new URLSearchParams(entries);
const FIELDS = ["nome", "setor"];

describe("filtro personalizado — condições no endereço", () => {
  it("ida e volta, com ~ e % no valor", () => {
    const c: Condition = { field: "nome", op: "contem", value: "a~b 10%" };
    expect(parseConditions(params([["f", serializeCondition(c)]]), FIELDS)).toEqual([c]);
  });

  it("ignora campo fora do catálogo, operador desconhecido e valor vazio", () => {
    const p = params([["f", "cpf~contem~1"], ["f", "nome~roubar~x"], ["f", "nome~contem~ "], ["f", "lixo"], ["f", "setor~vazio~"]]);
    expect(parseConditions(p, FIELDS)).toEqual([{ field: "setor", op: "vazio", value: "" }]);
  });

  it("limita a quantidade e o tamanho do valor", () => {
    const many = Array.from({ length: 9 }, () => ["f", `nome~contem~${"x".repeat(300)}`] as [string, string]);
    const out = parseConditions(params(many), FIELDS);
    expect(out).toHaveLength(MAX_CONDITIONS);
    expect(out[0].value).toHaveLength(100);
  });

  it("campo/valor antigo vira 'contém'", () => {
    expect(parseConditions(params([["campo", "setor"], ["valor", "RH"]]), FIELDS)).toEqual([{ field: "setor", op: "contem", value: "RH" }]);
  });
});

describe("filtro personalizado — comparação", () => {
  const c = (op: Condition["op"], value = "") => ({ field: "nome", op, value });
  it("cada operador, sem acento nem maiúsculas", () => {
    expect(matchesCondition("Érica Souza", c("contem", "SOUZA"))).toBe(true);
    expect(matchesCondition("Érica", c("igual", "erica"))).toBe(true);
    expect(matchesCondition("Érica", c("comeca", "eri"))).toBe(true);
    expect(matchesCondition("Érica", c("nao_contem", "eri"))).toBe(false);
    expect(matchesCondition(null, c("vazio"))).toBe(true);
    expect(matchesCondition("x", c("nao_vazio"))).toBe(true);
  });

  it("todas valem juntas (E)", () => {
    const row = { nome: "Ana", setor: "Financeiro" };
    const getters = { nome: (r: typeof row) => r.nome, setor: (r: typeof row) => r.setor };
    expect(matchesConditions(row, [c("contem", "an"), { field: "setor", op: "comeca", value: "fin" }], getters)).toBe(true);
    expect(matchesConditions(row, [c("contem", "an"), { field: "setor", op: "igual", value: "RH" }], getters)).toBe(false);
  });
});

describe("filtro personalizado — limpar e voltar à lista sem filtro", () => {
  const fields = [{ value: "nome", label: "Nome" }];
  it("conta filtros da tela preenchidos e condições válidas", () => {
    expect(funnelFilterCount(params([["setor", "RH"], ["f", "nome~contem~a"], ["q", "x"], ["status", "todos"]]), ["setor", "modelo"], fields)).toBe(2);
    expect(funnelFilterCount(params([["setor", " "], ["f", "nome~contem~ "], ["status", "todos"]]), ["setor"], fields)).toBe(0);
  });

  it("lista limpa mantém só os parâmetros internos da aba", () => {
    expect(clearedListParams("__talent_tab=1&q=ana&status=todos&f=nome~contem~a").toString()).toBe("__talent_tab=1");
    expect(clearedListParams("status=todos").toString()).toBe("");
  });
});
