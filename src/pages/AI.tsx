import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Send, ShieldAlert, Sparkles } from 'lucide-react'
import { db, isDemo } from '../data/source'
import { useClinic } from '../hooks/useAuth'
import { dbError } from '../lib/format'
import { Button, Card, PageHeader, cx } from '../components/ui'

type Msg = { role: 'user' | 'assistant'; content: string; error?: boolean }
const SUGGESTIONS = ['Quanto faturámos este mês?', 'Quantos leads recebemos?', 'Quais orçamentos estão pendentes?', 'Quantos pacientes faltaram?', 'Quais serviços geraram mais receita?', 'Qual foi o resultado operacional do mês passado?', 'Quantas consultas temos amanhã?']

const render = (s: string) => s.split('\n').map((line, i) => (
  <p key={i} className={cx(line.startsWith('•') || /^\d+\./.test(line) ? 'pl-2' : '', i && 'mt-1')}>
    {line.split(/(\*\*[^*]+\*\*)/).map((part, k) => part.startsWith('**') ? <strong key={k}>{part.slice(2, -2)}</strong> : part)}
  </p>
))

export default function AI() {
  const { cid, member, clinic } = useClinic()
  const [msgs, setMsgs] = useState<Msg[]>([]), [input, setInput] = useState(''), [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs, busy])
  useEffect(() => setMsgs([]), [cid])

  const ask = async (text: string) => {
    const q = text.trim(); if (!q || busy) return
    const next = [...msgs, { role: 'user' as const, content: q }]
    setMsgs(next); setInput(''); setBusy(true)
    try { const a = await db.ai(cid, next.filter((m) => !m.error).map(({ role, content }) => ({ role, content })).slice(-10)); setMsgs([...next, { role: 'assistant', content: a }]) }
    catch (e) { setMsgs([...next, { role: 'assistant', content: dbError(e), error: true }]) } finally { setBusy(false) }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); ask(input) }

  return (
    <div className="flex h-[calc(100vh-140px)] flex-col">
      <PageHeader title="Xpertty AI" subtitle={`Pergunte sobre os dados de ${clinic.name}. As respostas respeitam as permissões do seu perfil.`} />
      <Card className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-5 py-3 text-xs">
          <span className={cx('rounded-full px-2 py-0.5 font-semibold', isDemo ? 'bg-amber-50 text-amber-800' : 'bg-go-100 text-go-700')}>{isDemo ? 'Modo demonstração: motor de consultas local (sem modelo de linguagem)' : 'Ligada aos dados da clínica'}</span>
          <span className="flex items-center gap-1 text-ink-500"><ShieldAlert className="h-3.5 w-3.5" />Não faz diagnóstico nem prescrição.</span>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {msgs.length === 0 && (
            <div className="mx-auto flex max-w-xl flex-col items-center py-8 text-center">
              <div className="mb-3 rounded-2xl bg-gradient-to-br from-navy to-navy-950 p-3 text-white"><Sparkles className="h-6 w-6 text-go" /></div>
              <p className="text-lg font-extrabold">Olá, {member.full_name.split(' ')[0]}. Em que posso ajudar?</p>
              <p className="mt-1 text-sm text-ink-500">Faturação, leads, orçamentos, faltas, serviços, agenda.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">{SUGGESTIONS.map((s) => <button key={s} onClick={() => ask(s)} className="rounded-full border border-ink-200 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 hover:border-navy hover:text-navy">{s}</button>)}</div>
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={cx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
              <div className={cx('max-w-[85%] rounded-2xl px-4 py-2.5 text-sm', m.role === 'user' ? 'rounded-br-sm bg-navy text-white' : m.error ? 'rounded-bl-sm bg-rose-50 text-rose-800' : 'prose-ai rounded-bl-sm bg-ink-100 text-ink-900')}>{render(m.content)}</div>
            </div>
          ))}
          {busy && <div className="flex gap-1 px-2">{[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-navy/50" style={{ animationDelay: `${i * 120}ms` }} />)}</div>}
          <div ref={end} />
        </div>
        <form onSubmit={submit} className="flex gap-2 border-t border-ink-100 p-3">
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ex.: Quanto faturámos em outubro?" className="h-11 flex-1 rounded-xl border border-ink-200 px-4 text-sm focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/15" />
          <Button type="submit" className="h-11" disabled={!input.trim()} loading={busy} aria-label="Enviar"><Send className="h-4 w-4" /></Button>
        </form>
      </Card>
    </div>
  )
}
