import Link from "next/link";
import { SearchX } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusPage } from "@/components/layout/StatusPage";

// Endereço que não existe em lugar nenhum do sistema (D9) — substitui a
// página "404 This page could not be found" do Next.
export default function NotFound() {
  return (
    <StatusPage>
      <EmptyState
        icon={SearchX}
        title="Página não encontrada"
        description="O endereço pode estar errado, ou a página foi removida."
        action={
          <Link href="/dashboard" className="fin-btn fin-btn--primary mt-2">
            Ir para o início
          </Link>
        }
      />
    </StatusPage>
  );
}
