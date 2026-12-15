/* 騎食 Service Worker
 * - App 外殼與路線索引：預先快取，離線也能開
 * - 路線詳情 data/r/*.json、吃貨索引：看過就存（離線可再看）
 * - 地圖圖磚、OSRM 路線服務：一律直接連線，不預先下載也不另外快取（遵守 OSM / FOSSGIS 使用政策）*/
const VERSION = 'qishi-v3';
const DATA = 'qishi-data-v1';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/hours.js', 'js/ga-worker.js', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'data/routes.json', 'data/stats.json'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== DATA).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  const isData = u.pathname.includes('/data/r/') || u.pathname.endsWith('/data/foods.json') || u.pathname.endsWith('/data/overview.json');
  const store = isData ? DATA : VERSION;
  // 網路優先、失敗用快取（資料每週更新，需要拿到新版）
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(store).then(c => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
