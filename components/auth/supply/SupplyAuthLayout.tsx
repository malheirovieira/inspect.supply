import type { ReactNode } from "react";
import Link from "next/link";
import { Inter, Nunito } from "next/font/google";
import "./supply-auth.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-auth-body", display: "swap" });
const nunito = Nunito({ subsets: ["latin"], weight: "800", variable: "--font-auth-logo", display: "swap" });

// Moldura das telas de entrada (login, recuperar e trocar senha), no visual
// do login do Talent. Sem cadastro público: as contas são criadas pelo
// administrador da empresa.
export function SupplyAuthLayout({ title = "Entrar", subtitle = "Use o e-mail e a senha da sua conta.", children }: { title?: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className={`ta-page ${inter.variable} ${nunito.variable}`}>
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
        <span>Inspect Supply © 2026</span>
      </footer>
    </div>
  );
}
