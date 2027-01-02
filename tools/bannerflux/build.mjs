// SPDX-License-Identifier: GPL-3.0-only
// Edit the package metadata in repo.json. Rebuild only Banner Flux with
// node tools/bannerflux/build.mjs, then node --test test/bannerflux.test.mjs.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import vm from 'node:vm';

const file = new URL('../../repo.json', import.meta.url);
const feed = JSON.parse(readFileSync(file, 'utf8'));
const matches = feed.packages.filter(p => p.id === 'io.github.strezzy.bannerflux');
assert.equal(matches.length, 1);
const pkg = matches[0];
const script = readFileSync(new URL('BannerFlux.js', import.meta.url), 'utf8');
const icon = readFileSync(new URL('icon.png', import.meta.url));
assert.equal(icon.toString('hex',0,8),'89504e470d0a1a0a','Expected a PNG icon');
assert.equal(icon.readUInt32BE(16),icon.readUInt32BE(20),'Icon must be square');
const iconData = icon.toString('base64');
assert(script.startsWith('// Banner Flux ' + pkg.version + ' '), 'Version mismatch');
assert(Buffer.byteLength(script) < 196608, 'Script too large');
new vm.Script(script, {filename:'BannerFlux.js'});
if (process.argv.includes('--check')) {
  assert(pkg.script === script, 'Run node tools/bannerflux/build.mjs');
  assert(pkg.iconData === iconData, 'Rebuild Banner Flux to update its icon');
} else {
  pkg.script = script;
  pkg.iconData = iconData;
  writeFileSync(file, JSON.stringify(feed, null, 1));
}
console.log('Banner Flux ' + pkg.version + ' · ' + Buffer.byteLength(script) + ' bytes');
