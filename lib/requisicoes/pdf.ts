import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { formatMoney } from "./setup";
import { brDate, formatQuantity, lineTotal } from "./items";
import { STATUS_LABELS, type ApprovalStage, type Status } from "./lifecycle";

// PDF da requisição (especificação, seção 8): cabeçalho, itens numerados,
// valores e assinaturas de aprovação. Sem acesso a banco — testado em
// tests/unit/requisicoesPdf.test.ts. Fontes padrão (WinAnsi): caractere fora
// dela vira "?".

export type PdfRequisition = {
  companyName: string;
  unitName: string;
  number: string | null;
  status: Status;
  stage: ApprovalStage | null;
  requesterName: string;
  departmentName: string;
  submittedAt: string | null; // ISO
  notes: string;
  estimatedTotalCents: number;
  approvedTotalCents: number | null;
  purchaseTotalCents: number | null;
  purchaseDate: string | null;
  forecastDate: string | null;
  items: { productCode: string; productDescription: string; unit: string; quantityMilli: number; unitPriceCents: number; purchaseUnitPriceCents: number | null; needDate: string; brandModel: string; useLocation: string }[];
  // "Aprovada pelo gestor/diretor" do histórico: quem e quando.
  approvals: { role: string; name: string; at: string }[];
};

// Assinaturas: aprovações (saídas de Em aprovação para Aguardando compra ou, do gestor
// para a Diretoria, Em aprovação → Em aprovação) desde a última devolução, porque
// reenviar recomeça a aprovação. A etapa vem da primeira frase do histórico.
export function approvalsFromEvents(events: readonly { actorName: string | null; fromStatus: string | null; toStatus: string; message: string; createdAt: string }[]): PdfRequisition["approvals"] {
  const lastReturn = events.reduce((last, e, i) => (e.toStatus === "DEVOLVIDA" ? i : last), -1);
  return events
    .slice(lastReturn + 1)
    .filter((e) => e.fromStatus === "EM_APROVACAO" && (e.toStatus === "AGUARDANDO_COMPRA" || e.toStatus === "EM_APROVACAO"))
    .map((e) => ({ role: /gestor/i.test(e.message.split(".")[0]) ? "Gestor" : "Diretor", name: e.actorName ?? "Usuário removido", at: e.createdAt }));
}

const A4: [number, number] = [595.28, 841.89];
const M = 40; // margem
const INK = rgb(0.13, 0.13, 0.13);
const MUTED = rgb(0.42, 0.42, 0.42);
const LINE = rgb(0.85, 0.85, 0.85);
const ACCENT = rgb(0.77, 0.28, 0); // #C44700

const dateTime = (iso: string) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date(iso));

// Só o que a fonte padrão sabe desenhar.
export function pdfSafe(text: string, font: PDFFont): string {
  return [...text.replace(/\s+/g, " ")].map((ch) => { try { font.encodeText(ch); return ch; } catch { return "?"; } }).join("");
}

function fit(text: string, font: PDFFont, size: number, width: number): string {
  if (font.widthOfTextAtSize(text, size) <= width) return text;
  let out = text;
  while (out.length > 1 && font.widthOfTextAtSize(`${out}…`, size) > width) out = out.slice(0, -1);
  return `${out}…`;
}

export async function buildRequisitionPdf(req: PdfRequisition): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Requisição ${req.number ?? "(rascunho)"}`);
  doc.setProducer("Inspect Supply");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  let page: PDFPage = doc.addPage(A4);
  let y = A4[1] - M;
  const width = A4[0] - 2 * M;
  const text = (value: string, x: number, size = 9, font = regular, color = INK, max?: number) => {
    const safe = pdfSafe(value, font);
    page.drawText(max ? fit(safe, font, size, max) : safe, { x, y, size, font, color });
  };
  const rule = () => page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: 0.6, color: LINE });
  const ensure = (needed: number) => {
    if (y - needed >= M + 20) return;
    page = doc.addPage(A4);
    y = A4[1] - M;
  };

  // Cabeçalho
  text(req.companyName, M, 9, regular, MUTED, width);
  y -= 22;
  text(`Requisição ${req.number ?? "(rascunho)"}`, M, 18, bold, ACCENT);
  const status = req.status === "EM_APROVACAO" && req.stage ? `Em aprovação (${req.stage === "GESTOR" ? "gestor" : "Diretoria"})` : STATUS_LABELS[req.status];
  text(status, A4[0] - M - bold.widthOfTextAtSize(pdfSafe(status, bold), 10), 10, bold);
  y -= 22;
  rule();
  y -= 16;

  const pairs: [string, string][] = [
    ["Empresa", req.unitName], ["Setor", req.departmentName], ["Solicitante", req.requesterName],
    ["Enviada em", req.submittedAt ? dateTime(req.submittedAt) : "—"], ["Total estimado", formatMoney(req.estimatedTotalCents, true)],
    ["Total aprovado", req.approvedTotalCents != null ? formatMoney(req.approvedTotalCents, true) : "—"],
  ];
  if (req.purchaseDate) pairs.push(["Comprada em", brDate(req.purchaseDate)], ["Total da compra", req.purchaseTotalCents != null ? formatMoney(req.purchaseTotalCents, true) : "—"]);
  if (req.forecastDate) pairs.push(["Previsão de chegada", brDate(req.forecastDate)]);
  const col = width / 3;
  pairs.forEach(([label, value], i) => {
    const x = M + (i % 3) * col;
    if (i > 0 && i % 3 === 0) y -= 30;
    text(label.toUpperCase(), x, 7, bold, MUTED);
    y -= 11;
    text(value, x, 10, regular, INK, col - 10);
    y += 11;
  });
  y -= 40;

  // Itens
  const bought = req.items.some((i) => i.purchaseUnitPriceCents != null);
  // Colunas numéricas alinhadas à direita, pelo fim de cada uma (soma = largura útil).
  const spec = bought
    ? [["#", 18, false], ["Produto", 168, false], ["Qtde.", 56, true], ["Valor unit.", 64, true], ["Total", 72, true], ["Valor compra", 72, true], ["Necessidade", 65, true]] as const
    : [["#", 18, false], ["Produto", 232, false], ["Qtde.", 56, true], ["Valor unit.", 64, true], ["Total", 80, true], ["Necessidade", 65, true]] as const;
  let cursor = M;
  const cols = spec.map(([label, w, right]) => {
    const c = right ? { label, x: cursor + 6, w: w - 6, right } : { label, x: cursor, w: w - 6, right };
    cursor += w;
    return c;
  });
  const header = () => {
    text("ITENS", M, 8, bold, MUTED);
    y -= 14;
    cols.forEach((c) => text(c.label, c.right ? c.x + c.w - bold.widthOfTextAtSize(c.label, 8) : c.x, 8, bold, MUTED));
    y -= 6;
    rule();
    y -= 13;
  };
  header();
  req.items.forEach((item, index) => {
    ensure(34);
    if (y === A4[1] - M) header();
    const values = [
      String(index + 1),
      `${item.productCode} · ${item.productDescription}`,
      `${formatQuantity(item.quantityMilli)} ${item.unit}`,
      formatMoney(item.unitPriceCents, true),
      formatMoney(lineTotal(item.quantityMilli, item.unitPriceCents), true),
      ...(bought ? [item.purchaseUnitPriceCents != null ? formatMoney(item.purchaseUnitPriceCents, true) : "—"] : []),
      brDate(item.needDate),
    ];
    cols.forEach((c, i) => {
      const safe = fit(pdfSafe(values[i], regular), regular, 9, c.w);
      text(safe, c.right ? c.x + c.w - regular.widthOfTextAtSize(safe, 9) : c.x, 9);
    });
    y -= 11;
    text(`${item.brandModel} · ${item.useLocation}`, cols[1].x, 7.5, regular, MUTED, cols[1].w + 50);
    y -= 9;
    rule();
    y -= 13;
  });

  // Observação
  if (req.notes.trim()) {
    ensure(40);
    text("OBSERVAÇÃO", M, 8, bold, MUTED);
    y -= 13;
    const words = pdfSafe(req.notes, regular).split(" ");
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (regular.widthOfTextAtSize(next, 9) > width) {
        ensure(14); text(line, M, 9); y -= 12; line = word;
      } else line = next;
    }
    if (line) { ensure(14); text(line, M, 9); y -= 12; }
    y -= 8;
  }

  // Assinaturas de aprovação
  ensure(90);
  y -= 14;
  text("APROVAÇÕES", M, 8, bold, MUTED);
  y -= 40;
  const boxes = req.approvals.length > 0 ? req.approvals : [{ role: "Aprovação", name: req.approvedTotalCents != null ? "Na alçada do comprador (sem aprovação)" : "Pendente", at: "" }];
  const boxW = (width - 20) / 2;
  boxes.slice(0, 4).forEach((a, i) => {
    if (i === 2) { ensure(60); y -= 50; }
    const x = M + (i % 2) * (boxW + 20);
    page.drawLine({ start: { x, y }, end: { x: x + boxW, y }, thickness: 0.6, color: INK });
    const yy = y;
    y -= 12;
    text(a.name, x, 9, bold, INK, boxW);
    y -= 11;
    text(`${a.role}${a.at ? ` · ${dateTime(a.at)}` : ""}`, x, 8, regular, MUTED, boxW);
    y = yy;
  });

  // Rodapé com página
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const label = pdfSafe(`${req.number ?? "Requisição"} · página ${i + 1} de ${pages.length}`, regular);
    p.drawText(label, { x: A4[0] - M - regular.widthOfTextAtSize(label, 7.5), y: M - 16, size: 7.5, font: regular, color: MUTED });
  });

  return doc.save();
}
