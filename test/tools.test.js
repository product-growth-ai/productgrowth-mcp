'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createData } = require('../src/data');
const { todayBrief, searchProductgrowth, toolPrice, numbersLookup } = require('../src/tools');
const { SITE, fx, startFixtureServer, assertResultsInIndex, assertPriceTruthful, assertNumberTruthful } = require('./helpers');

let srv, data;
test.before(async () => { srv = await startFixtureServer(); data = createData({ base: srv.base }); });
test.after(() => srv.close());

test('today_brief: stories keep their source and point at productgrowth.in pages', async () => {
  const b = await todayBrief(data);
  const raw = fx('news-data.json');
  assert.equal(b.date, raw.date);
  assert.equal(b.story_count, raw.stories.length);
  b.stories.forEach((s, i) => {
    assert.equal(s.source_url, raw.stories[i].source_url);
    assert.equal(s.title, raw.stories[i].title);
    if (raw.stories[i].slug) assert.equal(s.page_url, `${SITE}/news/${raw.date}/${raw.stories[i].slug}/`);
    else assert.equal(s.page_url, null);
  });
  assert.equal(b.edition_url, `${SITE}/news/${raw.date}/`);
});

test('today_brief: an empty or odd file is an error, not an invented brief', async () => {
  const s = await startFixtureServer({ '/.netlify/functions/news-data': { date: null, stories: [] } });
  try { await assert.rejects(todayBrief(createData({ base: s.base })), /No brief is published/); } finally { await s.close(); }
});

test('search_productgrowth: every result is a page in the index', async () => {
  const idx = fx('search-all.json').items;
  const r = await searchProductgrowth(data, { query: 'razorpay pricing' });
  assert.ok(r.count > 0, 'expected hits for razorpay pricing');
  assertResultsInIndex(r.results, idx);
  const t = await searchProductgrowth(data, { query: 'razorpay', section: 'tools' });
  assertResultsInIndex(t.results, fx('search-tools.json').items);
});

test('search_productgrowth: a word nothing matches returns nothing, and bad input is refused', async () => {
  const r = await searchProductgrowth(data, { query: 'qqqzzzxxx' });
  assert.equal(r.count, 0);
  await assert.rejects(searchProductgrowth(data, { query: '   ' }), /query is empty/);
  await assert.rejects(searchProductgrowth(data, { query: 'x', section: '../tools' }), /section must be one of/);
});

test('NEGATIVE CONTROL: a tool that returns a page not in the index is caught', async () => {
  const idx = fx('search-all.json').items;
  const good = await searchProductgrowth(data, { query: 'razorpay pricing' });
  assert.ok(good.count > 0, 'control needs real hits to start from');
  assertResultsInIndex(good.results, idx); // sanity: the real answer passes
  const bad = { results: [...good.results, { url: `${SITE}/tools/payments/made-up-page/`, title: 'Made-up page' }] };
  assert.throws(() => assertResultsInIndex(bad.results, idx), /not in the search index/);
  const wrongTitle = { results: [{ ...good.results[0], title: 'Something else' }] };
  assert.throws(() => assertResultsInIndex(wrongTitle.results, idx), /differs from the index/);
});

test('tool_price: sourced plans carry their own source and date', async () => {
  const out = await toolPrice(data, { name: 'cursor' });
  const tool = fx('tools.json').find((t) => t.slug === 'cursor');
  assert.equal(out.verified, true);
  assert.ok(out.plans.length >= 2);
  assert.equal(out.price_inr, undefined, 'older INR field is not shown next to sourced plans');
  assertPriceTruthful(out, tool);
});

test('tool_price: price_checked alone gives source and date', async () => {
  const out = await toolPrice(data, { name: 'Gemini' });
  assert.equal(out.verified, true);
  assert.equal(out.plans.length, 0);
  assertPriceTruthful(out, fx('tools.json').find((t) => t.slug === 'gemini'));
});

test('tool_price: a price with no source says unverified and hides the placeholder vendor link', async () => {
  const out = await toolPrice(data, { name: 'ab tasty' });
  assert.equal(out.verified, false);
  assert.equal(out.vendor_url, null);
  assert.match(out.note, /^Unverified: no vendor source or check date/);
  // PRICE-ALL-1: the word comes before any price, in the note and in the price itself
  assert.ok(Object.keys(out).indexOf('note') < Object.keys(out).indexOf('price'), 'note comes before price');
  if (out.price) assert.match(out.price, /^Unverified: /);
  if (out.price_inr) assert.match(out.price_inr, /^Unverified: /);
  assertPriceTruthful(out, fx('tools.json').find((t) => t.slug === 'ab-tasty'));
});

test('tool_price (PRICE-ALL-1): a read price gives the plans, the page and the day', async () => {
  const out = await toolPrice(data, { name: 'Zoho CRM' }, { today: '2026-11-24' });
  const tool = fx('tools.json').find((t) => t.slug === 'zoho-crm');
  assert.equal(out.verified, true);
  assert.equal(out.stale, false);
  assert.equal(out.source_url, tool.price_checked.source_url);
  assert.equal(out.checked_at, '2026-11-24');
  assert.match(out.note, /^Read on the vendor's page https:\/\/www\.zoho\.com\/crm\/zohocrm-pricing\.html on 2026-11-24\.$/);
  assert.deepEqual(out.plans.map((p) => p.price), ['₹0', '₹800']);
  out.plans.forEach((p) => { assert.equal(p.source_url, tool.price_checked.source_url); assert.equal(p.checked_at, '2026-11-24'); });
  assert.match(out.price, /Standard: ₹800 a user a month/);
  assert.match(out.tax, /GST/);
  assert.equal(out.price_inr, undefined, 'the old unsourced rupee field is not shown next to a read price');
  assertPriceTruthful(out, tool);
});

test('tool_price (PRICE-ALL-1): a price read more than 45 days ago says so', async () => {
  const out = await toolPrice(data, { name: 'pipedrive' }, { today: '2026-11-24' });
  assert.equal(out.verified, true);
  assert.equal(out.stale, true);
  assert.match(out.note, /more than 45 days ago \(84 days\)/);
  const fresh = await toolPrice(data, { name: 'pipedrive' }, { today: '2026-10-16' });
  assert.equal(fresh.stale, false, 'day 45 is not stale yet');
});

test('tool_price (PRICE-ALL-1): "could not read" is unverified and names the page and day tried', async () => {
  const out = await toolPrice(data, { name: 'user interviews' }, { today: '2026-11-24' });
  assert.equal(out.verified, false);
  assert.match(out.note, /^Unverified: we could not read a price on https:\/\/www\.userinterviews\.com\/pricing on 2026-11-24/);
  assert.equal(out.tried_at, '2026-11-24');
  assert.match(out.price, /^Unverified: from \$45/);
  assertPriceTruthful(out, fx('tools.json').find((t) => t.slug === 'user-interviews'));
});

test('tool_price: unknown names and ambiguous names are not guessed', async () => {
  assert.equal((await toolPrice(data, { name: 'nonexistent tool' })).found, false);
  const amb = await toolPrice(data, { name: 'firebase an' });
  assert.equal(amb.found, true); // one match
  const many = await toolPrice(data, { name: 'fire' });
  assert.equal(many.found, false);
  assert.ok(many.candidates.length >= 2);
  assert.equal(many.plans, undefined);
});

test('NEGATIVE CONTROL: a price with an invented date is caught', async () => {
  const tool = fx('tools.json').find((t) => t.slug === 'cursor');
  const out = await toolPrice(data, { name: 'cursor' });
  assertPriceTruthful(out, tool);
  assert.throws(() => assertPriceTruthful({ ...out, checked_at: '2031-01-01' }, tool), /is not recorded/);
  assert.throws(() => assertPriceTruthful({ ...out, verified: false }, tool), /strictEqual|Expected/);
});

test('numbers_lookup: each figure keeps its value, source link and date', async () => {
  const metrics = fx('numbers.json').metrics;
  const r = await numbersLookup(data, { query: 'upi' });
  assert.ok(r.count >= 2, 'expected the two UPI figures');
  r.results.forEach((x) => assertNumberTruthful(x, metrics));
  const w = await numbersLookup(data, { query: 'population', region: 'world' });
  assert.ok(w.results.length && w.results.every((x) => x.region === 'world'));
  assert.equal(r.numbers_page, `${SITE}/numbers/`);
});

test('numbers_lookup: nothing matching returns nothing, bad input is refused', async () => {
  assert.equal((await numbersLookup(data, { query: 'qqqzzzxxx' })).count, 0);
  await assert.rejects(numbersLookup(data, { query: ' ' }), /query is empty/);
  await assert.rejects(numbersLookup(data, { query: 'upi', region: 'mars' }), /region must be one of/);
});

test('NEGATIVE CONTROL: a figure with a changed value or a missing date is caught', async () => {
  const metrics = fx('numbers.json').metrics;
  const good = (await numbersLookup(data, { query: 'upi' })).results[0];
  assertNumberTruthful(good, metrics);
  assert.throws(() => assertNumberTruthful({ ...good, value: '999B' }, metrics), /value for .* differs/);
  assert.throws(() => assertNumberTruthful({ ...good, id: 'made-up' }, metrics), /not in numbers.json/);
  assert.throws(() => assertNumberTruthful({ ...good, as_of: null }, metrics), /differs|must carry/);
});

test('data: files are cached, only GET is used', async () => {
  const s = await startFixtureServer();
  const d = createData({ base: s.base });
  try {
    await searchProductgrowth(d, { query: 'razorpay' });
    await searchProductgrowth(d, { query: 'razorpay pricing' });
    await toolPrice(d, { name: 'cursor' });
    await toolPrice(d, { name: 'gemini' });
    await numbersLookup(d, { query: 'upi' });
    await numbersLookup(d, { query: 'population' });
    assert.deepEqual(s.hits, ['GET /search/all.json', 'GET /tools.json', 'GET /numbers/data/numbers.json']);
  } finally { await s.close(); }
});

test('data: a failing site gives a readable error', async () => {
  const s = await startFixtureServer();
  const d = createData({ base: s.base });
  try { await assert.rejects(d.searchIndex('numbers'), /answered 404/); } finally { await s.close(); }
});
