// Posição e tamanho da janela de registro (RecordDialog: fichas e cadastros),
// como uma janela do Windows (pedido de 2026-10-28): redimensiona por
// qualquer borda ou canto, arrasta pela faixa do título e maximiza ocupando a
// área da aba. Sempre dentro da aba e nunca menor que o mínimo em que as
// seções ainda cabem. Teclado: setas no puxador do canto. Puro; testado em
// tests/unit/recordSize.test.ts.

export type RecordSize = { w: number; h: number };
export type RecordRect = { x: number; y: number; w: number; h: number };
// rect null = posição e tamanho padrão do CSS (centralizada).
export type RecordView = { rect: RecordRect | null; maximized: boolean };
export type RecordEdge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export const RECORD_EDGES: readonly RecordEdge[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
export const RECORD_SIZE_KEY = "supply:record-size:v2";
export const RECORD_MIN: RecordSize = { w: 560, h: 420 };
export const RECORD_KEY_STEP = 24;

// Mínimo efetivo: numa aba menor que o mínimo (janela restaurada ou meia
// tela, 2026-10-30), o mínimo vira a própria aba — nunca passa da borda.
const minFor = (viewport: RecordSize): RecordSize => ({ w: Math.min(RECORD_MIN.w, viewport.w), h: Math.min(RECORD_MIN.h, viewport.h) });

// Dentro da aba: tamanho entre o mínimo e a aba inteira; posição sem sair.
export function clampRecordRect(rect: RecordRect, viewport: RecordSize): RecordRect {
  const min = minFor(viewport);
  const w = Math.round(Math.min(Math.max(min.w, viewport.w), Math.max(min.w, rect.w)));
  const h = Math.round(Math.min(Math.max(min.h, viewport.h), Math.max(min.h, rect.h)));
  const x = Math.round(Math.min(Math.max(0, viewport.w - w), Math.max(0, rect.x)));
  const y = Math.round(Math.min(Math.max(0, viewport.h - h), Math.max(0, rect.y)));
  return { x, y, w, h };
}

// Arrastar uma borda/canto: o lado oposto fica parado (como no Windows).
export function resizeRecordRect(start: RecordRect, edge: RecordEdge, dx: number, dy: number, viewport: RecordSize): RecordRect {
  const min = minFor(viewport);
  let { x, y, w, h } = start;
  const right = start.x + start.w;
  const bottom = start.y + start.h;
  if (edge.includes("e")) w = Math.min(start.w + dx, viewport.w - start.x);
  if (edge.includes("s")) h = Math.min(start.h + dy, viewport.h - start.y);
  if (edge.includes("w")) {
    x = Math.max(0, Math.min(start.x + dx, right - min.w));
    w = right - x;
  }
  if (edge.includes("n")) {
    y = Math.max(0, Math.min(start.y + dy, bottom - min.h));
    h = bottom - y;
  }
  return clampRecordRect({ x, y, w: Math.max(min.w, w), h: Math.max(min.h, h) }, viewport);
}

// Arrastar pela faixa do título: move sem sair da aba.
export function moveRecordRect(start: RecordRect, dx: number, dy: number, viewport: RecordSize): RecordRect {
  return clampRecordRect({ ...start, x: start.x + dx, y: start.y + dy }, viewport);
}

// Setas no puxador do canto: ← → largura, ↑ ↓ altura (canto superior esquerdo parado).
export function keyRecordRect(start: RecordRect, key: string, viewport: RecordSize): RecordRect | null {
  const step = RECORD_KEY_STEP;
  const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
  const d = delta[key];
  return d ? resizeRecordRect(start, "se", d[0], d[1], viewport) : null;
}

// Preferência salva no navegador (só posição/tamanho/maximizada, nada da
// pessoa). Inválida ou ausente: o padrão.
export function parseRecordView(raw: string | null | undefined): RecordView {
  const fallback: RecordView = { rect: null, maximized: false };
  if (!raw) return fallback;
  try {
    const v = JSON.parse(raw) as { x?: unknown; y?: unknown; w?: unknown; h?: unknown; max?: unknown };
    const num = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
    const ok = num(v.x) && num(v.y) && num(v.w) && num(v.h);
    return { rect: ok ? { x: v.x as number, y: v.y as number, w: v.w as number, h: v.h as number } : null, maximized: v.max === true };
  } catch {
    return fallback;
  }
}

export function serializeRecordView(view: RecordView): string {
  return JSON.stringify({ ...(view.rect ?? {}), max: view.maximized });
}
