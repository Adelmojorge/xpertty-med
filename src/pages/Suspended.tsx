import { Ban } from 'lucide-react'
import { db } from '../data/source'
import { useAuth } from '../hooks/useAuth'
import { Button, Card, Logo } from '../components/ui'

export default function Suspended() {
  const { clinic, clinics, setClinicId } = useAuth()
  const others = clinics.filter((c) => c.id !== clinic?.id && c.status !== 'suspensa')
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink-50 px-4">
      <div className="w-full max-w-md">
        <div className="mb-6"><Logo /></div>
        <Card className="p-8 text-center">
          <span className="inline-flex rounded-full bg-rose-50 p-3 text-rose-600"><Ban className="h-6 w-6" /></span>
          <h1 className="mt-4 text-xl font-extrabold">Acesso suspenso</h1>
          <p className="mt-2 text-sm text-ink-500">O acesso de <b>{clinic?.name}</b> à Xpertty Med está suspenso. Os dados estão guardados em segurança. Contacte a equipa Xpertty para reativar.</p>
          {others.length > 0 && <div className="mt-5 space-y-2">{others.map((c) => <Button key={c.id} variant="outline" className="w-full" onClick={() => setClinicId(c.id)}>Abrir {c.name}</Button>)}</div>}
          <Button variant="ghost" className="mt-4" onClick={() => db.signOut()}>Terminar sessão</Button>
        </Card>
      </div>
    </div>
  )
}
