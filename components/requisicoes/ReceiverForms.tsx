"use client";

import { useState, type FormEvent } from "react";
import { Input, Textarea } from "@/components/ui/Field";
import { FieldError } from "@/components/requisicoes/setup/shared";
import { registerReceipt, undoLastReceipt } from "@/app/(dashboard)/logistica/recebimento/actions";
import { formatQuantity, parseQuantity } from "@/lib/requisicoes/items";
import { MIN_REASON } from "@/lib/requisicoes/lifecycle";
import { remainingEntries, validateReceipt } from "@/lib/requisicoes/receipt";
import type { RequisitionDetail } from "@/services/requisicoes";

const MAX_REASON = 500;
type Done = (message?: string) => void;

// Registrar recebimento: a data da chegada e quanto chegou de cada item
// (item em branco não entra). "Receber tudo" preenche o que falta. Mais que
// o pedido é aceito, com aviso aqui e no histórico.
export function ReceiptForm({ requisition: req, today, onCancel, onDone }: { requisition: RequisitionDetail; today: string; onCancel: () => void; onDone: Done }) {
  const [receivedOn, setReceivedOn] = useState(today);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function receiveAll() {
    const missing = remainingEntries(req.items.map((i) => ({ id: i.id, ordered: i.quantityMilli, received: i.receivedMilli })));
    setQuantities(Object.fromEntries(missing.map((e) => [e.itemId, formatQuantity(e.quantity)])));
    setErrors({});
    setMessage(null);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const check = validateReceipt({ receivedOn, quantities }, req.items, { today, purchaseDate: req.purchaseDate });
    if (!check.ok) {
      const flat: Record<string, string> = check.errors.receivedOn ? { receivedOn: check.errors.receivedOn } : {};
      for (const [id, error] of Object.entries(check.errors.quantities ?? {})) flat[`qty:${id}`] = error;
      setErrors(flat);
      return setMessage(check.errors.form ?? "Confira os campos destacados.");
    }
    setSaving(true);
    setMessage(null);
    const result = await registerReceipt({ id: req.id, receivedOn, quantities });
    setSaving(false);
    if (!result.ok) {
      setErrors((result.errors ?? {}) as Record<string, string>);
      return setMessage(result.message ?? "Não foi possível registrar o recebimento.");
    }
    onDone(result.message);
  }

  return (
    <form className="supply-req__item-form" onSubmit={onSubmit} noValidate data-receipt-form>
      <h3 className="supply-req__item-title">Registrar recebimento</h3>
      <div className="supply-wizard__grid">
        <div className="supply-wizard__field">
          <label htmlFor="rcv-date">Data da chegada *</label>
          <Input id="rcv-date" type="date" max={today} min={req.purchaseDate ?? undefined} value={receivedOn} onChange={(e) => { setReceivedOn(e.target.value); setErrors((er) => ({ ...er, receivedOn: "" })); }} aria-invalid={errors.receivedOn ? true : undefined} aria-describedby="rcv-date-erro" />
          <FieldError id="rcv-date-erro" message={errors.receivedOn || undefined} />
        </div>
        <div className="supply-wizard__field supply-req__receive-all">
          <button type="button" className="shell-btn shell-btn--outline" onClick={receiveAll} data-receive-all>Receber tudo o que falta</button>
        </div>
      </div>

      <div className="supply-grid supply-req__items">
        <table>
          <caption className="sr-only">Quantidades recebidas</caption>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col" className="is-start">Produto</th>
              <th scope="col" className="is-num">Pedido</th>
              <th scope="col" className="is-num">Já recebido</th>
              <th scope="col" className="is-num">Falta</th>
              <th scope="col" className="is-num">Chegou agora</th>
            </tr>
          </thead>
          <tbody>
            {req.items.map((item, index) => {
              const key = `qty:${item.id}`;
              const now = parseQuantity(quantities[item.id] ?? "") ?? 0;
              const missing = Math.max(0, item.quantityMilli - item.receivedMilli);
              const over = now > 0 && item.receivedMilli + now > item.quantityMilli;
              return (
                <tr key={item.id}>
                  <td>{index + 1}</td>
                  <th scope="row"><span className="supply-grid__name">{item.productCode} · {item.productDescription}</span></th>
                  <td className="is-num">{formatQuantity(item.quantityMilli)} {item.unit}</td>
                  <td className="is-num">{formatQuantity(item.receivedMilli)}</td>
                  <td className="is-num">{formatQuantity(missing)}</td>
                  <td className="is-num">
                    <label htmlFor={`rcv-qty-${item.id}`} className="sr-only">Quantidade que chegou do item {index + 1}</label>
                    <Input id={`rcv-qty-${item.id}`} className="supply-req__price" inputMode="decimal" placeholder="0" value={quantities[item.id] ?? ""} onChange={(e) => { setQuantities((q) => ({ ...q, [item.id]: e.target.value })); setErrors((er) => ({ ...er, [key]: "" })); }} aria-invalid={errors[key] ? true : undefined} aria-describedby={`rcv-qty-${item.id}-erro`} />
                    <FieldError id={`rcv-qty-${item.id}-erro`} message={errors[key] || undefined} />
                    {over && !errors[key] && <span className="supply-form__hint supply-req__over">Acima do pedido: aceito e registrado no histórico.</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="supply-form__hint">Deixe em branco o item que não chegou. A requisição conclui quando todo item tiver recebido ao menos o pedido.</p>

      <div className="supply-req__item-actions">
        <span role="status" className="supply-form__message">{message}</span>
        <div>
          <button type="button" className="supply-wizard__cancel" onClick={onCancel}>Voltar</button>
          <button type="submit" className="shell-btn shell-btn--primary supply-btn" disabled={saving} data-receipt-submit>{saving ? "Registrando..." : "Registrar recebimento"}</button>
        </div>
      </div>
    </form>
  );
}

// Desfazer o último recebimento: estorno com motivo (nada é apagado).
export function UndoReceiptForm({ requisition: req, onCancel, onDone }: { requisition: RequisitionDetail; onCancel: () => void; onDone: Done }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (reason.trim().length < MIN_REASON) return setError(`Informe o motivo (pelo menos ${MIN_REASON} caracteres).`);
    setSaving(true);
    setMessage(null);
    const result = await undoLastReceipt({ id: req.id, reason });
    setSaving(false);
    if (!result.ok) {
      setError(result.errors?.reason);
      return setMessage(result.message ?? "Não foi possível desfazer.");
    }
    onDone(result.message);
  }

  return (
    <form className="supply-req__item-form" onSubmit={onSubmit} noValidate data-undo-receipt-form>
      <h3 className="supply-req__item-title">Desfazer último recebimento</h3>
      <fieldset className="supply-wizard__group supply-req__reason">
        <legend>Motivo *</legend>
        <label htmlFor="rcv-reason" className="sr-only">Motivo</label>
        <Textarea id="rcv-reason" rows={3} maxLength={MAX_REASON} value={reason} autoFocus onChange={(e) => { setReason(e.target.value); setError(undefined); }} aria-invalid={error ? true : undefined} aria-describedby="rcv-reason-erro rcv-reason-dica" />
        <FieldError id="rcv-reason-erro" message={error} />
        <span id="rcv-reason-dica" className="supply-form__hint">{reason.length} de {MAX_REASON} caracteres. O último lançamento é estornado (fica no histórico) e a situação é recalculada.</span>
      </fieldset>
      <div className="supply-req__item-actions">
        <span role="status" className="supply-form__message">{message}</span>
        <div>
          <button type="button" className="supply-wizard__cancel" onClick={onCancel}>Voltar</button>
          <button type="submit" className="shell-btn shell-btn--danger" disabled={saving} data-undo-submit>{saving ? "Desfazendo..." : "Desfazer recebimento"}</button>
        </div>
      </div>
    </form>
  );
}
