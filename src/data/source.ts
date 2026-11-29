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
  onAuth(cb: () => void): () => void
  list<T>(table: string, f?: Filter): Promise<T[]>
  insert<T>(table: string, row: Record<string, unknown>): Promise<T>
  insertMany(table: string, rows: Record<string, unknown>[]): Promise<void>
  update<T>(table: string, match: Record<string, unknown>, patch: Record<string, unknown>): Promise<T>
  remove(table: string, match: Record<string, unknown>): Promise<void>
  rpc<T>(fn: string, args: Record<string, unknown>): Promise<T>
  ai(clinicId: string, messages: { role: 'user' | 'assistant'; content: string }[]): Promise<string>
  resetDemo?(): void
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const db: DataSource = url && key ? createSupabaseSource(url, key) : createDemoSource()
export const isDemo = db.mode === 'demo'
