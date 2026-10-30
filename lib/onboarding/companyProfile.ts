// Dados rápidos da empresa (onboarding Fase 2) — regras puras, sem banco,
// pra serem testadas e usadas tanto na tela quanto na Server Action.

// Lista fixa aprovada pelo usuário (2026-10-05). Gravada como texto
// (companies.segment), não enum do Postgres: mudar a lista não exige
// migration. Valor antigo que sair da lista continua aparecendo como texto.
export const COMPANY_SEGMENTS = [
  { value: "INDUSTRIA", label: "Indústria" },
  { value: "COMERCIO_VAREJO", label: "Comércio / Varejo" },
  { value: "SERVICOS", label: "Serviços" },
  { value: "CONSTRUCAO_CIVIL", label: "Construção civil" },
  { value: "TECNOLOGIA", label: "Tecnologia" },
  { value: "SAUDE", label: "Saúde" },
  { value: "EDUCACAO", label: "Educação" },
  { value: "LOGISTICA_TRANSPORTE", label: "Logística e transporte" },
  { value: "AGRONEGOCIO", label: "Agronegócio" },
  { value: "ALIMENTACAO_RESTAURANTES", label: "Alimentação e restaurantes" },
  { value: "OUTRO", label: "Outro" },
] as const;

export type CompanySegment = (typeof COMPANY_SEGMENTS)[number]["value"];

export const MAX_SEGMENT_OTHER = 80;
export const MAX_BUSINESS_HOURS = 120;

export const LOGO_ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_BUCKET = "company-logos";

export function isCompanySegment(value: string): value is CompanySegment {
  return COMPANY_SEGMENTS.some((s) => s.value === value);
}

export type SegmentResult = { ok: true; segment: CompanySegment; other: string | null } | { ok: false; error: string };

export function parseSegment(segment: string, other: string): SegmentResult {
  if (!isCompanySegment(segment)) return { ok: false, error: "Escolha um segmento da lista." };
  if (segment !== "OUTRO") return { ok: true, segment, other: null };
  const text = other.trim();
  if (!text) return { ok: false, error: "Descreva o segmento da empresa." };
  if (text.length > MAX_SEGMENT_OTHER) return { ok: false, error: `Use até ${MAX_SEGMENT_OTHER} caracteres.` };
  return { ok: true, segment, other: text };
}

export type TextResult = { ok: true; value: string | null } | { ok: false; error: string };

export function parseBusinessHours(raw: string): TextResult {
  const text = raw.trim();
  if (!text) return { ok: true, value: null };
  if (text.length > MAX_BUSINESS_HOURS) return { ok: false, error: `Use até ${MAX_BUSINESS_HOURS} caracteres.` };
  return { ok: true, value: text };
}

export function validateLogoFile(file: { type: string; size: number }): string | null {
  if (!(LOGO_ALLOWED_TYPES as readonly string[]).includes(file.type)) return "Use uma imagem PNG, JPG ou WebP.";
  if (file.size > LOGO_MAX_BYTES) return "A imagem precisa ter até 2MB.";
  if (file.size === 0) return "O arquivo está vazio.";
  return null;
}

// Assinatura dos primeiros bytes — o `type` do File vem do navegador e pode
// mentir; confere que o conteúdo é mesmo PNG/JPG/WebP antes de publicar.
export function sniffImageType(bytes: Uint8Array): (typeof LOGO_ALLOWED_TYPES)[number] | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === "RIFF" &&
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === "WEBP"
  )
    return "image/webp";
  return null;
}
