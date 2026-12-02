"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { FieldError } from "@/components/requisicoes/setup/shared";
import { saveItem, searchProducts } from "@/app/(dashboard)/compras/requisicoes/actions";
import { formatMoney, parseMoney } from "@/lib/requisicoes/setup";
import { MIN_PRODUCT_SEARCH, formatQuantity, lineTotal, parseQuantity, validateItem, validatePhoto, type ItemField } from "@/lib/requisicoes/items";
import type { ProductOption, RequisitionItemRow } from "@/services/requisicoes";

type Product = Pick<ProductOption, "id" | "code" | "description" | "unit">;

// Adicionar ou editar um item. Como no sistema antigo: busca o produto com 3
// letras do código ou da descrição, preenche código, descrição e unidade, e
// pede quantidade, data de necessidade, equipamento, marca/modelo, local e
// descrição de uso, mais a foto opcional. Novo: o valor unitário estimado,
// que já vem com o valor de referência do catálogo.
export function ItemForm({ requisitionId, item, today, onDone }: { requisitionId: string; item: RequisitionItemRow | null; today: string; onDone: (saved: boolean) => void }) {
  const [product, setProduct] = useState<Product | null>(item ? { id: item.productId, code: item.productCode, description: item.productDescription, unit: item.unit } : null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductOption[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [values, setValues] = useState({
    quantity: item ? formatQuantity(item.quantityMilli) : "",
    unitPrice: item ? formatMoney(item.unitPriceCents) : "",
    needDate: item?.needDate ?? "",
    equipment: item?.equipment ?? "",
    brandModel: item?.brandModel ?? "",
    useLocation: item?.useLocation ?? "",
    useDescription: item?.useDescription ?? "",
  });
  const [hasEquipment, setHasEquipment] = useState(Boolean(item?.equipment));
  const [photo, setPhoto] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<ItemField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof values, value: string) => { setValues((v) => ({ ...v, [key]: value })); setErrors((e) => ({ ...e, [key]: undefined })); };

  useEffect(() => { if (!item) document.getElementById("item-search")?.focus(); }, [item]);

  // Busca com 3 letras, 300 ms depois de parar de digitar.
  useEffect(() => {
    const q = query.trim();
    if (q.length < MIN_PRODUCT_SEARCH) { setResults(null); return; }
    let alive = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      const found = await searchProducts({ requisitionId, q });
      if (alive) { setResults(found); setSearching(false); }
    }, 300);
    return () => { alive = false; clearTimeout(timer); };
  }, [query, requisitionId]);

  function choose(option: ProductOption) {
    setProduct(option);
    setQuery("");
    setResults(null);
    setErrors((e) => ({ ...e, product: undefined, quantity: undefined }));
    if (!values.unitPrice && option.referencePriceCents) set("unitPrice", formatMoney(option.referencePriceCents));
    setTimeout(() => document.getElementById("item-quantity")?.focus(), 50);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    // As mesmas regras do servidor, para avisar antes de enviar.
    const payload = { ...values, equipment: hasEquipment ? values.equipment : "", productId: product?.id ?? "" };
    const check = validateItem(payload, { today, unit: product?.unit ?? null });
    const photoError = photo ? validatePhoto(photo) : null;
    if (!check.ok || photoError) {
      setErrors({ ...(check.ok ? {} : check.errors), ...(photoError ? { photo: photoError } : {}) });
      setMessage("Confira os campos destacados.");
      return;
    }
    const form = new FormData();
    form.set("requisitionId", requisitionId);
    if (item) form.set("itemId", item.id);
    for (const [key, value] of Object.entries(payload)) form.set(key, value);
    if (photo) form.set("photo", photo);
    if (removePhoto) form.set("removePhoto", "1");
    setSaving(true);
    setMessage(null);
    const result = await saveItem(form);
    setSaving(false);
    if (!result.ok) {
      setErrors(result.errors ?? {});
      setMessage(result.message ?? "Não foi possível salvar o item.");
      return;
    }
    onDone(true);
  }

  const quantity = parseQuantity(values.quantity);
  const price = parseMoney(values.unitPrice);
  const preview = quantity && price ? formatMoney(lineTotal(quantity, price), true) : null;
  const field = (key: keyof typeof values, label: string, props: Record<string, unknown> = {}, wide = false) => (
    <div className={wide ? "supply-wizard__field is-wide" : "supply-wizard__field"}>
      <label htmlFor={`item-${key}`}>{label}</label>
      <Input id={`item-${key}`} value={values[key]} onChange={(e) => set(key, e.target.value)} aria-invalid={errors[key as ItemField] ? true : undefined} aria-describedby={`item-${key}-erro`} {...props} />
      <FieldError id={`item-${key}-erro`} message={errors[key as ItemField]} />
    </div>
  );

  return (
    <form className="supply-req__item-form" onSubmit={onSubmit} noValidate data-item-form>
      <h3 className="supply-req__item-title">{item ? "Editar item" : "Adicionar item"}</h3>

      <fieldset className="supply-wizard__group">
        <legend>1. Produto</legend>
        <div className="supply-wizard__grid">
          <div className="supply-wizard__field is-wide supply-req__search">
            <label htmlFor="item-search">{product ? "Trocar produto" : "Buscar produto *"}</label>
            <Input id="item-search" type="search" value={query} autoComplete="off" placeholder="Código ou descrição (3 letras ou mais)" onChange={(e) => setQuery(e.target.value)} aria-describedby="item-product-erro item-search-dica" aria-invalid={errors.product ? true : undefined} />
            <span id="item-search-dica" className="sr-only">A lista mostra só os produtos ativos que esta empresa pode comprar.</span>
            {results && (
              <div className="supply-req__results" aria-live="polite">
                {results.length === 0 ? (
                  <p className="supply-form__hint">Nenhum produto encontrado para esta empresa. Peça a Compras para cadastrar.</p>
                ) : (
                  <ul aria-label="Produtos encontrados">
                    {results.map((option) => (
                      <li key={option.id}>
                        <button type="button" onClick={() => choose(option)}>
                          <strong>{option.code}</strong> {option.description} <span>({option.unit})</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {searching && !results && <span className="supply-form__hint">Buscando...</span>}
            <FieldError id="item-product-erro" message={errors.product} />
          </div>
          <div className="supply-wizard__field">
            <label htmlFor="item-code">Código</label>
            <Input id="item-code" value={product?.code ?? ""} readOnly tabIndex={-1} />
          </div>
          <div className="supply-wizard__field">
            <label htmlFor="item-unit">Unidade</label>
            <Input id="item-unit" value={product?.unit ?? ""} readOnly tabIndex={-1} />
          </div>
          <div className="supply-wizard__field is-wide">
            <label htmlFor="item-description">Descrição</label>
            <Input id="item-description" value={product?.description ?? ""} readOnly tabIndex={-1} />
          </div>
        </div>
      </fieldset>

      <fieldset className="supply-wizard__group">
        <legend>2. Detalhes</legend>
        <div className="supply-wizard__grid supply-wizard__grid--3">
          {field("quantity", "Quantidade *", { inputMode: "decimal", placeholder: product?.unit === "UN" ? "1" : "0,000" })}
          {field("unitPrice", "Valor unitário estimado (R$) *", { inputMode: "decimal", placeholder: "0,00" })}
          {field("needDate", "Data de necessidade *", { type: "date", min: today })}
          <div className="supply-wizard__field">
            <label htmlFor="item-has-equipment">Número do equipamento?</label>
            <Select id="item-has-equipment" value={hasEquipment ? "sim" : "nao"} onChange={(e) => setHasEquipment(e.target.value === "sim")}>
              <option value="nao">Não</option>
              <option value="sim">Sim</option>
            </Select>
          </div>
          {hasEquipment && field("equipment", "Número do equipamento", { maxLength: 60 })}
          {field("brandModel", "Marca / modelo / observação *", { maxLength: 120 }, true)}
          {field("useLocation", "Local de uso *", { maxLength: 60 })}
        </div>
        {preview && <p className="supply-form__hint">Total do item: <strong>{preview}</strong></p>}
      </fieldset>

      <fieldset className="supply-wizard__group">
        <legend>3. Descrição de uso / aplicação *</legend>
        <label htmlFor="item-useDescription" className="sr-only">Descrição de uso</label>
        <Textarea id="item-useDescription" rows={2} maxLength={160} value={values.useDescription} placeholder="Para que o item vai ser usado." onChange={(e) => set("useDescription", e.target.value)} aria-invalid={errors.useDescription ? true : undefined} aria-describedby="item-useDescription-erro item-useDescription-conta" />
        <span id="item-useDescription-conta" className="supply-form__hint">{values.useDescription.length} de 160 caracteres.</span>
        <FieldError id="item-useDescription-erro" message={errors.useDescription} />
      </fieldset>

      <fieldset className="supply-wizard__group">
        <legend>4. Foto do item (opcional)</legend>
        {item?.photoUrl && !removePhoto && !photo && (
          <p className="supply-form__hint">
            Já tem foto: <a href={item.photoUrl} target="_blank" rel="noreferrer">ver foto</a> ·{" "}
            <button type="button" className="supply-req__link is-danger" onClick={() => setRemovePhoto(true)}>Remover foto</button>
          </p>
        )}
        <label htmlFor="item-photo" className="sr-only">Foto do item</label>
        <input id="item-photo" type="file" className="supply-req__file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { setPhoto(e.target.files?.[0] ?? null); setErrors((er) => ({ ...er, photo: undefined })); }} aria-describedby="item-photo-dica item-photo-erro" />
        <span id="item-photo-dica" className="supply-form__hint">PNG, JPG ou WebP até 5 MB.{removePhoto ? " A foto atual será removida ao salvar." : ""}</span>
        <FieldError id="item-photo-erro" message={errors.photo} />
      </fieldset>

      <div className="supply-req__item-actions">
        <span role="status" className="supply-form__message">{message}</span>
        <div>
          <button type="button" className="supply-wizard__cancel" onClick={() => onDone(false)}>Cancelar</button>
          <button type="submit" className="shell-btn shell-btn--primary supply-btn" disabled={saving}>{saving ? "Salvando..." : item ? "Salvar item" : "Adicionar item"}</button>
        </div>
      </div>
    </form>
  );
}
