'use strict';
// The promise in the README: no login, no database, no model calls, no writes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const FORBIDDEN = [
  [/\bmethod\s*:\s*['"`](?!GET['"`])/i, 'a request method other than GET'],
  [/supabase|anthropic|openai|sarvam|elevenlabs|razorpay/i, 'a service this server must not talk to'],
  [/api[_-]?key|authorization|bearer|cookie|password|secret/i, 'a credential'],
  [/require\(\s*['"](?:node:)?(?:fs|child_process|net|dgram)['"]\s*\)/, 'file, process or raw network access'],
  [/process\.env\.(?!KRIYA_MCP_BASE\b)/, 'an environment variable other than KRIYA_MCP_BASE'],
];

function scan(source) {
  const code = source.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  return FORBIDDEN.filter(([re]) => re.test(code)).map(([, why]) => why);
}

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(path.join(dir, d.name)) : [path.join(dir, d.name)]));
}

test('src/ and bin/ hold none of the forbidden things', () => {
  const root = path.join(__dirname, '..');
  const found = [...files(path.join(root, 'src')), ...files(path.join(root, 'bin'))]
    .flatMap((f) => scan(fs.readFileSync(f, 'utf8')).map((why) => `${path.relative(root, f)}: ${why}`));
  assert.deepEqual(found, []);
});

test('NEGATIVE CONTROL: the scan does catch a write, a key and a database call', () => {
  assert.ok(scan("fetch(u, { method: 'POST' })").length);
  assert.ok(scan("const k = process.env.ANTHROPIC_API_KEY").length >= 2);
  assert.ok(scan("require('@supabase/supabase-js')").length);
  assert.ok(scan("require('fs').writeFileSync('x','y')").length);
  assert.deepEqual(scan("fetch(u, { method: 'GET' }) // POST would be wrong"), []);
});
