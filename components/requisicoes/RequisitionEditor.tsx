"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Textarea } from "@/components/ui/Field";
import { Alert } from "@/components/ui/redesign/Alert";
import { StatusBadge } from "@/components/ui/redesign/StatusBadge";
import { showShellNotice } from "@/components/ui/redesign/ShellNotice";
import { useCadastroJanela } from "@/components/ui/redesign/CadastroJanela";
import { deleteDraft, removeItem, saveNotes, sendRequisition } from "@/app/(dashboard)/compras/requisicoes/actions";
import { approveRequisition, rejectRequisition } from "@/app/(dashboard)/compras/aprovacoes/actions";
import { formatMoney } from "@/lib/requisicoes/setup";
import { MAX_NOTES, STATUS_TONES, brDate, formatQuantity, lineTotal } from "@/lib/requisicoes/items";
import { MIN_REASON, STATUS_LABELS, stepText, type Status } from "@/lib/requisicoes/lifecycle";
import { cn } from "@/lib/utils";
import type { RequisitionDetail } from "@/services/requisicoes";
import { BUYER_ACTION_LABELS, type BuyerAction } from "@/lib/requisicoes/purchase";
import { FieldError } from "./setup/shared";
import { PurchaseForm, ReasonForm } from "./BuyerForms";
import { RECEIVER_ACTION_LABELS, type ReceiverAction } from "@/lib/requisicoes/receipt";
import { ReceiptForm, UndoReceiptForm } from "./ReceiverForms";
import { ItemForm } from "./ItemForm";
import { statusLabel } from "./RequisitionsList";

const dateTime = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

type Tab = "itens" | "historico";

const MAX_REASON = 500;

// Ficha da requisição. O dono edita em Rascunho ou Devolvida (itens,
// observação, enviar e, no rascunho, excluir); quem aprova a etapa atual
// aprova ou reprova (fase C); para os demais, só leitura. Toda ação confere
// de novo no servidor.
export function RequisitionEditor({ requisition: req, editable, deletable, approvable = false, buyer = [], receiver = [], today }: { requisition: RequisitionDetail; editable: boolean; deletable: boolean; approvable?: boolean; buyer?: BuyerAction[]; receiver?: ReceiverAction[]; today: string }) {
  const router = useRouter();
  const janela = useCadastroJanela();
  const [tab, setTab] = useState<Tab>("itens");
  // Em aprovação com total da compra preenchido = nova aprovação por compra acima do aprovado.
  const step = stepText(req.status, req.stage, req.purchaseTotalCents != null);
  const [itemForm, setItemForm] = useState<string | null>(null); // "novo" ou id do item
  const [buyerForm, setBuyerForm] = useState<BuyerAction | null>(null); // fase D
  const [receiverForm, setReceiverForm] = useState<ReceiverAction | null>(null); // fase E
  const [notes, setNotes] = useState(req.notes);
  const [notesState, setNotesState] = useState<"" | "salvando" | "salvo">("");
  const [confirm, setConfirm] = useState<"send" | "delete" | "approve" | "reject" | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const bought = req.items.some((i) => i.purchaseUnitPriceCents != null);
  const receiving = ["COMPRADA", "RECEBIDA_PARCIAL", "CONCLUIDA"].includes(req.status) || req.items.some((i) => i.receivedMilli !== 0);
  const editingItem = itemForm && itemForm !== "novo" ? req.items.find((i) => i.id === itemForm) ?? null : null;
  const lastReturn = req.status === "DEVOLVIDA" ? [...req.events].reverse().find((e) => e.toStatus === "DEVOLVIDA") : undefined;

  async function run<T extends { ok: boolean; message?: string }>(action: () => Promise<T>, done: (result: T) => void) {
    setBusy(true);
    setMessage(null);
    const result = await action();
    setBusy(false);
    setConfirm(null);
    if (!result.ok) return setMessage(result.message ?? "Não foi possível concluir. Tente novamente.");
    done(result);
  }

  async function onNotesBlur() {
    if (!editable || notes === req.notes) return;
    setNotesState("salvando");
    const result = await saveNotes({ id: req.id, notes });
    setNotesState(result.ok ? "salvo" : "");
    if (!result.ok) setMessage(result.message ?? "Não foi possível salvar a observação.");
    else router.refresh();
  }

  const send = () => run(async () => {
    // Observação digitada e ainda não salva vai junto.
    if (notes !== req.notes) {
      const saved = await saveNotes({ id: req.id, notes });
      if (!saved.ok) return saved;
    }
    return sendRequisition({ id: req.id });
  }, (result) => {
    showShellNotice(result.message ?? "Requisição enviada.");
    router.refresh();
  });

  const remove = () => run(() => deleteDraft({ id: req.id }), () => {
    showShellNotice("Rascunho excluído.");
    janela?.closeNow();
    router.refresh();
  });

  // Depois de decidir, a requisição sai da fila: fecha a ficha.
  const decided = (result: { message?: string }) => {
    showShellNotice(result.message ?? "Decisão registrada.");
    janela?.closeNow();
    router.refresh();
  };

  // Alterar previsão: a requisição continua na fila; a ficha fica aberta.
  const stay = (message?: string) => {
    showShellNotice(message ?? "Alteração registrada.");
    setBuyerForm(null);
    router.refresh();
  };

  const approve = () => run(() => approveRequisition({ id: req.id }), decided);

  async function reject() {
    if (reason.trim().length < MIN_REASON) {
      setReasonError(`Informe o motivo (pelo menos ${MIN_REASON} caracteres).`);
      document.getElementById("req-reason")?.focus();
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await rejectRequisition({ id: req.id, reason });
    setBusy(false);
    if (!result.ok) {
      setReasonError(result.errors?.reason ?? null);
      return setMessage(result.message ?? "Não foi possível reprovar. Tente novamente.");
    }
    decided(result);
  }

  const removeLine = (itemId: string) => run(() => removeItem({ requisitionId: req.id, itemId }), () => {
    showShellNotice("Item removido.");
    router.refresh();
  });

  return (
    <div className="supply-form" data-requisition-editor>
      <div className="supply-form__body">
        {lastReturn && (
          <Alert prefix="Devolvida:" className="supply-req__alert">
            {lastReturn.message} Ajuste o que for preciso e envie de novo.
          </Alert>
        )}

        {confirm === "reject" && (
          <fieldset className="supply-wizard__group supply-req__reason">
            <legend>Motivo da reprovação *</legend>
            <label htmlFor="req-reason" className="sr-only">Motivo da reprovação</label>
            <Textarea
              id="req-reason" rows={3} maxLength={MAX_REASON} value={reason} autoFocus
              placeholder="Explique o que precisa mudar. O solicitante vê este texto e pode ajustar e reenviar."
              onChange={(e) => { setReason(e.target.value); setReasonError(null); }}
              aria-invalid={reasonError ? true : undefined} aria-describedby="req-reason-erro req-reason-dica"
            />
            <FieldError id="req-reason-erro" message={reasonError ?? undefined} />
            <span id="req-reason-dica" className="supply-form__hint">{reason.length} de {MAX_REASON} caracteres. A requisição volta ao solicitante como Devolvida.</span>
          </fieldset>
        )}

        <dl className="supply-req__summary">
          <div><dt>Situação</dt><dd><StatusBadge tone={STATUS_TONES[req.status]}>{statusLabel(req)}</StatusBadge></dd></div>
          {/* Etapa da aprovação: gestor do setor, Diretoria ou liberada para Compras (decisão de 04/12/2026). */}
          {step && <div><dt>Etapa</dt><dd>{step}</dd></div>}
          <div><dt>Solicitante</dt><dd>{req.requesterName}</dd></div>
          <div><dt>Setor</dt><dd>{req.departmentName}</dd></div>
          <div><dt>Empresa</dt><dd>{req.unitName}</dd></div>
          <div><dt>{req.submittedAt ? "Enviada em" : "Criada em"}</dt><dd>{dateTime.format(new Date(req.submittedAt ?? req.createdAt))}</dd></div>
          <div><dt>Total estimado</dt><dd className="supply-req__total">{formatMoney(req.estimatedTotalCents, true)}</dd></div>
          {req.approvedTotalCents != null && <div><dt>Total aprovado</dt><dd>{formatMoney(req.approvedTotalCents, true)}</dd></div>}
          {req.purchaseDate && <div><dt>Comprada em</dt><dd>{brDate(req.purchaseDate)}</dd></div>}
          {req.purchaseTotalCents != null && <div><dt>Total da compra</dt><dd>{formatMoney(req.purchaseTotalCents, true)}</dd></div>}
          {req.forecastDate && !req.arrivalDate && <div><dt>Previsão de chegada</dt><dd>{brDate(req.forecastDate)}</dd></div>}
          {req.arrivalDate && <div><dt>Chegou em</dt><dd>{brDate(req.arrivalDate)}</dd></div>}
        </dl>

        <div className="supply-req__tabbar">
          <div className="supply-req__tabs" role="tablist" aria-label="Requisição">
            {(["itens", "historico"] as Tab[]).map((key) => (
              <button key={key} type="button" role="tab" id={`req-tab-${key}`} aria-controls={`req-panel-${key}`} aria-selected={tab === key} className={cn("supply-req__tab", tab === key && "is-current")} onClick={() => setTab(key)}>
                {key === "itens" ? `Itens (${req.items.length})` : `Histórico (${req.events.length})`}
              </button>
            ))}
          </div>
          {req.number && (
            <a className="supply-req__link supply-req__pdf" href={`/compras/requisicoes/${req.id}/pdf`} target="_blank" rel="noreferrer" data-pdf>
              Abrir PDF<span className="sr-only"> (abre em nova aba)</span>
            </a>
          )}
        </div>

        {tab === "itens" ? (
          <div role="tabpanel" id="req-panel-itens" aria-labelledby="req-tab-itens">
            {receiverForm === "RECEBER" ? (
              <ReceiptForm requisition={req} today={today} onCancel={() => setReceiverForm(null)} onDone={(message) => decided({ message })} />
            ) : receiverForm === "DESFAZER" ? (
              <UndoReceiptForm requisition={req} onCancel={() => setReceiverForm(null)} onDone={(message) => decided({ message })} />
            ) : buyerForm === "COMPRAR" ? (
              <PurchaseForm requisition={req} today={today} onCancel={() => setBuyerForm(null)} onDone={(message) => decided({ message })} />
            ) : buyerForm ? (
              <ReasonForm requisition={req} action={buyerForm} today={today} onCancel={() => setBuyerForm(null)} onDone={(message) => (buyerForm === "ALTERAR_PREVISAO" ? stay(message) : decided({ message }))} />
            ) : itemForm ? (
              <ItemForm
                key={itemForm}
                requisitionId={req.id}
                item={editingItem}
                today={today}
                onDone={(saved) => { setItemForm(null); if (saved) { showShellNotice(editingItem ? "Item atualizado." : "Item adicionado."); router.refresh(); } }}
              />
            ) : (
              <>
                {req.items.length === 0 ? (
                  <p className="supply-req__empty">{editable ? "Nenhum item ainda. Clique em Adicionar item e busque o produto pelo código ou pela descrição." : "Esta requisição não tem itens."}</p>
                ) : (
                  <div className="supply-grid supply-req__items">
                    <table>
                      <caption className="sr-only">Itens da requisição</caption>
                      <thead>
                        <tr>
                          <th scope="col">#</th>
                          <th scope="col" className="is-start">Produto</th>
                          <th scope="col" className="is-num">Qtde.</th>
                          <th scope="col" className="is-num">Valor unit.</th>
                          <th scope="col" className="is-num">Total</th>
                          {bought && <th scope="col" className="is-num">Valor compra</th>}
                          {receiving && <th scope="col" className="is-num">Recebido</th>}
                          <th scope="col">Necessidade</th>
                          <th scope="col" className="is-start">Uso</th>
                          {editable && <th scope="col"><span className="sr-only">Ações</span></th>}
                        </tr>
                      </thead>
                      <tbody>
                        {req.items.map((item, index) => (
                          <tr key={item.id}>
                            <td>{index + 1}</td>
                            <th scope="row">
                              <span className="supply-grid__name">{item.productCode} · {item.productDescription}</span>
                              <span className="supply-grid__email">
                                {item.brandModel}{item.equipment ? ` · Equip. ${item.equipment}` : ""}
                                {item.photoUrl && <> · <a href={item.photoUrl} target="_blank" rel="noreferrer">Ver foto</a></>}
                              </span>
                            </th>
                            <td className="is-num">{formatQuantity(item.quantityMilli)} {item.unit}</td>
                            <td className="is-num">{formatMoney(item.unitPriceCents, true)}</td>
                            <td className="is-num">{formatMoney(lineTotal(item.quantityMilli, item.unitPriceCents), true)}</td>
                            {bought && <td className="is-num">{item.purchaseUnitPriceCents != null ? formatMoney(item.purchaseUnitPriceCents, true) : "—"}</td>}
                            {receiving && <td className="is-num">{formatQuantity(item.receivedMilli)} de {formatQuantity(item.quantityMilli)}</td>}
                            <td>{brDate(item.needDate)}</td>
                            <td className="supply-req__use"><span className="supply-grid__name">{item.useLocation}</span><span className="supply-grid__email">{item.useDescription}</span></td>
                            {editable && (
                              <td>
                                <div className="supply-req__row-actions">
                                <button type="button" className="supply-req__link" onClick={() => setItemForm(item.id)} aria-label={`Editar item ${index + 1}`}>Editar</button>
                                <button type="button" className="supply-req__link is-danger" disabled={busy} onClick={() => removeLine(item.id)} aria-label={`Remover item ${index + 1}`}>Remover</button>
                                </div>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {editable && (
                  <div className="supply-form__actions">
                    <button type="button" className="shell-btn shell-btn--outline" onClick={() => setItemForm("novo")} data-add-item>+ Adicionar item</button>
                  </div>
                )}

                <fieldset className="supply-wizard__group supply-req__notes">
                  <legend>Observação geral</legend>
                  {editable ? (
                    <>
                      <label htmlFor="req-notes" className="sr-only">Observação geral</label>
                      <Textarea id="req-notes" rows={3} maxLength={MAX_NOTES} value={notes} placeholder="Opcional. Algo que Compras precisa saber sobre o pedido todo." onChange={(e) => { setNotes(e.target.value); setNotesState(""); }} onBlur={onNotesBlur} aria-describedby="req-notes-dica" />
                      <span id="req-notes-dica" className="supply-form__hint" aria-live="polite">{notesState === "salvando" ? "Salvando..." : notesState === "salvo" ? "Observação salva." : `${notes.length} de ${MAX_NOTES} caracteres. Salva ao sair do campo.`}</span>
                    </>
                  ) : (
                    <p className="supply-req__text">{req.notes || "Sem observação."}</p>
                  )}
                </fieldset>
              </>
            )}
          </div>
        ) : (
          <div role="tabpanel" id="req-panel-historico" aria-labelledby="req-tab-historico">
            <ol className="supply-req__history">
              {[...req.events].reverse().map((e) => (
                <li key={e.id}>
                  <span className="supply-req__when">{dateTime.format(new Date(e.createdAt))}{e.actorName ? ` · ${e.actorName}` : ""}</span>
                  <span>{e.message}</span>
                  {e.fromStatus !== e.toStatus && <span className="supply-req__when">{e.fromStatus ? `${STATUS_LABELS[e.fromStatus as Status]} → ` : ""}{STATUS_LABELS[e.toStatus as Status]}</span>}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <div className="supply-form__footer">
        <span role="status" className="supply-form__message">{message}</span>
        <div>
          {confirm === "send" ? (
            <>
              <span className="supply-req__confirm">Enviar {req.items.length} {req.items.length === 1 ? "item" : "itens"} ({formatMoney(req.estimatedTotalCents, true)})? Depois não dá para editar.</span>
              <button type="button" className="supply-wizard__cancel" onClick={() => setConfirm(null)}>Voltar</button>
              <button type="button" className="shell-btn shell-btn--primary supply-btn" disabled={busy} onClick={send}>{busy ? "Enviando..." : "Confirmar envio"}</button>
            </>
          ) : confirm === "delete" ? (
            <>
              <span className="supply-req__confirm">Excluir este rascunho e os itens dele?</span>
              <button type="button" className="supply-wizard__cancel" onClick={() => setConfirm(null)}>Voltar</button>
              <button type="button" className="shell-btn shell-btn--danger" disabled={busy} onClick={remove}>{busy ? "Excluindo..." : "Excluir rascunho"}</button>
            </>
          ) : confirm === "approve" ? (
            <>
              <span className="supply-req__confirm">Aprovar {formatMoney(req.estimatedTotalCents, true)} e enviar para Compras?</span>
              <button type="button" className="supply-wizard__cancel" onClick={() => setConfirm(null)}>Voltar</button>
              <button type="button" className="shell-btn shell-btn--primary supply-btn" disabled={busy} onClick={approve} data-approve-confirm>{busy ? "Aprovando..." : "Confirmar aprovação"}</button>
            </>
          ) : confirm === "reject" ? (
            <>
              <button type="button" className="supply-wizard__cancel" onClick={() => { setConfirm(null); setReasonError(null); }}>Voltar</button>
              <button type="button" className="shell-btn shell-btn--danger" disabled={busy} onClick={reject} data-reject-confirm>{busy ? "Reprovando..." : "Confirmar reprovação"}</button>
            </>
          ) : buyerForm || receiverForm ? (
            <button type="button" className="supply-wizard__cancel" onClick={() => janela?.close()}>Fechar</button>
          ) : buyer.length > 0 || receiver.length > 0 ? (
            <>
              <button type="button" className="supply-wizard__cancel" onClick={() => janela?.close()}>Fechar</button>
              {buyer.filter((a) => a !== "COMPRAR").map((action) => (
                <button key={action} type="button" className={action === "CANCELAR" ? "supply-wizard__cancel is-danger" : "shell-btn shell-btn--outline"} onClick={() => { setTab("itens"); setBuyerForm(action); }} data-buyer-action={action}>
                  {BUYER_ACTION_LABELS[action]}
                </button>
              ))}
              {/* A ação principal (comprar ou receber) fica por último, à direita. */}
              {[...receiver.filter((a) => a !== "RECEBER"), ...receiver.filter((a) => a === "RECEBER")].map((action) => (
                <button key={action} type="button" className={action === "RECEBER" ? "shell-btn shell-btn--primary supply-btn" : "shell-btn shell-btn--outline"} onClick={() => { setTab("itens"); setReceiverForm(action); }} data-receiver-action={action}>
                  {RECEIVER_ACTION_LABELS[action]}
                </button>
              ))}
              {buyer.includes("COMPRAR") && (
                <button type="button" className="shell-btn shell-btn--primary supply-btn" onClick={() => { setTab("itens"); setBuyerForm("COMPRAR"); }} data-buyer-action="COMPRAR">{BUYER_ACTION_LABELS.COMPRAR}</button>
              )}
            </>
          ) : approvable ? (
            <>
              <button type="button" className="supply-wizard__cancel" onClick={() => janela?.close()}>Fechar</button>
              <button type="button" className="shell-btn shell-btn--outline" onClick={() => { setTab("itens"); setConfirm("reject"); }} data-reject>Reprovar</button>
              <button type="button" className="shell-btn shell-btn--primary supply-btn" onClick={() => setConfirm("approve")} data-approve>Aprovar</button>
            </>
          ) : (
            <>
              {deletable && <button type="button" className="supply-wizard__cancel is-danger" disabled={busy || Boolean(itemForm)} onClick={() => setConfirm("delete")}>Excluir rascunho</button>}
              <button type="button" className="supply-wizard__cancel" onClick={() => janela?.close()}>Fechar</button>
              {editable && (
                <button type="button" className="shell-btn shell-btn--primary supply-btn" disabled={busy || Boolean(itemForm) || req.items.length === 0} title={req.items.length === 0 ? "Adicione ao menos um item" : undefined} onClick={() => setConfirm("send")} data-send>
                  {req.status === "DEVOLVIDA" ? "Reenviar requisição" : "Enviar requisição"}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
