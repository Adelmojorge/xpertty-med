-- =====================================================================
-- Xpertty Med — 0004: permissões da API + Modo Deus (administração da plataforma)
-- =====================================================================

-- ---------- 1. Permissões base (GRANT) ----------
-- Em projetos Supabase recentes, tabelas criadas por SQL não ficam acessíveis à API automaticamente.
-- As políticas RLS (0002) continuam a decidir QUE linhas cada utilizador vê; isto só abre a porta.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;
-- Visitantes não autenticados não acedem a nada
revoke all on all tables in schema public from anon;

-- ---------- 2. Administradores da plataforma ----------
create table if not exists platform_admins (
  email text primary key,
  created_at timestamptz not null default now()
);
alter table platform_admins enable row level security;  -- sem políticas: invisível pela API
revoke all on platform_admins from authenticated, anon;
insert into platform_admins(email) values ('adelmojorgee@gmail.com') on conflict do nothing;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from auth.users u join platform_admins a on lower(a.email) = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;

-- ---------- 3. Estado e plano das clínicas ----------
alter table clinics add column if not exists status text not null default 'ativa';
alter table clinics add column if not exists plan text not null default 'essencial';
alter table clinics add column if not exists admin_notes text;
alter table clinics drop constraint if exists clinics_status_check;
alter table clinics add constraint clinics_status_check check (status in ('ativa','suspensa'));
alter table clinics drop constraint if exists clinics_plan_check;
alter table clinics add constraint clinics_plan_check check (plan in ('teste','essencial','profissional','premium'));

-- ---------- 4. Funções de acesso ----------
-- Membro de uma clínica ATIVA (ou administrador da plataforma).
create or replace function public.is_member(_clinic uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_platform_admin() or exists (
    select 1 from clinic_members m join clinics c on c.id = m.clinic_id
    where m.clinic_id = _clinic and m.user_id = auth.uid() and m.active and c.status = 'ativa');
$$;

-- Membro independentemente do estado (para ver que a clínica está suspensa).
create or replace function public.is_member_any(_clinic uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_platform_admin() or exists (
    select 1 from clinic_members where clinic_id = _clinic and user_id = auth.uid() and active);
$$;

-- Administrador da plataforma atua como proprietário em qualquer clínica.
create or replace function public.has_role(_clinic uuid, _roles app_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select (public.is_platform_admin() and 'owner' = any(_roles)) or exists (
    select 1 from clinic_members m join clinics c on c.id = m.clinic_id
    where m.clinic_id = _clinic and m.user_id = auth.uid() and m.active and c.status = 'ativa' and m.role = any(_roles));
$$;

-- Dados clínicos (saúde): SEM acesso do administrador da plataforma. Só profissionais autorizados da clínica.
create or replace function public.has_clinical_access(_clinic uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from clinic_members m join clinics c on c.id = m.clinic_id
    where m.clinic_id = _clinic and m.user_id = auth.uid() and m.active and c.status = 'ativa' and m.clinical_access);
$$;

drop policy if exists clinics_sel on clinics;
create policy clinics_sel on clinics for select using (is_member_any(id));
drop policy if exists members_sel on clinic_members;
create policy members_sel on clinic_members for select using (is_member_any(clinic_id));

-- ---------- 5. Correção: aprovar orçamento por recepção/profissional ----------
-- (INSERT ... RETURNING exige permissão de leitura nas transações, que estes perfis não têm.)
create or replace function public.approve_quote(_quote uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare q quotes; _total numeric; _tx uuid; _cat uuid;
begin
  select * into q from quotes where id = _quote for update;
  if q.id is null then raise exception 'Orçamento não encontrado'; end if;
  if not has_role(q.clinic_id, '{owner,admin,receptionist,professional}') then raise exception 'Sem permissão'; end if;
  if q.status = 'aprovado' then raise exception 'Orçamento já aprovado'; end if;
  select coalesce(sum(quantity*unit_price),0) - q.discount_amount into _total from quote_items where quote_id = _quote;
  if _total <= 0 then raise exception 'O orçamento não tem valor'; end if;
  update quotes set status = 'aprovado', decided_at = now() where id = _quote;
  select id into _cat from financial_categories where clinic_id = q.clinic_id and kind='receita' and name='Tratamentos';
  insert into transactions(clinic_id, kind, category_id, description, amount, due_date, patient_id, quote_id, created_by)
    values (q.clinic_id, 'receita', _cat, 'Orçamento #' || q.number, _total, current_date, q.patient_id, q.id, auth.uid())
    returning id into _tx;
  if q.lead_id is not null then update leads set stage = 'vendido' where id = q.lead_id; end if;
  return _tx;
end $$;

-- Auditoria: ignora eventos de uma clínica que está a ser apagada (evita erro de chave estrangeira).
create or replace function public.tg_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare _row jsonb := to_jsonb(coalesce(new, old)); _clinic uuid := (_row->>'clinic_id')::uuid;
begin
  if not exists (select 1 from clinics where id = _clinic) then return null; end if;
  insert into audit_log(clinic_id, action, entity, entity_id, data)
    values (_clinic, lower(tg_op), tg_table_name, (_row->>'id')::uuid,
            case when tg_table_name = 'patient_clinical_records' then null else _row end);
  return null;
end $$;

-- ---------- 6. RPCs do Modo Deus ----------
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'Sem permissão'; end if;
  return jsonb_build_object(
    'clinicas', (select count(*) from clinics),
    'ativas', (select count(*) from clinics where status = 'ativa'),
    'suspensas', (select count(*) from clinics where status = 'suspensa'),
    'utilizadores', (select count(*) from auth.users),
    'novos_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'pacientes', (select count(*) from patients where not is_demo),
    'consultas_30d', (select count(*) from appointments where not is_demo and starts_at > now() - interval '30 days'),
    'receita_30d', (select coalesce(sum(amount),0) from payments p where not p.is_demo and p.paid_at > now() - interval '30 days'
                      and exists (select 1 from transactions t where t.id = p.transaction_id and t.kind = 'receita'))
  );
end $$;

create or replace function public.admin_clinics()
returns table (id uuid, name text, specialty text, city text, phone text, status text, plan text, admin_notes text,
               has_demo_data boolean, created_at timestamptz, owner_name text, owner_email text,
               members bigint, patients bigint, appointments_30d bigint, revenue_30d numeric, last_activity timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'Sem permissão'; end if;
  return query
  select c.id, c.name, c.specialty, c.city, c.phone, c.status, c.plan, c.admin_notes, c.has_demo_data, c.created_at,
    (select m.full_name from clinic_members m where m.clinic_id = c.id and m.role = 'owner' order by m.created_at limit 1),
    (select m.email from clinic_members m where m.clinic_id = c.id and m.role = 'owner' order by m.created_at limit 1),
    (select count(*) from clinic_members m where m.clinic_id = c.id and m.active),
    (select count(*) from patients p where p.clinic_id = c.id),
    (select count(*) from appointments a where a.clinic_id = c.id and a.starts_at > now() - interval '30 days'),
    (select coalesce(sum(p.amount),0) from payments p join transactions t on t.id = p.transaction_id
       where p.clinic_id = c.id and t.kind = 'receita' and p.paid_at > now() - interval '30 days'),
    greatest(c.created_at, (select max(a.created_at) from audit_log a where a.clinic_id = c.id),
             (select max(x.created_at) from appointments x where x.clinic_id = c.id),
             (select max(l.updated_at) from leads l where l.clinic_id = c.id))
  from clinics c order by c.created_at desc;
end $$;

create or replace function public.admin_users()
returns table (id uuid, email text, full_name text, created_at timestamptz, last_sign_in_at timestamptz,
               confirmed boolean, is_admin boolean, clinics jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'Sem permissão'; end if;
  return query
  select u.id, u.email::text, coalesce(u.raw_user_meta_data->>'full_name', ''), u.created_at, u.last_sign_in_at,
    u.email_confirmed_at is not null,
    exists (select 1 from platform_admins a where lower(a.email) = lower(u.email)),
    coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'role', m.role, 'active', m.active))
              from clinic_members m join clinics c on c.id = m.clinic_id where m.user_id = u.id), '[]'::jsonb)
  from auth.users u order by u.created_at desc;
end $$;

create or replace function public.admin_update_clinic(_id uuid, _status text, _plan text, _notes text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'Sem permissão'; end if;
  update clinics set status = coalesce(_status, status), plan = coalesce(_plan, plan), admin_notes = _notes where id = _id;
  insert into audit_log(clinic_id, action, entity, entity_id, data)
    values (_id, 'admin_update', 'clinics', _id, jsonb_build_object('status', _status, 'plan', _plan));
end $$;

-- Apagar clínica (irreversível). Exige o nome exato como confirmação.
create or replace function public.admin_delete_clinic(_id uuid, _confirm_name text) returns void
language plpgsql security definer set search_path = public as $$
declare _name text;
begin
  if not is_platform_admin() then raise exception 'Sem permissão'; end if;
  select name into _name from clinics where id = _id;
  if _name is null then raise exception 'Clínica não encontrada'; end if;
  if _confirm_name is distinct from _name then raise exception 'O nome de confirmação não corresponde'; end if;
  delete from clinics where id = _id;  -- cascata apaga todos os dados da clínica
end $$;

grant execute on function public.is_platform_admin, public.admin_overview, public.admin_clinics, public.admin_users,
  public.admin_update_clinic, public.admin_delete_clinic, public.is_member_any to authenticated;
