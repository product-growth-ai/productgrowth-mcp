'use strict';
// Fetches the public files and keeps them in memory for a while.
// GET only. No cookies, no keys, no writes.

const pkg = require('../package.json');

const SITE = 'https://productgrowth.in'; // links we hand back always point here
const DEFAULT_TTL_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 15000;

function createData(opts = {}) {
  const base = String(opts.base || process.env.KRIYA_MCP_BASE || SITE).replace(/\/+$/, '');
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const ttlMs = opts.ttlMs == null ? DEFAULT_TTL_MS : opts.ttlMs;
  const now = opts.now || Date.now;
  const cache = new Map();

  async function json(path) {
    const hit = cache.get(path);
    if (hit && now() - hit.at < ttlMs) return hit.value;
    const res = await fetchImpl(base + path, {
      method: 'GET',
      headers: { accept: 'application/json', 'user-agent': `productgrowth-mcp/${pkg.version} (+${SITE})` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`productgrowth.in answered ${res.status} for ${path}`);
    let value;
    try { value = await res.json(); } catch (e) { throw new Error(`productgrowth.in sent something that is not JSON for ${path}`); }
    cache.set(path, { at: now(), value });
    return value;
  }

  return {
    base,
    brief: () => json('/.netlify/functions/news-data?view=today'),
    searchIndex: (section) => json(`/search/${section}.json`),
    tools: () => json('/tools.json'),
    numbers: () => json('/numbers/data/numbers.json'),
  };
}

module.exports = { createData, SITE };
