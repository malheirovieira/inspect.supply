import { isValidCep, isValidUf } from "@/lib/br/address";
import { cnpjDigits, isValidCnpj } from "@/lib/br/cnpj";

// Dados da empresa (Parametrização › Dados da empresa). Puro — as MESMAS
// regras no formulário e na ação do servidor; testado em
// tests/unit/companyData.test.ts. Só o nome é obrigatório.

export const COMPANY_DATA_FIELDS = [
  "name", "legalName", "cnpj", "contactEmail", "contactPhone",
  "addressZip", "addressStreet", "addressNumber", "addressCity", "addressState",
] as const;
export type CompanyDataField = (typeof COMPANY_DATA_FIELDS)[number];
export type CompanyDataInput = Record<CompanyDataField, string>;
export type CompanyData = { [K in CompanyDataField]: K extends "name" ? string : string | null };

const MAX = 160;
const onlyDigits = (v: string) => v.replace(/\D/g, "");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateCompanyData(input: Partial<Record<string, unknown>>): { ok: true; data: CompanyData } | { ok: false; errors: Partial<Record<CompanyDataField, string>> } {
  const text = (key: CompanyDataField) => (typeof input[key] === "string" ? (input[key] as string).trim() : "");
  const optional = (v: string) => (v === "" ? null : v);
  const errors: Partial<Record<CompanyDataField, string>> = {};

  for (const key of COMPANY_DATA_FIELDS) if (text(key).length > MAX) errors[key] = `Use no máximo ${MAX} caracteres.`;

  const name = text("name");
  if (!name) errors.name = "Informe o nome da empresa.";

  const cnpj = onlyDigits(text("cnpj"));
  if (cnpj && !isValidCnpj(cnpj)) errors.cnpj = "CNPJ inválido.";

  const email = text("contactEmail").toLowerCase();
  if (email && !EMAIL.test(email)) errors.contactEmail = "E-mail inválido.";

  const phone = onlyDigits(text("contactPhone"));
  if (phone && (phone.length < 10 || phone.length > 11)) errors.contactPhone = "Telefone com DDD: 10 ou 11 dígitos.";

  const zip = onlyDigits(text("addressZip"));
  if (zip && !isValidCep(zip)) errors.addressZip = "CEP inválido.";

  const state = text("addressState").toUpperCase();
  if (state && !isValidUf(state)) errors.addressState = "UF inválida.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      name,
      legalName: optional(text("legalName")),
      cnpj: cnpj ? cnpjDigits(cnpj) : null,
      contactEmail: optional(email),
      contactPhone: optional(phone),
      addressZip: optional(zip),
      addressStreet: optional(text("addressStreet")),
      addressNumber: optional(text("addressNumber")),
      addressCity: optional(text("addressCity")),
      addressState: optional(state),
    },
  };
}
