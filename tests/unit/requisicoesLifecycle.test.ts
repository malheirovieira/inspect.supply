import { describe, expect, it } from "vitest";
import {
  STATUSES, STATUS_LABELS, approvalRoute, canDelete, canEdit, decide, validLimits,
  type Action, type Actor, type Requisition, type Status,
} from "@/lib/requisicoes/lifecycle";

const limits = { buyer: 50_000, manager: 1_000_000 }; // R$ 500 e R$ 10.000
const ctx = { today: "2026-11-04", limits };
const plain = { isManager: false, isDirector: false };

const req = (over: Partial<Requisition> = {}): Requisition => ({
  status: "RASCUNHO", stage: null, requesterId: "ana", requesterRole: plain, sectorHasManager: true,
  itemCount: 2, estimatedTotal: 200_000, approvedTotal: null, anyReceived: false, ...over,
});
const actor = (over: Partial<Actor> = {}): Actor => ({
  userId: "ana", canCreate: true, isManager: false, isDirector: false, canBuy: false, canReceive: false, ...over,
});
const requester = actor();
const manager = actor({ userId: "gil", isManager: true });
const director = actor({ userId: "dora", isDirector: true });
const buyer = actor({ userId: "caio", canBuy: true, canReceive: true });
const reason = "Fornecedor sem estoque";

const next = (r: Requisition, a: Actor, action: Action) => {
  const d = decide(r, a, action, ctx);
  if (!d.ok) throw new Error(d.error);
  return d;
};
const error = (r: Requisition, a: Actor, action: Action) => {
  const d = decide(r, a, action, ctx);
  if (d.ok) throw new Error(`deveria bloquear, foi para ${d.status}`);
  return d.error;
};

describe("faixa de aprovação (alçadas por empresa)", () => {
  it("até o limite do comprador, vai direto para Compras", () => {
    expect(approvalRoute(50_000, limits, plain, true)).toBe("COMPRADOR");
    expect(approvalRoute(1, limits, plain, true)).toBe("COMPRADOR");
  });

  it("acima do comprador e até o limite do gestor, o gestor", () => {
    expect(approvalRoute(50_001, limits, plain, true)).toBe("GESTOR");
    expect(approvalRoute(1_000_000, limits, plain, true)).toBe("GESTOR");
  });

  it("acima do limite do gestor, só o diretor", () => {
    expect(approvalRoute(1_000_001, limits, plain, true)).toBe("DIRETOR");
  });

  it("gestor que pede vai direto ao diretor (acima da alçada do comprador)", () => {
    const role = { isManager: true, isDirector: false };
    expect(approvalRoute(60_000, limits, role, true)).toBe("DIRETOR");
    expect(approvalRoute(40_000, limits, role, true)).toBe("COMPRADOR");
  });

  it("diretor que pede vai direto ao comprador, em qualquer valor", () => {
    expect(approvalRoute(99_000_000, limits, { isManager: false, isDirector: true }, true)).toBe("COMPRADOR");
  });

  it("setor sem gestor: a faixa do gestor vai para o diretor", () => {
    expect(approvalRoute(60_000, limits, plain, false)).toBe("DIRETOR");
  });

  it("limites válidos: inteiros, não negativos, gestor ≥ comprador", () => {
    expect(validLimits(limits)).toBe(true);
    expect(validLimits({ buyer: 0, manager: 0 })).toBe(true);
    expect(validLimits({ buyer: 2_000, manager: 1_000 })).toBe(false);
    expect(validLimits({ buyer: -1, manager: 10 })).toBe(false);
    expect(validLimits({ buyer: 1.5, manager: 10 })).toBe(false);
  });
});

describe("envio", () => {
  it("rascunho na faixa do gestor vai para aprovação do gestor", () => {
    expect(next(req(), requester, { type: "ENVIAR" })).toMatchObject({ status: "EM_APROVACAO", stage: "GESTOR" });
  });

  it("na faixa do comprador, vai para Aguardando compra", () => {
    expect(next(req({ estimatedTotal: 30_000 }), requester, { type: "ENVIAR" })).toMatchObject({ status: "AGUARDANDO_COMPRA", stage: null });
  });

  it("devolvida pode ser reenviada, e a faixa é recalculada", () => {
    expect(next(req({ status: "DEVOLVIDA", estimatedTotal: 2_000_000 }), requester, { type: "ENVIAR" })).toMatchObject({ status: "EM_APROVACAO", stage: "DIRETOR" });
  });

  it("bloqueia sem itens, com total zero, por outra pessoa ou fora do rascunho", () => {
    expect(error(req({ itemCount: 0 }), requester, { type: "ENVIAR" })).toMatch(/ao menos um item/);
    expect(error(req({ estimatedTotal: 0 }), requester, { type: "ENVIAR" })).toMatch(/maior que zero/);
    expect(error(req(), manager, { type: "ENVIAR" })).toMatch(/Só quem criou/);
    expect(error(req(), actor({ canCreate: false }), { type: "ENVIAR" })).toMatch(/Só quem criou/);
    expect(error(req({ status: "EM_APROVACAO", stage: "GESTOR" }), requester, { type: "ENVIAR" })).toMatch(/rascunho/);
  });
});

describe("aprovação e reprovação", () => {
  const waitingManager = req({ status: "EM_APROVACAO", stage: "GESTOR" });
  const waitingDirector = req({ status: "EM_APROVACAO", stage: "DIRETOR" });

  it("gestor aprova a etapa do gestor; diretor, a do diretor", () => {
    expect(next(waitingManager, manager, { type: "APROVAR" })).toMatchObject({ status: "AGUARDANDO_COMPRA" });
    expect(next(waitingDirector, director, { type: "APROVAR" })).toMatchObject({ status: "AGUARDANDO_COMPRA" });
  });

  it("cada um só aprova a própria etapa", () => {
    expect(error(waitingManager, director, { type: "APROVAR" })).toMatch(/gestor do setor/);
    expect(error(waitingDirector, manager, { type: "APROVAR" })).toMatch(/diretor/);
    expect(error(waitingManager, buyer, { type: "APROVAR" })).toMatch(/gestor do setor/);
  });

  it("ninguém aprova o próprio pedido", () => {
    expect(error(waitingManager, actor({ isManager: true }), { type: "APROVAR" })).toMatch(/próprio pedido/);
  });

  it("reprovar devolve ao solicitante e exige motivo", () => {
    expect(next(waitingManager, manager, { type: "REPROVAR", reason })).toMatchObject({ status: "DEVOLVIDA", stage: null });
    expect(error(waitingManager, manager, { type: "REPROVAR", reason: "  não " })).toMatch(/motivo/);
  });

  it("não aprova o que não está em aprovação", () => {
    expect(error(req({ status: "AGUARDANDO_COMPRA" }), manager, { type: "APROVAR" })).toMatch(/aguardando aprovação/);
  });
});

describe("compra", () => {
  const waiting = req({ status: "AGUARDANDO_COMPRA", approvedTotal: 200_000 });
  const buy = (purchaseTotal: number, over: Partial<Extract<Action, { type: "COMPRAR" }>> = {}): Action => ({
    type: "COMPRAR", purchaseDate: "2026-11-04", forecastDate: "2026-11-20", purchaseTotal, ...over,
  });

  it("comprador compra dentro do aprovado", () => {
    const d = next(waiting, buyer, buy(200_000));
    expect(d).toMatchObject({ status: "COMPRADA" });
    expect(d.ok && d.event).toContain("20/11/2026");
  });

  it("exige permissão, previsão a partir de hoje e data da compra até hoje", () => {
    expect(error(waiting, requester, buy(200_000))).toMatch(/permissão para comprar/);
    expect(error(waiting, buyer, buy(200_000, { forecastDate: "2026-11-03" }))).toMatch(/passado/);
    expect(error(waiting, buyer, buy(200_000, { purchaseDate: "2026-11-05" }))).toMatch(/data da compra/);
    expect(error(waiting, buyer, buy(0))).toMatch(/valor da compra/);
  });

  it("acima do aprovado volta para nova aprovação pela faixa do novo valor", () => {
    expect(next(waiting, buyer, buy(250_000))).toMatchObject({ status: "EM_APROVACAO", stage: "GESTOR", reapproval: true });
    expect(next(waiting, buyer, buy(1_500_000))).toMatchObject({ status: "EM_APROVACAO", stage: "DIRETOR", reapproval: true });
  });

  it("acima do aprovado mas ainda na faixa do comprador, a compra segue", () => {
    const small = req({ status: "AGUARDANDO_COMPRA", estimatedTotal: 30_000, approvedTotal: null });
    expect(next(small, buyer, buy(45_000))).toMatchObject({ status: "COMPRADA" });
  });

  it("pedido de diretor não volta para aprovação", () => {
    const fromDirector = req({ status: "AGUARDANDO_COMPRA", requesterRole: { isManager: false, isDirector: true }, approvedTotal: 5_000_000 });
    expect(next(fromDirector, buyer, buy(9_000_000))).toMatchObject({ status: "COMPRADA" });
  });

  it("comprador compra o próprio pedido dentro da alçada dele", () => {
    const own = req({ status: "AGUARDANDO_COMPRA", requesterId: "caio", estimatedTotal: 40_000 });
    expect(next(own, buyer, buy(40_000))).toMatchObject({ status: "COMPRADA" });
  });
});

describe("devolver, cancelar, previsão e reabrir", () => {
  it("Compras devolve o que aguarda compra, com motivo", () => {
    expect(next(req({ status: "AGUARDANDO_COMPRA" }), buyer, { type: "DEVOLVER", reason })).toMatchObject({ status: "DEVOLVIDA" });
    expect(error(req({ status: "COMPRADA" }), buyer, { type: "DEVOLVER", reason })).toMatch(/aguardando compra/);
  });

  it("cancela em aprovação ou aguardando compra, com motivo", () => {
    expect(next(req({ status: "EM_APROVACAO", stage: "GESTOR" }), buyer, { type: "CANCELAR", reason })).toMatchObject({ status: "CANCELADA" });
    expect(next(req({ status: "AGUARDANDO_COMPRA" }), buyer, { type: "CANCELAR", reason })).toMatchObject({ status: "CANCELADA" });
    expect(error(req({ status: "COMPRADA" }), buyer, { type: "CANCELAR", reason })).toMatch(/cancelada/);
    expect(error(req({ status: "AGUARDANDO_COMPRA" }), requester, { type: "CANCELAR", reason })).toMatch(/permissão/);
    expect(error(req({ status: "AGUARDANDO_COMPRA" }), buyer, { type: "CANCELAR", reason: "" })).toMatch(/motivo/);
  });

  it("altera a previsão mantendo o status; nunca para o passado", () => {
    const action: Action = { type: "ALTERAR_PREVISAO", forecastDate: "2026-12-01", reason };
    expect(next(req({ status: "COMPRADA" }), buyer, action)).toMatchObject({ status: "COMPRADA" });
    expect(next(req({ status: "RECEBIDA_PARCIAL" }), buyer, action)).toMatchObject({ status: "RECEBIDA_PARCIAL" });
    expect(error(req({ status: "COMPRADA" }), buyer, { ...action, forecastDate: "2026-11-01" })).toMatch(/passado/);
  });

  it("reabre comprada sem nada recebido para nova compra", () => {
    expect(next(req({ status: "COMPRADA" }), buyer, { type: "REABRIR", reason })).toMatchObject({ status: "AGUARDANDO_COMPRA" });
    expect(error(req({ status: "RECEBIDA_PARCIAL", anyReceived: true }), buyer, { type: "REABRIR", reason })).toMatch(/desfaça os recebimentos/);
    expect(error(req({ status: "COMPRADA", anyReceived: true }), buyer, { type: "REABRIR", reason })).toMatch(/desfaça os recebimentos/);
  });

  it("reabre cancelada recalculando a faixa", () => {
    expect(next(req({ status: "CANCELADA" }), buyer, { type: "REABRIR", reason })).toMatchObject({ status: "EM_APROVACAO", stage: "GESTOR" });
    expect(next(req({ status: "CANCELADA", estimatedTotal: 10_000 }), buyer, { type: "REABRIR", reason })).toMatchObject({ status: "AGUARDANDO_COMPRA" });
  });

  it("concluída não reabre direto (só desfazendo o recebimento)", () => {
    expect(error(req({ status: "CONCLUIDA", anyReceived: true }), buyer, { type: "REABRIR", reason })).toMatch(/comprada ou cancelada/);
  });
});

describe("recebimento", () => {
  it("registra parcial ou concluída a partir de comprada ou parcial", () => {
    expect(next(req({ status: "COMPRADA" }), buyer, { type: "RECEBER", next: "RECEBIDA_PARCIAL" })).toMatchObject({ status: "RECEBIDA_PARCIAL" });
    expect(next(req({ status: "RECEBIDA_PARCIAL" }), buyer, { type: "RECEBER", next: "CONCLUIDA" })).toMatchObject({ status: "CONCLUIDA" });
  });

  it("bloqueia sem permissão, fora de comprada ou sem nada recebido", () => {
    expect(error(req({ status: "COMPRADA" }), requester, { type: "RECEBER", next: "CONCLUIDA" })).toMatch(/permissão/);
    expect(error(req({ status: "AGUARDANDO_COMPRA" }), buyer, { type: "RECEBER", next: "CONCLUIDA" })).toMatch(/comprada/);
    expect(error(req({ status: "COMPRADA" }), buyer, { type: "RECEBER", next: "COMPRADA" })).toMatch(/ao menos um item/);
  });

  it("desfazer o último recebimento exige motivo e recalcula", () => {
    expect(next(req({ status: "CONCLUIDA" }), buyer, { type: "DESFAZER_RECEBIMENTO", reason, next: "RECEBIDA_PARCIAL" })).toMatchObject({ status: "RECEBIDA_PARCIAL" });
    expect(next(req({ status: "RECEBIDA_PARCIAL" }), buyer, { type: "DESFAZER_RECEBIMENTO", reason, next: "COMPRADA" })).toMatchObject({ status: "COMPRADA" });
    expect(error(req({ status: "COMPRADA" }), buyer, { type: "DESFAZER_RECEBIMENTO", reason, next: "COMPRADA" })).toMatch(/Não há recebimento/);
  });
});

describe("edição e exclusão", () => {
  it("só o dono edita, e só em rascunho ou devolvida", () => {
    expect(canEdit(req(), requester)).toBe(true);
    expect(canEdit(req({ status: "DEVOLVIDA" }), requester)).toBe(true);
    expect(canEdit(req({ status: "EM_APROVACAO" }), requester)).toBe(false);
    expect(canEdit(req(), manager)).toBe(false);
  });

  it("só o rascunho é excluído, e só pelo dono", () => {
    expect(canDelete(req(), requester)).toBe(true);
    expect(canDelete(req({ status: "DEVOLVIDA" }), requester)).toBe(false);
    expect(canDelete(req(), buyer)).toBe(false);
  });
});

describe("cobertura da máquina", () => {
  it("todo status tem rótulo", () => {
    for (const status of STATUSES) expect(STATUS_LABELS[status]).toBeTruthy();
  });

  // Matriz: de cada status, só as ações previstas na especificação passam.
  it("ações fora do status esperado são sempre bloqueadas", () => {
    const allowed: Record<Status, Action["type"][]> = {
      RASCUNHO: ["ENVIAR"],
      DEVOLVIDA: ["ENVIAR"],
      EM_APROVACAO: ["APROVAR", "REPROVAR", "CANCELAR"],
      AGUARDANDO_COMPRA: ["COMPRAR", "DEVOLVER", "CANCELAR"],
      COMPRADA: ["ALTERAR_PREVISAO", "REABRIR", "RECEBER"],
      RECEBIDA_PARCIAL: ["ALTERAR_PREVISAO", "RECEBER", "DESFAZER_RECEBIMENTO"],
      CONCLUIDA: ["DESFAZER_RECEBIMENTO"],
      CANCELADA: ["REABRIR"],
    };
    const actions: Action[] = [
      { type: "ENVIAR" }, { type: "APROVAR" }, { type: "REPROVAR", reason },
      { type: "COMPRAR", purchaseDate: "2026-11-04", forecastDate: "2026-11-20", purchaseTotal: 200_000 },
      { type: "DEVOLVER", reason }, { type: "CANCELAR", reason },
      { type: "ALTERAR_PREVISAO", forecastDate: "2026-11-20", reason }, { type: "REABRIR", reason },
      { type: "RECEBER", next: "RECEBIDA_PARCIAL" }, { type: "DESFAZER_RECEBIMENTO", reason, next: "COMPRADA" },
    ];
    // Um "superusuário" de teste com todas as permissões, diferente do solicitante
    // (o envio usa o próprio solicitante).
    const everyone = actor({ userId: "x", isManager: true, isDirector: true, canBuy: true, canReceive: true });
    for (const status of STATUSES) {
      const r = req({ status, stage: status === "EM_APROVACAO" ? "GESTOR" : null, approvedTotal: 200_000 });
      for (const action of actions) {
        const who = action.type === "ENVIAR" ? requester : everyone;
        const d = decide(r, who, action, ctx);
        expect(d.ok, `${status} + ${action.type}`).toBe(allowed[status].includes(action.type));
      }
    }
  });
});
