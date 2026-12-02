import { describe, expect, it } from "vitest";
import { approvalDepartments, awaitsMyApproval, canRequestIn, canView, requestOptions, viewScopes, type Membership } from "@/lib/requisicoes/access";
import type { Status } from "@/lib/requisicoes/lifecycle";

const units = [
  { id: "eng", name: "Engebag", prefix: "ENG", active: true },
  { id: "bag", name: "Bag Cleaner", prefix: "BAG", active: true },
  { id: "old", name: "Antiga", prefix: "OLD", active: false },
];
const departments = [
  { id: "ti", name: "T.I.", active: true, businessUnitIds: ["eng", "bag"] },
  { id: "man", name: "Manutenção", active: true, businessUnitIds: ["eng"] },
  { id: "fin", name: "Financeiro", active: false, businessUnitIds: ["eng"] },
];
const unit = (businessUnitId: string, flags: Partial<Membership["units"][number]> = {}) => ({ businessUnitId, canRequest: true, canBuy: false, canReceive: false, ...flags });
const dept = (departmentId: string, flags: Partial<Membership["departments"][number]> = {}) => ({ departmentId, canCreate: true, canViewSector: false, isManager: false, isDirector: false, ...flags });

describe("onde a pessoa pode pedir", () => {
  it("cruza empresa (pedir) × setor (criar) × setor existir na empresa, só ativos", () => {
    const member: Membership = { units: [unit("eng"), unit("bag"), unit("old")], departments: [dept("ti"), dept("man"), dept("fin")] };
    const options = requestOptions(member, units, departments);
    expect(options.map((o) => [o.unit.id, o.departments.map((d) => d.id)])).toEqual([["eng", ["ti", "man"]], ["bag", ["ti"]]]);
  });
  it("sem pedir na empresa ou sem criar no setor, a opção some", () => {
    const member: Membership = { units: [unit("eng", { canRequest: false }), unit("bag")], departments: [dept("man"), dept("ti", { canCreate: false })] };
    expect(requestOptions(member, units, departments)).toEqual([]);
  });
  it("canRequestIn confere os três pontos", () => {
    const member: Membership = { units: [unit("eng")], departments: [dept("man")] };
    expect(canRequestIn(member, "eng", "man", ["eng"])).toBe(true);
    expect(canRequestIn(member, "bag", "man", ["eng", "bag"])).toBe(false);
    expect(canRequestIn(member, "eng", "ti", ["eng"])).toBe(false);
    expect(canRequestIn(member, "eng", "man", ["bag"])).toBe(false);
  });
});

describe("quem vê a requisição", () => {
  const req = (status: Status, requesterId = "ana") => ({ requesterId, status, departmentId: "ti", businessUnitId: "eng" });
  const scopesOf = (role: string, member: Membership, userId = "bia") => viewScopes(userId, role, member);
  const none: Membership = { units: [], departments: [] };

  it("o dono vê a sua em qualquer status, inclusive o rascunho", () => {
    expect(canView(req("RASCUNHO"), scopesOf("REQUESTER", none, "ana"))).toBe(true);
  });
  it("rascunho alheio: ninguém vê, nem o administrador", () => {
    expect(canView(req("RASCUNHO"), scopesOf("ADMIN", none))).toBe(false);
    expect(canView(req("RASCUNHO"), scopesOf("REQUESTER", { units: [], departments: [dept("ti", { isManager: true })] }))).toBe(false);
  });
  it("administrador vê todas as enviadas", () => {
    expect(canView(req("EM_APROVACAO"), scopesOf("ADMIN", none))).toBe(true);
  });
  it("ver o setor, gestor e diretor veem as do setor", () => {
    for (const flags of [{ canViewSector: true }, { isManager: true }, { isDirector: true }]) {
      expect(canView(req("EM_APROVACAO"), scopesOf("REQUESTER", { units: [], departments: [dept("ti", { canCreate: false, ...flags })] }))).toBe(true);
    }
    expect(canView(req("EM_APROVACAO"), scopesOf("REQUESTER", { units: [], departments: [dept("ti")] }))).toBe(false);
  });
  it("comprador e recebedor da empresa: a partir de Aguardando compra", () => {
    const buyer = scopesOf("BUYER", { units: [unit("eng", { canBuy: true })], departments: [] });
    expect(canView(req("EM_APROVACAO"), buyer)).toBe(false);
    expect(canView(req("DEVOLVIDA"), buyer)).toBe(false);
    for (const status of ["AGUARDANDO_COMPRA", "COMPRADA", "RECEBIDA_PARCIAL", "CONCLUIDA", "CANCELADA"] as Status[]) expect(canView(req(status), buyer)).toBe(true);
    const otherUnit = scopesOf("BUYER", { units: [unit("bag", { canReceive: true })], departments: [] });
    expect(canView(req("COMPRADA"), otherUnit)).toBe(false);
  });
});

describe("fila de Aprovações", () => {
  const pending = (stage: "GESTOR" | "DIRETOR", requesterId = "ana", departmentId = "ti") => ({ status: "EM_APROVACAO" as Status, stage, requesterId, departmentId });
  const manager: Membership = { units: [], departments: [dept("ti", { isManager: true })] };
  const director: Membership = { units: [], departments: [dept("ti", { isDirector: true }), dept("man", { isManager: true })] };

  it("separa os setores por etapa", () => {
    expect(approvalDepartments(director)).toEqual({ GESTOR: ["man"], DIRETOR: ["ti"] });
  });
  it("gestor vê só a etapa do gestor no setor dele; diretor, só a do diretor", () => {
    expect(awaitsMyApproval(pending("GESTOR"), "bia", manager)).toBe(true);
    expect(awaitsMyApproval(pending("DIRETOR"), "bia", manager)).toBe(false);
    expect(awaitsMyApproval(pending("DIRETOR"), "bia", director)).toBe(true);
    expect(awaitsMyApproval(pending("GESTOR"), "bia", director)).toBe(false);
  });
  it("outro setor, o próprio pedido ou outro status ficam fora", () => {
    expect(awaitsMyApproval(pending("GESTOR", "ana", "man"), "bia", manager)).toBe(false);
    expect(awaitsMyApproval(pending("GESTOR", "bia"), "bia", manager)).toBe(false);
    expect(awaitsMyApproval({ ...pending("GESTOR"), status: "AGUARDANDO_COMPRA" }, "bia", manager)).toBe(false);
    expect(awaitsMyApproval({ ...pending("GESTOR"), stage: null }, "bia", manager)).toBe(false);
  });
});
