-- 0010: recusa final das requisições e decisão registrada no histórico (decisões de 08/12/2026).
--
-- O gestor do setor e a Diretoria passam a ter duas saídas além de Aprovar:
--   - Devolver para correção: volta ao solicitante como Devolvida (como já era);
--   - Recusar: encerra o pedido no novo status RECUSADA. A requisição recusada não volta
--     para aprovação nem chega a Compras; para pedir de novo, cria-se outra requisição.
-- Na RECUSADA, a coluna stage guarda a etapa em que ela foi recusada (GESTOR ou DIRETOR).
--
-- requisition_events ganha a etapa e o motivo de cada decisão em colunas próprias (antes só
-- no texto da mensagem). Os eventos antigos ficam com as duas colunas vazias: nada é
-- preenchido por suposição.
--
-- Nenhum dado existente muda. As tabelas já têm RLS ligado e sem políticas.

begin;

alter table public.requisitions drop constraint requisitions_status_check;
alter table public.requisitions add constraint requisitions_status_check check (status = any (array[
  'RASCUNHO', 'DEVOLVIDA', 'EM_APROVACAO', 'AGUARDANDO_COMPRA', 'COMPRADA',
  'RECEBIDA_PARCIAL', 'CONCLUIDA', 'CANCELADA', 'RECUSADA']));

-- Etapa preenchida só em aprovação e na recusada (a etapa em que foi recusada).
alter table public.requisitions drop constraint requisitions_check;
alter table public.requisitions add constraint requisitions_stage_status_check
  check ((status in ('EM_APROVACAO', 'RECUSADA')) = (stage is not null));

alter table public.requisition_events
  add column stage text check (stage in ('GESTOR', 'DIRETOR')),
  add column reason text check (reason is null or length(trim(reason)) between 1 and 500);

comment on column public.requisitions.stage is
  'Em aprovação: etapa atual (GESTOR ou DIRETOR). Recusada: etapa em que foi recusada (08/12/2026).';
comment on column public.requisition_events.stage is
  'Etapa da decisão ou do envio (GESTOR ou DIRETOR); vazia nos eventos anteriores a 08/12/2026.';
comment on column public.requisition_events.reason is
  'Motivo informado na devolução, recusa, cancelamento etc.; vazio nos eventos anteriores a 08/12/2026.';

commit;
