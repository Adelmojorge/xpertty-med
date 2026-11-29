-- =====================================================================
-- Xpertty Med — esquema multiempresa (Supabase / PostgreSQL)
-- Cada linha de negócio pertence a uma clínica (clinic_id).
-- O isolamento é garantido por Row Level Security (ver 0002_rls.sql).
-- =====================================================================
create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ---------- Tipos ----------
create type app_role as enum ('owner','admin','receptionist','professional','finance');
create type lead_stage as enum ('novo','contactado','consulta_agendada','compareceu','orcamento','vendido','perdido');
create type lead_temperature as enum ('frio','morno','quente');
create type appointment_status as enum ('agendada','confirmada','compareceu','concluida','faltou','cancelada');
create type txn_kind as enum ('receita','despesa');
create type txn_status as enum ('pendente','parcial','pago','cancelado');
create type payment_method as enum ('numerario','multicaixa_express','tpa','transferencia','outro');
create type quote_status as enum ('rascunho','enviado','aprovado','recusado','expirado');
create type patient_status as enum ('ativo','inativo');

-- ---------- Clínicas ----------
create table clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 1),
  nif text,
  specialty text not null default 'medica' check (specialty in ('dentaria','estetica','medica','fisioterapia','outra')),
  city text default 'Luanda',
  phone text,
  email text,
  address text,
  currency char(3) not null default 'AOA',
  timezone text not null default 'Africa/Luanda',
  monthly_goal numeric(14,2) not null default 0,
  max_discount_pct numeric(5,2) not null default 10,   -- acima disto exige autorização de owner/admin
  opening_hour smallint not null default 8,
  closing_hour smallint not null default 19,
  has_demo_data boolean not null default false,
  created_at timestamptz not null default now()
);

create table clinic_members (
  clinic_id uuid not null references clinics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role app_role not null,
  full_name text not null,
  email text not null,
  phone text,
  clinical_access boolean not null default false,  -- acesso a prontuário/anamnese
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (clinic_id, user_id)
);
create index on clinic_members(user_id);

create table clinic_invitations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  email text not null,
  full_name text not null,
  role app_role not null check (role <> 'owner'),
  clinical_access boolean not null default false,
  invited_by uuid references auth.users(id),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (clinic_id, email)
);

-- ---------- Catálogo ----------
create table professionals (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  user_id uuid references auth.users(id),
  name text not null,
  specialty text,
  color text not null default '#0033CC',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on professionals(clinic_id);

create table services (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  name text not null,
  category text,
  price numeric(14,2) not null default 0 check (price >= 0),
  duration_min int not null default 30 check (duration_min between 5 and 600),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on services(clinic_id);

-- ---------- Pacientes (dados administrativos) ----------
create table patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  name text not null,
  phone text,
  phone_alt text,
  email text,
  birth_date date,
  gender text,
  document_id text,          -- BI / passaporte
  address text,
  status patient_status not null default 'ativo',
  source text,
  admin_notes text,          -- notas administrativas (NUNCA clínicas)
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index on patients(clinic_id);
create index on patients(clinic_id, lower(name));

-- ---------- Registos clínicos (separados e protegidos) ----------
create table patient_clinical_records (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  patient_id uuid not null references patients(id) on delete cascade,
  professional_id uuid references professionals(id),
  author_id uuid not null default auth.uid() references auth.users(id),
  record_type text not null default 'evolucao' check (record_type in ('anamnese','evolucao','alergias','outro')),
  content text not null,
  created_at timestamptz not null default now()
);
create index on patient_clinical_records(clinic_id, patient_id);

-- ---------- CRM ----------
create table leads (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  name text not null,
  phone text not null,
  source text not null default 'whatsapp' check (source in ('whatsapp','instagram','facebook','indicacao','site','telefone','presencial','outro')),
  service_id uuid references services(id),
  owner_id uuid references auth.users(id),
  stage lead_stage not null default 'novo',
  temperature lead_temperature not null default 'morno',
  estimated_value numeric(14,2) not null default 0,
  last_contact_at timestamptz,
  next_action text,
  next_action_at timestamptz,
  patient_id uuid references patients(id),
  lost_reason text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on leads(clinic_id, stage);

create table lead_activities (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  author_id uuid default auth.uid(),
  kind text not null default 'nota' check (kind in ('nota','chamada','mensagem','mudanca_estado','sistema')),
  note text,
  from_stage lead_stage,
  to_stage lead_stage,
  created_at timestamptz not null default now()
);
create index on lead_activities(lead_id);

-- ---------- Agenda ----------
create table appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  patient_id uuid not null references patients(id),
  professional_id uuid not null references professionals(id),
  service_id uuid references services(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status appointment_status not null default 'agendada',
  confirmed_at timestamptz,
  cancel_reason text,
  notes text,
  lead_id uuid references leads(id),
  created_by uuid default auth.uid(),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- Impede conflitos de horário para o mesmo profissional (ignora canceladas/faltas)
  constraint no_overlap_per_professional exclude using gist (
    professional_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status not in ('cancelada','faltou'))
);
create index on appointments(clinic_id, starts_at);

-- ---------- Orçamentos ----------
create table quotes (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  number int not null,
  patient_id uuid not null references patients(id),
  lead_id uuid references leads(id),
  professional_id uuid references professionals(id),
  status quote_status not null default 'rascunho',
  discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0),
  discount_reason text,
  discount_authorized_by uuid references auth.users(id),
  valid_until date,
  notes text,
  created_by uuid default auth.uid(),
  sent_at timestamptz,
  decided_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (clinic_id, number)
);

create table quote_items (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  quote_id uuid not null references quotes(id) on delete cascade,
  service_id uuid references services(id),
  description text not null,
  quantity int not null default 1 check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0)
);
create index on quote_items(quote_id);

-- ---------- Financeiro ----------
create table financial_categories (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  kind txn_kind not null,
  name text not null,
  unique (clinic_id, kind, name)
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  kind txn_kind not null,
  category_id uuid references financial_categories(id),
  description text not null,
  amount numeric(14,2) not null check (amount > 0),
  paid_amount numeric(14,2) not null default 0,
  status txn_status not null default 'pendente',
  due_date date not null default current_date,
  patient_id uuid references patients(id),
  quote_id uuid references quotes(id),
  service_id uuid references services(id),
  created_by uuid default auth.uid(),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index on transactions(clinic_id, due_date);

create table payments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  transaction_id uuid not null references transactions(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  method payment_method not null default 'multicaixa_express',
  paid_at timestamptz not null default now(),
  reference text,
  created_by uuid default auth.uid(),
  is_demo boolean not null default false
);
create index on payments(clinic_id, paid_at);

-- ---------- Automação (arquitetura preparada, sem simular envios) ----------
create table integrations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  provider text not null check (provider in ('whatsapp_cloud')),
  status text not null default 'desligada' check (status in ('desligada','pendente_verificacao','ligada','erro')),
  phone_number_id text,
  waba_id text,
  display_phone text,
  -- O token de acesso NÃO fica nesta tabela: guarde-o em Supabase Vault / secrets da edge function.
  last_error text,
  updated_at timestamptz not null default now(),
  unique (clinic_id, provider)
);

create table automations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  kind text not null check (kind in ('lembrete_consulta','confirmacao_consulta','followup_orcamento','recuperacao_lead','reativacao_paciente','aniversario')),
  name text not null,
  enabled boolean not null default false,
  channel text not null default 'whatsapp',
  offset_hours int not null default 24,
  template_name text,          -- nome do template aprovado na Meta
  body_preview text,
  created_at timestamptz not null default now(),
  unique (clinic_id, kind)
);

create table message_outbox (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references clinics(id) on delete cascade,
  automation_id uuid references automations(id) on delete set null,
  to_phone text not null,
  template_name text,
  variables jsonb not null default '{}',
  status text not null default 'em_fila' check (status in ('em_fila','bloqueada_sem_integracao','enviada','entregue','lida','falhou')),
  scheduled_for timestamptz not null default now(),
  sent_at timestamptz,
  provider_message_id text,
  error text,
  related_entity text,
  related_id uuid,
  created_at timestamptz not null default now()
);
create index on message_outbox(clinic_id, status, scheduled_for);

-- ---------- Auditoria ----------
create table audit_log (
  id bigint generated always as identity primary key,
  clinic_id uuid not null references clinics(id) on delete cascade,
  user_id uuid default auth.uid(),
  action text not null,
  entity text not null,
  entity_id uuid,
  data jsonb,
  created_at timestamptz not null default now()
);
create index on audit_log(clinic_id, created_at desc);
-- =====================================================================
-- Xpertty Med — Row Level Security
-- Regra base: um utilizador só vê linhas de clínicas onde é membro ativo.
-- Por cima disso, cada módulo exige funções específicas (matriz abaixo,
-- espelhada no frontend em src/lib/permissions.ts).
--
--  módulo            | owner | admin | recepção | profissional | financeiro
--  ------------------+-------+-------+----------+--------------+-----------
--  CRM (leads)       |  RW   |  RW   |   RW     |      -       |     -
--  Pacientes (admin) |  RW   |  RW   |   RW     |      R       |     R
--  Registos clínicos |  só membros com clinical_access = true
--  Agenda            |  RW   |  RW   |   RW     |  R + estado das suas |  R
--  Orçamentos        |  RW   |  RW   |   RW     |     RW       |     R
--  Financeiro        |  RW   |  RW   |  insere  |      -       |    RW
--  Equipa/Config.    |  RW   |  RW*  |    R     |      R       |     R
--  Automações        |  RW   |  RW   |    -     |      -       |     -
--  (*) admin não pode alterar/remover o proprietário.
-- =====================================================================

create or replace function public.is_member(_clinic uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from clinic_members
                 where clinic_id = _clinic and user_id = auth.uid() and active);
$$;

create or replace function public.has_role(_clinic uuid, _roles app_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from clinic_members
                 where clinic_id = _clinic and user_id = auth.uid() and active and role = any(_roles));
$$;

create or replace function public.has_clinical_access(_clinic uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from clinic_members
                 where clinic_id = _clinic and user_id = auth.uid() and active and clinical_access);
$$;

-- Atalhos de grupos
create or replace function public.r_mgmt(_c uuid) returns boolean language sql stable as $$ select public.has_role(_c, '{owner,admin}') $$;
create or replace function public.r_front(_c uuid) returns boolean language sql stable as $$ select public.has_role(_c, '{owner,admin,receptionist}') $$;
create or replace function public.r_fin(_c uuid) returns boolean language sql stable as $$ select public.has_role(_c, '{owner,admin,finance}') $$;

alter table clinics enable row level security;
alter table clinic_members enable row level security;
alter table clinic_invitations enable row level security;
alter table professionals enable row level security;
alter table services enable row level security;
alter table patients enable row level security;
alter table patient_clinical_records enable row level security;
alter table leads enable row level security;
alter table lead_activities enable row level security;
alter table appointments enable row level security;
alter table quotes enable row level security;
alter table quote_items enable row level security;
alter table financial_categories enable row level security;
alter table transactions enable row level security;
alter table payments enable row level security;
alter table integrations enable row level security;
alter table automations enable row level security;
alter table message_outbox enable row level security;
alter table audit_log enable row level security;

-- Clínicas (criação só via RPC create_clinic)
create policy clinics_sel on clinics for select using (is_member(id));
create policy clinics_upd on clinics for update using (r_mgmt(id)) with check (r_mgmt(id));

-- Membros
create policy members_sel on clinic_members for select using (is_member(clinic_id));
create policy members_upd on clinic_members for update
  using (has_role(clinic_id,'{owner}') or (has_role(clinic_id,'{admin}') and role <> 'owner'))
  with check (has_role(clinic_id,'{owner}') or (has_role(clinic_id,'{admin}') and role <> 'owner'));
create policy members_del on clinic_members for delete
  using (role <> 'owner' and r_mgmt(clinic_id) and user_id <> auth.uid());

create policy inv_all on clinic_invitations for all using (r_mgmt(clinic_id)) with check (r_mgmt(clinic_id));

-- Catálogo: todos leem, gestão escreve
create policy prof_sel on professionals for select using (is_member(clinic_id));
create policy prof_w on professionals for all using (r_mgmt(clinic_id)) with check (r_mgmt(clinic_id));
create policy serv_sel on services for select using (is_member(clinic_id));
create policy serv_w on services for all using (r_mgmt(clinic_id)) with check (r_mgmt(clinic_id));

-- Pacientes
create policy pat_sel on patients for select using (is_member(clinic_id));
create policy pat_ins on patients for insert with check (r_front(clinic_id));
create policy pat_upd on patients for update using (r_front(clinic_id)) with check (r_front(clinic_id));
create policy pat_del on patients for delete using (r_mgmt(clinic_id));

-- Registos clínicos: apenas quem tem acesso clínico. Sem update/delete (imutáveis; correções = novo registo).
create policy clin_sel on patient_clinical_records for select using (has_clinical_access(clinic_id));
create policy clin_ins on patient_clinical_records for insert
  with check (has_clinical_access(clinic_id) and author_id = auth.uid());

-- CRM
create policy leads_all on leads for all using (r_front(clinic_id)) with check (r_front(clinic_id));
create policy lact_sel on lead_activities for select using (r_front(clinic_id));
create policy lact_ins on lead_activities for insert with check (r_front(clinic_id));

-- Agenda
create policy appt_sel on appointments for select using (is_member(clinic_id));
create policy appt_w on appointments for all using (r_front(clinic_id)) with check (r_front(clinic_id));
create policy appt_prof_upd on appointments for update
  using (has_role(clinic_id,'{professional}') and professional_id in (select id from professionals where user_id = auth.uid()))
  with check (has_role(clinic_id,'{professional}') and professional_id in (select id from professionals where user_id = auth.uid()));

-- Orçamentos
create policy q_sel on quotes for select using (is_member(clinic_id));
create policy q_w on quotes for all using (has_role(clinic_id,'{owner,admin,receptionist,professional}'))
  with check (has_role(clinic_id,'{owner,admin,receptionist,professional}'));
create policy qi_sel on quote_items for select using (is_member(clinic_id));
create policy qi_w on quote_items for all using (has_role(clinic_id,'{owner,admin,receptionist,professional}'))
  with check (has_role(clinic_id,'{owner,admin,receptionist,professional}'));

-- Financeiro
create policy cat_sel on financial_categories for select using (is_member(clinic_id));
create policy cat_w on financial_categories for all using (r_fin(clinic_id)) with check (r_fin(clinic_id));
create policy tx_sel on transactions for select using (r_fin(clinic_id));
create policy tx_w on transactions for all using (r_fin(clinic_id)) with check (r_fin(clinic_id));
create policy tx_recep_ins on transactions for insert with check (has_role(clinic_id,'{receptionist}') and kind = 'receita');
create policy pay_sel on payments for select using (r_fin(clinic_id));
create policy pay_w on payments for all using (r_fin(clinic_id)) with check (r_fin(clinic_id));
create policy pay_recep_ins on payments for insert with check (has_role(clinic_id,'{receptionist}'));

-- Automação
create policy integ_all on integrations for all using (r_mgmt(clinic_id)) with check (r_mgmt(clinic_id));
create policy auto_all on automations for all using (r_mgmt(clinic_id)) with check (r_mgmt(clinic_id));
create policy outbox_sel on message_outbox for select using (r_mgmt(clinic_id));

-- Auditoria (só leitura para gestão; escrita por triggers security definer)
create policy audit_sel on audit_log for select using (r_mgmt(clinic_id));
-- =====================================================================
-- Xpertty Med — regras de negócio no servidor
-- =====================================================================

-- ---------- Onboarding: criar clínica + proprietário + catálogo base ----------
create or replace function public.create_clinic(
  _name text, _specialty text, _city text, _phone text, _owner_name text
) returns uuid language plpgsql security definer set search_path = public as $$
declare _id uuid; _email text;
begin
  if auth.uid() is null then raise exception 'Sessão inválida'; end if;
  select email into _email from auth.users where id = auth.uid();
  insert into clinics(name, specialty, city, phone, email) values (_name, _specialty, _city, _phone, _email) returning id into _id;
  insert into clinic_members(clinic_id, user_id, role, full_name, email, clinical_access)
    values (_id, auth.uid(), 'owner', _owner_name, _email, true);
  insert into financial_categories(clinic_id, kind, name) values
    (_id,'receita','Consultas'),(_id,'receita','Tratamentos'),(_id,'receita','Produtos'),
    (_id,'despesa','Salários'),(_id,'despesa','Renda'),(_id,'despesa','Materiais clínicos'),
    (_id,'despesa','Marketing'),(_id,'despesa','Energia e água'),(_id,'despesa','Impostos'),(_id,'despesa','Outras');
  insert into automations(clinic_id, kind, name, offset_hours, body_preview) values
    (_id,'lembrete_consulta','Lembrete de consulta',24,'Olá {{nome}}, lembramos a sua consulta amanhã às {{hora}} na {{clinica}}.'),
    (_id,'confirmacao_consulta','Pedido de confirmação',48,'Olá {{nome}}, confirma a consulta de {{data}} às {{hora}}? Responda SIM ou NÃO.'),
    (_id,'followup_orcamento','Follow-up de orçamento',72,'Olá {{nome}}, ficou com alguma dúvida sobre o orçamento {{numero}}?'),
    (_id,'recuperacao_lead','Recuperação de lead',120,'Olá {{nome}}, ainda tem interesse em {{servico}}? Temos horários esta semana.'),
    (_id,'reativacao_paciente','Reativação de paciente',4320,'Olá {{nome}}, já passou algum tempo desde a sua última visita. Quer agendar uma revisão?'),
    (_id,'aniversario','Mensagem de aniversário',0,'Parabéns {{nome}}! A equipa da {{clinica}} deseja-lhe um excelente dia.');
  insert into integrations(clinic_id, provider) values (_id, 'whatsapp_cloud');
  return _id;
end $$;

-- Aceitar convites pendentes para o email do utilizador autenticado
create or replace function public.accept_invitations() returns int
language plpgsql security definer set search_path = public as $$
declare _email text; _n int := 0; r record;
begin
  select email into _email from auth.users where id = auth.uid();
  for r in select * from clinic_invitations where lower(email) = lower(_email) and accepted_at is null loop
    insert into clinic_members(clinic_id, user_id, role, full_name, email, clinical_access)
      values (r.clinic_id, auth.uid(), r.role, r.full_name, _email, r.clinical_access)
      on conflict (clinic_id, user_id) do nothing;
    update clinic_invitations set accepted_at = now() where id = r.id;
    _n := _n + 1;
  end loop;
  return _n;
end $$;

-- ---------- Pagamentos parciais: recalcula valor pago e estado ----------
create or replace function public.tg_payments_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare _tx uuid := coalesce(new.transaction_id, old.transaction_id); _paid numeric; _amt numeric;
begin
  select coalesce(sum(amount),0) into _paid from payments where transaction_id = _tx;
  select amount into _amt from transactions where id = _tx;
  if _paid > _amt then raise exception 'O pagamento excede o valor em dívida'; end if;
  update transactions set paid_amount = _paid,
    status = case when _paid = 0 then 'pendente' when _paid < _amt then 'parcial' else 'pago' end::txn_status
  where id = _tx and status <> 'cancelado';
  return null;
end $$;
create trigger payments_sync after insert or update or delete on payments
  for each row execute function tg_payments_sync();

-- ---------- Orçamentos: numeração por clínica + controlo de desconto ----------
create or replace function public.tg_quotes_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare _subtotal numeric; _max numeric;
begin
  if tg_op = 'INSERT' and (new.number is null or new.number = 0) then
    select coalesce(max(number),0)+1 into new.number from quotes where clinic_id = new.clinic_id;
  end if;
  if new.discount_amount > 0 and (tg_op = 'INSERT' or new.discount_amount is distinct from old.discount_amount) then
    select coalesce(sum(quantity*unit_price),0) into _subtotal from quote_items where quote_id = new.id;
    select max_discount_pct into _max from clinics where id = new.clinic_id;
    if _subtotal > 0 and new.discount_amount > _subtotal then raise exception 'Desconto superior ao total'; end if;
    if _subtotal > 0 and new.discount_amount / _subtotal * 100 > _max then
      if not has_role(new.clinic_id,'{owner,admin}') then
        raise exception 'Desconto acima de % por cento exige autorização do proprietário ou administrador', _max;
      end if;
      new.discount_authorized_by := auth.uid();
    end if;
  end if;
  return new;
end $$;
create trigger quotes_before before insert or update on quotes for each row execute function tg_quotes_before();

create or replace view public.quote_totals with (security_invoker = on) as
  select q.id, q.clinic_id, coalesce(sum(i.quantity*i.unit_price),0) as subtotal,
         coalesce(sum(i.quantity*i.unit_price),0) - q.discount_amount as total
  from quotes q left join quote_items i on i.quote_id = q.id group by q.id;

-- Aprovar orçamento => gera conta a receber e avança o lead para "vendido"
create or replace function public.approve_quote(_quote uuid) returns uuid
language plpgsql security invoker set search_path = public as $$
declare q quotes; _total numeric; _tx uuid; _cat uuid;
begin
  select * into q from quotes where id = _quote for update;
  if q.id is null then raise exception 'Orçamento não encontrado'; end if;
  if q.status = 'aprovado' then raise exception 'Orçamento já aprovado'; end if;
  select total into _total from quote_totals where id = _quote;
  if _total <= 0 then raise exception 'O orçamento não tem valor'; end if;
  update quotes set status = 'aprovado', decided_at = now() where id = _quote;
  select id into _cat from financial_categories where clinic_id = q.clinic_id and kind='receita' and name='Tratamentos';
  insert into transactions(clinic_id, kind, category_id, description, amount, due_date, patient_id, quote_id)
    values (q.clinic_id, 'receita', _cat, 'Orçamento #' || q.number, _total, current_date, q.patient_id, q.id)
    returning id into _tx;
  if q.lead_id is not null then update leads set stage = 'vendido' where id = q.lead_id; end if;
  return _tx;
end $$;

-- ---------- CRM: histórico automático de mudanças de estado ----------
create or replace function public.tg_leads_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.stage is distinct from old.stage then
    insert into lead_activities(clinic_id, lead_id, kind, from_stage, to_stage, note)
      values (new.clinic_id, new.id, 'mudanca_estado', old.stage, new.stage, null);
    new.last_contact_at := now();
  end if;
  return new;
end $$;
create trigger leads_stage before update on leads for each row execute function tg_leads_stage();

-- Consulta marcada como "compareceu" avança o lead associado
create or replace function public.tg_appt_lead() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.lead_id is not null and new.status in ('compareceu','concluida') and old.status is distinct from new.status then
    update leads set stage = 'compareceu' where id = new.lead_id and stage in ('novo','contactado','consulta_agendada');
  end if;
  if new.status = 'confirmada' and new.confirmed_at is null then new.confirmed_at := now(); end if;
  return new;
end $$;
create trigger appt_lead before update on appointments for each row execute function tg_appt_lead();

-- ---------- Auditoria genérica ----------
create or replace function public.tg_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare _row jsonb := to_jsonb(coalesce(new, old));
begin
  insert into audit_log(clinic_id, action, entity, entity_id, data)
    values ((_row->>'clinic_id')::uuid, lower(tg_op), tg_table_name, (_row->>'id')::uuid,
            case when tg_table_name = 'patient_clinical_records' then null else _row end);
  return null;
end $$;
create trigger audit_tx after insert or update or delete on transactions for each row execute function tg_audit();
create trigger audit_pay after insert or update or delete on payments for each row execute function tg_audit();
create trigger audit_quotes after insert or update or delete on quotes for each row execute function tg_audit();
create trigger audit_clin after insert on patient_clinical_records for each row execute function tg_audit();
create trigger audit_members after insert or update or delete on clinic_members for each row execute function tg_audit();

-- ---------- Indicadores (security invoker => respeitam RLS) ----------
create or replace function public.kpi_summary(_clinic uuid, _from date, _to date)
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'receita_recebida', (select coalesce(sum(p.amount),0) from payments p join transactions t on t.id=p.transaction_id
                          where t.clinic_id=_clinic and t.kind='receita' and p.paid_at::date between _from and _to),
    'despesas', (select coalesce(sum(p.amount),0) from payments p join transactions t on t.id=p.transaction_id
                          where t.clinic_id=_clinic and t.kind='despesa' and p.paid_at::date between _from and _to),
    'a_receber', (select coalesce(sum(amount-paid_amount),0) from transactions
                          where clinic_id=_clinic and kind='receita' and status in ('pendente','parcial')),
    'leads', (select count(*) from leads where clinic_id=_clinic and created_at::date between _from and _to),
    'vendidos', (select count(*) from leads where clinic_id=_clinic and stage='vendido' and created_at::date between _from and _to),
    'consultas', (select count(*) from appointments where clinic_id=_clinic and starts_at::date between _from and _to and status <> 'cancelada'),
    'atendidos', (select count(*) from appointments where clinic_id=_clinic and starts_at::date between _from and _to and status in ('compareceu','concluida')),
    'faltas', (select count(*) from appointments where clinic_id=_clinic and starts_at::date between _from and _to and status = 'faltou'),
    'orcamentos_pendentes', (select count(*) from quotes where clinic_id=_clinic and status in ('rascunho','enviado'))
  );
$$;

-- ---------- Dados de demonstração (claramente marcados com is_demo) ----------
create or replace function public.clear_demo_data(_clinic uuid) returns void
language plpgsql security invoker set search_path = public as $$
begin
  if not r_mgmt(_clinic) then raise exception 'Sem permissão'; end if;
  delete from payments where clinic_id=_clinic and is_demo;
  delete from transactions where clinic_id=_clinic and is_demo;
  delete from quotes where clinic_id=_clinic and is_demo;
  delete from appointments where clinic_id=_clinic and is_demo;
  delete from leads where clinic_id=_clinic and is_demo;
  delete from patients where clinic_id=_clinic and is_demo;
  update clinics set has_demo_data=false where id=_clinic;
end $$;
-- A carga de demonstração é feita pelo frontend (src/data/seed.ts → "Carregar dados de demonstração"),
-- que insere linhas com is_demo = true usando as mesmas políticas RLS do utilizador.
