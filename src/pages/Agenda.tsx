import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { AlertTriangle, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { db } from '../data/source'
import { useClinic } from '../hooks/useAuth'
import { useLoad } from '../hooks/useLoad'
import type { Appointment, ApptStatus, Patient, Professional, Service } from '../lib/types'
import { APPT, dbError, fmtTime, isoDate } from '../lib/format'
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, NoAccess, PageHeader, Select, Spinner, Tabs, Textarea, cx, useToast } from '../components/ui'

const HOUR = 56
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const startOfWeek = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x }

export default function Agenda() {
  const { cid, can, clinic, member } = useClinic()
  const loc = useLocation() as { state?: { patientId?: string; leadId?: string } }
  const [view, setView] = useState<'dia' | 'semana'>('dia')
  const [date, setDate] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); if (d.getDay() === 0) d.setDate(d.getDate() + 1); return d })
  const [prof, setProf] = useState('')
  const [creating, setCreating] = useState<Partial<Appointment> | null>(null)
  const [open, setOpen] = useState<Appointment | null>(null)
  const range = view === 'dia' ? [date, addDays(date, 1)] : [startOfWeek(date), addDays(startOfWeek(date), 7)]
  const { data, loading, error, reload } = useLoad(async () => {
    const eq = { clinic_id: cid }
    const [appts, profs, patients, services] = await Promise.all([
      db.list<Appointment>('appointments', { eq, gte: { starts_at: range[0].toISOString() }, lt: { starts_at: range[1].toISOString() }, order: ['starts_at', 'asc'] }),
      db.list<Professional>('professionals', { eq: { ...eq, active: true } }), db.list<Patient>('patients', { eq, order: ['name', 'asc'] }), db.list<Service>('services', { eq: { ...eq, active: true } }),
    ])
    return { appts, profs, patients, services }
  }, [cid, range[0].getTime(), view])

  useEffect(() => { if (loc.state?.patientId && can('agenda.edit')) setCreating({ patient_id: loc.state.patientId, lead_id: loc.state.leadId }) }, []) // eslint-disable-line

  const profs = useMemo(() => (data?.profs ?? []).filter((p) => !prof || p.id === prof), [data, prof])
  if (!can('agenda.view')) return <NoAccess what="agenda" />
  const H0 = clinic.opening_hour, H1 = clinic.closing_hour
  const hours = Array.from({ length: H1 - H0 }, (_, i) => H0 + i)
  const pName = (id: string) => data?.patients.find((p) => p.id === id)?.name ?? '—'
  const sName = (id?: string | null) => data?.services.find((s) => s.id === id)?.name ?? 'Consulta'
  const top = (iso: string) => { const d = new Date(iso); return ((d.getHours() - H0) * 60 + d.getMinutes()) / 60 * HOUR }
  const height = (a: Appointment) => Math.max(22, (new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 3600000 * HOUR)
  const visible = (data?.appts ?? []).filter((a) => a.status !== 'cancelada')

  const Block = ({ a, color }: { a: Appointment; color: string }) => (
    <button onClick={() => setOpen(a)} style={{ top: top(a.starts_at), height: height(a) - 2, borderLeftColor: color }}
      className={cx('absolute inset-x-1 overflow-hidden rounded-md border-l-4 bg-white px-2 py-1 text-left text-[11px] shadow-sm ring-1 ring-ink-200 transition hover:z-10 hover:ring-navy/50', a.status === 'faltou' && 'opacity-60')}>
      <p className="truncate font-bold text-ink-900">{fmtTime(a.starts_at)} {pName(a.patient_id)}</p>
      <p className="truncate text-ink-500">{sName(a.service_id)}</p>
      {height(a) > 50 && <span className={cx('mt-0.5 inline-block rounded px-1 text-[10px] font-semibold', APPT[a.status].cls)}>{APPT[a.status].label}</span>}
    </button>
  )
  const days = view === 'dia' ? [date] : Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(date), i))
  const title = view === 'dia' ? date.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }) : `${days[0].toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })} – ${days[6].toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' })}`
  const cols = view === 'dia' ? profs.map((p) => ({ key: p.id, label: p.name, sub: p.specialty, color: p.color, items: visible.filter((a) => a.professional_id === p.id), prof: p.id, day: date }))
    : days.map((d) => ({ key: d.toISOString(), label: d.toLocaleDateString('pt-PT', { weekday: 'short', day: '2-digit' }), sub: '', color: '#0033CC', items: visible.filter((a) => isoDate(new Date(a.starts_at)) === isoDate(d) && (!prof || a.professional_id === prof)), prof: prof || undefined, day: d }))

  return (
    <div>
      <PageHeader title="Agenda" subtitle="Cada profissional na sua coluna, com confirmações à vista. Conflitos de horário são bloqueados."
        actions={can('agenda.edit') && <Button onClick={() => setCreating({ professional_id: prof || undefined })}><Plus className="h-4 w-4" />Nova consulta</Button>} />
      <Card className="mb-4 flex flex-col gap-3 p-3 md:flex-row md:items-center">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => setDate(addDays(date, view === 'dia' ? -1 : -7))} aria-label="Anterior"><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" onClick={() => { const d = new Date(); d.setHours(0, 0, 0, 0); setDate(d) }}>Hoje</Button>
          <Button variant="outline" size="sm" onClick={() => setDate(addDays(date, view === 'dia' ? 1 : 7))} aria-label="Seguinte"><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <p className="flex-1 text-sm font-bold text-ink-900">{title.charAt(0).toUpperCase() + title.slice(1)}</p>
        <div className="md:w-44"><Input type="date" value={isoDate(date)} onChange={(e) => e.target.value && setDate(new Date(e.target.value + 'T00:00:00'))} /></div>
        <Select value={prof} onChange={(e) => setProf(e.target.value)} className="md:w-52"><option value="">Todos os profissionais</option>{data?.profs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        <Tabs value={view} onChange={setView} items={[{ id: 'dia', label: 'Dia' }, { id: 'semana', label: 'Semana' }]} />
      </Card>

      {loading ? <Spinner /> : error || !data ? <ErrorBox message={error ?? ''} onRetry={reload} /> : cols.length === 0 ? <Card><Empty title="Sem profissionais ativos" text="Adicione profissionais em Configurações." /></Card> : (
        <Card className="overflow-x-auto">
          <div className="flex" style={{ minWidth: 64 + cols.length * 170 }}>
            <div className="w-16 shrink-0 border-r border-ink-100">
              <div className="h-14 border-b border-ink-100" />
              {hours.map((h) => <div key={h} style={{ height: HOUR }} className="border-b border-ink-100 pr-2 pt-1 text-right text-[11px] text-ink-500">{String(h).padStart(2, '0')}:00</div>)}
            </div>
            {cols.map((c) => (
              <div key={c.key} className="min-w-[170px] flex-1 border-r border-ink-100 last:border-r-0">
                <div className="flex h-14 flex-col justify-center border-b border-ink-100 px-3">
                  <p className="flex items-center gap-1.5 truncate text-xs font-bold capitalize text-ink-900"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c.color }} />{c.label}</p>
                  <p className="truncate text-[11px] text-ink-500">{c.sub || `${c.items.length} consultas`} · {c.items.filter((a) => a.status === 'confirmada').length} conf.</p>
                </div>
                <div className="relative" style={{ height: hours.length * HOUR }}>
                  {hours.map((h, i) => (
                    <div key={h} style={{ top: i * HOUR, height: HOUR }} className="absolute inset-x-0 border-b border-ink-100">
                      {can('agenda.edit') && [0, 30].map((m) => <button key={m} aria-label="Marcar" className="block h-1/2 w-full hover:bg-navy-50/60" onClick={() => { const s = new Date(c.day); s.setHours(h, m, 0, 0); setCreating({ professional_id: c.prof, starts_at: s.toISOString() }) }} />)}
                    </div>
                  ))}
                  {c.items.map((a) => <Block key={a.id} a={a} color={view === 'dia' ? c.color : data.profs.find((p) => p.id === a.professional_id)?.color ?? '#0033CC'} />)}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
      {creating && data && <ApptForm initial={creating} data={data} cid={cid} onClose={() => setCreating(null)} onSaved={() => { setCreating(null); reload(true) }} />}
      {open && data && <ApptDetail a={open} data={data} canEdit={can('agenda.edit') || (member.role === 'professional' && data.profs.find((p) => p.id === open.professional_id)?.user_id === member.user_id)} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); reload(true) }} />}
    </div>
  )
}

type D = { appts: Appointment[]; profs: Professional[]; patients: Patient[]; services: Service[] }
function ApptForm({ initial, data, cid, onClose, onSaved }: { initial: Partial<Appointment>; data: D; cid: string; onClose(): void; onSaved(): void }) {
  const toast = useToast()
  const st = initial.starts_at ? new Date(initial.starts_at) : (() => { const d = new Date(); d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0); return d })()
  const [f, setF] = useState({ patient_id: initial.patient_id ?? '', professional_id: initial.professional_id ?? data.profs[0]?.id ?? '', service_id: '', date: isoDate(st), time: `${String(st.getHours()).padStart(2, '0')}:${String(st.getMinutes()).padStart(2, '0')}`, duration: 30, notes: '', status: 'agendada' as ApptStatus })
  const [pq, setPq] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null)
  const start = new Date(`${f.date}T${f.time}:00`), end = new Date(start.getTime() + f.duration * 60000)
  const conflict = useLoad(async () => {
    if (!f.professional_id || isNaN(start.getTime())) return null
    const day0 = new Date(start); day0.setHours(0, 0, 0, 0)
    const same = await db.list<Appointment>('appointments', { eq: { clinic_id: cid, professional_id: f.professional_id }, gte: { starts_at: day0.toISOString() }, lt: { starts_at: addDays(day0, 1).toISOString() } })
    return same.find((a) => !['cancelada', 'faltou'].includes(a.status) && new Date(a.starts_at) < end && start < new Date(a.ends_at)) ?? null
  }, [f.professional_id, f.date, f.time, f.duration])
  const patients = data.patients.filter((p) => p.status === 'ativo' && (!pq || p.name.toLowerCase().includes(pq.toLowerCase()))).slice(0, 50)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    if (!f.patient_id) return setErr('Escolha o paciente.')
    if (!f.professional_id) return setErr('Escolha o profissional.')
    if (isNaN(start.getTime())) return setErr('Data/hora inválida.')
    if (conflict.data) return setErr('Conflito de horário: o profissional já tem uma consulta nesse período.')
    setBusy(true)
    try { await db.insert('appointments', { clinic_id: cid, patient_id: f.patient_id, professional_id: f.professional_id, service_id: f.service_id || null, starts_at: start.toISOString(), ends_at: end.toISOString(), status: f.status, notes: f.notes || null, lead_id: initial.lead_id ?? null }); toast('ok', 'Consulta marcada')
      if (initial.lead_id) await db.update('leads', { id: initial.lead_id }, { stage: 'consulta_agendada' }).catch(() => {})
      onSaved() }
    catch (x) { setErr(dbError(x)) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Nova consulta" footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={busy} onClick={submit} disabled={!!conflict.data}>Marcar consulta</Button></>}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Paciente *" className="sm:col-span-2">
          <Input value={pq} onChange={(e) => setPq(e.target.value)} placeholder="Filtrar pacientes…" className="mb-2" />
          <Select value={f.patient_id} onChange={(e) => setF({ ...f, patient_id: e.target.value })}><option value="">Escolher…</option>{patients.map((p) => <option key={p.id} value={p.id}>{p.name} {p.phone ? `· ${p.phone}` : ''}</option>)}{f.patient_id && !patients.some((p) => p.id === f.patient_id) && <option value={f.patient_id}>{data.patients.find((p) => p.id === f.patient_id)?.name}</option>}</Select>
        </Field>
        <Field label="Profissional *"><Select value={f.professional_id} onChange={(e) => setF({ ...f, professional_id: e.target.value })}>{data.profs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <Field label="Serviço"><Select value={f.service_id} onChange={(e) => { const s = data.services.find((x) => x.id === e.target.value); setF({ ...f, service_id: e.target.value, duration: s?.duration_min ?? f.duration }) }}><option value="">Consulta</option>{data.services.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.duration_min} min)</option>)}</Select></Field>
        <Field label="Data"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2"><Field label="Hora"><Input type="time" step={300} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field><Field label="Duração (min)"><Input type="number" min={5} step={5} value={f.duration} onChange={(e) => setF({ ...f, duration: Number(e.target.value) || 30 })} /></Field></div>
        <Field label="Estado inicial"><Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as ApptStatus })}><option value="agendada">Agendada</option><option value="confirmada">Confirmada</option></Select></Field>
        <Field label="Termina às"><Input disabled value={isNaN(end.getTime()) ? '' : fmtTime(end)} /></Field>
        <Field label="Observações" className="sm:col-span-2"><Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={2} /></Field>
        {conflict.data && <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-800 sm:col-span-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Conflito: {data.patients.find((p) => p.id === conflict.data!.patient_id)?.name ?? 'outra consulta'} das {fmtTime(conflict.data.starts_at)} às {fmtTime(conflict.data.ends_at)}.</div>}
        {err && <div className="sm:col-span-2"><ErrorBox message={err} /></div>}
      </form>
    </Modal>
  )
}

function ApptDetail({ a, data, canEdit, onClose, onChanged }: { a: Appointment; data: D; canEdit: boolean; onClose(): void; onChanged(): void }) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null), [reason, setReason] = useState('')
  const set = async (status: ApptStatus, extra: Record<string, unknown> = {}) => {
    setBusy(status)
    try { await db.update('appointments', { id: a.id }, { status, ...extra }); toast('ok', `Consulta: ${APPT[status].label}`); onChanged() }
    catch (e) { toast('err', dbError(e)) } finally { setBusy(null) }
  }
  const p = data.patients.find((x) => x.id === a.patient_id)
  const actions: [ApptStatus, string][] = [['confirmada', 'Confirmar'], ['compareceu', 'Chegou'], ['concluida', 'Concluir'], ['faltou', 'Faltou']]
  return (
    <Modal open onClose={onClose} title="Consulta">
      <div className="space-y-3 text-sm">
        <div className="flex items-center justify-between"><p className="text-lg font-bold">{p?.name}</p><Badge className={APPT[a.status].cls}>{APPT[a.status].label}</Badge></div>
        <p className="text-ink-700">{new Date(a.starts_at).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })}, {fmtTime(a.starts_at)}–{fmtTime(a.ends_at)}</p>
        <p className="text-ink-700">{data.services.find((s) => s.id === a.service_id)?.name ?? 'Consulta'} · {data.profs.find((x) => x.id === a.professional_id)?.name}</p>
        {p?.phone && <p className="text-ink-500">Tel.: {p.phone}</p>}
        {a.confirmed_at && <p className="text-xs text-go-700">Confirmada em {new Date(a.confirmed_at).toLocaleString('pt-PT')}</p>}
        {a.notes && <p className="rounded-lg bg-ink-50 p-2">{a.notes}</p>}
        {a.cancel_reason && <p className="text-rose-700">Motivo: {a.cancel_reason}</p>}
        {canEdit && a.status !== 'cancelada' && (
          <div className="space-y-3 border-t border-ink-100 pt-3">
            <div className="flex flex-wrap gap-2">{actions.filter(([s]) => s !== a.status).map(([s, l]) => <Button key={s} size="sm" variant={s === 'faltou' ? 'outline' : s === 'confirmada' ? 'primary' : 'navy'} loading={busy === s} onClick={() => set(s)}>{l}</Button>)}</div>
            <div className="flex gap-2"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motivo do cancelamento" /><Button size="sm" variant="danger" disabled={!reason.trim()} loading={busy === 'cancelada'} onClick={() => set('cancelada', { cancel_reason: reason.trim() })}>Cancelar</Button></div>
          </div>
        )}
      </div>
    </Modal>
  )
}
