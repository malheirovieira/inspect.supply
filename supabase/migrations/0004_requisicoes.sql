-- Supply — Requisições, fase B: a requisição (cabeçalho), os itens, o histórico,
-- o contador da numeração e o bucket privado das fotos dos itens.
-- Especificação: docs/docs/requisicoes-especificacao.md (seções 4 e 5).
-- Aplicar depois de revisar. Valores em centavos e quantidades em milésimos
-- (bigint). RLS ligado e sem políticas: acesso só pelo servidor.
-- Os recebimentos (fase E) entram numa migration própria.

create table public.requisitions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  business_unit_id uuid not null,
  department_id uuid not null,
  requester_id uuid not null references public.users (id),
  number text,                                   -- ENG-0042/26, gerado no envio
  status text not null default 'RASCUNHO' check (status in
    ('RASCUNHO', 'DEVOLVIDA', 'EM_APROVACAO', 'AGUARDANDO_COMPRA', 'COMPRADA', 'RECEBIDA_PARCIAL', 'CONCLUIDA', 'CANCELADA')),
  stage text check (stage in ('GESTOR', 'DIRETOR')), -- quem aprova, só em EM_APROVACAO
  notes text not null default '' check (length(notes) <= 1000),
  estimated_total_cents bigint not null default 0 check (estimated_total_cents >= 0),
  approved_total_cents bigint check (approved_total_cents is null or approved_total_cents > 0),
  purchase_total_cents bigint check (purchase_total_cents is null or purchase_total_cents > 0),
  requester_is_manager boolean not null default false,  -- papel no setor, gravado no envio
  requester_is_director boolean not null default false,
  purchase_date date,
  forecast_date date,
  arrival_date date,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'EM_APROVACAO') = (stage is not null)),
  check ((status = 'RASCUNHO') = (number is null)),
  unique (id, company_id),
  foreign key (business_unit_id, company_id) references public.business_units (id, company_id),
  foreign key (department_id, company_id) references public.departments (id, company_id)
);
create unique index requisitions_company_number_idx on public.requisitions (company_id, number) where number is not null;
create index requisitions_requester_idx on public.requisitions (company_id, requester_id, status);
create index requisitions_unit_status_idx on public.requisitions (company_id, business_unit_id, status);
create index requisitions_department_idx on public.requisitions (company_id, department_id, status);

-- Itens. Código, descrição e unidade são copiados do catálogo: a requisição
-- antiga não muda se o produto for editado depois.
create table public.requisition_items (
  id uuid primary key default gen_random_uuid(),
  requisition_id uuid not null,
  company_id uuid not null references public.companies (id) on delete cascade,
  product_id uuid not null,
  product_code text not null,
  product_description text not null,
  unit text not null,
  quantity_milli bigint not null check (quantity_milli > 0),             -- 1,5 = 1500
  unit_price_cents bigint not null check (unit_price_cents > 0),          -- valor unitário estimado
  purchase_unit_price_cents bigint check (purchase_unit_price_cents is null or purchase_unit_price_cents > 0),
  need_date date not null,
  equipment text check (equipment is null or length(trim(equipment)) between 1 and 60),
  brand_model text not null check (length(trim(brand_model)) between 1 and 120),
  use_location text not null check (length(trim(use_location)) between 1 and 60),
  use_description text not null check (length(trim(use_description)) between 1 and 160),
  photo_path text,                                                         -- caminho no bucket requisition-photos
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (requisition_id, company_id) references public.requisitions (id, company_id) on delete cascade,
  foreign key (product_id, company_id) references public.products (id, company_id)
);
create index requisition_items_requisition_idx on public.requisition_items (requisition_id, created_at);

-- Histórico: quem, quando, de que status para qual e o texto. Nunca é apagado
-- (só some junto com um rascunho excluído, que não tem número).
create table public.requisition_events (
  id bigint generated always as identity primary key,
  requisition_id uuid not null,
  company_id uuid not null references public.companies (id) on delete cascade,
  actor_id uuid references public.users (id) on delete set null,
  from_status text,
  to_status text not null,
  message text not null check (length(message) between 1 and 2000),
  created_at timestamptz not null default now(),
  foreign key (requisition_id, company_id) references public.requisitions (id, company_id) on delete cascade
);
create index requisition_events_requisition_idx on public.requisition_events (requisition_id, created_at);

-- Último número usado por empresa do grupo e ano. O envio faz
-- insert ... on conflict do update set last_number = last_number + 1
-- na mesma transação: dois envios ao mesmo tempo nunca pegam o mesmo número
-- e nenhum número é reaproveitado.
create table public.requisition_counters (
  business_unit_id uuid not null,
  company_id uuid not null references public.companies (id) on delete cascade,
  year smallint not null check (year between 2000 and 2999),
  last_number integer not null check (last_number >= 0),
  primary key (business_unit_id, year),
  foreign key (business_unit_id, company_id) references public.business_units (id, company_id) on delete cascade
);

alter table public.requisitions enable row level security;
alter table public.requisition_items enable row level security;
alter table public.requisition_events enable row level security;
alter table public.requisition_counters enable row level security;

revoke all on public.requisitions, public.requisition_items, public.requisition_events, public.requisition_counters from anon, authenticated;

-- Fotos dos itens: bucket PRIVADO (abre por link temporário gerado no
-- servidor, depois de conferir quem pode ver a requisição). Sem políticas em
-- storage.objects: só o servidor envia e lê. Até 5 MB, PNG/JPG/WebP.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('requisition-photos', 'requisition-photos', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
