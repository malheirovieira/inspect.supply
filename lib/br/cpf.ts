// CPF: máscara e validação pelos dígitos verificadores (algoritmo oficial,
// módulo 11). Cálculo local: confirma que o número é bem formado, não que a
// pessoa existe. Mesmo estilo de lib/br/cnpj.ts.

export function cpfDigitsOnly(value: string): string {
  return value.replace(/\D/g, "").slice(0, 11);
}

// 000.000.000-00, montado conforme os dígitos vão sendo digitados.
export function formatCpf(value: string): string {
  const d = cpfDigitsOnly(value);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

function checkDigit(base: string): number {
  let sum = 0;
  let weight = base.length + 1;
  for (const ch of base) sum += Number(ch) * weight--;
  const rest = (sum * 10) % 11;
  return rest === 10 ? 0 : rest;
}

export function isValidCpf(value: string): boolean {
  const d = value.replace(/\D/g, "");
  if (d.length !== 11) return false;
  // 000.000.000-00, 111.111.111-11… passam no cálculo mas não são CPF.
  if (/^(\d)\1{10}$/.test(d)) return false;
  return checkDigit(d.slice(0, 9)) === Number(d[9]) && checkDigit(d.slice(0, 10)) === Number(d[10]);
}
