-- Supply — Fase 0: base multiempresa (empresas, usuários, avisos do sino e
-- filtros salvos). Aplicar à mão no SQL Editor do Supabase do Supply,
-- depois de revisar. Nunca `prisma migrate`.
--
-- RLS ligado e sem políticas em todas as tabelas: o acesso é só pelo
-- servidor (Prisma com o usuário do banco). Os papéis anon/authenticated da
-- API pública do Supabase não leem nem gravam nada.

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  active boolean not null default true,
  legal_name text,
  cnpj text check (cnpj is null or cnpj ~ '^[0-9]{14}$'),
  contact_email text,
  contact_phone text,
  address_zip text check (address_zip is null or address_zip ~ '^[0-9]{8}$'),
  address_street text,
  address_number text,
  address_city text,
  address_state text check (address_state is null or address_state ~ '^[A-Z]{2}$'),
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null,
  display_name text,
  email text not null,
  role text not null check (role in ('ADMIN', 'BUYER', 'REQUESTER')),
  avatar_url text,
  active boolean not null default true,
  must_change_password boolean not null default false,
  last_access_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, email)
);
create index users_company_id_active_idx on public.users (company_id, active);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid references public.users (id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  link text,
  created_at timestamptz not null default now()
);
create index idx_notifications_company_user on public.notifications (company_id, user_id, created_at desc);

create table public.notification_receipts (
  notification_id uuid not null references public.notifications (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  read_at timestamptz,
  dismissed_at timestamptz,
  primary key (notification_id, user_id)
);
create index idx_notification_receipts_user on public.notification_receipts (user_id);

create table public.saved_list_filters (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  screen text not null,
  name text not null,
  params text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, screen, name)
);
create index saved_list_filters_user_screen_idx on public.saved_list_filters (company_id, user_id, screen);

alter table public.companies enable row level security;
alter table public.users enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_receipts enable row level security;
alter table public.saved_list_filters enable row level security;

revoke all on public.companies, public.users, public.notifications, public.notification_receipts, public.saved_list_filters from anon, authenticated;
