'use strict';
// Runs against the real tools.json and search/*.json when this folder sits inside the
// productgrowth.in repo (../../tools.json). Skipped when it is checked out on its own.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createData } = require('../src/data');
const { toolPrice, searchProductgrowth, numbersLookup } = require('../src/tools');
const { startFixtureServer, assertPriceTruthful, assertResultsInIndex, assertNumberTruthful } = require('./helpers');

const repo = path.join(__dirname, '..', '..', '..');
const have = fs.existsSync(path.join(repo, 'tools.json')) && fs.existsSync(path.join(repo, 'search', 'all.json'));
const read = (f) => JSON.parse(fs.readFileSync(path.join(repo, f), 'utf8'));

test('every tool in tools.json gets a truthful price answer', { skip: !have && 'not inside the site repo' }, async () => {
  const tools = read('tools.json');
  const srv = await startFixtureServer({ '/tools.json': tools });
  const data = createData({ base: srv.base });
  let verified = 0;
  try {
    for (const t of tools) {
      const out = await toolPrice(data, { name: t.slug });
      assert.equal(out.name, t.name, `slug ${t.slug} resolved to the wrong tool`);
      assertPriceTruthful(out, t);
      if (out.verified) verified += 1;
    }
    console.log(`# ${verified} of ${tools.length} tools have a recorded source and date`);
  } finally { await srv.close(); }
});

test('real search: for each section, every result is in that section index', { skip: !have && 'not inside the site repo' }, async () => {
  for (const section of ['all', 'insights', 'numbers', 'prompts', 'resources', 'tools']) {
    const idx = read(`search/${section}.json`);
    const srv = await startFixtureServer({ [`/search/${section}.json`]: idx });
    const data = createData({ base: srv.base });
    try {
      for (const q of ['upi', 'pricing', 'razorpay', 'onboarding', 'ai']) {
        const r = await searchProductgrowth(data, { query: q, section, limit: 25 });
        assertResultsInIndex(r.results, idx.items);
      }
    } finally { await srv.close(); }
  }
});

test('every metric in numbers.json can be found by its own label and answers truthfully', { skip: !have && 'not inside the site repo' }, async () => {
  const file = read('numbers/data/numbers.json');
  const srv = await startFixtureServer({ '/numbers/data/numbers.json': file });
  const data = createData({ base: srv.base });
  try {
    for (const m of file.metrics) {
      const r = await numbersLookup(data, { query: m.label, limit: 15 });
      const hit = r.results.find((x) => x.id === m.id);
      assert.ok(hit, `${m.id} not found by its own label "${m.label}"`);
      assertNumberTruthful(hit, file.metrics);
    }
  } finally { await srv.close(); }
});
