import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";

// Tela de autenticação minimalista (login/cadastro, 2026-10-02): fundo
// claro, logo + título acima e o cartão do formulário centralizado.
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-neutral-50 px-4 py-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-neutral-950">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>}
          </div>
        </div>
        {children}
      </div>
    </main>
  );
}
