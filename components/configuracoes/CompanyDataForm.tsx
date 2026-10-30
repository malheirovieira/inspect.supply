"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { FieldLabel } from "@/components/ui/Field";
import { showShellNotice } from "@/components/ui/redesign/ShellNotice";
import { useUnsavedChanges } from "@/components/layout/UnsavedChanges";
import { BRAZIL_STATES, formatCep, lookupCep } from "@/lib/br/address";
import { formatCnpj } from "@/lib/br/cnpj";
import { validateCompanyData, type CompanyDataField, type CompanyDataInput } from "@/lib/company/companyData";
import { updateCompanyData } from "@/app/(dashboard)/configuracoes/actions";

// Dados da empresa: seções em duas colunas e a barra de salvar única (só
// aparece com alterações), como a Parametrização do Talent. CEP completo
// busca o endereço no ViaCEP. Mesmas regras no navegador e no servidor
// (lib/company/companyData.ts).
export function CompanyDataForm({ initial }: { initial: CompanyDataInput }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<CompanyDataField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = (Object.keys(values) as CompanyDataField[]).some((k) => values[k] !== saved[k]);
  useUnsavedChanges(dirty);

  const set = (key: CompanyDataField, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function onZip(value: string) {
    const masked = formatCep(value);
    set("addressZip", masked);
    if (masked.replace(/\D/g, "").length !== 8) return;
    const found = await lookupCep(masked);
    if (found) setValues((v) => ({ ...v, addressStreet: found.street || v.addressStreet, addressCity: found.city || v.addressCity, addressState: found.state || v.addressState }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    const check = validateCompanyData(values);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    setSaving(true);
    const form = new FormData();
    for (const [key, value] of Object.entries(values)) form.set(key, value);
    const result = await updateCompanyData(form);
    setSaving(false);
    if (!result.ok) {
      setErrors(result.errors);
      setMessage(result.message ?? "Confira os campos destacados.");
      return;
    }
    setSaved(values);
    showShellNotice("Dados da empresa salvos.");
    router.refresh();
  }

  const field = (key: CompanyDataField, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <FieldLabel label={label} required={key === "name"} error={errors[key]}>
      <input
        name={key}
        value={values[key]}
        onChange={(e) => set(key, e.target.value)}
        aria-invalid={Boolean(errors[key]) || undefined}
        className="fin-input w-full"
        {...props}
      />
    </FieldLabel>
  );

  return (
    <form onSubmit={onSubmit} className="fin-content--savebar" noValidate data-company-form>
      <div className="rx-settings-card">
        <section className="rx-settings-section" aria-labelledby="empresa-identificacao">
          <div>
            <h2 id="empresa-identificacao" className="rx-settings-section__title">Identificação</h2>
            <p className="rx-settings-section__desc">Nome que aparece no topo do sistema e dados cadastrais.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("name", "Nome da empresa", { autoComplete: "organization" })}
            {field("legalName", "Razão social")}
            <FieldLabel label="CNPJ" error={errors.cnpj}>
              <input name="cnpj" inputMode="numeric" value={values.cnpj} onChange={(e) => set("cnpj", formatCnpj(e.target.value))} aria-invalid={Boolean(errors.cnpj) || undefined} className="fin-input w-full" />
            </FieldLabel>
          </div>
        </section>
        <section className="rx-settings-section" aria-labelledby="empresa-contato">
          <div>
            <h2 id="empresa-contato" className="rx-settings-section__title">Contato</h2>
            <p className="rx-settings-section__desc">Usado nos pedidos de compra enviados aos fornecedores.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("contactEmail", "E-mail", { type: "email", autoComplete: "email" })}
            {field("contactPhone", "Telefone com DDD", { inputMode: "tel", autoComplete: "tel" })}
          </div>
        </section>
        <section className="rx-settings-section" aria-labelledby="empresa-endereco">
          <div>
            <h2 id="empresa-endereco" className="rx-settings-section__title">Endereço</h2>
            <p className="rx-settings-section__desc">Endereço de entrega padrão dos pedidos. O CEP completa o resto.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-[160px_minmax(0,1fr)_120px]">
            <FieldLabel label="CEP" error={errors.addressZip}>
              <input name="addressZip" inputMode="numeric" value={values.addressZip} onChange={(e) => void onZip(e.target.value)} aria-invalid={Boolean(errors.addressZip) || undefined} className="fin-input w-full" />
            </FieldLabel>
            {field("addressStreet", "Endereço")}
            {field("addressNumber", "Número")}
            <div className="sm:col-span-2">{field("addressCity", "Cidade")}</div>
            <FieldLabel label="UF" error={errors.addressState}>
              <select name="addressState" value={values.addressState} onChange={(e) => set("addressState", e.target.value)} aria-invalid={Boolean(errors.addressState) || undefined} className="fin-input w-full">
                <option value="">—</option>
                {BRAZIL_STATES.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
              </select>
            </FieldLabel>
          </div>
        </section>
      </div>

      {(dirty || message) && (
        <div className="rx-savebar" role="region" aria-label="Salvar alterações">
          <span className="rx-savebar__text" role={message ? "alert" : undefined}>{message ?? "Você tem alterações não salvas."}</span>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={() => { setValues(saved); setErrors({}); setMessage(null); }} disabled={saving}>
              Descartar
            </Button>
            <Button type="submit" disabled={saving}>{saving ? "Salvando..." : "Salvar"}</Button>
          </div>
        </div>
      )}
    </form>
  );
}
