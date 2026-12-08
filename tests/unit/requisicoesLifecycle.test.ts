import { describe, expect, it } from "vitest";
import {
  STATUSES, STATUS_LABELS, approvalRoute, canDelete, canEdit, decide, managerApprover, stepText, submissionRoute, validLimits,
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

describe("envio: gestor do setor e depois Diretoria (decisão de 04/12/2026)", () => {
  const asManager = { isManager: true, isDirector: false };
  const asDirector = { isManager: false, isDirector: true };

  it("primeira etapa do envio", () => {
    expect(submissionRoute(plain, true)).toBe("GESTOR");
    expect(submissionRoute(asManager, true)).toBe("DIRETOR"); // gestor não aprova o próprio pedido
    expect(submissionRoute(plain, false)).toBe("DIRETOR"); // setor sem gestor
    expect(submissionRoute(asDirector, true)).toBe("COMPRADOR"); // diretor: direto a Compras (04/11, mantida)
  });

  it.each([1, 200_000, 99_000_000])("todo valor (%i centavos) vai primeiro para o gestor", (total) => {
    const d = next(req({ estimatedTotal: total }), requester, { type: "ENVIAR" });
    expect(d).toMatchObject({ status: "EM_APROVACAO", stage: "GESTOR" });
    expect(d.ok && d.event).toContain("gestor do setor");
  });

  it("pedido do gestor ou de setor sem gestor vai para a Diretoria", () => {
    expect(next(req({ requesterId: "gil", requesterRole: asManager }), manager, { type: "ENVIAR" })).toMatchObject({ status: "EM_APROVACAO", stage: "DIRETOR" });
    expect(next(req({ sectorHasManager: false }), requester, { type: "ENVIAR" })).toMatchObject({ status: "EM_APROVACAO", stage: "DIRETOR" });
  });

  it("pedido do diretor vai direto para Compras", () => {
    expect(next(req({ requesterId: "dora", requesterRole: asDirector, estimatedTotal: 5_000_000 }), director, { type: "ENVIAR" }))
      .toMatchObject({ status: "AGUARDANDO_COMPRA", stage: null });
  });

  it("bloqueia sem itens, com total zero, por outra pessoa ou fora do rascunho", () => {
    expect(error(req({ itemCount: 0 }), requester, { type: "ENVIAR" })).toMatch(/ao menos um item/);
    expect(error(req({ estimatedTotal: 0 }), requester, { type: "ENVIAR" })).toMatch(/maior que zero/);
    expect(error(req(), manager, { type: "ENVIAR" })).toMatch(/Só quem criou/);
    expect(error(req(), actor({ canCreate: false }), { type: "ENVIAR" })).toMatch(/Só quem criou/);
    expect(error(req({ status: "EM_APROVACAO", stage: "GESTOR" }), requester, { type: "ENVIAR" })).toMatch(/rascunho/);
  });
});

describe("aprovação em duas etapas", () => {
  const waitingManager = req({ status: "EM_APROVACAO", stage: "GESTOR" });
  const waitingDirector = req({ status: "EM_APROVACAO", stage: "DIRETOR" });

  it("gestor aprova e a requisição segue para a Diretoria", () => {
    expect(next(waitingManager, manager, { type: "APROVAR" }))
      .toMatchObject({ status: "EM_APROVACAO", stage: "DIRETOR", event: "Aprovada pelo gestor do setor. Segue para aprovação da Diretoria." });
  });

  it("Diretoria aprova e libera para Compras", () => {
    expect(next(waitingDirector, director, { type: "APROVAR" }))
      .toMatchObject({ status: "AGUARDANDO_COMPRA", stage: null, event: "Aprovada pela Diretoria. Liberada para Compras." });
  });

  it("fluxo completo: envio, gestor, Diretoria, Compras", () => {
    const sent = next(req(), requester, { type: "ENVIAR" });
    const afterManager = next(req({ status: sent.status, stage: sent.stage }), manager, { type: "APROVAR" });
    const afterDirector = next(req({ status: afterManager.status, stage: afterManager.stage }), director, { type: "APROVAR" });
    expect([sent, afterManager, afterDirector].map((d) => [d.status, d.stage])).toEqual([
      ["EM_APROVACAO", "GESTOR"], ["EM_APROVACAO", "DIRETOR"], ["AGUARDANDO_COMPRA", null],
    ]);
  });

  it("fora da etapa ou sem permissão, não aprova", () => {
    expect(error(waitingManager, director, { type: "APROVAR" })).toMatch(/gestor do setor/);
    expect(error(waitingDirector, manager, { type: "APROVAR" })).toMatch(/Diretoria/);
    expect(error(waitingManager, buyer, { type: "APROVAR" })).toMatch(/gestor do setor/);
    expect(error(waitingDirector, buyer, { type: "REPROVAR", reason })).toMatch(/Diretoria/);
    expect(error(req({ status: "AGUARDANDO_COMPRA" }), director, { type: "APROVAR" })).toMatch(/aguardando aprovação/);
    expect(error(req({ status: "DEVOLVIDA" }), manager, { type: "APROVAR" })).toMatch(/aguardando aprovação/);
  });

  it("ninguém aprova o próprio pedido", () => {
    expect(error(waitingManager, actor({ isManager: true }), { type: "APROVAR" })).toMatch(/próprio pedido/);
    expect(error(req({ status: "EM_APROVACAO", stage: "DIRETOR", requesterId: "dora" }), director, { type: "APROVAR" })).toMatch(/próprio pedido/);
  });

  it("reprovar em qualquer etapa devolve com o motivo e a etapa", () => {
    expect(next(waitingManager, manager, { type: "REPROVAR", reason }))
      .toMatchObject({ status: "DEVOLVIDA", stage: null, event: `Reprovada pelo gestor do setor. Motivo: ${reason}` });
    expect(next(waitingDirector, director, { type: "REPROVAR", reason }))
      .toMatchObject({ status: "DEVOLVIDA", event: `Reprovada pela Diretoria. Motivo: ${reason}` });
    expect(error(waitingManager, manager, { type: "REPROVAR", reason: "  não " })).toMatch(/motivo/);
  });

  it("devolvida e reenviada recomeça pelo gestor", () => {
    const returned = next(waitingDirector, director, { type: "REPROVAR", reason });
    expect(next(req({ status: returned.status, estimatedTotal: 2_000_000 }), requester, { type: "ENVIAR" })).toMatchObject({ status: "EM_APROVACAO", stage: "GESTOR" });
  });

  it("nova aprovação de compra acima do aprovado tem uma etapa só", () => {
    expect(next(req({ status: "EM_APROVACAO", stage: "GESTOR", approvedTotal: 200_000, purchaseTotal: 250_000 }), manager, { type: "APROVAR" }))
      .toMatchObject({ status: "AGUARDANDO_COMPRA", stage: null });
  });

  it("Diretoria sempre é outra pessoa: quem aprovou como gestor não decide pela Diretoria", () => {
    const gilBoth = actor({ userId: "gil", isManager: true, isDirector: true });
    const afterGil = req({ status: "EM_APROVACAO", stage: "DIRETOR", managerApproverId: "gil" });
    expect(error(afterGil, gilBoth, { type: "APROVAR" })).toMatch(/outra pessoa/);
    expect(error(afterGil, gilBoth, { type: "REPROVAR", reason })).toMatch(/outra pessoa/);
    expect(next(afterGil, director, { type: "APROVAR" })).toMatchObject({ status: "AGUARDANDO_COMPRA" });
    expect(next(req({ status: "EM_APROVACAO", stage: "DIRETOR" }), gilBoth, { type: "APROVAR" })).toMatchObject({ status: "AGUARDANDO_COMPRA" });
  });

  it("quem aprovou como gestor vem do histórico da rodada atual", () => {
    const e = (fromStatus: string | null, toStatus: string, actorId: string) => ({ fromStatus, toStatus, actorId });
    expect(managerApprover([e("RASCUNHO", "EM_APROVACAO", "ana"), e("EM_APROVACAO", "EM_APROVACAO", "gil")])).toBe("gil");
    expect(managerApprover([
      e("RASCUNHO", "EM_APROVACAO", "ana"), e("EM_APROVACAO", "EM_APROVACAO", "gil"),
      e("EM_APROVACAO", "DEVOLVIDA", "dora"), e("DEVOLVIDA", "EM_APROVACAO", "ana"),
    ])).toBeNull();
    expect(managerApprover([e("RASCUNHO", "EM_APROVACAO", "gil")])).toBeNull();
    expect(managerApprover([])).toBeNull();
  });

  it("etapa na ficha", () => {
    expect(stepText("EM_APROVACAO", "GESTOR")).toBe("Aguardando o gestor do setor (1ª aprovação; depois vai para a Diretoria)");
    expect(stepText("EM_APROVACAO", "DIRETOR")).toBe("Aguardando a Diretoria (última aprovação antes de Compras)");
    expect(stepText("AGUARDANDO_COMPRA", null)).toBe("Liberada para Compras");
    expect(stepText("EM_APROVACAO", "GESTOR", true)).toMatch(/^Valor da compra acima do aprovado/);
    expect(stepText("RASCUNHO", null)).toBeNull();
    expect(stepText("COMPRADA", null)).toBeNull();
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

  it("reabre cancelada recomeçando pelo gestor, em qualquer valor (decisão de 04/12/2026)", () => {
    expect(next(req({ status: "CANCELADA" }), buyer, { type: "REABRIR", reason })).toMatchObject({ status: "EM_APROVACAO", stage: "GESTOR" });
    expect(next(req({ status: "CANCELADA", estimatedTotal: 10_000 }), buyer, { type: "REABRIR", reason })).toMatchObject({ status: "EM_APROVACAO", stage: "GESTOR" });
    expect(next(req({ status: "CANCELADA", requesterRole: { isManager: false, isDirector: true } }), buyer, { type: "REABRIR", reason })).toMatchObject({ status: "AGUARDANDO_COMPRA" });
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
      // Recusada (08/12/2026): fim do pedido, nenhuma ação.
      RECUSADA: [],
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
