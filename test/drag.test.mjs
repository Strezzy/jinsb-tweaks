// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const source = JSON.parse(readFileSync(new URL("../repo.json", import.meta.url), "utf8"));
const pkg = source.packages.find(p => p.id === "io.github.strezzy.dragcoefficient");
const names = ["zoomUpSettings", "iconZoomDownSettings", "homeScreenScaleSettings", "wallpaperScaleSettings"];
const dummy = members => ({
  ...members,
  respondsToSelector_: name => typeof members[name.replaceAll(":", "_")] === "function",
  call: name => members[name]()
});
const timing = (n, adjust = x => x) => {
  const state = { value: n, writes: 0 };
  return Object.assign(dummy({
    response: () => state.value,
    setResponse_: x => { state.writes++; state.value = adjust(x); },
    isEqual_: other => other.state === state
  }), { state });
};
function phone(options = {}) {
  const prefs = Object.fromEntries(pkg.prefs.filter(p => p.key).map(p => [p.key, p.default]));
  Object.assign(prefs, options.prefs);
  const springs = options.springs || [timing(0.4), timing(0.72), timing(0.48), timing(0.56)];
  const animations = dummy(Object.fromEntries(names.map((k, i) => [k, () => springs[i]])));
  const domain = dummy({rootSettings: () => dummy({ animationSettings: () => animations })});
  let notify, toggle, accesses = 0;
  const messages = [];
  vm.runInNewContext(pkg.script, {
    pref: k => prefs[k], onPrefs: fn => { notify = fn; }, onSwitch: fn => { toggle = fn; },
    log: s => messages.push(s), cls: key => {
      accesses++;
      return options.missing || key !== "SBAppSwitcherDomain" ? null : domain;
    }
  }, {timeout: 1000});
  return {
    messages, springs, toggle, accesses: () => accesses,
    change: fields => { Object.assign(prefs, fields); notify(); },
    at: n => { prefs.durationPercent = n; notify(); },
    values: () => springs.map(s => s?.state?.value)
  };
}
function near(actual, expected) {
  assert.equal(actual.length, expected.length);
  actual.forEach((x,i) => assert.ok(Math.abs(x-expected[i]) < 1e-6, x + " vs " + expected[i]));
}
const base = [0.4, 0.72, 0.48, 0.56];
test("package ships editable JavaScript with the GNU license and the expected slider", () => {
  assert.match(pkg.script, /GNU GENERAL PUBLIC LICENSE/);
  assert.equal(pkg.prefs.find(p=>p.key==="durationPercent").default, 100);
  assert.equal(pkg.version, "0.1.0");
  assert.equal(pkg.app, undefined);
});
test("first launch leaves all timing untouched", () => {
  const p = phone(); assert.equal(p.accesses(), 0); near(p.values(), base);
});
test("stored duration applies on initial load", () => {
  const p = phone({prefs:{durationPercent:75}});
  near(p.values(), base.map(n=>n*0.75));
});
test("every slider step uses the original value, including repeated settings", () => {
  const p = phone();
  for (let n = 5; n<=200; n+=5) {
    p.at(n); p.at(n); near(p.values(), base.map(x=>x*n/100));
  }
  p.at(100); near(p.values(), base);
});
test("preferences cannot reapply the effect while off", () => {
  const p = phone();
  p.at(75); p.toggle(false); p.at(50); near(p.values(), base);
  p.toggle(true); near(p.values(), base.map(x=>x*0.5));
  p.toggle(false); near(p.values(), base);
});
test("optional background timing restores independently", () => {
  const p = phone();
  p.at(50); p.change({syncHome:false});
  near(p.values(), [0.2,0.36,0.48,0.56]);
  p.at(200); p.change({syncHome:true}); near(p.values(), base.map(x=>2*x));
});
test("invalid preferences restore the original values", () => {
  const p = phone();
  for (const x of [-1,0,4,201,Infinity,NaN,"bad",undefined,null]) {
    p.at(75); p.at(x); near(p.values(), base);
  }
});
test("unavailable settings and read-only properties are skipped", () => {
  const missing = phone({missing:true}); missing.at(50);
  assert.match(missing.messages.at(-1), /unavailable/);
  const p = phone({springs:[timing(0.4), dummy({response:()=>0.6}), timing(0), timing(NaN)]});
  p.at(50); assert.equal(p.values()[0], 0.2); assert.equal(p.springs[2].state.writes,0);
  assert.equal(p.springs[3].state.writes,0);
  p.toggle(false); assert.equal(p.values()[0],0.4);
});
test("external edits survive later slider changes and disable", () => {
  const p = phone(); p.at(50); p.springs[0].state.value = 0.33;
  p.at(75); p.at(60); p.toggle(false); near(p.values(),[0.33,...base.slice(1)]);
});
test("aliased transition and background springs do not stack", () => {
  const s = timing(0.4);
  const p = phone({springs:[s, s, {...s}, timing(0.56)]});
  p.at(75); p.change({syncHome:false}); p.at(50); p.change({syncHome:true});
  near(p.values(),[0.2,0.2,0.2,0.28]);
  p.toggle(false); near(p.values(),[0.4,0.4,0.4,0.56]);
});
test("single precision readback does not accumulate drift", () => {
  const floats = base.map(n=>timing(Math.fround(n),Math.fround));
  const p = phone({springs:floats});
  for (let i = 0; i<20; i++) {p.at(35); p.at(95); p.at(65);}
  p.toggle(false); near(p.values(),base);
});
test("rejected, clamped and throwing writes are isolated", () => {
  const a = timing(0.4, x=>Math.max(x, 0.15));
  const b = timing(0.72, ()=>0.72);
  const c = timing(0.48, ()=>{throw Error("setter unavailable");});
  const d = timing(0.56);
  d.setResponse_ = x => { d.state.value=x; throw Error("after write"); };
  const p = phone({springs:[a,b,c,d]});
  p.at(10); near(p.values(), [0.15,0.72,0.48,0.056]);
  p.toggle(false); near(p.values(), base);
});
test("a temporary read failure can recover when explicitly reset again", () => {
  const p = phone();
  p.at(75);
  const saved = p.springs[0]; p.springs[0] = null;
  p.at(100); p.springs[0] = saved; p.toggle(false); near(p.values(),base);
});
