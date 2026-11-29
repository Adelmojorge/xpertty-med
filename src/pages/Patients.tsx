import { useMemo, useState, type FormEvent } from 'react'
import { Cake, Lock, Plus, Search, ShieldCheck } from 'lucide-react'
import { db } from '../data/source'
import { useClinic } from '../hooks/useAuth'
import { useLoad } from '../hooks/useLoad'
import type { Appointment, ClinicalRecord, Member, Patient, Professional, Quote, QuoteItem, Service, Transaction } from '../lib/types'
import { APPT, dbError, fmtDate, fmtDateTime, kz, QS, SOURCES, TXS } from '../lib/format'
import { quoteTotal } from '../lib/metrics'
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, NoAccess, PageHeader, Select, Spinner, Tabs, Textarea, useToast } from '../components/ui'

type Seg = 'todos' | 'ativos' | 'sem_retorno' | 'aniversario' | 'inativos'
const age = (d?: string | null) => d ? Math.floor((Date.now() - new Date(d).getTime()) / 31557600000) : null

export default function Patients() {
  const { cid, can } = useClinic()
  const [q, setQ] = useState(''), [seg, setSeg] = useState<Seg>('ativos')
  const [editing, setEditing] = useState<Partial<Patient> | null>(null), [open, setOpen] = useState<Patient | null>(null)
  const { data, loading, error, reload } = useLoad(async () => {
    const eq = { clinic_id: cid }
    const [patients, appts] = await Promise.all([db.list<Patient>('patients', { eq, order: ['name', 'asc'] }), db.list<Appointment>('appointments', { eq })])
    return { patients, appts }
  }, [cid])

  const rows = useMemo(() => {
    if (!data) return []
    const now = new Date().toISOString(), m = new Date().getMonth()
    const future = new Set(data.appts.filter((a) => a.starts_at > now && !['cancelada'].includes(a.status)).map((a) => a.patient_id))
    const lastVisit = new Map<string, string>()
    for (const a of data.appts) if (a.status === 'concluida' && (lastVisit.get(a.patient_id) ?? '') < a.starts_at) lastVisit.set(a.patient_id, a.starts_at)
    return data.patients.filter((p) => {
      if (q && !(p.name + (p.phone ?? '') + (p.email ?? '')).toLowerCase().includes(q.toLowerCase())) return false
      if (seg === 'ativos') return p.status === 'ativo'
      if (seg === 'inativos') return p.status === 'inativo'
      if (seg === 'sem_retorno') return p.status === 'ativo' && !future.has(p.id) && lastVisit.has(p.id)
      if (seg === 'aniversario') return !!p.birth_date && new Date(p.birth_date).getMonth() === m
      return true
    }).map((p) => ({ ...p, last: lastVisit.get(p.id), next: future.has(p.id) }))
  }, [data, q, seg])

  if (!can('patients.view')) return <NoAccess what="pacientes" />
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? ''} onRetry={reload} />

  return (
    <div>
      <PageHeader title="Pacientes" subtitle={`${data.patients.filter((p) => p.status === 'ativo').length} ativos · ${data.patients.length} no total`}
        actions={can('patients.edit') && <Button onClick={() => setEditing({ status: 'ativo' })}><Plus className="h-4 w-4" />Novo paciente</Button>} />
      <Card className="mb-4 flex flex-col gap-3 p-3 md:flex-row md:items-center">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar por nome, telefone ou email" className="pl-9" /></div>
        <div className="overflow-x-auto"><Tabs value={seg} onChange={setSeg} items={[{ id: 'ativos', label: 'Ativos' }, { id: 'sem_retorno', label: 'Sem retorno marcado' }, { id: 'aniversario', label: 'Aniversariantes' }, { id: 'inativos', label: 'Inativos' }, { id: 'todos', label: 'Todos' }]} /></div>
      </Card>
      <Card className="overflow-x-auto">
        {rows.length === 0 ? <Empty title="Nenhum paciente encontrado" text={q ? 'Tente outra pesquisa.' : 'Registe o primeiro paciente.'} /> : (
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-ink-50 text-left text-xs text-ink-500"><tr>{['Nome', 'Telefone', 'Idade', 'Última visita', 'Retorno', 'Origem', 'Estado'].map((h) => <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-ink-100">{rows.map((p) => (
              <tr key={p.id} onClick={() => setOpen(p)} className="cursor-pointer hover:bg-ink-50">
                <td className="px-4 py-2.5 font-semibold">{p.name}{seg === 'aniversario' && <span className="ml-2 text-xs text-go-700"><Cake className="inline h-3 w-3" /> {fmtDate(p.birth_date).slice(0, 5)}</span>}</td>
                <td className="px-4 py-2.5 text-ink-700">{p.phone ?? '—'}</td><td className="px-4 py-2.5">{age(p.birth_date) ?? '—'}</td>
                <td className="px-4 py-2.5 text-ink-500">{fmtDate(p.last)}</td>
                <td className="px-4 py-2.5">{p.next ? <Badge className="bg-go-100 text-go-700">Marcado</Badge> : <Badge className="bg-amber-50 text-amber-700">Sem retorno</Badge>}</td>
                <td className="px-4 py-2.5">{p.source ? SOURCES[p.source] ?? p.source : '—'}</td>
                <td className="px-4 py-2.5"><Badge className={p.status === 'ativo' ? 'bg-navy-50 text-navy' : undefined}>{p.status}</Badge></td>
              </tr>))}</tbody>
          </table>
        )}
      </Card>
      {editing && <PatientForm initial={editing} cid={cid} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setOpen(null); reload(true) }} />}
      {open && <PatientDetail patient={open} onClose={() => setOpen(null)} onEdit={() => { setEditing(open); setOpen(null) }} />}
    </div>
  )
}

function PatientForm({ initial, cid, onClose, onSaved }: { initial: Partial<Patient>; cid: string; onClose(): void; onSaved(): void }) {
  const toast = useToast()
  const [f, setF] = useState<Partial<Patient>>(initial)
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null)
  const set = (k: keyof Patient) => (e: any) => setF({ ...f, [k]: e.target.value })
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    if (!f.name?.trim()) return setErr('O nome é obrigatório.')
    if (f.phone && !/^[+\d\s]{9,16}$/.test(f.phone)) return setErr('Telefone inválido.')
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) return setErr('Email inválido.')
    if (f.birth_date && new Date(f.birth_date) > new Date()) return setErr('A data de nascimento não pode ser futura.')
    setBusy(true)
    const row = { name: f.name.trim(), phone: f.phone || null, phone_alt: f.phone_alt || null, email: f.email || null, birth_date: f.birth_date || null, gender: f.gender || null, document_id: f.document_id || null, address: f.address || null, status: f.status, source: f.source || null, admin_notes: f.admin_notes || null }
    try { f.id ? await db.update('patients', { id: f.id }, row) : await db.insert('patients', { ...row, clinic_id: cid }); toast('ok', 'Paciente guardado'); onSaved() }
    catch (x) { setErr(dbError(x)) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={f.id ? 'Editar paciente' : 'Novo paciente'} footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={busy} onClick={submit}>Guardar</Button></>}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome completo *" className="sm:col-span-2"><Input value={f.name ?? ''} onChange={set('name')} autoFocus /></Field>
        <Field label="Telefone"><Input value={f.phone ?? ''} onChange={set('phone')} placeholder="+244 9XX XXX XXX" /></Field>
        <Field label="Telefone alternativo"><Input value={f.phone_alt ?? ''} onChange={set('phone_alt')} /></Field>
        <Field label="Email"><Input type="email" value={f.email ?? ''} onChange={set('email')} /></Field>
        <Field label="Data de nascimento"><Input type="date" value={f.birth_date ?? ''} onChange={set('birth_date')} /></Field>
        <Field label="Género"><Select value={f.gender ?? ''} onChange={set('gender')}><option value="">—</option><option value="F">Feminino</option><option value="M">Masculino</option></Select></Field>
        <Field label="BI / Passaporte"><Input value={f.document_id ?? ''} onChange={set('document_id')} /></Field>
        <Field label="Morada" className="sm:col-span-2"><Input value={f.address ?? ''} onChange={set('address')} /></Field>
        <Field label="Origem"><Select value={f.source ?? ''} onChange={set('source')}><option value="">—</option>{Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Estado"><Select value={f.status} onChange={set('status')}><option value="ativo">Ativo</option><option value="inativo">Inativo</option></Select></Field>
        <Field label="Notas administrativas" hint="Apenas informação administrativa. Dados clínicos vão no separador protegido." className="sm:col-span-2"><Textarea value={f.admin_notes ?? ''} onChange={set('admin_notes')} /></Field>
        {err && <div className="sm:col-span-2"><ErrorBox message={err} /></div>}
      </form>
    </Modal>
  )
}

function PatientDetail({ patient: p, onClose, onEdit }: { patient: Patient; onClose(): void; onEdit(): void }) {
  const { cid, can, member } = useClinic()
  const toast = useToast()
  const [tab, setTab] = useState<'dados' | 'consultas' | 'admin' | 'clinico'>('dados')
  const d = useLoad(async () => {
    const eq = { clinic_id: cid }
    const [appts, profs, services, quotes, items, members] = await Promise.all([
      db.list<Appointment>('appointments', { eq: { ...eq, patient_id: p.id }, order: ['starts_at', 'desc'] }), db.list<Professional>('professionals', { eq }), db.list<Service>('services', { eq }),
      db.list<Quote>('quotes', { eq: { ...eq, patient_id: p.id } }), db.list<QuoteItem>('quote_items', { eq }), db.list<Member>('clinic_members', { eq }),
    ])
    const txs = can('finance.view') ? await db.list<Transaction>('transactions', { eq: { ...eq, patient_id: p.id }, order: ['due_date', 'desc'] }) : []
    const records = can('clinical.view') ? await db.list<ClinicalRecord>('patient_clinical_records', { eq: { ...eq, patient_id: p.id }, order: ['created_at', 'desc'] }) : []
    return { appts, profs, services, quotes, items, txs, records, members }
  }, [p.id])
  const [rec, setRec] = useState(''), [recType, setRecType] = useState('evolucao'), [busy, setBusy] = useState(false)
  const addRecord = async () => {
    if (!rec.trim()) return
    setBusy(true)
    try { await db.insert('patient_clinical_records', { clinic_id: cid, patient_id: p.id, record_type: recType, content: rec.trim() }); setRec(''); d.reload(true); toast('ok', 'Registo clínico guardado') }
    catch (e) { toast('err', dbError(e)) } finally { setBusy(false) }
  }
  const tabs = [{ id: 'dados', label: 'Dados' }, { id: 'consultas', label: 'Consultas' }, { id: 'admin', label: 'Histórico administrativo' }, { id: 'clinico', label: 'Clínico 🔒' }] as const
  return (
    <Modal open onClose={onClose} title={p.name} wide footer={can('patients.edit') && <Button variant="outline" onClick={onEdit}>Editar dados</Button>}>
      <div className="mb-4 overflow-x-auto"><Tabs value={tab} onChange={setTab} items={tabs as any} /></div>
      {d.loading ? <Spinner /> : d.error ? <ErrorBox message={d.error} /> : !d.data ? null : (<>
        {tab === 'dados' && (
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {[['Telefone', p.phone], ['Telefone alt.', p.phone_alt], ['Email', p.email], ['Nascimento', p.birth_date ? `${fmtDate(p.birth_date)} (${age(p.birth_date)} anos)` : null], ['BI / Passaporte', p.document_id], ['Morada', p.address], ['Origem', p.source ? SOURCES[p.source] : null], ['Estado', p.status], ['Registado em', fmtDate(p.created_at)], ['Notas administrativas', p.admin_notes]].map(([k, v]) => (
              <div key={k as string}><dt className="text-xs text-ink-500">{k}</dt><dd className="font-medium text-ink-900">{v || '—'}</dd></div>))}
          </dl>
        )}
        {tab === 'consultas' && (d.data.appts.length === 0 ? <Empty title="Sem consultas" /> : (
          <ul className="divide-y divide-ink-100 text-sm">{d.data.appts.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-2.5"><div><p className="font-semibold">{fmtDateTime(a.starts_at)} · {d.data!.services.find((s) => s.id === a.service_id)?.name ?? 'Consulta'}</p><p className="text-xs text-ink-500">{d.data!.profs.find((x) => x.id === a.professional_id)?.name}</p></div><Badge className={APPT[a.status].cls}>{APPT[a.status].label}</Badge></li>))}</ul>
        ))}
        {tab === 'admin' && (
          <div className="space-y-5 text-sm">
            <div><p className="mb-2 text-xs font-bold uppercase text-ink-500">Orçamentos</p>
              {d.data.quotes.length === 0 ? <p className="text-ink-500">Sem orçamentos.</p> : d.data.quotes.map((q) => <div key={q.id} className="flex justify-between border-b border-ink-100 py-2"><span>#{q.number} · {fmtDate(q.created_at)}</span><span className="flex items-center gap-2"><b className="tabular-nums">{kz(quoteTotal(q, d.data!.items).total)}</b><Badge className={QS[q.status].cls}>{QS[q.status].label}</Badge></span></div>)}
            </div>
            {can('finance.view') ? <div><p className="mb-2 text-xs font-bold uppercase text-ink-500">Contas</p>
              {d.data.txs.length === 0 ? <p className="text-ink-500">Sem movimentos.</p> : d.data.txs.map((t) => <div key={t.id} className="flex justify-between border-b border-ink-100 py-2"><span className="truncate pr-2">{fmtDate(t.due_date)} · {t.description}</span><span className="flex shrink-0 items-center gap-2"><b className="tabular-nums">{kz(t.amount)}</b><Badge className={TXS[t.status].cls}>{TXS[t.status].label}</Badge></span></div>)}
            </div> : <p className="text-xs text-ink-500">Movimentos financeiros visíveis apenas para perfis financeiros.</p>}
          </div>
        )}
        {tab === 'clinico' && (!can('clinical.view') ? (
          <div className="flex flex-col items-center py-10 text-center"><Lock className="mb-2 h-8 w-8 text-ink-300" /><p className="font-bold">Informação clínica protegida</p><p className="mt-1 max-w-sm text-sm text-ink-500">Apenas profissionais com acesso clínico atribuído podem ver anamnese e evolução. Este acesso é auditado.</p></div>
        ) : (
          <div>
            <div className="mb-3 flex items-center gap-2 rounded-lg bg-go-50 px-3 py-2 text-xs text-go-700"><ShieldCheck className="h-4 w-4" />Área clínica separada dos dados comerciais. Registos são imutáveis e auditados.</div>
            <div className="mb-4 space-y-2 rounded-lg border border-ink-200 p-3">
              <div className="flex gap-2"><Select value={recType} onChange={(e) => setRecType(e.target.value)} className="w-40"><option value="anamnese">Anamnese</option><option value="evolucao">Evolução</option><option value="alergias">Alergias</option><option value="outro">Outro</option></Select><span className="self-center text-xs text-ink-500">por {member.full_name}</span></div>
              <Textarea value={rec} onChange={(e) => setRec(e.target.value)} rows={3} placeholder="Registo clínico…" />
              <div className="flex justify-end"><Button size="sm" loading={busy} onClick={addRecord}>Adicionar registo</Button></div>
            </div>
            {d.data.records.length === 0 ? <Empty title="Sem registos clínicos" /> : d.data.records.map((r) => (
              <div key={r.id} className="mb-2 rounded-lg border border-ink-100 p-3 text-sm"><p className="mb-1 text-xs text-ink-500">{fmtDateTime(r.created_at)} · <b className="uppercase">{r.record_type}</b> · {d.data!.members.find((m) => m.user_id === r.author_id)?.full_name}</p><p className="whitespace-pre-wrap">{r.content}</p></div>))}
          </div>
        ))}
      </>)}
    </Modal>
  )
}
