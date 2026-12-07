import { describe, expect, it } from "vitest";
import { audiences, notificationText } from "@/lib/requisicoes/notify";

describe("quem recebe o aviso", () => {
  it("em aprovação: só quem aprova a etapa", () => {
    expect(audiences("EM_APROVACAO", "GESTOR", "RASCUNHO")).toEqual(["MANAGERS"]);
    expect(audiences("EM_APROVACAO", "DIRETOR", "AGUARDANDO_COMPRA")).toEqual(["DIRECTORS"]);
  });
  it("aguardando compra: Compras; depois de aprovar ou reabrir, o solicitante também", () => {
    expect(audiences("AGUARDANDO_COMPRA", null, "RASCUNHO")).toEqual(["BUYERS"]);
    expect(audiences("AGUARDANDO_COMPRA", null, "EM_APROVACAO")).toEqual(["BUYERS", "REQUESTER"]);
  });
  it("comprada avisa quem recebe e quem pediu; concluída, quem pediu e Compras", () => {
    expect(audiences("COMPRADA", null, "AGUARDANDO_COMPRA")).toEqual(["RECEIVERS", "REQUESTER"]);
    expect(audiences("CONCLUIDA", null, "COMPRADA")).toEqual(["REQUESTER", "BUYERS"]);
  });
  it("devolvida, cancelada e parcial: o solicitante; rascunho, ninguém", () => {
    for (const to of ["DEVOLVIDA", "CANCELADA", "RECEBIDA_PARCIAL"] as const) expect(audiences(to, null, null)).toEqual(["REQUESTER"]);
    expect(audiences("RASCUNHO", null, null)).toEqual([]);
  });
});

describe("texto do aviso", () => {
  it("diz o número e a nova situação, sem valores", () => {
    expect(notificationText("ENG-0001/26", "EM_APROVACAO", "GESTOR", false)).toEqual({ title: "ENG-0001/26: aguardando aprovação do gestor", message: "A requisição ENG-0001/26 agora está aguardando aprovação do gestor." });
    expect(notificationText("ENG-0001/26", "COMPRADA", null, false).title).toBe("ENG-0001/26: comprada");
    expect(notificationText("ENG-0001/26", "COMPRADA", null, true).title).toBe("ENG-0001/26: previsão alterada");
  });

  it("gestor aprovou (Em aprovação → Em aprovação): avisa a Diretoria, não é previsão alterada", () => {
    expect(notificationText("ENG-0001/26", "EM_APROVACAO", "DIRETOR", true).title).toBe("ENG-0001/26: aguardando aprovação da Diretoria");
  });
});
