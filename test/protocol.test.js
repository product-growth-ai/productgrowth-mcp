'use strict';
// Starts the real server over stdio and talks to it like Claude Desktop would.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
const { startFixtureServer, fx, assertResultsInIndex } = require('./helpers');

let srv, client;
test.before(async () => {
  srv = await startFixtureServer();
  client = new Client({ name: 'test', version: '0' });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [path.join(__dirname, '..', 'bin', 'productgrowth-mcp.js')],
    env: { PATH: process.env.PATH, KRIYA_MCP_BASE: srv.base },
  }));
});
test.after(async () => { await client.close(); await srv.close(); });

const text = (r) => JSON.parse(r.content[0].text);

test('exactly four tools, all marked read-only', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ['numbers_lookup', 'search_productgrowth', 'today_brief', 'tool_price']);
  for (const t of tools) {
    assert.equal(t.annotations.readOnlyHint, true, `${t.name} must be read-only`);
    assert.equal(t.annotations.destructiveHint, false);
  }
});

test('today_brief over the wire', async () => {
  const b = text(await client.callTool({ name: 'today_brief', arguments: {} }));
  assert.equal(b.date, fx('news-data.json').date);
  assert.ok(b.stories.length >= 1);
});

test('search_productgrowth over the wire: results are in the index', async () => {
  const r = text(await client.callTool({ name: 'search_productgrowth', arguments: { query: 'razorpay pricing', limit: 5 } }));
  assert.ok(r.count > 0);
  assertResultsInIndex(r.results, fx('search-all.json').items);
});

test('tool_price over the wire, and errors come back as errors', async () => {
  const p = text(await client.callTool({ name: 'tool_price', arguments: { name: 'cursor' } }));
  assert.equal(p.verified, true);
  const bad = await client.callTool({ name: 'search_productgrowth', arguments: { query: 'x', section: 'nope' } });
  assert.equal(bad.isError, true);
});

test('numbers_lookup over the wire', async () => {
  const r = text(await client.callTool({ name: 'numbers_lookup', arguments: { query: 'upi transactions' } }));
  assert.ok(r.count > 0);
  assert.ok(r.results[0].source_url && r.results[0].as_of);
});

test('only GET requests reached the site', () => {
  assert.ok(srv.hits.length > 0);
  assert.ok(srv.hits.every((h) => h.startsWith('GET ')), srv.hits.join(', '));
});
