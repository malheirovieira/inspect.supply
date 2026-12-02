-- Supply — Requisições, fase E: recebimento por item.
-- Especificação: docs/docs/requisicoes-especificacao.md (seção 7).
-- Cada "Registrar recebimento" é um lançamento (requisition_receipts) com uma
-- linha por item recebido (requisition_receipt_lines). O recebido do item é a
-- soma das linhas. "Desfazer último recebimento" não apaga nada: grava um
-- lançamento de ESTORNO, com motivo, com as mesmas quantidades negativas.
-- Quantidades em milésimos (bigint). RLS ligado e sem políticas: acesso só
-- pelo servidor. Só acrescenta (nenhuma tabela existente perde dados).

-- As linhas apontam para o item com a empresa junto (multiempresa).
alter table public.requisition_items
  add constraint requisition_items_id_company_key unique (id, company_id);

create table public.requisition_receipts (
  id uuid primary key default gen_random_uuid(),
  requisition_id uuid not null,
  company_id uuid not null references public.companies (id) on delete cascade,
  kind text not null check (kind in ('RECEBIMENTO', 'ESTORNO')),
  received_on date not null,                         -- data da chegada (ou do estorno)
  actor_id uuid references public.users (id) on delete set null,
  reason text check (reason is null or length(trim(reason)) between 5 and 500),
  reverses_id uuid,                                  -- no estorno: o lançamento desfeito
  created_at timestamptz not null default now(),
  unique (id, company_id),
  unique (reverses_id),                              -- um lançamento só é desfeito uma vez
  check ((kind = 'ESTORNO') = (reverses_id is not null)),
  check (kind = 'RECEBIMENTO' or reason is not null),
  foreign key (requisition_id, company_id) references public.requisitions (id, company_id) on delete cascade,
  foreign key (reverses_id, company_id) references public.requisition_receipts (id, company_id)
);
create index requisition_receipts_requisition_idx on public.requisition_receipts (requisition_id, created_at);

create table public.requisition_receipt_lines (
  id bigint generated always as identity primary key,
  receipt_id uuid not null,
  requisition_item_id uuid not null,
  company_id uuid not null references public.companies (id) on delete cascade,
  quantity_milli bigint not null check (quantity_milli <> 0), -- negativa no estorno
  unique (receipt_id, requisition_item_id),
  foreign key (receipt_id, company_id) references public.requisition_receipts (id, company_id) on delete cascade,
  foreign key (requisition_item_id, company_id) references public.requisition_items (id, company_id) on delete cascade
);
create index requisition_receipt_lines_item_idx on public.requisition_receipt_lines (requisition_item_id);

alter table public.requisition_receipts enable row level security;
alter table public.requisition_receipt_lines enable row level security;

revoke all on public.requisition_receipts, public.requisition_receipt_lines from anon, authenticated;
