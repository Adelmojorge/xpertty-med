import type { ApptStatus, LeadStage, PayMethod, QuoteStatus, Temperature, TxnStatus } from './types'

const nf = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 0 })
export const kz = (n: number | null | undefined) => `${nf.format(Math.round(Number(n ?? 0))).replace(/ | /g, ' ')} Kz`
export const kzShort = (n: number) =>
  Math.abs(n) >= 1e6 ? `${(n / 1e6).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} M Kz`
  : Math.abs(n) >= 1e3 ? `${(n / 1e3).toLocaleString('pt-PT', { maximumFractionDigits: 0 })} mil Kz` : kz(n)
export const pct = (n: number) => `${(Number.isFinite(n) ? n : 0).toLocaleString('pt-PT', { maximumFractionDigits: 1 })}%`

export const fmtDate = (d?: string | Date | null) => d ? new Date(d).toLocaleDateString('pt-PT') : '—'
export const fmtDateTime = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
export const fmtTime = (d: string | Date) => new Date(d).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })
export const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const STAGES: { id: LeadStage; label: string }[] = [
  { id: 'novo', label: 'Novo lead' }, { id: 'contactado', label: 'Contactado' },
  { id: 'consulta_agendada', label: 'Consulta agendada' }, { id: 'compareceu', label: 'Compareceu' },
  { id: 'orcamento', label: 'Orçamento' }, { id: 'vendido', label: 'Vendido' },
]
export const STAGE_LABEL: Record<LeadStage, string> = { ...Object.fromEntries(STAGES.map((s) => [s.id, s.label])), perdido: 'Perdido' } as any
export const TEMP: Record<Temperature, { label: string; cls: string }> = {
  frio: { label: 'Frio', cls: 'bg-sky-50 text-sky-700' },
  morno: { label: 'Morno', cls: 'bg-amber-50 text-amber-700' },
  quente: { label: 'Quente', cls: 'bg-rose-50 text-rose-700' },
}
export const SOURCES: Record<string, string> = {
  whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook', indicacao: 'Indicação',
  site: 'Site', telefone: 'Telefone', presencial: 'Presencial', outro: 'Outro',
}
export const APPT: Record<ApptStatus, { label: string; cls: string }> = {
  agendada: { label: 'Agendada', cls: 'bg-navy-50 text-navy-700' },
  confirmada: { label: 'Confirmada', cls: 'bg-go-100 text-go-700' },
  compareceu: { label: 'Em atendimento', cls: 'bg-violet-50 text-violet-700' },
  concluida: { label: 'Concluída', cls: 'bg-ink-100 text-ink-700' },
  faltou: { label: 'Faltou', cls: 'bg-rose-50 text-rose-700' },
  cancelada: { label: 'Cancelada', cls: 'bg-ink-100 text-ink-500 line-through' },
}
export const TXS: Record<TxnStatus, { label: string; cls: string }> = {
  pendente: { label: 'Pendente', cls: 'bg-amber-50 text-amber-700' },
  parcial: { label: 'Parcial', cls: 'bg-sky-50 text-sky-700' },
  pago: { label: 'Pago', cls: 'bg-go-100 text-go-700' },
  cancelado: { label: 'Cancelado', cls: 'bg-ink-100 text-ink-500' },
}
export const QS: Record<QuoteStatus, { label: string; cls: string }> = {
  rascunho: { label: 'Rascunho', cls: 'bg-ink-100 text-ink-700' },
  enviado: { label: 'Enviado', cls: 'bg-navy-50 text-navy-700' },
  aprovado: { label: 'Aprovado', cls: 'bg-go-100 text-go-700' },
  recusado: { label: 'Recusado', cls: 'bg-rose-50 text-rose-700' },
  expirado: { label: 'Expirado', cls: 'bg-amber-50 text-amber-700' },
}
export const PAY: Record<PayMethod, string> = {
  numerario: 'Numerário', multicaixa_express: 'Multicaixa Express', tpa: 'TPA (cartão)', transferencia: 'Transferência', outro: 'Outro',
}
export const SPECIALTY: Record<string, string> = { dentaria: 'Dentária', estetica: 'Estética', medica: 'Médica', fisioterapia: 'Fisioterapia', outra: 'Outra' }

export const dbError = (e: any): string => {
  const m = String(e?.message ?? e ?? 'Erro desconhecido')
  if (m.includes('no_overlap_per_professional') || m.includes('exclusion constraint')) return 'Conflito de horário: o profissional já tem uma consulta nesse período.'
  if (m.includes('row-level security') || m.includes('permission denied')) return 'Sem permissão para esta operação.'
  if (m.includes('Invalid login credentials')) return 'Email ou palavra-passe incorretos.'
  return m
}
