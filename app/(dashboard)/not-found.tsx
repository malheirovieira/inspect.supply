import Link from "next/link";
import { SearchX } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

// Item que não existe (ou não é desta empresa) numa tela do dashboard —
// notFound() nas páginas cai aqui, dentro da moldura.
export default function DashboardNotFound() {
  return (
    <div className="fin-content">
      <EmptyState
        icon={SearchX}
        title="Página não encontrada"
        description="O endereço pode estar errado, ou o item foi removido."
        action={
          <Link href="/dashboard" className="fin-btn fin-btn--primary mt-2">
            Voltar ao início
          </Link>
        }
      />
    </div>
  );
}
