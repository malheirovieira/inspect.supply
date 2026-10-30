"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SparkleIcon } from "./shellIcons";

// Janela "Em desenvolvimento" das telas planejadas (lib/config/soonFeatures.ts):
// abre sobre a tela atual (rota interceptada @modal/(.)em-breve/[slug]), com o
// mesmo fundo desfocado das janelas da casca. Fechar (Entendi, ×, Esc ou
// clique fora) volta à tela de origem. variant "page": URL direta/recarga.
export function SoonDialog({ name, description, module, variant = "dialog" }: { name: string; description: string; module: string; variant?: "dialog" | "page" }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const closed = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (variant === "dialog" && el && !el.open) el.showModal();
  }, [variant]);

  const close = () => {
    if (closed.current) return;
    closed.current = true;
    ref.current?.close();
    router.back();
  };

  const body = (
    <>
      <span className="shell-soon__icon" aria-hidden="true">
        <SparkleIcon size={22} strokeWidth={1.7} />
      </span>
      <div className="shell-soon__kicker">{module} · Em desenvolvimento</div>
      <h2 className="shell-soon__title">{name}</h2>
      <p className="shell-soon__text">{description}</p>
      <p className="shell-soon__text">Esta funcionalidade está em desenvolvimento e chega em breve ao Supply.</p>
    </>
  );

  if (variant === "page") {
    return (
      <section className="shell-soon shell-soon--page" aria-label={`${name} — em desenvolvimento`} data-soon-page>
        {body}
        <Link href="/dashboard" className="shell-btn shell-btn--primary no-underline">
          Voltar ao início
        </Link>
      </section>
    );
  }

  return (
    <dialog
      ref={ref}
      className="shell-soon"
      aria-label={`${name} — em desenvolvimento`}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      data-soon-dialog
    >
      {body}
      <button type="button" className="shell-btn shell-btn--primary" onClick={close} autoFocus>
        Entendi
      </button>
    </dialog>
  );
}
