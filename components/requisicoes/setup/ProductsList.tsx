"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "@/components/layout/shellIcons";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Field";
import { DataTable, type DataColumn } from "@/components/ui/redesign/DataTable";
import { FilterBar } from "@/components/ui/redesign/FilterBar";
import { ListPage } from "@/components/ui/redesign/ListPage";
import { StatusBadge } from "@/components/ui/redesign/StatusBadge";
import { showShellNotice } from "@/components/ui/redesign/ShellNotice";
import { useCadastroJanela } from "@/components/ui/redesign/CadastroJanela";
import { saveProduct } from "@/app/(dashboard)/estoque/produtos/actions";
import { PRODUCT_FILTER_FIELDS } from "@/lib/requisicoes/productFilters";
import { COMMON_UNITS, formatMoney, type ProductField } from "@/lib/requisicoes/setup";
import type { BusinessUnitRow, ProductRow } from "@/services/requisicoesSetup";
import { FieldError, FormFooter, NEW_RECORD, useEditParam } from "./shared";

// Estoque › Produtos e serviços: o catálogo único do grupo, com as empresas
// que podem comprar cada produto. Abre sem dados até a lupa (padrão das listas).
export function ProductsList({ products, units, gate, canManage }: { products: ProductRow[]; units: BusinessUnitRow[]; gate: boolean; canManage: boolean }) {
  const { editing, hrefFor, open, close } = useEditParam();
  const current = editing === NEW_RECORD ? null : products.find((p) => p.id === editing) ?? null;
  const showDialog = (editing === NEW_RECORD && canManage) || Boolean(current);
  const unitPrefix = (id: string) => units.find((u) => u.id === id)?.prefix ?? "—";

  const columns: DataColumn<ProductRow>[] = [
    { key: "code", label: "Código", width: "minmax(110px,0.8fr)", render: (p) => <span className="font-medium">{p.code}</span> },
    { key: "description", label: "Descrição", width: "minmax(220px,2.4fr)", render: (p) => p.description },
    { key: "unit", label: "Unidade", width: "90px", render: (p) => p.unit },
    { key: "category", label: "Categoria", width: "minmax(120px,1fr)", render: (p) => p.category ?? "—" },
    { key: "price", label: "Valor de referência", width: "minmax(140px,1fr)", align: "end", render: (p) => (p.referencePriceCents == null ? "—" : formatMoney(p.referencePriceCents, true)) },
    { key: "units", label: "Empresas", width: "minmax(110px,0.8fr)", render: (p) => p.businessUnitIds.map(unitPrefix).join(", ") },
    { key: "status", label: "Situação", width: "110px", render: (p) => <StatusBadge tone={p.active ? "success" : "neutral"}>{p.active ? "Ativo" : "Inativo"}</StatusBadge> },
  ];

  return (
    <ListPage
      title="Produtos e serviços"
      subtitle="Catálogo do grupo usado nas requisições. Cada produto diz quais empresas podem comprá-lo."
      label="Produtos e serviços"
      gate={gate}
      actions={canManage ? <button type="button" className="shell-btn shell-btn--primary supply-btn" onClick={() => open(NEW_RECORD)} disabled={units.length === 0} title={units.length === 0 ? "Cadastre antes as empresas do grupo" : undefined} data-new-record><PlusIcon size={14} strokeWidth={2} />Cadastrar produto</button> : undefined}
      filters={
        <FilterBar
          gate
          title="Produtos e serviços"
          searchPlaceholder="Código, descrição ou categoria"
          display={{ key: "status", options: [{ value: "", label: "Todos" }, { value: "ativos", label: "Ativos" }, { value: "inativos", label: "Inativos" }] }}
          fields={[...PRODUCT_FILTER_FIELDS]}
          screen="produtos"
        />
      }
      dialog={showDialog ? { title: current ? `Produto ${current.code}` : "Cadastrar produto", onClose: close, content: <ProductForm product={current} units={units} canManage={canManage} /> } : undefined}
    >
      {products.length === 0 ? (
        <EmptyState variant="inline" title="Nenhum produto encontrado" description={canManage ? "Cadastre os produtos e serviços que o grupo compra." : "Os produtos cadastrados por Compras aparecem aqui."} />
      ) : (
        <DataTable label="Produtos e serviços" columns={columns} rows={products} rowKey={(p) => p.id} rowHref={(p) => hrefFor(p.id)} rowLabel={(p) => `${p.code} ${p.description}`} linkColumn="code" minWidth={980} />
      )}
    </ListPage>
  );
}

function ProductForm({ product, units, canManage }: { product: ProductRow | null; units: BusinessUnitRow[]; canManage: boolean }) {
  const router = useRouter();
  const janela = useCadastroJanela();
  const [values, setValues] = useState({
    code: product?.code ?? "",
    description: product?.description ?? "",
    unit: product?.unit ?? "UN",
    category: product?.category ?? "",
    referencePrice: product?.referencePriceCents != null ? formatMoney(product.referencePriceCents) : "",
  });
  const [active, setActive] = useState(product?.active ?? true);
  const activeUnits = units.filter((u) => u.active || product?.businessUnitIds.includes(u.id));
  const [unitIds, setUnitIds] = useState<string[]>(product?.businessUnitIds ?? activeUnits.map((u) => u.id));
  const [errors, setErrors] = useState<Partial<Record<ProductField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof values, value: string) => { setValues((v) => ({ ...v, [key]: value })); setErrors((e) => ({ ...e, [key]: undefined })); };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canManage) return;
    setSaving(true);
    setMessage(null);
    const result = await saveProduct({ id: product?.id, values: { ...values, active, businessUnitIds: unitIds } });
    setSaving(false);
    if (!result.ok) {
      setErrors(result.errors);
      setMessage(result.message ?? "Confira os campos destacados.");
      return;
    }
    showShellNotice(product ? "Produto atualizado." : "Produto cadastrado.");
    janela?.closeNow();
    router.refresh();
  }

  const field = (key: keyof typeof values, label: string, props: Record<string, unknown> = {}, wide = false) => (
    <div className={wide ? "supply-wizard__field is-wide" : "supply-wizard__field"}>
      <label htmlFor={`prd-${key}`}>{label}</label>
      <Input id={`prd-${key}`} value={values[key]} onChange={(e) => set(key, e.target.value)} aria-invalid={errors[key] ? true : undefined} aria-describedby={`prd-${key}-erro`} {...props} />
      <FieldError id={`prd-${key}-erro`} message={errors[key]} />
    </div>
  );

  return (
    <form className="supply-form" onSubmit={onSubmit} noValidate>
      <fieldset className="supply-form__body" disabled={!canManage}>
        <fieldset className="supply-wizard__group">
          <legend>Produto ou serviço</legend>
          <div className="supply-wizard__grid">
            {field("code", "Código *", { required: true, maxLength: 40 })}
            {field("unit", "Unidade *", { required: true, maxLength: 10, list: "prd-units" })}
            {field("description", "Descrição *", { required: true, maxLength: 200 }, true)}
            {field("category", "Categoria", { maxLength: 80 })}
            {field("referencePrice", "Valor de referência (R$)", { inputMode: "decimal", placeholder: "0,00" })}
          </div>
          <datalist id="prd-units">{COMMON_UNITS.map((u) => <option key={u} value={u} />)}</datalist>
          <label className="supply-form__check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Produto ativo (inativo não aparece em novas requisições)</label>
        </fieldset>
        <fieldset className="supply-wizard__group" aria-describedby="prd-units-erro">
          <legend>Empresas que podem comprar *</legend>
          <div className="supply-form__checks">
            {activeUnits.map((unit) => (
              <label key={unit.id} className="supply-form__check">
                <input type="checkbox" checked={unitIds.includes(unit.id)} onChange={(e) => { setUnitIds((ids) => (e.target.checked ? [...ids, unit.id] : ids.filter((x) => x !== unit.id))); setErrors((er) => ({ ...er, businessUnits: undefined })); }} /> {unit.name}
              </label>
            ))}
          </div>
          <FieldError id="prd-units-erro" message={errors.businessUnits} />
        </fieldset>
      </fieldset>
      <FormFooter saving={saving} canSave={canManage} message={message} />
    </form>
  );
}
