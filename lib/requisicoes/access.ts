import type { ApprovalStage, Status } from "./lifecycle";

// Quem cria e quem vê cada requisição (docs/docs/requisicoes-especificacao.md,
// seções 3 e 6). Puro — testado em tests/unit/requisicoesAccess.test.ts. O
// servidor carrega as permissões da pessoa (fase A) e chama estas funções; a
// consulta da lista (services/requisicoes.ts) usa os mesmos escopos.

// isDirector = Diretoria da empresa (decisão de 04/12/2026): aprova a segunda etapa das
// requisições da empresa em todos os setores. Gestor continua sendo por setor.
export type Membership = {
  units: { businessUnitId: string; canRequest: boolean; canBuy: boolean; canReceive: boolean; isDirector: boolean }[];
  departments: { departmentId: string; canCreate: boolean; canViewSector: boolean; isManager: boolean }[];
};

export function isDirectorIn(member: Membership, businessUnitId: string): boolean {
  return member.units.some((u) => u.businessUnitId === businessUnitId && u.isDirector);
}

export type UnitOption = { id: string; name: string; prefix: string; active: boolean };
export type DepartmentOption = { id: string; name: string; active: boolean; businessUnitIds: string[] };

// Onde a pessoa pode abrir requisição: empresa em que pode pedir × setor em
// que pode criar e que existe naquela empresa. Só cadastros ativos.
export type RequestOption = { unit: UnitOption; departments: DepartmentOption[] };

export function requestOptions(member: Membership, units: UnitOption[], departments: DepartmentOption[]): RequestOption[] {
  const requestable = new Set(member.units.filter((u) => u.canRequest).map((u) => u.businessUnitId));
  const creatable = new Set(member.departments.filter((d) => d.canCreate).map((d) => d.departmentId));
  return units
    .filter((unit) => unit.active && requestable.has(unit.id))
    .map((unit) => ({ unit, departments: departments.filter((d) => d.active && creatable.has(d.id) && d.businessUnitIds.includes(unit.id)) }))
    .filter((option) => option.departments.length > 0);
}

export function canRequestIn(member: Membership, businessUnitId: string, departmentId: string, departmentUnitIds: string[]): boolean {
  return (
    member.units.some((u) => u.businessUnitId === businessUnitId && u.canRequest) &&
    member.departments.some((d) => d.departmentId === departmentId && d.canCreate) &&
    departmentUnitIds.includes(businessUnitId)
  );
}

// Compras e Recebimento enxergam a requisição a partir daqui.
export const PURCHASING_STATUSES: readonly Status[] = ["AGUARDANDO_COMPRA", "COMPRADA", "RECEBIDA_PARCIAL", "CONCLUIDA", "CANCELADA"];

// Escopos de visão de uma pessoa: as próprias sempre; o setor (ver o setor ou gestor),
// a empresa inteira para a Diretoria e Compras/Recebimento da empresa, nunca o rascunho alheio.
export type Scopes = { userId: string; admin: boolean; departmentIds: string[]; purchasingUnitIds: string[]; directorUnitIds: string[] };

export function viewScopes(userId: string, role: string, member: Membership): Scopes {
  return {
    userId,
    admin: role === "ADMIN",
    departmentIds: member.departments.filter((d) => d.canViewSector || d.isManager).map((d) => d.departmentId),
    purchasingUnitIds: member.units.filter((u) => u.canBuy || u.canReceive).map((u) => u.businessUnitId),
    directorUnitIds: member.units.filter((u) => u.isDirector).map((u) => u.businessUnitId),
  };
}

// Fila de Aprovações (fase C): setores em que a pessoa é gestor (GESTOR) e empresas em
// que é Diretoria (DIRETOR). A fila mostra só o que aguarda a etapa dela, nunca o próprio
// pedido; a decisão final continua em lifecycle.decide, no servidor.
export type ApprovalScopes = { GESTOR: string[]; DIRETOR: string[] };
export function approvalScopes(member: Membership): ApprovalScopes {
  return {
    GESTOR: member.departments.filter((d) => d.isManager).map((d) => d.departmentId),
    DIRETOR: member.units.filter((u) => u.isDirector).map((u) => u.businessUnitId),
  };
}

// Gestor: no setor; Diretoria: na empresa, e nunca quem já aprovou como gestor nesta
// rodada (sempre duas pessoas, decisão de 04/12/2026).
export function awaitsMyApproval(
  req: { status: Status; stage: ApprovalStage | null; requesterId: string; departmentId: string; businessUnitId: string; managerApproverId?: string | null },
  userId: string, member: Membership,
): boolean {
  if (req.status !== "EM_APROVACAO" || !req.stage || req.requesterId === userId) return false;
  if (req.stage === "GESTOR") return approvalScopes(member).GESTOR.includes(req.departmentId);
  return isDirectorIn(member, req.businessUnitId) && req.managerApproverId !== userId;
}

export function canView(req: { requesterId: string; status: Status; departmentId: string; businessUnitId: string }, scopes: Scopes): boolean {
  if (req.requesterId === scopes.userId) return true;
  if (req.status === "RASCUNHO") return false;
  if (scopes.admin) return true;
  if (scopes.departmentIds.includes(req.departmentId)) return true;
  if (scopes.directorUnitIds.includes(req.businessUnitId)) return true;
  return scopes.purchasingUnitIds.includes(req.businessUnitId) && PURCHASING_STATUSES.includes(req.status);
}
