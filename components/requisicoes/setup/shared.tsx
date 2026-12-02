"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCadastroJanela } from "@/components/ui/redesign/CadastroJanela";
import type { SetupUser } from "@/services/requisicoesSetup";

// Peças comuns dos cadastros da fase A (empresas, setores e produtos).

export const NEW_RECORD = "novo";

// Registro aberto em janela pelo endereço (?editar=<id> ou ?editar=novo),
// como "registro abre em janela" no Talent: a linha da tabela é um link de
// verdade, e Voltar fecha a janela.
export function useEditParam() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const editing = params.get("editar");
  const hrefFor = useCallback((id: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("editar", id);
    return `${pathname}?${next}`;
  }, [params, pathname]);
  const close = useCallback(() => {
    const next = new URLSearchParams(params.toString());
    next.delete("editar");
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
  }, [params, pathname, router]);
  return { editing, hrefFor, open: (id: string) => router.push(hrefFor(id), { scroll: false }), close };
}

export type GridColumn<K extends string> = { key: K; label: string; hint: string };
export type GridValue<K extends string> = Record<string, Partial<Record<K, boolean>>>;

// Grade pessoas × permissões (caixas de seleção). Só quem tem alguma marcada é gravado.
export function PermissionGrid<K extends string>({ users, columns, value, onChange, disabled = false, caption }: {
  users: SetupUser[];
  columns: GridColumn<K>[];
  value: GridValue<K>;
  onChange: (next: GridValue<K>) => void;
  disabled?: boolean;
  caption: string;
}) {
  const toggle = (userId: string, key: K, checked: boolean) => onChange({ ...value, [userId]: { ...value[userId], [key]: checked } });
  if (users.length === 0) return <p className="supply-form__hint">Nenhuma pessoa ativa nesta conta.</p>;
  return (
    <div className="supply-grid">
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Pessoa</th>
            {columns.map((col) => <th key={col.key} scope="col" title={col.hint}>{col.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <tr key={user.id}>
              <th scope="row">
                <span className="supply-grid__name">{user.name}</span>
                <span className="supply-grid__email">{user.email}</span>
              </th>
              {columns.map((col) => (
                <td key={col.key}>
                  <input
                    type="checkbox"
                    aria-label={`${col.label}: ${user.name}`}
                    checked={value[user.id]?.[col.key] === true}
                    disabled={disabled}
                    onChange={(event) => toggle(user.id, col.key, event.target.checked)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Grade → linhas para a Server Action.
export function gridRows<K extends string>(value: GridValue<K>): ({ userId: string } & Partial<Record<K, boolean>>)[] {
  return Object.entries(value).map(([userId, flags]) => ({ userId, ...flags }));
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <span id={id} className="fin-field-error" role="alert">{message}</span> : null;
}

// Rodapé fixo da janela de cadastro: Cancelar · Salvar.
export function FormFooter({ saving, canSave = true, message, submitLabel = "Salvar" }: { saving: boolean; canSave?: boolean; message?: string | null; submitLabel?: string }) {
  const janela = useCadastroJanela();
  return (
    <div className="supply-form__footer">
      <span role="status" className="supply-form__message">{message}</span>
      <div>
        <button type="button" className="supply-wizard__cancel" onClick={() => janela?.close()}>{canSave ? "Cancelar" : "Fechar"}</button>
        {canSave && <button type="submit" className="shell-btn shell-btn--primary supply-btn" disabled={saving}>{saving ? "Salvando..." : submitLabel}</button>}
      </div>
    </div>
  );
}
