-- 0007: cadastro completo das empresas do grupo, dados do grupo e empresa selecionada
-- por usuário (botão da empresa na barra do SUPPLY; decisões de 01/12/2026).
--
-- - business_units ganha código, razão social, inscrição estadual, endereço e contato.
--   "name" continua sendo o nome fantasia e "prefix" a sigla da numeração.
-- - companies (o grupo empresarial) ganha bairro e inscrição estadual.
-- - users.selected_business_unit_id: empresa escolhida no topo; filtra as listas.
-- Só o ADMIN altera os dados (a API confere). Nenhuma política nova: a API acessa com a
-- conexão do servidor, e o RLS das tabelas continua como está.

begin;

alter table public.business_units
  add column code integer check (code is null or code between 1 and 9999),
  add column legal_name text check (legal_name is null or length(trim(legal_name)) between 2 and 160),
  add column state_registration text check (state_registration is null or state_registration ~ '^([0-9]{2,14}|ISENTO)$'),
  add column address_zip text check (address_zip is null or address_zip ~ '^[0-9]{8}$'),
  add column address_street text check (address_street is null or length(address_street) <= 120),
  add column address_number text check (address_number is null or length(address_number) <= 20),
  add column address_district text check (address_district is null or length(address_district) <= 80),
  add column address_city text check (address_city is null or length(address_city) <= 80),
  add column address_state text check (address_state is null or address_state ~ '^[A-Z]{2}$'),
  add column contact_phone text check (contact_phone is null or contact_phone ~ '^[0-9]{10,11}$'),
  add column contact_email text check (contact_email is null or length(contact_email) <= 160);

-- Código das empresas que já existem: pela ordem de criação dentro do grupo (1, 2, ...).
update public.business_units bu
set code = n.rn
from (select id, row_number() over (partition by company_id order by created_at, name) as rn from public.business_units) n
where n.id = bu.id and bu.code is null;

create unique index business_units_company_code_idx on public.business_units (company_id, code) where code is not null;

alter table public.companies
  add column address_district text check (address_district is null or length(address_district) <= 80),
  add column state_registration text check (state_registration is null or state_registration ~ '^([0-9]{2,14}|ISENTO)$');

alter table public.users
  add column selected_business_unit_id uuid references public.business_units (id) on delete set null;

commit;
