import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/session";
import { SparkleIcon } from "@/components/layout/shellIcons";
import { releaseNotes } from "@/lib/novidades/releaseNotes";

export const metadata: Metadata = { title: "Supply News - Supply" };

// Supply News: as novidades do sistema (lib/novidades/releaseNotes.ts), no
// visual do Talent News. Abre depois do login e não volta pelo menu até o
// próximo login (startupOnly em lib/config/supplyModules.ts).
export default async function NovidadesPage() {
  await requireSession();
  const notes = releaseNotes();
  return (
    <div className="fin-content fin-content--news">
      <div className="shell-news" data-novidades-shell>
        <div className="rx-page-heading shell-news__heading">
          <div className="min-w-0">
            <h1 className="rx-page-heading__title shell-news__title">
              Supply <span className="shell-news__title-accent">News</span>
            </h1>
            <p className="rx-page-heading__subtitle">Novidades e atualizações do Supply</p>
          </div>
        </div>

        <section aria-labelledby="news-atualizacoes" className="shell-news__section" data-news-updates>
          <h2 id="news-atualizacoes" className="shell-news__h2">
            Atualizações do Supply
          </h2>
          <div className="shell-news__grid">
            {notes.map((n) => (
              <article key={n.id} className="shell-news__card shell-news__card--update">
                <div className="shell-news__update-top">
                  <span className="shell-news__update-icon" aria-hidden="true">
                    <SparkleIcon size={18} strokeWidth={1.7} />
                  </span>
                  {n.tag && <span className="shell-news__tag">{n.tag}</span>}
                </div>
                <h3 className="shell-news__card-title">{n.title}</h3>
                <p className="shell-news__card-text">{n.body}</p>
                {n.linkUrl && (
                  <Link href={n.linkUrl} className="shell-news__card-link">
                    {n.ctaLabel || "Saiba mais"} ›
                  </Link>
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
