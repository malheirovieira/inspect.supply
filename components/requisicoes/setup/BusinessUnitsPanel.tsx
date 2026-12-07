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
import { saveBusinessUnit } from "@/app/(dashboard)/configuracoes/estrutura-actions";
import { formatCnpj } from "@/lib/br/cnpj";
import { formatMoney, type BusinessUnitField } from "@/lib/requisicoes/setup";
import type { BusinessUnitRow, SetupUser } from "@/services/requisicoesSetup";
import { FieldError, FormFooter, NEW_RECORD, PermissionGrid, gridRows, useEditParam, type GridColumn, type GridValue } from "./shared";

type Flag = "canRequest" | "canBuy" | "canReceive" | "isDirector";
const COLUMNS: GridColumn<Flag>[] = [
  { key: "canRequest", label: "Pedir", hint: "Pode abrir requisições por esta empresa" },
  { key: "canBuy", label: "Comprar", hint: "Fila de compras: comprar, cancelar, devolver, previsão e catálogo" },
  { key: "canReceive", label: "Receber", hint: "Registrar e desfazer recebimentos" },
  { key: "isDirector", label: "Diretoria", hint: "Última aprovação das requisições da empresa, em todos os setores, depois do gestor" },
];

// Parametrização › Empresas do grupo: empresas, sigla da numeração, quem pede,
// compra, recebe e é Diretoria, e as alçadas (business_units.*_limit_cents), que só
// valem quando a compra sai mais cara que o aprovado.
export function BusinessUnitsPanel({ units, users }: { units: BusinessUnitRow[]; users: SetupUser[] }) {
  const { editing, hrefFor, open, close } = useEditParam();
  const current = editing === NEW_RECORD ? null : units.find((u) => u.id === editing) ?? null;
  const showDialog = editing === NEW_RECORD || Boolean(current);

  const columns: DataColumn<BusinessUnitRow>[] = [
    { key: "name", label: "Empresa", width: "minmax(180px,2fr)", render: (u) => <span className="font-medium">{u.name}</span> },
    { key: "prefix", label: "Sigla", width: "90px", render: (u) => u.prefix },
    { key: "cnpj", label: "CNPJ", width: "minmax(150px,1fr)", render: (u) => (u.cnpj ? formatCnpj(u.cnpj) : "—") },
    { key: "buyer", label: "Sem nova aprovação até", width: "minmax(130px,1fr)", align: "end", render: (u) => formatMoney(u.buyerLimitCents, true) },
    { key: "manager", label: "Só o gestor até", width: "minmax(130px,1fr)", align: "end", render: (u) => formatMoney(u.managerLimitCents, true) },
    { key: "people", label: "Pessoas", width: "90px", align: "end", render: (u) => u.members.length },
    { key: "status", label: "Situação", width: "110px", render: (u) => <StatusBadge tone={u.active ? "success" : "neutral"}>{u.active ? "Ativa" : "Inativa"}</StatusBadge> },
  ];

  return (
    <ListPage
      title="Empresas do grupo"
      subtitle="Empresas que fazem requisições, a sigla da numeração, quem pede, compra, recebe e é Diretoria, e o que fazer quando a compra sai mais cara que o aprovado."
      label="Empresas do grupo"
      actions={<button type="button" className="shell-btn shell-btn--primary supply-btn" onClick={() => open(NEW_RECORD)} data-new-record><PlusIcon size={14} strokeWidth={2} />Cadastrar empresa</button>}
      dialog={showDialog ? { title: current ? `Editar ${current.name}` : "Cadastrar empresa", onClose: close, content: <BusinessUnitForm unit={current} users={users} /> } : undefined}
    >
      {units.length === 0 ? (
        <EmptyState variant="inline" title="Nenhuma empresa cadastrada" description="Cadastre a Engebag e a Bag Cleaner para começar." />
      ) : (
        <DataTable label="Empresas do grupo" columns={columns} rows={units} rowKey={(u) => u.id} rowHref={(u) => hrefFor(u.id)} rowLabel={(u) => u.name} linkColumn="name" minWidth={900} />
      )}
    </ListPage>
  );
}

function BusinessUnitForm({ unit, users }: { unit: BusinessUnitRow | null; users: SetupUser[] }) {
  const router = useRouter();
  const janela = useCadastroJanela();
  const [values, setValues] = useState({
    name: unit?.name ?? "",
    prefix: unit?.prefix ?? "",
    cnpj: unit?.cnpj ? formatCnpj(unit.cnpj) : "",
    buyerLimit: unit ? formatMoney(unit.buyerLimitCents) : "",
    managerLimit: unit ? formatMoney(unit.managerLimitCents) : "",
  });
  const [active, setActive] = useState(unit?.active ?? true);
  const [grid, setGrid] = useState<GridValue<Flag>>(() => Object.fromEntries((unit?.members ?? []).map((m) => [m.userId, { canRequest: m.canRequest, canBuy: m.canBuy, canReceive: m.canReceive, isDirector: m.isDirector }])));
  const [errors, setErrors] = useState<Partial<Record<BusinessUnitField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof values, value: string) => { setValues((v) => ({ ...v, [key]: value })); setErrors((e) => ({ ...e, [key]: undefined })); };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    const result = await saveBusinessUnit({ id: unit?.id, values: { ...values, active }, members: gridRows(grid) });
    setSaving(false);
    if (!result.ok) {
      setErrors(result.errors);
      setMessage(result.message ?? "Confira os campos destacados.");
      return;
    }
    showShellNotice(unit ? "Empresa atualizada." : "Empresa cadastrada.");
    janela?.closeNow();
    router.refresh();
  }

  const field = (key: keyof typeof values, label: string, props: Record<string, unknown> = {}, wide = false) => (
    <div className={wide ? "supply-wizard__field is-wide" : "supply-wizard__field"}>
      <label htmlFor={`bu-${key}`}>{label}</label>
      <Input id={`bu-${key}`} value={values[key]} onChange={(e) => set(key, e.target.value)} aria-invalid={errors[key as BusinessUnitField] ? true : undefined} aria-describedby={`bu-${key}-erro`} {...props} />
      <FieldError id={`bu-${key}-erro`} message={errors[key as BusinessUnitField]} />
    </div>
  );

  return (
    <form className="supply-form" onSubmit={onSubmit} noValidate>
      <div className="supply-form__body">
        <fieldset className="supply-wizard__group">
          <legend>Dados da empresa</legend>
          <div className="supply-wizard__grid">
            {field("name", "Nome *", { required: true, maxLength: 120 }, true)}
            {field("prefix", "Sigla da numeração *", { required: true, maxLength: 6, placeholder: "ENG" })}
            {field("cnpj", "CNPJ", { inputMode: "numeric", placeholder: "00.000.000/0000-00" })}
          </div>
          <label className="supply-form__check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Empresa ativa</label>
        </fieldset>
        <fieldset className="supply-wizard__group">
          <legend>Compra mais cara que o aprovado</legend>
          <p className="supply-form__hint">Todo pedido passa pelo gestor do setor e depois pela Diretoria, em qualquer valor. Estes dois valores só valem quando o comprador registra a compra por mais do que foi aprovado: o sistema olha o novo total. Até o primeiro valor, a compra segue sem nova aprovação; até o segundo, só o gestor aprova de novo; acima dele, a Diretoria aprova de novo.</p>
          <div className="supply-wizard__grid">
            {field("buyerLimit", "Segue sem nova aprovação até (R$)", { inputMode: "decimal", placeholder: "500,00" })}
            {field("managerLimit", "Só o gestor aprova de novo até (R$)", { inputMode: "decimal", placeholder: "10.000,00" })}
          </div>
        </fieldset>
        <fieldset className="supply-wizard__group">
          <legend>Quem pede, compra, recebe e é Diretoria</legend>
          <PermissionGrid users={users} columns={COLUMNS} value={grid} onChange={setGrid} caption="Permissões por pessoa nesta empresa" />
        </fieldset>
      </div>
      <FormFooter saving={saving} message={message} />
    </form>
  );
}
