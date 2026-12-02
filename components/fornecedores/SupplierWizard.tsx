"use client";

import { useState } from "react";
import { ChevronRightIcon } from "@/components/layout/shellIcons";
import { Input, Select } from "@/components/ui/Field";
import { RequiredMark } from "@/components/ui/RequiredMark";
import { useCadastroJanela } from "@/components/ui/redesign/CadastroJanela";
import { showShellNotice } from "@/components/ui/redesign/ShellNotice";
import { formatCnpj } from "@/lib/br/cnpj";
import { SUPPLIER_FORM as FORM, type SupplierField } from "@/lib/content/supplyContent";
import { allFields, filledRequired, requiredTotal } from "@/lib/fornecedores/wizard";
import { cn } from "@/lib/utils";

type Values = Record<string, string>;

// Cadastro de fornecedor em etapas, dentro da CadastroJanela
// (docs/supply-design/telas/Cadastro.dc.html). Etapas e campos vêm de
// SUPPLIER_FORM. O design só detalha a etapa 1; as etapas 2 e 3 ficam
// esperando os campos. Ainda não grava: o botão final só avisa.
export function SupplierWizard() {
  const janela = useCadastroJanela();
  const [index, setIndex] = useState(0);
  const [values, setValues] = useState<Values>({});
  const [details, setDetails] = useState(false);
  const step = FORM.steps[index];
  const last = index === FORM.steps.length - 1;
  const next = FORM.steps[index + 1];
  const set = (id: string, value: string) => setValues((current) => ({ ...current, [id]: value }));

  return (
    <div className="supply-wizard" data-supplier-wizard>
      <div className="supply-wizard__main">
        <nav className="supply-wizard__nav" aria-label="Etapas">
          <ol>
            {FORM.steps.map((item, i) => (
              <li key={item.id}>
                <button type="button" className={cn("supply-wizard__step", i === index && "is-current")} aria-current={i === index ? "step" : undefined} onClick={() => setIndex(i)}>
                  <span className="supply-wizard__dot">{i + 1}</span>
                  <span>
                    <span className="supply-wizard__step-title">{item.title}</span>
                    <span className="supply-wizard__step-hint">{item.hint}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <div className="supply-wizard__later">
            <div className="supply-wizard__later-title">{FORM.later.title}</div>
            <ul>{FORM.later.items.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        </nav>

        <div className="supply-wizard__content">
          <div className="supply-wizard__counter">ETAPA {index + 1} DE {FORM.steps.length}</div>
          <h3 className="supply-wizard__title">{step.title}</h3>

          {step.id === "revisao" ? (
            <Review values={values} />
          ) : step.groups.length === 0 ? (
            <p className="supply-wizard__pending">{FORM.pendingStep}</p>
          ) : (
            <div className="supply-wizard__columns">
              <div className="supply-wizard__fields">
                {step.groups.map((group) => (
                  <fieldset key={group.title} className="supply-wizard__group">
                    <legend>{group.title}</legend>
                    <div className="supply-wizard__grid">
                      {group.fields.map((field) => <FieldInput key={field.id} field={field} value={values[field.id] ?? ""} onChange={(value) => set(field.id, value)} />)}
                    </div>
                  </fieldset>
                ))}
                {index === 0 && (
                  <>
                    <div className="supply-wizard__more">
                      <ChevronRightIcon size={12} strokeWidth={2} className={details ? "rotate-90" : undefined} />
                      <button type="button" aria-expanded={details} onClick={() => setDetails((open) => !open)}>{FORM.moreDetails.label}</button>
                      <span>{FORM.moreDetails.hint}</span>
                    </div>
                    {details && (
                      <div className="supply-wizard__grid supply-wizard__grid--more">
                        {FORM.moreDetails.fields.map((field) => <FieldInput key={field.id} field={field} value={values[field.id] ?? ""} onChange={(value) => set(field.id, value)} />)}
                      </div>
                    )}
                  </>
                )}
              </div>
              {index === 0 && (
                <div className="supply-wizard__logo">
                  <div>
                    <span aria-hidden="true" />
                    {FORM.logoHint}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="supply-wizard__footer">
        <span role="status">{filledRequired(values)} de {requiredTotal()} obrigatórios preenchidos</span>
        <div>
          <button type="button" className="supply-wizard__cancel" onClick={() => janela?.close()}>Cancelar</button>
          {last ? (
            <button type="button" className="shell-btn shell-btn--primary supply-btn" onClick={() => showShellNotice(FORM.saveNotice)}>{FORM.title}</button>
          ) : (
            <button type="button" className="shell-btn shell-btn--primary supply-btn" onClick={() => setIndex(index + 1)}>Continuar: {next.title}</button>
          )}
        </div>
      </div>
    </div>
  );
}

function FieldInput({ field, value, onChange }: { field: SupplierField; value: string; onChange: (value: string) => void }) {
  const id = `fornecedor-${field.id}`;
  return (
    <div className={cn("supply-wizard__field", field.wide && "is-wide")}>
      <label htmlFor={id}>{field.label}{field.required && <RequiredMark />}</label>
      {field.options ? (
        <Select id={id} required={field.required} value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">Selecione</option>
          {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
        </Select>
      ) : (
        <Input
          id={id}
          type="text"
          required={field.required}
          placeholder={field.placeholder}
          inputMode={field.format === "cnpj" ? "numeric" : undefined}
          value={value}
          onChange={(event) => onChange(field.format === "cnpj" ? formatCnpj(event.target.value) : event.target.value)}
        />
      )}
    </div>
  );
}

function Review({ values }: { values: Values }) {
  const filled = allFields().filter((field) => values[field.id]?.trim());
  if (filled.length === 0) return <p className="supply-wizard__pending">{FORM.reviewEmpty}</p>;
  return (
    <dl className="supply-wizard__review">
      {filled.map((field) => (
        <div key={field.id}>
          <dt>{field.label}</dt>
          <dd>{values[field.id]}</dd>
        </div>
      ))}
    </dl>
  );
}
