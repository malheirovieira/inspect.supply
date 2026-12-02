import type { ReactNode } from "react";
import Link from "next/link";
import { LOGIN_CONTENT } from "@/lib/content/supplyContent";
import "./supply-auth.css";

// Moldura das telas de entrada (docs/supply-design/telas/Main.dc.html), no
// visual do login do Talent. Os controles de janela do design só existem no
// app desktop: quem os desenha é o wrapper Electron.
export function SupplyAuthLayout({ title = "Entrar", subtitle, children }: { title?: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="ta-page">
      <header className="ta-header">
        <Link className="ta-logo" href="/login" aria-label="Supply – página inicial">Supply</Link>
      </header>
      <main className="ta-main">
        <section className="ta-card" aria-labelledby="auth-title">
          <h1 id="auth-title" className="ta-title">{title}</h1>
          {subtitle && <p className="ta-subtitle">{subtitle}</p>}
          {children}
        </section>
      </main>
      <footer className="ta-footer">
        <span>{LOGIN_CONTENT.copyright}</span>
        {LOGIN_CONTENT.footerLinks.map((link) => <a key={link.label} href={link.href}>{link.label}</a>)}
      </footer>
    </div>
  );
}
