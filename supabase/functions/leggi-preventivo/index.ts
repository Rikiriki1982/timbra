// Edge Function "leggi-preventivo": legge il testo di un preventivo fatto fuori dall'app
// (Word, PDF, Excel...) e ne ricava cliente, oggetto, righe con quantità e prezzi, note.
// Usa l'intelligenza artificiale gratuita di Groq con la stessa chiave della trascrizione (GROQ_API_KEY).
// Solo Proprietario e Admin. Non salva niente: risponde solo con i dati trovati, che si controllano nell'app.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })

// modelli gratuiti di Groq, in ordine: se uno viene tolto si passa da solo al successivo
const MODELS = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant']
const s = (v: unknown, n = 300) => (typeof v === 'string' ? v.trim().slice(0, n) : typeof v === 'number' ? String(v) : '')
const s1 = (v: unknown, n = 300) => s(v, n).replace(/\s+/g, ' ')
// numeri scritti all'italiana o all'inglese ("1.234,50", "1234.5", "€ 500,00")
const num = (v: unknown): number => {
  if (typeof v === 'number') return isFinite(v) ? v : 0
  let t = String(v ?? '').replace(/[^\d,.\-]/g, '')
  if (!t) return 0
  if (t.includes(',') && t.includes('.')) t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  else if (t.includes(',')) t = t.replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const x = parseFloat(t)
  return isFinite(x) ? x : 0
}
const r2 = (x: number) => Math.round(x * 100) / 100

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!
    const svc = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const caller = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
    const { data: { user } } = await caller.auth.getUser()
    if (!user) return json({ error: 'Non autenticato' }, 401)
    const { data: me } = await createClient(url, svc).from('profiles').select('active,role').eq('id', user.id).single()
    if (!me || !me.active || !['admin', 'super'].includes(me.role)) return json({ error: 'Permesso negato' }, 403)

    const key = Deno.env.get('GROQ_API_KEY')
    if (!key) return json({ error: 'Servizio non ancora attivato: manca la chiave GROQ_API_KEY.' }, 501)

    const b = await req.json().catch(() => ({}))
    const text = String(b.text ?? '').slice(0, 15000).trim()
    if (text.length < 20) return json({ error: 'Nel file non c\'è testo da leggere' }, 400)
    const ditta = s1(b.ditta, 120)

    const sys = `Leggi il testo di un preventivo italiano (estratto da Word, PDF o Excel: le celle delle tabelle sono separate da " | ") e ricavane i dati.
${ditta ? `Il preventivo è stato fatto dalla ditta "${ditta}": quella NON è il cliente, il cliente è il destinatario ("Spett.le", "Cliente", "Destinatario"...).` : 'Il cliente è il destinatario ("Spett.le", "Cliente", "Destinatario"...), non la ditta che fa il preventivo.'}
Rispondi SOLO con un oggetto JSON con queste chiavi (stringa vuota, 0 o [] se il dato non c'è: NON inventare niente):
"numero": numero del preventivo come scritto,
"data": data del preventivo nel formato AAAA-MM-GG,
"validita": giorni di validità (numero),
"oggetto": oggetto del preventivo,
"cliente": {"nome": ragione sociale, "piva": partita IVA (solo cifre), "cf": codice fiscale, "legale": via e città della sede (senza CAP e provincia), "cap": CAP, "prov": sigla provincia di 2 lettere, "esecutiva": luogo dei lavori se diverso dalla sede, "ref": persona di riferimento, "tel": telefono, "email": email, "sdi": codice SDI o PEC},
"righe": elenco delle voci di prezzo, ognuna {"titolo": nome breve della voce, "descr": dettagli della voce se ci sono, "cat": "man" se è manodopera/ore/giornate di lavoro/squadra/tecnici, "mat" se è materiale/prodotto/noleggio/servizio, "qta": quantità come numero (1 se è a corpo, forfait o servizio unico), "um": unità di misura breve ("pz", "h", "gg", "m", "corpo"...), "prezzo": prezzo unitario come numero se scritto, "totale": importo totale della riga come numero se scritto, "sconto": sconto % della riga (0 se non c'è)},
"sconto": sconto sul totale del preventivo come numero (0 se non c'è), "scontoTipo": "%" se è in percentuale, "€" se è un importo,
"iva": aliquota IVA % se scritta (0 se non c'è),
"totale": totale complessivo IVA esclusa come scritto nel documento (numero),
"note": note, prescrizioni e dettagli dell'intervento (testo completo, con gli a capo),
"pag": modalità di pagamento,
"tempi": tempi di consegna o durata dei lavori,
"cond": condizioni generali.
Le righe dei totali, subtotali e IVA NON sono voci: non metterle in "righe".`

    let out: Record<string, any> | null = null, last = ''
    const models = [Deno.env.get('GROQ_MODEL'), ...MODELS].filter(Boolean) as string[]
    for (const model of models) {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model, temperature: 0, max_tokens: 6000, response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: sys }, { role: 'user', content: text }],
        }),
      })
      if (r.status === 429) return json({ error: 'Troppe richieste: riprova tra un minuto.' }, 502)
      if (!r.ok) { last = (await r.text()).slice(0, 200); continue }       // modello tolto o non disponibile: provo il prossimo
      try { out = JSON.parse((await r.json()).choices?.[0]?.message?.content || '{}'); break } catch (_) { last = 'risposta non valida' }
    }
    if (!out) return json({ error: 'Servizio AI non disponibile: ' + last }, 502)

    const c = (out.cliente && typeof out.cliente === 'object') ? out.cliente : {}
    const data = s1(out.data, 10)
    const righe = (Array.isArray(out.righe) ? out.righe : []).slice(0, 200).map((x: any) => {
      const qta = num(x?.qta) > 0 ? num(x.qta) : 1, tot = num(x?.totale)
      let prezzo = num(x?.prezzo)
      if (!prezzo && tot) prezzo = r2(tot / qta)                     // c'è solo l'importo della riga: prezzo unitario = importo / quantità
      return {
        titolo: s1(x?.titolo, 200), descr: s(x?.descr, 2000), cat: x?.cat === 'man' ? 'man' : 'mat',
        qta, um: s1(x?.um, 10) || 'pz', prezzo, totale: tot, sconto: Math.min(100, Math.max(0, num(x?.sconto))),
      }
    }).filter((x: any) => x.titolo || x.descr)
    return json({
      numero: s1(out.numero, 40), data: /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : '', validita: Math.max(0, Math.round(num(out.validita))),
      oggetto: s(out.oggetto, 500),
      cliente: {
        nome: s1(c.nome, 200), piva: s1(c.piva, 20).replace(/\D/g, ''), cf: s1(c.cf, 20).toUpperCase(), legale: s1(c.legale, 200),
        cap: s1(c.cap, 5).replace(/\D/g, ''), prov: s1(c.prov, 2).toUpperCase(), esecutiva: s1(c.esecutiva, 200), ref: s1(c.ref, 120),
        tel: s1(c.tel, 40), email: s1(c.email, 120), sdi: s1(c.sdi, 120),
      },
      righe, sconto: Math.max(0, num(out.sconto)), scontoTipo: out.scontoTipo === '€' ? '€' : '%', iva: Math.max(0, num(out.iva)),
      totale: Math.max(0, num(out.totale)), note: s(out.note, 4000), pag: s(out.pag, 500), tempi: s(out.tempi, 300), cond: s(out.cond, 4000),
    })
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500)
  }
})
