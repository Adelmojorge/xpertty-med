// Gerador de DADOS DE DEMONSTRAÇÃO. Todas as linhas de negócio levam is_demo = true
// e a interface mostra uma faixa "Dados de demonstração" enquanto existirem.
import { isoDate } from '../lib/format'
import type { Category } from '../lib/types'

const FIRST = ['Ana', 'Beatriz', 'Carla', 'Domingas', 'Esperança', 'Fátima', 'Graça', 'Helena', 'Isabel', 'Joana', 'Luzia', 'Marta', 'Neusa', 'Paula', 'Rosa', 'Teresa', 'Yola', 'Wilma', 'António', 'Bernardo', 'Carlos', 'Domingos', 'Edson', 'Felisberto', 'Gaspar', 'Hélder', 'Ivan', 'João', 'Kiala', 'Lourenço', 'Manuel', 'Nelson', 'Osvaldo', 'Pedro', 'Rui', 'Sílvio']
const LAST = ['Kiala', 'Mateus', 'dos Santos', 'Fernandes', 'Neto', 'Domingos', 'Cassoma', 'Tchipa', 'Lopes', 'Sebastião', 'Bastos', 'Cardoso', 'Mbala', 'Quissanga', 'Chipenda', 'Vunge', 'Paulo', 'Gomes', 'Kassoma', 'Bumba']
const SRC = ['whatsapp', 'whatsapp', 'whatsapp', 'instagram', 'instagram', 'indicacao', 'facebook', 'site', 'telefone', 'presencial']
const METHODS = ['multicaixa_express', 'multicaixa_express', 'tpa', 'tpa', 'transferencia', 'numerario']

export const DEMO_SERVICES = [
  { name: 'Consulta de avaliação', category: 'Consultas', price: 15000, duration_min: 30 },
  { name: 'Destartarização', category: 'Prevenção', price: 35000, duration_min: 45 },
  { name: 'Restauração dentária', category: 'Dentisteria', price: 45000, duration_min: 45 },
  { name: 'Extração simples', category: 'Cirurgia', price: 40000, duration_min: 30 },
  { name: 'Endodontia (desvitalização)', category: 'Endodontia', price: 120000, duration_min: 90 },
  { name: 'Branqueamento', category: 'Estética', price: 180000, duration_min: 60 },
  { name: 'Harmonização facial', category: 'Estética', price: 300000, duration_min: 60 },
  { name: 'Aparelho ortodôntico', category: 'Ortodontia', price: 450000, duration_min: 60 },
  { name: 'Implante dentário', category: 'Implantologia', price: 650000, duration_min: 90 },
]
export const DEMO_PROFS = [
  { name: 'Dra. Helena Kiala', specialty: 'Medicina dentária', color: '#0033CC' },
  { name: 'Dr. Nelson Mateus', specialty: 'Implantologia', color: '#00A800' },
  { name: 'Dra. Yola Fernandes', specialty: 'Ortodontia', color: '#7C3AED' },
  { name: 'Dr. Edson Cassoma', specialty: 'Estética facial', color: '#E11D48' },
]

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export interface SeedCtx { clinicId: string; ownerId: string; staffIds: string[]; categories: Category[]; scale?: number; seed?: number; professionals?: { id: string; user_id?: string | null }[] }

export function generateDemo(ctx: SeedCtx) {
  const r = rng(ctx.seed ?? 7)
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]
  const id = () => crypto.randomUUID()
  const scale = ctx.scale ?? 1
  const c = ctx.clinicId
  const now = new Date()
  const day = (offset: number, h = 0, m = 0) => { const d = new Date(now); d.setDate(d.getDate() + offset); d.setHours(h, m, 0, 0); return d }
  const cat = (kind: string, name: string) => ctx.categories.find((x) => x.kind === kind && x.name === name)?.id ?? null
  const phone = () => `+244 9${pick(['2', '3', '4', '5'])}${Math.floor(r() * 10)} ${String(Math.floor(r() * 1000)).padStart(3, '0')} ${String(Math.floor(r() * 1000)).padStart(3, '0')}`

  const services = DEMO_SERVICES.map((s) => ({ id: id(), clinic_id: c, active: true, ...s }))
  const professionals = DEMO_PROFS.slice(0, scale < 1 ? 2 : 4).map((p, i) => ({ id: ctx.professionals?.[i]?.id ?? id(), clinic_id: c, user_id: ctx.professionals?.[i]?.user_id ?? null, active: true, ...p }))
  const priceOf = (sid: string) => services.find((s) => s.id === sid)!.price

  const patients = Array.from({ length: Math.round(72 * scale) }, (_, i) => {
    const n = `${pick(FIRST)} ${pick(LAST)}`
    const bd = new Date(1955 + Math.floor(r() * 50), Math.floor(r() * 12), 1 + Math.floor(r() * 28))
    if (i < 4) { const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(); bd.setMonth(now.getMonth(), Math.min(dim, now.getDate() + i)) } // aniversariantes
    return {
      id: id(), clinic_id: c, name: n, phone: phone(), email: `${n.split(' ')[0].toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}${i}@exemplo.ao`,
      birth_date: isoDate(bd), gender: FIRST.indexOf(n.split(' ')[0]) < 18 ? 'F' : 'M', status: r() < 0.9 ? 'ativo' : 'inativo',
      source: pick(SRC), is_demo: true, created_at: day(-120 + Math.floor(r() * 110)).toISOString(), city: 'Luanda',
    }
  }).map(({ city, ...p }) => p)

  const appointments: any[] = [], transactions: any[] = [], payments: any[] = []
  const cheap = services.slice(0, 6)
  for (let d = -150; d <= 14; d++) {
    const date = day(d)
    if (date.getDay() === 0) continue
    for (const p of professionals) {
      let minute = 8 * 60 + Math.floor(r() * 3) * 30
      const n = date.getDay() === 6 ? 2 : 2 + Math.floor(r() * 4 * Math.max(scale, 0.5))
      for (let k = 0; k < n && minute < 18 * 60; k++) {
        const svc = r() < 0.8 ? pick(cheap) : pick(services)
        const start = day(d, Math.floor(minute / 60), minute % 60)
        const end = new Date(start.getTime() + svc.duration_min * 60000)
        let status = 'agendada'
        const nowMs = now.getTime()
        if (end.getTime() < nowMs) { const x = r(); status = x < 0.8 ? 'concluida' : x < 0.91 ? 'faltou' : 'cancelada' }
        else if (start.getTime() <= nowMs) status = 'compareceu'
        else status = d <= 2 ? (r() < 0.65 ? 'confirmada' : 'agendada') : (r() < 0.06 ? 'cancelada' : 'agendada')
        const pat = pick(patients)
        const a = { id: id(), clinic_id: c, patient_id: pat.id, professional_id: p.id, service_id: svc.id, starts_at: start.toISOString(), ends_at: end.toISOString(), status, confirmed_at: status === 'confirmada' ? day(d - 1, 10).toISOString() : null, notes: null, lead_id: null, is_demo: true, created_at: day(d - 7).toISOString() }
        appointments.push(a)
        if (status === 'concluida') {
          const x = d < -30 ? 0 : r()
          const paid = x < 0.86 ? svc.price : x < 0.95 ? Math.round(svc.price * 0.5 / 1000) * 1000 : 0
          const tx = { id: id(), clinic_id: c, kind: 'receita', category_id: cat('receita', svc.price > 50000 ? 'Tratamentos' : 'Consultas'), description: `${svc.name} — ${pat.name}`, amount: svc.price, paid_amount: paid, status: paid === 0 ? 'pendente' : paid < svc.price ? 'parcial' : 'pago', due_date: isoDate(start), patient_id: pat.id, service_id: svc.id, is_demo: true, created_at: start.toISOString() }
          transactions.push(tx)
          if (paid > 0) payments.push({ id: id(), clinic_id: c, transaction_id: tx.id, amount: paid, method: pick(METHODS), paid_at: end.toISOString(), is_demo: true })
        }
        minute += svc.duration_min + (r() < 0.5 ? 0 : 30)
      }
    }
  }

  // Despesas mensais
  for (let mo = -5; mo <= 0; mo++) {
    const base = new Date(now.getFullYear(), now.getMonth() + mo, 1)
    const exp: [string, string, number, number][] = [
      ['Renda', 'Renda das instalações', 850000, 5], ['Salários', 'Salários da equipa', 2400000 * scale, 25],
      ['Materiais clínicos', 'Materiais e consumíveis', 300000 + Math.round(r() * 300000), 12],
      ['Marketing', 'Campanhas Instagram/Facebook', 150000 + Math.round(r() * 100000), 3],
      ['Energia e água', 'ENDE / EPAL', 90000 + Math.round(r() * 50000), 18], ['Impostos', 'IVA e retenções', 210000, 20],
    ]
    for (const [cn, desc, amount, dd] of exp) {
      const due = new Date(base.getFullYear(), base.getMonth(), dd)
      const isPast = due < now
      const tx = { id: id(), clinic_id: c, kind: 'despesa', category_id: cat('despesa', cn), description: desc, amount: Math.round(amount), paid_amount: isPast ? Math.round(amount) : 0, status: isPast ? 'pago' : 'pendente', due_date: isoDate(due), is_demo: true, created_at: base.toISOString() }
      transactions.push(tx)
      if (isPast) payments.push({ id: id(), clinic_id: c, transaction_id: tx.id, amount: tx.amount, method: 'transferencia', paid_at: due.toISOString(), is_demo: true })
    }
  }

  // Leads
  const leads: any[] = [], lead_activities: any[] = []
  const staff = [ctx.ownerId, ...ctx.staffIds]
  for (let i = 0; i < Math.round(140 * scale); i++) {
    const age = Math.floor(r() * 140)
    const created = day(-age, 8 + Math.floor(r() * 10), Math.floor(r() * 60))
    const svc = r() < 0.55 ? pick(services.slice(4)) : pick(services)
    const x = r()
    const stage = age < 3 ? (x < 0.7 ? 'novo' : 'contactado')
      : x < 0.12 ? 'novo' : x < 0.27 ? 'contactado' : x < 0.4 ? 'consulta_agendada' : x < 0.5 ? 'compareceu' : x < 0.62 ? 'orcamento' : x < 0.82 ? 'vendido' : 'perdido'
    const name = `${pick(FIRST)} ${pick(LAST)}`
    const open = !['vendido', 'perdido'].includes(stage)
    const actions: Record<string, string> = { novo: 'Primeiro contacto via WhatsApp', contactado: 'Propor horário de avaliação', consulta_agendada: 'Confirmar presença na véspera', compareceu: 'Enviar orçamento', orcamento: 'Follow-up do orçamento' }
    const l = {
      id: id(), clinic_id: c, name, phone: phone(), source: pick(SRC), service_id: svc.id, owner_id: pick(staff), stage,
      temperature: stage === 'orcamento' || stage === 'compareceu' ? (r() < 0.6 ? 'quente' : 'morno') : pick(['frio', 'morno', 'morno', 'quente']),
      estimated_value: svc.price, last_contact_at: day(-Math.floor(age * r()), 11).toISOString(),
      next_action: open ? actions[stage] : null, next_action_at: open ? day(Math.floor(r() * 6) - 2, 10 + Math.floor(r() * 7)).toISOString() : null,
      patient_id: null, lost_reason: stage === 'perdido' ? pick(['Preço', 'Escolheu outra clínica', 'Sem resposta', 'Adiou o tratamento']) : null,
      is_demo: true, created_at: created.toISOString(), updated_at: created.toISOString(),
    }
    leads.push(l)
    lead_activities.push({ id: id(), clinic_id: c, lead_id: l.id, author_id: l.owner_id, kind: 'mensagem', note: pick(['Olá, queria saber o preço do ' + svc.name.toLowerCase(), 'Bom dia, têm vaga esta semana?', 'Vi o vosso anúncio no Instagram', 'Uma amiga recomendou a clínica']), created_at: created.toISOString() })
  }

  // Orçamentos
  const quotes: any[] = [], quote_items: any[] = []
  for (let i = 0; i < Math.round(40 * scale); i++) {
    const pat = pick(patients)
    const age = Math.floor(r() * 130)
    const created = day(-age, 10)
    const x = r()
    const status = age < 5 ? (x < 0.5 ? 'rascunho' : 'enviado') : x < 0.42 ? 'aprovado' : x < 0.72 ? 'enviado' : x < 0.88 ? 'recusado' : 'expirado'
    const q = { id: id(), clinic_id: c, number: 1000 + i, patient_id: pat.id, lead_id: null, professional_id: pick(professionals).id, status, discount_amount: 0, discount_reason: null as string | null, valid_until: isoDate(day(-age + 30)), notes: null, sent_at: status !== 'rascunho' ? created.toISOString() : null, decided_at: ['aprovado', 'recusado'].includes(status) ? day(-age + 3).toISOString() : null, is_demo: true, created_at: created.toISOString() }
    let sub = 0
    const n = 1 + Math.floor(r() * 3)
    for (let k = 0; k < n; k++) {
      const s = pick(services.slice(2)); const qty = s.price > 300000 ? 1 : 1 + Math.floor(r() * 2)
      sub += s.price * qty
      quote_items.push({ id: id(), clinic_id: c, quote_id: q.id, service_id: s.id, description: s.name, quantity: qty, unit_price: s.price })
    }
    if (r() < 0.35) { q.discount_amount = Math.round(sub * 0.05 / 1000) * 1000; q.discount_reason = 'Pagamento antecipado' }
    quotes.push(q)
    if (status === 'aprovado') {
      const total = sub - q.discount_amount
      const paid = r() < 0.5 ? total : Math.round(total * 0.4 / 1000) * 1000
      const tx = { id: id(), clinic_id: c, kind: 'receita', category_id: cat('receita', 'Tratamentos'), description: `Orçamento #${q.number} — ${pat.name}`, amount: total, paid_amount: paid, status: paid < total ? 'parcial' : 'pago', due_date: isoDate(day(-age + 3)), patient_id: pat.id, quote_id: q.id, is_demo: true, created_at: day(-age + 3).toISOString() }
      transactions.push(tx)
      payments.push({ id: id(), clinic_id: c, transaction_id: tx.id, amount: paid, method: pick(METHODS), paid_at: day(-age + 3, 15).toISOString(), is_demo: true })
    }
  }
  // Ligar alguns leads "orçamento" a orçamentos enviados
  const sentQ = quotes.filter((q) => q.status === 'enviado')
  leads.filter((l) => l.stage === 'orcamento').forEach((l, i) => { const q = sentQ[i]; if (q) { q.lead_id = l.id; l.patient_id = q.patient_id } })

  return { services, professionals, patients, leads, lead_activities, appointments, quotes, quote_items, transactions, payments }
}
