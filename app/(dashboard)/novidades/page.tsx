import type { Metadata } from "next";
import { requireSession } from "@/lib/session";
import { NewsBoard } from "@/components/novidades/NewsBoard";
import { todayIso } from "@/lib/agenda/calendar";
import { releaseNotes } from "@/lib/novidades/releaseNotes";

export const metadata: Metadata = { title: "Supply News - Supply" };

// Supply News: as novidades do sistema (lib/novidades/releaseNotes.ts). Abre
// depois do login e não volta pelo menu até o próximo login (startupOnly em
// lib/config/supplyModules.ts).
export default async function NovidadesPage() {
  const session = await requireSession();
  return <NewsBoard notes={releaseNotes()} today={todayIso()} management={session.role !== "REQUESTER"} />;
}
