"use client";

import { useEffect, useRef, useState } from "react";

// Asterisco de campo obrigatório (pedido de 2026-10-08): aparece só enquanto o
// campo está vazio e some quando ele é preenchido — em todo o sistema. O campo
// é o controle dentro do mesmo <label>/<fieldset>/[data-field] do asterisco;
// conta como preenchido texto não vazio, opção escolhida, rádio/caixa marcados
// ou botão de grupo pressionado (Sim/Não). Sem controle encontrado, o asterisco
// fica sempre visível. Valores preenchidos por código (ex.: CEP pelo ViaCEP)
// não disparam evento, por isso há também uma conferência leve periódica.
const CONTROLS = 'input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="file"]), textarea, select';

function isFilled(box: HTMLElement): boolean | null {
  const controls = [...box.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(CONTROLS)];
  if (controls.length > 0) {
    return controls.some((c) =>
      c instanceof HTMLInputElement && (c.type === "radio" || c.type === "checkbox") ? c.checked : c.value.trim() !== ""
    );
  }
  if (box.querySelector('[role="radiogroup"], [role="group"]')) {
    return Boolean(box.querySelector('[aria-checked="true"], [aria-pressed="true"]'));
  }
  return null;
}

export function RequiredMark() {
  const ref = useRef<HTMLSpanElement>(null);
  const [filled, setFilled] = useState(false);

  useEffect(() => {
    const box = ref.current?.closest<HTMLElement>("fieldset, label, [data-field]");
    if (!box) return;
    const check = () => setFilled(isFilled(box) === true);
    check();
    box.addEventListener("input", check);
    box.addEventListener("change", check);
    box.addEventListener("click", check);
    const observer = new MutationObserver(check);
    observer.observe(box, { subtree: true, childList: true, attributes: true, attributeFilter: ["value", "aria-checked", "aria-pressed", "checked"] });
    const timer = window.setInterval(check, 800);
    return () => {
      box.removeEventListener("input", check);
      box.removeEventListener("change", check);
      box.removeEventListener("click", check);
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, []);

  return (
    <span ref={ref} className="fin-required-mark" hidden={filled} data-required-mark>
      {" *"}
    </span>
  );
}
