import { useState, type FormEvent } from 'react'
import { KeyRound } from 'lucide-react'
import { db, setRecovering } from '../data/source'
import { useAuth } from '../hooks/useAuth'
import { dbError } from '../lib/format'
import { Button, Card, ErrorBox, Field, Input, Logo } from '../components/ui'

/** Ecrã mostrado depois de abrir o link de recuperação enviado por email. */
export default function NewPassword() {
  const { user, refresh } = useAuth()
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [done, setDone] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    if (pw.length < 8) return setErr('A palavra-passe deve ter pelo menos 8 caracteres.')
    if (pw !== pw2) return setErr('As palavras-passe não coincidem.')
    setBusy(true)
    try { await db.updatePassword(pw); setDone(true) } catch (x) { setErr(dbError(x)) } finally { setBusy(false) }
  }
  const finish = async () => { setRecovering(false); location.hash = '#/'; await refresh() }
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink-50 px-4">
      <div className="w-full max-w-md">
        <div className="mb-6"><Logo /></div>
        <Card className="p-6 sm:p-8">
          <span className="inline-flex rounded-xl bg-navy-50 p-2.5 text-navy"><KeyRound className="h-5 w-5" /></span>
          <h1 className="mt-4 text-2xl font-extrabold">Definir nova palavra-passe</h1>
          <p className="mt-1 text-sm text-ink-500">Conta: <b>{user?.email}</b></p>
          {done ? (
            <div className="mt-6 space-y-4">
              <div className="rounded-lg bg-go-50 p-3 text-sm text-go-700">Palavra-passe alterada com sucesso.</div>
              <Button className="w-full" onClick={finish}>Continuar para a Xpertty Med</Button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
              <Field label="Nova palavra-passe" hint="Mínimo de 8 caracteres."><Input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus /></Field>
              <Field label="Repetir palavra-passe"><Input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
              {err && <ErrorBox message={err} />}
              <Button type="submit" loading={busy} className="w-full">Guardar nova palavra-passe</Button>
              <button type="button" onClick={() => { setRecovering(false); db.signOut() }} className="w-full text-center text-sm font-semibold text-ink-500 hover:text-navy">Cancelar</button>
            </form>
          )}
        </Card>
      </div>
    </div>
  )
}
