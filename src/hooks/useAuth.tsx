import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { db } from '../data/source'
import type { AuthUser, Clinic, Member } from '../lib/types'
import { can as canFn, type Perm } from '../lib/permissions'

interface Ctx {
  loading: boolean
  /** Administrador da plataforma (Modo Deus). */
  isPlatformAdmin: boolean
  /** true quando o administrador está a ver uma clínica de que não é membro. */
  viewingAsAdmin: boolean
  user: AuthUser | null
  memberships: Member[]
  clinics: Clinic[]
  clinic: Clinic | null
  member: Member | null
  setClinicId(id: string): void
  refresh(): Promise<void>
  can(p: Perm): boolean
}
const AuthCtx = createContext<Ctx>(null as any)
const ACTIVE = 'xpertty-active-clinic'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [memberships, setMemberships] = useState<Member[]>([])
  const [clinics, setClinics] = useState<Clinic[]>([])
  const [isPlatformAdmin, setAdmin] = useState(false)
  const [clinicId, setClinicIdState] = useState<string | null>(() => { try { return localStorage.getItem(ACTIVE) } catch { return null } })

  const refresh = useCallback(async () => {
    try {
      const u = await db.getUser()
      setUser(u)
      if (!u) { setMemberships([]); setClinics([]); return }
      try { await db.rpc('accept_invitations', {}) } catch { /* sem convites */ }
      let admin = false
      try { admin = !!(await db.rpc<boolean>('is_platform_admin', {})) } catch { /* função ainda não instalada */ }
      setAdmin(admin)
      const [ms, cs] = await Promise.all([db.list<Member>('clinic_members', { eq: { user_id: u.id, active: true } }), db.list<Clinic>('clinics', { order: ['name', 'asc'] })])
      setMemberships(ms)
      // O administrador vê todas as clínicas; os restantes só aquelas de que são membros.
      setClinics(admin ? cs : cs.filter((c) => ms.some((m) => m.clinic_id === c.id)))
    } catch (e) {
      console.error('[auth] refresh falhou', e)
    } finally {
      setLoading(false)   // nunca deixar a app presa no ecrã de carregamento
    }
  }, [])

  useEffect(() => { refresh(); return db.onAuth(() => { setLoading(true); refresh() }) }, [refresh])

  const own = clinics.filter((c) => memberships.some((m) => m.clinic_id === c.id))
  const active = clinics.find((c) => c.id === clinicId) ?? own[0] ?? clinics[0] ?? null
  const realMember = memberships.find((m) => m.clinic_id === active?.id) ?? null
  // Administrador numa clínica de que não é membro: atua como proprietário, SEM acesso a dados clínicos.
  const member: Member | null = realMember ?? (isPlatformAdmin && active && user
    ? { clinic_id: active.id, user_id: user.id, role: 'owner', full_name: user.name || 'Administrador da plataforma', email: user.email, clinical_access: false, active: true, created_at: active.created_at }
    : null)
  const viewingAsAdmin = isPlatformAdmin && !!active && !realMember
  const setClinicId = (id: string) => { setClinicIdState(id); try { localStorage.setItem(ACTIVE, id) } catch { /* */ } }

  return (
    <AuthCtx.Provider value={{ loading, isPlatformAdmin, viewingAsAdmin, user, memberships, clinics, clinic: active, member, setClinicId, refresh,
      can: (p) => canFn(member?.role, p, member?.clinical_access) }}>
      {children}
    </AuthCtx.Provider>
  )
}
export const useAuth = () => useContext(AuthCtx)

/** Atalho para páginas dentro da app (clínica sempre definida). */
export function useClinic() {
  const a = useAuth()
  return { ...a, clinic: a.clinic!, member: a.member!, cid: a.clinic!.id }
}
