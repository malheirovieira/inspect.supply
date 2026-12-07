"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlusIcon } from "@/components/layout/shellIcons";
import { Input, Select } from "@/components/ui/Field";
import { TemporaryPasswordCard } from "@/components/ui/TemporaryPasswordCard";
import { DataTable, type DataColumn } from "@/components/ui/redesign/DataTable";
import { ListPage } from "@/components/ui/redesign/ListPage";
import { StatusBadge } from "@/components/ui/redesign/StatusBadge";
import { showShellNotice } from "@/components/ui/redesign/ShellNotice";
import { useCadastroJanela } from "@/components/ui/redesign/CadastroJanela";
import { FieldError, FormFooter, NEW_RECORD, useEditParam } from "@/components/requisicoes/setup/shared";
import { inviteUser, resetUserPassword, updateUser } from "@/app/(dashboard)/configuracoes/usuarios-actions";
import { ROLE_LABELS, type SupplyRole } from "@/lib/config/supplyModules";
import { settingsHref } from "@/lib/config/settingsTabs";
import { ROLE_HINTS, ROLE_OPTIONS, type UserField } from "@/lib/users/userAccess";
import type { BusinessUnitRow, DepartmentRow, UserRow } from "@/services/requisicoesSetup";

const dateTime = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function lastAccess(user: UserRow): string {
  if (user.lastAccessAt) return dateTime.format(new Date(user.lastAccessAt));
  return user.mustChangePassword ? "Aguardando o 1º acesso" : "Nunca entrou";
}

// Parametrização › Usuários e acesso: convidar (senha temporária mostrada uma
// vez, troca obrigatória no 1º acesso), papel, desativar e nova senha. As
// permissões das Requisições ficam em Empresas do grupo e Setores.
export function UsersPanel({ users, units, departments, currentUserId }: { users: UserRow[]; units: BusinessUnitRow[]; departments: DepartmentRow[]; currentUserId: string }) {
  const { editing, hrefFor, open, close } = useEditParam();
  const current = editing === NEW_RECORD ? null : users.find((u) => u.id === editing) ?? null;
  const showDialog = editing === NEW_RECORD || Boolean(current);

  const columns: DataColumn<UserRow>[] = [
    { key: "name", label: "Nome", width: "minmax(180px,1.6fr)", render: (u) => <span className="font-medium">{u.name}{u.id === currentUserId && <span className="supply-you"> (você)</span>}</span> },
    { key: "email", label: "E-mail", width: "minmax(200px,1.6fr)", render: (u) => u.email },
    { key: "role", label: "Papel", width: "minmax(120px,1fr)", render: (u) => ROLE_LABELS[u.role as SupplyRole] ?? u.role },
    { key: "access", label: "Último acesso", width: "minmax(150px,1fr)", render: (u) => lastAccess(u) },
    { key: "status", label: "Situação", width: "110px", render: (u) => <StatusBadge tone={u.active ? "success" : "neutral"}>{u.active ? "Ativo" : "Inativo"}</StatusBadge> },
  ];

  return (
    <ListPage
      title="Usuários e acesso"
      subtitle="Convide as pessoas, defina o papel de cada uma e desative quem saiu. O que cada pessoa faz nas requisições é definido em Empresas do grupo e Setores."
      label="Usuários"
      actions={<button type="button" className="shell-btn shell-btn--primary supply-btn" onClick={() => open(NEW_RECORD)} data-new-record><PlusIcon size={14} strokeWidth={2} />Convidar pessoa</button>}
      dialog={showDialog ? { title: current ? current.name : "Convidar pessoa", onClose: close, content: <UserForm user={current} units={units} departments={departments} isSelf={current?.id === currentUserId} /> } : undefined}
    >
      <DataTable label="Usuários" columns={columns} rows={users} rowKey={(u) => u.id} rowHref={(u) => hrefFor(u.id)} rowLabel={(u) => u.name} linkColumn="name" minWidth={860} />
    </ListPage>
  );
}

function UserForm({ user, units, departments, isSelf }: { user: UserRow | null; units: BusinessUnitRow[]; departments: DepartmentRow[]; isSelf: boolean }) {
  const router = useRouter();
  const janela = useCadastroJanela();
  const [values, setValues] = useState({ name: user?.name ?? "", email: user?.email ?? "", role: (user?.role as SupplyRole) ?? "REQUESTER" });
  const [active, setActive] = useState(user?.active ?? true);
  const [errors, setErrors] = useState<Partial<Record<UserField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [password, setPassword] = useState<{ email: string; value: string } | null>(null);
  const set = (key: keyof typeof values, value: string) => { setValues((v) => ({ ...v, [key]: value })); setErrors((e) => ({ ...e, [key]: undefined })); };

  const finish = () => { janela?.closeNow(); router.refresh(); };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    const result = user ? await updateUser({ id: user.id, values: { ...values, active } }) : await inviteUser({ values });
    setSaving(false);
    if (!result.ok) {
      setErrors(result.errors);
      setMessage(result.message ?? "Confira os campos destacados.");
      return;
    }
    if (result.temporaryPassword) {
      setPassword({ email: values.email.trim().toLowerCase(), value: result.temporaryPassword });
      return;
    }
    showShellNotice("Acesso atualizado.");
    finish();
  }

  async function onReset() {
    if (!user) return;
    setSaving(true);
    setMessage(null);
    const result = await resetUserPassword({ id: user.id });
    setSaving(false);
    setConfirmReset(false);
    if (!result.ok) return setMessage(result.message ?? "Não foi possível gerar a senha.");
    if (result.temporaryPassword) setPassword({ email: user.email, value: result.temporaryPassword });
  }

  if (password) {
    return (
      <div className="supply-form">
        <div className="supply-form__body">
          <TemporaryPasswordCard email={password.email} temporaryPassword={password.value} onDismiss={finish} />
          <p className="supply-form__hint">No primeiro acesso, o Supply pede uma senha nova. Mande a senha por um canal seguro, nunca junto com o e-mail.</p>
        </div>
      </div>
    );
  }

  const roleHint = ROLE_HINTS[values.role];
  const unitPerms = user ? units.flatMap((u) => u.members.filter((m) => m.userId === user.id).map((m) => `${u.name}: ${[m.canRequest && "pedir", m.canBuy && "comprar", m.canReceive && "receber", m.isDirector && "Diretoria"].filter(Boolean).join(", ")}`)) : [];
  const deptPerms = user ? departments.flatMap((d) => d.members.filter((m) => m.userId === user.id).map((m) => `${d.name}: ${[m.canCreate && "criar", m.canViewSector && "ver o setor", m.isManager && "gestor"].filter(Boolean).join(", ")}`)) : [];

  return (
    <form className="supply-form" onSubmit={onSubmit} noValidate>
      <div className="supply-form__body">
        <fieldset className="supply-wizard__group">
          <legend>Pessoa</legend>
          <div className="supply-wizard__grid">
            <div className="supply-wizard__field is-wide">
              <label htmlFor="usr-name">Nome completo *</label>
              <Input id="usr-name" value={values.name} maxLength={120} required onChange={(e) => set("name", e.target.value)} aria-invalid={errors.name ? true : undefined} aria-describedby="usr-name-erro" />
              <FieldError id="usr-name-erro" message={errors.name} />
            </div>
            <div className="supply-wizard__field">
              <label htmlFor="usr-email">E-mail (login) *</label>
              <Input id="usr-email" type="email" value={values.email} maxLength={160} required readOnly={Boolean(user)} onChange={(e) => set("email", e.target.value)} aria-invalid={errors.email ? true : undefined} aria-describedby="usr-email-erro" />
              <FieldError id="usr-email-erro" message={errors.email} />
            </div>
            <div className="supply-wizard__field">
              <label htmlFor="usr-role">Papel *</label>
              <Select id="usr-role" value={values.role} disabled={isSelf} onChange={(e) => set("role", e.target.value)} aria-describedby="usr-role-dica">
                {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </Select>
              <span id="usr-role-dica" className="supply-form__hint">{isSelf ? "Você não pode mudar o próprio papel." : roleHint}</span>
            </div>
          </div>
          {user && (
            <label className="supply-form__check">
              <input type="checkbox" checked={active} disabled={isSelf} onChange={(e) => setActive(e.target.checked)} /> Acesso ativo {isSelf ? "(você não pode desativar o seu próprio acesso)" : "(desativado, a pessoa não consegue entrar; os registros dela continuam)"}
            </label>
          )}
          {!user && <p className="supply-form__hint">Ao convidar, o Supply cria uma senha temporária, mostrada uma única vez, para você repassar.</p>}
        </fieldset>

        {user && !isSelf && (
          <fieldset className="supply-wizard__group">
            <legend>Senha</legend>
            <p className="supply-form__hint">Esqueceu a senha? Gere uma temporária: a atual deixa de valer e a pessoa troca no próximo acesso.</p>
            <div className="supply-form__actions">
              {confirmReset ? (
                <>
                  <button type="button" className="shell-btn shell-btn--outline" onClick={() => setConfirmReset(false)}>Manter a senha atual</button>
                  <button type="button" className="shell-btn shell-btn--primary supply-btn" disabled={saving} onClick={onReset}>Confirmar nova senha</button>
                </>
              ) : (
                <button type="button" className="shell-btn shell-btn--outline" disabled={!user.active} onClick={() => setConfirmReset(true)}>Gerar senha temporária</button>
              )}
            </div>
          </fieldset>
        )}

        {user && (
          <fieldset className="supply-wizard__group">
            <legend>Nas requisições</legend>
            {unitPerms.length + deptPerms.length === 0 ? (
              <p className="supply-form__hint">Ainda sem permissões. Defina em <Link href={settingsHref("empresas")}>Empresas do grupo</Link> e <Link href={settingsHref("setores")}>Setores e permissões</Link>.</p>
            ) : (
              <ul className="supply-form__list">
                {[...unitPerms, ...deptPerms].map((line) => <li key={line}>{line}</li>)}
              </ul>
            )}
          </fieldset>
        )}
      </div>
      <FormFooter saving={saving} message={message} />
    </form>
  );
}
