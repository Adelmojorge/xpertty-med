import { createClient } from '@supabase/supabase-js'
import type { DataSource, Filter } from './source'
import { localAnswer } from '../lib/ai-local'

export function createSupabaseSource(url: string, key: string): DataSource {
  // Link de recuperação: o Supabase devolve #access_token=...&type=recovery. Marca o modo de recuperação
  // antes de o cliente consumir o hash, para a app mostrar o ecrã "Nova palavra-passe".
  if (/type=recovery/.test(location.hash)) { try { sessionStorage.setItem('xpertty-recovery', '1') } catch { /* */ } }
  // Link expirado/inválido: o Supabase devolve #error=...&error_description=... — guardamos para mostrar no login.
  if (/error_description=/.test(location.hash)) {
    const p = new URLSearchParams(location.hash.slice(1))
    const code = p.get('error_code')
    const msg = code === 'otp_expired' ? 'O link expirou ou já foi usado. Peça um novo link de recuperação.' : (p.get('error_description') ?? 'Link inválido.').replace(/\+/g, ' ')
    try { sessionStorage.setItem('xpertty-auth-error', msg); sessionStorage.removeItem('xpertty-recovery') } catch { /* */ }
    history.replaceState(null, '', location.pathname + '#/entrar')
  }
  const sb = createClient(url, key, { auth: { flowType: 'implicit', detectSessionInUrl: true } })
  sb.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') { try { sessionStorage.setItem('xpertty-recovery', '1') } catch { /* */ } } })
  const apply = (q: any, f?: Filter) => {
    if (!f) return q
    for (const [k, v] of Object.entries(f.eq ?? {})) q = v === null ? q.is(k, null) : q.eq(k, v)
    for (const [k, v] of Object.entries(f.in ?? {})) q = q.in(k, v)
    for (const [k, v] of Object.entries(f.gte ?? {})) q = q.gte(k, v)
    for (const [k, v] of Object.entries(f.lt ?? {})) q = q.lt(k, v)
    if (f.order) q = q.order(f.order[0], { ascending: f.order[1] === 'asc' })
    if (f.limit) q = q.limit(f.limit)
    return q
  }
  const ok = <T,>({ data, error }: { data: T; error: any }) => { if (error) throw error; return data }

  const api: DataSource = {
    mode: 'supabase',
    async getUser() {
      // getSession lê a sessão local (rápido e sem rede); o servidor valida o token em cada pedido via RLS.
      const { data } = await sb.auth.getSession()
      const u = data.session?.user
      return u ? { id: u.id, email: u.email ?? '', name: (u.user_metadata as any)?.full_name } : null
    },
    async signIn(email, password) { ok(await sb.auth.signInWithPassword({ email, password }) as any) },
    async signUp(email, password, name) {
      const r = ok(await sb.auth.signUp({ email, password, options: { data: { full_name: name } } }) as any) as any
      return { needsConfirmation: !r.session }
    },
    async signOut() { await sb.auth.signOut() },
    async resetPassword(email) {
      ok(await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/` }) as any)
    },
    async updatePassword(password) { ok(await sb.auth.updateUser({ password }) as any) },
    // Importante: não chamar métodos do Supabase dentro do callback de onAuthStateChange (bloqueia o cliente).
    // Por isso o callback da app corre no próximo ciclo do event loop.
    onAuth(cb) { const { data } = sb.auth.onAuthStateChange(() => { setTimeout(cb, 0) }); return () => data.subscription.unsubscribe() },
    // O Supabase devolve no máximo 1000 linhas por pedido: paginamos para os totais ficarem certos.
    async list<T>(table: string, f?: Filter) {
      if (f?.limit) return ok(await apply(sb.from(table).select('*'), f)) as T[]
      const page = 1000, out: T[] = []
      for (let from = 0; ; from += page) {
        const rows = ok(await apply(sb.from(table).select('*'), f).range(from, from + page - 1)) as T[]
        out.push(...rows)
        if (rows.length < page) return out
      }
    },
    async insert<T>(table: string, row: Record<string, unknown>) { return ok(await sb.from(table).insert(row).select().single()) as T },
    async insertMany(table, rows) { for (let i = 0; i < rows.length; i += 500) ok(await sb.from(table).insert(rows.slice(i, i + 500)) as any) },
    async update<T>(table: string, match: Record<string, unknown>, patch: Record<string, unknown>) { return ok(await sb.from(table).update(patch).match(match).select().single()) as T },
    async remove(table, match) { ok(await sb.from(table).delete().match(match) as any) },
    async rpc<T>(fn: string, args: Record<string, unknown>) { return ok(await sb.rpc(fn, args)) as T },
    async ai(clinicId, messages, userRole) {
      // 1.º tenta a IA completa (edge function). Se ainda não estiver instalada, usa o motor de consultas local
      // sobre os mesmos dados reais (as leituras continuam a passar pela RLS do utilizador).
      try {
        const { data, error } = await sb.functions.invoke('xpertty-ai', { body: { clinic_id: clinicId, messages } })
        if (!error && data?.answer) return data.answer as string
      } catch { /* função não instalada */ }
      return localAnswer(messages[messages.length - 1]?.content ?? '', api, clinicId, userRole)
    },
  }
  return api
}
