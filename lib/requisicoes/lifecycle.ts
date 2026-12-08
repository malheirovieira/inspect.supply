// Máquina de status das Requisições (docs/docs/requisicoes-especificacao.md,
// seções 3 e 5). Puro — testado em tests/unit/requisicoesLifecycle.test.ts.
// A Server Action monta o contexto com dados do banco e da sessão, chama
// `decide` e só grava se vier { ok: true }; o UPDATE repete o status esperado.
// Valores em centavos (inteiros); datas em AAAA-MM-DD.

export const STATUSES = [
  "RASCUNHO", "DEVOLVIDA", "EM_APROVACAO", "AGUARDANDO_COMPRA", "COMPRADA", "RECEBIDA_PARCIAL", "CONCLUIDA", "CANCELADA",
  // Recusada pelo gestor ou pela Diretoria no app desktop (migration 0010, 08/12/2026): encerra o pedido.
  "RECUSADA",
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
  RECUSADA: "Recusada",
};

// Quem aprova uma requisição em Em aprovação. No envio, a aprovação tem duas etapas
// (decisão de 04/12/2026): primeiro o gestor (chefe) do setor, depois a Diretoria
// da empresa (business_unit_members.is_director), sempre por duas pessoas diferentes. Na nova aprovação por compra acima do aprovado vale
// uma etapa só, pela faixa do valor.
export type ApprovalStage = "GESTOR" | "DIRETOR";
// Para onde a requisição vai depois de enviada (ou de uma compra acima do aprovado).
export type Route = "COMPRADOR" | ApprovalStage;

// Alçadas da empresa, em centavos (Parametrização › Alçadas).
export type Limits = { buyer: number; manager: number };

// Papel do solicitante na requisição, guardado no envio: gestor do setor e Diretoria da empresa.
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

// Primeira etapa no envio, no reenvio e na reabertura de uma cancelada
// (decisões de 04/12/2026): todo valor passa pelo gestor e depois pela Diretoria.
// - diretor que pede: direto a Compras, sem aprovação (decisão de 04/11/2026, mantida);
// - gestor que pede (não aprova o próprio pedido) ou setor sem gestor: direto à Diretoria;
// - os demais: o gestor do setor.
export function submissionRoute(requester: RequesterRole, sectorHasManager: boolean): Route {
  if (requester.isDirector) return "COMPRADOR";
  if (requester.isManager || !sectorHasManager) return "DIRETOR";
  return "GESTOR";
}

// Etapa em que a requisição está, para a ficha. null quando não há etapa a mostrar.
export function stepText(status: Status, stage: ApprovalStage | null, reapproval = false): string | null {
  if (status === "EM_APROVACAO" && reapproval) return `Valor da compra acima do aprovado: aguardando ${stage === "GESTOR" ? "o gestor do setor" : "a Diretoria"}`;
  if (status === "EM_APROVACAO") return stage === "GESTOR" ? "Aguardando o gestor do setor (1ª aprovação; depois vai para a Diretoria)" : "Aguardando a Diretoria (última aprovação antes de Compras)";
  if (status === "AGUARDANDO_COMPRA") return "Liberada para Compras";
  return null;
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
  isDirector: boolean; // Diretoria da empresa da requisição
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
  // centavos; em Em aprovação, preenchido = nova aprovação por compra acima do aprovado (uma etapa só)
  purchaseTotal?: number | null;
  // quem aprovou a etapa do gestor nesta rodada (managerApprover); a Diretoria é outra pessoa
  managerApproverId?: string | null;
};

// Quem aprovou a etapa do gestor na rodada atual, a partir do histórico (em ordem). A rodada
// começa no último evento que entrou em Em aprovação vindo de outro status; a aprovação do
// gestor é o evento Em aprovação → Em aprovação depois dele. null = ninguém aprovou como gestor.
export function managerApprover(events: readonly { fromStatus: string | null; toStatus: string; actorId: string | null }[]): string | null {
  let approver: string | null = null;
  for (const e of events) {
    if (e.toStatus !== "EM_APROVACAO") { approver = null; continue; }
    approver = e.fromStatus === "EM_APROVACAO" ? e.actorId : null;
  }
  return approver;
}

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
  // Faixa de valor: só a nova aprovação por compra acima do aprovado.
  const route = (total: number) => routeTarget(approvalRoute(total, ctx.limits, req.requesterRole, req.sectorHasManager));
  // Envio, reenvio e reabertura: gestor e depois Diretoria.
  const submission = routeTarget(submissionRoute(req.requesterRole, req.sectorHasManager));

  switch (action.type) {
    case "ENVIAR": {
      if (req.status !== "RASCUNHO" && req.status !== "DEVOLVIDA") return fail("Só um rascunho ou uma requisição devolvida pode ser enviada.");
      if (!own || !actor.canCreate) return fail("Só quem criou a requisição pode enviá-la.");
      if (req.itemCount < 1) return fail("Adicione ao menos um item antes de enviar.");
      if (req.estimatedTotal <= 0) return fail("O total estimado precisa ser maior que zero.");
      const total = money(req.estimatedTotal);
      return submission.stage
        ? go(submission.status, `Enviada para aprovação ${submission.stage === "GESTOR" ? "do gestor do setor" : "da Diretoria"}. Total estimado: ${total}.`, submission.stage)
        : go(submission.status, `Enviada pelo diretor do setor direto para Compras (sem aprovação). Total estimado: ${total}.`);
    }

    case "APROVAR":
    case "REPROVAR": {
      if (req.status !== "EM_APROVACAO" || !req.stage) return fail("Esta requisição não está aguardando aprovação.");
      if (own) return fail("Quem pede não aprova o próprio pedido.");
      const gestor = req.stage === "GESTOR";
      const allowed = gestor ? actor.isManager : actor.isDirector;
      if (!allowed) return fail(gestor ? "Só o gestor do setor aprova esta etapa." : "Só a Diretoria da empresa aprova esta etapa.");
      // Sempre duas pessoas: quem aprovou como gestor não decide pela Diretoria.
      if (!gestor && req.managerApproverId && req.managerApproverId === actor.userId) return fail("Você já aprovou esta requisição como gestor: a Diretoria precisa ser outra pessoa.");
      // O histórico diz a etapa; quem decidiu e quando ficam no próprio registro do evento.
      const by = gestor ? "pelo gestor do setor" : "pela Diretoria";
      if (action.type === "REPROVAR") {
        if (!reasonOk(action.reason)) return fail(REASON_ERROR);
        return go("DEVOLVIDA", `Reprovada ${by}. Motivo: ${action.reason.trim()}`);
      }
      // Nova aprovação por compra acima do aprovado: uma etapa só (regra de compra preservada).
      if (req.purchaseTotal != null) return go("AGUARDANDO_COMPRA", `Valor da compra aprovado ${by}. Liberada para Compras.`);
      // Envio: o gestor aprova e a requisição segue para a Diretoria.
      if (gestor) return go("EM_APROVACAO", "Aprovada pelo gestor do setor. Segue para aprovação da Diretoria.", "DIRETOR");
      return go("AGUARDANDO_COMPRA", "Aprovada pela Diretoria. Liberada para Compras.");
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
      // Cancelada: a aprovação recomeça como num reenvio (decisão de 04/12/2026).
      if (req.status === "CANCELADA") return go(submission.status, `Reaberta após cancelamento. Motivo: ${action.reason.trim()}`, submission.stage);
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
