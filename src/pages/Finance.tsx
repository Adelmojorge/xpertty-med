import { useMemo, useState, type FormEvent } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, Download, HandCoins, Plus, Printer, Scale, Wallet } from 'lucide-react'
import { db } from '../data/source'
import { useClinic } from '../hooks/useAuth'
import { useLoad } from '../hooks/useLoad'
import type { Category, Patient, Payment, PayMethod, Transaction, TxnKind } from '../lib/types'
import { dbError, fmtDate, kz, kzShort, PAY, pct, TXS } from '../lib/format'
import * as M from '../lib/metrics'
import { Badge, Button, Card, CardHeader, Empty, ErrorBox, Field, Input, Modal, NoAccess, PageHeader, Select, Spinner, Stat, Tabs, cx, useToast } from '../components/ui'

type D = { txs: Transaction[]; pays: Payment[]; cats: Category[]; patients: Patient[] }
const monthPeriod = (ym: string): M.Period => { const [y, m] = ym.split('-').map(Number); return { from: new Date(y, m - 1, 1), to: new Date(y, m, 0, 23, 59, 59), label: new Date(y, m - 1, 1).toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' }) } }

export default function Finance() {
  const { cid, can } = useClinic()
  const [tab, setTab] = useState<'geral' | 'lancamentos' | 'relatorio'>('geral')
  const [ym, setYm] = useState(() => new Date().toISOString().slice(0, 7))
  const [kind, setKind] = useState<'' | TxnKind>(''), [status, setStatus] = useState('abertos')
  const [creating, setCreating] = useState<TxnKind | null>(null), [paying, setPaying] = useState<Transaction | null>(null)
  const { data, loading, error, reload } = useLoad<D>(async () => {
    const eq = { clinic_id: cid }
    const [txs, pays, cats, patients] = await Promise.all([db.list<Transaction>('transactions', { eq, order: ['due_date', 'desc'] }), db.list<Payment>('payments', { eq }), db.list<Category>('financial_categories', { eq }), db.list<Patient>('patients', { eq })])
    return { txs, pays, cats, patients }
  }, [cid])
  const P = monthPeriod(ym)
  const list = useMemo(() => (data?.txs ?? []).filter((t) => (!kind || t.kind === kind) && (status === 'todos' ? M.inP(t.due_date, P) : status === 'abertos' ? ['pendente', 'parcial'].includes(t.status) : t.status === status && M.inP(t.due_date, P))), [data, kind, status, ym])

  if (!can('finance.view')) return <NoAccess what="Financeiro" />
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? ''} onRetry={reload} />
  const { txs, pays, cats } = data
  const rec = M.revenue(pays, txs, P), des = M.revenue(pays, txs, P, 'despesa'), res = rec - des
  const series = M.monthlySeries(pays, txs, 6)
  const catName = (id?: string | null) => cats.find((c) => c.id === id)?.name ?? 'Sem categoria'
  const byCat = (k: TxnKind) => {
    const kmap = new Map(txs.filter((t) => t.kind === k).map((t) => [t.id, t]))
    const agg = new Map<string, number>()
    for (const p of pays) { const t = kmap.get(p.transaction_id); if (t && M.inP(p.paid_at, P)) agg.set(catName(t.category_id), (agg.get(catName(t.category_id)) ?? 0) + Number(p.amount)) }
    return [...agg.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  }
  const byMethod = (() => { const rk = new Set(txs.filter((t) => t.kind === 'receita').map((t) => t.id)); const agg: Record<string, number> = {}; pays.filter((p) => rk.has(p.transaction_id) && M.inP(p.paid_at, P)).forEach((p) => (agg[p.method] = (agg[p.method] ?? 0) + Number(p.amount))); return Object.entries(agg).map(([k, v]) => ({ name: PAY[k as PayMethod], value: v })).sort((a, b) => b.value - a.value) })()
  const overdue = txs.filter((t) => t.kind === 'receita' && ['pendente', 'parcial'].includes(t.status) && t.due_date < new Date().toISOString().slice(0, 10))
  const exportCsv = () => {
    const rows = [['Data', 'Tipo', 'Categoria', 'Descrição', 'Valor (Kz)', 'Pago (Kz)', 'Estado'], ...txs.filter((t) => M.inP(t.due_date, P)).map((t) => [t.due_date, t.kind, catName(t.category_id), t.description, t.amount, t.paid_amount, t.status])]
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = `financeiro-${ym}.csv`; a.click()
  }

  return (
    <div>
      <PageHeader title="Financeiro" subtitle="Receitas, despesas e resultado operacional em Kwanza."
        actions={<>
          {can('finance.edit') && <Button variant="outline" onClick={() => setCreating('despesa')}><ArrowDownRight className="h-4 w-4 text-rose-600" />Despesa</Button>}
          {can('finance.charge') && <Button onClick={() => setCreating('receita')}><Plus className="h-4 w-4" />Receita</Button>}
        </>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs value={tab} onChange={setTab} items={[{ id: 'geral', label: 'Visão geral' }, { id: 'lancamentos', label: 'Lançamentos' }, { id: 'relatorio', label: 'Relatório mensal' }]} />
        <div className="w-44"><Input type="month" value={ym} onChange={(e) => e.target.value && setYm(e.target.value)} /></div>
      </div>

      {tab === 'geral' && <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Receita recebida" value={kz(rec)} icon={<ArrowUpRight className="h-4 w-4" />} tone="go" sub={P.label} />
          <Stat label="Despesas pagas" value={kz(des)} icon={<ArrowDownRight className="h-4 w-4" />} tone="rose" />
          <Stat label="Resultado operacional" value={<span className={res >= 0 ? 'text-go-700' : 'text-rose-600'}>{kz(res)}</span>} sub={rec ? `Margem ${pct((res / rec) * 100)}` : undefined} icon={<Scale className="h-4 w-4" />} />
          <Stat label="A receber" value={kz(M.outstanding(txs))} sub={`${overdue.length} em atraso`} icon={<HandCoins className="h-4 w-4" />} tone="amber" />
          <Stat label="A pagar" value={kz(M.outstanding(txs, 'despesa'))} icon={<Wallet className="h-4 w-4" />} tone="ink" />
        </div>
        <div className="mt-6 grid gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2"><CardHeader title="Evolução — últimos 6 meses" subtitle="Receita, despesa e resultado operacional" />
            <div className="h-72 p-4"><ResponsiveContainer><ComposedChart data={series} margin={{ left: 8, right: 8, top: 8 }}>
              <CartesianGrid stroke="#EEF2F7" vertical={false} /><XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={(v) => kzShort(v).replace(' Kz', '')} tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} width={56} />
              <Tooltip formatter={(v: any, n: any) => [kz(v), n]} contentStyle={{ borderRadius: 10, fontSize: 12 }} cursor={{ fill: '#F8FAFC' }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="receita" name="Receita" fill="#0033CC" radius={[4, 4, 0, 0]} barSize={18} />
              <Bar dataKey="despesa" name="Despesa" fill="#FDA4AF" radius={[4, 4, 0, 0]} barSize={18} />
              <Line dataKey="resultado" name="Resultado" stroke="#00A800" strokeWidth={2.5} dot={{ r: 3 }} />
            </ComposedChart></ResponsiveContainer></div>
          </Card>
          <Card><CardHeader title="Recebimentos por método" subtitle={P.label} />
            {byMethod.length === 0 ? <Empty title="Sem recebimentos" /> : <div className="space-y-3 p-5">{byMethod.map((m) => (
              <div key={m.name}><div className="mb-1 flex justify-between text-xs"><span className="font-semibold">{m.name}</span><span className="tabular-nums text-ink-500">{kz(m.value)}</span></div><div className="h-2 rounded-full bg-ink-100"><div className="h-full rounded-full bg-navy" style={{ width: `${(m.value / byMethod[0].value) * 100}%` }} /></div></div>))}</div>}
          </Card>
          <Card className="xl:col-span-3"><CardHeader title="Despesas por categoria" subtitle={P.label} />
            {byCat('despesa').length === 0 ? <Empty title="Sem despesas pagas neste mês" /> : <div className="h-60 p-4"><ResponsiveContainer><BarChart data={byCat('despesa')} margin={{ left: 8 }}>
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} tickLine={false} axisLine={false} /><YAxis tickFormatter={(v) => kzShort(v).replace(' Kz', '')} tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} width={56} />
              <Tooltip formatter={(v: any) => kz(v)} contentStyle={{ borderRadius: 10, fontSize: 12 }} cursor={{ fill: '#F8FAFC' }} /><Bar dataKey="value" fill="#E11D48" radius={[4, 4, 0, 0]} barSize={28} />
            </BarChart></ResponsiveContainer></div>}
          </Card>
        </div>
      </>}

      {tab === 'lancamentos' && (
        <Card className="overflow-x-auto">
          <div className="flex flex-wrap gap-2 border-b border-ink-100 p-3">
            <Select value={kind} onChange={(e) => setKind(e.target.value as any)} className="w-40"><option value="">Receitas e despesas</option><option value="receita">Receitas</option><option value="despesa">Despesas</option></Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-52"><option value="abertos">Em aberto (todas as datas)</option><option value="todos">Todos do mês</option><option value="pago">Pagos do mês</option><option value="parcial">Parciais do mês</option><option value="pendente">Pendentes do mês</option></Select>
          </div>
          {list.length === 0 ? <Empty title="Sem lançamentos" /> : (
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-ink-50 text-left text-xs text-ink-500"><tr>{['Vencimento', 'Descrição', 'Categoria', 'Valor', 'Pago', 'Em falta', 'Estado', ''].map((h) => <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-ink-100">{list.slice(0, 300).map((t) => (
                <tr key={t.id} className="hover:bg-ink-50">
                  <td className={cx('px-4 py-2.5', ['pendente', 'parcial'].includes(t.status) && t.due_date < new Date().toISOString().slice(0, 10) ? 'font-semibold text-rose-600' : 'text-ink-500')}>{fmtDate(t.due_date)}</td>
                  <td className="max-w-xs truncate px-4 py-2.5"><span className={cx('mr-2 inline-block h-2 w-2 rounded-full', t.kind === 'receita' ? 'bg-go' : 'bg-rose-500')} />{t.description}</td>
                  <td className="px-4 py-2.5 text-ink-700">{catName(t.category_id)}</td>
                  <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{kz(t.amount)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-ink-700">{kz(t.paid_amount)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{kz(t.amount - t.paid_amount)}</td>
                  <td className="px-4 py-2.5"><Badge className={TXS[t.status].cls}>{TXS[t.status].label}</Badge></td>
                  <td className="px-4 py-2.5 text-right">{['pendente', 'parcial'].includes(t.status) && (t.kind === 'receita' ? can('finance.charge') : can('finance.edit')) && <Button size="sm" variant="outline" onClick={() => setPaying(t)}>{t.kind === 'receita' ? 'Receber' : 'Pagar'}</Button>}</td>
                </tr>))}</tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'relatorio' && (
        <Card>
          <CardHeader title={`Relatório mensal — ${P.label}`} subtitle="Regime de caixa (valores efetivamente recebidos e pagos)" action={<div className="flex gap-2"><Button size="sm" variant="outline" onClick={exportCsv}><Download className="h-3.5 w-3.5" />CSV</Button><Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" />Imprimir</Button></div>} />
          <div className="grid gap-6 p-5 md:grid-cols-2">
            {(['receita', 'despesa'] as TxnKind[]).map((k) => (
              <div key={k}><p className="mb-2 text-xs font-bold uppercase text-ink-500">{k === 'receita' ? 'Receitas' : 'Despesas'}</p>
                <table className="w-full text-sm"><tbody className="divide-y divide-ink-100">{byCat(k).map((c) => <tr key={c.name}><td className="py-2">{c.name}</td><td className="py-2 text-right tabular-nums">{kz(c.value)}</td></tr>)}</tbody>
                  <tfoot><tr className="border-t-2 border-ink-900 font-bold"><td className="py-2">Total</td><td className="py-2 text-right tabular-nums">{kz(k === 'receita' ? rec : des)}</td></tr></tfoot></table>
              </div>))}
          </div>
          <div className="mx-5 mb-5 flex items-center justify-between rounded-xl bg-navy-950 px-5 py-4 text-white"><span className="font-semibold">Resultado operacional</span><span className={cx('text-xl font-extrabold tabular-nums', res >= 0 ? 'text-go' : 'text-rose-300')}>{kz(res)}</span></div>
        </Card>
      )}

      {creating && <TxForm kind={creating} data={data} cid={cid} onClose={() => setCreating(null)} onSaved={() => { setCreating(null); reload(true) }} />}
      {paying && <PayForm tx={paying} cid={cid} onClose={() => setPaying(null)} onSaved={() => { setPaying(null); reload(true) }} />}
    </div>
  )
}

function TxForm({ kind, data, cid, onClose, onSaved }: { kind: TxnKind; data: D; cid: string; onClose(): void; onSaved(): void }) {
  const toast = useToast()
  const [f, setF] = useState({ category_id: data.cats.find((c) => c.kind === kind)?.id ?? '', description: '', amount: '', due_date: new Date().toISOString().slice(0, 10), patient_id: '', paidNow: kind === 'receita', paidAmount: '', method: 'multicaixa_express' as PayMethod })
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    const amount = Number(f.amount), paid = f.paidAmount === '' ? amount : Number(f.paidAmount)
    if (!f.description.trim()) return setErr('Indique a descrição.')
    if (!(amount > 0)) return setErr('O valor deve ser maior que zero.')
    if (f.paidNow && (paid <= 0 || paid > amount)) return setErr('O valor pago deve estar entre 1 Kz e o total.')
    setBusy(true)
    try {
      const t = await db.insert<Transaction>('transactions', { clinic_id: cid, kind, category_id: f.category_id || null, description: f.description.trim(), amount, due_date: f.due_date, patient_id: f.patient_id || null })
      if (f.paidNow) await db.insert('payments', { clinic_id: cid, transaction_id: t.id, amount: paid, method: f.method })
      toast('ok', kind === 'receita' ? 'Receita registada' : 'Despesa registada'); onSaved()
    } catch (x) { setErr(dbError(x)) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={kind === 'receita' ? 'Registar receita' : 'Registar despesa'} footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={busy} onClick={submit}>Guardar</Button></>}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Descrição *" className="sm:col-span-2"><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} autoFocus /></Field>
        <Field label="Categoria"><Select value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>{data.cats.filter((c) => c.kind === kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="Valor total (Kz) *"><Input type="number" min={1} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="Vencimento"><Input type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
        {kind === 'receita' && <Field label="Paciente"><Select value={f.patient_id} onChange={(e) => setF({ ...f, patient_id: e.target.value })}><option value="">—</option>{data.patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>}
        <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2"><input type="checkbox" className="accent-navy" checked={f.paidNow} onChange={(e) => setF({ ...f, paidNow: e.target.checked })} />{kind === 'receita' ? 'Já recebido (total ou parcial)' : 'Já pago'}</label>
        {f.paidNow && <>
          <Field label="Valor pago agora (Kz)" hint="Deixe vazio para o valor total. Um valor menor fica como pagamento parcial."><Input type="number" min={1} value={f.paidAmount} onChange={(e) => setF({ ...f, paidAmount: e.target.value })} placeholder={f.amount || '0'} /></Field>
          <Field label="Método"><Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value as PayMethod })}>{Object.entries(PAY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        </>}
        {err && <div className="sm:col-span-2"><ErrorBox message={err} /></div>}
      </form>
    </Modal>
  )
}

export function PayForm({ tx, cid, onClose, onSaved }: { tx: Transaction; cid: string; onClose(): void; onSaved(): void }) {
  const toast = useToast()
  const left = tx.amount - tx.paid_amount
  const [amount, setAmount] = useState(String(left)), [method, setMethod] = useState<PayMethod>(tx.kind === 'receita' ? 'multicaixa_express' : 'transferencia'), [date, setDate] = useState(new Date().toISOString().slice(0, 10)), [ref, setRef] = useState('')
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null)
  const submit = async () => {
    const v = Number(amount); setErr(null)
    if (!(v > 0) || v > left) return setErr(`Indique um valor entre 1 Kz e ${kz(left)}.`)
    setBusy(true)
    try { await db.insert('payments', { clinic_id: cid, transaction_id: tx.id, amount: v, method, paid_at: new Date(date + 'T12:00:00').toISOString(), reference: ref || null }); toast('ok', v < left ? 'Pagamento parcial registado' : 'Pagamento registado'); onSaved() }
    catch (x) { setErr(dbError(x)) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={tx.kind === 'receita' ? 'Registar recebimento' : 'Registar pagamento'} footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={busy} onClick={submit}>Confirmar</Button></>}>
      <div className="mb-4 rounded-lg bg-ink-50 p-3 text-sm"><p className="font-semibold">{tx.description}</p><p className="text-ink-500">Total {kz(tx.amount)} · Pago {kz(tx.paid_amount)} · <b className="text-ink-900">Em falta {kz(left)}</b></p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Valor (Kz)" hint="Pode registar um valor parcial."><Input type="number" min={1} max={left} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Método"><Select value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>{Object.entries(PAY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Data"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Referência"><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Nº talão / transferência" /></Field>
        {err && <div className="sm:col-span-2"><ErrorBox message={err} /></div>}
      </div>
    </Modal>
  )
}
