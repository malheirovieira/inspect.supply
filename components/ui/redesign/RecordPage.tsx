"use client";

import { forwardRef, useCallback, useId, useImperativeHandle, useRef, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CloseIcon } from "@/components/layout/shellIcons";
import { useUnsavedChanges } from "@/components/layout/UnsavedChanges";

// Registro em página cheia da casca nova: o mesmo cabeçalho, seções e rodapé
// da RecordDialog, num cartão dentro da tela (URL direta, recarga ou link de
// fora — sem tela de origem por baixo para mostrar o modal). Mesmo contrato
// (requestClose/closeNow): × e Cancelar pedem confirmação se houver
// alteração não salva; links usam useUnsavedChanges. Trocar a aba mantém
// o registro montado e só o fechamento da aba descarta esse trabalho.

export type RecordPageHandle = { requestClose: () => void; closeNow: () => void };

export const RecordPage = forwardRef<
  RecordPageHandle,
  {
    label: string;
    header: ReactNode;
    dirty: boolean;
    onClose: () => void;
    closeLabel?: string;
    children: ReactNode;
  }
>(function RecordPage({ label, header, dirty, onClose, closeLabel = "Fechar", children }, ref) {
  const confirmRef = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const titleId = useId();
  useUnsavedChanges(dirty);

  const closeNow = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    onClose();
  }, [onClose]);

  const requestClose = useCallback(() => {
    if (closing.current) return;
    if (dirtyRef.current) confirmRef.current?.showModal();
    else closeNow();
  }, [closeNow]);

  useImperativeHandle(ref, () => ({ requestClose, closeNow }), [requestClose, closeNow]);

  return (
    <section className="shell-record shell-record--page" aria-labelledby={titleId} data-record-page>
      <div className="shell-record__header">
        <div className="shell-record__header-main" id={titleId} aria-label={label}>
          {header}
        </div>
        <button type="button" className="shell-record__close" aria-label={closeLabel} onClick={requestClose} data-record-close>
          <CloseIcon size={16} strokeWidth={2} />
        </button>
      </div>
      {children}
      <ConfirmDialog
        ref={confirmRef}
        title="Descartar alterações?"
        message="Há alterações que ainda não foram salvas. Se sair agora, elas serão perdidas."
        confirmLabel="Descartar e sair"
        cancelLabel="Continuar editando"
        onConfirm={closeNow}
      />
    </section>
  );
});
