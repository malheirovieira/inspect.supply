import { cnpjDigits, isValidCnpj } from "@/lib/br/cnpj";
import { normalizePrefix } from "./number";
import { validLimits } from "./lifecycle";

// Cadastros da fase A das Requisições: empresas do grupo (com as alçadas),
// setores com permissões e produtos do catálogo. Puro — as MESMAS regras no
// formulário e na Server Action; testado em tests/unit/requisicoesSetup.test.ts.

type Errors<K extends string> = Partial<Record<K, string>>;
export type Result<T, K extends string> = { ok: true; data: T } | { ok: false; errors: Errors<K> };

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const ids = (value: unknown): string[] => (Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === "string" && v.length > 0))] : []);
const flag = (value: unknown) => value === true;

// ---- Dinheiro: "1.234,56" ↔ 123456 centavos ----

const MAX_CENTS = 100_000_000_000; // R$ 1 bilhão

// Aceita "1.234,56", "1234,56", "1234.56", "R$ 500" e "500". Vazio ou inválido: null.
export function parseMoney(raw: string): number | null {
  const value = raw.replace(/R\$|\s/g, "");
  if (!value) return null;
  let normalized: string;
  if (value.includes(",")) {
    if (!/^\d{1,3}(\.\d{3})*,\d{1,2}$|^\d+,\d{1,2}$/.test(value)) return null;
    normalized = value.replace(/\./g, "").replace(",", ".");
  } else {
    if (!/^\d{1,3}(\.\d{3})+$|^\d+(\.\d{1,2})?$/.test(value)) return null;
    // "1.234" (milhar) vs "12.5" (decimal): três dígitos depois do ponto = milhar.
    normalized = /^\d{1,3}(\.\d{3})+$/.test(value) ? value.replace(/\./g, "") : value;
  }
  const cents = Math.round(Number(normalized) * 100);
  return Number.isFinite(cents) && cents <= MAX_CENTS ? cents : null;
}

// 123456 → "1.234,56" (para campos); com `currency`, "R$ 1.234,56".
export function formatMoney(cents: number, currency = false): string {
  const value = (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency ? `R$ ${value}` : value;
}

// ---- Empresa do grupo ----

export type BusinessUnitField = "name" | "prefix" | "cnpj" | "buyerLimit" | "managerLimit";
export type BusinessUnitData = { name: string; prefix: string; cnpj: string | null; buyerLimitCents: number; managerLimitCents: number; active: boolean };

export function validateBusinessUnit(input: Record<string, unknown>): Result<BusinessUnitData, BusinessUnitField> {
  const errors: Errors<BusinessUnitField> = {};
  const name = text(input.name);
  if (name.length < 2 || name.length > 120) errors.name = "Informe o nome da empresa (2 a 120 caracteres).";
  const prefix = normalizePrefix(text(input.prefix));
  if (!prefix) errors.prefix = "A sigla tem de 2 a 6 letras ou números (ex.: ENG).";
  const cnpj = cnpjDigits(text(input.cnpj));
  if (cnpj && !isValidCnpj(cnpj)) errors.cnpj = "CNPJ inválido.";
  const buyer = parseMoney(text(input.buyerLimit) || "0");
  const manager = parseMoney(text(input.managerLimit) || "0");
  if (buyer === null) errors.buyerLimit = "Valor inválido. Use o formato 1.234,56.";
  if (manager === null) errors.managerLimit = "Valor inválido. Use o formato 1.234,56.";
  if (buyer !== null && manager !== null && !validLimits({ buyer, manager })) errors.managerLimit = "O valor do gestor precisa ser igual ou maior que o de seguir sem nova aprovação.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { name, prefix: prefix!, cnpj: cnpj || null, buyerLimitCents: buyer!, managerLimitCents: manager!, active: input.active !== false } };
}

// Quem pode pedir, comprar, receber e é Diretoria na empresa. Linha sem nenhuma permissão sai.
export type UnitMember = { userId: string; canRequest: boolean; canBuy: boolean; canReceive: boolean; isDirector: boolean };
export function cleanUnitMembers(rows: unknown): UnitMember[] {
  if (!Array.isArray(rows)) return [];
  const byUser = new Map<string, UnitMember>();
  for (const row of rows as Record<string, unknown>[]) {
    const userId = text(row?.userId);
    const member = { userId, canRequest: flag(row?.canRequest), canBuy: flag(row?.canBuy), canReceive: flag(row?.canReceive), isDirector: flag(row?.isDirector) };
    if (userId && (member.canRequest || member.canBuy || member.canReceive || member.isDirector)) byUser.set(userId, member);
  }
  return [...byUser.values()];
}

// ---- Setor ----

export type DepartmentField = "name" | "businessUnits";
export type DepartmentData = { name: string; active: boolean; businessUnitIds: string[] };

export function validateDepartment(input: Record<string, unknown>): Result<DepartmentData, DepartmentField> {
  const errors: Errors<DepartmentField> = {};
  const name = text(input.name);
  if (name.length < 2 || name.length > 80) errors.name = "Informe o nome do setor (2 a 80 caracteres).";
  const businessUnitIds = ids(input.businessUnitIds);
  if (businessUnitIds.length === 0) errors.businessUnits = "Marque ao menos uma empresa.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { name, active: input.active !== false, businessUnitIds } };
}

export type DepartmentMemberData = { userId: string; canCreate: boolean; canViewSector: boolean; isManager: boolean };
export function cleanDepartmentMembers(rows: unknown): DepartmentMemberData[] {
  if (!Array.isArray(rows)) return [];
  const byUser = new Map<string, DepartmentMemberData>();
  for (const row of rows as Record<string, unknown>[]) {
    const userId = text(row?.userId);
    const member = { userId, canCreate: flag(row?.canCreate), canViewSector: flag(row?.canViewSector), isManager: flag(row?.isManager) };
    if (userId && (member.canCreate || member.canViewSector || member.isManager)) byUser.set(userId, member);
  }
  return [...byUser.values()];
}

// ---- Produto do catálogo ----

export type ProductField = "code" | "description" | "unit" | "category" | "referencePrice" | "businessUnits";
export type ProductData = { code: string; description: string; unit: string; category: string | null; referencePriceCents: number | null; active: boolean; businessUnitIds: string[] };

export const COMMON_UNITS = ["UN", "CX", "PC", "KG", "G", "L", "ML", "M", "M2", "M3", "PCT", "RL", "PAR", "JG", "SV"] as const;

export function validateProduct(input: Record<string, unknown>): Result<ProductData, ProductField> {
  const errors: Errors<ProductField> = {};
  const code = text(input.code).toUpperCase();
  if (!code || code.length > 40) errors.code = "Informe o código (até 40 caracteres).";
  const description = text(input.description);
  if (description.length < 2 || description.length > 200) errors.description = "Informe a descrição (2 a 200 caracteres).";
  const unit = text(input.unit).toUpperCase();
  if (!unit || unit.length > 10) errors.unit = "Informe a unidade (até 10 caracteres, ex.: UN).";
  const category = text(input.category);
  if (category.length > 80) errors.category = "Use no máximo 80 caracteres.";
  const priceText = text(input.referencePrice);
  const price = priceText ? parseMoney(priceText) : null;
  if (priceText && (price === null || price <= 0)) errors.referencePrice = "Valor inválido. Use o formato 1.234,56.";
  const businessUnitIds = ids(input.businessUnitIds);
  if (businessUnitIds.length === 0) errors.businessUnits = "Marque ao menos uma empresa que pode comprar.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { code, description, unit, category: category || null, referencePriceCents: price, active: input.active !== false, businessUnitIds } };
}
