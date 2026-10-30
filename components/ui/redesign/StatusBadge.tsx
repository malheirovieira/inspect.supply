import { cn } from "@/lib/utils";

// Badge de status do redesign do Recrutamento (seção 2.5 da especificação):
// fundo BRANCO + borda colorida + bolinha + texto colorido — nunca fundo
// cheio. A cor nunca é o único sinal: sempre há texto. Tons:
//   success = "Aberta", "No prazo", "Contratado";
//   info    = "Vaga preenchida", "Em processo", etapas;
//   danger  = "Atrasada", "Reprovado", "Não recomendado";
//   neutral = "Encerrada", "Rascunho", "Inativo", "Demitido";
//   leave   = "Afastado" — rosa da marca, nunca laranja/âmbar (Fase 3 do
//             redesenho, seção 5 da especificação).
export type StatusTone = "success" | "info" | "danger" | "neutral" | "leave";

export function StatusBadge({ tone, children, className }: { tone: StatusTone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("rx-status", `rx-status--${tone}`, className)} data-status-tone={tone}>
      {children}
    </span>
  );
}
