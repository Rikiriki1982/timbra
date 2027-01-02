// Service worker: l'app resta apribile anche offline. Rete per prima, cache come riserva.
// Memorizza solo i file dell'app (stessa origine), mai le chiamate a Supabase.
const C = 'ptp-pages46';
const JS = ['01-collegamento', '02-base', '03-azioni', '04-pdf', '05-viste', '06-ticket', '07-impostazioni', '07b-lavori', '08-avvio', '09-grafica'].map(f => './js/' + f + '.js?v=20270102');
// libreria del database dentro l'app (non da un sito esterno): così l'app si apre anche senza internet
const FILES = ['./', './index.html', './config.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './js/lib/supabase.min.js?v=2.45.4', './css/tema.css?v=20270102', ...JS];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ptp-pages') && x !== C).map(x => caches.delete(x)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method === 'POST' && u.origin === location.origin && u.pathname.endsWith('/share-target')) {
    // contenuto condiviso da un'altra app (es. WhatsApp): lo teniamo da parte e apriamo l'app
    e.respondWith((async () => {
      try {
        const fd = await r.formData(), c = await caches.open('ptp-share');
        await c.put('meta', new Response(JSON.stringify({ title: fd.get('title') || '', text: fd.get('text') || '', url: fd.get('url') || '' })));
        const f = fd.get('media');
        if (f && f.size) await c.put('file', new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || 'vocale') } }));
      } catch (_) {}
      return Response.redirect(new URL('./?share=1', self.registration.scope).href, 303);
    })());
    return;
  }
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    fetch(r, { cache: 'no-cache' })
      .then(res => { const copy = res.clone(); caches.open(C).then(c => c.put(r, copy)); return res; })
      .catch(() => caches.match(r).then(m => m || caches.match('./index.html')))
  );
});

// Notifiche push (arrivano anche ad app chiusa)
// iPhone: ogni push DEVE mostrare una notifica. Se per 3 volte non la mostra (app aperta o già timbrato),
// iOS toglie in silenzio il permesso e le notifiche non arrivano più ad app chiusa.
const UA = self.navigator.userAgent || '';
let IOS = /iphone|ipad|ipod/i.test(UA) || (/macintosh/i.test(UA) && /safari/i.test(UA) && !/chrome|chromium|edg|firefox/i.test(UA));
const OPZ = d => ({
  body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png',
  tag: d.tag || 'presenze', renotify: true, requireInteraction: true, silent: false,
  vibrate: [400, 150, 400, 150, 800], timestamp: Date.now(), data: { url: d.url || './' }
});
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(gestisciPush(d));
});
async function gestisciPush(d) {
  const titolo = d.title || 'Presenze & Ticket Pro';
  if (await giaTimbrato(d.tag)) {
    await chiudi(d.tag);
    // su iPhone una notifica va mostrata comunque: la mostriamo e la togliamo subito
    if (IOS) { await self.registration.showNotification(titolo, Object.assign(OPZ(d), { requireInteraction: false, silent: true })); await chiudi(d.tag || 'presenze'); }
    return;
  }
  const l = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }).catch(() => []);
  const v = l.filter(c => c.visibilityState === 'visible');
  v.forEach(c => c.postMessage({ type: 'push', title: d.title, body: d.body, tag: d.tag }));   // app aperta: avviso anche dentro l'app
  if (v.length && !IOS) return;   // Android/PC con l'app davanti: basta l'avviso dentro l'app
  return self.registration.showNotification(titolo, OPZ(d));
}
// promemoria «Timbra l'entrata/uscita» arrivato quando su questo telefono si è già timbrato (l'app lo segna in ptp-stato): non lo mostriamo
function giaTimbrato(tag) {
  if (tag !== 'in' && tag !== 'out') return Promise.resolve(false);
  const n = new Date(), p = x => String(x).padStart(2, '0'), oggi = n.getFullYear() + '-' + p(n.getMonth() + 1) + '-' + p(n.getDate());
  return caches.open('ptp-stato').then(c => c.match('stato')).then(r => r ? r.json() : {}).then(s => s.date === oggi && !!s[tag]).catch(() => false);
}
function chiudi(tag) { return self.registration.getNotifications({ tag }).then(l => l.forEach(x => x.close())).catch(() => {}); }
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const u = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    const pagina = u !== self.registration.scope;   // notifica che porta a una pagina precisa (es. Messaggi)
    for (const c of l) if (c.url.startsWith(self.registration.scope) && 'focus' in c) return pagina && 'navigate' in c ? c.focus().then(w => (w || c).navigate(u)) : c.focus();
    return self.clients.openWindow(u);
  }));
});
