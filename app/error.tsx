"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusPage } from "@/components/layout/StatusPage";

// Erro inesperado fora do dashboard (login, páginas públicas de vaga,
// avaliação, pesquisa de saída) — D9, no lugar da página genérica do Next.
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <StatusPage>
      <EmptyState
        icon={AlertTriangle}
        title="Algo deu errado"
        description={`Não foi possível carregar esta página. Tente de novo em instantes${
          error.digest ? ` (código ${error.digest})` : ""
        }.`}
        action={
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button type="button" onClick={reset}>
              Tentar de novo
            </Button>
            <Link href="/" className="fin-btn fin-btn--secondary">
              Página inicial
            </Link>
          </div>
        }
      />
    </StatusPage>
  );
}
