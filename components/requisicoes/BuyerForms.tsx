"use client";

import { useState, type FormEvent } from "react";
import { Input, Textarea } from "@/components/ui/Field";
import { FieldError } from "@/components/requisicoes/setup/shared";
import { cancelRequisition, changeForecast, purchaseRequisition, reopenRequisition, returnRequisition } from "@/app/(dashboard)/compras/fila/actions";
import { formatMoney, parseMoney } from "@/lib/requisicoes/setup";
import { formatQuantity, lineTotal } from "@/lib/requisicoes/items";
import { MIN_REASON } from "@/lib/requisicoes/lifecycle";
import { BUYER_ACTION_LABELS, validatePurchase, type BuyerAction } from "@/lib/requisicoes/purchase";
import type { RequisitionDetail } from "@/services/requisicoes";

const MAX_REASON = 500;
type Done = (message?: string) => void;

// Registrar compra: data da compra, previsão de chegada e o valor unitário
// da compra de cada item (sugestão: o da compra anterior ou o estimado).
// Acima do total aprovado, o servidor manda para nova aprovação.
export function PurchaseForm({ requisition: req, today, onCancel, onDone }: { requisition: RequisitionDetail; today: string; onCancel: () => void; onDone: Done }) {
  const [purchaseDate, setPurchaseDate] = useState(req.purchaseDate ?? today);
  const [forecastDate, setForecastDate] = useState(req.forecastDate ?? "");
  const [prices, setPrices] = useState<Record<string, string>>(() => Object.fromEntries(req.items.map((i) => [i.id, formatMoney(i.purchaseUnitPriceCents ?? i.unitPriceCents)])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const total = req.items.reduce((sum, i) => sum + lineTotal(i.quantityMilli, parseMoney(prices[i.id] ?? "") ?? 0), 0);
  const reference = req.approvedTotalCents ?? req.estimatedTotalCents;
  const above = total > reference;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const check = validatePurchase({ purchaseDate, forecastDate, prices }, req.items, today);
    if (!check.ok) {
      const flat: Record<string, string> = { ...(check.errors.purchaseDate ? { purchaseDate: check.errors.purchaseDate } : {}), ...(check.errors.forecastDate ? { forecastDate: check.errors.forecastDate } : {}) };
      for (const [id, error] of Object.entries(check.errors.prices ?? {})) flat[`price:${id}`] = error;
      setErrors(flat);
      return setMessage("Confira os campos destacados.");
    }
    setSaving(true);
    setMessage(null);
    const result = await purchaseRequisition({ id: req.id, purchaseDate, forecastDate, prices });
    setSaving(false);
    if (!result.ok) {
      setErrors((result.errors ?? {}) as Record<string, string>);
      return setMessage(result.message ?? "Não foi possível registrar a compra.");
    }
    onDone(result.message);
  }

  return (
    <form className="supply-req__item-form" onSubmit={onSubmit} noValidate data-purchase-form>
      <h3 className="supply-req__item-title">Registrar compra</h3>
      <fieldset className="supply-wizard__group">
        <legend>1. Datas</legend>
        <div className="supply-wizard__grid">
          <div className="supply-wizard__field">
            <label htmlFor="buy-purchaseDate">Data da compra *</label>
            <Input id="buy-purchaseDate" type="date" max={today} value={purchaseDate} onChange={(e) => { setPurchaseDate(e.target.value); setErrors((er) => ({ ...er, purchaseDate: "" })); }} aria-invalid={errors.purchaseDate ? true : undefined} aria-describedby="buy-purchaseDate-erro" />
            <FieldError id="buy-purchaseDate-erro" message={errors.purchaseDate || undefined} />
          </div>
          <div className="supply-wizard__field">
            <label htmlFor="buy-forecastDate">Previsão de chegada *</label>
            <Input id="buy-forecastDate" type="date" min={today} value={forecastDate} onChange={(e) => { setForecastDate(e.target.value); setErrors((er) => ({ ...er, forecastDate: "" })); }} aria-invalid={errors.forecastDate ? true : undefined} aria-describedby="buy-forecastDate-erro" />
            <FieldError id="buy-forecastDate-erro" message={errors.forecastDate || undefined} />
          </div>
        </div>
      </fieldset>

      <fieldset className="supply-wizard__group">
        <legend>2. Valor unitário da compra de cada item</legend>
        <div className="supply-grid supply-req__items">
          <table>
            <caption className="sr-only">Valores da compra</caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col" className="is-start">Produto</th>
                <th scope="col" className="is-num">Qtde.</th>
                <th scope="col" className="is-num">Estimado</th>
                <th scope="col" className="is-num">Valor da compra (R$) *</th>
                <th scope="col" className="is-num">Total</th>
              </tr>
            </thead>
            <tbody>
              {req.items.map((item, index) => {
                const key = `price:${item.id}`;
                const cents = parseMoney(prices[item.id] ?? "");
                return (
                  <tr key={item.id}>
                    <td>{index + 1}</td>
                    <th scope="row"><span className="supply-grid__name">{item.productCode} · {item.productDescription}</span></th>
                    <td className="is-num">{formatQuantity(item.quantityMilli)} {item.unit}</td>
                    <td className="is-num">{formatMoney(item.unitPriceCents, true)}</td>
                    <td className="is-num">
                      <label htmlFor={`buy-price-${item.id}`} className="sr-only">Valor da compra do item {index + 1}</label>
                      <Input id={`buy-price-${item.id}`} className="supply-req__price" inputMode="decimal" value={prices[item.id] ?? ""} onChange={(e) => { setPrices((p) => ({ ...p, [item.id]: e.target.value })); setErrors((er) => ({ ...er, [key]: "" })); }} aria-invalid={errors[key] ? true : undefined} aria-describedby={`buy-price-${item.id}-erro`} />
                      <FieldError id={`buy-price-${item.id}-erro`} message={errors[key] || undefined} />
                    </td>
                    <td className="is-num">{cents ? formatMoney(lineTotal(item.quantityMilli, cents), true) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="supply-form__hint" aria-live="polite">
          Total da compra: <strong>{formatMoney(total, true)}</strong> · {req.approvedTotalCents != null ? "aprovado" : "estimado"}: {formatMoney(reference, true)}.
          {above && " Como passou do aprovado, pode precisar de nova aprovação do gestor ou da Diretoria, conforme os valores da empresa (Parametrização › Empresas do grupo)."}
        </p>
      </fieldset>

      <div className="supply-req__item-actions">
        <span role="status" className="supply-form__message">{message}</span>
        <div>
          <button type="button" className="supply-wizard__cancel" onClick={onCancel}>Voltar</button>
          <button type="submit" className="shell-btn shell-btn--primary supply-btn" disabled={saving} data-purchase-submit>{saving ? "Registrando..." : "Registrar compra"}</button>
        </div>
      </div>
    </form>
  );
}

const REASON_COPY: Record<Exclude<BuyerAction, "COMPRAR">, { hint: string; submit: string; danger?: true }> = {
  DEVOLVER: { hint: "O solicitante vê o motivo, ajusta a requisição e reenvia. A aprovação recomeça.", submit: "Devolver" },
  CANCELAR: { hint: "A requisição fica cancelada. Compras pode reabrir depois, com motivo.", submit: "Cancelar requisição", danger: true },
  ALTERAR_PREVISAO: { hint: "A previsão antiga e a nova ficam no histórico.", submit: "Salvar previsão" },
  REABRIR: { hint: "Comprada volta para Aguardando compra; cancelada volta para aprovação, começando pelo gestor do setor.", submit: "Reabrir" },
};

// Ações com motivo (e, na previsão, a nova data).
export function ReasonForm({ requisition: req, action, today, onCancel, onDone }: { requisition: RequisitionDetail; action: Exclude<BuyerAction, "COMPRAR">; today: string; onCancel: () => void; onDone: Done }) {
  const copy = REASON_COPY[action];
  const [reason, setReason] = useState("");
  const [forecastDate, setForecastDate] = useState(req.forecastDate ?? "");
  const [errors, setErrors] = useState<{ reason?: string; forecastDate?: string }>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const missing = {
      reason: reason.trim().length < MIN_REASON ? `Informe o motivo (pelo menos ${MIN_REASON} caracteres).` : undefined,
      forecastDate: action === "ALTERAR_PREVISAO" && (!forecastDate || forecastDate < today) ? "A previsão de chegada não pode ser no passado." : undefined,
    };
    if (missing.reason || missing.forecastDate) return setErrors(missing);
    setSaving(true);
    setMessage(null);
    const input = { id: req.id, reason };
    const result = action === "DEVOLVER" ? await returnRequisition(input)
      : action === "CANCELAR" ? await cancelRequisition(input)
      : action === "REABRIR" ? await reopenRequisition(input)
      : await changeForecast({ ...input, forecastDate });
    setSaving(false);
    if (!result.ok) {
      setErrors({ reason: result.errors?.reason });
      return setMessage(result.message ?? "Não foi possível registrar.");
    }
    onDone(result.message);
  }

  return (
    <form className="supply-req__item-form" onSubmit={onSubmit} noValidate data-reason-form={action}>
      <h3 className="supply-req__item-title">{BUYER_ACTION_LABELS[action]}</h3>
      {action === "ALTERAR_PREVISAO" && (
        <div className="supply-wizard__grid">
          <div className="supply-wizard__field">
            <label htmlFor="buy-newForecast">Nova previsão de chegada *</label>
            <Input id="buy-newForecast" type="date" min={today} value={forecastDate} onChange={(e) => { setForecastDate(e.target.value); setErrors((er) => ({ ...er, forecastDate: undefined })); }} aria-invalid={errors.forecastDate ? true : undefined} aria-describedby="buy-newForecast-erro" />
            <FieldError id="buy-newForecast-erro" message={errors.forecastDate} />
          </div>
        </div>
      )}
      <fieldset className="supply-wizard__group supply-req__reason">
        <legend>Motivo *</legend>
        <label htmlFor="buy-reason" className="sr-only">Motivo</label>
        <Textarea id="buy-reason" rows={3} maxLength={MAX_REASON} value={reason} autoFocus onChange={(e) => { setReason(e.target.value); setErrors((er) => ({ ...er, reason: undefined })); }} aria-invalid={errors.reason ? true : undefined} aria-describedby="buy-reason-erro buy-reason-dica" />
        <FieldError id="buy-reason-erro" message={errors.reason} />
        <span id="buy-reason-dica" className="supply-form__hint">{reason.length} de {MAX_REASON} caracteres. {copy.hint}</span>
      </fieldset>
      <div className="supply-req__item-actions">
        <span role="status" className="supply-form__message">{message}</span>
        <div>
          <button type="button" className="supply-wizard__cancel" onClick={onCancel}>Voltar</button>
          <button type="submit" className={copy.danger ? "shell-btn shell-btn--danger" : "shell-btn shell-btn--primary supply-btn"} disabled={saving} data-reason-submit>{saving ? "Registrando..." : copy.submit}</button>
        </div>
      </div>
    </form>
  );
}
