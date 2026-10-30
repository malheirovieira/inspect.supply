import { describe, expect, it } from "vitest";
import {
  RECORD_MIN,
  clampRecordRect,
  keyRecordRect,
  moveRecordRect,
  parseRecordView,
  resizeRecordRect,
  serializeRecordView,
} from "@/lib/ui/recordSize";

const VIEW = { w: 1440, h: 900 };
const R = { x: 200, y: 100, w: 1000, h: 700 };

describe("clampRecordRect — sempre dentro da aba e acima do mínimo", () => {
  it("mantém um retângulo válido", () => {
    expect(clampRecordRect(R, VIEW)).toEqual(R);
  });
  it("não passa da aba", () => {
    expect(clampRecordRect({ x: -50, y: -50, w: 5000, h: 5000 }, VIEW)).toEqual({ x: 0, y: 0, w: 1440, h: 900 });
    expect(clampRecordRect({ x: 1000, y: 800, w: 600, h: 500 }, VIEW)).toEqual({ x: 840, y: 400, w: 600, h: 500 });
  });
  it("não fica menor que o mínimo", () => {
    expect(clampRecordRect({ x: 0, y: 0, w: 10, h: 10 }, VIEW)).toEqual({ x: 0, y: 0, ...RECORD_MIN });
  });
});

describe("resizeRecordRect — qualquer borda ou canto, o lado oposto fica parado", () => {
  it("direita e embaixo crescem", () => {
    expect(resizeRecordRect(R, "se", 50, 30, VIEW)).toEqual({ x: 200, y: 100, w: 1050, h: 730 });
  });
  it("esquerda e em cima movem a borda e mantêm a oposta", () => {
    expect(resizeRecordRect(R, "w", -100, 0, VIEW)).toEqual({ x: 100, y: 100, w: 1100, h: 700 });
    expect(resizeRecordRect(R, "n", 0, 50, VIEW)).toEqual({ x: 200, y: 150, w: 1000, h: 650 });
  });
  it("respeita o mínimo e a aba", () => {
    expect(resizeRecordRect(R, "w", 900, 0, VIEW)).toEqual({ x: 640, y: 100, w: 560, h: 700 });
    expect(resizeRecordRect(R, "e", 9999, 0, VIEW).w).toBe(1240);
    expect(resizeRecordRect(R, "nw", -9999, -9999, VIEW)).toEqual({ x: 0, y: 0, w: 1200, h: 800 });
  });
});

describe("moveRecordRect — arrastar pelo título", () => {
  it("move e não sai da aba", () => {
    expect(moveRecordRect(R, 40, -20, VIEW)).toEqual({ x: 240, y: 80, w: 1000, h: 700 });
    expect(moveRecordRect(R, 9999, 9999, VIEW)).toEqual({ x: 440, y: 200, w: 1000, h: 700 });
  });
});

describe("keyRecordRect — setas no puxador", () => {
  it("← → largura, ↑ ↓ altura", () => {
    expect(keyRecordRect(R, "ArrowRight", VIEW)).toEqual({ ...R, w: 1024 });
    expect(keyRecordRect(R, "ArrowUp", VIEW)).toEqual({ ...R, h: 676 });
    expect(keyRecordRect(R, "Enter", VIEW)).toBeNull();
  });
});

describe("parseRecordView / serializeRecordView", () => {
  it("ida e volta", () => {
    const v = { rect: R, maximized: true };
    expect(parseRecordView(serializeRecordView(v))).toEqual(v);
  });
  it("sem nada salvo, inválido ou formato antigo (só w/h): padrão", () => {
    expect(parseRecordView(null)).toEqual({ rect: null, maximized: false });
    expect(parseRecordView("{")).toEqual({ rect: null, maximized: false });
    expect(parseRecordView('{"w":900,"h":600}')).toEqual({ rect: null, maximized: false });
  });
});

// Janela de cadastro dentro de uma janela pequena (restaurada ou meia tela).
describe("janela pequena — o cadastro cabe sem cortar", () => {
  it("aba menor que o mínimo: o cadastro ocupa a aba, sem passar da borda", () => {
    expect(clampRecordRect({ x: 300, y: 50, w: 1100, h: 700 }, { w: 480, h: 360 })).toEqual({ x: 0, y: 0, w: 480, h: 360 });
  });
  it("redimensionar numa aba pequena também respeita a aba", () => {
    const r = resizeRecordRect({ x: 0, y: 0, w: 480, h: 360 }, "w", 100, 0, { w: 480, h: 360 });
    expect(r.x + r.w).toBeLessThanOrEqual(480);
    expect(r.x).toBeGreaterThanOrEqual(0);
  });
});
