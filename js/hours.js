/* 營業時間判斷（輕量版）
 * - 觀光署資料：結構化的 [[星期(0=日)…], 'HH:MM', 'HH:MM'] 陣列
 * - OpenStreetMap opening_hours：只解析常見寫法（Mo-Fr 11:00-20:00; Sa,Su 10:00-14:00,17:00-21:00; 24/7; off）
 * 看不懂的寫法回傳 null（顯示原文，不亂猜）。 */
'use strict';
window.Hours = (() => {
  const D = { Su: 0, Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6 };
  const ORDER = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  const toMin = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim()); return m ? (+m[1]) * 60 + (+m[2]) : NaN; };
  function inRange(now, a, b) { // 支援跨午夜
    if (isNaN(a) || isNaN(b)) return null;
    if (b <= a) return now >= a || now < b;
    return now >= a && now < b;
  }
  function daysOf(spec) {
    const out = new Set();
    for (const part of spec.split(',')) {
      const p = part.trim();
      const r = /^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/.exec(p);
      if (!r) return null;
      if (!r[2]) { out.add(D[r[1]]); continue; }
      let i = ORDER.indexOf(r[1]); const j = ORDER.indexOf(r[2]);
      for (let k = 0; k < 7; k++) { out.add(D[ORDER[i]]); if (i === j) break; i = (i + 1) % 7; }
    }
    return out;
  }
  function osm(oh, date = new Date()) {
    if (!oh) return null;
    const s = oh.trim();
    if (s === '24/7') return true;
    const day = date.getDay(), now = date.getHours() * 60 + date.getMinutes();
    let result = null, matched = false;
    for (let rule of s.split(';')) {
      rule = rule.trim(); if (!rule) continue;
      if (/^PH\b/.test(rule)) continue; // 國定假日規則略過
      let m = /^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)(?:,(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)*)(?:,PH)?\s+(.+)$/.exec(rule);
      let days, times;
      if (m) { days = daysOf(m[1]); times = m[2]; }
      else if (/^\d{1,2}:\d{2}/.test(rule)) { days = new Set([0, 1, 2, 3, 4, 5, 6]); times = rule; }
      else return null;
      if (!days) return null;
      if (!days.has(day)) continue;
      matched = true;
      if (/^(off|closed)$/i.test(times.trim())) { result = false; continue; }
      let open = false;
      for (const t of times.split(',')) {
        const r = /^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})\+?$/.exec(t.trim());
        if (!r) return null;
        if (inRange(now, toMin(r[1]), r[2] === '24:00' ? 1440 : toMin(r[2]))) open = true;
      }
      result = open; // 後面的規則覆蓋前面的（opening_hours 規格）
    }
    return matched ? result : false;
  }
  function official(st, date = new Date()) {
    if (!st || !st.length) return null;
    const day = date.getDay(), now = date.getHours() * 60 + date.getMinutes();
    let any = false;
    for (const [days, a, b] of st) {
      if (!days.includes(day)) continue;
      any = true;
      if (inRange(now, toMin(a), b === '00:00' || b === '24:00' ? 1440 : toMin(b))) return true;
    }
    return any ? false : false;
  }
  /** 回傳 true（營業中）/ false（休息）/ null（不知道） */
  function isOpen(ex, date) {
    if (!ex) return null;
    if (ex.st && ex.st.length) return official(ex.st, date);
    if (ex.oh) return osm(ex.oh, date);
    return null;
  }
  return { isOpen, osm, official };
})();
