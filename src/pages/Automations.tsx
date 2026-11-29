import { useState } from 'react'
import { BellRing, CalendarCheck, Cake, FileClock, MessageCircle, RefreshCcw, ShieldCheck, UserRoundSearch } from 'lucide-react'
import { db } from '../data/source'
import { useClinic } from '../hooks/useAuth'
import { useLoad } from '../hooks/useLoad'
import type { Appointment, Automation, Integration, Lead, Patient, Quote } from '../lib/types'
import { dbError, fmtDateTime } from '../lib/format'
import { Badge, Button, Card, CardHeader, ErrorBox, Field, Input, NoAccess, PageHeader, Spinner, cx, useToast } from '../components/ui'

const ICON: Record<string, any> = { lembrete_consulta: BellRing, confirmacao_consulta: CalendarCheck, followup_orcamento: FileClock, recuperacao_lead: UserRoundSearch, reativacao_paciente: RefreshCcw, aniversario: Cake }
const STATUS: Record<string, [string, string]> = { desligada: ['Desligada', 'bg-ink-100 text-ink-700'], pendente_verificacao: ['A aguardar verificação', 'bg-amber-50 text-amber-700'], ligada: ['Ligada', 'bg-go-100 text-go-700'], erro: ['Erro', 'bg-rose-50 text-rose-700'] }

export default function Automations() {
  const { cid, can } = useClinic()
  const toast = useToast()
  const { data, loading, error, reload, setData } = useLoad(async () => {
    const eq = { clinic_id: cid }
    const [autos, integ, appts, quotes, leads, patients] = await Promise.all([db.list<Automation>('automations', { eq }), db.list<Integration>('integrations', { eq }), db.list<Appointment>('appointments', { eq }), db.list<Quote>('quotes', { eq }), db.list<Lead>('leads', { eq }), db.list<Patient>('patients', { eq })])
    return { autos, wa: integ.find((i) => i.provider === 'whatsapp_cloud') ?? null, appts, quotes, leads, patients }
  }, [cid])
  const [wa, setWa] = useState({ phone_number_id: '', waba_id: '', display_phone: '' }), [busy, setBusy] = useState(false)
  if (!can('automation.manage')) return <NoAccess what="automações" />
  if (loading) return <Spinner />
  if (error || !data) return <ErrorBox message={error ?? ''} onRetry={reload} />
  const connected = data.wa?.status === 'ligada'

  const toggle = async (a: Automation, patch: Partial<Automation>) => {
    setData({ ...data, autos: data.autos.map((x) => (x.id === a.id ? { ...x, ...patch } : x)) })
    try { await db.update('automations', { id: a.id }, patch) } catch (e) { toast('err', dbError(e)); reload(true) }
  }
  const saveWa = async () => {
    if (!data.wa) return
    if (!/^\d{6,}$/.test(wa.phone_number_id) || !/^\d{6,}$/.test(wa.waba_id)) return toast('err', 'Phone Number ID e WABA ID são numéricos (copie-os do Meta Business Manager).')
    setBusy(true)
    try { await db.update('integrations', { id: data.wa.id }, { ...wa, status: 'pendente_verificacao' }); toast('ok', 'Dados guardados. A ligação é ativada após configurar o token no servidor.'); reload(true) }
    catch (e) { toast('err', dbError(e)) } finally { setBusy(false) }
  }

  // Pré-visualização do que seria enviado nas próximas 48h — calculado, nunca enviado.
  const now = Date.now(), in48 = now + 48 * 3600000
  const pn = (id: string) => data.patients.find((p) => p.id === id)
  const preview = [
    ...data.appts.filter((a) => ['agendada'].includes(a.status) && new Date(a.starts_at).getTime() > now && new Date(a.starts_at).getTime() < in48).map((a) => ({ k: 'confirmacao_consulta', to: pn(a.patient_id)?.name, phone: pn(a.patient_id)?.phone, when: a.starts_at })),
    ...data.quotes.filter((q) => q.status === 'enviado' && q.sent_at && now - new Date(q.sent_at).getTime() > 72 * 3600000).map((q) => ({ k: 'followup_orcamento', to: pn(q.patient_id)?.name, phone: pn(q.patient_id)?.phone, when: q.sent_at! })),
    ...data.leads.filter((l) => ['novo', 'contactado'].includes(l.stage) && l.last_contact_at && now - new Date(l.last_contact_at).getTime() > 5 * 86400000).map((l) => ({ k: 'recuperacao_lead', to: l.name, phone: l.phone, when: l.last_contact_at! })),
  ].filter((x) => data.autos.find((a) => a.kind === x.k)?.enabled)

  return (
    <div>
      <PageHeader title="Automações" subtitle="Lembretes, confirmações e follow-ups via WhatsApp Business Platform (API oficial da Meta)." />
      <Card className="mb-6">
        <CardHeader title={<span className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-go-700" />WhatsApp Business Platform</span>} subtitle="Integração oficial (Cloud API). Sem integração ligada, nenhuma mensagem é enviada." action={<Badge className={STATUS[data.wa?.status ?? 'desligada'][1]}>{STATUS[data.wa?.status ?? 'desligada'][0]}</Badge>} />
        <div className="grid gap-6 p-5 lg:grid-cols-2">
          <ol className="space-y-2 text-sm text-ink-700">
            {['Verificar a empresa no Meta Business Manager.', 'Registar um número na WhatsApp Business Platform (Cloud API).', 'Submeter e aprovar os templates de mensagem (lembrete, confirmação, follow-up).', 'Indicar aqui o Phone Number ID e o WABA ID.', 'O administrador técnico define o token e o webhook no servidor (Supabase secrets → função whatsapp-webhook).'].map((s, i) => (
              <li key={i} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-50 text-xs font-bold text-navy">{i + 1}</span>{s}</li>))}
          </ol>
          <div className="space-y-3">
            {data.wa?.phone_number_id && <p className="rounded-lg bg-ink-50 p-3 text-xs">Configurado: Phone Number ID <b>{data.wa.phone_number_id}</b> · WABA <b>{data.wa.waba_id}</b>{data.wa.display_phone && <> · {data.wa.display_phone}</>}</p>}
            <Field label="Phone Number ID"><Input value={wa.phone_number_id} onChange={(e) => setWa({ ...wa, phone_number_id: e.target.value.trim() })} placeholder="Ex.: 1098765432101" /></Field>
            <Field label="WhatsApp Business Account ID"><Input value={wa.waba_id} onChange={(e) => setWa({ ...wa, waba_id: e.target.value.trim() })} /></Field>
            <Field label="Número apresentado"><Input value={wa.display_phone} onChange={(e) => setWa({ ...wa, display_phone: e.target.value })} placeholder="+244 9XX XXX XXX" /></Field>
            <div className="flex items-center justify-between gap-3"><p className="flex items-center gap-1.5 text-xs text-ink-500"><ShieldCheck className="h-3.5 w-3.5" />O token de acesso nunca é guardado no navegador.</p><Button variant="navy" loading={busy} onClick={saveWa}>Guardar</Button></div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.autos.map((a) => { const I = ICON[a.kind] ?? BellRing; return (
          <Card key={a.id} className={cx('p-5', !a.enabled && 'opacity-90')}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3"><span className="rounded-lg bg-navy-50 p-2 text-navy"><I className="h-4 w-4" /></span><div><p className="text-sm font-bold">{a.name}</p><p className="text-xs text-ink-500">{a.kind === 'aniversario' ? 'No dia' : a.kind === 'reativacao_paciente' ? `Após ${Math.round(a.offset_hours / 24)} dias sem visita` : `${a.offset_hours}h ${a.kind.includes('consulta') ? 'antes' : 'depois'}`}</p></div></div>
              <button role="switch" aria-checked={a.enabled} onClick={() => toggle(a, { enabled: !a.enabled })} className={cx('relative h-6 w-11 shrink-0 rounded-full transition', a.enabled ? 'bg-go-700' : 'bg-ink-300')}><span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', a.enabled ? 'left-[22px]' : 'left-0.5')} /></button>
            </div>
            <p className="mt-3 rounded-lg bg-ink-50 p-3 text-xs italic text-ink-700">“{a.body_preview}”</p>
            <Field label="Template aprovado na Meta" className="mt-3"><Input defaultValue={a.template_name ?? ''} onBlur={(e) => e.target.value !== (a.template_name ?? '') && toggle(a, { template_name: e.target.value || null })} placeholder="ex.: lembrete_consulta_pt" className="h-8 text-xs" /></Field>
          </Card>) })}
      </div>

      <Card className="mt-6">
        <CardHeader title="Pré-visualização de envios" subtitle={connected ? 'Mensagens que as automações ativas vão gerar.' : 'Pré-visualização: sem integração ligada, NADA é enviado. Mostra o que seria gerado pelas automações ativas.'} />
        {preview.length === 0 ? <p className="px-5 py-8 text-center text-sm text-ink-500">Ative uma automação para ver os envios previstos.</p> : (
          <ul className="max-h-80 divide-y divide-ink-100 overflow-y-auto">{preview.slice(0, 40).map((p, i) => (
            <li key={i} className="flex items-center gap-3 px-5 py-2.5 text-sm"><span className="flex-1"><b>{p.to}</b> <span className="text-ink-500">{p.phone}</span></span><Badge>{data.autos.find((a) => a.kind === p.k)?.name}</Badge><span className="text-xs text-ink-500">{fmtDateTime(p.when)}</span><Badge className={connected ? 'bg-navy-50 text-navy' : 'bg-ink-100 text-ink-500'}>{connected ? 'em fila' : 'bloqueada — sem integração'}</Badge></li>))}</ul>
        )}
      </Card>
    </div>
  )
}
