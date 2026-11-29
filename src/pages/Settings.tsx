import { useState } from 'react'
import { Building2, FlaskConical, Plus, Trash2 } from 'lucide-react'
import { db, isDemo } from '../data/source'
import { useClinic } from '../hooks/useAuth'
import { useLoad } from '../hooks/useLoad'
import type { Category, Clinic, Member, Professional, Service } from '../lib/types'
import { dbError, kz, SPECIALTY } from '../lib/format'
import { generateDemo } from '../data/seed'
import { Badge, Button, Card, CardHeader, ConfirmButton, ErrorBox, Field, Input, Modal, NoAccess, PageHeader, Select, Spinner, Tabs, useToast } from '../components/ui'

export default function Settings() {
  const { cid, can, clinic, refresh, member, setClinicId } = useClinic()
  const toast = useToast()
  const [tab, setTab] = useState<'clinica' | 'servicos' | 'profissionais' | 'categorias' | 'dados'>('clinica')
  const [f, setF] = useState<Partial<Clinic>>(clinic)
  const [busy, setBusy] = useState<string | null>(null)
  const [newClinic, setNewClinic] = useState(false)
  const cat = useLoad(async () => {
    const eq = { clinic_id: cid }
    const [services, profs, cats, members] = await Promise.all([db.list<Service>('services', { eq, order: ['name', 'asc'] }), db.list<Professional>('professionals', { eq }), db.list<Category>('financial_categories', { eq }), db.list<Member>('clinic_members', { eq })])
    return { services, profs, cats, members }
  }, [cid])
  if (!can('settings.manage')) return <NoAccess what="configurações" />

  const saveClinic = async () => {
    if (!f.name?.trim()) return toast('err', 'O nome é obrigatório.')
    if (Number(f.opening_hour) >= Number(f.closing_hour)) return toast('err', 'A hora de abertura deve ser anterior ao fecho.')
    setBusy('clinic')
    try { await db.update('clinics', { id: cid }, { name: f.name.trim(), nif: f.nif || null, specialty: f.specialty, city: f.city, phone: f.phone, email: f.email, address: f.address, monthly_goal: Number(f.monthly_goal) || 0, max_discount_pct: Math.min(100, Math.max(0, Number(f.max_discount_pct) || 0)), opening_hour: Number(f.opening_hour), closing_hour: Number(f.closing_hour) }); await refresh(); toast('ok', 'Configurações guardadas') }
    catch (e) { toast('err', dbError(e)) } finally { setBusy(null) }
  }
  const loadDemo = async () => {
    if (!cat.data) return
    setBusy('demo')
    try {
      const g = generateDemo({ clinicId: cid, ownerId: member.user_id, staffIds: cat.data.members.map((m) => m.user_id), categories: cat.data.cats, seed: Date.now() % 1000 })
      for (const t of ['services', 'professionals', 'patients', 'leads', 'lead_activities', 'appointments', 'quotes', 'quote_items', 'transactions'] as const) await db.insertMany(t, g[t] as any)
      await db.insertMany('payments', g.payments)
      await db.update('clinics', { id: cid }, { has_demo_data: true }); await refresh(); cat.reload(true); toast('ok', 'Dados de demonstração carregados (marcados como fictícios)')
    } catch (e) { toast('err', dbError(e)) } finally { setBusy(null) }
  }
  const clearDemo = async () => {
    setBusy('clear'); try { await db.rpc('clear_demo_data', { _clinic: cid }); await refresh(); toast('ok', 'Dados de demonstração removidos') } catch (e) { toast('err', dbError(e)) } finally { setBusy(null) }
  }

  return (
    <div>
      <PageHeader title="Configurações" subtitle="Dados da clínica, catálogo, profissionais e preferências." actions={member.role === 'owner' && <Button variant="outline" onClick={() => setNewClinic(true)}><Building2 className="h-4 w-4" />Nova clínica</Button>} />
      <div className="mb-4 overflow-x-auto"><Tabs value={tab} onChange={setTab} items={[{ id: 'clinica', label: 'Clínica' }, { id: 'servicos', label: 'Serviços' }, { id: 'profissionais', label: 'Profissionais' }, { id: 'categorias', label: 'Categorias financeiras' }, { id: 'dados', label: 'Dados de demonstração' }]} /></div>

      {tab === 'clinica' && (
        <Card><CardHeader title="Dados da clínica" subtitle="Isolados das restantes clínicas da plataforma." />
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Nome"><Input value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="NIF"><Input value={f.nif ?? ''} onChange={(e) => setF({ ...f, nif: e.target.value })} /></Field>
            <Field label="Especialidade"><Select value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })}>{Object.entries(SPECIALTY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Telefone"><Input value={f.phone ?? ''} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
            <Field label="Email"><Input value={f.email ?? ''} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
            <Field label="Cidade"><Input value={f.city ?? ''} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
            <Field label="Morada" className="sm:col-span-2 lg:col-span-3"><Input value={f.address ?? ''} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
            <Field label="Moeda"><Input disabled value="Kwanza (AOA · Kz)" /></Field>
            <Field label="Meta de receita mensal (Kz)" hint={f.monthly_goal ? kz(Number(f.monthly_goal)) : undefined}><Input type="number" min={0} value={f.monthly_goal ?? 0} onChange={(e) => setF({ ...f, monthly_goal: Number(e.target.value) })} /></Field>
            <Field label="Desconto máximo sem autorização (%)"><Input type="number" min={0} max={100} value={f.max_discount_pct ?? 10} onChange={(e) => setF({ ...f, max_discount_pct: Number(e.target.value) })} /></Field>
            <Field label="Abertura (hora)"><Input type="number" min={0} max={23} value={f.opening_hour ?? 8} onChange={(e) => setF({ ...f, opening_hour: Number(e.target.value) })} /></Field>
            <Field label="Fecho (hora)"><Input type="number" min={1} max={24} value={f.closing_hour ?? 19} onChange={(e) => setF({ ...f, closing_hour: Number(e.target.value) })} /></Field>
          </div>
          <div className="flex justify-end border-t border-ink-100 px-5 py-3"><Button loading={busy === 'clinic'} onClick={saveClinic}>Guardar</Button></div>
        </Card>
      )}
      {tab !== 'clinica' && tab !== 'dados' && (cat.loading ? <Spinner /> : cat.error || !cat.data ? <ErrorBox message={cat.error ?? ''} onRetry={cat.reload} /> : (
        tab === 'servicos' ? <Crud title="Serviços" table="services" cid={cid} rows={cat.data.services} reload={() => cat.reload(true)}
          cols={[{ k: 'name', label: 'Nome' }, { k: 'category', label: 'Categoria' }, { k: 'price', label: 'Preço (Kz)', type: 'number', fmt: (v) => kz(v) }, { k: 'duration_min', label: 'Duração (min)', type: 'number' }]} blank={{ name: '', category: '', price: 0, duration_min: 30, active: true }} />
        : tab === 'profissionais' ? <Crud title="Profissionais" table="professionals" cid={cid} rows={cat.data.profs} reload={() => cat.reload(true)}
          cols={[{ k: 'name', label: 'Nome' }, { k: 'specialty', label: 'Especialidade' }, { k: 'color', label: 'Cor', type: 'color' }, { k: 'user_id', label: 'Utilizador associado', options: [['', '—'], ...cat.data.members.map((m) => [m.user_id, m.full_name] as [string, string])], fmt: (v) => cat.data!.members.find((m) => m.user_id === v)?.full_name ?? '—' }]} blank={{ name: '', specialty: '', color: '#0033CC', user_id: '', active: true }} />
        : <Crud title="Categorias financeiras" table="financial_categories" cid={cid} rows={cat.data.cats} reload={() => cat.reload(true)} noActive
          cols={[{ k: 'kind', label: 'Tipo', options: [['receita', 'Receita'], ['despesa', 'Despesa']], fmt: (v) => v === 'receita' ? 'Receita' : 'Despesa' }, { k: 'name', label: 'Nome' }]} blank={{ kind: 'despesa', name: '' }} />
      ))}
      {tab === 'dados' && (
        <Card className="p-6">
          <div className="flex items-start gap-4"><span className="rounded-xl bg-amber-50 p-3 text-amber-700"><FlaskConical className="h-6 w-6" /></span>
            <div className="flex-1 text-sm">
              <p className="font-bold">Dados de demonstração</p>
              <p className="mt-1 text-ink-500">Registos fictícios (pacientes, leads, agenda, orçamentos e movimentos) para explorar o sistema. Ficam marcados com <code>is_demo</code>, a app mostra uma faixa de aviso e podem ser removidos sem afetar dados reais.</p>
              <p className="mt-3">Estado: {clinic.has_demo_data ? <Badge className="bg-amber-50 text-amber-800">Contém dados de demonstração</Badge> : <Badge>Sem dados de demonstração</Badge>}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {!clinic.has_demo_data && <Button variant="navy" loading={busy === 'demo'} onClick={loadDemo}>Carregar dados de demonstração</Button>}
                {clinic.has_demo_data && <ConfirmButton variant="danger" loading={busy === 'clear'} onConfirm={clearDemo} confirmLabel="Confirmar remoção (dados reais não são afetados)"><Trash2 className="h-4 w-4" />Remover dados de demonstração</ConfirmButton>}
                {isDemo && <ConfirmButton variant="outline" onConfirm={() => { db.resetDemo?.(); location.reload() }} confirmLabel="Confirmar reposição">Repor ambiente de demonstração</ConfirmButton>}
              </div>
            </div>
          </div>
        </Card>
      )}
      {newClinic && <NewClinic onClose={() => setNewClinic(false)} onDone={async (id) => { setNewClinic(false); await refresh(); setClinicId(id) }} />}
    </div>
  )
}

type Col = { k: string; label: string; type?: string; options?: [string, string][]; fmt?: (v: any) => string }
function Crud({ title, table, cid, rows, cols, blank, reload, noActive }: { title: string; table: string; cid: string; rows: any[]; cols: Col[]; blank: Record<string, any>; reload(): void; noActive?: boolean }) {
  const toast = useToast()
  const [edit, setEdit] = useState<Record<string, any> | null>(null), [busy, setBusy] = useState(false)
  const save = async () => {
    if (!edit) return
    if (!String(edit.name ?? '').trim()) return toast('err', 'O nome é obrigatório.')
    setBusy(true)
    const row = Object.fromEntries(cols.map((c) => [c.k, c.type === 'number' ? Number(edit[c.k]) : edit[c.k] === '' ? null : edit[c.k]]))
    if (!noActive) row.active = edit.active
    try { edit.id ? await db.update(table, { id: edit.id }, row) : await db.insert(table, { ...row, clinic_id: cid }); setEdit(null); reload(); toast('ok', 'Guardado') }
    catch (e) { toast('err', dbError(e)) } finally { setBusy(false) }
  }
  return (
    <Card className="overflow-x-auto">
      <CardHeader title={title} action={<Button size="sm" onClick={() => setEdit({ ...blank })}><Plus className="h-3.5 w-3.5" />Adicionar</Button>} />
      <table className="w-full min-w-[560px] text-sm">
        <thead className="bg-ink-50 text-left text-xs text-ink-500"><tr>{cols.map((c) => <th key={c.k} className="px-4 py-2.5 font-semibold">{c.label}</th>)}{!noActive && <th className="px-4 py-2.5">Estado</th>}<th /></tr></thead>
        <tbody className="divide-y divide-ink-100">{rows.map((r) => (
          <tr key={r.id}>{cols.map((c) => <td key={c.k} className="px-4 py-2.5">{c.type === 'color' ? <span className="inline-block h-4 w-4 rounded-full align-middle" style={{ background: r[c.k] }} /> : c.fmt ? c.fmt(r[c.k]) : r[c.k] ?? '—'}</td>)}
            {!noActive && <td className="px-4 py-2.5">{r.active ? <Badge className="bg-go-100 text-go-700">Ativo</Badge> : <Badge>Inativo</Badge>}</td>}
            <td className="px-4 py-2.5 text-right"><Button size="sm" variant="ghost" onClick={() => setEdit({ ...r, user_id: r.user_id ?? '' })}>Editar</Button></td></tr>))}</tbody>
      </table>
      {edit && <Modal open onClose={() => setEdit(null)} title={edit.id ? `Editar` : `Adicionar`} footer={<><Button variant="outline" onClick={() => setEdit(null)}>Cancelar</Button><Button loading={busy} onClick={save}>Guardar</Button></>}>
        <div className="grid gap-4">{cols.map((c) => <Field key={c.k} label={c.label}>{c.options ? <Select value={edit[c.k] ?? ''} onChange={(e) => setEdit({ ...edit, [c.k]: e.target.value })}>{c.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select> : <Input type={c.type ?? 'text'} value={edit[c.k] ?? ''} onChange={(e) => setEdit({ ...edit, [c.k]: e.target.value })} className={c.type === 'color' ? 'h-10 w-20 p-1' : undefined} />}</Field>)}
          {!noActive && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-navy" checked={!!edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />Ativo</label>}</div>
      </Modal>}
    </Card>
  )
}

function NewClinic({ onClose, onDone }: { onClose(): void; onDone(id: string): void }) {
  const { member } = useClinic(); const toast = useToast()
  const [name, setName] = useState(''), [spec, setSpec] = useState('medica'), [city, setCity] = useState('Luanda'), [busy, setBusy] = useState(false)
  const go = async () => { if (name.trim().length < 2) return toast('err', 'Indique o nome.'); setBusy(true); try { const id = await db.rpc<string>('create_clinic', { _name: name.trim(), _specialty: spec, _city: city, _phone: '', _owner_name: member.full_name }); toast('ok', 'Clínica criada'); onDone(id) } catch (e) { toast('err', dbError(e)) } finally { setBusy(false) } }
  return (
    <Modal open onClose={onClose} title="Nova clínica" footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button loading={busy} onClick={go}>Criar</Button></>}>
      <p className="mb-4 text-sm text-ink-500">Cada clínica tem dados totalmente separados. Pode alternar entre clínicas no menu lateral.</p>
      <div className="grid gap-4"><Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Especialidade"><Select value={spec} onChange={(e) => setSpec(e.target.value)}>{Object.entries(SPECIALTY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Cidade"><Input value={city} onChange={(e) => setCity(e.target.value)} /></Field></div>
    </Modal>
  )
}
