"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sniffImageType, validateLogoFile } from "@/lib/onboarding/companyProfile";
import {
  AVATAR_BUCKET,
  avatarPathFromUrl,
  effectiveName,
  forbiddenProfileFields,
  parseDisplayName,
} from "@/lib/profile/userProfile";

export type ProfileResult = { ok: true; displayName: string; avatarUrl: string | null } | { ok: false; error: string };

const EXTENSION: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

// "Meu perfil": o usuário só altera o próprio nome de exibição e a própria
// foto. O id vem SEMPRE da sessão — nunca do formulário. E-mail, papel,
// empresa, plano e nome legal são somente leitura: se a requisição trouxer
// qualquer chave fora das editáveis, é recusada inteira (não é só a tela que
// esconde).
export async function updateMyProfile(formData: FormData): Promise<ProfileResult> {
  const session = await requireSession();

  const forbidden = forbiddenProfileFields(formData.keys());
  if (forbidden.length > 0) return { ok: false, error: `Campo não editável pelo perfil: ${forbidden.join(", ")}.` };

  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { name: true, avatarUrl: true } });
  if (!user) return { ok: false, error: "Usuário não encontrado." };

  const data: { displayName?: string | null; avatarUrl?: string | null } = {};

  if (formData.has("displayName")) {
    const parsed = parseDisplayName(String(formData.get("displayName") ?? ""));
    if (!parsed.ok) return { ok: false, error: parsed.error };
    data.displayName = parsed.value;
  }

  const storage = createSupabaseAdminClient().storage.from(AVATAR_BUCKET);
  const previousPath = avatarPathFromUrl(user.avatarUrl);
  const avatar = formData.get("avatar");

  if (avatar instanceof File && avatar.size > 0) {
    // Mesma validação do logo da empresa: tipo/tamanho informados e, de
    // verdade, a assinatura dos bytes do arquivo.
    const invalid = validateLogoFile(avatar);
    if (invalid) return { ok: false, error: invalid };
    const bytes = new Uint8Array(await avatar.arrayBuffer());
    const realType = sniffImageType(bytes);
    if (!realType) return { ok: false, error: "O arquivo não parece ser uma imagem PNG, JPG ou WebP." };

    // Nome novo a cada envio: a URL muda e nenhum cache mostra a foto antiga.
    const path = `${session.userId}/avatar-${Date.now()}.${EXTENSION[realType]}`;
    const { error } = await storage.upload(path, bytes, { contentType: realType, upsert: false });
    if (error) return { ok: false, error: "Não foi possível enviar a foto. Tente novamente." };
    data.avatarUrl = storage.getPublicUrl(path).data.publicUrl;
  } else if (formData.get("removeAvatar") === "1") {
    data.avatarUrl = null;
  }

  const updated = await prisma.user.update({
    where: { id: session.userId },
    data,
    select: { name: true, displayName: true, avatarUrl: true },
  });

  // Foto trocada ou removida: apaga o arquivo antigo do bucket.
  if (data.avatarUrl !== undefined && previousPath) await storage.remove([previousPath]);

  revalidatePath("/", "layout");
  return { ok: true, displayName: effectiveName(updated.name, updated.displayName), avatarUrl: updated.avatarUrl };
}
