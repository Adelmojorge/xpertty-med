import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Ban, Building2, CalendarDays, Crown, Eye, PlayCircle, Search, Trash2, UserPlus, Users, Wallet } from 'lucide-react'
import { db } from '../data/source'
import { useAuth } from '../hooks/useAuth'
import { useLoad } from '../hooks/useLoad'
import { dbError, fmtDate, fmtDateTime, kz, SPECIALTY } from '../lib/format'
import { ROLE_LABEL } from '../lib/permissions'
import type { Role } from '../lib/types'
import { Badge, Button, Card, CardHeader, Empty, ErrorBox, Field, Input, Modal, NoAccess, PageHeader, Select, Spinner, Stat, Tabs, Textarea, cx, useToast } from '../components/ui'

type Overview = { clinicas: number; ativas: number; suspensas: number; utilizadores: number; novos_7d: number; pacientes: number; consultas_30d: number; receita_30d: number }
type AdminClinic = { id: string; name: string; specialty: string; city: string | null; phone: string | null; status: 'ativa' | 'suspensa'; plan: string; admin_notes: string | null; has_demo_data: boolean; created_at: string; owner_name: string | null; owner_email: string | null; members: number; patients: number; appointments_30d: number; revenue_30d: number; last_activity: string | null }
type AdminUser = { id: string; email: string; full_name: string; created_at: string | null; last_sign_in_at: string | null; confirmed: boolean; is_admin: boolean; clinics: { id: string; name: string; role: Role; active: boolean }[] }

const PLANS: Record<string, string> = { teste: 'Teste', essencial: 'Essencial', profissional: 'Profissional', premium: 'Premium' }

export default function Admin() {
  const { isPlatformAdmin, setClinicId, refresh } = useAuth()
  const toast = useToast(); const nav = useNavigate()
  const [tab, setTab] = useState<'clinicas' | 'utilizadores'>('clinicas')
  const [q, setQ] = useState(''), [status, setStatus] = useState('')
  const [edit, setEdit] = useState<AdminClinic | null>(null), [del, setDel] = useState<AdminClinic | null>(null)
  const { data, loading, error, reload } = useLoad(async () => {
    const [ov, clinics, users] = await Promise.all([db.rpc<Overview>('admin_overview', {}), db.rpc<AdminClinic[]>('admin_clinics', {}), db.rpc<AdminUser[]>('admin_users', {})])
    return { ov, clinics, users }
  }, [])
  const clinics = useMemo(() => (data?.clinics ?? []).filter((c) =>
    (!status || c.status === status) && (!q || `${c.name} ${c.owner_email ?? ''} ${c.owner_name ?? ''} ${c.city ?? ''}`.toLowerCase().includes(q.toLowerCase()))), [data, q, status])
  const users = useMemo(() => (data?.users ?? []).filter((u) => !q || `${u.email} ${u.full_name}`.toLowerCase().includes(q.toLowerCase())), [data, q])

  if (!isPlatformAdmin) return <NoAccess what="este painel" />
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? ''} onRetry={reload} />
  const { ov } = data

  const viewAs = (c: AdminClinic) => { setClinicId(c.id); nav('/'); toast('ok', `A ver ${c.name} como clínica`) }
  const quick = async (c: AdminClinic, patch: { status?: string; plan?: string }) => {
    try { await db.rpc('admin_update_clinic', { _id: c.id, _status: patch.status ?? null, _plan: patch.plan ?? null, _notes: c.admin_notes }); toast('ok', 'Clínica atualizada'); reload(true); refresh() }
    catch (e) { toast('err', dbError(e)) }
  }

  return (
    <div>
      <PageHeader title="Modo Deus" subtitle="Administração da plataforma Xpertty Med: todas as clínicas e utilizadores." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Clínicas" value={ov.clinicas} sub={`${ov.ativas} ativas · ${ov.suspensas} suspensas`} icon={<Building2 className="h-4 w-4" />} />
        <Stat label="Utilizadores" value={ov.utilizadores} sub={`${ov.novos_7d} novos nos últimos 7 dias`} icon={<Users className="h-4 w-4" />} tone="go" />
        <Stat label="Consultas (30 dias)" value={ov.consultas_30d} sub={`${ov.pacientes} pacientes reais`} icon={<CalendarDays className="h-4 w-4" />} tone="ink" />
        <Stat label="Receita das clínicas (30 dias)" value={kz(ov.receita_30d)} sub="sem dados de demonstração" icon={<Wallet className="h-4 w-4" />} tone="amber" />
      </div>

      <Card className="mt-6">
        <div className="flex flex-col gap-3 border-b border-ink-100 p-3 md:flex-row md:items-center">
          <Tabs value={tab} onChange={setTab} items={[{ id: 'clinicas', label: `Clínicas (${data.clinics.length})` }, { id: 'utilizadores', label: `Utilizadores (${data.users.length})` }]} />
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === 'clinicas' ? 'Procurar clínica, proprietário, cidade…' : 'Procurar por email ou nome…'} className="pl-9" /></div>
          {tab === 'clinicas' && <Select value={status} onChange={(e) => setStatus(e.target.value)} className="md:w-40"><option value="">Todos os estados</option><option value="ativa">Ativas</option><option value="suspensa">Suspensas</option></Select>}
        </div>

        {tab === 'clinicas' ? (clinics.length === 0 ? <Empty title="Nenhuma clínica" /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-sm">
            <thead className="bg-ink-50 text-left text-xs text-ink-500"><tr>{['Clínica', 'Proprietário', 'Plano', 'Estado', 'Equipa', 'Pacientes', 'Consultas 30d', 'Receita 30d', 'Criada', ''].map((h) => <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-ink-100">{clinics.map((c) => (
              <tr key={c.id} className={cx(c.status === 'suspensa' && 'bg-rose-50/40')}>
                <td className="min-w-[180px] px-4 py-3"><p className="font-semibold">{c.name}</p><p className="text-xs text-ink-500">{SPECIALTY[c.specialty] ?? c.specialty} · {c.city ?? '—'}{c.has_demo_data && <span className="ml-1 text-amber-700">· demo</span>}</p></td>
                <td className="px-4 py-3"><p>{c.owner_name ?? '—'}</p><p className="text-xs text-ink-500">{c.owner_email ?? ''}</p></td>
                <td className="px-4 py-3"><div className="w-36"><Select value={c.plan} onChange={(e) => quick(c, { plan: e.target.value })} className="text-xs">{Object.entries(PLANS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></div></td>
                <td className="px-4 py-3">{c.status === 'ativa' ? <Badge className="bg-go-100 text-go-700">Ativa</Badge> : <Badge className="bg-rose-100 text-rose-700">Suspensa</Badge>}</td>
                <td className="px-4 py-3 tabular-nums">{c.members}</td><td className="px-4 py-3 tabular-nums">{c.patients}</td><td className="px-4 py-3 tabular-nums">{c.appointments_30d}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{kz(c.revenue_30d)}</td><td className="px-4 py-3 text-ink-500">{fmtDate(c.created_at)}</td>
                <td className="px-4 py-3"><div className="flex justify-end gap-1.5">
                  <Button size="sm" variant="navy" onClick={() => viewAs(c)} title="Ver como clínica"><Eye className="h-3.5 w-3.5" />Ver</Button>
                  <Button size="sm" variant="outline" onClick={() => setEdit(c)}>Gerir</Button>
                </div></td>
              </tr>))}</tbody>
          </table></div>
        )) : (users.length === 0 ? <Empty title="Nenhum utilizador" /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[860px] text-sm">
            <thead className="bg-ink-50 text-left text-xs text-ink-500"><tr>{['Utilizador', 'Clínicas e funções', 'Email confirmado', 'Registo', 'Último acesso'].map((h) => <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-ink-100">{users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3"><p className="font-semibold">{u.full_name || '—'} {u.is_admin && <Badge className="ml-1 bg-navy text-white"><Crown className="h-3 w-3" />Admin</Badge>}</p><p className="text-xs text-ink-500">{u.email}</p></td>
                <td className="px-4 py-3">{u.clinics.length === 0 ? <span className="text-xs text-ink-300">Sem clínica</span> : <div className="flex flex-wrap gap-1">{u.clinics.map((c) => <Badge key={c.id + c.role} className={c.active ? 'bg-navy-50 text-navy' : 'bg-ink-100 text-ink-500'}>{c.name} · {ROLE_LABEL[c.role]}</Badge>)}</div>}</td>
                <td className="px-4 py-3">{u.confirmed ? <Badge className="bg-go-100 text-go-700">Sim</Badge> : <Badge className="bg-amber-50 text-amber-700">Pendente</Badge>}</td>
                <td className="px-4 py-3 text-ink-500">{fmtDate(u.created_at)}</td><td className="px-4 py-3 text-ink-500">{fmtDateTime(u.last_sign_in_at)}</td>
              </tr>))}</tbody>
          </table></div>
        ))}
      </Card>

      <Card className="mt-6"><CardHeader title="Como funciona o Modo Deus" />
        <ul className="grid gap-3 p-5 text-sm text-ink-700 md:grid-cols-3">
          <li className="flex gap-2"><Eye className="mt-0.5 h-4 w-4 shrink-0 text-navy" />“Ver” abre qualquer clínica como se fosse o proprietário: dashboard, CRM, agenda, financeiro, equipa e configurações.</li>
          <li className="flex gap-2"><Ban className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />Uma clínica suspensa deixa de poder usar o sistema até ser reativada. Os dados ficam intactos.</li>
          <li className="flex gap-2"><UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-go-700" />Por proteção de dados de saúde, os registos clínicos (anamnese, evolução) continuam visíveis só aos profissionais da clínica.</li>
        </ul>
      </Card>

      {edit && <ManageClinic c={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(true); refresh() }} onDelete={() => { setDel(edit); setEdit(null) }} onView={() => viewAs(edit)} />}
      {del && <DeleteClinic c={del} onClose={() => setDel(null)} onDone={() => { setDel(null); reload(true); refresh() }} />}
    </div>
  )
}

function ManageClinic({ c, onClose, onSaved, onDelete, onView }: { c: AdminClinic; onClose(): void; onSaved(): void; onDelete(): void; onView(): void }) {
  const toast = useToast()
  const [f, setF] = useState({ status: c.status, plan: c.plan, notes: c.admin_notes ?? '' })
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try { await db.rpc('admin_update_clinic', { _id: c.id, _status: f.status, _plan: f.plan, _notes: f.notes || null }); toast('ok', 'Clínica atualizada'); onSaved() }
    catch (e) { toast('err', dbError(e)) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={c.name} footer={<><Button variant="ghost" className="mr-auto text-rose-600" onClick={onDelete}><Trash2 className="h-4 w-4" />Apagar</Button><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={busy} onClick={save}>Guardar</Button></>}>
      <dl className="mb-4 grid grid-cols-2 gap-3 rounded-xl bg-ink-50 p-3 text-sm">
        <div><dt className="text-xs text-ink-500">Proprietário</dt><dd className="font-semibold">{c.owner_name ?? '—'}</dd><dd className="text-xs text-ink-500">{c.owner_email}</dd></div>
        <div><dt className="text-xs text-ink-500">Telefone</dt><dd>{c.phone || '—'}</dd></div>
        <div><dt className="text-xs text-ink-500">Equipa / Pacientes</dt><dd>{c.members} / {c.patients}</dd></div>
        <div><dt className="text-xs text-ink-500">Última atividade</dt><dd>{fmtDateTime(c.last_activity)}</dd></div>
      </dl>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Estado"><Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as AdminClinic['status'] })}><option value="ativa">Ativa</option><option value="suspensa">Suspensa (bloqueia o acesso)</option></Select></Field>
        <Field label="Plano"><Select value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })}>{Object.entries(PLANS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Notas internas" hint="Visíveis só no Modo Deus." className="sm:col-span-2"><Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </div>
      <Button variant="navy" className="mt-4 w-full" onClick={onView}><PlayCircle className="h-4 w-4" />Entrar nesta clínica</Button>
    </Modal>
  )
}

function DeleteClinic({ c, onClose, onDone }: { c: AdminClinic; onClose(): void; onDone(): void }) {
  const toast = useToast()
  const [name, setName] = useState(''), [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    try { await db.rpc('admin_delete_clinic', { _id: c.id, _confirm_name: name }); toast('ok', `${c.name} apagada`); onDone() }
    catch (e) { toast('err', dbError(e)) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Apagar clínica" footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button variant="danger" loading={busy} disabled={name !== c.name} onClick={go}>Apagar definitivamente</Button></>}>
      <div className="space-y-3 text-sm">
        <p className="rounded-lg bg-rose-50 p-3 text-rose-800">Isto apaga <b>{c.name}</b> e <b>todos</b> os seus dados: pacientes, agenda, CRM, orçamentos, financeiro e equipa ({c.members} membros, {c.patients} pacientes). <b>Não pode ser desfeito.</b> As contas dos utilizadores continuam a existir.</p>
        <Field label={`Escreva o nome da clínica para confirmar: ${c.name}`}><Input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
      </div>
    </Modal>
  )
}
