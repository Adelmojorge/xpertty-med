// Motor de perguntas do MODO DEMONSTRAÇÃO (sem modelo de linguagem).
// Interpreta perguntas de gestão por palavras-chave e calcula a resposta a partir
// dos dados a que o utilizador tem acesso (as leituras passam pelas mesmas permissões).
// Em produção, a página Xpertty AI usa a edge function supabase/functions/xpertty-ai.
import type { DataSource } from '../data/source'
import type { Appointment, Lead, Patient, Payment, Professional, Quote, QuoteItem, Role, Service, Transaction } from './types'
import { can } from './permissions'
import { kz, pct, STAGE_LABEL, SOURCES } from './format'
import * as M from './metrics'

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

function parsePeriod(q: string): M.Period {
  if (/\bhoje\b/.test(q)) return M.periods.today()
  if (/\bontem\b/.test(q)) return M.periods.yesterday()
  if (/semana/.test(q)) return M.periods.week()
  if (/mes passado|ultimo mes/.test(q)) return M.periods.month(-1)
  const n = new Date()
  for (let i = 0; i < 12; i++) if (q.includes(norm(MONTHS[i]))) {
    let off = i - n.getMonth(); if (off > 0) off -= 12
    return M.periods.month(off)
  }
  return M.periods.month(0)
}

export async function localAnswer(question: string, db: DataSource, clinicId: string, role?: Role): Promise<string> {
  const q = norm(question)
  if (/diagnost|prescre|receit(ar|a medica)|medicament|dose|sintoma|tratar (a|o) |o que (eu )?tenho|doenca|exame/.test(q))
    return 'Não posso fazer diagnósticos, sugerir tratamentos ou prescrever medicação. Essas decisões cabem a um profissional de saúde da clínica. Posso ajudar com agenda, pacientes, vendas e finanças.'
  const p = parsePeriod(q)
  const eq = { clinic_id: clinicId }
  const fin = can(role, 'dashboard.finance')
  const needFin = 'O seu perfil não tem acesso a informação financeira. Peça ao proprietário ou ao financeiro.'

  if (/fatur|receita|recebe|ganh|entrou|vend(emos|as) (em|no)/.test(q) && !/servic|tratament|procediment/.test(q)) {
    if (!fin) return needFin
    const [pay, tx] = await Promise.all([db.list<Payment>('payments', { eq }), db.list<Transaction>('transactions', { eq })])
    const r = M.revenue(pay, tx, p), prev = p.label === 'hoje' ? null : M.revenue(pay, tx, M.periods.month(-1))
    let s = `Receita recebida (${p.label}): **${kz(r)}**.`
    if (/mes|novembro|dezembro|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro/.test(q) && prev !== null && p.label !== M.periods.month(-1).label) s += ` No mês anterior foram ${kz(prev)}.`
    s += ` Há ainda ${kz(M.outstanding(tx))} por receber de pacientes.`
    return s
  }
  if (/despesa|gast|custo|lucro|resultado|margem/.test(q)) {
    if (!fin) return needFin
    const [pay, tx] = await Promise.all([db.list<Payment>('payments', { eq }), db.list<Transaction>('transactions', { eq })])
    const r = M.revenue(pay, tx, p), d = M.revenue(pay, tx, p, 'despesa')
    return `Período: ${p.label}.\n• Receita: ${kz(r)}\n• Despesas pagas: ${kz(d)}\n• Resultado operacional: **${kz(r - d)}**${r ? ` (margem ${pct(((r - d) / r) * 100)})` : ''}\n• Despesas por pagar: ${kz(M.outstanding(tx, 'despesa'))}`
  }
  if (/servic|tratament|procediment/.test(q) && /receita|fatur|mais|top|rend/.test(q)) {
    if (!fin) return needFin
    const [pay, tx, sv, qi] = await Promise.all([db.list<Payment>('payments', { eq }), db.list<Transaction>('transactions', { eq }), db.list<Service>('services', { eq }), db.list<QuoteItem>('quote_items', { eq })])
    const top = M.revenueByService(pay, tx, sv, qi, p).slice(0, 5)
    if (!top.length) return `Não há receita registada (${p.label}).`
    return `Serviços com mais receita (${p.label}):\n` + top.map((t, i) => `${i + 1}. ${t.name} — ${kz(t.value)}`).join('\n')
  }
  if (/orcament/.test(q)) {
    const [qs, qi, pats] = await Promise.all([db.list<Quote>('quotes', { eq }), db.list<QuoteItem>('quote_items', { eq }), db.list<Patient>('patients', { eq })])
    const pend = M.pendingQuotes(qs)
    const total = pend.reduce((s, x) => s + M.quoteTotal(x, qi).total, 0)
    const list = pend.sort((a, b) => M.quoteTotal(b, qi).total - M.quoteTotal(a, qi).total).slice(0, 6)
      .map((x) => `• #${x.number} — ${pats.find((pp) => pp.id === x.patient_id)?.name ?? 'Paciente'} — ${kz(M.quoteTotal(x, qi).total)} (${x.status})`).join('\n')
    return `Há **${pend.length} orçamentos pendentes**, somando ${kz(total)}.\nMaiores valores:\n${list}`
  }
  if (/falt|nao compareceu|no.?show/.test(q)) {
    const [ap, pats, prof] = await Promise.all([db.list<Appointment>('appointments', { eq }), db.list<Patient>('patients', { eq }), db.list<Professional>('professionals', { eq })])
    const nowIso = new Date().toISOString(); const ns = M.noShows(ap, p), all = ap.filter((a) => M.inP(a.starts_at, p) && a.starts_at <= nowIso && a.status !== 'cancelada').length
    const last = ns.slice(-5).map((a) => `• ${new Date(a.starts_at).toLocaleDateString('pt-PT')} — ${pats.find((x) => x.id === a.patient_id)?.name} (${prof.find((x) => x.id === a.professional_id)?.name})`).join('\n')
    return `Faltas (${p.label}): **${ns.length}** em ${all} consultas (${pct(all ? (ns.length / all) * 100 : 0)}).${last ? '\nMais recentes:\n' + last : ''}`
  }
  if (/lead|contact|oportunidad|convers|funil/.test(q)) {
    if (!can(role, 'crm.view')) return 'O seu perfil não tem acesso ao CRM comercial.'
    const leads = await db.list<Lead>('leads', { eq })
    const c = M.conversion(leads, p)
    const by: Record<string, number> = {}; leads.filter((l) => M.inP(l.created_at, p)).forEach((l) => (by[l.source] = (by[l.source] ?? 0) + 1))
    const open: Record<string, number> = {}; leads.filter((l) => !['vendido', 'perdido'].includes(l.stage)).forEach((l) => (open[l.stage] = (open[l.stage] ?? 0) + 1))
    return `Leads recebidos (${p.label}): **${c.total}**, dos quais ${c.sold} vendidos (conversão ${pct(c.rate)}).\nPor origem: ${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${SOURCES[k] ?? k} ${v}`).join(', ') || '—'}.\nFunil aberto: ${Object.entries(open).map(([k, v]) => `${STAGE_LABEL[k as keyof typeof STAGE_LABEL]} ${v}`).join(', ')}.`
  }
  if (/consulta|agenda|atendiment|marcad/.test(q)) {
    const target = /amanha/.test(q) ? (() => { const d = new Date(); d.setDate(d.getDate() + 1); return { from: new Date(d.setHours(0, 0, 0, 0)), to: new Date(d.setHours(23, 59, 59)), label: 'amanhã' } })() : p
    const ap = await db.list<Appointment>('appointments', { eq })
    const list = M.apptsIn(ap, target)
    const conf = list.filter((a) => a.status === 'confirmada').length
    return `Consultas (${target.label}): **${list.length}** marcadas, ${conf} confirmadas, ${M.attended(ap, target).length} atendidas e ${M.noShows(ap, target).length} faltas.`
  }
  if (/paciente|aniversar/.test(q)) {
    const pats = await db.list<Patient>('patients', { eq })
    const m = new Date().getMonth()
    const bday = pats.filter((x) => x.birth_date && new Date(x.birth_date).getMonth() === m)
    return `A clínica tem **${pats.filter((x) => x.status === 'ativo').length} pacientes ativos** (${pats.length} no total). Aniversariantes este mês: ${bday.length}${bday.length ? ' — ' + bday.slice(0, 5).map((x) => x.name).join(', ') : ''}.`
  }
  return 'Ainda não sei responder a isso no modo demonstração. Experimente: "Quanto faturámos este mês?", "Quantos leads recebemos?", "Quais orçamentos estão pendentes?", "Quantos pacientes faltaram?" ou "Quais serviços geraram mais receita?".'
}
