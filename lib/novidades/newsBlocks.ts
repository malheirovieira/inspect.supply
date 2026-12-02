// Apoio aos blocos do Supply News. Puro — testado em tests/unit/newsBlocks.test.ts.

// Pontos do minigráfico (96 × 32, com folga de 2 em cima e embaixo).
export function sparklinePoints(series: readonly number[]): string {
  if (series.length === 0) return "";
  const min = Math.min(...series);
  const range = Math.max(...series) - min || 1;
  const step = series.length > 1 ? 96 / (series.length - 1) : 0;
  return series.map((value, i) => `${Math.round(i * step * 10) / 10},${Math.round((30 - ((value - min) / range) * 28) * 10) / 10}`).join(" ");
}

// "sexta-feira, 30 de outubro"
export function longDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}
