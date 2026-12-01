-- 0006 — Filtros salvos por tela (janela de filtros do app desktop).
--
-- Cada tela (ex.: 'compras/pedido-de-compra') tem filtros com nome e uma lista de
-- condições [{campo, operador, valor, valor2}]. Ficam disponíveis para TODOS os
-- usuários da empresa; só quem criou e os administradores alteram ou excluem
-- (regra conferida na API). Só a API acessa a tabela, sempre pela empresa da sessão.
-- Aplicada pela usuária em 01/12/2026.

create table public.saved_filters (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  screen text not null check (length(screen) between 1 and 80),          -- ex.: 'compras/pedido-de-compra'
  name text not null check (length(trim(name)) between 2 and 60),
  conditions jsonb not null default '[]'::jsonb,                          -- [{campo, operador, valor}]
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index saved_filters_nome_unico on public.saved_filters (company_id, screen, lower(name));
create index saved_filters_tela on public.saved_filters (company_id, screen);

alter table public.saved_filters enable row level security;
revoke all on public.saved_filters from anon, authenticated;
