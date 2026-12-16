/* Keeps the cards working with no signal. The app and its card files come from the network when there is one, so
   an update always arrives, and from the saved copy when there is not (or when the network takes too long). */
const CACHE = 'flk2-cards-v1';
let slowUntil = 0;   // the network has just crawled: for half a minute, answer from the saved copy without waiting again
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
    /* The same for the page itself: an error page from the host must not replace a saved copy on screen. */
    const whole = res => !res.ok ? Promise.reject(res) : deck ? res.clone().json().then(() => res) : res;
    e.respondWith(new Promise((resolve, reject) => {
      let done = false;
      const late = setTimeout(() => saved().then(r => { if (r && !done) { done = true; slowUntil = Date.now() + 30000; resolve(r); } }), Date.now() < slowUntil ? 0 : 4000);
      fetch(req).then(whole).then(res => { clearTimeout(late); save(req, res); if (!done) { done = true; resolve(res); } })
        .catch(err => { clearTimeout(late); saved().then(r => { if (done) return; done = true; r ? resolve(r) : err instanceof Response ? resolve(err) : reject(new Error('offline')); }); });
    }));
  } else if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => save(req, res))));
  }
});
