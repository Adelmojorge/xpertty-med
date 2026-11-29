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
