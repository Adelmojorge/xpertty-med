import { Link } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertCircle, CalendarClock, CalendarDays, Cake, CheckCircle2, FileText, Target, TrendingDown, TrendingUp, UserPlus, Users, Wallet } from 'lucide-react'
import { db } from '../data/source'
import { useClinic } from '../hooks/useAuth'
import { useLoad } from '../hooks/useLoad'
import type { Appointment, Lead, Patient, Payment, Professional, Quote, QuoteItem, Service, Transaction } from '../lib/types'
import * as M from '../lib/metrics'
import { APPT, fmtTime, kz, kzShort, pct, STAGES, TEMP } from '../lib/format'
import { Badge, Card, CardHeader, Empty, ErrorBox, PageHeader, Spinner, Stat, cx } from '../components/ui'

export default function Dashboard() {
  const { cid, can, member, clinic } = useClinic()
  const fin = can('dashboard.finance'), crm = can('crm.view')
  const { data, loading, error, reload } = useLoad(async () => {
    const eq = { clinic_id: cid }
    const [appts, patients, profs, services, quotes, qitems, leads, txs, pays] = await Promise.all([
      db.list<Appointment>('appointments', { eq }), db.list<Patient>('patients', { eq }), db.list<Professional>('professionals', { eq }),
      db.list<Service>('services', { eq }), db.list<Quote>('quotes', { eq }), db.list<QuoteItem>('quote_items', { eq }),
      crm ? db.list<Lead>('leads', { eq }) : Promise.resolve([] as Lead[]),
      fin ? db.list<Transaction>('transactions', { eq }) : Promise.resolve([] as Transaction[]),
      fin ? db.list<Payment>('payments', { eq }) : Promise.resolve([] as Payment[]),
    ])
    return { appts, patients, profs, services, quotes, qitems, leads, txs, pays }
  }, [cid])

  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? 'Erro'} onRetry={reload} />
  const { appts, patients, profs, services, quotes, qitems, leads, txs, pays } = data
  const today = M.periods.today(), week = M.periods.week(), month = M.periods.month(0)
  const revDay = M.revenue(pays, txs, today), revWeek = M.revenue(pays, txs, week), revMonth = M.revenue(pays, txs, month)
  const revPrev = M.revenue(pays, txs, M.periods.month(-1))
  const expMonth = M.revenue(pays, txs, month, 'despesa')
  const goal = clinic.monthly_goal
  const todayAppts = M.apptsIn(appts, today).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const nextAppt = appts.filter((a) => a.starts_at > today.to.toISOString() && a.status !== 'cancelada').sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0]
  const nextDay = nextAppt ? (() => { const d = new Date(nextAppt.starts_at); return { from: new Date(new Date(d).setHours(0, 0, 0, 0)), to: new Date(new Date(d).setHours(23, 59, 59, 999)), label: '' } })() : null
  const agendaList = todayAppts.length ? todayAppts : nextDay ? M.apptsIn(appts, nextDay).sort((a, b) => a.starts_at.localeCompare(b.starts_at)) : []
  const agendaTitle = todayAppts.length || !nextDay ? 'Agenda de hoje' : `Próximas consultas — ${nextDay.from.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'short' })}`
  const conv = M.conversion(leads, month)
  const pq = M.pendingQuotes(quotes)
  const pqValue = pq.reduce((s, q) => s + M.quoteTotal(q, qitems).total, 0)
  const monthAppts = appts.filter((a) => M.inP(a.starts_at, month) && a.starts_at <= new Date().toISOString() && a.status !== 'cancelada')
  const noShowRate = monthAppts.length ? (M.noShows(appts, month).length / monthAppts.length) * 100 : 0
  const series = M.dailySeries(pays, txs, 30)
  const top = M.revenueByService(pays, txs, services, qitems, month).slice(0, 6)
  const funnel = STAGES.map((s) => { const ls = leads.filter((l) => l.stage === s.id); return { ...s, n: ls.length, v: ls.reduce((x, l) => x + Number(l.estimated_value), 0) } })
  const overdue = leads.filter((l) => l.next_action_at && new Date(l.next_action_at) < new Date() && !['vendido', 'perdido'].includes(l.stage)).sort((a, b) => a.next_action_at!.localeCompare(b.next_action_at!))
  const bdays = patients.filter((p) => p.birth_date && new Date(p.birth_date).getMonth() === new Date().getMonth() && new Date(p.birth_date).getDate() >= new Date().getDate()).sort((a, b) => new Date(a.birth_date!).getDate() - new Date(b.birth_date!).getDate()).slice(0, 5)
  const name = (id: string, list: { id: string; name: string }[]) => list.find((x) => x.id === id)?.name ?? '—'
  const delta = revPrev ? ((revMonth - revPrev) / revPrev) * 100 : 0
  const hour = new Date().getHours()

  return (
    <div>
      <PageHeader title={`${hour < 12 ? 'Bom dia' : hour < 19 ? 'Boa tarde' : 'Boa noite'}, ${member.full_name.split(' ')[0]}`}
        subtitle={`${new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })} · ${clinic.name}`} />

      {fin && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="col-span-2 p-4 lg:col-span-1">
            <div className="flex items-start justify-between"><p className="text-xs font-semibold text-ink-500">Receita do mês</p><span className="rounded-lg bg-navy-50 p-1.5 text-navy"><Target className="h-4 w-4" /></span></div>
            <p className="mt-2 text-xl font-extrabold tabular-nums">{kz(revMonth)}</p>
            {goal > 0 ? <>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full bg-go" style={{ width: `${Math.min(100, (revMonth / goal) * 100)}%` }} /></div>
              <p className="mt-1 text-xs text-ink-500">{pct((revMonth / goal) * 100)} da meta de {kzShort(goal)}</p>
            </> : <p className="mt-1 text-xs text-ink-500">Defina a meta mensal em Configurações.</p>}
          </Card>
          <Stat label="Receita de hoje" value={kz(revDay)} sub={`Semana: ${kz(revWeek)}`} icon={<Wallet className="h-4 w-4" />} tone="go" />
          <Stat label="Despesas do mês" value={kz(expMonth)} sub={<>Resultado: <b className={revMonth - expMonth >= 0 ? 'text-go-700' : 'text-rose-600'}>{kz(revMonth - expMonth)}</b></>} icon={<TrendingDown className="h-4 w-4" />} tone="rose" />
          <Stat className="col-span-2 lg:col-span-1" label="Pagamentos pendentes" value={kz(M.outstanding(txs))} sub={`${txs.filter((t) => t.kind === 'receita' && ['pendente', 'parcial'].includes(t.status)).length} contas a receber`} icon={<AlertCircle className="h-4 w-4" />} tone="amber" />
        </div>
      )}

      <div className={cx('grid grid-cols-2 gap-3 lg:grid-cols-6', fin && 'mt-3')}>
        <Stat label="Consultas hoje" value={todayAppts.length} sub={`${todayAppts.filter((a) => a.status === 'confirmada').length} confirmadas`} icon={<CalendarDays className="h-4 w-4" />} />
        <Stat label="Atendidos no mês" value={M.attended(appts, month).length} icon={<CheckCircle2 className="h-4 w-4" />} tone="go" />
        <Stat label="Taxa de faltas" value={pct(noShowRate)} sub="no mês" icon={<CalendarClock className="h-4 w-4" />} tone={noShowRate > 12 ? 'rose' : 'ink'} />
        {crm && <Stat label="Leads no mês" value={conv.total} icon={<UserPlus className="h-4 w-4" />} />}
        {crm && <Stat label="Conversão comercial" value={pct(conv.rate)} sub={`${conv.sold} vendidos`} icon={<TrendingUp className="h-4 w-4" />} tone="go" />}
        <Stat label="Orçamentos pendentes" value={pq.length} sub={kzShort(pqValue)} icon={<FileText className="h-4 w-4" />} tone="amber" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        {fin && (
          <Card className="xl:col-span-2">
            <CardHeader title="Receitas e despesas — últimos 30 dias" subtitle={revPrev ? `Mês atual ${delta >= 0 ? '+' : ''}${pct(delta)} face ao mês anterior (${kzShort(revPrev)})` : undefined} />
            <div className="h-72 p-4">
              <ResponsiveContainer>
                <AreaChart data={series} margin={{ left: 8, right: 8, top: 8 }}>
                  <defs><linearGradient id="gR" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0033CC" stopOpacity={0.25} /><stop offset="100%" stopColor="#0033CC" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid stroke="#EEF2F7" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} interval={4} />
                  <YAxis tickFormatter={(v) => kzShort(v).replace(' Kz', '')} tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} width={56} />
                  <Tooltip formatter={(v: any, n: any) => [kz(v), n === 'receita' ? 'Receita' : 'Despesa']} contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                  <Area type="monotone" dataKey="receita" stroke="#0033CC" strokeWidth={2} fill="url(#gR)" />
                  <Area type="monotone" dataKey="despesa" stroke="#E11D48" strokeWidth={1.5} fill="transparent" strokeDasharray="4 3" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}

        <Card className={fin ? '' : 'xl:col-span-2'}>
          <CardHeader title={agendaTitle} subtitle={todayAppts.length ? `${todayAppts.length} consultas` : 'Sem consultas hoje'} action={<Link to="/agenda" className="text-xs font-semibold text-navy hover:underline">Abrir agenda</Link>} />
          {agendaList.length === 0 ? <Empty title="Sem consultas marcadas" /> : (
            <ul className="max-h-72 divide-y divide-ink-100 overflow-y-auto">
              {agendaList.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-5 py-2.5">
                  <span className="w-11 text-xs font-bold tabular-nums text-ink-700">{fmtTime(a.starts_at)}</span>
                  <span className="h-8 w-1 rounded-full" style={{ background: profs.find((p) => p.id === a.professional_id)?.color }} />
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{name(a.patient_id, patients)}</p><p className="truncate text-xs text-ink-500">{name(a.service_id ?? '', services)} · {name(a.professional_id, profs)}</p></div>
                  <Badge className={APPT[a.status].cls}>{APPT[a.status].label}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {crm && (
          <Card>
            <CardHeader title="Funil comercial" subtitle="Leads abertos e valor por etapa" action={<Link to="/crm" className="text-xs font-semibold text-navy hover:underline">Ver CRM</Link>} />
            <div className="space-y-2.5 p-5">
              {funnel.map((s, i) => { const max = Math.max(...funnel.map((x) => x.n), 1); return (
                <div key={s.id}>
                  <div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-ink-700">{s.label} <span className="text-ink-500">({s.n})</span></span><span className="tabular-nums text-ink-500">{kzShort(s.v)}</span></div>
                  <div className="h-2.5 rounded-full bg-ink-100"><div className="h-full rounded-full" style={{ width: `${(s.n / max) * 100}%`, background: i === funnel.length - 1 ? '#00CC00' : `rgba(0,51,204,${0.35 + i * 0.12})` }} /></div>
                </div>) })}
            </div>
          </Card>
        )}

        {fin && (
          <Card>
            <CardHeader title="Serviços com mais receita" subtitle="Mês atual" />
            {top.length === 0 ? <Empty title="Sem receita neste mês" /> : (
              <div className="h-64 p-3"><ResponsiveContainer>
                <BarChart data={top} layout="vertical" margin={{ left: 4, right: 16 }}>
                  <XAxis type="number" hide /><YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11, fill: '#334155' }} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(v: any) => kz(v)} contentStyle={{ borderRadius: 10, fontSize: 12 }} cursor={{ fill: '#F1F5F9' }} />
                  <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={16}>{top.map((_, i) => <Cell key={i} fill={i === 0 ? '#0033CC' : '#7F99E6'} />)}</Bar>
                </BarChart>
              </ResponsiveContainer></div>
            )}
          </Card>
        )}

        {crm && (
          <Card>
            <CardHeader title="Follow-ups em atraso" subtitle="Próxima ação já passou do prazo" />
            {overdue.length === 0 ? <Empty title="Tudo em dia" text="Nenhum follow-up atrasado." /> : (
              <ul className="max-h-64 divide-y divide-ink-100 overflow-y-auto">{overdue.slice(0, 8).map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-5 py-2.5">
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{l.name}</p><p className="truncate text-xs text-ink-500">{l.next_action}</p></div>
                  <Badge className={TEMP[l.temperature].cls}>{TEMP[l.temperature].label}</Badge>
                </li>))}</ul>
            )}
          </Card>
        )}

        <Card>
          <CardHeader title="Aniversariantes" subtitle="Próximos dias deste mês" />
          {bdays.length === 0 ? <Empty title="Sem aniversários próximos" /> : (
            <ul className="divide-y divide-ink-100">{bdays.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-5 py-2.5"><Cake className="h-4 w-4 text-go-700" /><span className="flex-1 truncate text-sm font-semibold">{p.name}</span><span className="text-xs text-ink-500">{new Date(p.birth_date!).toLocaleDateString('pt-PT', { day: '2-digit', month: 'short' })}</span></li>
            ))}</ul>
          )}
        </Card>

        {!fin && !crm && (
          <Card><CardHeader title="Pacientes" /><div className="p-5"><p className="text-3xl font-extrabold">{patients.filter((p) => p.status === 'ativo').length}</p><p className="text-sm text-ink-500"><Users className="mr-1 inline h-4 w-4" />pacientes ativos</p></div></Card>
        )}
      </div>
    </div>
  )
}
