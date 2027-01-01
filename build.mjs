// SPDX-License-Identifier: GPL-3.0-only
// Build an inline jinsb source from the editable packages. Requires Node 18+.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import vm from "node:vm";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const file = path => readFileSync(path, "utf8");
const json = path => JSON.parse(file(path));
const putIcon = (entry, location) => {
  if (existsSync(location)) entry.iconData = readFileSync(location).toString("base64");
};
const source = json("source.json");
const output = { name: source.name, description: source.description, packages: [] };
putIcon(output, "icon.png");
const license = file("LICENSE").trimEnd();
assert(!license.includes("*/"));
for (const folder of readdirSync("tweaks").sort()) {
  const base = "tweaks/" + folder + "/";
  if (!existsSync(base + "package.json")) continue;
  const cfg = json(base + "package.json");
  assert(/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(cfg.id));
  assert(!output.packages.some(previous => previous.id === cfg.id), "Duplicate package ID");
  assert(cfg.name && typeof cfg.version === "string" && cfg.version.length);
  const entry = {};
  for (const k of ["id", "name", "version", "author", "description", "section", "only", "app"]) {
    if (k in cfg) entry[k] = cfg[k];
  }
  entry.prefs = cfg.prefs || [];
  const keys = new Set();
  for (const p of entry.prefs) {
    assert(["switch", "slider", "note", "text", "choice"].includes(p.kind) && p.title);
    if (p.kind === "note") continue;
    assert(p.key && !keys.has(p.key), "Invalid or duplicate setting");
    keys.add(p.key);
    if (p.kind === "slider") assert(p.min <= p.default && p.default <= p.max && p.step > 0);
  }
  // Keep the complete license with the unminified code even for a one-file download.
  const js = file(base + "tweak.js");
  assert(js.includes("SPDX-License-Identifier: GPL-3.0-only"));
  entry.script = js + "\n/*\n" + license + "\n*/\n";
  new vm.Script(entry.script, { filename: base + "tweak.js" });
  putIcon(entry, base + "icon.png");
  assert(Buffer.byteLength(JSON.stringify(entry)) < 2 * 1024 * 1024);
  output.packages.push(entry);
}
assert(output.name && output.packages.length > 0);
const generated = JSON.stringify(output, null, 1);
assert(Buffer.byteLength(generated) < 8 * 1024 * 1024);
if (process.argv.includes("--check")) {
  assert(file("repo.json") === generated, "Stale repo.json. Run node build.mjs");
} else {
  writeFileSync("repo.json", generated);
}
console.log(output.name + " · " + output.packages.length + " package(s) · " + Buffer.byteLength(generated) + " bytes");
