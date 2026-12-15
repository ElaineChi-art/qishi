"""騎食 資料建置：把官方自行車道 + OSM 自行車路線 + 沿線美食/補給 預先算好，輸出靜態 JSON。

來源（皆為開放資料，授權見 data/sources.json）：
  - 交通部觀光署 觀光資料標準 V2：自行車道、自行車道周邊設施、餐飲（政府資料開放授權條款第1版）
  - TDX 運輸資料流通服務 Cycling/Shape：各縣市自行車道路網（政府資料開放授權條款第1版）
  - OpenStreetMap：route=bicycle 路線關聯、餐飲與補給點（ODbL 1.0）
  - AWS Terrain Tiles (Mapzen/Tilezen terrarium)：高程（多來源，依其 attribution 標示）

用法：python3 build/build.py [--refresh]   （--refresh 會重新下載觀光署與 TDX 資料）
"""
import json, math, os, re, sys, hashlib, io, time, zipfile, urllib.request, concurrent.futures as cf
from collections import defaultdict, Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'build', 'cache')
OUT = os.path.join(ROOT, 'data')
UA = 'taiwan-bike-food-static-builder/1.0'
FOOD_RADIUS = 500      # 公尺：沿線美食範圍
SUP_RADIUS = 500       # 公尺：補給點範圍
STATION_RADIUS = 2500  # 公尺：火車站（騎過去搭兩鐵）
SAMPLE = 60            # 公尺：沿線取樣間距

def log(*a): print(*a, flush=True)

def get(url, path=None, binary=True):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=120) as r:
        b = r.read()
    if path: open(path, 'wb').write(b)
    return b

# ---------------------------------------------------------------- 幾何
R = 6371008.8
def hav(lat1, lon1, lat2, lon2):
    p = math.pi / 180
    a = math.sin((lat2 - lat1) * p / 2) ** 2 + math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lon2 - lon1) * p / 2) ** 2
    return 2 * R * math.asin(math.sqrt(min(1, a)))

def parse_wkt(s):
    """回傳 parts: list of [(lat,lon),...]"""
    s = s.strip()
    parts = []
    for grp in re.findall(r'\(([^()]+)\)', s):
        pts = []
        for xy in grp.split(','):
            v = xy.split()
            if len(v) >= 2:
                pts.append((float(v[1]), float(v[0])))
        if len(pts) >= 2: parts.append(pts)
    return parts

def dp_simplify(pts, tol):
    """Douglas-Peucker，tol 單位公尺（局部平面近似）"""
    if len(pts) < 3: return pts
    lat0 = pts[0][0]
    kx = math.cos(math.radians(lat0)) * 111320; ky = 110540
    xy = [(p[1] * kx, p[0] * ky) for p in pts]
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = xy[a]; bx, by = xy[b]
        dx, dy = bx - ax, by - ay; L2 = dx * dx + dy * dy
        best, bi = -1, -1
        for i in range(a + 1, b):
            px, py = xy[i]
            if L2 == 0: d = math.hypot(px - ax, py - ay)
            else:
                t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L2))
                d = math.hypot(px - ax - t * dx, py - ay - t * dy)
            if d > best: best, bi = d, i
        if best > tol:
            keep[bi] = True; stack.append((a, bi)); stack.append((bi, b))
    return [p for p, k in zip(pts, keep) if k]

def chain(parts):
    """把多段線串成一條：先依原順序接起相連的段，再用「最近鄰」排序各段（從真正的端點開始），
    每段翻轉方向使其接近前一段終點。回傳仍分段（避免畫出跨越缺口的直線）。"""
    parts = [list(p) for p in parts if len(p) >= 2]
    if not parts: return []
    # 1) 依原順序合併相接的段
    pieces = [parts[0]]
    for p in parts[1:]:
        end = pieces[-1][-1]
        if hav(*end, *p[-1]) < 30: p = p[::-1]
        if hav(*end, *p[0]) < 30: pieces[-1].extend(p[1:])
        elif hav(*pieces[-1][0], *p[0]) < 30 and len(pieces) == 1: pieces[-1] = pieces[-1][::-1] + p[1:]
        elif hav(*pieces[-1][0], *p[-1]) < 30 and len(pieces) == 1: pieces[-1] = p + pieces[-1][1:]
        else: pieces.append(p)
    if len(pieces) == 1: return pieces
    # 2) 找起點：離其他段端點最遠的端點（真正的路線端點）
    ends = [(i, 0) for i in range(len(pieces))] + [(i, 1) for i in range(len(pieces))]
    def pt(i, e): return pieces[i][0] if e == 0 else pieces[i][-1]
    best, bi = -1, (0, 0)
    for i, e in ends:
        d = min(hav(*pt(i, e), *pt(j, f)) for j, f in ends if j != i)
        if d > best: best, bi = d, (i, e)
    order = []; used = set()
    i, e = bi
    cur = pieces[i] if e == 0 else pieces[i][::-1]
    used.add(i); order.append(cur)
    while len(used) < len(pieces):
        end = order[-1][-1]
        cand = min(((hav(*end, *pt(j, f)), j, f) for j in range(len(pieces)) if j not in used for f in (0, 1)))
        _, j, f = cand
        nxt = pieces[j] if f == 0 else pieces[j][::-1]
        used.add(j)
        if hav(*end, *nxt[0]) < 30: order[-1] = order[-1] + nxt[1:]
        else: order.append(nxt)
    return order

def rotate_ring(parts, anchor):
    """環線（單段、首尾相接）改從最接近 anchor 的點出發"""
    if len(parts) != 1 or hav(*parts[0][0], *parts[0][-1]) > 500: return parts
    p = parts[0][:-1] if hav(*parts[0][0], *parts[0][-1]) < 1 else parts[0]
    k = min(range(len(p)), key=lambda i: hav(*p[i], *anchor))
    q = p[k:] + p[:k]
    return [q + [q[0]]]

def part_len(p):
    return sum(hav(*p[i], *p[i + 1]) for i in range(len(p) - 1))

def resample(parts, step):
    """沿線每 step 公尺取樣，回傳 [(lat,lon,along_m)]；段與段之間的缺口不計距離"""
    out = []; along = 0.0
    for pi, p in enumerate(parts):
        out.append((p[0][0], p[0][1], along, pi))
        carry = 0.0
        for i in range(len(p) - 1):
            (la1, lo1), (la2, lo2) = p[i], p[i + 1]
            d = hav(la1, lo1, la2, lo2)
            if d == 0: continue
            pos = step - carry
            while pos < d:
                t = pos / d
                out.append((la1 + (la2 - la1) * t, lo1 + (lo2 - lo1) * t, along + pos, pi))
                pos += step
            carry = d - (pos - step)
            along += d
        out.append((p[-1][0], p[-1][1], along, pi))
    return out, along

def enc_num(v):
    v = ~(v << 1) if v < 0 else (v << 1)
    s = ''
    while v >= 0x20:
        s += chr((0x20 | (v & 0x1f)) + 63); v >>= 5
    return s + chr(v + 63)

def encode(pts, prec=5):
    f = 10 ** prec; s = ''; plat = plon = 0
    for la, lo in pts:
        ila, ilo = int(round(la * f)), int(round(lo * f))
        s += enc_num(ila - plat) + enc_num(ilo - plon); plat, plon = ila, ilo
    return s

# ---------------------------------------------------------------- 高程（Terrarium 圖磚 z12）
Z = 12
_tiles = {}
def tile_xy(lat, lon):
    n = 2 ** Z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y

def fetch_tiles(keys):
    from PIL import Image  # noqa
    need = [k for k in keys if not os.path.exists(os.path.join(CACHE, 'terrain', f'{Z}_{k[0]}_{k[1]}.png'))]
    log(f'  高程圖磚：共 {len(keys)}，需下載 {len(need)}')
    def dl(k):
        p = os.path.join(CACHE, 'terrain', f'{Z}_{k[0]}_{k[1]}.png')
        for i in range(4):
            try:
                get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{k[0]}/{k[1]}.png', p); return
            except Exception as e:
                time.sleep(2 * (i + 1))
        log('  圖磚失敗', k)
    with cf.ThreadPoolExecutor(8) as ex: list(ex.map(dl, need))

def _px(gx, gy):
    """取全域像素座標 (gx, gy) 的高度"""
    k = (gx // 256, gy // 256)
    px = _tile(k)
    if px is None: return None
    r, g, b = px[gx % 256, gy % 256]
    return r * 256 + g + b / 256 - 32768

def elev(lat, lon):
    """雙線性內插高度（公尺）"""
    x, y = tile_xy(lat, lon)
    fx, fy = x * 256 - 0.5, y * 256 - 0.5
    x0, y0 = int(math.floor(fx)), int(math.floor(fy)); tx, ty = fx - x0, fy - y0
    v = [_px(x0, y0), _px(x0 + 1, y0), _px(x0, y0 + 1), _px(x0 + 1, y0 + 1)]
    if any(a is None for a in v): return None
    return (v[0] * (1 - tx) + v[1] * tx) * (1 - ty) + (v[2] * (1 - tx) + v[3] * tx) * ty

def _tile(k):
    from PIL import Image
    if k not in _tiles:
        p = os.path.join(CACHE, 'terrain', f'{Z}_{k[0]}_{k[1]}.png')
        _tiles[k] = Image.open(p).convert('RGB').load() if os.path.exists(p) else None
        if len(_tiles) > 400:
            for kk in list(_tiles)[:200]: del _tiles[kk]
    return _tiles.get(k)

def climb_stats(samples):
    """samples: [(lat,lon,along)] → (gain, loss, maxgrade%, profile, min, max)"""
    ev = [elev(s[0], s[1]) for s in samples]
    if not ev or any(e is None for e in ev): return None
    ev = [max(e, 0) for e in ev]  # 海面以下（海上取樣）視為 0
    # 去除隧道／橋樑造成的假地形：相鄰取樣坡度超過 25% 的區段，改用前後可信點線性內插
    bad = [False] * len(ev)
    for i in range(1, len(ev)):
        d = samples[i][2] - samples[i - 1][2]
        if d > 0 and samples[i][3] == samples[i - 1][3] and abs(ev[i] - ev[i - 1]) / d > 0.25: bad[i] = bad[i - 1] = True
    if any(bad):
        good = [i for i in range(len(ev)) if not bad[i]]
        if good:
            gi = 0
            for i in range(len(ev)):
                if not bad[i]: continue
                while gi + 1 < len(good) and good[gi + 1] < i: gi += 1
                a = good[gi] if good[gi] < i else None
                b = next((g for g in good[gi:] if g > i), None)
                if a is not None and b is not None:
                    t = (samples[i][2] - samples[a][2]) / ((samples[b][2] - samples[a][2]) or 1); ev[i] = ev[a] + (ev[b] - ev[a]) * t
                else: ev[i] = ev[a if a is not None else b]
    # 平滑（約 300 公尺移動平均）以降低 DEM 雜訊
    w = 2
    sm = [sum(ev[max(0, i - w):i + w + 1]) / len(ev[max(0, i - w):i + w + 1]) for i in range(len(ev))]
    gain = loss = 0.0; ref = sm[0]
    for i, e in enumerate(sm):  # 遲滯門檻 3 公尺；段與段之間的缺口不計
        if i and samples[i][3] != samples[i - 1][3]: ref = e; continue
        if e - ref >= 3: gain += e - ref; ref = e
        elif ref - e >= 3: loss += ref - e; ref = e
    # 最陡：約 500 公尺區間坡度，取第 95 百分位，降低隧道、橋樑造成的 DEM 假坡
    grades = []
    j = 0
    for i in range(len(samples)):
        while j < len(samples) and samples[j][2] - samples[i][2] < 500: j += 1
        if j < len(samples) and samples[j][3] == samples[i][3] and samples[j][2] - samples[i][2] < 900:
            grades.append(abs(sm[j] - sm[i]) / (samples[j][2] - samples[i][2]) * 100)
    grades.sort()
    mg = grades[int(len(grades) * 0.95)] if len(grades) >= 5 else (grades[-1] if grades else 0.0)
    total = samples[-1][2] or 1
    n = min(160, len(samples))
    prof = []
    for t in range(n):
        idx = round(t * (len(samples) - 1) / max(1, n - 1))
        prof.append([round(samples[idx][2] / 1000, 2), round(sm[idx])])
    return round(gain), round(loss), round(mg, 1), prof, round(min(sm)), round(max(sm))

# ---------------------------------------------------------------- 縣市推估
CITY_ORDER = ['臺北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣']
def norm_city(c):
    if not c: return None
    c = c.strip().replace('台', '臺')
    return c if c in CITY_ORDER else None

class Grid:
    def __init__(self, cell):
        self.cell = cell; self.g = defaultdict(list)
    def key(self, lat, lon): return (int(math.floor(lat / self.cell)), int(math.floor(lon / self.cell)))
    def add(self, lat, lon, item): self.g[self.key(lat, lon)].append(item)
    def near(self, lat, lon, r=1):
        a, b = self.key(lat, lon)
        for i in range(a - r, a + r + 1):
            for j in range(b - r, b + r + 1):
                yield from self.g.get((i, j), ())

# ---------------------------------------------------------------- 主程式
def main():
    refresh = '--refresh' in sys.argv
    os.makedirs(OUT, exist_ok=True); os.makedirs(os.path.join(OUT, 'r'), exist_ok=True)
    T = os.path.join(CACHE, 'tour')
    if refresh:
        for name, files in [('CyclingRoute', None), ('Restaurant', None)]:
            log('下載觀光署', name)
            z = zipfile.ZipFile(io.BytesIO(get(f'https://media.taiwan.net.tw/XMLReleaseAll_public/v2.0/Zh_tw/{name}-json.zip')))
            for n in z.namelist():
                if n.endswith('.json'): open(os.path.join(T, os.path.basename(n)), 'wb').write(z.read(n))
        cities = ['Taipei', 'NewTaipei', 'Taoyuan', 'Taichung', 'Tainan', 'Kaohsiung', 'Keelung', 'HsinchuCounty', 'MiaoliCounty', 'ChanghuaCounty', 'NantouCounty', 'YunlinCounty', 'ChiayiCounty', 'Chiayi', 'PingtungCounty', 'YilanCounty', 'HualienCounty', 'TaitungCounty', 'KinmenCounty', 'PenghuCounty', 'LienchiangCounty']
        for c in cities:
            try:
                b = get(f'https://tdx.transportdata.tw/api/basic/v2/Cycling/Shape/City/{c}?%24format=JSON')
                if isinstance(json.loads(b), list): open(os.path.join(CACHE, 'tdx', c + '.json'), 'wb').write(b); log('TDX', c, 'ok')
            except Exception as e:
                log('TDX', c, '失敗（沿用快取）', e)
            time.sleep(6)

    def jl(p): return json.load(open(p, encoding='utf-8-sig'))
    tour = jl(os.path.join(T, 'CyclingRouteList.json'))
    tour_fac = jl(os.path.join(T, 'CyclingRouteFacilityList.json'))
    rest = jl(os.path.join(T, 'RestaurantList.json'))
    rest_st = jl(os.path.join(T, 'RestaurantServiceTimeList.json'))
    osm_routes = json.load(open(os.path.join(CACHE, 'osm', 'osm_routes.json')))
    osm_food = json.load(open(os.path.join(CACHE, 'osm', 'osm_food.json')))
    osm_sup = json.load(open(os.path.join(CACHE, 'osm', 'osm_sup.json')))

    # ------------------------------------------------ 路線清單
    routes = []
    # A. 觀光署 自行車道
    for r in tour['CyclingRoutes']:
        parts = parse_wkt(r['Geometry'])
        cities = [norm_city(c.get('City')) for c in (r.get('LocatedCities') or [])]
        routes.append(dict(id='t' + r['CyclingRouteID'].split('_', 1)[1].replace('_', ''), src='tour', name=r['CyclingRouteName'].strip(),
                           desc=(r.get('Description') or '').strip(), url=r.get('WebsiteURL') or '', parts=parts,
                           cities=[c for c in cities if c], updated=(r.get('UpdateTime') or '')[:10], tourId=r['CyclingRouteID'],
                           loop=bool(r.get('IsCircle'))))
    log('觀光署自行車道', len(routes))
    # B. OSM route=bicycle 關聯（成對的順/逆時針、東/西向只留一條）
    seen = set(); n_osm = 0; n_dup = 0
    for e in osm_routes['elements']:
        if e.get('type') != 'relation': continue
        t = e.get('tags', {})
        name = (t.get('name') or t.get('ref') or '').strip()
        if not name: continue
        base = re.sub(r'\s*[\(（](逆時針|順時針|東向|西向|往東|往西|南向|北向|上行|下行|去程|回程)[\)）]\s*', '', name)
        key = (t.get('ref') or '') + '|' + base
        if key in seen: n_dup += 1; continue
        seen.add(key)
        parts = []
        for m in e.get('members', []):
            if m.get('type') == 'way' and m.get('geometry') and m.get('role', '') in ('', 'forward', 'backward', 'main', 'route'):
                parts.append([(g['lat'], g['lon']) for g in m['geometry'] if g])
        if not parts: continue
        net = t.get('network')
        routes.append(dict(id='o' + str(e['id']), src='osm', name=base, ref=t.get('ref', ''), net=net, desc=t.get('description', ''),
                           url=t.get('website', ''), parts=parts, cities=[], osmId=e['id']))
        n_osm += 1
    log('OSM 自行車路線', n_osm, '（略過反向重複', n_dup, '）')
    # C. TDX 縣市自行車道路網
    n_tdx = 0
    for f in sorted(os.listdir(os.path.join(CACHE, 'tdx'))):
        d = json.load(open(os.path.join(CACHE, 'tdx', f), encoding='utf-8'))
        if not isinstance(d, list): continue
        for x in d:
            parts = parse_wkt(x.get('Geometry') or '')
            if not parts: continue
            nm = (x.get('RouteName') or '').strip().strip('「」"')
            h = hashlib.md5((x.get('CityCode', '') + nm + str(x.get('RoadSectionStart')) + str(x.get('RoadSectionEnd')) + str(x.get('CyclingLength'))).encode()).hexdigest()[:8]
            se = ' → '.join([s for s in [x.get('RoadSectionStart'), x.get('RoadSectionEnd')] if s and s.strip()])
            routes.append(dict(id='d' + h, src='tdx', name=nm or '自行車道', desc=('路段：' + se) if se else '', parts=parts,
                               cities=[c for c in [norm_city(x.get('City'))] if c], town=x.get('Town') or '', finished=x.get('FinishedTime') or ''))
            n_tdx += 1
    log('TDX 縣市自行車道', n_tdx)
    ids = Counter(r['id'] for r in routes)
    for r in routes:
        if ids[r['id']] > 1:
            ids[r['id']] -= 1; r['id'] += 'x' + str(ids[r['id']])

    # ------------------------------------------------ 幾何、取樣
    tiles = set()
    for r in routes:
        parts = chain(r['parts'])
        if '環島1號線' in r['name']: parts = rotate_ring(parts, (25.0478, 121.5170))  # 慣例：從臺北出發
        parts = [dp_simplify(p, 4) for p in parts]
        r['parts'] = parts
        r['samples'], r['len'] = resample(parts, SAMPLE)
        for s in r['samples']:
            x, y = tile_xy(s[0], s[1]); tiles.add((int(x), int(y)))
    routes = [r for r in routes if r['len'] >= 100]
    fetch_tiles(sorted(tiles))

    # ------------------------------------------------ 縣市標記點（餐飲地址 + TDX 縣市）
    lab = Grid(0.05)
    for x in rest['Restaurants']:
        c = norm_city((x.get('PostalAddress') or {}).get('City'))
        if c and x.get('PositionLat'): lab.add(x['PositionLat'], x['PositionLon'], (x['PositionLat'], x['PositionLon'], c))
    for r in routes:
        if r['src'] == 'tdx' and r['cities']:
            for s in r['samples'][::10]: lab.add(s[0], s[1], (s[0], s[1], r['cities'][0]))
    def city_of(lat, lon):
        best = None; bd = 1e18
        for rr in (1, 2, 4):
            for la, lo, c in lab.near(lat, lon, rr):
                d = (la - lat) ** 2 + ((lo - lon) * 0.9) ** 2
                if d < bd: bd, best = d, c
            if best: return best
        return None

    # ------------------------------------------------ POI 整理
    def cat_food(t):
        a, s, cu = t.get('amenity'), t.get('shop'), (t.get('cuisine') or '')
        nm = t.get('name', '')
        if '夜市' in nm: return 'night'
        if a == 'marketplace': return 'market'
        if a == 'ice_cream' or 'ice_cream' in cu or 'shaved_ice' in cu: return 'ice'
        if s in ('beverages', 'tea') or 'bubble_tea' in cu or 'tea' in cu or 'juice' in cu: return 'drink'
        if a == 'cafe' or 'coffee' in cu: return 'cafe'
        if s in ('bakery', 'pastry', 'confectionery') or 'cake' in cu or 'dessert' in cu: return 'sweet'
        if a == 'fast_food' or a == 'food_court': return 'snack'
        if a == 'restaurant': return 'meal'
        return None
    def name_cat(nm, c):
        """依店名關鍵字修正分類（僅用於「餐廳／小吃」這類籠統分類）"""
        if c not in ('meal', 'snack'): return c
        if re.search(r'冰|豆花|仙草|愛玉|粉粿', nm): return 'ice'
        if re.search(r'咖啡|café|cafe|Coffee|COFFEE', nm): return 'cafe'
        if re.search(r'茶飲|手搖|奶茶|飲料|果汁', nm): return 'drink'
        if re.search(r'麵包|蛋糕|烘焙|餅舖|糕餅|甜點|布丁|鳳梨酥', nm): return 'sweet'
        return c
    foods = []  # dict(name, lat, lon, cat, oh, cu, off, desc, tel, addr, osm)
    for e in osm_food['elements']:
        t = e.get('tags', {}); nm = (t.get('name:zh-Hant') or t.get('name:zh') or t.get('name') or '').strip()
        if not nm: continue
        lat = e.get('lat') or (e.get('center') or {}).get('lat'); lon = e.get('lon') or (e.get('center') or {}).get('lon')
        if lat is None: continue
        c = cat_food(t)
        if not c: continue
        c = name_cat(nm, c)
        foods.append(dict(n=nm, la=lat, lo=lon, c=c, oh=t.get('opening_hours', ''), cu=t.get('cuisine', ''), osm=e['type'][0] + str(e['id'])))
    n_osm_food = len(foods)
    # 觀光署餐飲（官方推薦），並與 OSM 同名店家合併
    st_by = {x['RestaurantID']: x.get('ServiceTimes') or [] for x in rest_st.get('RestaurantServiceTimes', [])}
    fg = Grid(0.002)
    for i, f in enumerate(foods): fg.add(f['la'], f['lo'], i)
    def same(a, b):
        a = re.sub(r'[\s()（）·・\-]', '', a); b = re.sub(r'[\s()（）·・\-]', '', b)
        return a and b and (a in b or b in a)
    n_off = 0; n_merge = 0
    DAY = {'Monday': 1, 'Tuesday': 2, 'Wednesday': 3, 'Thursday': 4, 'Friday': 5, 'Saturday': 6, 'Sunday': 0}
    for x in rest['Restaurants']:
        if not x.get('PositionLat') or x.get('ServiceStatus') not in (1, None): continue
        lat, lon = x['PositionLat'], x['PositionLon']
        if not (21.5 < lat < 26.6 and 118 < lon < 122.5): continue
        addr = x.get('PostalAddress') or {}
        st = []
        for s in st_by.get(x['RestaurantID'], []):
            if s.get('Name') == '公休日' or s.get('StartTime') == s.get('EndTime') == '00:00:00': continue
            if s.get('StartTime') and s.get('EndTime'):
                st.append([[DAY[d] for d in s.get('ServiceDays', []) if d in DAY], s['StartTime'][:5], s['EndTime'][:5]])
        rec = dict(desc=(x.get('Description') or '').strip()[:400], tel=((x.get('Telephones') or [{}])[0] or {}).get('Tel', ''),
                   addr=(addr.get('City') or '') + (addr.get('Town') or '') + (addr.get('StreetAddress') or ''),
                   sti=(x.get('ServiceTimeInfo') or '').strip()[:120], st=st, web=x.get('WebsiteURL') or '', off=x['RestaurantID'])
        hit = None
        for i in fg.near(lat, lon, 1):
            f = foods[i]
            if hav(lat, lon, f['la'], f['lo']) < 120 and same(f['n'], x['RestaurantName']): hit = i; break
        if hit is not None:
            foods[hit].update(rec); n_merge += 1
        else:
            foods.append(dict(n=x['RestaurantName'].strip(), la=lat, lo=lon, c=name_cat(x['RestaurantName'], 'meal'), oh='', cu='', **rec)); n_off += 1
    log('美食：OSM', n_osm_food, '觀光署', n_off + n_merge, '（其中', n_merge, '筆與 OSM 合併）')

    def cat_sup(t):
        a, s = t.get('amenity'), t.get('shop')
        if t.get('railway') == 'station':
            op = (t.get('operator') or '') + (t.get('network') or '') + (t.get('name') or '')
            if '高鐵' in op or 'High Speed' in op: return 'hsr'
            if '捷運' in op or 'Metro' in op or 'MRT' in op or t.get('station') in ('subway', 'light_rail'): return None
            return 'train'
        return {'drinking_water': 'water', 'toilets': 'wc', 'bicycle_repair_station': 'pump', 'bicycle_rental': 'rent'}.get(a) or {'bicycle': 'bikeshop', 'convenience': 'store'}.get(s)
    sups = []
    for e in osm_sup['elements']:
        t = e.get('tags', {})
        lat = e.get('lat') or (e.get('center') or {}).get('lat'); lon = e.get('lon') or (e.get('center') or {}).get('lon')
        c = cat_sup(t)
        if not c or lat is None: continue
        nm = (t.get('name:zh-Hant') or t.get('name') or t.get('brand:zh') or t.get('brand') or '').strip()
        if c == 'rent' and ('YouBike' in nm or 'youbike' in (t.get('network', '') + t.get('brand', '')).lower()): c = 'ubike'
        sups.append(dict(n=nm, la=lat, lo=lon, c=c, oh=t.get('opening_hours', ''), osm=e['type'][0] + str(e['id'])))
    # 觀光署自行車道周邊設施
    FAC = {201: 'rest', 205: 'wc', 301: 'station_bike', 401: 'localfood', 402: 'souvenir'}
    tour_fac_by = defaultdict(list)
    for r in tour_fac['CyclingRouteFacilities']:
        for f in r.get('Facilities', []):
            c = FAC.get(f.get('CyclingRouteFacilityClass'))
            if c and f.get('PositionLat'):
                tour_fac_by['t' + r['CyclingRouteID'].split('_', 1)[1].replace('_', '')].append(dict(n=f.get('CyclingRouteFacilityName') or '', la=f['PositionLat'], lo=f['PositionLon'], c=c, d=f.get('Description') or ''))
    log('補給：OSM', len(sups), Counter(s['c'] for s in sups).most_common())

    FG = Grid(0.006); SG = Grid(0.006); TG = Grid(0.03)
    for i, f in enumerate(foods): FG.add(f['la'], f['lo'], i)
    for i, s in enumerate(sups):
        (TG if s['c'] in ('train', 'hsr') else SG).add(s['la'], s['lo'], i)

    def along(samples, grid, items, radius, rr):
        best = {}
        cosl = math.cos(math.radians(samples[0][0]))
        for la, lo, al, _p in samples:
            for i in grid.near(la, lo, rr):
                it = items[i]
                dy = (it['la'] - la) * 110540; dx = (it['lo'] - lo) * 111320 * cosl
                if abs(dy) > radius or abs(dx) > radius: continue
                d = math.hypot(dx, dy)
                if d <= radius and (i not in best or d < best[i][0]): best[i] = (d, al)
        return best

    # ------------------------------------------------ 每條路線
    index = []; food_routes = defaultdict(set); overview = []
    src_order = {'tour': 0, 'osm': 1, 'tdx': 2}
    for k, r in enumerate(routes):
        sm = r['samples']
        # 縣市
        if not r['cities'] or r['src'] != 'tdx':
            cnt = Counter(city_of(s[0], s[1]) for s in sm[::max(1, len(sm) // 150)])
            cnt.pop(None, None); tot = sum(cnt.values()) or 1
            cs = [c for c, v in cnt.most_common() if v / tot >= 0.03 or v >= 3]
            if not r['cities']: r['cities'] = cs
            else: r['cities'] = list(dict.fromkeys(r['cities'] + cs))
        r['cities'] = sorted(set(r['cities']), key=CITY_ORDER.index)
        cl = climb_stats(sm)
        fb = along(sm, FG, foods, FOOD_RADIUS, 1)
        sb = along(sm, SG, sups, SUP_RADIUS, 1)
        tb = along(sm, TG, sups, STATION_RADIUS, 1)
        L = r['len'] / 1000
        gain = cl[0] if cl else None; mg = cl[2] if cl else None
        if gain is None: diff = None
        elif L >= 80 or gain >= 800 or mg >= 9: diff = 2
        elif L >= 25 or gain >= 250 or mg >= 5: diff = 1
        else: diff = 0
        # 美食清單（依沿線里程）
        fl = []
        cap = max(300, int(8 * r['len'] / 1000))
        if len(fb) > cap:  # 市區短路段：保留觀光署推薦＋最靠近的店
            keep = sorted(fb.items(), key=lambda kv: (0 if 'off' in foods[kv[0]] else 1, kv[1][0]))[:cap]
            fb = dict(keep)
        for i, (d, al) in sorted(fb.items(), key=lambda kv: kv[1][1]):
            f = foods[i]
            o = [round(f['la'], 6), round(f['lo'], 6), f['n'], f['c'], round(al / 1000, 2), round(d), i]
            fl.append(o); food_routes[i].add(k)
        sl = []
        if len(sb) > cap: sb = dict(sorted(sb.items(), key=lambda kv: kv[1][0])[:cap])
        for i, (d, al) in sorted(list(sb.items()) + list(tb.items()), key=lambda kv: kv[1][1]):
            s = sups[i]
            sl.append([round(s['la'], 6), round(s['lo'], 6), s['n'], s['c'], round(al / 1000, 2), round(d), s['oh']])
        for f in tour_fac_by.get(r['id'], []):
            best = min(((hav(f['la'], f['lo'], s[0], s[1]), s[2]) for s in sm[::2]), default=(1e9, 0))
            if best[0] < 800:
                sl.append([f['la'], f['lo'], f['n'], f['c'], round(best[1] / 1000, 2), round(best[0]), f['d']])
        sl.sort(key=lambda x: x[4])
        fcat = Counter(x[3] for x in fl)
        scat = Counter(x[3] for x in sl)
        start = r['parts'][0][0]; end = r['parts'][-1][-1]
        loop = r.get('loop') or hav(*start, *end) < 300
        lats = [p[0] for pp in r['parts'] for p in pp]; lons = [p[1] for pp in r['parts'] for p in pp]
        # 縮圖用超簡化線（約 24 點）
        flat = [p for pp in r['parts'] for p in pp]
        thumb = dp_simplify(flat, max(20, r['len'] / 60))
        if len(thumb) > 40: thumb = thumb[::math.ceil(len(thumb) / 40)] + [thumb[-1]]
        ov = [encode(dp_simplify(p, max(40, min(300, r['len'] / 200)))) for p in r['parts']]
        entry = dict(id=r['id'], n=r['name'], s=src_order[r['src']], c=r['cities'], L=round(L, 1), g=gain, mg=mg, d=diff,
                     f=len(fl), off=sum(1 for x in fl if 'off' in foods[x[6]]), fc=dict(fcat), sc=dict(scat), lp=1 if loop else 0,
                     b=[round(min(lats), 4), round(min(lons), 4), round(max(lats), 4), round(max(lons), 4)],
                     th=encode(thumb, 4))
        if r['src'] == 'tdx' and r.get('town'): entry['t'] = r['town']
        if r['src'] == 'osm' and r.get('ref'): entry['ref'] = r['ref']
        index.append(entry)
        overview.append([r['id'], ov])
        foods_out = []
        for o in fl:
            f = foods[o[6]]
            ex = {}
            for kk in ('oh', 'cu', 'desc', 'tel', 'addr', 'sti', 'web', 'off', 'osm'):
                if f.get(kk): ex[kk] = f[kk]
            if f.get('st'): ex['st'] = f['st']
            foods_out.append(o[:6] + [ex])
        detail = dict(id=r['id'], n=r['name'], src=r['src'], desc=r.get('desc', ''), url=r.get('url', ''), c=r['cities'],
                      L=round(L, 2), g=gain, loss=cl[1] if cl else None, mg=mg, d=diff, lp=1 if loop else 0,
                      emin=cl[4] if cl else None, emax=cl[5] if cl else None, prof=cl[3] if cl else None,
                      geo=[encode(p) for p in r['parts']], food=foods_out, sup=sl)
        for kk in ('ref', 'net', 'osmId', 'tourId', 'town', 'finished', 'updated'):
            if r.get(kk): detail[kk] = r[kk]
        json.dump(detail, open(os.path.join(OUT, 'r', r['id'] + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        if k % 200 == 0: log(f'  路線 {k}/{len(routes)}  {r["name"]}  {L:.1f}km 爬升{gain} 美食{len(fl)} 補給{len(sl)}')

    # 移除舊檔
    keep = {r['id'] + '.json' for r in routes}
    for f in os.listdir(os.path.join(OUT, 'r')):
        if f not in keep: os.remove(os.path.join(OUT, 'r', f))
    index.sort(key=lambda e: (e['s'], -e['L']))
    stamp = time.strftime('%Y-%m-%d')
    json.dump(dict(v=stamp, routes=index), open(os.path.join(OUT, 'routes.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump(overview, open(os.path.join(OUT, 'overview.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    # 吃貨搜尋索引：只收錄在至少一條路線旁的店
    idpos = {r['id']: i for i, r in enumerate(index)}
    rid = [r['id'] for r in routes]
    fidx = []
    for i, ks in food_routes.items():
        f = foods[i]
        rs = sorted({idpos[rid[k]] for k in ks})
        fidx.append([f['n'], f['c'], round(f['la'], 5), round(f['lo'], 5), 1 if f.get('off') else 0, rs])
    fidx.sort(key=lambda x: (-x[4], x[0]))
    json.dump(fidx, open(os.path.join(OUT, 'foods.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    stats = dict(built=stamp, routes=len(index), bySource=dict(Counter(['tour', 'osm', 'tdx'][e['s']] for e in index)),
                 totalKm=round(sum(e['L'] for e in index)), foodsOnRoutes=len(fidx), officialFoodsOnRoutes=sum(1 for x in fidx if x[4]),
                 foodsTotal=len(foods), supplies=len(sups), terrainTiles=len(tiles), withElevation=sum(1 for e in index if e['g'] is not None))
    json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    log(json.dumps(stats, ensure_ascii=False))

if __name__ == '__main__':
    main()
