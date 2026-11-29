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
