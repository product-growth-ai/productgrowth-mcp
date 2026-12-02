'use strict';
// Same ranking the search box on productgrowth.in uses (pg-search.js): every typed
// word must start a word in the title, the phrase or the address; title hits count most.

function words(s) { return String(s || '').toLowerCase().split(/[^a-z0-9ऀ-ॿ]+/).filter(Boolean); }
const SYN = [['price', 'prices', 'pricing', 'cost', 'costs', 'plans', 'plan'], ['vs', 'versus', 'compare', 'comparison']];
function alts(w) {
  for (const g of SYN) if (g.includes(w)) return g;
  return [w];
}

function rank(items, query, limit) {
  const q = words(query);
  if (!q.length) return [];
  const whole = q.join(' ');
  const out = [];
  for (const it of items) {
    const tw = words(it.t), pw = words(it.p), uw = words(it.u), tl = String(it.t).toLowerCase();
    let score = 0, ok = true;
    for (let k = 0; k < q.length && ok; k++) {
      let best = 0;
      for (const w of alts(q[k])) {
        let hit = 0;
        for (const x of tw) if (x.indexOf(w) === 0) hit = Math.max(hit, x === w ? 12 : 10);
        if (!hit) for (const x of pw) if (x.indexOf(w) === 0) { hit = 4; break; }
        if (!hit) for (const x of uw) if (x.indexOf(w) === 0) { hit = 2; break; }
        if (!hit && w.length > 2 && tl.indexOf(w) > -1) hit = 3;
        if (hit && w !== q[k]) hit = Math.max(1, hit - 2);
        best = Math.max(best, hit);
      }
      if (!best) ok = false; else score += best;
    }
    if (!ok) continue;
    if (tl.indexOf(whole) === 0) score += 20; else if (tl.indexOf(whole) > -1) score += 8;
    out.push({ it, score });
  }
  out.sort((x, y) => y.score - x.score || (x.it.t < y.it.t ? -1 : 1));
  return out.slice(0, limit).map((x) => x.it);
}

module.exports = { rank, words };
