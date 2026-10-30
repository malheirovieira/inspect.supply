import type { ReactNode } from "react";

// Moldura das telas de erro/404 FORA do dashboard (sem menu lateral): o
// estado vazio centralizado na página (D9, docs/DESIGN_SYSTEM.md).
export function StatusPage({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-[var(--background)] p-5 sm:p-7">
      <div className="w-full max-w-lg">{children}</div>
    </main>
  );
}
