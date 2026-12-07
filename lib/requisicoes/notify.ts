import { STATUS_LABELS, type ApprovalStage, type Status } from "./lifecycle";

// Aviso no sino a cada mudança de status (especificação, seção 8), para quem
// precisa agir ou acompanhar. Puro — testado em tests/unit/requisicoesNotify.test.ts.
// O servidor resolve cada público em pessoas (services/requisicoesNotify.ts),
// tira quem fez a ação e grava um aviso pessoal com o link da tela certa.

export type Audience = "REQUESTER" | "MANAGERS" | "DIRECTORS" | "BUYERS" | "RECEIVERS";

// Tela que cada público usa para agir.
export const AUDIENCE_PATH: Record<Audience, string> = {
  REQUESTER: "/compras/requisicoes",
  MANAGERS: "/compras/aprovacoes",
  DIRECTORS: "/compras/aprovacoes",
  BUYERS: "/compras/fila",
  RECEIVERS: "/logistica/recebimento",
};

// Quem avisar quando a requisição chega a `to` (stage = etapa de aprovação).
// A ordem conta: quem aparece em dois públicos recebe o link do primeiro.
export function audiences(to: Status, stage: ApprovalStage | null, from: Status | null): Audience[] {
  switch (to) {
    case "EM_APROVACAO": return [stage === "DIRETOR" ? "DIRECTORS" : "MANAGERS"];
    case "AGUARDANDO_COMPRA": return from === "RASCUNHO" || from === "DEVOLVIDA" ? ["BUYERS"] : ["BUYERS", "REQUESTER"];
    case "DEVOLVIDA": return ["REQUESTER"];
    case "COMPRADA": return ["RECEIVERS", "REQUESTER"];
    case "RECEBIDA_PARCIAL": return ["REQUESTER"];
    case "CONCLUIDA": return ["REQUESTER", "BUYERS"];
    case "CANCELADA": return ["REQUESTER"];
    default: return [];
  }
}

// Título e texto curtos (sem valores nem motivos: o detalhe fica na ficha).
// Em aprovação → Em aprovação é a passagem do gestor para a Diretoria, não uma previsão.
export function notificationText(number: string | null, to: Status, stage: ApprovalStage | null, sameStatus: boolean): { title: string; message: string } {
  const name = number ?? "Requisição";
  if (sameStatus && to !== "EM_APROVACAO") return { title: `${name}: previsão alterada`, message: "A previsão de chegada mudou. Abra a requisição para ver a nova data." };
  const label = to === "EM_APROVACAO" && stage ? `aguardando aprovação ${stage === "GESTOR" ? "do gestor" : "da Diretoria"}` : STATUS_LABELS[to].toLowerCase();
  return { title: `${name}: ${label}`, message: `A requisição ${name} agora está ${label}.` };
}
