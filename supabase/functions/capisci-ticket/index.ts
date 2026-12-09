// Edge Function "capisci-ticket": legge il testo di un ticket dettato a voce e ne ricava i campi
// (titolo, descrizione, cliente, indirizzo, data, ora, durata, urgenza, tecnici).
// Usa l'intelligenza artificiale gratuita di Groq con la stessa chiave della trascrizione (GROQ_API_KEY).
// Può chiamarla ogni utente attivo. Non salva niente: risponde solo con i campi trovati.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })

// modelli gratuiti di Groq, in ordine: se uno viene tolto si passa da solo al successivo
const MODELS = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant']
const GG = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato']
const s = (v: unknown, n = 300) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!
    const svc = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const caller = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
    const { data: { user } } = await caller.auth.getUser()
    if (!user) return json({ error: 'Non autenticato' }, 401)
    const { data: me } = await createClient(url, svc).from('profiles').select('active').eq('id', user.id).single()
    if (!me || !me.active) return json({ error: 'Permesso negato' }, 403)

    const key = Deno.env.get('GROQ_API_KEY')
    if (!key) return json({ error: 'Servizio non ancora attivato: manca la chiave GROQ_API_KEY.' }, 501)

    const b = await req.json().catch(() => ({}))
    const text = String(b.text ?? '').slice(0, 4000).trim()
    if (!text) return json({ error: 'Nessun testo da capire' }, 400)
    const today = /^\d{4}-\d{2}-\d{2}$/.test(b.today) ? b.today : new Date().toISOString().slice(0, 10)
    const wd = GG[new Date(today + 'T12:00:00Z').getUTCDay()]
    const staff = (Array.isArray(b.staff) ? b.staff : []).map((x: unknown) => s(x, 60)).filter(Boolean).slice(0, 80)

    const sys = `Sei l'assistente di una ditta di assistenza tecnica italiana. Ricevi il testo dettato a voce per creare un ticket di intervento (a volte seguito da righe "Risposta per <campo>: ..." con le risposte a domande successive: valgono più del resto).
Oggi è ${wd} ${today}. Tecnici della ditta: ${staff.length ? staff.join(', ') : 'nessuno'}.
Rispondi SOLO con un oggetto JSON con queste chiavi (stringa vuota se il dato NON è stato detto, non inventare):
"titolo": riassunto breve del problema o lavoro (max 60 caratteri, senza cliente né data),
"descrizione": il testo ripulito con tutti i dettagli utili,
"cliente": nome del cliente o della ditta presso cui intervenire,
"indirizzo": via, numero e paese/città se detti,
"data": giorno dell'intervento nel formato AAAA-MM-GG (calcola "domani", "lunedì prossimo", "il 15" rispetto a oggi; se è detto solo un giorno della settimana scegli il prossimo),
"ora": HH:MM in 24 ore ("alle 3 del pomeriggio" = 15:00, "mattina" senza ora = ""),
"durata": minuti previsti come numero (0 se non detto),
"urgenza": una tra "urgente", "alta", "normale", "bassa" ("" se non detto),
"tecnici": elenco dei nomi ESATTI presi dalla lista dei tecnici a cui assegnarlo ([] se nessuno).
Se per un campo la risposta è "salta", "niente", "non lo so" lascia il campo vuoto.`

    let out: Record<string, unknown> | null = null, last = ''
    const models = [Deno.env.get('GROQ_MODEL'), ...MODELS].filter(Boolean) as string[]
    for (const model of models) {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model, temperature: 0, max_tokens: 1200, response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: sys }, { role: 'user', content: text }],
        }),
      })
      if (r.status === 429) return json({ error: 'Troppe richieste: riprova tra un minuto.' }, 502)
      if (!r.ok) { last = (await r.text()).slice(0, 200); continue }       // modello tolto o non disponibile: provo il prossimo
      try { out = JSON.parse((await r.json()).choices?.[0]?.message?.content || '{}'); break } catch (_) { last = 'risposta non valida' }
    }
    if (!out) return json({ error: 'Servizio AI non disponibile: ' + last }, 502)

    const data = s(out.data, 10), ora = s(out.ora, 5).replace(/^(\d):/, '0$1:'), urg = s(out.urgenza, 10).toLowerCase()
    const dur = Math.round(Number(out.durata) || 0)
    const tec = (Array.isArray(out.tecnici) ? out.tecnici : []).map((x: unknown) => s(x, 60)).filter((x: string) => staff.includes(x))
    return json({
      titolo: s(out.titolo, 70), descrizione: s(out.descrizione, 3000), cliente: s(out.cliente, 120), indirizzo: s(out.indirizzo, 200),
      data: /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : '', ora: /^([01]\d|2[0-3]):[0-5]\d$/.test(ora) ? ora : '',
      durata: dur > 0 && dur <= 24 * 60 ? dur : 0, urgenza: ['urgente', 'alta', 'normale', 'bassa'].includes(urg) ? urg : '', tecnici: tec,
    })
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500)
  }
})
