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
