"use client";

import { useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Input, Select } from "@/components/ui/Field";
import { showShellNotice } from "@/components/ui/redesign/ShellNotice";
import { FieldError, FormFooter } from "@/components/requisicoes/setup/shared";
import { createDraft } from "@/app/(dashboard)/compras/requisicoes/actions";
import { MAX_DRAFTS } from "@/lib/requisicoes/items";
import type { RequestOption } from "@/lib/requisicoes/access";

// Primeiro passo da requisição: empresa e setor (o solicitante é quem está
// logado). Cria o rascunho e abre a ficha para adicionar os itens.
export function NewRequisitionForm({ options, requesterName }: { options: RequestOption[]; requesterName: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [unitId, setUnitId] = useState(options.length === 1 ? options[0].unit.id : "");
  const departments = options.find((o) => o.unit.id === unitId)?.departments ?? [];
  const [departmentId, setDepartmentId] = useState(departments.length === 1 ? departments[0].id : "");
  const [errors, setErrors] = useState<{ businessUnit?: string; department?: string }>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function chooseUnit(id: string) {
    setUnitId(id);
    const next = options.find((o) => o.unit.id === id)?.departments ?? [];
    setDepartmentId(next.length === 1 ? next[0].id : "");
    setErrors({});
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const missing = { businessUnit: unitId ? undefined : "Escolha a empresa.", department: departmentId ? undefined : "Escolha o setor." };
    if (missing.businessUnit || missing.department) return setErrors(missing);
    setSaving(true);
    setMessage(null);
    const result = await createDraft({ businessUnitId: unitId, departmentId });
    setSaving(false);
    if (!result.ok) {
      setErrors(result.errors ?? {});
      setMessage(result.message ?? "Não foi possível criar a requisição.");
      return;
    }
    if (result.message) showShellNotice(result.message);
    const next = new URLSearchParams(params.toString());
    next.set("editar", result.id);
    router.replace(`${pathname}?${next}`, { scroll: false });
    router.refresh();
  }

  return (
    <form className="supply-form" onSubmit={onSubmit} noValidate>
      <div className="supply-form__body">
        <fieldset className="supply-wizard__group" aria-describedby="req-unit-erro">
          <legend>Empresa *</legend>
          <div className="supply-form__checks">
            {options.map(({ unit }) => (
              <label key={unit.id} className="supply-form__check">
                <input type="radio" name="req-unit" value={unit.id} checked={unitId === unit.id} onChange={() => chooseUnit(unit.id)} /> {unit.name}
              </label>
            ))}
          </div>
          <FieldError id="req-unit-erro" message={errors.businessUnit} />
          <p className="supply-form__hint">A empresa não muda depois. A busca de produtos mostra só o que ela pode comprar. Você pode ter até {MAX_DRAFTS} rascunhos ao mesmo tempo.</p>
        </fieldset>
        <fieldset className="supply-wizard__group">
          <legend>Quem pede</legend>
          <div className="supply-wizard__grid">
            <div className="supply-wizard__field">
              <label htmlFor="req-requester">Solicitante</label>
              <Input id="req-requester" value={requesterName} readOnly />
            </div>
            <div className="supply-wizard__field">
              <label htmlFor="req-department">Setor *</label>
              <Select id="req-department" value={departmentId} disabled={!unitId} onChange={(e) => { setDepartmentId(e.target.value); setErrors((er) => ({ ...er, department: undefined })); }} aria-invalid={errors.department ? true : undefined} aria-describedby="req-department-erro">
                <option value="">{unitId ? "Selecione" : "Escolha a empresa antes"}</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
              <FieldError id="req-department-erro" message={errors.department} />
            </div>
          </div>
        </fieldset>
      </div>
      <FormFooter saving={saving} message={message} submitLabel="Criar e adicionar itens" />
    </form>
  );
}
