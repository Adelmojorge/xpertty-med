// =====================================================================
// MODO DEMONSTRAÇÃO — base de dados local (localStorage) que reproduz
// as mesmas regras do Supabase: isolamento por clínica, permissões por
// função, conflitos de agenda, pagamentos parciais, descontos autorizados.
// É ativado automaticamente quando VITE_SUPABASE_URL não está definido.
// =====================================================================
import type { DataSource, Filter } from './source'
import type { AuthUser, Role } from '../lib/types'
import { generateDemo } from './seed'
import { localAnswer } from '../lib/ai-local'

const KEY = 'xpertty-med-demo-v2'
const SESSION = 'xpertty-med-demo-session'
type Row = Record<string, any>
type Store = { users: { id: string; email: string; password: string; name: string }[]; t: Record<string, Row[]> }

const TABLES = ['clinics', 'clinic_members', 'clinic_invitations', 'professionals', 'services', 'patients', 'patient_clinical_records', 'leads', 'lead_activities', 'appointments', 'quotes', 'quote_items', 'financial_categories', 'transactions', 'payments', 'integrations', 'automations', 'message_outbox', 'audit_log']

export const DEMO_ACCOUNTS: { email: string; name: string; role: Role; clinical?: boolean }[] = [
  { email: 'proprietario@demo.xpertty.ao', name: 'Marta Kiala', role: 'owner', clinical: false },
  { email: 'admin@demo.xpertty.ao', name: 'Osvaldo Neto', role: 'admin' },
  { email: 'rececao@demo.xpertty.ao', name: 'Joana Lopes', role: 'receptionist' },
  { email: 'dentista@demo.xpertty.ao', name: 'Dra. Helena Kiala', role: 'professional', clinical: true },
  { email: 'financeiro@demo.xpertty.ao', name: 'Pedro Bastos', role: 'finance' },
]
export const DEMO_PASSWORD = 'demo1234'
export const DEMO_ADMIN = { email: 'deus@demo.xpertty.ao', name: 'Administrador da plataforma' }
const PLATFORM_ADMINS = ['adelmojorgee@gmail.com', DEMO_ADMIN.email]

const uid = () => crypto.randomUUID()
const nowIso = () => new Date().toISOString()

function defaultCategories(clinicId: string) {
  const rec = ['Consultas', 'Tratamentos', 'Produtos'], des = ['Salários', 'Renda', 'Materiais clínicos', 'Marketing', 'Energia e água', 'Impostos', 'Outras']
  return [...rec.map((name) => ({ id: uid(), clinic_id: clinicId, kind: 'receita', name })), ...des.map((name) => ({ id: uid(), clinic_id: clinicId, kind: 'despesa', name }))]
}
function defaultAutomations(c: string) {
  const a: [string, string, number, string][] = [
    ['lembrete_consulta', 'Lembrete de consulta', 24, 'Olá {{nome}}, lembramos a sua consulta amanhã às {{hora}} na {{clinica}}.'],
    ['confirmacao_consulta', 'Pedido de confirmação', 48, 'Olá {{nome}}, confirma a consulta de {{data}} às {{hora}}? Responda SIM ou NÃO.'],
    ['followup_orcamento', 'Follow-up de orçamento', 72, 'Olá {{nome}}, ficou com alguma dúvida sobre o orçamento {{numero}}?'],
    ['recuperacao_lead', 'Recuperação de lead', 120, 'Olá {{nome}}, ainda tem interesse em {{servico}}? Temos horários esta semana.'],
    ['reativacao_paciente', 'Reativação de paciente', 4320, 'Olá {{nome}}, já passou algum tempo desde a sua última visita. Quer agendar uma revisão?'],
    ['aniversario', 'Mensagem de aniversário', 0, 'Parabéns {{nome}}! A equipa da {{clinica}} deseja-lhe um excelente dia.'],
  ]
  return a.map(([kind, name, offset_hours, body_preview]) => ({ id: uid(), clinic_id: c, kind, name, enabled: false, channel: 'whatsapp', offset_hours, template_name: null, body_preview, created_at: nowIso() }))
}
function newClinic(name: string, specialty: string, city: string, phone: string, email: string): Row {
  return { id: uid(), name, nif: null, specialty, city, phone, email, address: null, currency: 'AOA', timezone: 'Africa/Luanda', monthly_goal: 0, max_discount_pct: 10, opening_hour: 8, closing_hour: 19, has_demo_data: false, status: 'ativa', plan: 'essencial', admin_notes: null, created_at: nowIso() }
}

function buildInitial(): Store {
  const s: Store = { users: [], t: Object.fromEntries(TABLES.map((k) => [k, []])) }
  const clinic: Row = { ...newClinic('Clínica Sorriso Talatona', 'dentaria', 'Luanda', '+244 923 000 111', 'geral@sorrisotalatona.ao'), address: 'Talatona, Via S8, Luanda', nif: '5417000000', monthly_goal: 25000000, has_demo_data: true }
  s.t.clinics.push(clinic)
  const ids: Record<string, string> = {}
  for (const a of DEMO_ACCOUNTS) {
    const id = uid(); ids[a.role] = id
    s.users.push({ id, email: a.email, password: DEMO_PASSWORD, name: a.name })
    s.t.clinic_members.push({ clinic_id: clinic.id, user_id: id, role: a.role, full_name: a.name, email: a.email, phone: null, clinical_access: !!a.clinical, active: true, created_at: nowIso() })
  }
  const cats = defaultCategories(clinic.id)
  s.t.financial_categories.push(...cats)
  s.t.automations.push(...defaultAutomations(clinic.id))
  s.t.integrations.push({ id: uid(), clinic_id: clinic.id, provider: 'whatsapp_cloud', status: 'desligada', phone_number_id: null, waba_id: null, display_phone: null, last_error: null })
  const g = generateDemo({ clinicId: clinic.id, ownerId: ids.owner, staffIds: [ids.receptionist, ids.admin], categories: cats as any, professionals: [{ id: uid(), user_id: ids.professional }] })
  for (const [k, rows] of Object.entries(g)) s.t[k].push(...(rows as Row[]))
  s.t.patient_clinical_records.push({ id: uid(), clinic_id: clinic.id, patient_id: g.patients[0].id, professional_id: g.professionals[0].id, author_id: ids.professional, record_type: 'anamnese', content: 'Anamnese de demonstração: sem alergias conhecidas declaradas; hipertensão controlada (informação fictícia).', created_at: nowIso() })

  s.users.push({ id: uid(), email: DEMO_ADMIN.email, password: DEMO_PASSWORD, name: DEMO_ADMIN.name })
  // Segunda clínica — existe para demonstrar o isolamento (nenhum utilizador acima a consegue ver)
  const other: Row = { ...newClinic('Clínica Vida Benguela', 'medica', 'Benguela', '+244 925 000 222', 'geral@vida.ao'), has_demo_data: true }
  s.t.clinics.push(other)
  const oid = uid()
  s.users.push({ id: oid, email: 'outra@demo.xpertty.ao', password: DEMO_PASSWORD, name: 'Carlos Domingos' })
  s.t.clinic_members.push({ clinic_id: other.id, user_id: oid, role: 'owner', full_name: 'Carlos Domingos', email: 'outra@demo.xpertty.ao', clinical_access: true, active: true, created_at: nowIso() })
  const cats2 = defaultCategories(other.id); s.t.financial_categories.push(...cats2); s.t.automations.push(...defaultAutomations(other.id))
  s.t.integrations.push({ id: uid(), clinic_id: other.id, provider: 'whatsapp_cloud', status: 'desligada' })
  const g2 = generateDemo({ clinicId: other.id, ownerId: oid, staffIds: [], categories: cats2 as any, scale: 0.35, seed: 99 })
  for (const [k, rows] of Object.entries(g2)) s.t[k].push(...(rows as Row[]))
  return s
}

export function createDemoSource(): DataSource {
  let store: Store
  try { store = JSON.parse(localStorage.getItem(KEY) || '') } catch { store = buildInitial() }
  if (!store?.t) store = buildInitial()
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)) } catch { /* armazenamento indisponível: mantém em memória */ } }
  save()
  const listeners = new Set<() => void>()
  let sessionUser: string | null = null
  try { sessionUser = localStorage.getItem(SESSION) } catch { /* */ }
  const setSession = (id: string | null) => { sessionUser = id; try { id ? localStorage.setItem(SESSION, id) : localStorage.removeItem(SESSION) } catch { /* */ } listeners.forEach((f) => f()) }

  // ---- "RLS" ----
  const me = () => store.users.find((u) => u.id === sessionUser)
  const isAdmin = () => { const u = me(); return !!u && PLATFORM_ADMINS.includes(u.email.toLowerCase()) }
  const clinicOf = (id: string) => store.t.clinics.find((c) => c.id === id)
  // Membro de clínica ativa; o administrador da plataforma atua como proprietário sem acesso clínico.
  const member = (clinicId: string): Row | undefined => {
    const m = store.t.clinic_members.find((x) => x.clinic_id === clinicId && x.user_id === sessionUser && x.active)
    if (m && clinicOf(clinicId)?.status !== 'suspensa') return m
    if (isAdmin() && clinicOf(clinicId)) return { clinic_id: clinicId, user_id: sessionUser, role: 'owner', clinical_access: m?.clinical_access ?? false, active: true }
    return undefined
  }
  const memberAny = (clinicId: string) => isAdmin() || store.t.clinic_members.some((x) => x.clinic_id === clinicId && x.user_id === sessionUser && x.active)
  const roleIn = (c: string, roles: Role[]) => { const m = member(c); return !!m && roles.includes(m.role) }
  const MG: Role[] = ['owner', 'admin'], FR: Role[] = ['owner', 'admin', 'receptionist'], FI: Role[] = ['owner', 'admin', 'finance'], QE: Role[] = ['owner', 'admin', 'receptionist', 'professional'], ALL: Role[] = ['owner', 'admin', 'receptionist', 'professional', 'finance']
  type Op = 'sel' | 'ins' | 'upd' | 'del'
  const allowed = (table: string, op: Op, row: Row): boolean => {
    const c = table === 'clinics' ? row.id : row.clinic_id
    if (!sessionUser) return false
    if ((table === 'clinics' || table === 'clinic_members') && op === 'sel') return memberAny(c)
    if (!member(c)) return false
    const sel = op === 'sel'
    switch (table) {
      case 'clinics': return sel || (op === 'upd' && roleIn(c, MG))
      case 'clinic_members':
        if (sel) return true
        if (op === 'del') return row.role !== 'owner' && roleIn(c, MG) && row.user_id !== sessionUser
        return roleIn(c, ['owner']) || (roleIn(c, ['admin']) && row.role !== 'owner')
      case 'clinic_invitations': case 'integrations': case 'automations': case 'audit_log': return roleIn(c, MG)
      case 'message_outbox': return sel && roleIn(c, MG)
      case 'professionals': case 'services': return sel || roleIn(c, MG)
      case 'patients': return sel || (op === 'del' ? roleIn(c, MG) : roleIn(c, FR))
      case 'patient_clinical_records': return !!member(c)?.clinical_access && (sel || op === 'ins')
      case 'leads': case 'lead_activities': return roleIn(c, FR)
      case 'appointments':
        if (sel) return true
        if (roleIn(c, FR)) return true
        return op === 'upd' && roleIn(c, ['professional']) && store.t.professionals.some((p) => p.id === row.professional_id && p.user_id === sessionUser)
      case 'quotes': case 'quote_items': return sel || roleIn(c, QE)
      case 'financial_categories': return sel || roleIn(c, FI)
      case 'transactions': return roleIn(c, FI) || (op === 'ins' && roleIn(c, ['receptionist']) && row.kind === 'receita')
      case 'payments': return roleIn(c, FI) || (op === 'ins' && roleIn(c, ['receptionist']))
    }
    return roleIn(c, ALL)
  }
  const deny = () => { throw new Error('new row violates row-level security policy') }
  const delay = <T,>(v: T) => new Promise<T>((res) => setTimeout(() => res(v), 120))
  const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
  const matches = (row: Row, m: Record<string, unknown>) => Object.entries(m).every(([k, v]) => row[k] === v)

  // ---- "triggers" ----
  const syncTx = (txId: string) => {
    const tx = store.t.transactions.find((t) => t.id === txId); if (!tx) return
    const paid = store.t.payments.filter((p) => p.transaction_id === txId).reduce((s, p) => s + Number(p.amount), 0)
    if (paid > Number(tx.amount) + 0.001) throw new Error('O pagamento excede o valor em dívida')
    tx.paid_amount = paid
    if (tx.status !== 'cancelado') tx.status = paid === 0 ? 'pendente' : paid < tx.amount ? 'parcial' : 'pago'
  }
  const quoteSubtotal = (qid: string) => store.t.quote_items.filter((i) => i.quote_id === qid).reduce((s, i) => s + i.quantity * i.unit_price, 0)
  const checkDiscount = (q: Row) => {
    if (!(q.discount_amount > 0)) return
    const sub = quoteSubtotal(q.id); const clinic = store.t.clinics.find((c) => c.id === q.clinic_id)!
    if (sub > 0 && q.discount_amount > sub) throw new Error('Desconto superior ao total')
    if (sub > 0 && (q.discount_amount / sub) * 100 > clinic.max_discount_pct) {
      if (!roleIn(q.clinic_id, MG)) throw new Error(`Desconto acima de ${clinic.max_discount_pct}% exige autorização do proprietário ou administrador`)
      q.discount_authorized_by = sessionUser
    }
  }
  const checkOverlap = (a: Row) => {
    if (['cancelada', 'faltou'].includes(a.status)) return
    if (new Date(a.ends_at) <= new Date(a.starts_at)) throw new Error('A hora de fim deve ser posterior à de início')
    const clash = store.t.appointments.some((b) => b.id !== a.id && b.professional_id === a.professional_id && !['cancelada', 'faltou'].includes(b.status) && new Date(b.starts_at) < new Date(a.ends_at) && new Date(a.starts_at) < new Date(b.ends_at))
    if (clash) throw new Error('conflicting key value violates exclusion constraint "no_overlap_per_professional"')
  }
  const before = (table: string, row: Row, old?: Row) => {
    if (table === 'appointments') {
      checkOverlap(row)
      if (row.status === 'confirmada' && !row.confirmed_at) row.confirmed_at = nowIso()
      if (old && row.lead_id && ['compareceu', 'concluida'].includes(row.status) && old.status !== row.status) {
        const l = store.t.leads.find((x) => x.id === row.lead_id)
        if (l && ['novo', 'contactado', 'consulta_agendada'].includes(l.stage)) { const prev = { ...l }; l.stage = 'compareceu'; after('leads', l, prev) }
      }
    }
    if (table === 'quotes') {
      if (!old && !row.number) row.number = Math.max(0, ...store.t.quotes.filter((q) => q.clinic_id === row.clinic_id).map((q) => q.number)) + 1
      if (!old || row.discount_amount !== old.discount_amount) checkDiscount(row)
    }
    if (table === 'leads') { row.updated_at = nowIso(); if (old && old.stage !== row.stage) row.last_contact_at = nowIso() }
  }
  const after = (table: string, row: Row, old?: Row) => {
    if (table === 'payments') syncTx(row.transaction_id)
    if (table === 'leads' && old && old.stage !== row.stage)
      store.t.lead_activities.push({ id: uid(), clinic_id: row.clinic_id, lead_id: row.id, author_id: sessionUser, kind: 'mudanca_estado', from_stage: old.stage, to_stage: row.stage, note: null, created_at: nowIso() })
    if (['transactions', 'payments', 'quotes', 'patient_clinical_records', 'clinic_members'].includes(table))
      store.t.audit_log.push({ id: store.t.audit_log.length + 1, clinic_id: row.clinic_id, user_id: sessionUser, action: old ? 'update' : 'insert', entity: table, entity_id: row.id ?? null, created_at: nowIso() })
  }
  const defaults = (table: string, row: Row): Row => {
    const base: Row = { id: uid(), created_at: nowIso(), ...row }
    if (['patients', 'leads', 'appointments', 'quotes', 'transactions', 'payments'].includes(table)) base.is_demo ??= false
    if (table === 'transactions') { base.paid_amount ??= 0; base.status ??= 'pendente' }
    if (table === 'leads') { base.stage ??= 'novo'; base.temperature ??= 'morno'; base.estimated_value ??= 0; base.updated_at = nowIso() }
    if (table === 'appointments') base.status ??= 'agendada'
    if (table === 'quotes') { base.status ??= 'rascunho'; base.discount_amount ??= 0 }
    if (table === 'payments') base.paid_at ??= nowIso()
    if (table === 'patients') base.status ??= 'ativo'
    if (table === 'patient_clinical_records') base.author_id = sessionUser
    if (table === 'lead_activities') base.author_id ??= sessionUser
    return base
  }
  const tx = <T,>(fn: () => T): T => { const snap = JSON.stringify(store.t); try { const r = fn(); save(); return r } catch (e) { store.t = JSON.parse(snap); throw e } }

  const filterRows = (rows: Row[], f?: Filter) => {
    let out = rows
    if (f?.eq) out = out.filter((r) => Object.entries(f.eq!).every(([k, v]) => (r[k] ?? null) === v))
    if (f?.in) out = out.filter((r) => Object.entries(f.in!).every(([k, v]) => v.includes(r[k])))
    if (f?.gte) out = out.filter((r) => Object.entries(f.gte!).every(([k, v]) => r[k] >= (v as any)))
    if (f?.lt) out = out.filter((r) => Object.entries(f.lt!).every(([k, v]) => r[k] < (v as any)))
    if (f?.order) { const [k, d] = f.order; out = [...out].sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (d === 'asc' ? 1 : -1)) }
    if (f?.limit) out = out.slice(0, f.limit)
    return out
  }

  const api: DataSource = {
    mode: 'demo',
    async getUser() {
      const u = store.users.find((x) => x.id === sessionUser)
      return delay(u ? ({ id: u.id, email: u.email, name: u.name } as AuthUser) : null)
    },
    async signIn(email, password) {
      await delay(0)
      const u = store.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase() && x.password === password)
      if (!u) throw new Error('Invalid login credentials')
      setSession(u.id)
    },
    async signUp(email, password, name) {
      await delay(0)
      if (password.length < 8) throw new Error('A palavra-passe deve ter pelo menos 8 caracteres')
      if (store.users.some((x) => x.email.toLowerCase() === email.toLowerCase())) throw new Error('Já existe uma conta com este email')
      const u = { id: uid(), email: email.trim(), password, name }
      store.users.push(u); save(); setSession(u.id)
      return { needsConfirmation: false }
    },
    async signOut() { setSession(null) },
    async resetPassword() {
      await delay(0)
      throw new Error(`No modo demonstração não são enviados emails. A palavra-passe das contas de demonstração é ${DEMO_PASSWORD}.`)
    },
    async updatePassword(password) {
      await delay(0)
      if (password.length < 8) throw new Error('A palavra-passe deve ter pelo menos 8 caracteres')
      const u = store.users.find((x) => x.id === sessionUser); if (!u) throw new Error('Sessão inválida')
      u.password = password; save()
    },
    onAuth(cb) { listeners.add(cb); return () => { listeners.delete(cb) } },
    async list<T>(table: string, f?: Filter) {
      const rows = (store.t[table] ?? []).filter((r) => allowed(table, 'sel', r))
      return delay(clone(filterRows(rows, f)) as T[])
    },
    async insert<T>(table: string, row: Row) {
      await delay(0)
      return tx(() => {
        const r = defaults(table, row)
        if (!allowed(table, 'ins', r)) deny()
        before(table, r); store.t[table].push(r); after(table, r)
        return clone(r) as T
      })
    },
    async insertMany(table, rows) { for (const r of rows) await api.insert(table, r) },
    async update<T>(table: string, match: Row, patch: Row) {
      await delay(0)
      return tx(() => {
        const row = store.t[table].find((r) => matches(r, match) && allowed(table, 'sel', r))
        if (!row) throw new Error('Registo não encontrado')
        const old = { ...row }; const next = { ...row, ...patch }
        if (!allowed(table, 'upd', old) || !allowed(table, 'upd', next)) deny()
        before(table, next, old); Object.assign(row, next); after(table, row, old)
        return clone(row) as T
      })
    },
    async remove(table, match) {
      await delay(0)
      tx(() => {
        const rows = store.t[table].filter((r) => matches(r, match))
        for (const r of rows) if (!allowed(table, 'del', r)) deny()
        store.t[table] = store.t[table].filter((r) => !rows.includes(r))
        if (table === 'payments') rows.forEach((r) => syncTx(r.transaction_id))
        if (table === 'quotes') store.t.quote_items = store.t.quote_items.filter((i) => !rows.some((q) => q.id === i.quote_id))
      })
    },
    async rpc<T>(fn: string, a: Row) {
      await delay(0)
      return tx(() => {
        const user = store.users.find((u) => u.id === sessionUser)
        if (!user) throw new Error('Sessão inválida')
        if (fn === 'create_clinic') {
          const c = newClinic(a._name, a._specialty, a._city, a._phone, user.email)
          store.t.clinics.push(c)
          store.t.clinic_members.push({ clinic_id: c.id, user_id: user.id, role: 'owner', full_name: a._owner_name, email: user.email, clinical_access: true, active: true, created_at: nowIso() })
          store.t.financial_categories.push(...defaultCategories(c.id)); store.t.automations.push(...defaultAutomations(c.id))
          store.t.integrations.push({ id: uid(), clinic_id: c.id, provider: 'whatsapp_cloud', status: 'desligada' })
          return c.id as T
        }
        if (fn === 'accept_invitations') {
          let n = 0
          for (const inv of store.t.clinic_invitations.filter((i) => i.email.toLowerCase() === user.email.toLowerCase() && !i.accepted_at)) {
            if (!store.t.clinic_members.some((m) => m.clinic_id === inv.clinic_id && m.user_id === user.id))
              store.t.clinic_members.push({ clinic_id: inv.clinic_id, user_id: user.id, role: inv.role, full_name: inv.full_name, email: user.email, clinical_access: inv.clinical_access, active: true, created_at: nowIso() })
            inv.accepted_at = nowIso(); n++
          }
          return n as T
        }
        if (fn === 'approve_quote') {
          const q = store.t.quotes.find((x) => x.id === a._quote && allowed('quotes', 'sel', x))
          if (!q) throw new Error('Orçamento não encontrado')
          if (!allowed('quotes', 'upd', q)) deny()
          if (q.status === 'aprovado') throw new Error('Orçamento já aprovado')
          const total = quoteSubtotal(q.id) - q.discount_amount
          if (total <= 0) throw new Error('O orçamento não tem valor')
          q.status = 'aprovado'; q.decided_at = nowIso()
          const cat = store.t.financial_categories.find((c) => c.clinic_id === q.clinic_id && c.kind === 'receita' && c.name === 'Tratamentos')
          const t = defaults('transactions', { clinic_id: q.clinic_id, kind: 'receita', category_id: cat?.id, description: `Orçamento #${q.number}`, amount: total, due_date: new Date().toISOString().slice(0, 10), patient_id: q.patient_id, quote_id: q.id })
          if (!allowed('transactions', 'ins', t)) deny()
          store.t.transactions.push(t); after('quotes', q, q)
          if (q.lead_id) { const l = store.t.leads.find((x) => x.id === q.lead_id); if (l) { const old = { ...l }; l.stage = 'vendido'; after('leads', l, old) } }
          return t.id as T
        }
        if (fn === 'is_platform_admin') return isAdmin() as T
        if (fn.startsWith('admin_') && !isAdmin()) throw new Error('Sem permissão')
        const ago = (d: number) => new Date(Date.now() - d * 86400000).toISOString()
        const revenue30 = (cid?: string) => store.t.payments.filter((p) => (!cid || p.clinic_id === cid) && p.paid_at > ago(30) && store.t.transactions.find((t) => t.id === p.transaction_id)?.kind === 'receita').reduce((s, p) => s + Number(p.amount), 0)
        if (fn === 'admin_overview') return {
          clinicas: store.t.clinics.length, ativas: store.t.clinics.filter((c) => c.status !== 'suspensa').length, suspensas: store.t.clinics.filter((c) => c.status === 'suspensa').length,
          utilizadores: store.users.length, novos_7d: 0, pacientes: store.t.patients.length,
          consultas_30d: store.t.appointments.filter((a) => a.starts_at > ago(30) && a.starts_at < nowIso()).length, receita_30d: revenue30(),
        } as T
        if (fn === 'admin_clinics') return store.t.clinics.map((c) => {
          const owner = store.t.clinic_members.find((m) => m.clinic_id === c.id && m.role === 'owner')
          return { ...c, owner_name: owner?.full_name ?? null, owner_email: owner?.email ?? null,
            members: store.t.clinic_members.filter((m) => m.clinic_id === c.id && m.active).length,
            patients: store.t.patients.filter((p) => p.clinic_id === c.id).length,
            appointments_30d: store.t.appointments.filter((a) => a.clinic_id === c.id && a.starts_at > ago(30)).length,
            revenue_30d: revenue30(c.id), last_activity: c.created_at }
        }) as T
        if (fn === 'admin_users') return store.users.map((u) => ({ id: u.id, email: u.email, full_name: u.name, created_at: null, last_sign_in_at: null, confirmed: true,
          is_admin: PLATFORM_ADMINS.includes(u.email.toLowerCase()),
          clinics: store.t.clinic_members.filter((m) => m.user_id === u.id).map((m) => ({ id: m.clinic_id, name: clinicOf(m.clinic_id)?.name, role: m.role, active: m.active })) })) as T
        if (fn === 'admin_update_clinic') { const c = clinicOf(a._id); if (!c) throw new Error('Clínica não encontrada'); if (a._status) c.status = a._status; if (a._plan) c.plan = a._plan; c.admin_notes = a._notes ?? null; return null as T }
        if (fn === 'admin_delete_clinic') {
          const c = clinicOf(a._id); if (!c) throw new Error('Clínica não encontrada')
          if (a._confirm_name !== c.name) throw new Error('O nome de confirmação não corresponde')
          for (const t of TABLES) if (t !== 'clinics') store.t[t] = store.t[t].filter((r) => r.clinic_id !== c.id)
          store.t.clinics = store.t.clinics.filter((x) => x.id !== c.id); return null as T
        }
        if (fn === 'clear_demo_data') {
          if (!roleIn(a._clinic, MG)) deny()
          for (const t of ['payments', 'transactions', 'quotes', 'appointments', 'leads', 'patients']) store.t[t] = store.t[t].filter((r) => !(r.clinic_id === a._clinic && r.is_demo))
          const ids = new Set(store.t.quotes.map((q) => q.id)); store.t.quote_items = store.t.quote_items.filter((i) => ids.has(i.quote_id))
          const lids = new Set(store.t.leads.map((l) => l.id)); store.t.lead_activities = store.t.lead_activities.filter((x) => lids.has(x.lead_id))
          const c = store.t.clinics.find((x) => x.id === a._clinic)!; c.has_demo_data = false
          return null as T
        }
        throw new Error('Função desconhecida: ' + fn)
      })
    },
    async ai(clinicId, messages, _role) {
      await delay(0)
      const q = messages[messages.length - 1]?.content ?? ''
      return localAnswer(q, api, clinicId, member(clinicId)?.role)
    },
    resetDemo() { store = buildInitial(); save(); setSession(null) },
  }
  return api
}
