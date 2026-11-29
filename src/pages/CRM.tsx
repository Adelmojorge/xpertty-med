import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, LayoutGrid, List, MessageSquare, Phone, Plus, Search, UserCheck, XCircle } from 'lucide-react'
import { db } from '../data/source'
import { useClinic } from '../hooks/useAuth'
import { useLoad } from '../hooks/useLoad'
import type { Lead, LeadActivity, LeadStage, Member, Service, Temperature } from '../lib/types'
import { dbError, fmtDate, fmtDateTime, kz, kzShort, SOURCES, STAGE_LABEL, STAGES, TEMP } from '../lib/format'
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, NoAccess, PageHeader, Select, Spinner, Tabs, Textarea, cx, useToast } from '../components/ui'

type Data = { leads: Lead[]; services: Service[]; members: Member[] }

export default function CRM() {
  const { cid, can } = useClinic()
  const toast = useToast()
  const [q, setQ] = useState(''), [owner, setOwner] = useState(''), [source, setSource] = useState(''), [view, setView] = useState<'kanban' | 'lista'>('kanban')
  const [showLost, setShowLost] = useState(false)
  const [editing, setEditing] = useState<Partial<Lead> | null>(null)
  const [detail, setDetail] = useState<Lead | null>(null)
  const [dragId, setDragId] = useState<string | null>(null), [over, setOver] = useState<string | null>(null)
  const { data, loading, error, reload, setData } = useLoad<Data>(async () => {
    const eq = { clinic_id: cid }
    const [leads, services, members] = await Promise.all([db.list<Lead>('leads', { eq, order: ['created_at', 'desc'] }), db.list<Service>('services', { eq }), db.list<Member>('clinic_members', { eq })])
    return { leads, services, members }
  }, [cid])

  const filtered = useMemo(() => (data?.leads ?? []).filter((l) =>
    (!q || (l.name + l.phone).toLowerCase().includes(q.toLowerCase())) && (!owner || l.owner_id === owner) && (!source || l.source === source)), [data, q, owner, source])

  if (!can('crm.view')) return <NoAccess what="CRM comercial" />
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? ''} onRetry={reload} />

  const svc = (id?: string | null) => data.services.find((s) => s.id === id)?.name
  const ownerName = (id?: string | null) => data.members.find((m) => m.user_id === id)?.full_name.split(' ').slice(0, 2).join(' ')

  const move = async (lead: Lead, stage: LeadStage, extra: Partial<Lead> = {}) => {
    if (lead.stage === stage && !Object.keys(extra).length) return
    const prev = data.leads
    setData({ ...data, leads: data.leads.map((l) => (l.id === lead.id ? { ...l, stage, ...extra } : l)) }) // otimista
    try { const u = await db.update<Lead>('leads', { id: lead.id }, { stage, ...extra }); setData((d) => d && { ...d, leads: d.leads.map((l) => (l.id === u.id ? u : l)) }); if (detail?.id === u.id) setDetail(u); toast('ok', `${lead.name} → ${STAGE_LABEL[stage]}`) }
    catch (e) { setData({ ...data, leads: prev }); toast('err', dbError(e)) }
  }

  const columns = [...STAGES, ...(showLost ? [{ id: 'perdido' as LeadStage, label: 'Perdido' }] : [])]

  return (
    <div>
      <PageHeader title="CRM comercial" subtitle="Do primeiro contacto à venda — cada lead com responsável, temperatura e próxima ação."
        actions={can('crm.edit') && <Button onClick={() => setEditing({ stage: 'novo', temperature: 'morno', source: 'whatsapp' })}><Plus className="h-4 w-4" />Novo lead</Button>} />

      <Card className="mb-4 flex flex-col gap-3 p-3 md:flex-row md:items-center">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar por nome ou telefone" className="pl-9" /></div>
        <Select value={owner} onChange={(e) => setOwner(e.target.value)} className="md:w-48"><option value="">Todos os responsáveis</option>{data.members.map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}</Select>
        <Select value={source} onChange={(e) => setSource(e.target.value)} className="md:w-40"><option value="">Todas as origens</option>{Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <label className="flex items-center gap-2 text-xs font-semibold text-ink-700"><input type="checkbox" checked={showLost} onChange={(e) => setShowLost(e.target.checked)} className="accent-navy" />Perdidos</label>
        <Tabs value={view} onChange={setView} items={[{ id: 'kanban', label: 'Pipeline' }, { id: 'lista', label: 'Lista' }]} />
      </Card>

      {view === 'kanban' ? (
        <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:px-8">
          <div className="flex gap-3" style={{ minWidth: columns.length * 272 }}>
            {columns.map((col) => {
              const items = filtered.filter((l) => l.stage === col.id)
              const total = items.reduce((s, l) => s + Number(l.estimated_value), 0)
              return (
                <div key={col.id} onDragOver={(e) => { e.preventDefault(); setOver(col.id) }} onDragLeave={() => setOver(null)}
                  onDrop={() => { const l = data.leads.find((x) => x.id === dragId); setOver(null); if (l && can('crm.edit')) move(l, col.id) }}
                  className={cx('flex w-64 shrink-0 flex-col rounded-xl bg-ink-100/70 p-2 transition', over === col.id && 'bg-navy-50 ring-2 ring-navy/30')}>
                  <div className="flex items-center justify-between px-2 pb-2 pt-1">
                    <div><p className="text-xs font-bold text-ink-900">{col.label} <span className="ml-1 rounded-full bg-white px-1.5 text-ink-500">{items.length}</span></p><p className="text-[11px] text-ink-500">{kzShort(total)}</p></div>
                    <span className={cx('h-2 w-2 rounded-full', col.id === 'vendido' ? 'bg-go' : col.id === 'perdido' ? 'bg-rose-400' : 'bg-navy')} />
                  </div>
                  <div className="flex max-h-[calc(100vh-280px)] min-h-24 flex-col gap-2 overflow-y-auto">
                    {items.map((l) => (
                      <button key={l.id} draggable={can('crm.edit')} onDragStart={() => setDragId(l.id)} onDragEnd={() => setDragId(null)} onClick={() => setDetail(l)}
                        className={cx('rounded-lg border border-ink-200 bg-white p-3 text-left shadow-sm transition hover:border-navy/40', dragId === l.id && 'opacity-40')}>
                        <div className="flex items-start justify-between gap-2"><p className="text-sm font-semibold leading-tight text-ink-900">{l.name}</p><Badge className={TEMP[l.temperature].cls}>{TEMP[l.temperature].label}</Badge></div>
                        <p className="mt-1 truncate text-xs text-ink-500">{svc(l.service_id) ?? 'Serviço por definir'}</p>
                        <div className="mt-2 flex items-center justify-between text-[11px]"><span className="font-bold tabular-nums text-navy">{kz(l.estimated_value)}</span><span className="text-ink-500">{SOURCES[l.source]}</span></div>
                        {l.next_action && <p className={cx('mt-2 flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px]', l.next_action_at && new Date(l.next_action_at) < new Date() && !['vendido', 'perdido'].includes(l.stage) ? 'bg-rose-50 text-rose-700' : 'bg-ink-50 text-ink-700')}><Clock className="h-3 w-3 shrink-0" /><span className="truncate">{l.next_action}</span></p>}
                        {ownerName(l.owner_id) && <p className="mt-1.5 text-[11px] text-ink-500">Resp.: {ownerName(l.owner_id)}</p>}
                      </button>
                    ))}
                    {items.length === 0 && <p className="px-2 py-6 text-center text-xs text-ink-300">Arraste leads para aqui</p>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <Card className="overflow-x-auto">
          {filtered.length === 0 ? <Empty title="Sem leads" /> : (
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-ink-50 text-left text-xs text-ink-500"><tr>{['Nome', 'Telefone', 'Origem', 'Serviço', 'Estado', 'Responsável', 'Criado', 'Último contacto', 'Valor'].map((h) => <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-ink-100">{filtered.map((l) => (
                <tr key={l.id} onClick={() => setDetail(l)} className="cursor-pointer hover:bg-ink-50">
                  <td className="px-4 py-2.5 font-semibold">{l.name}</td><td className="px-4 py-2.5 text-ink-700">{l.phone}</td><td className="px-4 py-2.5">{SOURCES[l.source]}</td>
                  <td className="px-4 py-2.5">{svc(l.service_id) ?? '—'}</td><td className="px-4 py-2.5"><Badge>{STAGE_LABEL[l.stage]}</Badge></td><td className="px-4 py-2.5">{ownerName(l.owner_id) ?? '—'}</td>
                  <td className="px-4 py-2.5 text-ink-500">{fmtDate(l.created_at)}</td><td className="px-4 py-2.5 text-ink-500">{fmtDate(l.last_contact_at)}</td><td className="px-4 py-2.5 text-right font-semibold tabular-nums">{kz(l.estimated_value)}</td>
                </tr>))}</tbody>
            </table>
          )}
        </Card>
      )}

      {editing && <LeadForm initial={editing} data={data} cid={cid} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(true) }} />}
      {detail && <LeadDetail lead={detail} data={data} cid={cid} canEdit={can('crm.edit')} onClose={() => setDetail(null)} onEdit={() => { setEditing(detail); setDetail(null) }} onMove={move} onChanged={() => reload(true)} />}
    </div>
  )
}

function LeadForm({ initial, data, cid, onClose, onSaved }: { initial: Partial<Lead>; data: Data; cid: string; onClose(): void; onSaved(): void }) {
  const toast = useToast()
  const [f, setF] = useState<Partial<Lead>>({ estimated_value: 0, ...initial, next_action_at: initial.next_action_at?.slice(0, 16) })
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null)
  const set = (k: keyof Lead) => (e: any) => setF({ ...f, [k]: e.target.value })
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    if (!f.name?.trim()) return setErr('O nome é obrigatório.')
    if (!f.phone || !/^[+\d\s]{9,16}$/.test(f.phone)) return setErr('Telefone inválido. Ex.: +244 923 000 000')
    setBusy(true)
    const row = { name: f.name.trim(), phone: f.phone.trim(), source: f.source, service_id: f.service_id || null, owner_id: f.owner_id || null, stage: f.stage, temperature: f.temperature, estimated_value: Number(f.estimated_value) || 0, next_action: f.next_action || null, next_action_at: f.next_action_at ? new Date(f.next_action_at).toISOString() : null }
    try {
      if (f.id) await db.update('leads', { id: f.id }, row)
      else { const l = await db.insert<Lead>('leads', { ...row, clinic_id: cid, last_contact_at: new Date().toISOString() }); await db.insert('lead_activities', { clinic_id: cid, lead_id: l.id, kind: 'sistema', note: 'Lead criado' }) }
      toast('ok', f.id ? 'Lead atualizado' : 'Lead criado'); onSaved()
    } catch (x) { setErr(dbError(x)) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={f.id ? 'Editar lead' : 'Novo lead'} footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={busy} onClick={submit}>Guardar</Button></>}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome *"><Input value={f.name ?? ''} onChange={set('name')} autoFocus /></Field>
        <Field label="Telefone *"><Input value={f.phone ?? ''} onChange={set('phone')} placeholder="+244 9XX XXX XXX" /></Field>
        <Field label="Origem"><Select value={f.source} onChange={set('source')}>{Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Serviço pretendido"><Select value={f.service_id ?? ''} onChange={(e) => { const s = data.services.find((x) => x.id === e.target.value); setF({ ...f, service_id: e.target.value, estimated_value: s?.price ?? f.estimated_value }) }}><option value="">—</option>{data.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label="Responsável"><Select value={f.owner_id ?? ''} onChange={set('owner_id')}><option value="">—</option>{data.members.map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}</Select></Field>
        <Field label="Estado comercial"><Select value={f.stage} onChange={set('stage')}>{[...STAGES, { id: 'perdido', label: 'Perdido' }].map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>
        <Field label="Temperatura"><Select value={f.temperature} onChange={set('temperature')}>{(Object.keys(TEMP) as Temperature[]).map((t) => <option key={t} value={t}>{TEMP[t].label}</option>)}</Select></Field>
        <Field label="Valor estimado (Kz)"><Input type="number" min={0} value={f.estimated_value ?? 0} onChange={set('estimated_value')} /></Field>
        <Field label="Próxima ação" className="sm:col-span-2"><Input value={f.next_action ?? ''} onChange={set('next_action')} placeholder="Ex.: Ligar para propor horário" /></Field>
        <Field label="Data da próxima ação"><Input type="datetime-local" value={f.next_action_at ?? ''} onChange={set('next_action_at')} /></Field>
        {err && <div className="sm:col-span-2"><ErrorBox message={err} /></div>}
      </form>
    </Modal>
  )
}

function LeadDetail({ lead, data, cid, canEdit, onClose, onEdit, onMove, onChanged }: { lead: Lead; data: Data; cid: string; canEdit: boolean; onClose(): void; onEdit(): void; onMove(l: Lead, s: LeadStage, x?: Partial<Lead>): Promise<void>; onChanged(): void }) {
  const toast = useToast(); const nav = useNavigate()
  const [note, setNote] = useState(''), [kind, setKind] = useState('nota'), [busy, setBusy] = useState(false), [lost, setLost] = useState('')
  const acts = useLoad(() => db.list<LeadActivity>('lead_activities', { eq: { lead_id: lead.id }, order: ['created_at', 'desc'] }), [lead.id, lead.stage])
  const addNote = async () => {
    if (!note.trim()) return
    setBusy(true)
    try { await db.insert('lead_activities', { clinic_id: cid, lead_id: lead.id, kind, note: note.trim() }); await db.update('leads', { id: lead.id }, { last_contact_at: new Date().toISOString() }); setNote(''); acts.reload(true); onChanged() }
    catch (e) { toast('err', dbError(e)) } finally { setBusy(false) }
  }
  const convert = async () => {
    setBusy(true)
    try {
      const p = await db.insert<{ id: string }>('patients', { clinic_id: cid, name: lead.name, phone: lead.phone, source: lead.source, status: 'ativo' })
      await db.update('leads', { id: lead.id }, { patient_id: p.id })
      toast('ok', 'Paciente criado a partir do lead'); onChanged(); onClose()
    } catch (e) { toast('err', dbError(e)) } finally { setBusy(false) }
  }
  const member = (id?: string | null) => data.members.find((m) => m.user_id === id)?.full_name ?? 'Sistema'
  return (
    <Modal open onClose={onClose} title={lead.name} wide footer={canEdit && <><Button variant="outline" onClick={onEdit}>Editar</Button>{!lead.patient_id ? <Button variant="navy" loading={busy} onClick={convert}><UserCheck className="h-4 w-4" />Converter em paciente</Button> : <Button variant="navy" onClick={() => nav('/agenda', { state: { patientId: lead.patient_id, leadId: lead.id } })}>Agendar consulta</Button>}</>}>
      <div className="grid gap-6 md:grid-cols-[1fr_1.2fr]">
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2"><Badge className="bg-navy-50 text-navy">{STAGE_LABEL[lead.stage]}</Badge><Badge className={TEMP[lead.temperature].cls}>{TEMP[lead.temperature].label}</Badge>{lead.patient_id && <Badge className="bg-go-100 text-go-700">Paciente</Badge>}</div>
          <dl className="grid grid-cols-[110px_1fr] gap-y-2">
            <dt className="text-ink-500">Telefone</dt><dd className="font-semibold"><a href={`tel:${lead.phone}`} className="inline-flex items-center gap-1 hover:text-navy"><Phone className="h-3.5 w-3.5" />{lead.phone}</a></dd>
            <dt className="text-ink-500">Origem</dt><dd>{SOURCES[lead.source]}</dd>
            <dt className="text-ink-500">Serviço</dt><dd>{data.services.find((s) => s.id === lead.service_id)?.name ?? '—'}</dd>
            <dt className="text-ink-500">Valor</dt><dd className="font-bold text-navy">{kz(lead.estimated_value)}</dd>
            <dt className="text-ink-500">Responsável</dt><dd>{member(lead.owner_id)}</dd>
            <dt className="text-ink-500">Criado</dt><dd>{fmtDateTime(lead.created_at)}</dd>
            <dt className="text-ink-500">Último contacto</dt><dd>{fmtDateTime(lead.last_contact_at)}</dd>
            <dt className="text-ink-500">Próxima ação</dt><dd>{lead.next_action ?? '—'}{lead.next_action_at && <span className="block text-xs text-ink-500">{fmtDateTime(lead.next_action_at)}</span>}</dd>
            {lead.lost_reason && <><dt className="text-ink-500">Motivo perda</dt><dd className="text-rose-700">{lead.lost_reason}</dd></>}
          </dl>
          {canEdit && <>
            <Field label="Mover para"><Select value={lead.stage} onChange={(e) => onMove(lead, e.target.value as LeadStage)}>{STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}{lead.stage === 'perdido' && <option value="perdido">Perdido</option>}</Select></Field>
            {lead.stage !== 'perdido' && <div className="flex gap-2"><Input value={lost} onChange={(e) => setLost(e.target.value)} placeholder="Motivo da perda" /><Button variant="outline" disabled={!lost.trim()} onClick={() => onMove(lead, 'perdido', { lost_reason: lost.trim() })}><XCircle className="h-4 w-4" />Perdido</Button></div>}
          </>}
        </div>
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-500">Histórico</p>
          {canEdit && <div className="mb-3 space-y-2 rounded-lg border border-ink-200 p-2">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Registar contacto ou nota…" rows={2} />
            <div className="flex justify-between gap-2"><Select value={kind} onChange={(e) => setKind(e.target.value)} className="h-8 w-36 text-xs"><option value="nota">Nota</option><option value="chamada">Chamada</option><option value="mensagem">Mensagem</option></Select><Button size="sm" loading={busy} onClick={addNote}><MessageSquare className="h-3.5 w-3.5" />Registar</Button></div>
          </div>}
          {acts.loading ? <Spinner /> : (
            <ol className="relative max-h-80 space-y-3 overflow-y-auto border-l border-ink-200 pl-4">
              {(acts.data ?? []).map((a) => (
                <li key={a.id} className="relative text-sm"><span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-navy" />
                  <p className="text-xs text-ink-500">{fmtDateTime(a.created_at)} · {member(a.author_id)} · {a.kind}</p>
                  <p className="text-ink-900">{a.kind === 'mudanca_estado' ? <>Estado: {STAGE_LABEL[a.from_stage!]} → <b>{STAGE_LABEL[a.to_stage!]}</b></> : a.note}</p>
                </li>))}
              {acts.data?.length === 0 && <p className="text-sm text-ink-500">Sem histórico.</p>}
            </ol>
          )}
        </div>
      </div>
    </Modal>
  )
}
