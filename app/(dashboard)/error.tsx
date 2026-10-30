"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

// Erro inesperado numa tela: a moldura (barra do topo e de módulos) continua,
// e no lugar da tela aparece o estado vazio com "Tentar de novo" — em vez da
// página genérica do Next.
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="fin-content">
      <EmptyState
        icon={AlertTriangle}
        title="Algo deu errado"
        description={`Não foi possível carregar esta tela. Tente de novo; se continuar, fale com o suporte${
          error.digest ? ` informando o código ${error.digest}` : ""
        }.`}
        action={
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button type="button" onClick={reset}>
              Tentar de novo
            </Button>
            <Link href="/dashboard" className="fin-btn fin-btn--secondary">
              Voltar ao início
            </Link>
          </div>
        }
      />
    </div>
  );
}
