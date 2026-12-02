-- 0003 — Bucket das fotos de perfil ("Meu perfil").
--
-- O código (app/actions/profile.ts) envia a foto para o bucket "user-avatars"
-- pelo servidor, com a chave de serviço, e grava a URL pública em
-- users.avatar_url. O bucket nunca foi criado neste projeto, por isso o envio
-- falhava.
--
-- Público só para LEITURA (a foto aparece na barra do topo via URL). Não há
-- política em storage.objects para anon/authenticated: ninguém envia, troca
-- ou apaga arquivo pelo navegador; só o servidor. Limites repetem os do
-- código: 2 MB, PNG/JPG/WebP.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('user-avatars', 'user-avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
