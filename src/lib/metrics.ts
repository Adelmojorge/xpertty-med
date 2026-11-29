import type { Appointment, Lead, Payment, Quote, QuoteItem, Service, Transaction } from './types'
import { isoDate } from './format'

export type Period = { from: Date; to: Date; label: string }
const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
const endOfDay = (d: Date) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x }

export const periods = {
  today: (): Period => ({ from: startOfDay(new Date()), to: endOfDay(new Date()), label: 'hoje' }),
  yesterday: (): Period => { const d = new Date(); d.setDate(d.getDate() - 1); return { from: startOfDay(d), to: endOfDay(d), label: 'ontem' } },
  week: (): Period => { const d = startOfDay(new Date()); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return { from: d, to: endOfDay(new Date()), label: 'esta semana' } },
  month: (offset = 0): Period => {
    const n = new Date(); const from = new Date(n.getFullYear(), n.getMonth() + offset, 1)
    const to = offset === 0 ? endOfDay(n) : endOfDay(new Date(n.getFullYear(), n.getMonth() + offset + 1, 0))
    return { from, to, label: from.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' }) }
  },
}
export const inP = (iso: string | null | undefined, p: Period) => { if (!iso) return false; const t = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).getTime(); return t >= p.from.getTime() && t <= p.to.getTime() }

export function revenue(payments: Payment[], txs: Transaction[], p: Period, kind: 'receita' | 'despesa' = 'receita') {
  const ids = new Set(txs.filter((t) => t.kind === kind).map((t) => t.id))
  return payments.filter((x) => ids.has(x.transaction_id) && inP(x.paid_at, p)).reduce((s, x) => s + Number(x.amount), 0)
}
export const outstanding = (txs: Transaction[], kind: 'receita' | 'despesa' = 'receita') =>
  txs.filter((t) => t.kind === kind && (t.status === 'pendente' || t.status === 'parcial')).reduce((s, t) => s + (t.amount - t.paid_amount), 0)

export function quoteTotal(q: Quote, items: QuoteItem[]) {
  const sub = items.filter((i) => i.quote_id === q.id).reduce((s, i) => s + i.quantity * i.unit_price, 0)
  return { subtotal: sub, total: sub - Number(q.discount_amount || 0) }
}
export const pendingQuotes = (qs: Quote[]) => qs.filter((q) => q.status === 'rascunho' || q.status === 'enviado')

export function conversion(leads: Lead[], p: Period) {
  const inPeriod = leads.filter((l) => inP(l.created_at, p))
  const sold = inPeriod.filter((l) => l.stage === 'vendido').length
  return { total: inPeriod.length, sold, rate: inPeriod.length ? (sold / inPeriod.length) * 100 : 0 }
}
export const apptsIn = (a: Appointment[], p: Period) => a.filter((x) => inP(x.starts_at, p) && x.status !== 'cancelada')
export const attended = (a: Appointment[], p: Period) => a.filter((x) => inP(x.starts_at, p) && (x.status === 'concluida' || x.status === 'compareceu'))
export const noShows = (a: Appointment[], p: Period) => a.filter((x) => inP(x.starts_at, p) && x.status === 'faltou')

export function revenueByService(payments: Payment[], txs: Transaction[], services: Service[], quoteItems: QuoteItem[], p: Period) {
  const agg = new Map<string, number>()
  const txMap = new Map(txs.map((t) => [t.id, t]))
  for (const pay of payments) {
    const t = txMap.get(pay.transaction_id)
    if (!t || t.kind !== 'receita' || !inP(pay.paid_at, p)) continue
    if (t.service_id) { const n = services.find((s) => s.id === t.service_id)?.name ?? 'Outros'; agg.set(n, (agg.get(n) ?? 0) + Number(pay.amount)); continue }
    if (t.quote_id) {
      const its = quoteItems.filter((i) => i.quote_id === t.quote_id); const sub = its.reduce((s, i) => s + i.quantity * i.unit_price, 0) || 1
      for (const i of its) { const n = services.find((s) => s.id === i.service_id)?.name ?? i.description; agg.set(n, (agg.get(n) ?? 0) + (Number(pay.amount) * i.quantity * i.unit_price) / sub) }
      continue
    }
    agg.set('Outros', (agg.get('Outros') ?? 0) + Number(pay.amount))
  }
  return [...agg.entries()].map(([name, value]) => ({ name, value: Math.round(value) })).sort((a, b) => b.value - a.value)
}

export function dailySeries(payments: Payment[], txs: Transaction[], days: number) {
  const rec = new Set(txs.filter((t) => t.kind === 'receita').map((t) => t.id))
  const des = new Set(txs.filter((t) => t.kind === 'despesa').map((t) => t.id))
  const out: { d: string; label: string; receita: number; despesa: number }[] = []
  const map = new Map<string, { receita: number; despesa: number }>()
  for (const p of payments) {
    const k = isoDate(new Date(p.paid_at)); const e = map.get(k) ?? { receita: 0, despesa: 0 }
    if (rec.has(p.transaction_id)) e.receita += Number(p.amount); else if (des.has(p.transaction_id)) e.despesa += Number(p.amount)
    map.set(k, e)
  }
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i); const k = isoDate(d)
    out.push({ d: k, label: d.toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' }), ...(map.get(k) ?? { receita: 0, despesa: 0 }) })
  }
  return out
}

export function monthlySeries(payments: Payment[], txs: Transaction[], months: number) {
  const kind = new Map(txs.map((t) => [t.id, t.kind]))
  const out = []
  for (let i = months - 1; i >= 0; i--) {
    const p = periods.month(-i)
    let receita = 0, despesa = 0
    for (const x of payments) if (inP(x.paid_at, p)) { if (kind.get(x.transaction_id) === 'receita') receita += Number(x.amount); else if (kind.get(x.transaction_id) === 'despesa') despesa += Number(x.amount) }
    out.push({ label: p.from.toLocaleDateString('pt-PT', { month: 'short' }).replace('.', ''), receita, despesa, resultado: receita - despesa })
  }
  return out
}
