/* 騎食 — 主程式（無框架、全部在瀏覽器執行；資料為建置時預先算好的靜態 JSON） */
'use strict';
(() => {
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------------- 圖示 ---------------- */
const sv = (d, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  compass: sv('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
  map: sv('<path d="M9 4L3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5z"/><path d="M9 4v13M15 6.5v13"/>'),
  bowl: sv('<path d="M3 11h18a9 9 0 0 1-18 0z"/><path d="M8 7c0-1.5 1-2 1-3.5M12 7c0-1.5 1-2 1-3.5M16 7c0-1.5 1-2 1-3.5"/>'),
  user: sv('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>', 2.2),
  info: sv('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.8v.2"/>'),
  back: sv('<path d="M15 5l-7 7 7 7"/>', 2.4),
  heart: sv('<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>'),
  heartF: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/></svg>',
  share: sv('<path d="M12 15V3M7.5 7.5L12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'),
  download: sv('<path d="M12 3v12M7 10.5l5 5 5-5M4 20h16"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>', 2.4),
  check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 2.6),
  x: sv('<path d="M6 6l12 12M18 6L6 18"/>', 2.4),
  locate: sv('<circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7.5"/>'),
  sort: sv('<path d="M7 4v16M3.5 16.5L7 20l3.5-3.5M17 20V4M13.5 7.5L17 4l3.5 3.5"/>'),
  route: sv('<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H16a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h7.5"/>'),
  flag: sv('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  sparkle: sv('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'),
  bike: sv('<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7h6l2 7M10 9l-1.5-3H7M14 6h2.5"/><path d="M10 9l2.5 7"/>'),
  offline: sv('<path d="M12 3v11M7.5 9.5L12 14l4.5-4.5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>'),
  trash: sv('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  ate: sv('<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 0-3 2.5-3 6s1 4 3 4v8"/>'),
};
const icon = (el) => { $$('[data-i]', el).forEach(s => { s.innerHTML = I[s.dataset.i] || ''; }); };

/* ---------------- 常數 ---------------- */
const SRC = [{ k: 'tour', label: '觀光署精選', cls: 'b-tour', color: '#e2512b' }, { k: 'osm', label: '環島與路網', cls: 'b-osm', color: '#2a5aa0' }, { k: 'tdx', label: '縣市自行車道', cls: 'b-tdx', color: '#17795a' }];
const DIFF = ['輕鬆', '中等', '挑戰'];
const FOODCAT = { meal: ['餐廳', '#e2512b'], snack: ['小吃速食', '#f08a24'], drink: ['手搖飲', '#8e5bd0'], cafe: ['咖啡', '#7a5230'], sweet: ['甜點烘焙', '#d6457a'], ice: ['冰品', '#2e9bd6'], market: ['市場', '#3f8f4a'], night: ['夜市', '#b83280'] };
const SUPCAT = { store: ['超商', '#2b6cb0'], water: ['飲水', '#1c9cc8'], wc: ['廁所', '#6b7280'], bikeshop: ['單車店', '#17795a'], pump: ['打氣維修站', '#0f766e'], rent: ['租車', '#a16207'], ubike: ['YouBike', '#d69e00'], train: ['火車站', '#374151'], hsr: ['高鐵站', '#c2410c'], rest: ['休憩點', '#65a30d'], station_bike: ['鐵馬驛站', '#0e7490'], localfood: ['地方小吃', '#e2512b'], souvenir: ['特產', '#9333ea'] };
const CITIES = ['臺北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣'];
const LENS = [['', '不限長度'], ['a', '10 公里內'], ['b', '10–30 公里'], ['c', '30–80 公里'], ['d', '80 公里以上']];
const SORTS = [['rec', '推薦'], ['food', '美食最多'], ['dens', '美食密度'], ['flat', '爬升最少'], ['short', '最短'], ['long', '最長']];
const SPEEDS = [[12, '悠閒（時速 12）'], [16, '一般（時速 16）'], [22, '運動（時速 22）']];
const ROUTE_HOST = 'https://routing.openstreetmap.de/routed-bike';
const LS = 'qishi.v1';

/* ---------------- 本機資料（收藏、騎過、吃過、吃貨清單） ---------------- */
let me = { fav: [], rode: [], ate: [], basket: [], plans: [] };
try { me = Object.assign(me, JSON.parse(localStorage.getItem(LS) || '{}')); } catch {}
const save = () => { try { localStorage.setItem(LS, JSON.stringify(me)); } catch {} };
const has = (arr, v) => arr.includes(v);
const toggle = (arr, v) => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.unshift(v); save(); return i < 0; };
const foodKey = (f) => f.n + '@' + f.la.toFixed(4) + ',' + f.lo.toFixed(4);
const inBasket = (f) => me.basket.some(b => foodKey(b) === foodKey(f));

/* ---------------- 工具 ---------------- */
function decode(str, prec = 5) {
  const f = 10 ** prec; let i = 0, lat = 0, lon = 0; const out = [];
  while (i < str.length) {
    for (const k of [0, 1]) {
      let b, s = 0, r = 0;
      do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << s; s += 5; } while (b >= 32);
      const d = (r & 1) ? ~(r >> 1) : (r >> 1);
      if (k === 0) lat += d; else lon += d;
    }
    out.push([lat / f, lon / f]);
  }
  return out;
}
function hav(a, b) {
  const R = 6371.0088, p = Math.PI / 180;
  const h = Math.sin((b[0] - a[0]) * p / 2) ** 2 + Math.cos(a[0] * p) * Math.cos(b[0] * p) * Math.sin((b[1] - a[1]) * p / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const fmtKm = (km) => km == null ? '—' : km < 1 ? Math.round(km * 1000) + ' 公尺' : (km < 10 ? km.toFixed(1) : Math.round(km)) + ' 公里';
const fmtKmShort = (km) => km < 10 ? km.toFixed(1) : Math.round(km).toString();
function fmtDur(min) { min = Math.round(min); if (min < 60) return min + ' 分'; const h = Math.floor(min / 60), m = min % 60; return h + ' 小時' + (m ? ' ' + m + ' 分' : ''); }
function clock(hhmm, add) { const [h, m] = hhmm.split(':').map(Number); const t = h * 60 + m + Math.round(add); const r = ((t % 1440) + 1440) % 1440; return String(Math.floor(r / 60)).padStart(2, '0') + ':' + String(r % 60).padStart(2, '0') + (t >= 1440 ? '（隔天）' : ''); }
/** 估計騎乘時間（分）：平路速度 + 每爬升 100 公尺加 10 分鐘（概估） */
const rideMin = (km, gain, speed = 15) => km / speed * 60 + (gain || 0) / 100 * 10;
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }
const b64u = { enc: (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: (s) => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))) };
async function getJSON(url) { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }

/* ---------------- 縮圖（路線形狀 SVG） ---------------- */
function thumbSVG(th, color) {
  const pts = decode(th, 4); if (pts.length < 2) return '';
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [la, lo] of pts) { a = Math.min(a, la); c = Math.max(c, la); b = Math.min(b, lo); d = Math.max(d, lo); }
  const k = Math.cos(((a + c) / 2) * Math.PI / 180);
  const w = (d - b) * k || 1e-6, h = (c - a) || 1e-6, s = 52 / Math.max(w, h);
  const ox = (64 - w * s) / 2, oy = (64 - h * s) / 2;
  const path = pts.map(([la, lo], i) => (i ? 'L' : 'M') + (ox + (lo - b) * k * s).toFixed(1) + ' ' + (oy + (c - la) * s).toFixed(1)).join('');
  const [sx, sy] = path.slice(1).split('L')[0].split(' ');
  return `<svg viewBox="0 0 64 64"><path d="${path}" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${sx}" cy="${sy}" r="3.6" fill="#fff" stroke="${color}" stroke-width="2"/></svg>`;
}

/* ---------------- 資料 ---------------- */
let DB = null, ROUTES = [], BYID = new Map(), STATS = null;
async function loadIndex() {
  const [d, st] = await Promise.all([getJSON('data/routes.json'), getJSON('data/stats.json').catch(() => null)]);
  DB = d; ROUTES = d.routes; STATS = st;
  ROUTES.forEach((r, i) => { r.i = i; r.key = (r.n + ' ' + r.c.join(' ') + ' ' + (r.t || '') + ' ' + (r.ref || '')).toLowerCase(); BYID.set(r.id, r); });
}
const routeCache = new Map();
async function loadRoute(id) {
  if (routeCache.has(id)) return routeCache.get(id);
  const r = await getJSON('data/r/' + encodeURIComponent(id) + '.json');
  r.parts = r.geo.map(g => decode(g));
  routeCache.set(id, r); if (routeCache.size > 12) routeCache.delete(routeCache.keys().next().value);
  return r;
}
let FOODS = null;
async function loadFoods() { if (!FOODS) FOODS = (await getJSON('data/foods.json')).map(x => ({ n: x[0], c: x[1], la: x[2], lo: x[3], off: x[4], rs: x[5], k: x[0].toLowerCase() })); return FOODS; }

/* ---------------- 地圖 ---------------- */
const TILE = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTR = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> 貢獻者';
function makeMap(el, opts = {}) {
  const m = L.map(el, Object.assign({ zoomControl: false, preferCanvas: true, attributionControl: true, center: [23.7, 121], zoom: 7, maxZoom: 19 }, opts));
  L.tileLayer(TILE, { maxZoom: 19, attribution: ATTR, crossOrigin: true }).addTo(m);
  m.attributionControl.setPrefix(false);
  return m;
}

/* ---------------- 路由 ---------------- */
const pages = { explore: '#pExplore', map: '#pMap', food: '#pFood', me: '#pMe', route: '#pRoute', plan: '#pPlan' };
let current = null; const scrollPos = {};
function show(name) {
  if (current && current !== name) scrollPos[current] = window.scrollY;
  Object.entries(pages).forEach(([k, s]) => { $(s).hidden = k !== name; });
  document.body.classList.toggle('in-detail', name === 'route' || name === 'plan');
  document.body.classList.toggle('on-map', name === 'map');
  $$('#tabbar button').forEach(b => b.classList.toggle('on', b.dataset.t === name));
  const prev = current; current = name;
  if (name === 'route' || name === 'plan') window.scrollTo(0, 0);
  else if (prev !== name) requestAnimationFrame(() => window.scrollTo(0, scrollPos[name] || 0));
  updateBasket();
}
async function router() {
  const h = location.hash || '#/';
  const [path, qs] = h.slice(1).split('?');
  const params = new URLSearchParams(qs || '');
  closeSheet();
  if (path.startsWith('/r/')) { show('route'); await openRoute(decodeURIComponent(path.slice(3)), params); }
  else if (path === '/plan') { show('plan'); openPlan(params); }
  else if (path === '/map') { show('map'); initBigMap(); }
  else if (path === '/food') { show('food'); renderFood(); }
  else if (path === '/me') { show('me'); renderMe(); }
  else { show('explore'); }
  document.title = { route: '路線', plan: '吃貨行程', map: '地圖', food: '吃貨模式', me: '我的' }[current] ? ({ route: '路線', plan: '吃貨行程', map: '地圖', food: '吃貨模式', me: '我的' }[current] + '｜騎食') : '騎食｜全台自行車道 × 沿線美食';
}
function goBack(fallback = '#/') { if (history.length > 1 && document.referrer !== undefined && sessionStorage.getItem('qishi.nav')) history.back(); else location.hash = fallback; }

/* ---------------- 探索 ---------------- */
const F = { q: '', city: '', len: '', diff: '', src: '', sort: 'rec', fav: false };
function filtered() {
  const q = F.q.trim().toLowerCase();
  let rs = ROUTES.filter(r => {
    if (q && !q.split(/\s+/).every(w => r.key.includes(w.replace(/台/g, '臺')) || r.key.includes(w))) return false;
    if (F.city && !r.c.includes(F.city)) return false;
    if (F.src !== '' && r.s !== +F.src) return false;
    if (F.diff !== '' && r.d !== +F.diff) return false;
    if (F.fav && !has(me.fav, r.id)) return false;
    if (F.len === 'a' && r.L >= 10) return false;
    if (F.len === 'b' && (r.L < 10 || r.L >= 30)) return false;
    if (F.len === 'c' && (r.L < 30 || r.L >= 80)) return false;
    if (F.len === 'd' && r.L < 80) return false;
    return true;
  });
  const dens = (r) => r.L >= 3 ? r.f / r.L : r.f / 3;
  const S = { rec: (a, b) => a.s - b.s || (b.off * 3 + b.f) - (a.off * 3 + a.f), food: (a, b) => b.f - a.f, dens: (a, b) => dens(b) - dens(a), flat: (a, b) => (a.g ?? 9e9) / Math.max(a.L, 1) - (b.g ?? 9e9) / Math.max(b.L, 1) || b.L - a.L, short: (a, b) => a.L - b.L, long: (a, b) => b.L - a.L };
  return rs.sort(S[F.sort]);
}
function chip(label, on, attrs = '', extra = '') { return `<button class="chip${on ? ' on' : ''}" ${attrs}>${extra}${esc(label)}</button>`; }
function renderChips() {
  const el = $('#filterChips');
  el.innerHTML =
    chip(F.city || '全部縣市', !!F.city, 'data-f="city"') +
    chip(LENS.find(x => x[0] === F.len)[1] === '不限長度' ? '長度' : LENS.find(x => x[0] === F.len)[1], !!F.len, 'data-f="len"') +
    chip(F.diff === '' ? '難度' : DIFF[F.diff], F.diff !== '', 'data-f="diff"') +
    SRC.map((s, i) => chip(s.label, F.src === String(i), `data-src="${i}"`, `<i class="dot" style="background:${s.color}"></i>`)).join('') +
    chip('已收藏', F.fav, 'data-fav="1"', I.heart);
  $('#btnSort').innerHTML = I.sort + esc(SORTS.find(s => s[0] === F.sort)[1]);
}
let listRows = [], listShown = 0;
function routeCard(r) {
  const s = SRC[r.s];
  const sub = [r.c.slice(0, 3).join('・') + (r.c.length > 3 ? ` 等 ${r.c.length} 縣市` : ''), r.t].filter(Boolean).join(' ') || '縣市未標示';
  const gain = r.g == null ? '' : `<span>爬升 <b>${r.g}</b> 公尺</span>`;
  return `<button class="rcard" data-go="#/r/${encodeURIComponent(r.id)}">
    <div class="thumb" style="background:${s.color}14">${thumbSVG(r.th, s.color)}</div>
    <div style="min-width:0">
      <div class="rc-name">${esc(r.n)}</div>
      <div class="rc-sub"><span class="badge ${s.cls}">${s.label}</span> ${esc(sub)}</div>
      <div class="rc-meta"><span><b>${fmtKmShort(r.L)}</b> 公里</span>${gain}${r.d != null ? `<span class="d${r.d}">${DIFF[r.d]}</span>` : ''}<span class="food">${r.f ? '美食 ' + r.f : '沿線少店家'}</span>${has(me.fav, r.id) ? '<span style="color:var(--tomato)">♥</span>' : ''}</div>
    </div></button>`;
}
function renderList(reset = true) {
  if (reset) { listRows = filtered(); listShown = 0; $('#routeList').innerHTML = ''; }
  $('#resultCount').textContent = `${listRows.length.toLocaleString()} 條路線`;
  const next = listRows.slice(listShown, listShown + 30);
  $('#routeList').insertAdjacentHTML('beforeend', next.map(routeCard).join(''));
  listShown += next.length;
  if (!listRows.length) $('#routeList').innerHTML = `<div class="empty"><b>找不到符合的路線</b>換個關鍵字，或放寬篩選條件看看。</div>`;
}
function initExplore() {
  const s = STATS;
  $('#heroStats').innerHTML = s ? `全台 <b>${s.routes.toLocaleString()}</b> 條自行車道・<b>${s.totalKm.toLocaleString()}</b> 公里・沿線 <b>${s.foodsOnRoutes.toLocaleString()}</b> 家美食` : `全台 <b>${ROUTES.length}</b> 條自行車道`;
  renderChips(); renderList();
  let t; $('#q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value; renderList(); }, 160); });
  $('#filterChips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.src != null) { F.src = F.src === b.dataset.src ? '' : b.dataset.src; }
    else if (b.dataset.fav) { F.fav = !F.fav; }
    else if (b.dataset.f === 'city') {
      const cnt = {}; ROUTES.forEach(r => r.c.forEach(c => { cnt[c] = (cnt[c] || 0) + 1; }));
      return pick('選擇縣市', [['', '全部縣市', ROUTES.length], ...CITIES.filter(c => cnt[c]).map(c => [c, c, cnt[c]])], F.city, (v) => { F.city = v; renderChips(); renderList(); });
    } else if (b.dataset.f === 'len') return pick('路線長度', LENS, F.len, (v) => { F.len = v; renderChips(); renderList(); });
    else if (b.dataset.f === 'diff') return pick('難度', [['', '不限'], ['0', '輕鬆'], ['1', '中等'], ['2', '挑戰']], F.diff, (v) => { F.diff = v; renderChips(); renderList(); },
      '難度依長度、累積爬升與最陡路段（約 500 公尺區間）概算：輕鬆＝25 公里內、爬升 250 公尺內、坡度 5% 內；挑戰＝80 公里以上、爬升 800 公尺以上或坡度 9% 以上；其餘為中等。');
    renderChips(); renderList();
  });
  $('#btnSort').addEventListener('click', () => pick('排序', SORTS, F.sort, (v) => { F.sort = v; renderChips(); renderList(); }));
  new IntersectionObserver((en) => { if (en[0].isIntersecting && current === 'explore' && listShown < listRows.length) renderList(false); }, { rootMargin: '600px' }).observe($('#listSentinel'));
  $('#btnAbout').innerHTML = I.info; $('#btnAbout').onclick = () => { location.hash = '#/me'; setTimeout(() => $('#srcSec')?.scrollIntoView({ behavior: 'smooth' }), 120); };
}

/* ---------------- 底部面板 ---------------- */
function openSheet(html, onMount) {
  $('#sheetBody').onclick = null; $('#sheetBody').innerHTML = html; $('#sheet').hidden = false; $('#sheetBackdrop').hidden = false; $('#sheet').scrollTop = 0;
  if (onMount) onMount($('#sheetBody'));
}
function closeSheet() { $('#sheet').hidden = true; $('#sheetBackdrop').hidden = true; }
function pick(title, opts, cur, cb, note) {
  openSheet(`<h2>${esc(title)}</h2>${note ? `<p class="note" style="margin:-6px 0 8px">${esc(note)}</p>` : ''}` + opts.map(([v, l, n]) => `<button class="opt${String(v) === String(cur) ? ' on' : ''}" data-v="${esc(v)}"><span>${esc(l)}</span>${n != null ? `<small>${n}</small>` : String(v) === String(cur) ? I.check.replace('<svg', '<svg style="width:18px;height:18px"') : ''}</button>`).join(''),
    (el) => { el.onclick = (e) => { const b = e.target.closest('.opt'); if (!b) return; closeSheet(); cb(b.dataset.v); }; });
}

/* ---------------- 全台地圖 ---------------- */
let bigMap = null, ovLayers = [[], [], []], ovShown = [true, true, true], locMarker = null;
async function initBigMap() {
  if (bigMap) { setTimeout(() => bigMap.invalidateSize(), 50); return; }
  bigMap = makeMap('bigMap', { renderer: L.canvas({ tolerance: 10 }) }); // 只用一個畫布，避免定位點的畫布蓋住路線、點不到
  $('#fabLocate').innerHTML = I.locate;
  $('#mapLegend').innerHTML = SRC.map((s, i) => `<button data-i="${i}"><i style="background:${s.color}"></i>${s.label}</button>`).join('');
  $('#mapLegend').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i; ovShown[i] = !ovShown[i]; b.classList.toggle('off', !ovShown[i]);
    ovLayers[i].forEach(l => ovShown[i] ? l.addTo(bigMap) : l.remove());
  });
  toast('載入全台路線中…');
  try {
    const ov = await getJSON('data/overview.json');
    const groups = [[], [], []];
    for (const [id, parts] of ov) {
      const r = BYID.get(id); if (!r) continue;
      const lines = parts.map(p => decode(p));
      const pl = L.polyline(lines, { color: SRC[r.s].color, weight: r.s === 2 ? 2.5 : 3.5, opacity: .85 });
      pl.on('click', (e) => { L.DomEvent.stop(e); peek(r, pl); });
      groups[r.s].push(pl);
    }
    // 先畫縣市路網，再畫路網與精選（較重要的在上層）
    [2, 1, 0].forEach(i => { groups[i].forEach(l => l.addTo(bigMap)); ovLayers[i] = groups[i]; });
  } catch (e) { toast('路線圖載入失敗，請稍後再試'); }
  bigMap.on('click', () => { $('#mapPeek').hidden = true; updateBasket(); if (peekHL) { peekHL.setStyle({ weight: peekHL._w }); peekHL = null; } });
  $('#fabLocate').onclick = () => locate((p) => {
    if (locMarker) locMarker.remove();
    locMarker = L.circleMarker(p, { radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).addTo(bigMap);
    bigMap.setView(p, 13);
    const near = ROUTES.map(r => [r, distToBox(p, r.b)]).sort((a, b) => a[1] - b[1]).slice(0, 1)[0];
    if (near) toast(`離你最近：${near[0].n}（約 ${fmtKm(near[1])}）`);
  });
}
let peekHL = null;
function peek(r, pl) {
  if (peekHL) peekHL.setStyle({ weight: peekHL._w });
  pl._w = pl.options.weight; pl.setStyle({ weight: 7 }); pl.bringToFront(); peekHL = pl;
  $('#mapPeek').innerHTML = routeCard(r); $('#mapPeek').hidden = false; $('#basketBtn').hidden = true;
}
function distToBox(p, b) { const la = Math.min(Math.max(p[0], b[0]), b[2]), lo = Math.min(Math.max(p[1], b[1]), b[3]); return hav(p, [la, lo]); }
function locate(cb) {
  if (!navigator.geolocation) return toast('這台裝置不支援定位');
  toast('定位中…');
  navigator.geolocation.getCurrentPosition((pos) => cb([pos.coords.latitude, pos.coords.longitude]), () => toast('無法取得位置，請確認已允許定位'), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}

/* ---------------- 路線詳情 ---------------- */
let supFilter = '';
let rMap = null, rLayers = null, R = null, poiTab = 'food', foodFilter = { cat: '', open: false, off: false }, foodLimit = 60, hoverMk = null;
async function openRoute(id, params) {
  const meta = BYID.get(id);
  $('#routeBody').innerHTML = `<div class="empty">載入路線中…</div>`;
  $('#btnBack').innerHTML = I.back; $('#btnShare').innerHTML = I.share;
  try { R = await loadRoute(id); } catch (e) { R = null; if (rMap) { rLayers.clearLayers(); rMap.closePopup(); setTimeout(() => { rMap.invalidateSize(); rMap.setView([23.7, 121], 7); }, 50); } $('#btnFav').hidden = $('#btnShare').hidden = true; $('#routeBody').innerHTML = `<div class="empty"><b>找不到這條路線</b>可能已從資料來源移除，或目前離線且尚未存過。</div><a class="btn" href="#/" style="text-decoration:none">回到全部路線</a>`; return; }
  R.meta = meta || {}; $('#btnFav').hidden = $('#btnShare').hidden = false;
  foodFilter = { cat: '', open: false, off: false }; supFilter = ''; foodLimit = 60; poiTab = params.get('tab') || 'food';
  if (!rMap) { rMap = makeMap('routeMap'); rLayers = L.layerGroup().addTo(rMap); }
  setTimeout(() => rMap.invalidateSize(), 30);
  drawRoute();
  renderRouteBody(params.get('f'));
  updateFavBtn();
}
function updateFavBtn() { const on = R && has(me.fav, R.id); $('#btnFav').innerHTML = on ? I.heartF : I.heart; $('#btnFav').classList.toggle('on', !!on); }
function cumul(parts) { // 每個頂點的沿線公里數（段間缺口不計）
  const out = []; let acc = 0;
  parts.forEach(p => { const row = [acc]; for (let i = 1; i < p.length; i++) { acc += hav(p[i - 1], p[i]); row.push(acc); } out.push(row); });
  return out;
}
function pointAtKm(km) {
  if (!R._cum) R._cum = cumul(R.parts);
  const scale = R.L / Math.max(1e-6, R._cum.at(-1).at(-1)); // 建置端與前端計算的微小差異
  km /= scale || 1;
  for (let j = 0; j < R.parts.length; j++) {
    const p = R.parts[j], c = R._cum[j];
    if (km > c.at(-1) && j < R.parts.length - 1) continue;
    for (let i = 1; i < p.length; i++) if (c[i] >= km) { const t = (km - c[i - 1]) / ((c[i] - c[i - 1]) || 1); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; }
    return p.at(-1);
  }
  return R.parts.at(-1).at(-1);
}
function poiPopup(o, isFood) {
  const [la, lo, n, c, km, off, ex] = o; const cat = (isFood ? FOODCAT : SUPCAT)[c] || ['地點', '#888'];
  const op = isFood ? Hours.isOpen(ex) : null;
  return `<b>${esc(n || cat[0])}</b><br><span style="color:${cat[1]}">${cat[0]}</span>・第 ${km.toFixed(1)} 公里・離路線 ${off} 公尺${op === true ? '・<span class="open">營業中</span>' : op === false ? '・<span class="closed">休息中</span>' : ''}`;
}
function drawRoute() {
  rLayers.clearLayers();
  const col = SRC[R.meta.s ?? 0]?.color || '#17795a';
  const lines = L.polyline(R.parts, { color: '#fff', weight: 8, opacity: .9 }).addTo(rLayers);
  L.polyline(R.parts, { color: col, weight: 4.5, opacity: 1 }).addTo(rLayers);
  const s = R.parts[0][0], e = R.parts.at(-1).at(-1);
  L.marker(s, { icon: L.divIcon({ className: '', html: '<div class="pin s">起</div>', iconSize: [26, 26] }) }).addTo(rLayers);
  if (!R.lp) L.marker(e, { icon: L.divIcon({ className: '', html: '<div class="pin e">終</div>', iconSize: [26, 26] }) }).addTo(rLayers);
  const list = poiTab === 'sup' ? R.sup.filter(o => !supFilter || o[3] === supFilter) : visibleFoods();
  const isFood = poiTab !== 'sup';
  const cap = 700;
  const shown = list.length <= cap ? list : list.filter((o, i) => (isFood && o[6]?.off) || i % Math.ceil(list.length / cap) === 0);
  shown.forEach(o => {
    const cat = (isFood ? FOODCAT : SUPCAT)[o[3]] || ['', '#888'];
    L.circleMarker([o[0], o[1]], { radius: isFood && o[6]?.off ? 7 : 5.5, color: '#fff', weight: 1.5, fillColor: cat[1], fillOpacity: .95 }).bindPopup(() => poiPopup(o, isFood)).addTo(rLayers);
  });
  rMap.fitBounds(lines.getBounds(), { padding: [30, 30], maxZoom: 15 });
}
function visibleFoods() {
  const now = new Date();
  return R.food.filter(o => (!foodFilter.cat || o[3] === foodFilter.cat) && (!foodFilter.off || o[6]?.off) && (!foodFilter.open || Hours.isOpen(o[6], now) === true));
}
function profileSVG(prof) {
  const W = 340, H = 120, P = 4;
  const maxK = prof.at(-1)[0] || 1, mn = Math.min(...prof.map(p => p[1])), mx = Math.max(...prof.map(p => p[1]));
  const span = Math.max(30, mx - mn);
  const x = (k) => P + (k / maxK) * (W - 2 * P), y = (e) => H - 18 - ((e - mn) / span) * (H - 34);
  const d = prof.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="eg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#17795a" stop-opacity=".35"/><stop offset="1" stop-color="#17795a" stop-opacity=".03"/></linearGradient></defs>
  <path d="${d}L${x(maxK)} ${H - 18}L${P} ${H - 18}Z" fill="url(#eg)"/><path d="${d}" fill="none" stroke="#17795a" stroke-width="2" vector-effect="non-scaling-stroke"/>
  <line class="cur" x1="-10" x2="-10" y1="0" y2="${H - 18}" stroke="#e2512b" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
  <text x="${P}" y="${H - 4}" font-size="10" fill="#8b9096">0</text><text x="${W - P}" y="${H - 4}" font-size="10" fill="#8b9096" text-anchor="end">${fmtKmShort(maxK)} 公里</text>
  <text x="${P}" y="12" font-size="10" fill="#8b9096">${mx} 公尺</text></svg>`;
}
function renderRouteBody(highlight) {
  const m = R.meta, s = SRC[m.s ?? 0];
  const t = rideMin(R.L, R.g, 15);
  const fc = {}; R.food.forEach(o => { fc[o[3]] = (fc[o[3]] || 0) + 1; });
  const offN = R.food.filter(o => o[6]?.off).length;
  const srcLine = R.src === 'tour' ? '資料：交通部觀光署 自行車道' : R.src === 'osm' ? `資料：OpenStreetMap 自行車路線${R.ref ? '（編號 ' + esc(R.ref) + '）' : ''}` : `資料：TDX 運輸資料流通服務 縣市自行車道${R.finished ? '・完工 ' + esc(R.finished) : ''}`;
  const rode = has(me.rode, R.id);
  $('#routeBody').innerHTML = `
    <div class="d-src"><span class="badge ${s.cls}">${s.label}</span>${R.d != null ? `<span class="badge b-tdx d${R.d}">${DIFF[R.d]}</span>` : ''}${R.lp ? '<span class="badge b-tdx">環線</span>' : ''}</div>
    <h1 class="d-title">${esc(R.n)}</h1>
    <div class="d-sub">${esc(R.c.join('・') || '縣市未標示')}${R.town ? ' ' + esc(R.town) : ''}</div>
    <div class="stats">
      <div class="stat"><b>${fmtKmShort(R.L)}</b><span>公里</span></div>
      <div class="stat"><b>${R.g ?? '—'}</b><span>爬升（公尺）</span></div>
      <div class="stat"><b>${R.mg ?? '—'}<small>${R.mg != null ? '%' : ''}</small></b><span>最陡</span></div>
      <div class="stat"><b>${fmtDur(t).replace(' 小時', '<small>時</small>').replace(' 分', '<small>分</small>')}</b><span>時速 15 估</span></div>
    </div>
    <div class="actions">
      <button class="act primary" id="aPlan">${I.bowl}吃貨模式</button>
      <button class="act" id="aGpx">${I.download}下載 GPX</button>
      <button class="act ${rode ? 'on' : ''}" id="aRode">${rode ? I.check : I.flag}${rode ? '已騎過' : '標記騎過'}</button>
    </div>
    ${R.prof ? `<div class="card"><h3>高度剖面</h3><div class="profile" id="prof">${profileSVG(R.prof)}<div class="tip" id="profTip" hidden></div></div><div class="muted">海拔 ${R.emin}–${R.emax} 公尺・累積下降 ${R.loss} 公尺・在圖上滑動可看位置${R.mg > 18 ? '<br>⚠︎ 這條路線可能經過隧道或高架橋，地形圖會把山頂高度算進來，爬升與坡度可能偏高。' : ''}</div></div>` : `<div class="card muted">高度資料：未提供</div>`}
    ${R.desc ? `<div class="card"><h3>路線介紹</h3><p class="desc clamp" id="desc">${esc(R.desc)}</p>${R.desc.length > 120 ? '<button class="link-btn" id="descMore">展開全文</button>' : ''}</div>` : ''}
    <div class="seg" id="poiSeg"><button data-t="food" class="${poiTab === 'food' ? 'on' : ''}">沿線美食 ${R.food.length}</button><button data-t="sup" class="${poiTab === 'sup' ? 'on' : ''}">補給與車站 ${R.sup.length}</button></div>
    <div id="poiBody"></div>
    <div class="card" style="margin-top:14px"><h3>資料來源</h3><p class="muted" style="margin:0">${srcLine}${R.updated ? '・更新 ' + esc(R.updated) : ''}。沿線店家與補給點：OpenStreetMap（距路線 500 公尺內）${offN ? '、交通部觀光署餐飲資料' : ''}；火車站列出 2.5 公里內。高度：AWS Terrain Tiles 概算。店家營業時間以現場為準。
    ${R.url ? `<br><a href="${esc(R.url)}" target="_blank" rel="noopener">官方網頁</a>` : ''}${R.osmId ? `<br><a href="https://www.openstreetmap.org/relation/${R.osmId}" target="_blank" rel="noopener">在 OpenStreetMap 查看／修正這條路線</a>` : ''}</p></div>`;
  $('#aPlan').onclick = () => { if (!me.basket.length) { toast('先在下方美食清單按「＋」挑幾家想吃的店'); poiTab = 'food'; renderPoi(); $('#poiSeg').scrollIntoView({ behavior: 'smooth' }); } else location.hash = '#/plan?from=' + encodeURIComponent(R.id); };
  $('#aGpx').onclick = () => downloadGpx(R.n, R.parts, me.basket.filter(b => R.food.some(o => foodKey({ n: o[2], la: o[0], lo: o[1] }) === foodKey(b))).map(b => ({ lat: b.la, lon: b.lo, name: b.n })));
  $('#aRode').onclick = () => { const on = toggle(me.rode, R.id); toast(on ? '已加入「騎過的路線」' : '已取消'); renderRouteBody(); };
  if ($('#descMore')) $('#descMore').onclick = (e) => { $('#desc').classList.remove('clamp'); e.target.remove(); };
  $('#poiSeg').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; poiTab = b.dataset.t; $$('#poiSeg button').forEach(x => x.classList.toggle('on', x === b)); renderPoi(); drawRoute(); };
  if (R.prof) bindProfile();
  renderPoi(highlight);
}
function bindProfile() {
  const el = $('#prof'), svg = $('svg', el), tip = $('#profTip'), line = $('.cur', svg);
  const maxK = R.prof.at(-1)[0];
  const move = (ev) => {
    const rect = svg.getBoundingClientRect(); const cx = (ev.touches ? ev.touches[0].clientX : ev.clientX) - rect.left;
    const k = Math.max(0, Math.min(1, (cx - rect.width * 4 / 340) / (rect.width * 332 / 340))) * maxK;
    let best = R.prof[0]; for (const p of R.prof) if (Math.abs(p[0] - k) < Math.abs(best[0] - k)) best = p;
    const x = 4 + best[0] / maxK * 332; line.setAttribute('x1', x); line.setAttribute('x2', x);
    tip.hidden = false; tip.style.left = (x / 340 * rect.width) + 'px'; tip.textContent = `${best[0].toFixed(1)} 公里・${best[1]} 公尺`;
    const p = pointAtKm(best[0]);
    if (!hoverMk) hoverMk = L.circleMarker(p, { radius: 7, color: '#fff', weight: 2.5, fillColor: '#e2512b', fillOpacity: 1 });
    hoverMk.setLatLng(p).addTo(rLayers);
  };
  el.addEventListener('pointermove', move); el.addEventListener('pointerdown', move);
  el.addEventListener('touchmove', move, { passive: true });
}
function poiRow(o, isFood, i) {
  const [la, lo, n, c, km, off, ex] = o;
  const cat = (isFood ? FOODCAT : SUPCAT)[c] || ['地點', '#888'];
  const f = { n: n || cat[0], la, lo };
  let extra = '';
  if (isFood) {
    const op = Hours.isOpen(ex);
    if (op === true) extra += '<span class="open">營業中</span>'; else if (op === false) extra += '<span class="closed">休息中</span>';
    if (ex?.off) extra += '<span class="official">觀光署推薦</span>';
    if (has(me.ate, foodKey(f))) extra += '<span>✓ 吃過</span>';
  } else if (typeof ex === 'string' && ex) extra += `<span>${ex === '24/7' ? '24 小時' : esc(ex.slice(0, 30))}</span>`;
  return `<div class="poi" data-i="${i}" data-k="${esc(foodKey(f))}">
    <div class="poi-km"><b>${km < 100 ? km.toFixed(1) : Math.round(km)}</b>公里</div>
    <button class="poi-main" data-open="${i}" style="text-align:left"><div class="poi-name">${esc(n || cat[0])}</div>
      <div class="poi-sub"><span class="cat"><i style="background:${cat[1]}"></i>${cat[0]}</span><span>離路線 ${off < 1000 ? off + ' 公尺' : (off / 1000).toFixed(1) + ' 公里'}</span>${extra}</div></button>
    ${isFood ? `<button class="add${inBasket(f) ? ' on' : ''}" data-add="${i}" aria-label="加入吃貨清單">${inBasket(f) ? I.check : I.plus}</button>` : '<span></span>'}
  </div>`;
}
function renderPoi(highlight) {
  const el = $('#poiBody');
  if (poiTab === 'sup') {
    const sc = {}; R.sup.forEach(o => { sc[o[3]] = (sc[o[3]] || 0) + 1; });
    const sl = R.sup.map((o, i) => [o, i]).filter(([o]) => !supFilter || o[3] === supFilter);
    el.innerHTML = `${R.sup.length ? `<div class="chips" style="padding-top:0">${chip('全部 ' + R.sup.length, !supFilter, 'data-scat=""')}${Object.keys(SUPCAT).filter(k => sc[k]).map(k => chip(`${SUPCAT[k][0]} ${sc[k]}`, supFilter === k, `data-scat="${k}"`, `<i class="dot" style="background:${SUPCAT[k][1]}"></i>`)).join('')}</div>` : ''}
      <div class="card" style="padding:2px 12px">${sl.slice(0, 300).map(([o, i]) => poiRow(o, false, i)).join('') || '<div class="empty">這條路線附近沒有標示補給點</div>'}</div>
      ${sl.length > 300 ? `<p class="note">只列前 300 筆（地圖上可看到更多）。</p>` : ''}
      <p class="note">火車站可搭配臺鐵兩鐵服務（攜車袋或人車同行）；可否攜車與班次請以臺鐵公告為準。超商、飲水、廁所位置來自 OpenStreetMap 志工資料，實際以現場為準。</p>`;
    el.onclick = (e) => { const c = e.target.closest('[data-scat]'); if (c) { supFilter = c.dataset.scat; renderPoi(); drawRoute(); return; } const b = e.target.closest('[data-open]'); if (b) focusPoi(R.sup[+b.dataset.open], false); };
    return;
  }
  const fc = {}; R.food.forEach(o => { fc[o[3]] = (fc[o[3]] || 0) + 1; });
  const list = visibleFoods();
  el.innerHTML = `<div class="chips" style="padding-top:0">${chip('全部 ' + R.food.length, !foodFilter.cat, 'data-cat=""')}${Object.entries(FOODCAT).filter(([k]) => fc[k]).map(([k, v]) => chip(`${v[0]} ${fc[k]}`, foodFilter.cat === k, `data-cat="${k}"`, `<i class="dot" style="background:${v[1]}"></i>`)).join('')}</div>
    <div class="toggles">${chip('現在營業中', foodFilter.open, 'data-open-t="1"')}${R.food.some(o => o[6]?.off) ? chip('觀光署推薦', foodFilter.off, 'data-off-t="1"') : ''}</div>
    ${list.length ? `<div class="card" style="padding:2px 12px">${list.slice(0, foodLimit).map(o => poiRow(o, true, R.food.indexOf(o))).join('')}</div>` : `<div class="empty"><b>${R.food.length ? '沒有符合條件的店家' : '這條路線 500 公尺內沒有標示店家'}</b>${foodFilter.open ? '「營業中」只算得出有填營業時間的店。' : R.food.length ? '' : '可以試試附近的其他路線，或到 OpenStreetMap 補上你知道的店。'}</div>`}
    ${list.length > foodLimit ? `<button class="more-btn" id="foodMore">再顯示 ${Math.min(60, list.length - foodLimit)} 家（共 ${list.length}）</button>` : ''}
    <p class="note">依「沿線第幾公里」排序，騎到哪吃到哪。按「＋」把店加入吃貨清單，再按「吃貨模式」自動排出最順的路線。</p>`;
  el.onclick = (e) => {
    const c = e.target.closest('[data-cat]'); if (c) { foodFilter.cat = c.dataset.cat; foodLimit = 60; renderPoi(); drawRoute(); return; }
    if (e.target.closest('[data-open-t]')) { foodFilter.open = !foodFilter.open; renderPoi(); drawRoute(); return; }
    if (e.target.closest('[data-off-t]')) { foodFilter.off = !foodFilter.off; renderPoi(); drawRoute(); return; }
    if (e.target.closest('#foodMore')) { foodLimit += 60; renderPoi(); return; }
    const a = e.target.closest('[data-add]');
    if (a) { const o = R.food[+a.dataset.add]; basketToggle({ n: o[2], la: o[0], lo: o[1], c: o[3], r: R.id }); a.classList.toggle('on', inBasket({ n: o[2], la: o[0], lo: o[1] })); a.innerHTML = a.classList.contains('on') ? I.check : I.plus; return; }
    const b = e.target.closest('[data-open]'); if (b) openFoodSheet(R.food[+b.dataset.open]);
  };
  if (highlight) {
    const [la, lo] = highlight.split(',').map(Number);
    const idx = R.food.findIndex(o => Math.abs(o[0] - la) < 2e-4 && Math.abs(o[1] - lo) < 2e-4);
    if (idx >= 0) {
      const pos = list.indexOf(R.food[idx]);
      if (pos >= foodLimit) { foodLimit = pos + 10; renderPoi(); }
      const row = $(`.poi[data-i="${idx}"]`);
      if (row) { row.classList.add('hl'); setTimeout(() => row.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250); }
      focusPoi(R.food[idx], true, true);
    }
  }
}
function focusPoi(o, isFood, quiet) {
  rMap.setView([o[0], o[1]], Math.max(rMap.getZoom(), 16));
  L.popup().setLatLng([o[0], o[1]]).setContent(poiPopup(o, isFood)).openOn(rMap);
  if (!quiet) window.scrollTo({ top: 0, behavior: 'smooth' });
}
function openFoodSheet(o) {
  const [la, lo, n, c, km, off, ex = {}] = o; const cat = FOODCAT[c] || ['店家', '#888'];
  const f = { n, la, lo, c, r: R.id };
  const op = Hours.isOpen(ex); const ate = has(me.ate, foodKey(f));
  const gmap = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(n)}&query_place_id=&center=${la},${lo}`;
  const nav = `https://www.google.com/maps/dir/?api=1&destination=${la},${lo}&travelmode=bicycling`;
  openSheet(`<h2>${esc(n)}</h2>
    <div class="poi-sub" style="margin:-6px 0 10px"><span class="cat"><i style="background:${cat[1]}"></i>${cat[0]}</span><span>第 ${km.toFixed(1)} 公里・離路線 ${off} 公尺</span>${op === true ? '<span class="open">營業中</span>' : op === false ? '<span class="closed">休息中</span>' : ''}${ex.off ? '<span class="official">觀光署推薦</span>' : ''}</div>
    ${ex.desc ? `<p class="desc" style="margin-bottom:10px">${esc(ex.desc)}</p>` : ''}
    <div class="list-card" style="margin-bottom:12px">
      ${ex.addr ? `<div class="li"><span>地址</span><span class="muted" style="text-align:right">${esc(ex.addr)}</span></div>` : ''}
      ${ex.tel ? `<div class="li"><span>電話</span><a href="tel:${esc(ex.tel.replace(/[^\d+#]/g, ''))}">${esc(ex.tel)}</a></div>` : ''}
      ${ex.sti || ex.oh ? `<div class="li"><span>營業時間</span><span class="muted" style="text-align:right">${esc(ex.sti || ex.oh)}</span></div>` : '<div class="li"><span>營業時間</span><span class="muted">資料未提供</span></div>'}
      ${ex.cu ? `<div class="li"><span>料理</span><span class="muted">${esc(ex.cu.replace(/;/g, '、'))}</span></div>` : ''}
    </div>
    <button class="btn tomato" id="sAdd">${inBasket(f) ? I.check + '已在吃貨清單' : I.plus + '加入吃貨清單'}</button>
    <div class="row-btns"><button class="btn ghost" id="sAte">${ate ? I.check + '吃過了' : I.ate + '標記吃過'}</button><a class="btn ghost" href="${nav}" target="_blank" rel="noopener" style="text-decoration:none">${I.bike}導航過去</a></div>
    <p class="note">資料來源：${ex.off ? '交通部觀光署餐飲資料' + (ex.osm ? '、' : '') : ''}${ex.osm ? `<a href="https://www.openstreetmap.org/${{ n: 'node', w: 'way', r: 'relation' }[ex.osm[0]]}/${ex.osm.slice(1)}" target="_blank" rel="noopener">OpenStreetMap</a>` : ''}。<a href="${gmap}" target="_blank" rel="noopener">在 Google 地圖看評論與照片</a></p>`,
    (el) => {
      $('#sAdd', el).onclick = () => { basketToggle(f); closeSheet(); renderPoi(); };
      $('#sAte', el).onclick = () => { const on = toggle(me.ate, foodKey(f)); toast(on ? '已記錄：吃過了' : '已取消'); closeSheet(); renderPoi(); };
    });
}

/* ---------------- 吃貨清單 ---------------- */
function basketToggle(f) {
  const i = me.basket.findIndex(b => foodKey(b) === foodKey(f));
  if (i >= 0) { me.basket.splice(i, 1); toast(`已移除「${f.n}」`); }
  else { if (me.basket.length >= 20) return toast('吃貨清單最多 20 家，先移除幾家再加'); me.basket.push({ n: f.n, la: f.la, lo: f.lo, c: f.c, r: f.r }); toast(`已加入「${f.n}」（共 ${me.basket.length} 家）`); }
  save(); updateBasket();
}
function updateBasket() {
  const b = $('#basketBtn'); const n = me.basket.length;
  b.hidden = !n || current === 'plan' || current === 'me' || (current === 'map' && !$('#mapPeek').hidden);
  b.innerHTML = `${I.bowl}吃貨清單 ${n} 家・排路線`;
}

/* ---------------- 吃貨行程（基因演算法排序） ---------------- */
let pMap = null, pLayers = null, planCtx = null, worker = null;
function openPlan(params) {
  $('#btnPlanBack').innerHTML = I.back;
  if (!pMap) { pMap = makeMap('planMap'); pLayers = L.layerGroup().addTo(pMap); }
  setTimeout(() => pMap.invalidateSize(), 30);
  let stops = me.basket.slice(), shared = false;
  if (params.get('d')) { try { const d = b64u.dec(params.get('d')); stops = d.s.map(x => ({ n: x[0], la: x[1], lo: x[2], c: x[3] })); shared = true; planCtx = { stops, shared, opt: Object.assign(defaultOpt(), d.o || {}) }; } catch { toast('分享連結格式不正確'); } }
  if (!shared) planCtx = { stops, shared, from: params.get('from') || '', opt: Object.assign(defaultOpt(), planCtx && !planCtx.shared ? planCtx.opt : {}) };
  renderPlanSetup();
}
const defaultOpt = () => ({ start: 'auto', end: 'free', dep: '10:00', sp: 16, dw: 25 });
function drawPlanStops(order) {
  pLayers.clearLayers();
  const st = planCtx.stops; if (!st.length) return;
  const seq = order || st.map((_, i) => i);
  seq.forEach((i, k) => L.marker([st[i].la, st[i].lo], { icon: L.divIcon({ className: '', html: `<div class="pin f">${order ? k + 1 : '•'}</div>`, iconSize: [26, 26] }) }).bindPopup(esc(st[i].n)).addTo(pLayers));
  pMap.fitBounds(L.latLngBounds(st.map(s => [s.la, s.lo])), { padding: [40, 40], maxZoom: 15 });
}
function renderPlanSetup() {
  const c = planCtx, o = c.opt, from = c.from ? BYID.get(c.from) : null;
  drawPlanStops();
  if (!c.stops.length) {
    $('#planBody').innerHTML = `<h1 class="d-title">吃貨行程</h1><div class="empty"><b>吃貨清單是空的</b>到任一條路線的「沿線美食」按「＋」，或在「吃貨」分頁搜尋想吃的店加進來。</div><a class="btn" href="#/food" style="text-decoration:none">${I.bowl}去找好吃的</a>`;
    return;
  }
  $('#planBody').innerHTML = `
    <p class="eyebrow">${c.shared ? '朋友分享的吃貨清單' : '吃貨模式'}</p>
    <h1 class="d-title">${c.stops.length} 家店，排出最順的騎法</h1>
    <p class="muted">用基因演算法（多族群演化＋2-opt 精修）找出最短的拜訪順序；店家數在 15 家以內時，會再用動態規劃驗算是否為最佳解。</p>
    <div class="card" style="padding:2px 12px">${c.stops.map((s, i) => `<div class="li"><span><span class="cat"><i style="background:${(FOODCAT[s.c] || ['', '#e2512b'])[1]}"></i></span> ${esc(s.n)}</span><button class="x" data-rm="${i}" aria-label="移除">${I.x}</button></div>`).join('')}</div>
    <div class="grid2">
      <label class="field">起點<select id="oStart"><option value="auto">自動（最順的一家）</option><option value="gps">我的位置</option>${from ? `<option value="rs">${esc(from.n.slice(0, 12))} 起點</option>` : ''}</select></label>
      <label class="field">終點<select id="oEnd"><option value="free">最後一家就結束</option><option value="back">回到起點</option>${from ? `<option value="re">路線終點</option>` : ''}</select></label>
      <label class="field">出發時間<input id="oDep" type="time" value="${o.dep}"></label>
      <label class="field">騎乘速度<select id="oSp">${SPEEDS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
      <label class="field">每家停留<select id="oDw">${[10, 15, 25, 40, 60].map(v => `<option value="${v}">${v} 分鐘</option>`).join('')}</select></label>
      <label class="field">路線計算<select id="oBasis"><option value="road">單車路網（需連網）</option><option value="line">直線估算（離線可用）</option></select></label>
    </div>
    <button class="btn tomato" id="runPlan">${I.sparkle}排出最順吃貨路線</button>
    ${c.shared ? `<button class="btn ghost" id="saveShared" style="margin-top:8px">${I.plus}加入我的吃貨清單</button>` : ''}
    <div id="planOut"></div>`;
  $('#oStart').value = o.start === 'rs' && !from ? 'auto' : o.start; $('#oEnd').value = o.end === 're' && !from ? 'free' : o.end; $('#oSp').value = o.sp; $('#oDw').value = o.dw; $('#oBasis').value = navigator.onLine ? 'road' : 'line';
  $('#planBody').onclick = (e) => { const b = e.target.closest('[data-rm]'); if (!b) return; const s = c.stops.splice(+b.dataset.rm, 1)[0]; if (!c.shared) { me.basket = me.basket.filter(x => foodKey(x) !== foodKey(s)); save(); } renderPlanSetup(); };
  $('#runPlan').onclick = runPlan;
  if ($('#saveShared')) $('#saveShared').onclick = () => { c.stops.forEach(s => { if (!inBasket(s) && me.basket.length < 20) me.basket.push(s); }); save(); toast('已加入你的吃貨清單'); };
}
async function runPlan() {
  const c = planCtx, o = c.opt;
  o.start = $('#oStart').value; o.end = $('#oEnd').value; o.dep = $('#oDep').value || '10:00'; o.sp = +$('#oSp').value; o.dw = +$('#oDw').value;
  const basis = $('#oBasis').value;
  const out = $('#planOut');
  out.innerHTML = `<div class="progress"><i id="pbar"></i></div><p class="muted" id="pmsg">準備中…</p>`;
  $('#runPlan').disabled = true;
  try {
    // 節點：0 = 起點（虛擬或實際），之後為店家，可能再加終點
    let startPt = null, endPt = null;
    const from = c.from ? await loadRoute(c.from).catch(() => null) : null;
    if (o.start === 'gps') startPt = await new Promise((res, rej) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => res({ n: '我的位置', la: p.coords.latitude, lo: p.coords.longitude }), () => rej(new Error('無法取得目前位置')), { enableHighAccuracy: true, timeout: 12000 }) : rej(new Error('不支援定位')));
    if (o.start === 'rs' && from) startPt = { n: from.n + ' 起點', la: from.parts[0][0][0], lo: from.parts[0][0][1] };
    if (o.end === 're' && from) { const e = from.parts.at(-1).at(-1); endPt = { n: from.n + ' 終點', la: e[0], lo: e[1] }; }
    const shops = c.stops.map(x => Object.assign({}, x, { kind: 'shop' }));
    if (startPt) startPt.kind = 'start'; if (endPt) endPt.kind = 'end';
    let loopAuto = o.end === 'back' && !startPt;
    const pts = loopAuto ? shops : [startPt || null, ...shops, ...(endPt ? [endPt] : [])];
    const real = pts.map((p, i) => p ? i : -1).filter(i => i >= 0);
    $('#pmsg').textContent = basis === 'road' ? '向 OSRM 單車路網取得店家之間的騎乘距離…' : '用直線距離估算中…';
    const D = await distMatrix(real.map(i => pts[i]), basis);
    const n = pts.length; const M = Array.from({ length: n }, () => new Array(n).fill(0));
    const pos = new Map(real.map((ri, k) => [ri, k]));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (!pts[i] || !pts[j]) { M[i][j] = 0; continue; } // 虛擬起點：到任何店距離 0（＝由演算法挑最順的第一家）
      M[i][j] = D.km[pos.get(i)][pos.get(j)];
    }
    const roundTrip = o.end === 'back';
    const endIdx = endPt ? n - 1 : null;
    $('#pmsg').textContent = '基因演算法演化中…';
    const res = await solveGA(M, roundTrip, endIdx, (p) => { $('#pbar').style.width = Math.round(p.gen / p.gens * 100) + '%'; });
    let order = res.order.filter(i => pts[i]);
    if (roundTrip) order.push(order[0]);
    if (loopAuto) toast('環狀行程：從任一家出發都一樣順');
    // 實際路線幾何
    let geom = null, legs = null;
    if (basis === 'road') {
      $('#pmsg').textContent = '畫出實際騎乘路線…';
      try { const g = await osrmRoute(order.map(i => pts[i])); geom = g.geom; legs = g.legs; } catch { geom = null; }
    }
    if (!legs) legs = order.slice(1).map((ii, k) => { const a = pts[order[k]], b = pts[ii]; const km = hav([a.la, a.lo], [b.la, b.lo]) * 1.3; return { km }; });
    renderPlanResult(pts, order, legs, geom, res, D);
  } catch (e) {
    out.innerHTML = `<div class="card"><b>排不出來</b><p class="muted">${esc(e.message || e)}。可以改用「直線估算」再試一次。</p></div>`;
  } finally { $('#runPlan').disabled = false; }
}
async function distMatrix(pts, basis) {
  const n = pts.length; const km = Array.from({ length: n }, () => new Array(n).fill(0));
  if (basis === 'road' && n >= 2) {
    try {
      const coords = pts.map(p => p.lo.toFixed(5) + ',' + p.la.toFixed(5)).join(';');
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 15000);
      const j = await fetch(`${ROUTE_HOST}/table/v1/bike/${coords}?annotations=distance`, { signal: ctl.signal }).then(r => r.json()).finally(() => clearTimeout(to));
      if (j.code === 'Ok') {
        for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) km[i][k] = j.distances[i][k] == null ? hav([pts[i].la, pts[i].lo], [pts[k].la, pts[k].lo]) * 1.3 : j.distances[i][k] / 1000;
        return { km, basis: 'road' };
      }
    } catch {}
    toast('單車路網暫時連不上，改用直線估算');
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) km[i][k] = i === k ? 0 : hav([pts[i].la, pts[i].lo], [pts[k].la, pts[k].lo]) * 1.3;
  return { km, basis: 'line' };
}
async function osrmRoute(stops) {
  const coords = stops.map(p => p.lo.toFixed(5) + ',' + p.la.toFixed(5)).join(';');
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 20000);
  const j = await fetch(`${ROUTE_HOST}/route/v1/bike/${coords}?overview=full&geometries=geojson`, { signal: ctl.signal }).then(r => r.json()).finally(() => clearTimeout(to));
  if (j.code !== 'Ok') throw new Error('route');
  return { geom: j.routes[0].geometry.coordinates.map(c => [c[1], c[0]]), legs: j.routes[0].legs.map(l => ({ km: l.distance / 1000 })) };
}
function solveGA(M, roundTrip, endIdx, onProgress) {
  return new Promise((resolve, reject) => {
    if (worker) worker.terminate();
    worker = new Worker('js/ga-worker.js');
    worker.onmessage = (e) => { const m = e.data; if (m.type === 'progress') onProgress(m); else if (m.type === 'done') resolve(m); else if (m.type === 'error') reject(new Error(m.message)); };
    worker.onerror = (e) => reject(new Error(e.message || '演算法執行失敗'));
    worker.postMessage({ type: 'solve', M, roundTrip, endIdx, params: { animateMs: 600, generations: 260 } });
  });
}
function renderPlanResult(pts, order, legs, geom, res, D) {
  const o = planCtx.opt;
  const totalKm = legs.reduce((a, l) => a + l.km, 0);
  const shopIdx = [...new Set(order.filter(i => pts[i].kind === 'shop'))];
  const stopsN = shopIdx.length;
  const num = (i) => shopIdx.indexOf(i) + 1;
  let t = 0; const rows = [];
  order.forEach((i, k) => {
    const p = pts[i]; const isShop = p.kind === 'shop' && !(k > 0 && k === order.length - 1 && i === order[0]);
    if (k > 0) t += legs[k - 1].km / o.sp * 60;
    const arrive = clock(o.dep, t);
    rows.push(`<li><span class="n ${isShop ? '' : 's'}">${isShop ? num(i) : '•'}</span><div class="t">${esc(p.n)}${!isShop && p.kind === 'shop' ? '（回到起點）' : ''}</div><div class="leg">${k === 0 ? '出發 ' + arrive : `騎 ${fmtKm(legs[k - 1].km)}・約 ${fmtDur(legs[k - 1].km / o.sp * 60)}・${arrive} 抵達`}${isShop && k < order.length - 1 ? `・停留 ${o.dw} 分` : ''}</div></li>`);
    if (isShop && k < order.length - 1) t += o.dw;
  });
  const exactNote = res.exact ? (Math.abs(res.exact.cost - res.cost) < 1e-6 ? '已用動態規劃驗算：這就是最短的順序。' : `動態規劃找到的最短為 ${res.exact.cost.toFixed(1)} 公里（基因演算法 ${res.cost.toFixed(1)}）。`) : '';
  const saved = res.initialCost > res.cost + 0.05 ? `比照清單順序騎少 ${fmtKm(res.initialCost - res.cost)}。` : '';
  $('#planOut').innerHTML = `
    <div class="kpis"><div class="kpi"><b>${fmtKmShort(totalKm)}</b><span>公里</span></div><div class="kpi"><b>${stopsN}</b><span>家店</span></div><div class="kpi"><b>${fmtDur(t).replace(' 小時', '時').replace(' 分', '分')}</b><span>含停留</span></div></div>
    <div class="card"><h3>行程表</h3><ol class="tl">${rows.join('')}</ol>
    <p class="note">${saved}${exactNote}${D.basis === 'road' ? '距離來自 FOSSGIS 的 OSRM 單車路網（OpenStreetMap 道路），可能與官方自行車道不同。' : '直線距離 ×1.3 估算，僅供參考。'}時間以時速 ${o.sp} 公里平路估算，未含爬坡與紅燈。</p></div>
    <div class="row-btns"><button class="btn" id="pGpx">${I.download}下載 GPX</button><button class="btn ghost" id="pShare">${I.share}分享行程</button></div>
    <button class="btn ghost" id="pSave" style="margin-top:8px">${I.heart}存到「我的行程」</button>`;
  pLayers.clearLayers();
  if (geom) L.polyline(geom, { color: '#e2512b', weight: 5, opacity: .9 }).addTo(pLayers);
  else L.polyline(order.map(i => [pts[i].la, pts[i].lo]), { color: '#e2512b', weight: 3, dashArray: '6 8' }).addTo(pLayers);
  order.forEach((i, k) => { const p = pts[i]; if (roundSame(order, k)) return; const isShop = p.kind === 'shop'; L.marker([p.la, p.lo], { icon: L.divIcon({ className: '', html: `<div class="pin ${isShop ? 'f' : p.kind === 'end' ? 'e' : 's'}">${isShop ? num(i) : p.kind === 'end' ? '終' : '起'}</div>`, iconSize: [26, 26] }) }).bindPopup(esc(p.n)).addTo(pLayers); });
  pMap.fitBounds(L.latLngBounds((geom || order.map(i => [pts[i].la, pts[i].lo]))), { padding: [40, 40] });
  const name = `吃貨路線：${shopIdx.slice(0, 3).map(i => pts[i].n).join('、')}${stopsN > 3 ? '等' : ''}`;
  $('#pGpx').onclick = () => downloadGpx(name, [geom || order.map(i => [pts[i].la, pts[i].lo])], order.map(i => ({ lat: pts[i].la, lon: pts[i].lo, name: pts[i].n })));
  $('#pShare').onclick = () => shareLink(name, '#/plan?d=' + b64u.enc({ s: shopIdx.map(i => [pts[i].n, +pts[i].la.toFixed(5), +pts[i].lo.toFixed(5), pts[i].c || 'meal']), o: { dep: o.dep, sp: o.sp, dw: o.dw } }));
  $('#pSave').onclick = () => { me.plans.unshift({ name, at: Date.now(), km: +totalKm.toFixed(1), s: shopIdx.map(i => [pts[i].n, pts[i].la, pts[i].lo, pts[i].c || 'meal']) }); me.plans = me.plans.slice(0, 30); save(); toast('已存到「我的」分頁'); };
  $('#planOut').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function roundSame(order, k) { return k === order.length - 1 && order[k] === order[0] && k > 0; }

/* ---------------- GPX 與分享 ---------------- */
function downloadGpx(name, parts, wpts = []) {
  const x = (s) => String(s).replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
  const segs = parts.map(p => `<trkseg>${p.map(([la, lo]) => `<trkpt lat="${la.toFixed(6)}" lon="${lo.toFixed(6)}"/>`).join('')}</trkseg>`).join('\n');
  const gpx = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="騎食" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${x(name)}</name><copyright author="OpenStreetMap contributors / 交通部觀光署 / TDX"><license>https://www.openstreetmap.org/copyright</license></copyright></metadata>\n${wpts.map(w => `<wpt lat="${w.lat.toFixed(6)}" lon="${w.lon.toFixed(6)}"><name>${x(w.name)}</name></wpt>`).join('\n')}\n<trk><name>${x(name)}</name>\n${segs}\n</trk>\n</gpx>`;
  const blob = new Blob([gpx], { type: 'application/gpx+xml' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 60) + '.gpx';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('已下載 GPX，可匯入碼表或導航 App');
}
async function shareLink(title, hash) {
  const url = location.origin + location.pathname + hash;
  if (navigator.share) { try { await navigator.share({ title: title + '｜騎食', url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('已複製分享連結'); } catch { prompt('複製這個連結分享給朋友：', url); }
}

/* ---------------- 吃貨分頁 ---------------- */
let foodState = { q: '', cat: '', off: false, limit: 40 };
async function renderFood() {
  const chipsEl = $('#foodChips');
  chipsEl.innerHTML = chip('全部', !foodState.cat, 'data-cat=""') + Object.entries(FOODCAT).map(([k, v]) => chip(v[0], foodState.cat === k, `data-cat="${k}"`, `<i class="dot" style="background:${v[1]}"></i>`)).join('') + chip('觀光署推薦', foodState.off, 'data-off="1"');
  const body = $('#foodBody');
  if (!foodState.q.trim()) {
    // 路線排行：依所選分類的店家數 / 密度
    const cat = foodState.cat;
    const val = (r) => foodState.off ? r.off : cat ? (r.fc[cat] || 0) : r.f;
    const top = ROUTES.filter(r => r.s < 2 && r.L >= 5 && val(r) > 0).map(r => [r, val(r), val(r) / r.L]).sort((a, b) => b[2] - a[2]).slice(0, 15);
    const topN = ROUTES.filter(r => val(r) > 0).map(r => [r, val(r)]).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const label = foodState.off ? '觀光署推薦店家' : cat ? FOODCAT[cat][0] : '美食';
    body.innerHTML = `
      <div class="sec-title"><h2>${esc(label)}最密集的路線</h2><span class="muted">每公里家數・精選與路網</span></div>
      ${top.map(([r, v, d], i) => `<button class="rank" data-go="#/r/${encodeURIComponent(r.id)}"><span class="no">${i + 1}</span><div style="min-width:0"><div class="rc-name">${esc(r.n)}</div><div class="rc-sub">${esc(r.c.slice(0, 2).join('・'))}・${fmtKmShort(r.L)} 公里・${v} 家</div></div><div class="v"><b>${d.toFixed(1)}</b>家/公里</div></button>`).join('') || '<div class="empty">沒有資料</div>'}
      <div class="sec-title"><h2>${esc(label)}最多的路線</h2><span class="muted">長途吃好吃滿</span></div>
      ${topN.map(([r, v], i) => `<button class="rank" data-go="#/r/${encodeURIComponent(r.id)}"><span class="no">${i + 1}</span><div style="min-width:0"><div class="rc-name">${esc(r.n)}</div><div class="rc-sub">${esc(r.c.slice(0, 2).join('・'))}${r.c.length > 2 ? '等' : ''}・${fmtKmShort(r.L)} 公里</div></div><div class="v"><b>${v}</b>家</div></button>`).join('')}
      <p class="note" style="padding:0 18px">店家來自 OpenStreetMap 與交通部觀光署餐飲開放資料，只計算距離自行車道 500 公尺內的店。</p>`;
    return;
  }
  body.innerHTML = '<div class="empty">搜尋中…</div>';
  const all = await loadFoods();
  const words = foodState.q.trim().toLowerCase().split(/\s+/);
  const hits = all.filter(f => words.every(w => f.k.includes(w)) && (!foodState.cat || f.c === foodState.cat) && (!foodState.off || f.off));
  body.innerHTML = `<div class="sec-title"><h2>找到 ${hits.length.toLocaleString()} 家</h2><span class="muted">都在自行車道 500 公尺內</span></div><div class="food-list">${hits.slice(0, foodState.limit).map((f, i) => foodHitCard(f, i)).join('')}</div>${hits.length > foodState.limit ? '<button class="more-btn" id="fMore" style="margin:0 14px;width:calc(100% - 28px)">顯示更多</button>' : ''}${!hits.length ? '<div class="empty"><b>沿線沒找到這家</b>換個關鍵字，例如「豆花」「冰」「肉圓」。</div>' : ''}`;
  body._hits = hits;
}
function foodHitCard(f, i) {
  const cat = FOODCAT[f.c] || ['店家', '#888'];
  const rs = f.rs.map(k => ROUTES[k]).sort((a, b) => a.s - b.s);
  return `<div class="fcard"><button data-hit="${i}" style="text-align:left;min-width:0"><div class="poi-name">${esc(f.n)}</div><div class="poi-sub"><span class="cat"><i style="background:${cat[1]}"></i>${cat[0]}</span>${f.off ? '<span class="official">觀光署推薦</span>' : ''}<span>經過：${esc(rs[0].n.slice(0, 16))}${rs.length > 1 ? ` 等 ${rs.length} 條` : ''}</span></div></button>
    <button class="add${inBasket(f) ? ' on' : ''}" data-hadd="${i}" aria-label="加入吃貨清單">${inBasket(f) ? I.check : I.plus}</button></div>`;
}
function initFood() {
  let t; $('#fq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { foodState.q = e.target.value; foodState.limit = 40; renderFood(); }, 200); });
  $('#foodChips').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; if (b.dataset.off) foodState.off = !foodState.off; else foodState.cat = b.dataset.cat; foodState.limit = 40; renderFood(); });
  $('#foodBody').addEventListener('click', (e) => {
    const hits = $('#foodBody')._hits || [];
    if (e.target.closest('#fMore')) { foodState.limit += 40; renderFood(); return; }
    const a = e.target.closest('[data-hadd]'); if (a) { const f = hits[+a.dataset.hadd]; basketToggle({ n: f.n, la: f.la, lo: f.lo, c: f.c, r: ROUTES[f.rs[0]].id }); a.classList.toggle('on', inBasket(f)); a.innerHTML = inBasket(f) ? I.check : I.plus; return; }
    const h = e.target.closest('[data-hit]'); if (h) {
      const f = hits[+h.dataset.hit]; const rs = f.rs.map(k => ROUTES[k]).sort((a, b) => a.s - b.s);
      if (rs.length === 1) { location.hash = `#/r/${encodeURIComponent(rs[0].id)}?f=${f.la},${f.lo}`; return; }
      openSheet(`<h2>${esc(f.n)}</h2><p class="muted" style="margin-top:-8px">經過這家店的 ${rs.length} 條自行車道：</p>` + rs.map(r => `<button class="opt" data-go="#/r/${encodeURIComponent(r.id)}?f=${f.la},${f.lo}"><span>${esc(r.n)}<br><small>${SRC[r.s].label}・${fmtKmShort(r.L)} 公里</small></span>›</button>`).join(''));
    }
  });
}

/* ---------------- 我的 ---------------- */
function renderMe() {
  const rode = me.rode.map(id => BYID.get(id)).filter(Boolean);
  const km = rode.reduce((a, r) => a + r.L, 0);
  const favs = me.fav.map(id => BYID.get(id)).filter(Boolean);
  const ring = ROUTES.find(r => /環島1號線/.test(r.n) && r.s === 1);
  const st = STATS || {};
  $('#meBody').innerHTML = `
    <div class="me-stats"><div class="kpi"><b>${fmtKmShort(km)}</b><span>騎過公里</span></div><div class="kpi"><b>${rode.length}</b><span>騎過路線</span></div><div class="kpi"><b>${me.ate.length}</b><span>吃過的店</span></div></div>
    <div class="me-sec">
      <h2>吃貨清單 <span class="muted">${me.basket.length} 家</span></h2>
      <div class="list-card">${me.basket.map((b, i) => `<div class="li"><span>${esc(b.n)}</span><button class="x" data-brm="${i}" aria-label="移除">${I.x}</button></div>`).join('') || '<div class="li muted">還沒加入店家</div>'}</div>
      ${me.basket.length ? `<div class="row-btns"><a class="btn tomato" href="#/plan" style="text-decoration:none">${I.sparkle}排路線</a><button class="btn ghost" id="clrBasket">${I.trash}清空</button></div>` : ''}
      <h2>我的行程 <span class="muted">${me.plans.length}</span></h2>
      <div class="list-card">${me.plans.map((p, i) => `<div class="li"><button data-plan="${i}" style="text-align:left;flex:1"><b>${esc(p.name)}</b><br><small class="muted">${p.s.length} 家・${p.km} 公里・${new Date(p.at).toLocaleDateString('zh-TW')}</small></button><button class="x" data-prm="${i}" aria-label="刪除">${I.x}</button></div>`).join('') || '<div class="li muted">排好的吃貨路線可以存在這裡</div>'}</div>
      <h2>收藏的路線 <span class="muted">${favs.length}</span></h2>
      <div class="route-list" style="padding:0">${favs.map(routeCard).join('') || '<div class="list-card"><div class="li muted">在路線頁按右上角愛心收藏</div></div>'}</div>
      <h2>騎過的路線</h2>
      <div class="list-card">${rode.map(r => `<button class="li" data-go="#/r/${encodeURIComponent(r.id)}"><span>${esc(r.n)}</span><span class="muted">${fmtKmShort(r.L)} 公里</span></button>`).join('') || '<div class="li muted">騎完一條路線，在路線頁按「標記騎過」</div>'}</div>
      ${ring ? `<p class="note">目標：<a href="#/r/${encodeURIComponent(ring.id)}">環島 1 號線</a>（${fmtKmShort(ring.L)} 公里），完成度 ${Math.min(100, Math.round(km / ring.L * 100))}%（以騎過總里程概算）。</p>` : ''}
      <h2>把騎食分享給車友</h2>
      <div class="list-card"><button class="li" id="shareApp"><span>${I.share.replace('<svg', '<svg style="width:18px;height:18px;display:inline;vertical-align:-3px;margin-right:6px"')}傳給朋友一起騎、一起吃</span>›</button></div>
      <p class="note">收藏、騎過、吃過與吃貨清單都只存在這支手機的瀏覽器裡（不需註冊、不會上傳）。清除瀏覽器資料會一併清除。</p>

      <h2 id="srcSec">資料來源與授權</h2>
      <div class="card">
        <ul class="src-list">
          <li><b>交通部觀光署 觀光資料標準 V2</b>：自行車道（${st.bySource?.tour ?? '—'} 條）、自行車道周邊設施、餐飲。<a href="https://data.gov.tw/dataset/41652" target="_blank" rel="noopener">data.gov.tw/dataset/41652</a>、<a href="https://data.gov.tw/dataset/7779" target="_blank" rel="noopener">餐飲</a>。依<a href="https://data.gov.tw/license" target="_blank" rel="noopener">政府資料開放授權條款－第1版</a>利用。</li>
          <li><b>交通部 TDX 運輸資料流通服務</b>：各縣市自行車道路網 Cycling/Shape（${st.bySource?.tdx ?? '—'} 段）。<a href="https://tdx.transportdata.tw" target="_blank" rel="noopener">tdx.transportdata.tw</a>，依 TDX 平臺服務規範利用（交通部開放資料）。</li>
          <li><b>OpenStreetMap 貢獻者</b>：環島 1 號線、環支線與各地自行車路線（${st.bySource?.osm ?? '—'} 條）、店家、超商、飲水、廁所、單車店、車站。© OpenStreetMap contributors，<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">ODbL 1.0</a>，經 Geofabrik 下載。</li>
          <li><b>高度</b>：<a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">AWS Terrain Tiles</a>（Mapzen/Tilezen，含 SRTM、GMTED、ETOPO1 等來源，<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">來源標示</a>），約 30 公尺解析度，爬升為概算。</li>
          <li><b>單車路網計算</b>：<a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">FOSSGIS OSRM</a>；<b>地圖</b>：OpenStreetMap 圖磚、<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>。</li>
        </ul>
        <p class="muted" style="margin:6px 0 0">資料建置日：${esc(DB?.v || '')}。本站非官方網站；路線、店家與營業時間可能變動，出發前請再確認。</p>
      </div>
    </div>`;
  const body = $('#meBody');
  body.onclick = (e) => {
    const b = e.target.closest('[data-brm]'); if (b) { me.basket.splice(+b.dataset.brm, 1); save(); renderMe(); updateBasket(); return; }
    const p = e.target.closest('[data-prm]'); if (p) { me.plans.splice(+p.dataset.prm, 1); save(); renderMe(); return; }
    const q = e.target.closest('[data-plan]'); if (q) { const pl = me.plans[+q.dataset.plan]; location.hash = '#/plan?d=' + b64u.enc({ s: pl.s }); return; }
    if (e.target.closest('#clrBasket')) { if (confirm('清空吃貨清單？')) { me.basket = []; save(); renderMe(); updateBasket(); } return; }
    if (e.target.closest('#shareApp')) shareLink('騎食：全台自行車道 × 沿線美食', '#/');
  };
}

/* ---------------- 啟動 ---------------- */
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]'); if (!g) return;
  e.preventDefault(); sessionStorage.setItem('qishi.nav', '1'); location.hash = g.dataset.go;
});
$('#sheetBackdrop').onclick = closeSheet;
$('#btnBack').onclick = () => goBack('#/');
$('#btnPlanBack').onclick = () => goBack('#/me');
$('#btnFav').onclick = () => { if (!R) return; const on = toggle(me.fav, R.id); updateFavBtn(); toast(on ? '已收藏' : '已取消收藏'); };
$('#btnShare').onclick = () => R && shareLink(R.n, '#/r/' + encodeURIComponent(R.id));
$('#basketBtn').onclick = () => { location.hash = '#/plan' + (current === 'route' && R ? '?from=' + encodeURIComponent(R.id) : ''); };
icon(document);
window.addEventListener('hashchange', router);
(async () => {
  try { await loadIndex(); } catch (e) { $('#heroStats').textContent = '資料載入失敗，請檢查網路後重新整理。'; return; }
  initExplore(); initFood();
  router();
})();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
