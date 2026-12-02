// Número da requisição (docs/docs/requisicoes-especificacao.md, seção 4):
// SIGLA-NNNN/AA, sequência por empresa e ano, gerada no envio e nunca
// reaproveitada (o contador fica no banco). Puro — testado em
// tests/unit/requisicoesNumber.test.ts.

export function requisitionNumber(prefix: string, sequence: number, year: number): string {
  if (!/^[A-Z0-9]{2,6}$/.test(prefix)) throw new Error("Sigla da empresa inválida.");
  if (!Number.isInteger(sequence) || sequence < 1) throw new Error("Sequência inválida.");
  return `${prefix}-${String(sequence).padStart(4, "0")}/${String(year % 100).padStart(2, "0")}`;
}

// Sigla digitada no cadastro da empresa: sem acento, maiúscula, 2 a 6 caracteres.
export function normalizePrefix(raw: string): string | null {
  const value = raw.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return value.length >= 2 && value.length <= 6 ? value : null;
}
