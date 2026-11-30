import { useState, type FormEvent } from 'react'
import { BarChart3, CalendarCheck2, MessageCircle, ShieldCheck, Sparkles } from 'lucide-react'
import { db, isDemo, hasBackend, exitDemo } from '../data/source'
import { Link } from 'react-router-dom'
import { DEMO_ACCOUNTS, DEMO_ADMIN, DEMO_PASSWORD } from '../data/demo'
import { ROLE_LABEL } from '../lib/permissions'
import { dbError } from '../lib/format'
import { Button, ErrorBox, Field, Input, Logo, Tabs } from '../components/ui'

export default function Login({ initial = 'in' }: { initial?: 'in' | 'up' }) {
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>(initial)
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [name, setName] = useState('')
  const [busy, setBusy] = useState(false), [info, setInfo] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(() => { try { const m = sessionStorage.getItem('xpertty-auth-error'); sessionStorage.removeItem('xpertty-auth-error'); return m } catch { return null } })

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null); setInfo(null)
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Indique um email válido.')
    if (mode === 'forgot') {
      setBusy(true)
      try { await db.resetPassword(email); setInfo('Se existir uma conta com este email, enviámos um link para redefinir a palavra-passe. Verifique também a pasta de spam.') }
      catch (e) { setErr(dbError(e)) } finally { setBusy(false) }
      return
    }
    if (password.length < (mode === 'up' ? 8 : 1)) return setErr(mode === 'up' ? 'A palavra-passe deve ter pelo menos 8 caracteres.' : 'Indique a palavra-passe.')
    if (mode === 'up' && name.trim().length < 2) return setErr('Indique o seu nome.')
    setBusy(true)
    try {
      if (mode === 'in') await db.signIn(email, password)
      else { const r = await db.signUp(email, password, name.trim()); if (r.needsConfirmation) setInfo('Conta criada. Confirme o email que enviámos e depois entre.') }
    } catch (e) { setErr(dbError(e)) } finally { setBusy(false) }
  }
  const quick = async (e: string) => { setBusy(true); setErr(null); try { await db.signIn(e, DEMO_PASSWORD) } catch (x) { setErr(dbError(x)) } finally { setBusy(false) } }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-navy-950 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-navy/40 blur-3xl" />
        <div className="absolute -bottom-32 left-10 h-80 w-80 rounded-full bg-go/20 blur-3xl" />
        <Link to="/" className="relative"><Logo light /></Link>
        <div className="relative mt-auto max-w-lg">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-go">Gestão e crescimento para clínicas</p>
          <h1 className="text-4xl font-extrabold leading-tight">A sua clínica inteira, organizada num só sistema.</h1>
          <p className="mt-4 text-white/70">Comercial, agenda, pacientes, orçamentos e finanças em Kwanza — com uma IA que responde com os números reais da clínica.</p>
          <ul className="mt-8 grid grid-cols-2 gap-4 text-sm">
            {[[MessageCircle, 'CRM com funil comercial'], [CalendarCheck2, 'Agenda sem conflitos'], [BarChart3, 'Financeiro em Kz'], [Sparkles, 'Xpertty AI'], [ShieldCheck, 'Dados isolados por clínica']].map(([I, t]: any) => (
              <li key={t} className="flex items-center gap-2 text-white/85"><I className="h-4 w-4 text-go" />{t}</li>
            ))}
          </ul>
        </div>
        <p className="relative mt-10 text-xs text-white/40">Feito para clínicas dentárias, estéticas, médicas e de fisioterapia em Angola.</p>
      </section>

      <section className="flex items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center justify-between"><Link to="/" className="lg:hidden"><Logo /></Link><Link to="/" className="ml-auto text-xs font-semibold text-ink-500 hover:text-navy">← Voltar ao site</Link></div>
          <h2 className="text-2xl font-extrabold text-ink-900">{mode === 'in' ? 'Bem-vindo de volta' : mode === 'up' ? 'Criar conta' : 'Recuperar acesso'}</h2>
          <p className="mt-1 text-sm text-ink-500">{mode === 'in' ? 'Entre para gerir a sua clínica.' : mode === 'up' ? 'Depois registamos a sua clínica em 1 minuto.' : 'Indique o email da sua conta. Enviamos um link para criar uma nova palavra-passe.'}</p>
          {mode !== 'forgot' && <div className="mt-6"><Tabs value={mode} onChange={(v) => { setMode(v); setErr(null); setInfo(null) }} items={[{ id: 'in', label: 'Entrar' }, { id: 'up', label: 'Criar conta' }]} /></div>}
          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            {mode === 'up' && <Field label="Nome completo"><Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>}
            <Field label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="nome@clinica.ao" /></Field>
            {mode !== 'forgot' && <Field label="Palavra-passe" hint={mode === 'up' ? 'Mínimo de 8 caracteres.' : undefined}><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></Field>}
            {mode === 'in' && <div className="-mt-2 text-right"><button type="button" onClick={() => { setMode('forgot'); setErr(null); setInfo(null) }} className="text-xs font-semibold text-navy hover:underline">Esqueceu a palavra-passe?</button></div>}
            {err && <ErrorBox message={err} />}
            {info && <div className="rounded-lg bg-go-50 p-3 text-sm text-go-700">{info}</div>}
            <Button type="submit" loading={busy} className="w-full">{mode === 'in' ? 'Entrar' : mode === 'up' ? 'Criar conta' : 'Enviar link de recuperação'}</Button>
            {mode === 'forgot' && <button type="button" onClick={() => { setMode('in'); setErr(null); setInfo(null) }} className="w-full text-center text-sm font-semibold text-ink-500 hover:text-navy">← Voltar a Entrar</button>}
          </form>

          {isDemo && (
            <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-amber-900">MODO DEMONSTRAÇÃO — dados fictícios</p>{hasBackend && <button onClick={exitDemo} className="text-xs font-semibold text-amber-900 underline">Sair</button>}</div>
              <p className="mt-1 text-xs text-amber-800">Entre com um perfil para ver as permissões de cada função (palavra-passe <code className="font-mono">{DEMO_PASSWORD}</code>).</p>
              <div className="mt-3 grid grid-cols-1 gap-1.5">
                <button disabled={busy} onClick={() => quick(DEMO_ADMIN.email)} className="flex items-center justify-between rounded-lg bg-navy-950 px-3 py-2 text-left text-xs text-white hover:ring-2 hover:ring-go/40 disabled:opacity-50">
                  <span className="font-semibold text-go">Modo Deus (plataforma)</span><span className="text-white/60">{DEMO_ADMIN.email}</span>
                </button>
                {DEMO_ACCOUNTS.map((a) => (
                  <button key={a.email} disabled={busy} onClick={() => quick(a.email)} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-left text-xs hover:ring-2 hover:ring-navy/20 disabled:opacity-50">
                    <span className="font-semibold text-ink-900">{ROLE_LABEL[a.role]}</span><span className="text-ink-500">{a.email}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
