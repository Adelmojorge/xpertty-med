import { useState, type FormEvent } from 'react'
import { db } from '../data/source'
import { useAuth } from '../hooks/useAuth'
import { dbError, SPECIALTY } from '../lib/format'
import { Button, Card, ErrorBox, Field, Input, Logo, Select } from '../components/ui'

const CITIES = ['Luanda', 'Benguela', 'Lobito', 'Huambo', 'Lubango', 'Cabinda', 'Malanje', 'Soyo', 'Namibe', 'Outra']

export default function Onboarding() {
  const { user, refresh, setClinicId } = useAuth()
  const [f, setF] = useState({ name: '', specialty: 'dentaria', city: 'Luanda', phone: '', owner: user?.name ?? '' })
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.value })

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    if (f.name.trim().length < 2) return setErr('Indique o nome da clínica.')
    if (f.owner.trim().length < 2) return setErr('Indique o nome do responsável.')
    if (f.phone && !/^[+\d\s]{9,16}$/.test(f.phone)) return setErr('Telefone inválido. Ex.: +244 923 000 000')
    setBusy(true)
    try {
      const id = await db.rpc<string>('create_clinic', { _name: f.name.trim(), _specialty: f.specialty, _city: f.city, _phone: f.phone, _owner_name: f.owner.trim() })
      setClinicId(id); await refresh()
    } catch (x) { setErr(dbError(x)) } finally { setBusy(false) }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-ink-50 px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex items-center justify-between"><Logo /><button onClick={() => db.signOut()} className="text-sm font-semibold text-ink-500 hover:text-ink-900">Sair</button></div>
        <Card className="p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-go-700">Passo 1 de 1</p>
          <h1 className="mt-1 text-2xl font-extrabold text-ink-900">Registar a sua clínica</h1>
          <p className="mt-1 text-sm text-ink-500">Criamos o espaço isolado da clínica com categorias financeiras e automações base. Moeda: Kwanza (Kz).</p>
          <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2" noValidate>
            <Field label="Nome da clínica" className="sm:col-span-2"><Input value={f.name} onChange={set('name')} placeholder="Ex.: Clínica Sorriso Talatona" /></Field>
            <Field label="Especialidade"><Select value={f.specialty} onChange={set('specialty')}>{Object.entries(SPECIALTY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Cidade"><Select value={f.city} onChange={set('city')}>{CITIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
            <Field label="Telefone da clínica"><Input value={f.phone} onChange={set('phone')} placeholder="+244 9XX XXX XXX" /></Field>
            <Field label="O seu nome (proprietário)"><Input value={f.owner} onChange={set('owner')} /></Field>
            {err && <div className="sm:col-span-2"><ErrorBox message={err} /></div>}
            <Button type="submit" loading={busy} className="sm:col-span-2">Criar clínica</Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
