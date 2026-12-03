-- 0008: permissões por usuário em cada tela e ação (Cadastros › Usuários; decisões de 03/12/2026).
--
-- O grupo do usuário (users.role: ADMIN, BUYER, REQUESTER) dá as permissões padrão de cada
-- tela (regra em dotnet/src/InspectSupply.Domain/Permissoes/Permissoes.cs). Aqui ficam só as
-- EXCEÇÕES do usuário: allowed = true concede além do grupo; false retira do grupo.
-- ADMIN tem sempre tudo e não guarda exceções. Só o ADMIN grava (a API confere).
-- Empresa e setor (business_unit_members, department_members) continuam dizendo onde a
-- pessoa age. RLS ligado e sem políticas: a API acessa com a conexão do servidor.

begin;

create table public.user_permissions (
  user_id uuid not null references public.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  screen text not null check (screen ~ '^[a-z]+\.[a-z_]+$'),          -- ex.: compras.requisicoes
  action text not null check (action in ('CONSULTAR', 'INCLUIR', 'ALTERAR', 'EXCLUIR', 'CANCELAR', 'APROVAR')),
  allowed boolean not null,
  updated_by uuid references public.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (user_id, screen, action)
);
create index user_permissions_company_idx on public.user_permissions (company_id, user_id);

alter table public.user_permissions enable row level security;
revoke all on public.user_permissions from anon, authenticated;

commit;
