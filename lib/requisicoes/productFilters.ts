import { parseConditions, type Condition } from "@/lib/list/conditions";

// Filtro do funil do catálogo (?f=campo~op~valor) → condição do Prisma.
// Puro — testado em tests/unit/requisicoesSetup.test.ts.

export const PRODUCT_FILTER_FIELDS = [
  { value: "codigo", label: "Código" },
  { value: "descricao", label: "Descrição" },
  { value: "categoria", label: "Categoria" },
] as const;

const COLUMN: Record<string, "code" | "description" | "category"> = { codigo: "code", descricao: "description", categoria: "category" };

type TextWhere = Record<string, unknown>;

function conditionWhere(c: Condition): TextWhere {
  const column = COLUMN[c.field];
  const text = (filter: Record<string, unknown>) => ({ [column]: { ...filter, mode: "insensitive" } });
  switch (c.op) {
    case "contem": return text({ contains: c.value });
    case "igual": return text({ equals: c.value });
    case "comeca": return text({ startsWith: c.value });
    case "nao_contem": return { NOT: text({ contains: c.value }) };
    case "vazio": return { OR: [{ [column]: null }, { [column]: "" }] };
    case "nao_vazio": return { AND: [{ NOT: { [column]: null } }, { NOT: { [column]: "" } }] };
  }
}

export function productConditions(params: { getAll(key: string): string[]; get(key: string): string | null }): TextWhere[] {
  return parseConditions(params, PRODUCT_FILTER_FIELDS.map((f) => f.value)).map(conditionWhere);
}

// searchParams do Next (valor ou lista) → URLSearchParams.
export function toSearchParams(raw: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, item);
  }
  return params;
}
