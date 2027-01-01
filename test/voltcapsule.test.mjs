// SPDX-License-Identifier: GPL-3.0-only
// Deterministic JinSB fixture. Models the view hierarchy and JS callbacks only.
import vm from 'node:vm';

export function mock({model = 'iPhone18,1', prefs = {}} = {}) {
  const writes = [], scans = [], logs = [], gone = [], hooks = new Map(), timers = new Map();
  const state = {charge: 0.76, charging: 0, saver: false, wifi: 3, cell: 4, available: true};
  let serial = 0, now = 100000, change, switched, enabled = true;
  const js = sel => sel.replaceAll(':', '_');
  const named = c => typeof c === 'string' ? c : c?.name;
  const bridge = {
    respondsToSelector_(sel) { return typeof this[js(sel)] === 'function'; },
    call(sel, ...args) { return this[js(sel)](...args); },
    isEqual_(other) { return other === this; }
  };
  class Node {
    constructor(name, frame = [0,0,0,0]) {
      this.name = name;
      this.id = ++serial;
      this.props = {frame: Array.from(frame), hidden: false, alpha: 1, opacity: 1, tag: 0};
      this.children = [];
      this.parent = null;
    }
    hash() { return this.id; }
    toString() { return '<' + this.name + ': ' + this.id + '>'; }
    description() { return String(this); }
    class() { return cls(this.name); }
    isKindOfClass_(c) {
      return [this.name, 'UIView', this.name === 'STUIStatusBarBatteryView' && '_UIBatteryView'].includes(named(c));
    }
    write(key, value) {
      this.props[key] = value;
      writes.push({view: this, key, value});
    }
    initWithFrame_(r) { this.setFrame_(r); return this; }
    init() { return this; }
    isHidden() { return this.props.hidden; }
    layer() { return this.backing ??= new Node('CALayer'); }
    superview() { return this.parent; }
    subviews() { return this.children.slice(); }
    window() { return this.name === 'UIWindow' ? this : this.parent?.window() ?? null; }
    addSubview_(v) {
      v.removeFromSuperview();
      v.parent = this;
      this.children.push(v);
      writes.push({view: this, key: 'addSubview', value: v});
    }
    removeFromSuperview() {
      if (!this.parent) return;
      this.parent.children.splice(this.parent.children.indexOf(this), 1);
      this.parent = null;
      writes.push({view: this, key: 'removeFromSuperview'});
    }
    isDescendantOfView_(v) { return v === this || !!this.parent?.isDescendantOfView_(v); }
    viewWithTag_(tag) { return walk(this).find(v => v.tag() === tag) ?? null; }
    bounds() { return [0,0,...this.frame().slice(2)]; }
    setBounds_(b) {
      const [x,y] = this.center(), [,,w,h] = b;
      this.setFrame_([x-w/2,y-h/2,w,h]);
    }
    center() { const [x,y,w,h] = this.frame(); return [x+w/2,y+h/2]; }
    setCenter_([x,y]) {
      const [,,w,h] = this.frame();
      this.setFrame_([x-w/2,y-h/2,w,h]);
    }
    convertRect_toView_([x,y,w,h], to) {
      for (let v = this; v; v = v.parent) { x += v.frame()[0]; y += v.frame()[1]; }
      for (let v = to; v; v = v.parent) { x -= v.frame()[0]; y -= v.frame()[1]; }
      return [x,y,w,h];
    }
    convertPoint_toView_(p, to) { return this.convertRect_toView_([...p,0,0], to).slice(0,2); }
  }
  Object.assign(Node.prototype, bridge);
  for (const key of ('frame hidden alpha opacity tag cornerRadius masksToBounds clipsToBounds userInteractionEnabled ' +
    'font text textColor textAlignment adjustsFontSizeToFitWidth minimumScaleFactor contentMode image ' +
    'backgroundColor tintColor transform opaque accessibilityLabel accessibilityElementsHidden isAccessibilityElement ' +
    'autoresizingMask borderWidth borderColor').split(' ')) {
    Node.prototype[key] = function() { return this.props[key]; };
    Node.prototype['set' + key[0].toUpperCase() + key.slice(1) + '_'] = function(value) {
      this.write(key, Array.isArray(value) ? Array.from(value) : value);
    };
  }
  function make(name, frame, parent) {
    const v = new Node(name, frame);
    parent?.addSubview_(v);
    return v;
  }
  function walk(v) { return [v, ...v.children.flatMap(walk)]; }
  const win = make('UIWindow', [0,0,402,874]);
  const bar = make('STUIStatusBar', [0,0,402,59], win);
  const foreground = make('STUIStatusBarForegroundView', bar.bounds(), bar);
  const group = make('STUIStatusBarRegion', [294,21,90,20], foreground);
  const cell = make('STUIStatusBarCellularSignalView', [0,2,19,16], group);
  const wifi = make('STUIStatusBarWifiSignalView', [26,2,18,16], group);
  const battery = make('STUIStatusBarBatteryView', [55,4,26,12], group);
  const entry = key => ({...bridge, isEnabled: () => state[key] >= 0, displayValue: () => state[key]});
  const power = {...bridge, state: () => state.charging, saverModeActive: () => state.saver};
  const data = {...bridge, wifiEntry: () => entry('wifi'), cellularEntry: () => entry('cell'),
    mainBatteryEntry: () => power};
  const status = () => state.available ? data : null;
  Object.assign(bar, {foregroundView: () => foreground, currentData: status, currentAggregatedData: status});
  Object.assign(battery, {chargePercent: () => state.charge, chargingState: power.state, saverModeActive: power.saverModeActive});
  cell.numberOfActiveBars = () => state.cell;
  wifi.numberOfActiveBars = () => state.wifi;
  writes.length = 0;

  const symbol = (name, value) => ({...bridge, name, value, imageWithRenderingMode_() { return this; }});
  const transactions = [];
  const classes = {
    CATransaction: {begin: () => transactions.push('begin'), commit: () => transactions.push('commit'),
      setDisableActions_: flag => transactions.push(flag)},
    UIColor: {colorWithRed_green_blue_alpha_: (...rgba) => rgba, clearColor: () => [0,0,0,0],
      whiteColor: () => [1,1,1,1], blackColor: () => [0,0,0,1]},
    UIFont: {boldSystemFontOfSize_: size => size, systemFontOfSize_: size => size,
      systemFontOfSize_weight_: size => size, monospacedDigitSystemFontOfSize_weight_: size => size},
    UIImage: {systemImageNamed_: symbol, systemImageNamed_variableValue_configuration_: symbol}
  };
  const cache = new Map();
  function cls(name) {
    if (!cache.has(name)) cache.set(name, {...bridge, name, alloc: () => make(name), new: () => make(name),
      instancesRespondToSelector_: () => true, ...classes[name]});
    return cache.get(name);
  }
  function views(name) {
    scans.push(name);
    return walk(win).filter(v => v.isKindOfClass_(name));
  }
  function schedule(seconds, fn, repeat = false) {
    const id = ++serial, ms = Math.max(1, Math.round(seconds * 1000));
    timers.set(id, {at: now + ms, fn, ms, repeat});
    return () => timers.delete(id);
  }
  function tick(ms) {
    const end = now + ms;
    for (let n = 0; ; n++) {
      const [id, job] = [...timers].sort((a,b) => a[1].at - b[1].at)[0] || [];
      if (!job || job.at > end) break;
      if (n > 10000) throw Error('Runaway timer');
      now = job.at;
      if (job.repeat) job.at += job.ms;
      else timers.delete(id);
      job.fn();
    }
    now = end;
  }
  const api = {
    cls, views, device: {model, width: 402, height: 874, scale: 3, duo: false},
    hook(name, sel, fn) { hooks.set(name + '.' + sel, fn); return true; },
    after: schedule, every: (s, fn) => schedule(s, fn, true),
    Date: class extends Date { static now() { return now; } },
    pref: k => prefs[k], onPrefs: fn => { change = fn; }, onSwitch: fn => { switched = fn; },
    log: (...args) => logs.push(args.join(' ')), whenGone: (...args) => gone.push(args)
  };
  return {
    win, bar, foreground, group, cell, wifi, battery, state, writes, scans, logs, hooks, timers, gone, transactions,
    api, make, views, tick, walk: (v = win) => walk(v),
    run(source) { vm.runInNewContext(source, api, {timeout: 1500}); },
    setPrefs(patch) { Object.assign(prefs, patch); if (enabled) change?.(); },
    toggle(on) { enabled = on; switched?.(on); },
    fire(name, sel, v, ...args) {
      const fn = hooks.get(name + '.' + sel);
      if (!fn) throw Error('No hook for ' + name + '.' + sel);
      if (enabled) return fn(v, () => {}, ...args);
    },
    disconnect() { for (const [v, sel, arg] of gone) v.call(sel, arg); }
  };
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const feed = JSON.parse(fs.readFileSync(new URL('../repo.json',import.meta.url),'utf8'));
const json = feed.packages.find(p=>p.id==='io.github.strezzy.voltcapsule');
assert.ok(json,'Expected Volt Capsule in repo.json');
const js = json.script;
const defaults = Object.fromEntries(json.prefs.filter(p=>p.key).map(p=>[p.key,p.default]));
const boot = (prefs={}, model, prep=()=>{}) => {
  const m=mock({model,prefs:{...defaults,...prefs}});
  prep(m);
  m.run(js);
  return m;
};
const panels = m=>m.walk().filter(v=>v.tag()===73812041);
const panel = m=>{const all=panels(m);assert.equal(all.length,1);return all[0];};
const origin = m=>{const v=panel(m);return v.convertRect_toView_(v.bounds(),m.bar)[0];};
const event = m=>m.fire('STUIStatusBar','updateWithData:',m.bar,m.bar.currentData());
const layout = m=>m.fire('STUIStatusBar','layoutSubviews',m.bar);
const stock = m=>[m.battery,m.cell,m.wifi];
const hidden = m=>stock(m).map(v=>!!v.isHidden());
const displayed = m=>m.walk(panel(m)).filter(v=>!v.isHidden() && v.name==='UILabel').map(v=>v.text());
test('model offset adds 20 only for iPhone 17 Pro and preserves manual zero',()=>{
  const other=boot({},'iPhone18,2'), pro=boot();
  assert.equal(origin(pro)-origin(other),20);
  assert.equal(origin(boot({},'iPhone19,2')),origin(other));
  pro.setPrefs({auto:false,offsetX:0});
  assert.equal(origin(pro),origin(other));
  pro.setPrefs({offsetX:-18});
  assert.equal(origin(pro),origin(other)-18);
  pro.setPrefs({offsetX:40});
  assert.ok(origin(pro)+62<=402-18);
  pro.setPrefs({auto:true});
  assert.equal(origin(pro),320);
});
test('mounts before hiding and restores before removing',()=>{
  const m=boot(), u=panel(m);
  const hide=m.writes.findIndex(w=>w.view===m.battery && w.key==='hidden' && w.value);
  const mount=m.writes.findIndex(w=>w.key==='addSubview' && w.value===u);
  assert.ok(mount>=0 && mount<hide);
  assert.deepEqual(hidden(m),[true,true,true]);
  m.writes.length=0;
  m.toggle(false);
  assert.deepEqual(hidden(m),[false,false,false]);
  assert.equal(panels(m).length,0);
  assert.equal(m.timers.size,0);
  assert.equal(m.writes.at(-1).key,'removeFromSuperview');
});
test('unchanged status and a layout storm do not recreate UI or rescan windows',()=>{
  const m=boot(), u=panel(m);
  m.writes.length=0;
  for (let i=0;i<300;i++) layout(m);
  assert.ok(m.timers.size<=2);
  m.tick(60_000);
  assert.deepEqual(m.scans,['STUIStatusBar']);
  assert.equal(m.writes.length,0);
  assert.equal(panel(m),u);
  assert.equal(m.timers.size,1);
});
test('temporary data outage keeps the same panel, including a system re-show',()=>{
  const m=boot(), root=panel(m);
  m.state.available=false;
  m.battery.setHidden_(false);
  layout(m);
  assert.ok(m.battery.isHidden());
  m.tick(1100);
  assert.equal(panel(m),root);
  assert.deepEqual(hidden(m),[true,true,true]);
  m.state.available=true;
  m.state.charge=0.39;
  m.tick(400);
  assert.equal(panel(m),root);
  assert.deepEqual(displayed(m),['39']);
  assert.deepEqual(hidden(m),[true,true,true]);
});
test('sustained invalid geometry restores native icons and later recovers',()=>{
  const m=boot(), frame=m.battery.frame();
  m.battery.setFrame_([0,0,0,0]);
  event(m);
  m.tick(2000);
  assert.equal(panels(m).length,0);
  assert.deepEqual(hidden(m),[false,false,false]);
  m.battery.setFrame_(frame);
  layout(m);
  assert.ok(panel(m));
});
test('invalid startup never hides stock or loops indefinitely',()=>{
  const m=boot({},undefined,x=>{x.state.available=false;});
  m.tick(3000);
  assert.equal(panels(m).length,0);
  assert.deepEqual(hidden(m),[false,false,false]);
  assert.equal(m.timers.size,1);
  m.state.available=true;
  event(m);
  assert.ok(panel(m));
});
test('battery, power and signal changes update existing elements',()=>{
  const m=boot(), u=panel(m);
  m.writes.length=0;
  m.state.charge=0.4;
  event(m);
  assert.deepEqual(m.writes.map(w=>w.key),['frame','text']);
  m.state.charging=1; m.state.charge=0;
  event(m);
  assert.deepEqual(displayed(m),['0','+']);
  m.state.charging=0; m.state.wifi=-1; m.state.cell=2;
  event(m);
  assert.deepEqual(displayed(m),['0','CELL']);
  const label=m.make('STUIStatusBarStringView',[25,2,22,15],m.group);
  label.setText_('5G UW');
  event(m);
  assert.deepEqual(displayed(m),['0','5G UW']);
  assert.equal(label.isHidden(),true);
  label.setText_('11:15'); event(m);
  assert.equal(label.isHidden(),false);
  assert.equal(panel(m),u);
});
test('all 48 display combinations mount one capsule and clean up',()=>{
  const choices=k=>json.prefs.find(p=>p.key===k).options;
  const m=boot();
  for (const theme of choices('theme')) for (const meter of choices('meter')) for (const percent of [true,false]) {
    m.setPrefs({theme,meter,percent});
    assert.equal(panel(m).window(),m.win);
    assert.equal(displayed(m).includes('76'),percent);
    assert.deepEqual(hidden(m),[true,true,true]);
  }
  m.toggle(false);
  assert.equal(m.walk().filter(v=>v.name==='UILabel').length,0);
});
test('never unhides a prehidden view or suppresses an unrelated battery',()=>{
  const m=boot({},undefined,x=>x.wifi.setHidden_(true));
  const outside=m.make('_UIBatteryView',[10,100,31,16],m.win);
  m.fire('_UIBatteryView','didMoveToWindow',outside);
  assert.equal(outside.isHidden(),false);
  m.toggle(false);
  assert.deepEqual(hidden(m),[false,false,true]);
});
test('replacing the battery reuses the panel immediately',()=>{
  const m=boot(), old=m.battery, u=panel(m);
  const next=m.make(old.name,old.frame(),m.group);
  next.chargePercent=()=>0.87;
  old.removeFromSuperview();
  m.fire('_UIBatteryView','didMoveToWindow',old);
  m.fire('_UIBatteryView','didMoveToWindow',next);
  assert.equal(panel(m),u);
  assert.equal(old.isHidden(),false);
  assert.equal(next.isHidden(),true);
  assert.deepEqual(displayed(m),['87']);
  m.tick(2000);
  assert.equal(panel(m),u);
});
test('disable cancels pending recovery and respects settings changed while off',()=>{
  const m=boot();
  m.state.available=false;
  event(m);
  m.toggle(false);
  m.setPrefs({auto:false,offsetX:0});
  m.state.available=true;
  m.tick(30000);
  assert.equal(panels(m).length,0);
  assert.equal(m.timers.size,0);
  m.toggle(true);
  assert.equal(origin(m),300);
  m.disconnect();
  assert.deepEqual(hidden(m),[false,false,false]);
  assert.equal(panels(m).length,0);
});
test('missing optional selectors, unavailable symbol, and absent status callback',()=>{
  const m=boot({},undefined,x=>{
    x.api.cls('UIImage').systemImageNamed_variableValue_configuration_=()=>null;
    x.bar.currentData=undefined;
    x.battery.chargingState=undefined;
    x.api.cls('STUIStatusBar').instancesRespondToSelector_=()=>false;
  });
  assert.deepEqual(displayed(m),['76','W3']);
  m.state.charge=1;
  m.tick(15100);
  assert.deepEqual(displayed(m),['100','W3']);
});
test('overlapping battery replacements during a data gap never expose stock',()=>{
  const m=boot(), first=m.battery, u=panel(m);
  m.state.available=false;
  const next=m.make(first.name,first.frame(),m.group);
  next.chargePercent=()=>0.55;
  m.fire('_UIBatteryView','didMoveToWindow',next);
  assert.ok(first.isHidden() && next.isHidden());
  first.removeFromSuperview();
  m.fire('_UIBatteryView','didMoveToWindow',first);
  m.tick(60);
  assert.ok(!first.isHidden() && next.isHidden());
  m.state.available=true;
  event(m);
  next.setHidden_(false);
  layout(m);
  assert.equal(next.isHidden(),true);
  assert.equal(panel(m),u);
  assert.deepEqual(displayed(m),['55']);
  m.toggle(false);
  assert.equal(next.isHidden(),false);
});
test('new battery is hidden in the same callback while both batteries exist',()=>{
  const m=boot(), first=m.battery;
  const replacement=m.make(first.name,first.frame(),m.group);
  replacement.chargePercent=()=>0.64;
  m.fire('_UIBatteryView','didMoveToWindow',replacement);
  assert.ok(first.isHidden() && replacement.isHidden());
  assert.deepEqual(displayed(m),['64']);
  m.toggle(false);
  assert.ok(!first.isHidden() && !replacement.isHidden());
});
test('late network label picked up on layout when Wi-Fi disappears',()=>{
  const m=boot();
  m.tick(160);
  m.wifi.removeFromSuperview();
  m.state.wifi=-1;
  const label=m.make('STUIStatusBarStringView',[23,2,22,15],m.group);
  label.setText_('LTE');
  layout(m);
  assert.equal(label.isHidden(),true);
  assert.deepEqual(displayed(m),['76','LTE']);
});
test('moving or resizing the capsule only changes its geometry',()=>{
  const m=boot(), u=panel(m), cleanup=m.gone.length;
  for (let i=-40;i<=40;i++) m.setPrefs({auto:false,offsetX:i,scale:100+i%30});
  assert.equal(panel(m),u);
  assert.equal(m.gone.length,cleanup);
  m.setPrefs({track:false});
  assert.equal(panel(m).superview(),m.bar);
  m.setPrefs({track:true});
  assert.equal(panel(m).superview(),m.group);
});
test('detached bar is removed and ownership released',()=>{
  const m=boot();
  m.bar.removeFromSuperview();
  m.fire('_UIBatteryView','didMoveToWindow',m.battery);
  m.tick(100);
  assert.deepEqual(hidden(m),[false,false,false]);
  assert.equal(m.walk(m.bar).some(v=>v.tag()===73812041),false);
});
test('unsupported or failed creation never leaves a hidden battery',()=>{
  const m=boot({},undefined,x=>{x.api.cls('UIView').alloc=()=>null;});
  m.tick(8000);
  assert.equal(panels(m).length,0);
  assert.deepEqual(hidden(m),[false,false,false]);
  assert.equal(m.timers.size,1);
});
test('bursts of data notifications have a bounded trailing refresh',()=>{
  const m=boot();
  m.writes.length=0;
  for(let i=1;i<=100;i++){m.state.charge=i/100;event(m);}
  assert.ok(m.writes.filter(w=>w.key==='text').length<10);
  assert.ok(m.timers.size<=2);
  m.tick(200);
  assert.deepEqual(displayed(m),['100']);
  assert.equal(m.timers.size,1);
});
