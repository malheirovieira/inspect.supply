import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { viewScopes } from "@/lib/requisicoes/access";
import { approvalsFromEvents, buildRequisitionPdf } from "@/lib/requisicoes/pdf";
import { getRequisition, loadMembership } from "@/services/requisicoes";

// PDF da requisição (fase F). Só para quem pode ver a requisição (a mesma
// regra da lista e da ficha); nada vem do cliente além do id.
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const session = await requireSession();
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return new NextResponse("Requisição não encontrada.", { status: 404 });
  const member = await loadMembership(session.companyId, session.userId);
  const [req, company] = await Promise.all([
    getRequisition(session.companyId, viewScopes(session.userId, session.role, member), params.id),
    prisma.company.findUnique({ where: { id: session.companyId }, select: { name: true } }),
  ]);
  if (!req) return new NextResponse("Requisição não encontrada.", { status: 404 });

  const bytes = await buildRequisitionPdf({
    companyName: company?.name ?? "",
    unitName: req.unitName, number: req.number, status: req.status, stage: req.stage,
    requesterName: req.requesterName, departmentName: req.departmentName, submittedAt: req.submittedAt, notes: req.notes,
    estimatedTotalCents: req.estimatedTotalCents, approvedTotalCents: req.approvedTotalCents, purchaseTotalCents: req.purchaseTotalCents,
    purchaseDate: req.purchaseDate, forecastDate: req.forecastDate, items: req.items, approvals: approvalsFromEvents(req.events),
  });
  const name = `requisicao-${(req.number ?? "rascunho").replace(/[^A-Za-z0-9-]+/g, "-")}.pdf`;
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
