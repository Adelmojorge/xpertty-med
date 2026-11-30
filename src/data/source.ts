import type { AuthUser } from '../lib/types'
import { createDemoSource } from './demo'
import { createSupabaseSource } from './supabase'

export type Filter = {
  eq?: Record<string, unknown>
  in?: Record<string, unknown[]>
  gte?: Record<string, unknown>
  lt?: Record<string, unknown>
  order?: [string, 'asc' | 'desc']
  limit?: number
}

/** Contrato único de acesso a dados. A interface nunca fala diretamente com o Supabase. */
export interface DataSource {
  mode: 'supabase' | 'demo'
  getUser(): Promise<AuthUser | null>
  signIn(email: string, password: string): Promise<void>
  signUp(email: string, password: string, name: string): Promise<{ needsConfirmation: boolean }>
  signOut(): Promise<void>
  /** Envia email com link para redefinir a palavra-passe. */
  resetPassword(email: string): Promise<void>
  /** Define nova palavra-passe para o utilizador autenticado (após o link de recuperação). */
  updatePassword(password: string): Promise<void>
  onAuth(cb: () => void): () => void
  list<T>(table: string, f?: Filter): Promise<T[]>
  insert<T>(table: string, row: Record<string, unknown>): Promise<T>
  insertMany(table: string, rows: Record<string, unknown>[]): Promise<void>
  update<T>(table: string, match: Record<string, unknown>, patch: Record<string, unknown>): Promise<T>
  remove(table: string, match: Record<string, unknown>): Promise<void>
  rpc<T>(fn: string, args: Record<string, unknown>): Promise<T>
  ai(clinicId: string, messages: { role: 'user' | 'assistant'; content: string }[], userRole?: import('../lib/types').Role): Promise<string>
  resetDemo?(): void
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

const DEMO_FLAG = 'xpertty-demo-mode'
const demoRequested = (() => { try { return sessionStorage.getItem(DEMO_FLAG) === '1' } catch { return false } })()

export const hasBackend = !!(url && key)
export const db: DataSource = hasBackend && !demoRequested ? createSupabaseSource(url!, key!) : createDemoSource()
export const isDemo = db.mode === 'demo'

/** Entra/sai da demonstração (dados fictícios no navegador) sem tocar na base de dados real. */
export function enterDemo() { try { sessionStorage.setItem(DEMO_FLAG, '1') } catch { /* */ } location.hash = '#/entrar'; location.reload() }
const RECOVERY_FLAG = 'xpertty-recovery'
export const isRecovering = () => { try { return sessionStorage.getItem(RECOVERY_FLAG) === '1' } catch { return false } }
export const setRecovering = (on: boolean) => { try { on ? sessionStorage.setItem(RECOVERY_FLAG, '1') : sessionStorage.removeItem(RECOVERY_FLAG) } catch { /* */ } }
export function exitDemo() { try { sessionStorage.removeItem(DEMO_FLAG) } catch { /* */ } location.hash = '#/'; location.reload() }
