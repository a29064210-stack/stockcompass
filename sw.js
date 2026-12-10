/* StockCompass 離線快取：版本 202612100846
   只快取這個網站自己的檔案；股價、同步等外部連線一律直接上網，不經過快取 */
const CACHE = 'sc-202612100846';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== 'sc-fonts').map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET') return;
  /* Google 字型：第一次下載後存在手機裡，之後直接用 */
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open('sc-fonts').then((c) => c.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }))));
    return;
  }
  if (url.origin !== location.origin) return;
  /* 主程式：先用手機裡的版本立刻打開，同時在背景下載新版；有不同就通知畫面「有新版本」 */
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('index.html')) {
    const cacheP = caches.open(CACHE); const hitP = cacheP.then((c) => c.match('index.html'));
    const netP = fetch(new Request(url.origin + url.pathname, { cache: 'no-cache', credentials: 'same-origin' })).then(async (r) => {
      if (!r || !r.ok) return null;
      const c = await cacheP; const prev = await c.match('index.html'); /* 另外讀一份；交給畫面的那份不能再讀 */
      const txt = await r.clone().text(); const old = prev ? await prev.text() : null;
      await c.put('index.html', r.clone());
      if (old !== null && old !== txt) { const cs = await self.clients.matchAll({ type: 'window' }); cs.forEach((cl) => cl.postMessage({ type: 'sc-update' })); }
      return r;
    }).catch(() => null);
    e.respondWith(hitP.then((hit) => hit || netP.then((r) => r || new Response('離線中，請連上網路後再打開一次', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))));
    e.waitUntil(netP);
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); return r; })));
});
/* 畫面打開後回報自己的版本；手機裡存的版本比較新時，提示「有新版本」 */
self.addEventListener('message', (e) => {
  if (!e.data || e.data.type !== 'sc-hello' || !e.source) return;
  e.waitUntil(caches.open(CACHE).then((c) => c.match('index.html')).then((r) => (r ? r.text() : '')).then((t) => {
    const m = t.match(/window\.SC_BUILD = '(\d+)'/);
    if (m && m[1] !== e.data.build) e.source.postMessage({ type: 'sc-update' });
  }));
});
/* 點通知時打開 App */
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => { for (const c of cs) { if ('focus' in c) return c.focus(); } return self.clients.openWindow('./'); }));
});
