// Máquina de status das Requisições (docs/docs/requisicoes-especificacao.md,
// seções 3 e 5). Puro — testado em tests/unit/requisicoesLifecycle.test.ts.
// A Server Action monta o contexto com dados do banco e da sessão, chama
// `decide` e só grava se vier { ok: true }; o UPDATE repete o status esperado.
// Valores em centavos (inteiros); datas em AAAA-MM-DD.

export const STATUSES = [
  "RASCUNHO", "DEVOLVIDA", "EM_APROVACAO", "AGUARDANDO_COMPRA", "COMPRADA", "RECEBIDA_PARCIAL", "CONCLUIDA", "CANCELADA",
] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
  RASCUNHO: "Rascunho",
  DEVOLVIDA: "Devolvida",
  EM_APROVACAO: "Em aprovação",
  AGUARDANDO_COMPRA: "Aguardando compra",
  COMPRADA: "Comprada",
  RECEBIDA_PARCIAL: "Recebida parcialmente",
  CONCLUIDA: "Concluída",
  CANCELADA: "Cancelada",
};

// Quem aprova uma requisição em Em aprovação.
export type ApprovalStage = "GESTOR" | "DIRETOR";
// Para onde a requisição vai depois de enviada (ou de uma compra acima do aprovado).
export type Route = "COMPRADOR" | ApprovalStage;

// Alçadas da empresa, em centavos (Parametrização › Alçadas).
export type Limits = { buyer: number; manager: number };

// Papel do solicitante NO SETOR da requisição, guardado no envio.
export type RequesterRole = { isManager: boolean; isDirector: boolean };

// Faixa de aprovação (seção 3 e regras 1 e 2 da seção 5):
// - diretor que pede: direto ao comprador, em qualquer valor;
// - até o limite do comprador: o comprador (inclusive no próprio pedido);
// - gestor que pede: direto ao diretor;
// - até o limite do gestor: o gestor do setor (sem gestor, o diretor);
// - acima: só o diretor.
export function approvalRoute(total: number, limits: Limits, requester: RequesterRole, sectorHasManager: boolean): Route {
  if (requester.isDirector) return "COMPRADOR";
  if (total <= limits.buyer) return "COMPRADOR";
  if (requester.isManager) return "DIRETOR";
  if (total <= limits.manager) return sectorHasManager ? "GESTOR" : "DIRETOR";
  return "DIRETOR";
}

// Limites cadastráveis: inteiros, não negativos e o do gestor ≥ o do comprador.
export function validLimits(limits: Limits): boolean {
  return Number.isInteger(limits.buyer) && Number.isInteger(limits.manager) && limits.buyer >= 0 && limits.manager >= limits.buyer;
}

function routeTarget(route: Route): { status: Status; stage: ApprovalStage | null } {
  return route === "COMPRADOR" ? { status: "AGUARDANDO_COMPRA", stage: null } : { status: "EM_APROVACAO", stage: route };
}

// Quem está agindo, com as permissões já resolvidas para o setor e a empresa
// da requisição (Fase A: setores, membros e permissões).
export type Actor = {
  userId: string;
  canCreate: boolean; // no setor da requisição
  isManager: boolean; // gestor do setor da requisição
  isDirector: boolean; // diretor do setor da requisição
  canBuy: boolean; // na empresa da requisição
  canReceive: boolean; // na empresa da requisição
};

// O que a regra precisa saber da requisição.
export type Requisition = {
  status: Status;
  stage: ApprovalStage | null;
  requesterId: string;
  requesterRole: RequesterRole;
  sectorHasManager: boolean;
  itemCount: number;
  estimatedTotal: number; // centavos
  approvedTotal: number | null; // centavos; null antes da primeira aprovação
  anyReceived: boolean; // algum item com recebimento lançado (saldo > 0)
};

// RECEBER e DESFAZER_RECEBIMENTO trazem o status já calculado por
// lib/requisicoes/receipt.ts a partir dos lançamentos.
export type Action =
  | { type: "ENVIAR" }
  | { type: "APROVAR" }
  | { type: "REPROVAR"; reason: string }
  | { type: "COMPRAR"; purchaseDate: string; forecastDate: string; purchaseTotal: number }
  | { type: "DEVOLVER"; reason: string }
  | { type: "CANCELAR"; reason: string }
  | { type: "ALTERAR_PREVISAO"; forecastDate: string; reason: string }
  | { type: "REABRIR"; reason: string }
  | { type: "RECEBER"; next: Status }
  | { type: "DESFAZER_RECEBIMENTO"; reason: string; next: Status };

export type Context = { today: string; limits: Limits };

// ok: próximo estado + texto do histórico. reapproval = compra acima do aprovado
// voltou para aprovação (a action guarda os valores da compra como os aprovados).
export type Decision =
  | { ok: true; status: Status; stage: ApprovalStage | null; event: string; reapproval?: true }
  | { ok: false; error: string };

export const MIN_REASON = 5;
const REASON_ERROR = `Informe o motivo (pelo menos ${MIN_REASON} caracteres).`;

const fail = (error: string): Decision => ({ ok: false, error });
const go = (status: Status, event: string, stage: ApprovalStage | null = null): Decision => ({ ok: true, status, stage, event });
const reasonOk = (reason: string) => reason.trim().length >= MIN_REASON;
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const brDate = (iso: string) => iso.split("-").reverse().join("/");
const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Edição de cabeçalho e itens: só o dono, em Rascunho ou Devolvida.
export function canEdit(req: Pick<Requisition, "status" | "requesterId">, actor: Pick<Actor, "userId">): boolean {
  return req.requesterId === actor.userId && (req.status === "RASCUNHO" || req.status === "DEVOLVIDA");
}

// Exclusão: só o Rascunho (ainda sem número), e só pelo dono.
export function canDelete(req: Pick<Requisition, "status" | "requesterId">, actor: Pick<Actor, "userId">): boolean {
  return req.requesterId === actor.userId && req.status === "RASCUNHO";
}

// Decide se a ação pode acontecer agora e qual o próximo estado.
// `ctx.today` vem do servidor (São Paulo, lib/agenda/calendar.todayIso).
export function decide(req: Requisition, actor: Actor, action: Action, ctx: Context): Decision {
  const own = req.requesterId === actor.userId;
  const route = (total: number) => routeTarget(approvalRoute(total, ctx.limits, req.requesterRole, req.sectorHasManager));

  switch (action.type) {
    case "ENVIAR": {
      if (req.status !== "RASCUNHO" && req.status !== "DEVOLVIDA") return fail("Só um rascunho ou uma requisição devolvida pode ser enviada.");
      if (!own || !actor.canCreate) return fail("Só quem criou a requisição pode enviá-la.");
      if (req.itemCount < 1) return fail("Adicione ao menos um item antes de enviar.");
      if (req.estimatedTotal <= 0) return fail("O total estimado precisa ser maior que zero.");
      const next = route(req.estimatedTotal);
      const who = next.stage === "GESTOR" ? "o gestor" : next.stage === "DIRETOR" ? "o diretor" : "Compras";
      return go(next.status, `Enviada para ${who}. Total estimado: ${money(req.estimatedTotal)}.`, next.stage);
    }

    case "APROVAR":
    case "REPROVAR": {
      if (req.status !== "EM_APROVACAO" || !req.stage) return fail("Esta requisição não está aguardando aprovação.");
      if (own) return fail("Quem pede não aprova o próprio pedido.");
      const allowed = req.stage === "GESTOR" ? actor.isManager : actor.isDirector;
      if (!allowed) return fail(req.stage === "GESTOR" ? "Só o gestor do setor aprova esta requisição." : "Só o diretor aprova esta requisição.");
      const role = req.stage === "GESTOR" ? "gestor" : "diretor";
      if (action.type === "REPROVAR") {
        if (!reasonOk(action.reason)) return fail(REASON_ERROR);
        return go("DEVOLVIDA", `Reprovada pelo ${role}. Motivo: ${action.reason.trim()}`);
      }
      return go("AGUARDANDO_COMPRA", `Aprovada pelo ${role}.`);
    }

    case "COMPRAR": {
      if (req.status !== "AGUARDANDO_COMPRA") return fail("Só uma requisição aguardando compra pode ser comprada.");
      if (!actor.canBuy) return fail("Você não tem permissão para comprar nesta empresa.");
      if (!isDate(action.purchaseDate) || action.purchaseDate > ctx.today) return fail("Informe a data da compra (hoje ou antes).");
      if (!isDate(action.forecastDate) || action.forecastDate < ctx.today) return fail("A previsão de chegada não pode ser no passado.");
      if (!Number.isInteger(action.purchaseTotal) || action.purchaseTotal <= 0) return fail("Informe o valor da compra de cada item.");
      const reference = req.approvedTotal ?? req.estimatedTotal;
      const bought = `Comprada em ${brDate(action.purchaseDate)}. Previsão de chegada: ${brDate(action.forecastDate)}. Total da compra: ${money(action.purchaseTotal)}.`;
      // Acima do aprovado: nova aprovação pela faixa do valor da compra; na
      // faixa do comprador (ou pedido de diretor), a compra segue.
      if (action.purchaseTotal > reference) {
        const next = route(action.purchaseTotal);
        if (next.stage) {
          return { ok: true, status: next.status, stage: next.stage, reapproval: true, event: `Valor da compra (${money(action.purchaseTotal)}) acima do aprovado (${money(reference)}): nova aprovação.` };
        }
      }
      return go("COMPRADA", bought);
    }

    case "DEVOLVER": {
      if (req.status !== "AGUARDANDO_COMPRA") return fail("Só uma requisição aguardando compra pode ser devolvida.");
      if (!actor.canBuy) return fail("Você não tem permissão para devolver requisições desta empresa.");
      if (!reasonOk(action.reason)) return fail(REASON_ERROR);
      return go("DEVOLVIDA", `Devolvida por Compras. Motivo: ${action.reason.trim()}`);
    }

    case "CANCELAR": {
      if (req.status !== "AGUARDANDO_COMPRA" && req.status !== "EM_APROVACAO") return fail("Só uma requisição em aprovação ou aguardando compra pode ser cancelada.");
      if (!actor.canBuy) return fail("Você não tem permissão para cancelar requisições desta empresa.");
      if (!reasonOk(action.reason)) return fail(REASON_ERROR);
      return go("CANCELADA", `Cancelada. Motivo: ${action.reason.trim()}`);
    }

    case "ALTERAR_PREVISAO": {
      if (req.status !== "COMPRADA" && req.status !== "RECEBIDA_PARCIAL") return fail("Só uma requisição comprada tem previsão de chegada.");
      if (!actor.canBuy) return fail("Você não tem permissão para alterar a previsão.");
      if (!isDate(action.forecastDate) || action.forecastDate < ctx.today) return fail("A previsão de chegada não pode ser no passado.");
      if (!reasonOk(action.reason)) return fail(REASON_ERROR);
      return go(req.status, `Previsão alterada para ${brDate(action.forecastDate)}. Motivo: ${action.reason.trim()}`);
    }

    case "REABRIR": {
      if (!actor.canBuy) return fail("Você não tem permissão para reabrir requisições desta empresa.");
      if (!reasonOk(action.reason)) return fail(REASON_ERROR);
      // Parcial sempre tem algo recebido: reabrir só depois de desfazer os recebimentos.
      if (req.status === "RECEBIDA_PARCIAL") return fail("Já há itens recebidos: desfaça os recebimentos antes de reabrir.");
      if (req.status === "COMPRADA") {
        if (req.anyReceived) return fail("Já há itens recebidos: desfaça os recebimentos antes de reabrir.");
        return go("AGUARDANDO_COMPRA", `Reaberta para nova compra. Motivo: ${action.reason.trim()}`);
      }
      if (req.status === "CANCELADA") {
        const next = route(req.estimatedTotal);
        return go(next.status, `Reaberta após cancelamento. Motivo: ${action.reason.trim()}`, next.stage);
      }
      return fail("Só uma requisição comprada ou cancelada pode ser reaberta.");
    }

    case "RECEBER": {
      if (req.status !== "COMPRADA" && req.status !== "RECEBIDA_PARCIAL") return fail("Só uma requisição comprada pode receber material.");
      if (!actor.canReceive) return fail("Você não tem permissão para registrar recebimentos nesta empresa.");
      if (action.next !== "RECEBIDA_PARCIAL" && action.next !== "CONCLUIDA") return fail("Informe a quantidade recebida de ao menos um item.");
      return go(action.next, action.next === "CONCLUIDA" ? "Recebimento registrado. Todos os itens chegaram." : "Recebimento parcial registrado.");
    }

    case "DESFAZER_RECEBIMENTO": {
      if (req.status !== "CONCLUIDA" && req.status !== "RECEBIDA_PARCIAL") return fail("Não há recebimento para desfazer.");
      if (!actor.canReceive) return fail("Você não tem permissão para desfazer recebimentos nesta empresa.");
      if (!reasonOk(action.reason)) return fail(REASON_ERROR);
      if (action.next !== "COMPRADA" && action.next !== "RECEBIDA_PARCIAL") return fail("Não foi possível recalcular o recebimento.");
      return go(action.next, `Último recebimento desfeito. Motivo: ${action.reason.trim()}`);
    }
  }
}
