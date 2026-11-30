export type Role = 'owner' | 'admin' | 'receptionist' | 'professional' | 'finance'
export type LeadStage = 'novo' | 'contactado' | 'consulta_agendada' | 'compareceu' | 'orcamento' | 'vendido' | 'perdido'
export type Temperature = 'frio' | 'morno' | 'quente'
export type ApptStatus = 'agendada' | 'confirmada' | 'compareceu' | 'concluida' | 'faltou' | 'cancelada'
export type TxnKind = 'receita' | 'despesa'
export type TxnStatus = 'pendente' | 'parcial' | 'pago' | 'cancelado'
export type PayMethod = 'numerario' | 'multicaixa_express' | 'tpa' | 'transferencia' | 'outro'
export type QuoteStatus = 'rascunho' | 'enviado' | 'aprovado' | 'recusado' | 'expirado'

export interface Clinic {
  id: string; name: string; nif?: string | null; specialty: string; city?: string | null; phone?: string | null
  email?: string | null; address?: string | null; currency: string; timezone: string; monthly_goal: number
  max_discount_pct: number; opening_hour: number; closing_hour: number; has_demo_data: boolean; created_at: string
  status?: 'ativa' | 'suspensa'; plan?: string; admin_notes?: string | null
}
export interface Member {
  clinic_id: string; user_id: string; role: Role; full_name: string; email: string; phone?: string | null
  clinical_access: boolean; active: boolean; created_at: string
}
export interface Invitation { id: string; clinic_id: string; email: string; full_name: string; role: Role; clinical_access: boolean; accepted_at: string | null; created_at: string }
export interface Professional { id: string; clinic_id: string; user_id?: string | null; name: string; specialty?: string | null; color: string; active: boolean }
export interface Service { id: string; clinic_id: string; name: string; category?: string | null; price: number; duration_min: number; active: boolean }
export interface Patient {
  id: string; clinic_id: string; name: string; phone?: string | null; phone_alt?: string | null; email?: string | null
  birth_date?: string | null; gender?: string | null; document_id?: string | null; address?: string | null
  status: 'ativo' | 'inativo'; source?: string | null; admin_notes?: string | null; is_demo: boolean; created_at: string
}
export interface ClinicalRecord { id: string; clinic_id: string; patient_id: string; professional_id?: string | null; author_id: string; record_type: string; content: string; created_at: string }
export interface Lead {
  id: string; clinic_id: string; name: string; phone: string; source: string; service_id?: string | null
  owner_id?: string | null; stage: LeadStage; temperature: Temperature; estimated_value: number
  last_contact_at?: string | null; next_action?: string | null; next_action_at?: string | null
  patient_id?: string | null; lost_reason?: string | null; is_demo: boolean; created_at: string; updated_at: string
}
export interface LeadActivity { id: string; clinic_id: string; lead_id: string; author_id?: string | null; kind: string; note?: string | null; from_stage?: LeadStage | null; to_stage?: LeadStage | null; created_at: string }
export interface Appointment {
  id: string; clinic_id: string; patient_id: string; professional_id: string; service_id?: string | null
  starts_at: string; ends_at: string; status: ApptStatus; confirmed_at?: string | null; cancel_reason?: string | null
  notes?: string | null; lead_id?: string | null; is_demo: boolean; created_at: string
}
export interface Quote {
  id: string; clinic_id: string; number: number; patient_id: string; lead_id?: string | null; professional_id?: string | null
  status: QuoteStatus; discount_amount: number; discount_reason?: string | null; discount_authorized_by?: string | null
  valid_until?: string | null; notes?: string | null; sent_at?: string | null; decided_at?: string | null; is_demo: boolean; created_at: string
}
export interface QuoteItem { id: string; clinic_id: string; quote_id: string; service_id?: string | null; description: string; quantity: number; unit_price: number }
export interface Category { id: string; clinic_id: string; kind: TxnKind; name: string }
export interface Transaction {
  id: string; clinic_id: string; kind: TxnKind; category_id?: string | null; description: string; amount: number
  paid_amount: number; status: TxnStatus; due_date: string; patient_id?: string | null; quote_id?: string | null
  service_id?: string | null; is_demo: boolean; created_at: string
}
export interface Payment { id: string; clinic_id: string; transaction_id: string; amount: number; method: PayMethod; paid_at: string; reference?: string | null; is_demo: boolean }
export interface Integration { id: string; clinic_id: string; provider: string; status: string; phone_number_id?: string | null; waba_id?: string | null; display_phone?: string | null; last_error?: string | null }
export interface Automation { id: string; clinic_id: string; kind: string; name: string; enabled: boolean; channel: string; offset_hours: number; template_name?: string | null; body_preview?: string | null }
export interface OutboxMsg { id: string; clinic_id: string; automation_id?: string | null; to_phone: string; template_name?: string | null; status: string; scheduled_for: string; related_entity?: string | null; created_at: string }

export interface AuthUser { id: string; email: string; name?: string }
