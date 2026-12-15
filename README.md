# 騎食｜全台自行車道 × 沿線美食

https://elainechi-art.github.io/qishi/

- 全台自行車道一次看完：交通部觀光署自行車道、TDX 各縣市自行車道路網、OpenStreetMap 自行車路線（含環島 1 號線與環支線）
- 每條路線都算好了：長度、爬升、最陡坡度、難度，還有 500 公尺內的美食（依沿線公里排序）、超商、飲水、廁所、單車店，以及 2.5 公里內的火車站
- 吃貨模式：挑幾家想吃的店，用基因演算法排出最順的騎法，附行程表和 GPX
- 免註冊；收藏、騎過、吃過的紀錄都存在自己手機；可加到主畫面、離線使用

## 建置

```
python3 -m venv build/.venv && build/.venv/bin/pip install osmium pillow
curl -L -o build/cache/osm/taiwan-latest.osm.pbf https://download.geofabrik.de/asia/taiwan-latest.osm.pbf
build/.venv/bin/python build/extract_osm.py build/cache/osm/taiwan-latest.osm.pbf build/cache/osm
build/.venv/bin/python build/build.py            # 加 --refresh 會重抓觀光署與 TDX
```

GitHub Actions 每週自動跑一次（`.github/workflows/refresh.yml`）。

## 資料來源與授權

| 資料 | 來源 | 授權 |
|---|---|---|
| 自行車道、自行車道周邊設施 | 交通部觀光署 觀光資料標準 V2（https://data.gov.tw/dataset/41652） | 政府資料開放授權條款－第1版 |
| 餐飲 | 交通部觀光署 觀光資訊資料庫（https://data.gov.tw/dataset/7779） | 政府資料開放授權條款－第1版 |
| 縣市自行車道路網 | 交通部 TDX 運輸資料流通服務 Cycling/Shape（https://tdx.transportdata.tw） | 依 TDX 平臺規範（政府開放資料） |
| 自行車路線、店家、補給點、車站 | © OpenStreetMap contributors，經 Geofabrik 下載 | ODbL 1.0 |
| 高程 | AWS Terrain Tiles（Mapzen/Tilezen terrarium） | 依其 attribution 文件標示 |
| 單車路網計算 | FOSSGIS OSRM（routing.openstreetmap.de） | 依其使用政策 |

演算法沿用 [順遊](https://github.com/ElaineChi-art/shunyou) 的基因演算法 worker。研究見 RESEARCH.md，後續計畫見 PLAN.md。
