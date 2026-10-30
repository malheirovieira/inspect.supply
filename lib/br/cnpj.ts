// CNPJ: máscara de digitação e validação pelos dígitos verificadores
// (algoritmo oficial da Receita — módulo 11). Cálculo local, sem consulta
// externa: confirma que o número é bem formado, não que a empresa existe.

export function cnpjDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, 14);
}

// 00.000.000/0000-00, montado conforme os dígitos vão sendo digitados.
export function formatCnpj(value: string): string {
  const d = cnpjDigits(value);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

function checkDigit(base: string): number {
  // Pesos 5..2,9..2 (12 dígitos) ou 6..2,9..2 (13 dígitos).
  let weight = base.length - 7;
  let sum = 0;
  for (const ch of base) {
    sum += Number(ch) * weight;
    weight = weight === 2 ? 9 : weight - 1;
  }
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

export function isValidCnpj(value: string): boolean {
  const d = value.replace(/\D/g, "");
  if (d.length !== 14) return false;
  // Sequências repetidas (00000000000000, 11111111111111...) passam no
  // cálculo mas não são CNPJ válidos.
  if (/^(\d)\1{13}$/.test(d)) return false;
  return checkDigit(d.slice(0, 12)) === Number(d[12]) && checkDigit(d.slice(0, 13)) === Number(d[13]);
}
