"use client";

import { forwardRef, useState, type InputHTMLAttributes } from "react";

// Campos compartilhados das telas de login/cadastro: rótulo + caixa.
// `hint` e `error` viram texto ligado ao campo por aria-describedby.

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
};

function describedBy(id: string, hint?: string, error?: string | null) {
  const ids = [hint ? `${id}-dica` : null, error ? `${id}-erro` : null].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

function FieldMessages({ id, hint, error }: { id: string; hint?: string; error?: string | null }) {
  return (
    <>
      {hint && (
        <p id={`${id}-dica`} className="ta-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-erro`} className="ta-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

export const AuthTextField = forwardRef<HTMLInputElement, FieldProps>(function AuthTextField(
  { id, label, hint, error, ...props },
  ref,
) {
  const [validationError, setValidationError] = useState<string | null>(null);
  const fieldError = error || validationError;
  return (
    <div className="ta-field">
      <label htmlFor={id} className="ta-label">
        {label}
      </label>
      <input
        {...props}
        ref={ref}
        id={id}
        name={props.name ?? id}
        className="ta-input"
        aria-invalid={fieldError ? true : undefined}
        aria-describedby={describedBy(id, hint, fieldError)}
        onInvalid={(e) => { setValidationError(e.currentTarget.validationMessage); props.onInvalid?.(e); }}
        onChange={(e) => { setValidationError(null); props.onChange?.(e); }}
      />
      <FieldMessages id={id} hint={hint} error={fieldError} />
    </div>
  );
});

export const AuthPasswordField = forwardRef<HTMLInputElement, Omit<FieldProps, "type">>(function AuthPasswordField(
  { id, label, hint, error, ...props },
  ref,
) {
  const [visible, setVisible] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const fieldError = error || validationError;
  return (
    <div className="ta-field">
      <label htmlFor={id} className="ta-label">
        {label}
      </label>
      <div className="ta-password-wrap">
        <input
          {...props}
          ref={ref}
          id={id}
          name={props.name ?? id}
          type={visible ? "text" : "password"}
          className="ta-input ta-input--with-action"
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={describedBy(id, hint, fieldError)}
          onInvalid={(e) => { setValidationError(e.currentTarget.validationMessage); props.onInvalid?.(e); }}
          onChange={(e) => { setValidationError(null); props.onChange?.(e); }}
        />
        <button
          type="button"
          className="ta-eye"
          aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
          aria-pressed={visible}
          aria-controls={id}
          onClick={() => setVisible((v) => !v)}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z" />
            <circle cx="12" cy="12" r="3.2" />
            {visible && <path d="M3 21 21 3" />}
          </svg>
        </button>
      </div>
      <FieldMessages id={id} hint={hint} error={fieldError} />
    </div>
  );
});
