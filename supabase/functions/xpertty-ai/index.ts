// Xpertty AI — Edge Function (Deno)
// Responde a perguntas de gestão com dados REAIS da clínica.
// Segurança:
//  * O cliente Supabase é criado com o JWT do utilizador => todas as consultas passam pela RLS.
//    Um recepcionista que pergunte pela receita recebe "sem permissão", não números.
//  * O modelo só acede a dados através das ferramentas abaixo (sem SQL livre).
//  * Instruções de sistema proíbem diagnóstico, prescrição ou aconselhamento clínico.
// Secrets necessários: ANTHROPIC_API_KEY  (supabase secrets set ANTHROPIC_API_KEY=...)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const MODEL = Deno.env.get('XPERTTY_AI_MODEL') ?? 'claude-sonnet-5-5'

const SYSTEM = `És a Xpertty AI, assistente de GESTÃO de uma clínica privada em Angola.
Respondes em português de Angola, de forma curta e objetiva, com valores em Kwanza (formato "1 250 000 Kz").
Usa SEMPRE as ferramentas para obter números; nunca inventes dados. Se uma ferramenta devolver erro de permissão,
explica que o perfil do utilizador não tem acesso a essa informação.
É PROIBIDO: fazer diagnósticos, sugerir tratamentos, prescrever medicamentos ou interpretar sintomas/exames.
Se te pedirem algo clínico, recusa com educação e indica que deve ser avaliado por um profissional de saúde.
Data de hoje: ${new Date().toISOString().slice(0, 10)}.`

const period = { type: 'object', properties: {
  from: { type: 'string', description: 'Data inicial AAAA-MM-DD' },
  to: { type: 'string', description: 'Data final AAAA-MM-DD' } }, required: ['from', 'to'] }

const tools = [
  { name: 'resumo_kpis', description: 'Receita recebida, despesas, a receber, leads, vendidos, consultas, atendidos, faltas e orçamentos pendentes num período.', input_schema: period },
  { name: 'orcamentos_pendentes', description: 'Lista orçamentos em rascunho ou enviados, com paciente e total.', input_schema: { type: 'object', properties: {} } },
  { name: 'receita_por_servico', description: 'Receita recebida agrupada por serviço num período.', input_schema: period },
  { name: 'faltas', description: 'Consultas com estado "faltou" num período, com paciente e profissional.', input_schema: period },
  { name: 'leads_por_origem', description: 'Número de leads por origem e estado num período.', input_schema: period },
]

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { clinic_id, messages } = await req.json()
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization')! } },
    })
    const { data: member } = await sb.from('clinic_members').select('role').eq('clinic_id', clinic_id).maybeSingle()
    if (!member) return json({ error: 'Sem acesso a esta clínica' }, 403)

    const run = async (name: string, a: any) => {
      switch (name) {
        case 'resumo_kpis': {
          const { data, error } = await sb.rpc('kpi_summary', { _clinic: clinic_id, _from: a.from, _to: a.to })
          return error ? { erro: error.message } : data
        }
        case 'orcamentos_pendentes': {
          const { data, error } = await sb.from('quotes').select('number,status,created_at,patients(name),quote_totals(total)')
            .eq('clinic_id', clinic_id).in('status', ['rascunho', 'enviado'])
          return error ? { erro: error.message } : data
        }
        case 'receita_por_servico': {
          const { data, error } = await sb.from('payments').select('amount, transactions!inner(kind, services(name), description)')
            .eq('clinic_id', clinic_id).eq('transactions.kind', 'receita').gte('paid_at', a.from).lte('paid_at', a.to + 'T23:59:59')
          if (error) return { erro: error.message }
          const agg: Record<string, number> = {}
          for (const p of data as any[]) { const k = p.transactions?.services?.name ?? p.transactions?.description ?? 'Outros'; agg[k] = (agg[k] ?? 0) + Number(p.amount) }
          return Object.entries(agg).sort((x, y) => y[1] - x[1])
        }
        case 'faltas': {
          const { data, error } = await sb.from('appointments').select('starts_at, patients(name), professionals(name)')
            .eq('clinic_id', clinic_id).eq('status', 'faltou').gte('starts_at', a.from).lte('starts_at', a.to + 'T23:59:59')
          return error ? { erro: error.message } : { total: data.length, consultas: data }
        }
        case 'leads_por_origem': {
          const { data, error } = await sb.from('leads').select('source, stage')
            .eq('clinic_id', clinic_id).gte('created_at', a.from).lte('created_at', a.to + 'T23:59:59')
          if (error) return { erro: error.message }
          const agg: Record<string, number> = {}
          for (const l of data) agg[l.source] = (agg[l.source] ?? 0) + 1
          return { total: data.length, por_origem: agg }
        }
      }
      return { erro: 'ferramenta desconhecida' }
    }

    const convo = [...messages]
    for (let i = 0; i < 5; i++) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: MODEL, max_tokens: 1024, system: SYSTEM, tools, messages: convo }),
      })
      const out = await r.json()
      if (!r.ok) return json({ error: out?.error?.message ?? 'Erro no serviço de IA' }, 502)
      if (out.stop_reason !== 'tool_use') {
        return json({ answer: out.content.filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n') })
      }
      convo.push({ role: 'assistant', content: out.content })
      const results = []
      for (const c of out.content) if (c.type === 'tool_use')
        results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(await run(c.name, c.input)) })
      convo.push({ role: 'user', content: results })
    }
    return json({ answer: 'Não consegui concluir a análise. Tente reformular a pergunta.' })
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
})

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'content-type': 'application/json' } })
