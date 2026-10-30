"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { RecordDialog, type RecordDialogHandle } from "./RecordDialog";

// Janela de cadastro/lançamento da casca nova (pedido de 2026-10-28): a
// primeira tela é só consulta; "Adicionar/Registrar/Nova…" abre ESTA janela
// por cima da lista, no mesmo padrão do cadastro de colaborador (RecordDialog:
// título, expandir e fechar no canto, foco preso, confirmação ao fechar com
// algo digitado). O formulário de cada tela continua o mesmo, só mora aqui.
// Fechar pelo conteúdo (Cancelar/salvou): useCadastroJanela().close().

// Só título no cabeçalho, sem subtítulo (pedido de 2026-10-28).
export type CadastroJanelaConfig = {
  title: string;
  onClose: () => void;
  content: ReactNode;
};

const CadastroJanelaContext = createContext<{ close: () => void; closeNow: () => void } | null>(null);
export const useCadastroJanela = () => useContext(CadastroJanelaContext);

export function CadastroJanela({ title, onClose, content }: CadastroJanelaConfig) {
  const ref = useRef<RecordDialogHandle>(null);
  // Algo digitado/escolhido dentro da janela = pedir confirmação ao fechar.
  const [dirty, setDirty] = useState(false);
  const api = { close: () => ref.current?.requestClose(), closeNow: () => ref.current?.closeNow() };
  return (
    <RecordDialog
      ref={ref}
      label={title}
      closeLabel={`Fechar ${title.toLocaleLowerCase("pt-BR")}`}
      dirty={dirty}
      onClose={onClose}
      header={
        <span className="shell-record__who">
          <span className="shell-record__name-row">
            <h2 className="shell-record__name">{title}</h2>
          </span>
        </span>
      }
    >
      <CadastroJanelaContext.Provider value={api}>
        <div className="shell-record__body">
          <div className="shell-record__content shell-cadastro-janela" onInput={() => setDirty(true)} onChange={() => setDirty(true)} data-cadastro-janela>
            {content}
          </div>
        </div>
      </CadastroJanelaContext.Provider>
    </RecordDialog>
  );
}
