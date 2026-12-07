-- 0009: Diretoria por empresa do grupo (decisões de 04/12/2026).
--
-- A requisição passa por duas aprovações: o gestor do setor e depois a Diretoria. A
-- Diretoria vale para a empresa inteira (EngeBag, Bag Cleaner), em todos os setores,
-- inclusive os criados depois, e é marcada em Cadastros › Usuários, ao lado de Pedir,
-- Comprar e Receber. Quem tem Diretoria na empresa também vê as requisições dela e,
-- quando pede, a requisição vai direto a Compras.
--
-- department_members.is_director deixa de ser usado pelo sistema, mas NÃO é apagado
-- nem copiado: nenhum dado existente muda. Depois de aplicar, o administrador marca a
-- Diretoria das pessoas certas em cada empresa; até lá, só o administrador aprova a
-- etapa da Diretoria.
--
-- Só acrescenta uma coluna com valor padrão; a tabela já tem RLS ligado e sem políticas.

begin;

alter table public.business_unit_members
  add column is_director boolean not null default false;

comment on column public.business_unit_members.is_director is
  'Diretoria: aprova a segunda etapa das requisições desta empresa, em todos os setores (04/12/2026).';
comment on column public.department_members.is_director is
  'Sem uso desde 04/12/2026: a Diretoria passou para business_unit_members.is_director.';

commit;
