"use client";

import "./globals.css";
import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusPage } from "@/components/layout/StatusPage";

// Código desatualizado no navegador (aba aberta durante um deploy/reinício
// do servidor): o pedaço de JS pedido não existe mais.
function isStaleCodeError(error: Error): boolean {
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module/i.test(`${error.name} ${error.message}`);
}

const RELOAD_FLAG = "inspect-supply:global-error-reload";

// Último recurso (D9): erro no próprio layout raiz. Substitui o layout
// inteiro, por isso tem <html>/<body> e importa o CSS de novo.
// "Tentar de novo" recarrega a página (o reset() do React não resolve erro de
// código desatualizado); se for esse o caso, já recarrega sozinho UMA vez.
export default function GlobalError({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (!isStaleCodeError(error)) return;
    try {
      if (sessionStorage.getItem(RELOAD_FLAG)) return; // já tentou: não entra em loop
      sessionStorage.setItem(RELOAD_FLAG, "1");
      window.location.reload();
    } catch {
      // sessionStorage indisponível: fica na tela, com o botão.
    }
  }, [error]);

  return (
    <html lang="pt-BR">
      <body>
        <StatusPage>
          <EmptyState
            icon={AlertTriangle}
            title="Algo deu errado"
            description={`O Supply não conseguiu carregar. Tente de novo em instantes${
              error.digest ? ` (código ${error.digest})` : ""
            }.`}
            action={
              <Button
                type="button"
                onClick={() => {
                  try {
                    sessionStorage.removeItem(RELOAD_FLAG);
                  } catch {}
                  window.location.reload();
                }}
                className="mt-2"
              >
                Tentar de novo
              </Button>
            }
          />
        </StatusPage>
      </body>
    </html>
  );
}
