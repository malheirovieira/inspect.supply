// Endereço brasileiro — CEP e UF (redesign de Configurações, seção 2.4).
// Puro, testado em tests/unit/brAddress.test.ts. Usado no navegador
// (formulário) e no servidor (schema + checklist), com as MESMAS regras.

export const BRAZIL_STATES = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

const digits = (value: string) => value.replace(/\D/g, "");

// "13480000" → "13480-000" (enquanto digita, até 8 dígitos).
export function formatCep(value: string): string {
  const d = digits(value).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function isValidCep(value: string | null | undefined): boolean {
  return digits(value ?? "").length === 8;
}

export function isValidUf(value: string | null | undefined): boolean {
  return (BRAZIL_STATES as readonly string[]).includes((value ?? "").trim().toUpperCase());
}

type AddressFields = {
  addressStreet?: string | null;
  addressCity?: string | null;
  addressState?: string | null;
  addressZip?: string | null;
  addressCountry?: string | null;
};

const filled = (v: string | null | undefined) => Boolean(v && v.trim());

// Problemas de CEP/UF de um endereço JÁ preenchido (vazio não é erro: o
// endereço é opcional). Só vale para o Brasil (país BR ou vazio).
export function addressIssues(a: AddressFields): { addressZip?: string; addressState?: string } {
  const issues: { addressZip?: string; addressState?: string } = {};
  const brazil = !filled(a.addressCountry) || a.addressCountry!.trim().toUpperCase() === "BR";
  if (!brazil) return issues;
  if (filled(a.addressZip) && !isValidCep(a.addressZip)) issues.addressZip = "CEP inválido — use 8 dígitos.";
  if (filled(a.addressState) && !isValidUf(a.addressState)) issues.addressState = "UF inválida — use a sigla do estado (ex.: SP).";
  return issues;
}

// "Feito" no checklist: os 4 campos preenchidos E CEP/UF válidos.
export function isAddressValidAndComplete(a: AddressFields): boolean {
  return [a.addressStreet, a.addressCity, a.addressState, a.addressZip].every(filled) && Object.keys(addressIssues(a)).length === 0;
}

// Endereço preenchido, mas com CEP/UF inválidos (pendência VERMELHA
// "Revisar endereço" na faixa de configuração inicial).
export function hasInvalidAddress(a: AddressFields): boolean {
  return Object.keys(addressIssues(a)).length > 0;
}

// Consulta de CEP no ViaCEP (mesmo serviço da Admissão). Só dados do
// endereço da EMPRESA — nada de candidato. Null = não encontrado/erro.
export async function lookupCep(cep: string): Promise<{ street: string; city: string; state: string } | null> {
  if (!isValidCep(cep)) return null;
  try {
    const res = await fetch(`https://viacep.com.br/ws/${digits(cep)}/json/`);
    const json = await res.json();
    if (!res.ok || json.erro) return null;
    return { street: json.logradouro ?? "", city: json.localidade ?? "", state: json.uf ?? "" };
  } catch {
    return null;
  }
}
