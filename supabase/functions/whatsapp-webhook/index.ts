// WhatsApp Business Platform (Cloud API) — webhook + envio da fila
// ESTADO: arquitetura preparada. Nada é enviado nem "simulado" até que:
//   1. a clínica tenha uma conta WhatsApp Business verificada na Meta e templates aprovados;
//   2. os secrets WHATSAPP_VERIFY_TOKEN, WHATSAPP_APP_SECRET e WHATSAPP_TOKEN_<clinic_id> estejam definidos;
//   3. integrations.status = 'ligada' para essa clínica.
// Enquanto isso, as mensagens geradas pelas automações ficam em message_outbox com
// status 'bloqueada_sem_integracao' e são visíveis na página Automações.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

async function validSignature(req: Request, body: string) {
  const secret = Deno.env.get('WHATSAPP_APP_SECRET')
  const sig = req.headers.get('x-hub-signature-256')?.replace('sha256=', '')
  if (!secret || !sig) return false
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body))
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return hex === sig
}

Deno.serve(async (req) => {
  const url = new URL(req.url)
  // Verificação do webhook pela Meta
  if (req.method === 'GET') {
    if (url.searchParams.get('hub.mode') === 'subscribe' &&
        url.searchParams.get('hub.verify_token') === Deno.env.get('WHATSAPP_VERIFY_TOKEN'))
      return new Response(url.searchParams.get('hub.challenge'))
    return new Response('forbidden', { status: 403 })
  }
  const raw = await req.text()
  if (!(await validSignature(req, raw))) return new Response('invalid signature', { status: 401 })
  const payload = JSON.parse(raw)

  for (const entry of payload.entry ?? []) for (const ch of entry.changes ?? []) {
    const v = ch.value
    const { data: integ } = await admin.from('integrations').select('clinic_id')
      .eq('provider', 'whatsapp_cloud').eq('phone_number_id', v?.metadata?.phone_number_id).maybeSingle()
    if (!integ) continue
    // Estados de entrega
    for (const s of v.statuses ?? []) {
      const map: Record<string, string> = { sent: 'enviada', delivered: 'entregue', read: 'lida', failed: 'falhou' }
      await admin.from('message_outbox').update({ status: map[s.status] ?? 'enviada' }).eq('provider_message_id', s.id)
    }
    // Mensagens recebidas => novo lead (se o número ainda não existir)
    for (const m of v.messages ?? []) {
      const phone = '+' + m.from
      const name = v.contacts?.[0]?.profile?.name ?? phone
      const { data: existing } = await admin.from('leads').select('id').eq('clinic_id', integ.clinic_id).eq('phone', phone).maybeSingle()
      if (existing) {
        await admin.from('lead_activities').insert({ clinic_id: integ.clinic_id, lead_id: existing.id, kind: 'mensagem', note: m.text?.body ?? '[mensagem]' })
        await admin.from('leads').update({ last_contact_at: new Date().toISOString() }).eq('id', existing.id)
      } else {
        const { data: lead } = await admin.from('leads').insert({ clinic_id: integ.clinic_id, name, phone, source: 'whatsapp' }).select('id').single()
        if (lead) await admin.from('lead_activities').insert({ clinic_id: integ.clinic_id, lead_id: lead.id, kind: 'mensagem', note: m.text?.body ?? '[mensagem]' })
      }
    }
  }
  return new Response('ok')
})

// Envio (a invocar por cron: supabase functions schedule) — exemplo de chamada real à Cloud API:
export async function sendTemplate(phoneNumberId: string, token: string, to: string, template: string, vars: string[]) {
  const r = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to, type: 'template',
      template: { name: template, language: { code: 'pt_PT' },
        components: [{ type: 'body', parameters: vars.map((text) => ({ type: 'text', text })) }] },
    }),
  })
  return r.json()
}
