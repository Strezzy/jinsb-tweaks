// SPDX-License-Identifier: GPL-3.0-only
// node tools/slipstream/build.mjs [--check] updates just this inline package.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import vm from 'node:vm';

const path = file => new URL(file, import.meta.url);
const read = file => readFileSync(path(file), 'utf8');
const source = '../../repo.json';
const feed = JSON.parse(read(source));
const entry = JSON.parse(read('package.json'));
assert.equal(entry.id, 'io.github.strezzy.slipstream');
assert.equal(entry.name, 'Slipstream');
assert.equal(entry.section, 'Animations');
const keys = new Set();
for (const item of entry.prefs) {
  assert.ok(item.title);
  if (item.kind === 'note') continue;
  assert.ok(item.key && !keys.has(item.key));
  keys.add(item.key);
  if (item.kind === 'choice') assert.ok(item.options.includes(item.default));
  else assert.ok(item.kind === 'switch' && typeof item.default === 'boolean');
}
entry.script = read('Slipstream.js');
assert.ok(entry.script.startsWith('// Slipstream ' + entry.version + ' '));
assert.ok(Buffer.byteLength(entry.script) < 196608);
new vm.Script(entry.script, {filename: 'Slipstream.js'});
const icon = readFileSync(path('icon.png'));
assert.equal(icon.toString('hex', 0, 8), '89504e470d0a1a0a');
assert.equal(icon.readUInt32BE(16), icon.readUInt32BE(20));
entry.iconData = icon.toString('base64');

const matches = feed.packages.filter(p => p.id === entry.id);
assert.ok(matches.length < 2, 'Duplicate Slipstream package');
if (process.argv.includes('--check')) {
  assert.ok(matches.length && JSON.stringify(matches[0]) === JSON.stringify(entry),
    'Run node tools/slipstream/build.mjs to sync the package');
} else {
  if (matches.length) feed.packages[feed.packages.indexOf(matches[0])] = entry;
  else feed.packages.push(entry);
  const output = JSON.stringify(feed, null, 1);
  assert.ok(Buffer.byteLength(output) < 8 * 1024 * 1024);
  writeFileSync(path(source), output);
}
console.log(entry.name, entry.version, Buffer.byteLength(entry.script), 'bytes');
