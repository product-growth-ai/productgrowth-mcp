'use strict';
// The four tools. Each takes the data object and returns plain JSON.
// Nothing is made up here: every link, price, source and date is copied from the
// public file it came from, and a missing source or date is said to be missing.

const { SITE } = require('./data');
const { rank, words } = require('./rank');

const SECTIONS = ['all', 'insights', 'numbers', 'prompts', 'resources', 'tools'];
const TYPE = { i: 'Article', t: 'Tool', c: 'Comparison', r: 'Resource', n: 'Numbers', p: 'Prompt', s: 'Shop', h: 'Section', g: 'Page' };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function todayBrief(data) {
  const j = await data.brief();
  if (!j || !DATE_RE.test(String(j.date || '')) || !Array.isArray(j.stories)) {
    throw new Error('No brief is published yet, or the brief file has an unexpected shape.');
  }
  const stories = j.stories.filter((s) => s && s.title).map((s, i) => ({
    n: i + 1,
    title: s.title,
    summary: s.summary || '',
    why_it_matters_for_builders: s.why_builders || '',
    industry: s.industry || '',
    source_name: s.source_name || '',
    source_url: s.source_url || '',
    page_url: s.slug ? `${SITE}/news/${j.date}/${s.slug}/` : null,
  }));
  return { date: j.date, subject: j.subject || '', edition_url: `${SITE}/news/${j.date}/`, story_count: stories.length, stories };
}

async function searchProductgrowth(data, { query, section = 'all', limit = 10 } = {}) {
  if (!SECTIONS.includes(section)) throw new Error(`section must be one of: ${SECTIONS.join(', ')}`);
  if (!words(query).length) throw new Error('query is empty. Give one or more words to look for.');
  const n = Math.min(25, Math.max(1, Math.floor(Number(limit)) || 10));
  const idx = await data.searchIndex(section);
  if (!idx || !Array.isArray(idx.items)) throw new Error('The search index has an unexpected shape.');
  const results = rank(idx.items.filter((it) => it && it.t && it.u), query, n).map((it) => ({
    title: it.t,
    url: SITE + it.u,
    type: TYPE[it.y] || 'Page',
    about: it.p || '',
  }));
  return { query, section, index_built: idx.built || null, count: results.length, results };
}

function shapePlans(plans) {
  return plans.filter((p) => p && p.name).map((p) => ({
    name: p.name, price: p.price || '', unit: p.unit || '', note: p.note || '',
    source_url: p.source_url || null, checked_at: p.checked_at || null,
  }));
}

// tools.json holds a bare google.com in external_url for entries nobody has filled in yet.
function realVendorUrl(u) {
  if (!u) return null;
  try {
    const h = new URL(u);
    if (h.hostname.replace(/^www\./, '') === 'google.com' && (h.pathname === '/' || h.pathname === '')) return null;
    return u;
  } catch (e) { return null; }
}

function findTool(list, name) {
  const q = String(name || '').trim().toLowerCase();
  if (!q) return { error: 'Give a tool: slug such as "zoho-crm", or name such as "Cursor".' };
  const slug = q.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const exact = list.filter((t) => t.slug === slug || String(t.name).toLowerCase() === q);
  if (exact.length === 1) return { tool: exact[0] };
  const pool = exact.length ? exact : list.filter((t) => {
    const nm = String(t.name).toLowerCase();
    return nm.startsWith(q) || nm.includes(q) || String(t.slug).startsWith(slug);
  });
  if (pool.length === 1) return { tool: pool[0] };
  if (!pool.length) return { none: true };
  return { candidates: pool.slice(0, 8).map((t) => t.name) };
}

const STALE_DAYS = 45;
const ageDays = (iso, today) => Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(iso + 'T00:00:00Z')) / 864e5);
const planLine = (p) => (p.price ? `${p.name}: ${p.price}${p.unit ? ' ' + p.unit : ''}` : `${p.name}: no price shown${p.unit ? ' (' + p.unit + ')' : ''}`);

// PRICE-ALL-1 (24 Nov 2026): the answer says whether the price is verified BEFORE it gives any price.
// Verified = a vendor page and the day it was read are on record (tools.json `sourced` plans, or `price_checked`).
// `price_checked.plans` is what that page showed on the day (scripts/build-price-block.js prints the same on the tool page).
// A price older than STALE_DAYS is still verified, but `stale` is true and the note says so.
// 0.2.0: `slug` works too, as on the hosted server (https://productgrowth.in/mcp), so one call fits both.
async function toolPrice(data, { name, slug } = {}, { today = new Date().toISOString().slice(0, 10) } = {}) {
  name = name || slug;
  const list = await data.tools();
  if (!Array.isArray(list)) throw new Error('tools.json has an unexpected shape.');
  const found = findTool(list, name);
  if (found.error) throw new Error(found.error);
  if (found.none) return { found: false, message: `No tool called "${name}" in the productgrowth.in directory.` };
  if (found.candidates) return { found: false, message: `"${name}" matches more than one tool. Ask again with the full name.`, candidates: found.candidates };

  const t = found.tool;
  const sourced = t.sourced && Array.isArray(t.sourced.plans) && t.sourced.plans.length ? t.sourced : null;
  const pc = t.price_checked && typeof t.price_checked === 'object' ? t.price_checked : null;
  const hasDate = (x) => x && /^https?:\/\//.test(x.source_url || '') && DATE_RE.test(x.checked_at || '');
  const read = !sourced && hasDate(pc) && Array.isArray(pc.plans) && pc.plans.length ? pc : null;
  const out = {
    found: true,
    name: t.name,
    verified: false,
    note: '',
    source_url: null,
    checked_at: null,
    stale: false,
    page_url: t.url ? SITE + t.url : null,
    vendor_url: realVendorUrl(t.external_url),
    pricing_model: t.pricing_model || '',
    price: '',
    plans: [],
    india_notes: [],
  };
  if (sourced) {
    out.plans = shapePlans(sourced.plans);
    out.india_notes = Array.isArray(sourced.india_notes)
      ? sourced.india_notes.filter((x) => x && x.text).map((x) => ({ text: x.text, source_url: x.source_url || null, checked_at: x.checked_at || null }))
      : [];
    const dated = out.plans.filter((p) => p.checked_at && p.source_url);
    if (dated.length) {
      const latest = dated.slice().sort((a, b) => b.checked_at.localeCompare(a.checked_at))[0];
      out.verified = true; out.source_url = latest.source_url; out.checked_at = latest.checked_at;
    }
    out.price = t.pricing_display || '';
  } else if (read) {
    out.verified = true; out.source_url = read.source_url; out.checked_at = read.checked_at;
    out.plans = shapePlans(read.plans.map((p) => ({ ...p, source_url: read.source_url, checked_at: read.checked_at })));
    out.price = out.plans.map(planLine).join('; ');
    out.currency = read.currency || '';
    out.tax = read.tax || 'The vendor page does not say whether prices include GST or other tax.';
    out.free_plan = read.free_plan || 'The vendor page we read does not show a free plan.';
    if (read.note) out.vendor_note = read.note;
  } else if (hasDate(pc)) {
    out.verified = true; out.source_url = pc.source_url; out.checked_at = pc.checked_at;
    out.price = t.pricing_display || '';
  }
  if (out.verified) {
    const age = ageDays(out.checked_at, today);
    out.stale = age > STALE_DAYS;
    out.note = `Read on the vendor's page ${out.source_url} on ${out.checked_at}.`
      + (out.stale ? ` That is more than ${STALE_DAYS} days ago (${age} days); prices may have changed, so check the vendor page.` : '');
  } else {
    const tried = pc && pc.could_not_read ? pc : null;
    out.note = tried
      ? `Unverified: we could not read a price on ${tried.source_url} on ${tried.tried_at || '?'} (${tried.could_not_read}). The price below is older, has no vendor source, and may be wrong.`
      : 'Unverified: no vendor source or check date is recorded for this price. Treat it as unverified and check the vendor page.'
        + (t.updated_at ? ` The directory entry was last updated ${t.updated_at}.` : '');
    if (tried) { out.tried_url = tried.source_url; out.tried_at = tried.tried_at || null; }
    out.price = t.pricing_display ? 'Unverified: ' + t.pricing_display : '';
    // pricing_inr is an older hand-written field with no source.
    out.price_inr = t.pricing_inr ? 'Unverified: ' + t.pricing_inr : '';
  }
  return out;
}

async function numbersLookup(data, { query, region = 'all', limit = 5 } = {}) {
  if (!['all', 'india', 'world'].includes(region)) throw new Error('region must be one of: all, india, world');
  if (!words(query).length) throw new Error('query is empty. Give one or more words, e.g. "upi transactions".');
  const n = Math.min(15, Math.max(1, Math.floor(Number(limit)) || 5));
  const file = await data.numbers();
  if (!file || !Array.isArray(file.metrics)) throw new Error('numbers.json has an unexpected shape.');
  const pool = file.metrics
    .filter((m) => m && m.id && m.label && (region === 'all' || m.region === region))
    .map((m) => ({ t: m.label, u: '/' + m.id, p: `${m.search || ''} ${m.unit || ''}`, m }));
  const results = rank(pool, query, n).map(({ m }) => ({
    id: m.id,
    label: m.label,
    value: m.value,
    unit: m.unit || '',
    region: m.region,
    trend: m.trend || '',
    definition: m.definition || '',
    source: m.source || '',
    source_url: m.sourceUrl || null,
    as_of: m.asOf || null,
    // 0.2.0: an internal work code in front of the note ("ABC-1: …") is not part of the fact; drop it.
    verified: m.verified ? String(m.verified).replace(/\b[A-Z][A-Z]+(?:-[A-Z]+)*-\d+[a-z]?\s*:\s*/g, '') : null,
    recheck_by: m.recheckBy || null,
    live: m.live === true,
  }));
  return {
    query, region, count: results.length, numbers_page: `${SITE}/numbers/`, results,
    note: results.some((r) => r.live)
      ? 'Entries with live:true are interpolated between releases; the source link has the published figure.'
      : '',
  };
}

module.exports = { todayBrief, searchProductgrowth, toolPrice, numbersLookup, SECTIONS, STALE_DAYS };
