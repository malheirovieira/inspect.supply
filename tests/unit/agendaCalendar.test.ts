import { describe, expect, it } from "vitest";
import { monthGrid, monthTitle, shiftMonth, shiftWeek, todayIso, todaySummary, weekGrid, weekTitle } from "@/lib/agenda/calendar";

describe("calendário da Agenda", () => {
  it("outubro de 2026: 35 dias, do domingo 27/09 ao sábado 31/10", () => {
    const days = monthGrid("2026-10-30");
    expect(days).toHaveLength(35);
    expect(days[0]).toEqual({ iso: "2026-09-27", day: 27, outside: true });
    expect(days[4]).toEqual({ iso: "2026-10-01", day: 1, outside: false });
    expect(days[34]).toEqual({ iso: "2026-10-31", day: 31, outside: false });
  });

  it("completa a última semana com o mês seguinte", () => {
    const days = monthGrid("2026-11-15");
    expect(days[0].iso).toBe("2026-11-01");
    expect(days[days.length - 1]).toEqual({ iso: "2026-12-05", day: 5, outside: true });
    expect(days.length % 7).toBe(0);
  });

  it("semana vai de domingo a sábado", () => {
    expect(weekGrid("2026-10-30").map((d) => d.day)).toEqual([25, 26, 27, 28, 29, 30, 31]);
    expect(weekTitle("2026-10-30")).toBe("25 de outubro a 31 de outubro");
  });

  it("navega por mês sem pular fevereiro e por semana", () => {
    expect(shiftMonth("2026-01-31", 1)).toBe("2026-02-01");
    expect(shiftMonth("2026-01-15", -1)).toBe("2025-12-01");
    expect(shiftWeek("2026-10-30", 1)).toBe("2026-11-06");
  });

  it("textos em português", () => {
    expect(monthTitle("2026-10-30")).toBe("outubro de 2026");
    expect(todaySummary("2026-10-30", 0)).toBe("Hoje, sexta, 30 de outubro · nenhum compromisso");
    expect(todaySummary("2026-10-30", 1)).toContain("1 compromisso");
    expect(todaySummary("2026-10-30", 3)).toContain("3 compromissos");
  });

  it("hoje é o dia de São Paulo, não o de UTC", () => {
    expect(todayIso(new Date("2026-10-31T02:00:00Z"))).toBe("2026-10-30");
    expect(todayIso(new Date("2026-10-31T03:00:00Z"))).toBe("2026-10-31");
  });
});
