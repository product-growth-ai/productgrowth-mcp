'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const SITE = 'https://productgrowth.in';
const fx = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8'));

// Serves the fixture files under the same paths productgrowth.in uses, and counts requests.
function startFixtureServer(overrides = {}) {
  const routes = {
    '/.netlify/functions/news-data': fx('news-data.json'),
    '/search/all.json': fx('search-all.json'),
    '/search/tools.json': fx('search-tools.json'),
    '/tools.json': fx('tools.json'),
    '/numbers/data/numbers.json': fx('numbers.json'),
    ...overrides,
  };
  const hits = [];
  const server = http.createServer((req, res) => {
    hits.push(`${req.method} ${req.url}`);
    const route = routes[req.url.split('?')[0]];
    if (req.method !== 'GET' || route === undefined) { res.writeHead(404); return res.end('{}'); }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(route));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({
    base: `http://127.0.0.1:${server.address().port}`,
    hits,
    close: () => new Promise((r) => { server.close(r); server.closeAllConnections(); }),
  })));
}

// RULE: search never returns a page that is not in the site's own index.
function assertResultsInIndex(results, indexItems) {
  const known = new Map(indexItems.map((it) => [SITE + it.u, it.t]));
  for (const r of results) {
    assert.ok(known.has(r.url), `result ${r.url} is not in the search index`);
    assert.equal(r.title, known.get(r.url), `title for ${r.url} differs from the index`);
  }
}

// RULE: a figure's value, source link and date are copied from numbers.json, never made up.
function assertNumberTruthful(out, metrics) {
  const m = metrics.find((x) => x.id === out.id);
  assert.ok(m, `figure ${out.id} is not in numbers.json`);
  for (const [k, from] of [['label', 'label'], ['value', 'value'], ['source', 'source'], ['source_url', 'sourceUrl'], ['as_of', 'asOf']]) {
    assert.equal(out[k], m[from], `${k} for ${out.id} differs from numbers.json`);
  }
  assert.ok(out.source_url && out.as_of, `${out.id} must carry a source link and an as-of date`);
}

// RULE: a price is "verified" only with a source and date that exist in tools.json.
function assertPriceTruthful(out, tool) {
  assert.ok(out.found, 'tool should be found');
  const sources = [];
  if (tool.sourced && Array.isArray(tool.sourced.plans)) tool.sourced.plans.forEach((p) => sources.push(`${p.source_url}|${p.checked_at}`));
  if (tool.price_checked) sources.push(`${tool.price_checked.source_url}|${tool.price_checked.checked_at}`);
  if (out.verified) {
    assert.ok(sources.includes(`${out.source_url}|${out.checked_at}`), `source/date ${out.source_url} ${out.checked_at} is not recorded for ${tool.name}`);
  } else {
    assert.equal(out.source_url, null);
    assert.equal(out.checked_at, null);
    assert.ok(out.note, 'an unverified price must say so');
  }
  assert.ok(!/^https?:\/\/(www\.)?google\.com\/?$/.test(out.vendor_url || ''), 'placeholder vendor_url leaked');
}

module.exports = { SITE, fx, startFixtureServer, assertResultsInIndex, assertPriceTruthful, assertNumberTruthful };
