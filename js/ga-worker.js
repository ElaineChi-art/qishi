/* 順遊 — 基因演算法工作執行緒（Web Worker）
 * 演算法骨架沿用《Android 雲端實務程式設計》第 15 章的 TSP 基因演算法思路：
 *   符號編碼（一條染色體＝一種拜訪順序）→ 輪盤選擇 → 部分匹配交配（PMX）→ 交換突變 → 整代取代，
 *   並以「多個族群各自演化、最後挑最短」對應書中 MapReduce 的 map（每族群演化）／reduce（挑最佳）。
 * 本程式為自行撰寫的 JavaScript 版本；以下為書中沒有、本 App 另外加上的部分（介面上也有標示）：
 *   - 菁英保留（每代保留最好的幾條）、族群間遷徙、反轉突變
 *   - 2-opt 局部精修（可關閉）
 *   - 地點數不多時，用 Held-Karp 動態規劃算出「保證最佳解」來核對基因演算法的答案
 */
'use strict';

let cancelled = false;

self.onmessage = (e) => {
  const msg = e.data;
  if (msg.type === 'cancel') { cancelled = true; return; }
  if (msg.type === 'solve') { cancelled = false; solve(msg).catch(err => self.postMessage({ type: 'error', message: String(err && err.message || err) })); }
};

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// 隨機數產生器（可指定種子，方便重現與測試）
function makeRng(seed) {
  if (seed == null) return Math.random;
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/* 問題設定
 * M：n×n 成本矩陣（可不對稱）。0 號固定為出發點。
 * roundTrip：是否回到出發點；endIdx：一條龍行程且指定終點時的終點索引（否則 null＝終點自由）。
 * 染色體只包含「可自由排序」的地點。
 */
function makeProblem(M, roundTrip, endIdx) {
  const n = M.length;
  const free = [];
  for (let i = 1; i < n; i++) if (i !== endIdx) free.push(i);
  const cost = (perm) => {
    let c = 0, prev = 0;
    for (let k = 0; k < perm.length; k++) { c += M[prev][perm[k]]; prev = perm[k]; }
    if (endIdx != null) c += M[prev][endIdx];
    else if (roundTrip) c += M[prev][0];
    return c;
  };
  const fullOrder = (perm) => {
    const o = [0, ...perm];
    if (endIdx != null) o.push(endIdx);
    return o;
  };
  return { n, free, cost, fullOrder };
}

function shuffle(a, rnd) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}

// 部分匹配交配（PMX）：交換兩個切點之間的區段，區段外用對應關係修補重複的基因
function pmx(p1, p2, rnd) {
  const L = p1.length;
  let a = Math.floor(rnd() * L), b = Math.floor(rnd() * L);
  if (a > b) { const t = a; a = b; b = t; }
  const child = new Array(L).fill(-1);
  const inSeg = new Map();
  for (let i = a; i <= b; i++) { child[i] = p2[i]; inSeg.set(p2[i], p1[i]); }
  for (let i = 0; i < L; i++) {
    if (i >= a && i <= b) continue;
    let g = p1[i];
    let guard = 0;
    while (inSeg.has(g) && guard++ < L) g = inSeg.get(g);
    child[i] = g;
  }
  return child;
}

// 交換突變（書中方法）：隨機挑兩個位置互換
function swapMutate(c, rnd) {
  const L = c.length; if (L < 2) return;
  const i = Math.floor(rnd() * L), j = Math.floor(rnd() * L);
  const t = c[i]; c[i] = c[j]; c[j] = t;
}
// 反轉突變（本 App 另加）：把一段順序倒過來
function invertMutate(c, rnd) {
  const L = c.length; if (L < 3) return;
  let i = Math.floor(rnd() * L), j = Math.floor(rnd() * L);
  if (i > j) { const t = i; i = j; j = t; }
  while (i < j) { const t = c[i]; c[i] = c[j]; c[j] = t; i++; j--; }
}

// 輪盤選擇：成本越低、輪盤上的區間越大（以「最差成本 − 自己成本」為權重）
function buildWheel(costs) {
  let max = -Infinity, min = Infinity;
  for (const c of costs) { if (c > max) max = c; if (c < min) min = c; }
  const span = max - min || 1;
  const w = costs.map(c => (max - c) + span * 0.05);
  let s = 0; const cum = w.map(x => (s += x));
  return { cum, total: s };
}
function spin(wheel, rnd) {
  const r = rnd() * wheel.total;
  let lo = 0, hi = wheel.cum.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (wheel.cum[m] < r) lo = m + 1; else hi = m; }
  return lo;
}

// 2-opt 局部精修（支援不對稱矩陣：直接重算整條成本）
function twoOpt(perm, cost) {
  let best = perm.slice(), bestC = cost(best), improved = true, rounds = 0;
  while (improved && rounds++ < 50) {
    improved = false;
    for (let i = 0; i < best.length - 1; i++) {
      for (let j = i + 1; j < best.length; j++) {
        const cand = best.slice(0, i).concat(best.slice(i, j + 1).reverse(), best.slice(j + 1));
        const c = cost(cand);
        if (c < bestC - 1e-9) { best = cand; bestC = c; improved = true; }
      }
    }
    // or-opt：把單一地點搬到別的位置
    for (let i = 0; i < best.length; i++) {
      for (let j = 0; j < best.length; j++) {
        if (i === j) continue;
        const cand = best.slice(); const [g] = cand.splice(i, 1); cand.splice(j, 0, g);
        const c = cost(cand);
        if (c < bestC - 1e-9) { best = cand; bestC = c; improved = true; }
      }
    }
  }
  return { perm: best, cost: bestC };
}

// Held-Karp 動態規劃：自由地點數 ≤ 15 時算出保證最佳解
function heldKarp(M, prob, roundTrip, endIdx) {
  const F = prob.free, k = F.length;
  if (k === 0) return { perm: [], cost: prob.cost([]) };
  if (k > 15) return null;
  const S = 1 << k;
  const dp = new Float64Array(S * k).fill(Infinity);
  const par = new Int8Array(S * k).fill(-1);
  for (let j = 0; j < k; j++) dp[(1 << j) * k + j] = M[0][F[j]];
  for (let mask = 1; mask < S; mask++) {
    for (let j = 0; j < k; j++) {
      if (!(mask & (1 << j))) continue;
      const cur = dp[mask * k + j]; if (cur === Infinity) continue;
      for (let t = 0; t < k; t++) {
        if (mask & (1 << t)) continue;
        const nm = mask | (1 << t), v = cur + M[F[j]][F[t]];
        if (v < dp[nm * k + t]) { dp[nm * k + t] = v; par[nm * k + t] = j; }
      }
    }
  }
  const full = S - 1; let bestJ = -1, bestC = Infinity;
  for (let j = 0; j < k; j++) {
    let c = dp[full * k + j];
    if (endIdx != null) c += M[F[j]][endIdx]; else if (roundTrip) c += M[F[j]][0];
    if (c < bestC) { bestC = c; bestJ = j; }
  }
  const seq = []; let mask = full, j = bestJ;
  while (j >= 0) { seq.push(F[j]); const p = par[mask * k + j]; mask ^= (1 << j); j = p; }
  seq.reverse();
  return { perm: seq, cost: bestC };
}

async function solve(msg) {
  const { M, roundTrip, endIdx = null, seed = null } = msg;
  const P = Object.assign({ islands: 4, popSize: 60, generations: 300, pc: 0.85, pm: 0.25, elite: 2, migrateEvery: 40, polish: true, verify: true, animateMs: 2400 }, msg.params || {});
  const rnd = makeRng(seed);
  const prob = makeProblem(M, roundTrip, endIdx);
  const L = prob.free.length;
  const t0 = performance.now();

  // 起始（加入順序）的成本，供比較
  const initialPerm = prob.free.slice();
  const initialCost = prob.cost(initialPerm);

  if (L <= 1) {
    const r = { perm: initialPerm, cost: initialCost };
    self.postMessage({ type: 'done', order: prob.fullOrder(r.perm), cost: r.cost, gaCost: r.cost, initialCost, exact: { cost: r.cost, order: prob.fullOrder(r.perm) }, history: [r.cost], generations: 0, evaluations: 1, ms: 0, trivial: true });
    return;
  }

  // 建立初代族群（多個族群＝書中的多個 map 任務）
  const islands = [];
  for (let s = 0; s < P.islands; s++) {
    const pop = [];
    for (let i = 0; i < P.popSize; i++) pop.push(shuffle(prob.free.slice(), rnd));
    islands.push({ pop, costs: pop.map(prob.cost) });
  }
  let evaluations = P.islands * P.popSize;
  let best = null, bestCost = Infinity;
  const history = [];
  const islandBest = new Array(P.islands).fill(Infinity);

  // 第 0 代（隨機初始族群）的最佳值，讓圖表看得到演化起點
  for (let s = 0; s < P.islands; s++) for (let i = 0; i < P.popSize; i++) {
    const c = islands[s].costs[i];
    if (c < islandBest[s]) islandBest[s] = c;
    if (c < bestCost) { bestCost = c; best = islands[s].pop[i].slice(); }
  }
  { let sum = 0, cnt = 0; for (const isl of islands) for (const c of isl.costs) { sum += c; cnt++; }
    self.postMessage({ type: 'progress', gen: 0, gens: P.generations, best: bestCost, avg: sum / cnt, order: prob.fullOrder(best), islandBest: islandBest.slice() }); }
  const gens = P.generations;
  const postEvery = Math.max(1, Math.floor(gens / 90));
  const delay = P.animateMs > 0 ? P.animateMs / (gens / postEvery) : 0;

  for (let g = 1; g <= gens; g++) {
    if (cancelled) { self.postMessage({ type: 'cancelled' }); return; }
    for (let s = 0; s < P.islands; s++) {
      const isl = islands[s];
      const order = isl.costs.map((c, i) => i).sort((a, b) => isl.costs[a] - isl.costs[b]);
      const next = [];
      for (let e = 0; e < P.elite && e < order.length; e++) next.push(isl.pop[order[e]].slice());
      const wheel = buildWheel(isl.costs);
      while (next.length < P.popSize) {
        const a = isl.pop[spin(wheel, rnd)], b = isl.pop[spin(wheel, rnd)];
        let c1, c2;
        if (rnd() < P.pc) { c1 = pmx(a, b, rnd); c2 = pmx(b, a, rnd); } else { c1 = a.slice(); c2 = b.slice(); }
        for (const c of [c1, c2]) {
          if (rnd() < P.pm) swapMutate(c, rnd);
          if (rnd() < P.pm) invertMutate(c, rnd);
          if (next.length < P.popSize) next.push(c);
        }
      }
      isl.pop = next; // 整代取代（保留菁英）
      isl.costs = next.map(prob.cost);
      evaluations += next.length;
      for (let i = 0; i < next.length; i++) {
        if (isl.costs[i] < islandBest[s]) islandBest[s] = isl.costs[i];
        if (isl.costs[i] < bestCost) { bestCost = isl.costs[i]; best = next[i].slice(); }
      }
    }
    // 族群間遷徙：每隔幾代，把每個族群最好的一條送到下一個族群
    if (P.islands > 1 && g % P.migrateEvery === 0) {
      const bests = islands.map(isl => { let bi = 0; for (let i = 1; i < isl.costs.length; i++) if (isl.costs[i] < isl.costs[bi]) bi = i; return isl.pop[bi].slice(); });
      for (let s = 0; s < P.islands; s++) {
        const dst = islands[(s + 1) % P.islands];
        let wi = 0; for (let i = 1; i < dst.costs.length; i++) if (dst.costs[i] > dst.costs[wi]) wi = i;
        dst.pop[wi] = bests[s]; dst.costs[wi] = prob.cost(bests[s]);
      }
    }
    history.push(bestCost);
    if (g % postEvery === 0 || g === gens) {
      let sum = 0, cnt = 0; for (const isl of islands) for (const c of isl.costs) { sum += c; cnt++; }
      self.postMessage({ type: 'progress', gen: g, gens, best: bestCost, avg: sum / cnt, order: prob.fullOrder(best), islandBest: islandBest.slice() });
      if (delay > 0) await sleep(delay);
    }
  }

  const gaCost = bestCost, gaOrder = prob.fullOrder(best);
  let final = { perm: best, cost: bestCost };
  let polished = false;
  if (P.polish) {
    const r = twoOpt(best, prob.cost);
    if (r.cost < final.cost - 1e-9) { final = r; polished = true; }
  }
  let exact = null;
  if (P.verify && L <= 15) {
    const hk = heldKarp(M, prob, roundTrip, endIdx);
    if (hk) exact = { cost: hk.cost, order: prob.fullOrder(hk.perm) };
  }
  self.postMessage({
    type: 'done', order: prob.fullOrder(final.perm), cost: final.cost, gaCost, gaOrder, polished,
    initialCost, exact, history, generations: gens, evaluations, ms: Math.round(performance.now() - t0), islandBest
  });
}
