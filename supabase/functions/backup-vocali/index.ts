// Edge Function "backup-vocali": serve SOLO al backup automatico per copiare i vocali dei ticket.
// La chiama il database (pg_net) con il segreto condiviso di push_config, mai l'app.
//  - body {"list": true}      -> elenco dei file del bucket ticket-audio
//  - body {"name": "x.ogg"}   -> il file in base64 (per salvarlo nello zip del backup)
import { createClient } from 'npm:@supabase/supabase-js@2'

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: true })
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: rows } = await admin.from('push_config').select('k,v').eq('k', 'secret')
    const secret = rows?.[0]?.v
    if (!secret || req.headers.get('x-push-secret') !== secret) return json({ error: 'non autorizzato' }, 401)
    const b = await req.json().catch(() => ({}))
    const bucket = admin.storage.from('ticket-audio')
    if (b.list) {
      const out: unknown[] = []
      for (let off = 0; ; off += 1000) {
        const { data, error } = await bucket.list('', { limit: 1000, offset: off, sortBy: { column: 'name', order: 'asc' } })
        if (error) return json({ error: error.message }, 500)
        out.push(...(data ?? []).map((f) => ({ name: f.name, size: f.metadata?.size ?? null, mime: f.metadata?.mimetype ?? null })))
        if (!data || data.length < 1000) break
      }
      return json({ files: out })
    }
    const name = String(b.name ?? '')
    if (!name || name.includes('/') || name.includes('..')) return json({ error: 'nome non valido' }, 400)
    const { data, error } = await bucket.download(name)
    if (error || !data) return json({ error: error?.message ?? 'file non trovato' }, 404)
    const bytes = new Uint8Array(await data.arrayBuffer())
    let bin = ''
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return json({ name, mime: data.type, size: bytes.length, b64: btoa(bin) })
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500)
  }
})
