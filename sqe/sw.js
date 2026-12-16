/* Keeps the cards working with no signal. The app and its card files come from the network when there is one, so
   an update always arrives, and from the saved copy when there is not (or when the network takes too long). */
const CACHE = 'flk2-cards-v1';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'data/index.json'])).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const save = (req, res) => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); } return res; };
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    const saved = () => caches.match(req, {ignoreSearch: true}).then(r => r || (req.mode === 'navigate' ? caches.match('./') : undefined));
    /* A card file that does not arrive whole (an error page, or JSON that does not parse after a publish that went
       wrong) is treated like no signal: the saved copy is used, and is not replaced. */
    const deck = /\/data\/[^/]+\.json$/.test(url.pathname);
    const whole = res => !deck ? res : res.ok ? res.clone().json().then(() => res) : Promise.reject(new Error('deck ' + res.status));
    e.respondWith(new Promise((resolve, reject) => {
      let done = false;
      const late = setTimeout(() => saved().then(r => { if (r && !done) { done = true; resolve(r); } }), 4000);
      fetch(req).then(whole).then(res => { clearTimeout(late); save(req, res); if (!done) { done = true; resolve(res); } })
        .catch(() => { clearTimeout(late); saved().then(r => { if (done) return; done = true; r ? resolve(r) : reject(new Error('offline')); }); });
    }));
  } else if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => save(req, res))));
  }
});
