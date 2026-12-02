"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AttachIcon, PanelToggleIcon, PlusIcon, SendIcon, SparkleIcon, SparklePlusIcon } from "@/components/layout/shellIcons";
import { showShellNotice } from "@/components/ui/redesign/ShellNotice";
import { ASSISTANT_CONTENT as SIA } from "@/lib/content/supplyContent";

// Assistente de IA (docs/supply-design/telas/Assistente.dc.html). Só a tela:
// a Sia ainda não tem backend; enviar avisa que ela não está conectada.
const NARROW = 640;

export function AssistantView() {
  const [panelOpen, setPanelOpen] = useState(true);
  const [message, setMessage] = useState("");

  // Janela estreita abre só com a conversa; o botão do cabeçalho traz o painel.
  useEffect(() => {
    if (window.innerWidth < NARROW) setPanelOpen(false);
  }, []);

  const offline = () => showShellNotice(SIA.offlineNotice);
  const send = (event: FormEvent) => {
    event.preventDefault();
    offline();
  };

  return (
    <div className="supply-sia" data-assistente>
      {panelOpen && (
        <aside className="supply-sia__aside" aria-label="Conversas">
          <button type="button" className="shell-btn shell-btn--primary supply-sia__new" onClick={() => setMessage("")}>
            <PlusIcon size={14} strokeWidth={2} />{SIA.newChat}
          </button>
          <p className="supply-sia__hint">{SIA.historyHint}</p>
        </aside>
      )}
      <section className="supply-sia__chat" aria-label={`Conversa com a ${SIA.name}`}>
        <header className="supply-sia__head">
          <button type="button" className="supply-sia__icon-btn" aria-label="Alternar painel" aria-pressed={panelOpen} onClick={() => setPanelOpen((open) => !open)}>
            <PanelToggleIcon size={18} strokeWidth={1.6} />
          </button>
          <span className="supply-sia__avatar" aria-hidden="true"><SparkleIcon size={20} strokeWidth={1.7} /></span>
          <div>
            <h1 className="supply-sia__name">{SIA.name}</h1>
            <div className="supply-sia__status"><span aria-hidden="true" />{SIA.role}</div>
          </div>
        </header>
        <div className="supply-sia__welcome">
          <span className="supply-sia__art" aria-hidden="true"><SparklePlusIcon size={46} strokeWidth={1.4} /></span>
          <p className="supply-sia__greeting">{SIA.greeting}</p>
          <div className="supply-sia__suggestions">
            {SIA.suggestions.map((text) => (
              <button key={text} type="button" onClick={() => setMessage(text)}>{text}</button>
            ))}
          </div>
        </div>
        <div className="supply-sia__foot">
          <form className="supply-sia__composer" onSubmit={send}>
            <button type="button" className="supply-sia__icon-btn" aria-label="Anexar" onClick={offline}><AttachIcon size={18} strokeWidth={1.7} /></button>
            <input type="text" aria-label={SIA.placeholder} placeholder={SIA.placeholder} value={message} onChange={(event) => setMessage(event.target.value)} />
            <button type="submit" className="supply-sia__send" aria-label="Enviar"><SendIcon size={16} strokeWidth={2} /></button>
          </form>
          <p className="supply-sia__disclaimer">{SIA.disclaimer}</p>
        </div>
      </section>
    </div>
  );
}
