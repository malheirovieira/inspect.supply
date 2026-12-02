// Calendário da Agenda. Puro — testado em tests/unit/agendaCalendar.test.ts.
// Datas em texto AAAA-MM-DD, sem fuso: o dia de hoje vem do servidor, no
// horário de São Paulo (todayIso).

export type CalendarDay = { iso: string; day: number; outside: boolean };

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (date: Date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
const fromIso = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 86_400_000);
const startOfWeek = (date: Date) => addDays(date, -date.getUTCDay());

export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function daysFrom(start: Date, count: number, month: number | null): CalendarDay[] {
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(start, i);
    return { iso: toIso(date), day: date.getUTCDate(), outside: month !== null && date.getUTCMonth() !== month };
  });
}

// Semanas completas (domingo a sábado) que cobrem o mês da data.
export function monthGrid(iso: string): CalendarDay[] {
  const ref = fromIso(iso);
  const first = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), 1));
  const last = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + 1, 0));
  const start = startOfWeek(first);
  const count = Math.round((addDays(startOfWeek(last), 7).getTime() - start.getTime()) / 86_400_000);
  return daysFrom(start, count, ref.getUTCMonth());
}

export function weekGrid(iso: string): CalendarDay[] {
  return daysFrom(startOfWeek(fromIso(iso)), 7, null);
}

// Avança meses mantendo o dia 1 (evita 31/01 + 1 mês cair em março).
export function shiftMonth(iso: string, months: number): string {
  const ref = fromIso(iso);
  return toIso(new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + months, 1)));
}

export function shiftWeek(iso: string, weeks: number): string {
  return toIso(addDays(fromIso(iso), weeks * 7));
}

const inUtc = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { ...options, timeZone: "UTC" }).format(fromIso(iso));

// "outubro de 2026"
export const monthTitle = (iso: string) => inUtc(iso, { month: "long", year: "numeric" });
// "25 de outubro a 31 de outubro"
export function weekTitle(iso: string): string {
  const days = weekGrid(iso);
  return `${inUtc(days[0].iso, { day: "numeric", month: "long" })} a ${inUtc(days[6].iso, { day: "numeric", month: "long" })}`;
}

// "Hoje, sexta, 30 de outubro · nenhum compromisso"
export function todaySummary(iso: string, count: number): string {
  const weekday = inUtc(iso, { weekday: "long" }).replace("-feira", "");
  const commitments = count === 0 ? "nenhum compromisso" : count === 1 ? "1 compromisso" : `${count} compromissos`;
  return `Hoje, ${weekday}, ${inUtc(iso, { day: "numeric", month: "long" })} · ${commitments}`;
}
