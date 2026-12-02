"use client";

import { useState } from "react";
import { LOGIN_CONTENT } from "@/lib/content/supplyContent";

// "Novo usuário do Supply? Cadastre-se agora". Não há cadastro público: as
// contas são criadas pelo administrador da empresa, e o link avisa isso.
export function SignupPrompt() {
  const [open, setOpen] = useState(false);
  return (
    <>
      {LOGIN_CONTENT.signupPrompt}{" "}
      <button type="button" className="ta-link" aria-expanded={open} onClick={() => setOpen(true)}>{LOGIN_CONTENT.signupLabel}</button>
      {open && <span role="status" className="ta-signup-note">{LOGIN_CONTENT.signupNotice}</span>}
    </>
  );
}
