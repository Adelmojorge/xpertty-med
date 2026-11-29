import { useMemo, useState } from 'react'
import { Check, Plus, Printer, Send, ShieldAlert, Trash2, X } from 'lucide-react'
import { db } from '../data/source'
import { useClinic } from '../hooks/useAuth'
import { useLoad } from '../hooks/useLoad'
import type { Lead, Patient, Professional, Quote, QuoteItem, QuoteStatus, Service, Transaction } from '../lib/types'
import { dbError, fmtDate, kz, pct, QS, TXS } from '../lib/format'
import { quoteTotal, inP, periods } from '../lib/metrics'
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, NoAccess, PageHeader, Select, Spinner, Stat, Tabs, Textarea, useToast } from '../components/ui'
import { PayForm } from './Finance'

type D = { quotes: Quote[]; items: QuoteItem[]; patients: Patient[]; profs: Professional[]; services: Service[]; leads: Lead[]; txs: Transaction[] }

export default function Quotes() {
  const { cid, can } = useClinic()
  const [filter, setFilter] = useState<'pendentes' | 'aprovado' | 'todos'>('pendentes')
  const [editing, setEditing] = useState<Quote | 'new' | null>(null), [open, setOpen] = useState<Quote | null>(null)
  const { data, loading, error, reload } = useLoad<D>(async () => {
    const eq = { clinic_id: cid }
    const [quotes, items, patients, profs, services, leads, txs] = await Promise.all([
      db.list<Quote>('quotes', { eq, order: ['created_at', 'desc'] }), db.list<QuoteItem>('quote_items', { eq }), db.list<Patient>('patients', { eq, order: ['name', 'asc'] }),
      db.list<Professional>('professionals', { eq }), db.list<Service>('services', { eq: { ...eq, active: true } }),
      can('crm.view') ? db.list<Lead>('leads', { eq }) : Promise.resolve([]), can('finance.view') ? db.list<Transaction>('transactions', { eq }) : Promise.resolve([]),
    ])
    return { quotes, items, patients, profs, services, leads, txs }
  }, [cid])
  const rows = useMemo(() => (data?.quotes ?? []).filter((q) => filter === 'todos' || (filter === 'pendentes' ? ['rascunho', 'enviado'].includes(q.status) : q.status === filter)), [data, filter])

  if (!can('quotes.view')) return <NoAccess what="orçamentos" />
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? ''} onRetry={reload} />
  const pend = data.quotes.filter((q) => ['rascunho', 'enviado'].includes(q.status))
  const decided = data.quotes.filter((q) => ['aprovado', 'recusado', 'expirado'].includes(q.status))
  const approvedMonth = data.quotes.filter((q) => q.status === 'aprovado' && inP(q.decided_at, periods.month(0)))
  const stale = pend.filter((q) => q.sent_at && Date.now() - new Date(q.sent_at).getTime() > 3 * 86400000)
  const pn = (id: string) => data.patients.find((p) => p.id === id)?.name ?? '—'

  return (
    <div>
      <PageHeader title="Orçamentos" subtitle="Propostas de tratamento com descontos controlados e acompanhamento até ao pagamento."
        actions={can('quotes.edit') && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" />Novo orçamento</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pendentes" value={pend.length} sub={kz(pend.reduce((s, q) => s + quoteTotal(q, data.items).total, 0))} tone="amber" />
        <Stat label="Parados há +3 dias" value={stale.length} sub="Precisam de follow-up" tone={stale.length ? 'rose' : 'ink'} />
        <Stat label="Aprovados no mês" value={approvedMonth.length} sub={kz(approvedMonth.reduce((s, q) => s + quoteTotal(q, data.items).total, 0))} tone="go" />
        <Stat label="Taxa de aprovação" value={pct(decided.length ? (data.quotes.filter((q) => q.status === 'aprovado').length / decided.length) * 100 : 0)} sub="dos orçamentos decididos" />
      </div>
      <div className="mb-3"><Tabs value={filter} onChange={setFilter} items={[{ id: 'pendentes', label: 'Pendentes' }, { id: 'aprovado', label: 'Aprovados' }, { id: 'todos', label: 'Todos' }]} /></div>
      <Card className="overflow-x-auto">
        {rows.length === 0 ? <Empty title="Sem orçamentos" /> : (
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-ink-50 text-left text-xs text-ink-500"><tr>{['Nº', 'Paciente', 'Profissional', 'Criado', 'Validade', 'Desconto', 'Total', 'Estado'].map((h) => <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-ink-100">{rows.map((q) => { const t = quoteTotal(q, data.items); return (
              <tr key={q.id} onClick={() => setOpen(q)} className="cursor-pointer hover:bg-ink-50">
                <td className="px-4 py-2.5 font-bold text-navy">#{q.number}</td><td className="px-4 py-2.5 font-semibold">{pn(q.patient_id)}</td>
                <td className="px-4 py-2.5 text-ink-700">{data.profs.find((p) => p.id === q.professional_id)?.name ?? '—'}</td>
                <td className="px-4 py-2.5 text-ink-500">{fmtDate(q.created_at)}</td><td className="px-4 py-2.5 text-ink-500">{fmtDate(q.valid_until)}</td>
                <td className="px-4 py-2.5 tabular-nums">{q.discount_amount ? kz(q.discount_amount) : '—'}</td>
                <td className="px-4 py-2.5 text-right font-bold tabular-nums">{kz(t.total)}</td>
                <td className="px-4 py-2.5"><Badge className={QS[q.status].cls}>{QS[q.status].label}</Badge>{stale.includes(q) && <Badge className="ml-1 bg-rose-50 text-rose-700">follow-up</Badge>}</td>
              </tr>) })}</tbody>
          </table>
        )}
      </Card>
      {editing && <QuoteForm quote={editing === 'new' ? null : editing} data={data} cid={cid} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setOpen(null); reload(true) }} />}
      {open && <QuoteDetail q={open} data={data} cid={cid} onClose={() => setOpen(null)} onEdit={() => { setEditing(open); setOpen(null) }} onChanged={() => { setOpen(null); reload(true) }} />}
    </div>
  )
}

type Line = { service_id: string; description: string; quantity: number; unit_price: number }
function QuoteForm({ quote, data, cid, onClose, onSaved }: { quote: Quote | null; data: D; cid: string; onClose(): void; onSaved(): void }) {
  const { can, clinic } = useClinic(); const toast = useToast()
  const [f, setF] = useState({ patient_id: quote?.patient_id ?? '', professional_id: quote?.professional_id ?? '', lead_id: quote?.lead_id ?? '', valid_until: quote?.valid_until ?? new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10), notes: quote?.notes ?? '', discount: String(quote?.discount_amount ?? ''), discount_reason: quote?.discount_reason ?? '' })
  const [lines, setLines] = useState<Line[]>(quote ? data.items.filter((i) => i.quote_id === quote.id).map(({ service_id, description, quantity, unit_price }) => ({ service_id: service_id ?? '', description, quantity, unit_price })) : [{ service_id: '', description: '', quantity: 1, unit_price: 0 }])
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null)
  const sub = lines.reduce((s, l) => s + l.quantity * l.unit_price, 0), disc = Number(f.discount) || 0, discPct = sub ? (disc / sub) * 100 : 0
  const needsAuth = discPct > clinic.max_discount_pct
  const setLine = (i: number, patch: Partial<Line>) => setLines(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)))
  const submit = async () => {
    setErr(null)
    const valid = lines.filter((l) => l.description.trim() && l.quantity > 0)
    if (!f.patient_id) return setErr('Escolha o paciente.')
    if (!valid.length) return setErr('Adicione pelo menos um serviço.')
    if (disc < 0 || disc > sub) return setErr('Desconto inválido.')
    if (disc > 0 && !f.discount_reason.trim()) return setErr('Indique o motivo do desconto.')
    if (needsAuth && !can('quotes.authorize_discount')) return setErr(`Desconto de ${pct(discPct)} acima do limite de ${clinic.max_discount_pct}%. Peça autorização ao proprietário ou administrador.`)
    setBusy(true)
    try {
      const head = { patient_id: f.patient_id, professional_id: f.professional_id || null, lead_id: f.lead_id || null, valid_until: f.valid_until || null, notes: f.notes || null }
      const q = quote ? await db.update<Quote>('quotes', { id: quote.id }, { ...head, discount_amount: 0 }) : await db.insert<Quote>('quotes', { ...head, clinic_id: cid })
      if (quote) await db.remove('quote_items', { quote_id: q.id })
      await db.insertMany('quote_items', valid.map((l) => ({ clinic_id: cid, quote_id: q.id, service_id: l.service_id || null, description: l.description.trim(), quantity: l.quantity, unit_price: l.unit_price })))
      if (disc > 0) await db.update('quotes', { id: q.id }, { discount_amount: disc, discount_reason: f.discount_reason.trim() })
      if (f.lead_id) await db.update('leads', { id: f.lead_id }, { stage: 'orcamento', patient_id: f.patient_id }).catch(() => {})
      toast('ok', `Orçamento #${q.number} guardado`); onSaved()
    } catch (x) { setErr(dbError(x)) } finally { setBusy(false) }
  }
  return (
    <Modal open wide onClose={onClose} title={quote ? `Editar orçamento #${quote.number}` : 'Novo orçamento'} footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={busy} onClick={submit}>Guardar</Button></>}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Paciente *"><Select value={f.patient_id} onChange={(e) => setF({ ...f, patient_id: e.target.value })}><option value="">Escolher…</option>{data.patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <Field label="Profissional"><Select value={f.professional_id} onChange={(e) => setF({ ...f, professional_id: e.target.value })}><option value="">—</option>{data.profs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <Field label="Válido até"><Input type="date" value={f.valid_until} onChange={(e) => setF({ ...f, valid_until: e.target.value })} /></Field>
        {data.leads.length > 0 && <Field label="Lead associado (CRM)" className="sm:col-span-3"><Select value={f.lead_id} onChange={(e) => setF({ ...f, lead_id: e.target.value })}><option value="">—</option>{data.leads.filter((l) => !['vendido', 'perdido'].includes(l.stage)).map((l) => <option key={l.id} value={l.id}>{l.name} · {l.phone}</option>)}</Select></Field>}
      </div>
      <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[560px] text-sm">
        <thead className="text-left text-xs text-ink-500"><tr><th className="pb-2">Serviço</th><th className="w-16 pb-2">Qtd.</th><th className="w-36 pb-2">Preço unit. (Kz)</th><th className="w-32 pb-2 text-right">Subtotal</th><th className="w-8" /></tr></thead>
        <tbody>{lines.map((l, i) => (
          <tr key={i}>
            <td className="py-1 pr-2"><Select value={l.service_id} onChange={(e) => { const s = data.services.find((x) => x.id === e.target.value); setLine(i, { service_id: e.target.value, description: s?.name ?? '', unit_price: s?.price ?? 0 }) }}><option value="">Escolher serviço…</option>{data.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></td>
            <td className="py-1 pr-2"><Input type="number" min={1} value={l.quantity} onChange={(e) => setLine(i, { quantity: Math.max(1, Number(e.target.value)) })} /></td>
            <td className="py-1 pr-2"><Input type="number" min={0} value={l.unit_price} onChange={(e) => setLine(i, { unit_price: Math.max(0, Number(e.target.value)) })} /></td>
            <td className="py-1 text-right font-semibold tabular-nums">{kz(l.quantity * l.unit_price)}</td>
            <td className="py-1 pl-2"><button onClick={() => setLines(lines.filter((_, k) => k !== i))} className="rounded p-1 text-ink-300 hover:bg-rose-50 hover:text-rose-600" aria-label="Remover"><Trash2 className="h-4 w-4" /></button></td>
          </tr>))}</tbody>
      </table></div>
      <Button size="sm" variant="ghost" className="mt-2" onClick={() => setLines([...lines, { service_id: '', description: '', quantity: 1, unit_price: 0 }])}><Plus className="h-3.5 w-3.5" />Adicionar serviço</Button>
      <div className="mt-4 grid gap-4 border-t border-ink-100 pt-4 sm:grid-cols-2">
        <div className="space-y-3">
          <Field label="Desconto (Kz)" hint={`Limite sem autorização: ${clinic.max_discount_pct}%`}><Input type="number" min={0} value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>
          {disc > 0 && <Field label="Motivo do desconto *"><Input value={f.discount_reason} onChange={(e) => setF({ ...f, discount_reason: e.target.value })} /></Field>}
          {needsAuth && <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />{can('quotes.authorize_discount') ? `Desconto de ${pct(discPct)} — ficará registado como autorizado por si.` : `Desconto de ${pct(discPct)} exige autorização de proprietário/administrador.`}</div>}
          <Field label="Observações"><Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={2} /></Field>
        </div>
        <dl className="space-y-2 self-end rounded-xl bg-ink-50 p-4 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{kz(sub)}</dd></div>
          <div className="flex justify-between text-rose-600"><dt>Desconto {disc > 0 && `(${pct(discPct)})`}</dt><dd className="tabular-nums">−{kz(disc)}</dd></div>
          <div className="flex justify-between border-t border-ink-200 pt-2 text-lg font-extrabold"><dt>Total</dt><dd className="tabular-nums text-navy">{kz(sub - disc)}</dd></div>
        </dl>
      </div>
      {err && <div className="mt-4"><ErrorBox message={err} /></div>}
    </Modal>
  )
}

function QuoteDetail({ q, data, cid, onClose, onEdit, onChanged }: { q: Quote; data: D; cid: string; onClose(): void; onEdit(): void; onChanged(): void }) {
  const { can, clinic } = useClinic(); const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null), [paying, setPaying] = useState<Transaction | null>(null)
  const items = data.items.filter((i) => i.quote_id === q.id), t = quoteTotal(q, data.items)
  const tx = data.txs.find((x) => x.quote_id === q.id)
  const patient = data.patients.find((p) => p.id === q.patient_id)
  const act = async (k: string, fn: () => Promise<unknown>, msg: string) => { setBusy(k); try { await fn(); toast('ok', msg); onChanged() } catch (e) { toast('err', dbError(e)) } finally { setBusy(null) } }
  const setStatus = (s: QuoteStatus, extra: Record<string, unknown> = {}) => db.update('quotes', { id: q.id }, { status: s, ...extra })
  const print = () => {
    const w = window.open('', '_blank'); if (!w) return
    w.document.write(`<html><head><title>Orçamento #${q.number}</title><style>body{font-family:Montserrat,Arial,sans-serif;padding:40px;color:#0F172A}h1{color:#0033CC;margin:0}table{width:100%;border-collapse:collapse;margin-top:24px}td,th{padding:8px;border-bottom:1px solid #E2E8F0;text-align:left}.r{text-align:right}.tot{font-size:20px;font-weight:800;color:#0033CC}</style></head><body>
      <h1>${clinic.name}</h1><p>${clinic.address ?? clinic.city ?? ''} · ${clinic.phone ?? ''}${clinic.nif ? ' · NIF ' + clinic.nif : ''}</p><hr/>
      <h2>Orçamento #${q.number}</h2><p><b>Paciente:</b> ${patient?.name ?? ''}<br/><b>Data:</b> ${fmtDate(q.created_at)} · <b>Válido até:</b> ${fmtDate(q.valid_until)}</p>
      <table><tr><th>Serviço</th><th>Qtd.</th><th class="r">Preço</th><th class="r">Subtotal</th></tr>${items.map((i) => `<tr><td>${i.description}</td><td>${i.quantity}</td><td class="r">${kz(i.unit_price)}</td><td class="r">${kz(i.quantity * i.unit_price)}</td></tr>`).join('')}
      <tr><td colspan=3 class="r">Subtotal</td><td class="r">${kz(t.subtotal)}</td></tr>${q.discount_amount ? `<tr><td colspan=3 class="r">Desconto</td><td class="r">−${kz(q.discount_amount)}</td></tr>` : ''}<tr><td colspan=3 class="r tot">Total</td><td class="r tot">${kz(t.total)}</td></tr></table>
      ${q.notes ? `<p>${q.notes}</p>` : ''}<p style="margin-top:40px;font-size:12px;color:#64748B">Documento gerado por Xpertty Med. Não substitui fatura.</p><script>print()</script></body></html>`)
    w.document.close()
  }
  const editable = ['rascunho', 'enviado'].includes(q.status) && can('quotes.edit')
  return (
    <Modal open wide onClose={onClose} title={`Orçamento #${q.number}`} footer={<>
      <Button variant="outline" onClick={print}><Printer className="h-4 w-4" />Imprimir</Button>
      {editable && <Button variant="outline" onClick={onEdit}>Editar</Button>}
      {editable && q.status === 'rascunho' && <Button variant="navy" loading={busy === 's'} onClick={() => act('s', () => setStatus('enviado', { sent_at: new Date().toISOString() }), 'Marcado como enviado')}><Send className="h-4 w-4" />Marcar enviado</Button>}
      {editable && <Button variant="outline" loading={busy === 'r'} onClick={() => act('r', () => setStatus('recusado', { decided_at: new Date().toISOString() }), 'Orçamento recusado')}><X className="h-4 w-4" />Recusado</Button>}
      {editable && <Button loading={busy === 'a'} onClick={() => act('a', () => db.rpc('approve_quote', { _quote: q.id }), 'Aprovado — conta a receber criada no Financeiro')}><Check className="h-4 w-4" />Aprovar</Button>}
    </>}>
      <div className="flex flex-wrap items-center gap-2 text-sm"><Badge className={QS[q.status].cls}>{QS[q.status].label}</Badge><span className="font-bold">{patient?.name}</span><span className="text-ink-500">· criado {fmtDate(q.created_at)} · válido até {fmtDate(q.valid_until)}</span></div>
      <table className="mt-4 w-full text-sm"><thead className="text-left text-xs text-ink-500"><tr><th className="pb-2">Serviço</th><th className="pb-2">Qtd.</th><th className="pb-2 text-right">Preço</th><th className="pb-2 text-right">Subtotal</th></tr></thead>
        <tbody className="divide-y divide-ink-100">{items.map((i) => <tr key={i.id}><td className="py-2">{i.description}</td><td>{i.quantity}</td><td className="text-right tabular-nums">{kz(i.unit_price)}</td><td className="text-right tabular-nums">{kz(i.quantity * i.unit_price)}</td></tr>)}</tbody></table>
      <div className="ml-auto mt-3 max-w-xs space-y-1 text-sm">
        <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{kz(t.subtotal)}</span></div>
        {q.discount_amount > 0 && <div className="flex justify-between text-rose-600"><span>Desconto ({q.discount_reason})</span><span className="tabular-nums">−{kz(q.discount_amount)}</span></div>}
        <div className="flex justify-between text-lg font-extrabold"><span>Total</span><span className="tabular-nums text-navy">{kz(t.total)}</span></div>
        {q.discount_authorized_by && <p className="text-xs text-amber-700">Desconto acima do limite — autorizado.</p>}
      </div>
      {q.status === 'aprovado' && (tx ? (
        <div className="mt-4 flex items-center justify-between rounded-xl bg-ink-50 p-3 text-sm"><div><p className="font-semibold">Pagamento</p><p className="text-ink-500">Pago {kz(tx.paid_amount)} de {kz(tx.amount)}</p></div><div className="flex items-center gap-2"><Badge className={TXS[tx.status].cls}>{TXS[tx.status].label}</Badge>{tx.status !== 'pago' && can('finance.charge') && <Button size="sm" onClick={() => setPaying(tx)}>Registar pagamento</Button>}</div></div>
      ) : <p className="mt-4 text-xs text-ink-500">Pagamentos geridos pelo Financeiro.</p>)}
      {paying && <PayForm tx={paying} cid={cid} onClose={() => setPaying(null)} onSaved={() => { setPaying(null); onChanged() }} />}
    </Modal>
  )
}
