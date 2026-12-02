"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "@/components/layout/shellIcons";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Field";
import { DataTable, type DataColumn } from "@/components/ui/redesign/DataTable";
import { ListPage } from "@/components/ui/redesign/ListPage";
import { StatusBadge } from "@/components/ui/redesign/StatusBadge";
import { showShellNotice } from "@/components/ui/redesign/ShellNotice";
import { useCadastroJanela } from "@/components/ui/redesign/CadastroJanela";
import { saveDepartment } from "@/app/(dashboard)/configuracoes/estrutura-actions";
import type { DepartmentField } from "@/lib/requisicoes/setup";
import type { BusinessUnitRow, DepartmentRow, SetupUser } from "@/services/requisicoesSetup";
import { FieldError, FormFooter, NEW_RECORD, PermissionGrid, gridRows, useEditParam, type GridColumn, type GridValue } from "./shared";

type Flag = "canCreate" | "canViewSector" | "isManager" | "isDirector";
const COLUMNS: GridColumn<Flag>[] = [
  { key: "canCreate", label: "Criar", hint: "Cria e envia requisições por este setor" },
  { key: "canViewSector", label: "Ver o setor", hint: "Vê as requisições do setor, sem editar" },
  { key: "isManager", label: "Gestor", hint: "Aprova as requisições do setor na faixa do gestor" },
  { key: "isDirector", label: "Diretor", hint: "Aprova as requisições do setor acima do limite do gestor" },
];

const names = (members: DepartmentRow["members"], users: SetupUser[], key: "isManager" | "isDirector") =>
  members.filter((m) => m[key]).map((m) => users.find((u) => u.id === m.userId)?.name ?? "—").join(", ") || "—";

// Parametrização › Setores e permissões: setores, em quais empresas existem,
// e o que cada pessoa pode fazer em cada setor.
export function DepartmentsPanel({ departments, units, users }: { departments: DepartmentRow[]; units: BusinessUnitRow[]; users: SetupUser[] }) {
  const { editing, hrefFor, open, close } = useEditParam();
  const current = editing === NEW_RECORD ? null : departments.find((d) => d.id === editing) ?? null;
  const showDialog = editing === NEW_RECORD || Boolean(current);
  const unitName = (id: string) => units.find((u) => u.id === id)?.name ?? "—";

  const columns: DataColumn<DepartmentRow>[] = [
    { key: "name", label: "Setor", width: "minmax(160px,1.4fr)", render: (d) => <span className="font-medium">{d.name}</span> },
    { key: "units", label: "Empresas", width: "minmax(160px,1.4fr)", render: (d) => d.businessUnitIds.map(unitName).join(", ") },
    { key: "managers", label: "Gestor", width: "minmax(140px,1.2fr)", render: (d) => names(d.members, users, "isManager") },
    { key: "directors", label: "Diretor", width: "minmax(140px,1.2fr)", render: (d) => names(d.members, users, "isDirector") },
    { key: "people", label: "Pessoas", width: "90px", align: "end", render: (d) => d.members.length },
    { key: "status", label: "Situação", width: "110px", render: (d) => <StatusBadge tone={d.active ? "success" : "neutral"}>{d.active ? "Ativo" : "Inativo"}</StatusBadge> },
  ];

  return (
    <ListPage
      title="Setores e permissões"
      subtitle="Cada setor diz em quais empresas existe e o que cada pessoa pode fazer nele: criar, ver as requisições do setor e aprovar."
      label="Setores"
      actions={<button type="button" className="shell-btn shell-btn--primary supply-btn" onClick={() => open(NEW_RECORD)} disabled={units.length === 0} title={units.length === 0 ? "Cadastre antes as empresas do grupo" : undefined} data-new-record><PlusIcon size={14} strokeWidth={2} />Cadastrar setor</button>}
      dialog={showDialog ? { title: current ? `Editar ${current.name}` : "Cadastrar setor", onClose: close, content: <DepartmentForm department={current} units={units} users={users} /> } : undefined}
    >
      {departments.length === 0 ? (
        <EmptyState variant="inline" title="Nenhum setor cadastrado" description={units.length === 0 ? "Cadastre antes as empresas do grupo." : "Cadastre os setores, como T.I., Financeiro e Compras."} />
      ) : (
        <DataTable label="Setores" columns={columns} rows={departments} rowKey={(d) => d.id} rowHref={(d) => hrefFor(d.id)} rowLabel={(d) => d.name} linkColumn="name" minWidth={900} />
      )}
    </ListPage>
  );
}

function DepartmentForm({ department, units, users }: { department: DepartmentRow | null; units: BusinessUnitRow[]; users: SetupUser[] }) {
  const router = useRouter();
  const janela = useCadastroJanela();
  const [name, setName] = useState(department?.name ?? "");
  const [active, setActive] = useState(department?.active ?? true);
  const [unitIds, setUnitIds] = useState<string[]>(department?.businessUnitIds ?? (units.length === 1 ? [units[0].id] : []));
  const [grid, setGrid] = useState<GridValue<Flag>>(() => Object.fromEntries((department?.members ?? []).map((m) => [m.userId, { canCreate: m.canCreate, canViewSector: m.canViewSector, isManager: m.isManager, isDirector: m.isDirector }])));
  const [errors, setErrors] = useState<Partial<Record<DepartmentField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const toggleUnit = (id: string, checked: boolean) => { setUnitIds((ids) => (checked ? [...ids, id] : ids.filter((x) => x !== id))); setErrors((e) => ({ ...e, businessUnits: undefined })); };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    const result = await saveDepartment({ id: department?.id, values: { name, active, businessUnitIds: unitIds }, members: gridRows(grid) });
    setSaving(false);
    if (!result.ok) {
      setErrors(result.errors);
      setMessage(result.message ?? "Confira os campos destacados.");
      return;
    }
    showShellNotice(department ? "Setor atualizado." : "Setor cadastrado.");
    janela?.closeNow();
    router.refresh();
  }

  return (
    <form className="supply-form" onSubmit={onSubmit} noValidate>
      <div className="supply-form__body">
        <fieldset className="supply-wizard__group">
          <legend>Setor</legend>
          <div className="supply-wizard__grid">
            <div className="supply-wizard__field is-wide">
              <label htmlFor="dep-name">Nome *</label>
              <Input id="dep-name" value={name} maxLength={80} required onChange={(e) => { setName(e.target.value); setErrors((er) => ({ ...er, name: undefined })); }} aria-invalid={errors.name ? true : undefined} aria-describedby="dep-name-erro" />
              <FieldError id="dep-name-erro" message={errors.name} />
            </div>
          </div>
          <label className="supply-form__check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Setor ativo</label>
        </fieldset>
        <fieldset className="supply-wizard__group" aria-describedby="dep-units-erro">
          <legend>Existe nas empresas *</legend>
          <div className="supply-form__checks">
            {units.map((unit) => (
              <label key={unit.id} className="supply-form__check"><input type="checkbox" checked={unitIds.includes(unit.id)} onChange={(e) => toggleUnit(unit.id, e.target.checked)} /> {unit.name}</label>
            ))}
          </div>
          <FieldError id="dep-units-erro" message={errors.businessUnits} />
        </fieldset>
        <fieldset className="supply-wizard__group">
          <legend>Pessoas e permissões</legend>
          <p className="supply-form__hint">Quem pede não aprova o próprio pedido: gestor que pede vai para o diretor, e diretor que pede vai direto para Compras.</p>
          <PermissionGrid users={users} columns={COLUMNS} value={grid} onChange={setGrid} caption="Permissões por pessoa neste setor" />
        </fieldset>
      </div>
      <FormFooter saving={saving} message={message} />
    </form>
  );
}
