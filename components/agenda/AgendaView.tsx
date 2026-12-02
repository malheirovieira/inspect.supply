"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CalendarPlusIcon, ChevronLeftIcon, ChevronRightIcon } from "@/components/layout/shellIcons";
import { PageHeading } from "@/components/ui/redesign/PageHeading";
import { DataCard } from "@/components/ui/redesign/DataCard";
import { FilterBar } from "@/components/ui/redesign/FilterBar";
import { showShellNotice } from "@/components/ui/redesign/ShellNotice";
import { monthGrid, monthTitle, shiftMonth, shiftWeek, todaySummary, weekGrid, weekTitle } from "@/lib/agenda/calendar";
import { AGENDA_CONTENT } from "@/lib/content/supplyContent";
import { cn } from "@/lib/utils";
import type { DeliveryForecast } from "@/services/requisicoes";

type View = "mes" | "semana";

// Agenda (docs/supply-design/telas/Agenda.dc.html). Calendário de verdade
// (navega por mês e semana, marca o dia de hoje); os compromissos são os de
// exemplo em AGENDA_CONTENT até existir cadastro. As previsões de chegada das
// requisições compradas são reais e abrem a requisição.
type CalendarEntry = { date: string; text: string; kind: "event" | "holiday" | "delivery"; href?: string };

export function AgendaView({ today, deliveries = [] }: { today: string; deliveries?: DeliveryForecast[] }) {
  const [view, setView] = useState<View>("mes");
  const [cursor, setCursor] = useState(today);
  const query = (useSearchParams().get("q") ?? "").trim().toLocaleLowerCase("pt-BR");

  const events = useMemo(() => {
    const all: CalendarEntry[] = [
      ...AGENDA_CONTENT.events,
      ...deliveries.map((d) => ({ date: d.date, text: `Chegada ${d.number}`, kind: "delivery" as const, href: `/compras/requisicoes?editar=${d.id}` })),
    ];
    return all.filter((event) => !query || event.text.toLocaleLowerCase("pt-BR").includes(query));
  }, [query, deliveries]);
  const days = view === "mes" ? monthGrid(cursor) : weekGrid(cursor);
  const move = (step: number) => setCursor((current) => (view === "mes" ? shiftMonth(current, step) : shiftWeek(current, step)));
  const unit = view === "mes" ? "mês" : "semana";
  const todayCount = AGENDA_CONTENT.events.filter((event) => event.date === today && event.kind === "event").length;

  return (
    <div className="shell-list supply-agenda" data-agenda>
      <PageHeading
        title="Agenda"
        subtitle={todaySummary(today, todayCount)}
        actions={
          <button type="button" className="shell-btn shell-btn--primary supply-btn" onClick={() => showShellNotice(AGENDA_CONTENT.newDateNotice)}>
            <CalendarPlusIcon size={16} strokeWidth={1.8} />{AGENDA_CONTENT.newDateLabel}
          </button>
        }
      />
      <div className="shell-list__card">
        <DataCard
          label="Calendário"
          toolbar={
            <div className="supply-agenda__toolbar">
              <FilterBar gate title="Agenda" searchPlaceholder={AGENDA_CONTENT.searchPlaceholder} display={{ key: "exibir", options: [{ value: "", label: "Todos" }] }} fields={[{ value: "texto", label: "Compromisso" }]} />
              <div className="supply-agenda__views" role="group" aria-label="Visualização">
                <button type="button" aria-pressed={view === "mes"} onClick={() => setView("mes")}>Mês</button>
                <button type="button" aria-pressed={view === "semana"} onClick={() => setView("semana")}>Semana</button>
              </div>
            </div>
          }
        >
          <div className="supply-agenda__body">
            <div className="supply-agenda__nav">
              <button type="button" className="supply-agenda__step" aria-label={`${view === "mes" ? "Mês" : "Semana"} anterior`} onClick={() => move(-1)}><ChevronLeftIcon size={14} strokeWidth={2} /></button>
              <button type="button" className="supply-agenda__step" aria-label={`Próxim${unit === "mês" ? "o mês" : "a semana"}`} onClick={() => move(1)}><ChevronRightIcon size={14} strokeWidth={2} /></button>
              <button type="button" className="supply-agenda__today" onClick={() => setCursor(today)}>Hoje</button>
              <h2 className="supply-agenda__month">{view === "mes" ? monthTitle(cursor) : weekTitle(cursor)}</h2>
            </div>
            <div className="supply-agenda__scroll">
              <div className="supply-agenda__table">
                <div className="supply-agenda__weekdays">
                  {AGENDA_CONTENT.weekdays.map((name) => <div key={name}>{name}</div>)}
                </div>
                <div className="supply-agenda__days" data-view={view}>
                  {days.map((day) => {
                    const isToday = day.iso === today;
                    return (
                      <div key={day.iso} className={cn("supply-agenda__day", isToday && "is-today")} data-outside={day.outside || undefined} aria-current={isToday ? "date" : undefined}>
                        <div className="supply-agenda__number"><span>{day.day}</span></div>
                        <div className="supply-agenda__events">
                          {events.filter((event) => event.date === day.iso).map((event) => event.href ? (
                            <Link key={event.text} href={event.href} className="supply-agenda__event" data-kind={event.kind} title={`Previsão de chegada da requisição ${event.text.replace("Chegada ", "")}`}>{event.text}</Link>
                          ) : (
                            <div key={event.text} className="supply-agenda__event" data-kind={event.kind} title={event.text}>{event.text}</div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </DataCard>
      </div>
    </div>
  );
}
