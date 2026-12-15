"""從 Geofabrik 台灣 OSM 檔（taiwan-latest.osm.pbf，ODbL）抽出：
   osm_food.json  餐飲點、osm_sup.json  補給點、osm_routes.json  自行車路線關聯（含幾何）
輸出格式比照 Overpass JSON（elements），讓 build.py 不必在意來源。
不呼叫 Overpass，避免對公共服務造成負擔。"""
import json, os, re, sys
import osmium

SRC = sys.argv[1]
OUT = sys.argv[2]

FOOD_AMENITY = {'restaurant', 'cafe', 'fast_food', 'food_court', 'ice_cream', 'marketplace'}
FOOD_SHOP = {'bakery', 'pastry', 'beverages', 'confectionery', 'tea'}
SUP_AMENITY = {'drinking_water', 'toilets', 'bicycle_repair_station', 'bicycle_rental'}
SUP_SHOP = {'bicycle', 'convenience'}
KEEP = ('name', 'name:zh', 'name:zh-Hant', 'amenity', 'shop', 'cuisine', 'opening_hours', 'brand', 'brand:zh', 'operator', 'network', 'railway', 'station')

def kind(tags):
    a = tags.get('amenity'); s = tags.get('shop'); n = tags.get('name', '')
    if a in FOOD_AMENITY or s in FOOD_SHOP or ('夜市' in n and (a or s or tags.get('place') or tags.get('landuse') == 'retail')): return 'food'
    if a in SUP_AMENITY or s in SUP_SHOP: return 'sup'
    if tags.get('railway') == 'station' and tags.get('station') not in ('subway', 'light_rail', 'monorail'): return 'sup'
    return None

def small(tags):
    return {k: tags[k] for k in KEEP if k in tags}

# 第 1 輪：找自行車路線關聯與成員 way
rels = []; want_ways = set()
for o in osmium.FileProcessor(SRC, osmium.osm.RELATION):
    t = o.tags
    if t.get('type') == 'route' and t.get('route') == 'bicycle':
        mem = [(m.type, m.ref, m.role) for m in o.members]
        rels.append(dict(id=o.id, tags=dict(t), members=mem))
        for ty, ref, role in mem:
            if ty == 'w': want_ways.add(ref)
print('relations', len(rels), 'ways', len(want_ways), flush=True)

food = []; sup = []; wgeom = {}
fp = osmium.FileProcessor(SRC, osmium.osm.NODE | osmium.osm.WAY).with_locations()
for o in fp:
    if o.is_node():
        if not o.tags: continue
        tg = dict(o.tags); k = kind(tg)
        if k and o.location.valid():
            (food if k == 'food' else sup).append(dict(type='node', id=o.id, lat=o.location.lat, lon=o.location.lon, tags=small(tg)))
    else:
        tg = dict(o.tags) if o.tags else {}
        k = kind(tg) if tg else None
        need = o.id in want_ways
        if not k and not need: continue
        pts = [(n.location.lat, n.location.lon) for n in o.nodes if n.location.valid()]
        if not pts: continue
        if need: wgeom[o.id] = pts
        if k:
            la = sum(p[0] for p in pts) / len(pts); lo = sum(p[1] for p in pts) / len(pts)
            (food if k == 'food' else sup).append(dict(type='way', id=o.id, center=dict(lat=la, lon=lo), tags=small(tg)))
print('food', len(food), 'sup', len(sup), 'way geoms', len(wgeom), flush=True)

routes = []
for r in rels:
    members = []
    for ty, ref, role in r['members']:
        if ty == 'w' and ref in wgeom:
            members.append(dict(type='way', ref=ref, role=role, geometry=[dict(lat=a, lon=b) for a, b in wgeom[ref]]))
    routes.append(dict(type='relation', id=r['id'], tags=r['tags'], members=members))

for name, el in (('osm_food.json', food), ('osm_sup.json', sup), ('osm_routes.json', routes)):
    json.dump(dict(elements=el), open(os.path.join(OUT, name), 'w', encoding='utf-8'), ensure_ascii=False)
print('ok', flush=True)
