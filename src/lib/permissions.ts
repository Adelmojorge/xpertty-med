import type { Role } from './types'

// Espelho da matriz de RLS em supabase/migrations/0002_rls.sql.
// A base de dados é a autoridade; isto serve para a interface não oferecer o que vai ser recusado.
export type Perm =
  | 'dashboard.finance' | 'crm.view' | 'crm.edit' | 'patients.view' | 'patients.edit' | 'clinical.view'
  | 'agenda.view' | 'agenda.edit' | 'finance.view' | 'finance.edit' | 'finance.charge'
  | 'quotes.view' | 'quotes.edit' | 'quotes.authorize_discount' | 'team.view' | 'team.manage'
  | 'automation.manage' | 'settings.manage' | 'ai.use'

const M: Record<Perm, Role[]> = {
  'dashboard.finance': ['owner', 'admin', 'finance'],
  'crm.view': ['owner', 'admin', 'receptionist'],
  'crm.edit': ['owner', 'admin', 'receptionist'],
  'patients.view': ['owner', 'admin', 'receptionist', 'professional', 'finance'],
  'patients.edit': ['owner', 'admin', 'receptionist'],
  'clinical.view': [], // depende de clinical_access no membro
  'agenda.view': ['owner', 'admin', 'receptionist', 'professional', 'finance'],
  'agenda.edit': ['owner', 'admin', 'receptionist'],
  'finance.view': ['owner', 'admin', 'finance'],
  'finance.edit': ['owner', 'admin', 'finance'],
  'finance.charge': ['owner', 'admin', 'finance'],
  'quotes.view': ['owner', 'admin', 'receptionist', 'professional', 'finance'],
  'quotes.edit': ['owner', 'admin', 'receptionist', 'professional'],
  'quotes.authorize_discount': ['owner', 'admin'],
  'team.view': ['owner', 'admin', 'receptionist', 'professional', 'finance'],
  'team.manage': ['owner', 'admin'],
  'automation.manage': ['owner', 'admin'],
  'settings.manage': ['owner', 'admin'],
  'ai.use': ['owner', 'admin', 'receptionist', 'professional', 'finance'],
}

export const can = (role: Role | undefined, p: Perm, clinicalAccess = false) =>
  p === 'clinical.view' ? clinicalAccess : !!role && M[p].includes(role)

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Proprietário', admin: 'Administrador', receptionist: 'Recepcionista',
  professional: 'Profissional de saúde', finance: 'Financeiro',
}
