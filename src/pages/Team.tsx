import { useState } from 'react'
import { Check, Mail, Minus, UserPlus } from 'lucide-react'
import { db } from '../data/source'
import { useClinic } from '../hooks/useAuth'
import { useLoad } from '../hooks/useLoad'
import type { Invitation, Member, Role } from '../lib/types'
import { can as canRole, ROLE_LABEL, type Perm } from '../lib/permissions'
import { dbError, fmtDate } from '../lib/format'
import { Badge, Button, Card, CardHeader, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, useToast } from '../components/ui'

const ROLES: Role[] = ['owner', 'admin', 'receptionist', 'professional', 'finance']
const MATRIX: [string, Perm][] = [['Dashboard financeiro', 'dashboard.finance'], ['CRM comercial', 'crm.edit'], ['Editar pacientes', 'patients.edit'], ['Gerir agenda', 'agenda.edit'], ['Criar orçamentos', 'quotes.edit'], ['Autorizar descontos', 'quotes.authorize_discount'], ['Financeiro', 'finance.edit'], ['Gerir equipa', 'team.manage'], ['Automações', 'automation.manage'], ['Configurações', 'settings.manage']]

export default function Team() {
  const { cid, can, member: me } = useClinic()
  const toast = useToast()
  const [inviting, setInviting] = useState(false), [edit, setEdit] = useState<Member | null>(null)
  const { data, loading, error, reload } = useLoad(async () => {
    const members = await db.list<Member>('clinic_members', { eq: { clinic_id: cid }, order: ['created_at', 'asc'] })
    const invites = can('team.manage') ? await db.list<Invitation>('clinic_invitations', { eq: { clinic_id: cid, accepted_at: null } }) : []
    return { members, invites }
  }, [cid])
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? ''} onRetry={reload} />

  return (
    <div>
      <PageHeader title="Equipa" subtitle="Utilizadores da clínica e permissões por função." actions={can('team.manage') && <Button onClick={() => setInviting(true)}><UserPlus className="h-4 w-4" />Convidar</Button>} />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-ink-50 text-left text-xs text-ink-500"><tr>{['Nome', 'Email', 'Função', 'Acesso clínico', 'Estado', 'Desde', ''].map((h) => <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-ink-100">{data.members.map((m) => (
            <tr key={m.user_id}>
              <td className="px-4 py-3 font-semibold"><span className="mr-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-navy-50 text-xs font-bold text-navy">{m.full_name[0]}</span>{m.full_name}{m.user_id === me.user_id && <span className="ml-1 text-xs text-ink-500">(você)</span>}</td>
              <td className="px-4 py-3 text-ink-700">{m.email}</td><td className="px-4 py-3"><Badge className={m.role === 'owner' ? 'bg-navy text-white' : 'bg-navy-50 text-navy'}>{ROLE_LABEL[m.role]}</Badge></td>
              <td className="px-4 py-3">{m.clinical_access ? <Badge className="bg-go-100 text-go-700">Sim</Badge> : <span className="text-ink-300">Não</span>}</td>
              <td className="px-4 py-3">{m.active ? 'Ativo' : <span className="text-rose-600">Inativo</span>}</td><td className="px-4 py-3 text-ink-500">{fmtDate(m.created_at)}</td>
              <td className="px-4 py-3 text-right">{can('team.manage') && m.user_id !== me.user_id && (m.role !== 'owner' || me.role === 'owner') && <Button size="sm" variant="outline" onClick={() => setEdit(m)}>Editar</Button>}</td>
            </tr>))}</tbody>
        </table>
      </Card>

      {data.invites.length > 0 && <Card className="mt-6"><CardHeader title="Convites pendentes" subtitle="A pessoa cria conta com este email e entra automaticamente na clínica." />
        <ul className="divide-y divide-ink-100">{data.invites.map((i) => (
          <li key={i.id} className="flex items-center gap-3 px-5 py-3 text-sm"><Mail className="h-4 w-4 text-ink-300" /><span className="flex-1"><b>{i.full_name}</b> · {i.email}</span><Badge>{ROLE_LABEL[i.role]}</Badge>
            <Button size="sm" variant="ghost" onClick={async () => { try { await db.remove('clinic_invitations', { id: i.id }); reload(true) } catch (e) { toast('err', dbError(e)) } }}>Cancelar</Button></li>))}</ul>
      </Card>}

      <Card className="mt-6 overflow-x-auto"><CardHeader title="Permissões por função" subtitle="Aplicadas na base de dados (Row Level Security), não só na interface." />
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-ink-500"><tr><th className="px-5 py-2.5">Área</th>{ROLES.map((r) => <th key={r} className="px-3 py-2.5 text-center">{ROLE_LABEL[r]}</th>)}</tr></thead>
          <tbody className="divide-y divide-ink-100">{MATRIX.map(([label, p]) => (
            <tr key={p}><td className="px-5 py-2">{label}</td>{ROLES.map((r) => <td key={r} className="px-3 py-2 text-center">{canRole(r, p) ? <Check className="mx-auto h-4 w-4 text-go-700" /> : <Minus className="mx-auto h-4 w-4 text-ink-300" />}</td>)}</tr>))}
            <tr><td className="px-5 py-2">Registos clínicos</td><td colSpan={5} className="px-3 py-2 text-center text-xs text-ink-500">Só membros com “acesso clínico” ativo, independentemente da função</td></tr>
          </tbody>
        </table>
      </Card>

      {inviting && <InviteForm cid={cid} onClose={() => setInviting(false)} onSaved={() => { setInviting(false); reload(true) }} />}
      {edit && <EditMember m={edit} isOwner={me.role === 'owner'} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(true) }} />}
    </div>
  )
}

function InviteForm({ cid, onClose, onSaved }: { cid: string; onClose(): void; onSaved(): void }) {
  const toast = useToast()
  const [f, setF] = useState({ full_name: '', email: '', role: 'receptionist' as Role, clinical_access: false })
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null)
  const submit = async () => {
    setErr(null)
    if (f.full_name.trim().length < 2) return setErr('Indique o nome.')
    if (!/^\S+@\S+\.\S+$/.test(f.email)) return setErr('Email inválido.')
    setBusy(true)
    try { await db.insert('clinic_invitations', { clinic_id: cid, ...f, email: f.email.trim().toLowerCase(), full_name: f.full_name.trim() }); toast('ok', 'Convite criado. Partilhe o link de registo com a pessoa.'); onSaved() }
    catch (x) { setErr(dbError(x)) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Convidar membro" footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={busy} onClick={submit}>Criar convite</Button></>}>
      <div className="grid gap-4">
        <Field label="Nome"><Input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
        <Field label="Email" hint="Ao criar conta com este email, a pessoa entra na clínica com a função escolhida."><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Função"><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role, clinical_access: e.target.value === 'professional' })}>{ROLES.filter((r) => r !== 'owner').map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-navy" checked={f.clinical_access} onChange={(e) => setF({ ...f, clinical_access: e.target.checked })} />Acesso a registos clínicos</label>
        {err && <ErrorBox message={err} />}
      </div>
    </Modal>
  )
}

function EditMember({ m, isOwner, onClose, onSaved }: { m: Member; isOwner: boolean; onClose(): void; onSaved(): void }) {
  const toast = useToast()
  const [f, setF] = useState({ role: m.role, clinical_access: m.clinical_access, active: m.active })
  const [busy, setBusy] = useState(false)
  const save = async () => { setBusy(true); try { await db.update('clinic_members', { clinic_id: m.clinic_id, user_id: m.user_id }, f); toast('ok', 'Membro atualizado'); onSaved() } catch (e) { toast('err', dbError(e)) } finally { setBusy(false) } }
  return (
    <Modal open onClose={onClose} title={m.full_name} footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={busy} onClick={save}>Guardar</Button></>}>
      <div className="grid gap-4">
        <Field label="Função"><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{ROLES.filter((r) => r !== 'owner' || isOwner).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-navy" checked={f.clinical_access} onChange={(e) => setF({ ...f, clinical_access: e.target.checked })} />Acesso a registos clínicos</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-navy" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Ativo (desmarque para retirar o acesso)</label>
      </div>
    </Modal>
  )
}
