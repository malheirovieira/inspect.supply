"use client";

import { useState } from "react";
import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { DocumentIcon, GiftIcon, SparkleIcon, SparklePlusIcon } from "@/components/layout/shellIcons";
import { longDay, sparklinePoints } from "@/lib/novidades/newsBlocks";
import { weekGrid, weekTitle } from "@/lib/agenda/calendar";
import { SUPPORT_URL } from "@/lib/config/support";
import { AGENDA_CONTENT, NEWS_CONTENT as NEWS } from "@/lib/content/supplyContent";
import type { ReleaseNote } from "@/lib/novidades/releaseNotes";
import { cn } from "@/lib/utils";

// Supply News na estrutura do Talent News (NovidadesShell do Talent): título,
// pílulas, faixa de destaque, atualizações, Sua gestão, Insights, Benefícios e
// Conteúdos na faixa escura. Só "Atualizações" é real
// (lib/novidades/releaseNotes.ts); os demais blocos vêm de NEWS_CONTENT, com o
// selo de exemplo, até existirem dados.
// management: Sua gestão e Insights, como no Talent, só para quem administra.
const FIRST_ARTICLES = 6;
const ART_COUNT = 4;
const PARTNER_ART_COUNT = 5;
const MAX_PER_DAY = 3;

function ExampleTag() {
  return <span className="shell-news__example">{NEWS.exampleLabel}</span>;
}

export function NewsBoard({ notes, today, management }: { notes: ReleaseNote[]; today: string; management: boolean }) {
  const [tab, setTab] = useState<string>(NEWS.filters[0].id);
  const [allArticles, setAllArticles] = useState(false);
  const { banner, management: gestao, insights, benefits, articles } = NEWS;
  const showAll = tab === "tudo";
  const showUpdates = showAll || tab === "atualizacoes";
  const showArticles = showAll || tab === "conteudos";
  const showBenefits = showAll || tab === "beneficios";
  const visibleArticles = allArticles ? articles.items : articles.items.slice(0, FIRST_ARTICLES);

  return (
    <div className="fin-content fin-content--news">
      <div className="shell-news" data-novidades-shell>
        <div className="rx-page-heading shell-news__heading">
          <div className="min-w-0">
            <h1 className="rx-page-heading__title shell-news__title">Supply <span className="shell-news__title-accent">News</span></h1>
            <p className="rx-page-heading__subtitle">{NEWS.subtitle}</p>
          </div>
        </div>

        <div role="group" aria-label="Filtrar novidades" className="shell-news__tabs">
          {NEWS.filters.map((item) => (
            <button key={item.id} type="button" className="shell-news__tab" aria-current={tab === item.id ? "page" : undefined} onClick={() => setTab(item.id)} data-news-tab={item.id}>
              {item.label}
            </button>
          ))}
        </div>

        {showUpdates && (
          <section className="shell-news__banner" aria-labelledby="news-destaque" data-news-banner>
            <span className="shell-news__banner-ring" aria-hidden="true" />
            <span className="shell-news__banner-badge" aria-hidden="true"><SparklePlusIcon size={36} strokeWidth={1.5} /></span>
            <div className="shell-news__banner-body">
              <div className="shell-news__banner-kicker">{banner.kicker}</div>
              <h2 id="news-destaque" className="shell-news__banner-title">{banner.title}</h2>
              <p className="shell-news__banner-text">{banner.text}</p>
              <Link href={banner.href} className="shell-news__banner-cta">{banner.cta}</Link>
            </div>
          </section>
        )}

        {showUpdates && (
          <section aria-labelledby="news-atualizacoes" className="shell-news__section" data-news-updates>
            <h2 id="news-atualizacoes" className="shell-news__h2">{NEWS.updatesTitle}</h2>
            <div className="shell-news__grid">
              {notes.map((note) => (
                <article key={note.id} className="shell-news__card shell-news__card--update">
                  <div className="shell-news__update-top">
                    <span className="shell-news__update-icon" aria-hidden="true"><SparkleIcon size={18} strokeWidth={1.7} /></span>
                    {note.tag && <span className="shell-news__tag">{note.tag}</span>}
                  </div>
                  <h3 className="shell-news__card-title">{note.title}</h3>
                  <p className="shell-news__card-text">{note.body}</p>
                  {note.linkUrl && <Link href={note.linkUrl} className="shell-news__card-link">{note.ctaLabel || "Saiba mais"} ›</Link>}
                </article>
              ))}
            </div>
          </section>
        )}

        {showBenefits && (
          <section aria-labelledby="news-beneficios" className="shell-news__section" data-news-benefits>
            <div>
              <h2 id="news-beneficios" className="shell-news__h2">{benefits.title}</h2>
              <div className="shell-news__sub">{benefits.subtitle}</div>
            </div>
            <div className="ini-partners">
              {benefits.items.map((item, index) => (
                <div key={item.id} className="fin-card ini-partner">
                  <span className={`ini-partner__art ini-partner__art--${(index % PARTNER_ART_COUNT) + 1}`}>
                    <span aria-hidden="true" className="ini-partner__blob" />
                    <span aria-hidden="true" className="ini-partner__ring" />
                    <span className="ini-partner__logo" aria-hidden="true"><GiftIcon size={24} strokeWidth={1.6} /></span>
                    <span className="ini-partner__badge">{item.badge}</span>
                  </span>
                  <span className="ini-partner__body">
                    <span className="ini-partner__category">{item.category}</span>
                    <span className="ini-partner__name">{item.name}</span>
                    <span className="ini-partner__desc">{item.description}</span>
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {showAll && management && (
          <section aria-labelledby="news-gestao" className="shell-news__section shell-news__legacy" data-news-gestao>
            <div className="shell-news__section-head">
              <h2 id="news-gestao" className="shell-news__h2">{gestao.title}</h2>
              <ExampleTag />
            </div>
            <div className="ini-gestao">
              <div className="fin-card ini-pending">
                <div className="ini-pending__body">
                  <span className="ini-kicker">{gestao.pendingTitle}</span>
                  <ul className="m-0 flex list-none flex-col p-0">
                    {gestao.pending.map((row) => (
                      <li key={row.id}>
                        <Link href={row.href} className="ini-pending__row">
                          <span aria-hidden="true" className={cn("ini-dot", `ini-dot--${row.tone}`)} />
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="font-medium text-label">{row.title}</span>
                            <span className="ini-muted">{row.detail}</span>
                          </span>
                          <span className="ini-pending__count">{row.count}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="ini-pending__footer">
                  <span />
                  <Link href={gestao.pendingAllHref} className="ini-link">{gestao.pendingAllLabel}</Link>
                </div>
              </div>
              <div className="fin-card ini-pending ini-week" data-mini-calendar>
                <div className="ini-pending__body ini-week__body">
                  <div className="ini-week__head">
                    <span className="ini-kicker">{gestao.agendaTitle}</span>
                    <span className="ini-week__title">{weekTitle(today)}</span>
                  </div>
                  <div className="rx-agenda-week ini-week__grid">
                    {weekGrid(today).map((day, index) => {
                      const events = AGENDA_CONTENT.events.filter((event) => event.date === day.iso);
                      return (
                        <div key={day.iso} role="group" aria-label={longDay(day.iso)} className="rx-agenda-week__day ini-week__day" data-today={day.iso === today || undefined}>
                          <span className="flex items-baseline justify-between">
                            <span className="rx-agenda-week__wd">{AGENDA_CONTENT.weekdays[index]}</span>
                            <span className="rx-agenda-day__num">{day.day}</span>
                          </span>
                          {events.slice(0, MAX_PER_DAY).map((event) => (
                            <span key={event.text} className="rx-agenda-event rx-agenda-event--week ini-week__event" title={event.text}>{event.text}</span>
                          ))}
                          {events.length > MAX_PER_DAY && <span className="ini-muted">+{events.length - MAX_PER_DAY}</span>}
                          {events.length === 0 && <span className="rx-agenda-week__free">{gestao.agendaFree}</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="ini-pending__footer">
                  <span />
                  <Link href={gestao.agendaHref} className="fin-btn fin-btn--secondary fin-btn--sm">{gestao.agendaLabel}</Link>
                </div>
              </div>
            </div>
          </section>
        )}

        {showAll && management && (
          <section aria-labelledby="news-insights" className="shell-news__section shell-news__legacy" data-news-insights>
            <div className="shell-news__section-head">
              <h2 id="news-insights" className="shell-news__h2">{insights.title}</h2>
              <ExampleTag />
            </div>
            <div className="ini-kpis">
              {insights.kpis.map((card) => (
                <div key={card.id} className="fin-card ini-kpi">
                  <span className="ini-muted">{card.label}</span>
                  <div className="flex items-end justify-between gap-2.5">
                    <span className="ini-kpi__value">{card.value}</span>
                    <svg width="96" height="32" viewBox="0 0 96 32" aria-hidden="true" className={cn("ini-kpi__spark", `ini-tone--${card.tone}`)}>
                      <polyline points={sparklinePoints(card.series)} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <span className={cn("ini-kpi__delta", `ini-tone-text--${card.tone}`)}>{card.delta}</span>
                </div>
              ))}
            </div>
            <div className="fin-card ini-insight">
              <span aria-hidden="true" className="ini-insight__icon"><Lightbulb size={18} strokeWidth={1.7} /></span>
              <p className="ini-insight__text"><strong>{insights.insightLead}</strong>{insights.insightText}</p>
              <Link href={insights.insightHref} className="fin-btn fin-btn--secondary fin-btn--sm">{insights.insightCta}</Link>
            </div>
          </section>
        )}

        {showArticles && (
          <section aria-labelledby="news-artigos" className="shell-news__section shell-news__band" data-news-articles>
            <div className="shell-news__section-head">
              <h2 id="news-artigos" className="shell-news__h2">{articles.title}</h2>
              {articles.items.length > FIRST_ARTICLES && (
                <button type="button" className="shell-news__more" aria-expanded={allArticles} onClick={() => setAllArticles((open) => !open)}>
                  {allArticles ? articles.lessLabel : articles.moreLabel}
                </button>
              )}
            </div>
            <ExampleTag />
            <div className="shell-news__grid">
              {visibleArticles.map((article, index) => (
                <div key={article.id} className="shell-news__card shell-news__card--article">
                  <span className="shell-news__art" data-art={(index % ART_COUNT) + 1} aria-hidden="true"><DocumentIcon size={26} strokeWidth={1.5} /></span>
                  <span className="shell-news__art-body">
                    <span className="shell-news__src">{article.kicker}</span>
                    <span className="shell-news__art-title">{article.title}</span>
                    <span className="shell-news__art-desc">{article.body}</span>
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <footer className="ini-footer">
          <span>{NEWS.footerBrand}</span>
          <span>
            {NEWS.footerHelp}{" "}
            <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className="ini-link">
              {NEWS.footerHelpLabel}
              <span className="sr-only"> (WhatsApp, abre em outra aba)</span>
            </a>
          </span>
        </footer>
      </div>
    </div>
  );
}
