-- Supply — Requisições, fase A: empresas do grupo (com as alçadas), setores,
-- membros e permissões, e catálogo de produtos do grupo.
-- Especificação: docs/docs/requisicoes-especificacao.md (seções 2 e 3).
-- Aplicar à mão no SQL Editor do Supabase do Supply, depois de revisar.
--
-- `companies` (0001) é a conta do cliente no Supply (o grupo). As empresas de
-- dentro dele (Engebag, Bag Cleaner) ficam em `business_units`.
-- Toda tabela leva company_id; as chaves estrangeiras compostas
-- (id, company_id) impedem ligar registros de contas diferentes.
-- Valores em centavos (bigint). RLS ligado e sem políticas: acesso só pelo servidor.

-- Empresas do grupo, com as alçadas de aprovação (por empresa).
create table public.business_units (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120),
  prefix text not null check (prefix ~ '^[A-Z0-9]{2,6}$'),            -- sigla da numeração: ENG-0042/26
  cnpj text check (cnpj is null or cnpj ~ '^[0-9]{14}$'),
  logo_url text,
  buyer_limit_cents bigint not null default 0 check (buyer_limit_cents >= 0),
  manager_limit_cents bigint not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (manager_limit_cents >= buyer_limit_cents),
  unique (company_id, prefix),
  unique (id, company_id)
);
create unique index business_units_company_name_idx on public.business_units (company_id, lower(name));

-- Quem pode pedir, comprar e receber em cada empresa do grupo.
create table public.business_unit_members (
  business_unit_id uuid not null,
  user_id uuid not null references public.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  can_request boolean not null default true,
  can_buy boolean not null default false,
  can_receive boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (business_unit_id, user_id),
  foreign key (business_unit_id, company_id) references public.business_units (id, company_id) on delete cascade
);
create index business_unit_members_user_idx on public.business_unit_members (company_id, user_id);

-- Setores (T.I., Financeiro, Compras…), da conta toda.
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 80),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id)
);
create unique index departments_company_name_idx on public.departments (company_id, lower(name));

-- Em quais empresas do grupo o setor existe.
create table public.department_business_units (
  department_id uuid not null,
  business_unit_id uuid not null,
  company_id uuid not null references public.companies (id) on delete cascade,
  primary key (department_id, business_unit_id),
  foreign key (department_id, company_id) references public.departments (id, company_id) on delete cascade,
  foreign key (business_unit_id, company_id) references public.business_units (id, company_id) on delete cascade
);

-- Membros do setor e as permissões de cada um nele.
create table public.department_members (
  department_id uuid not null,
  user_id uuid not null references public.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  can_create boolean not null default true,       -- criar requisição
  can_view_sector boolean not null default false, -- ver as requisições do setor
  is_manager boolean not null default false,      -- aprovar como gestor
  is_director boolean not null default false,     -- aprovar como diretor
  created_at timestamptz not null default now(),
  primary key (department_id, user_id),
  foreign key (department_id, company_id) references public.departments (id, company_id) on delete cascade
);
create index department_members_user_idx on public.department_members (company_id, user_id);

-- Catálogo de produtos e serviços, um só para o grupo.
create table public.products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  code text not null check (length(trim(code)) between 1 and 40),
  description text not null check (length(trim(description)) between 2 and 200),
  unit text not null check (length(trim(unit)) between 1 and 10),   -- UN, CX, KG, M…
  category text check (category is null or length(trim(category)) <= 80),
  reference_price_cents bigint check (reference_price_cents is null or reference_price_cents > 0),
  active boolean not null default true,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id)
);
create unique index products_company_code_idx on public.products (company_id, lower(code));
create index products_company_active_idx on public.products (company_id, active);

-- Quais empresas do grupo podem comprar o produto (ao menos uma: regra no servidor).
create table public.product_business_units (
  product_id uuid not null,
  business_unit_id uuid not null,
  company_id uuid not null references public.companies (id) on delete cascade,
  primary key (product_id, business_unit_id),
  foreign key (product_id, company_id) references public.products (id, company_id) on delete cascade,
  foreign key (business_unit_id, company_id) references public.business_units (id, company_id) on delete cascade
);
create index product_business_units_unit_idx on public.product_business_units (company_id, business_unit_id);

alter table public.business_units enable row level security;
alter table public.business_unit_members enable row level security;
alter table public.departments enable row level security;
alter table public.department_business_units enable row level security;
alter table public.department_members enable row level security;
alter table public.products enable row level security;
alter table public.product_business_units enable row level security;

revoke all on public.business_units, public.business_unit_members, public.departments, public.department_business_units,
  public.department_members, public.products, public.product_business_units from anon, authenticated;
