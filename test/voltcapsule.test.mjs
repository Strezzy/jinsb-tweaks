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
  assert.deepEqual(m.scans,['STUIStatusBar','_UIStatusBar']);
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
// Extra panel tests
// A pull-down can introduce a second status bar, with its own data availability.
function pullDown(m, ready=true) {
  const bar=m.make('STUIStatusBar',m.bar.frame(),m.win);
  const foreground=m.make(m.foreground.name,bar.bounds(),bar);
  const group=m.make(m.group.name,m.group.frame(),foreground);
  const cell=m.make(m.cell.name,m.cell.frame(),group);
  const battery=m.make(m.battery.name,m.battery.frame(),group);
  const label=m.make('STUIStatusBarStringView',[24,2,25,15],group);
  label.setText_('LTE');
  const x={bar,foreground,group,cell,battery,label,ready};
  const data=()=>x.ready?m.bar.currentData():null;
  Object.assign(bar,{foregroundView:()=>foreground,currentData:data,currentAggregatedData:data});
  Object.assign(battery,{chargePercent:()=>m.state.charge,chargingState:()=>0,saverModeActive:()=>false});
  cell.numberOfActiveBars=()=>m.state.cell;
  x.layout=()=>m.fire('STUIStatusBar','layoutSubviews',bar);
  x.update=()=>m.fire('STUIStatusBar','updateWithData:',bar,data());
  x.moved=()=>m.fire('_UIBatteryView','didMoveToWindow',battery);
  x.close=()=>{bar.removeFromSuperview();x.moved();};
  x.root=()=>bar.viewWithTag_(73812041);
  x.moved();
  return x;
}
const onMobile=m=>{m.state.wifi=-1;m.wifi.removeFromSuperview();};
test('a pull-down bar with missing data uses a recent reading on the first frame',()=>{
  const m=boot({},undefined,onMobile);
  const x=pullDown(m,false);
  assert.ok(x.root() && !x.root().isHidden(),'incoming bar should show a replacement on attach');
  assert.ok(x.battery.isHidden() && x.label.isHidden());
  for(let i=0;i<50;i++) {
    x.layout(); m.tick(16);
    assert.ok(x.battery.isHidden() && x.label.isHidden());
  }
  x.ready=true; m.state.charge=0.52; x.update(); m.tick(125);
  assert.ok(m.walk(x.root()).some(v=>v.text()==='52' && !v.isHidden()));
  x.close(); m.tick(300);
  assert.ok(!x.root() && !x.battery.isHidden() && !x.label.isHidden());
  assert.ok(m.bar.viewWithTag_(73812041) && m.battery.isHidden());
});
test('a native LTE label unhidden mid-swipe is suppressed in the same layout',()=>{
  const m=boot({},undefined,onMobile), x=pullDown(m);
  assert.ok(x.root() && x.battery.isHidden() && x.label.isHidden());
  m.tick(16);
  x.label.setHidden_(false);
  x.layout();
  assert.ok(x.label.isHidden(),'must not wait for a trailing timer to hide LTE');
  m.toggle(false);
  assert.ok(!m.battery.isHidden() && !x.battery.isHidden() && !x.label.isHidden());
});
test('a second radio label in a sibling transition group does not double up',()=>{
  const m=boot({},undefined,onMobile), x=pullDown(m);
  const sibling=m.make(x.group.name,x.group.frame(),x.foreground);
  const carrier=m.make('STUIStatusBarStringView',[15,22,90,16],x.foreground);
  carrier.setText_('Verizon');
  const duplicate=m.make(x.label.name,x.label.frame(),sibling);
  duplicate.setText_('LTE');
  if (m.hooks.has(duplicate.name+'.didMoveToWindow')) m.fire(duplicate.name,'didMoveToWindow',duplicate);
  m.tick(16); x.layout();
  assert.ok(duplicate.isHidden() && x.label.isHidden(),'suppress both native LTE labels on arrival');
  assert.ok(!carrier.isHidden(),'preserve left-hand carrier text');
  duplicate.setText_('11:59');
  x.update(); m.tick(125);
  assert.ok(!duplicate.isHidden(),'release reused labels');
  x.close(); m.tick(300);
  assert.ok(!x.root() && !x.label.isHidden() && !x.battery.isHidden());
});
test('a panel moving from zero geometry to a valid frame mounts on its first valid layout',()=>{
  const m=boot({},undefined,onMobile), x=pullDown(m);
  x.close(); m.tick(300);
  const frame=x.battery.frame();
  x.battery.setFrame_([0,0,0,0]);
  m.win.addSubview_(x.bar); x.moved(); m.tick(16);
  x.battery.setFrame_(frame); x.layout();
  assert.ok(x.root() && x.battery.isHidden());
});
test('a panel closed mid-transition cannot remount or affect the original on retry',()=>{
  const m=boot({},undefined,onMobile), x=pullDown(m,false);
  m.tick(16); x.layout(); x.close();
  x.ready=true;
  m.tick(2000);
  assert.ok(!x.root() && !x.label.isHidden() && !x.battery.isHidden());
  assert.ok(m.bar.viewWithTag_(73812041) && m.battery.isHidden());
  assert.equal(m.timers.size,1);
});
test('Control Center chooses one capsule as compact and expanded bars crossfade',()=>{
  const m=boot({},undefined,onMobile);
  const cc=m.make('CCUIStatusBar',[0,0,402,130],m.win);
  const c=pullDown(m), e=pullDown(m);
  let mix=.1;
  cc.expandedStatusBar=()=>e.bar;
  cc.compactTrailingAlpha=()=>1-mix;
  cc.expandedTrailingAlpha=()=>mix;
  const attach=x=>{
    cc.addSubview_(x.bar);
    m.fire('STUIStatusBar','didMoveToWindow',x.bar);
  };
  attach(c); attach(e);
  for(const a of [.1,.25,.5,.9,1,.65,.25,0]) {
    mix=a;
    m.fire('CCUIStatusBar','setExpandedTrailingAlpha:',cc,mix);
    c.layout(); e.layout(); m.tick(20);
    assert.equal(c.root().isHidden(),mix>=.5);
    assert.equal(e.root().isHidden(),mix<.5);
    assert.ok([c,e].every(x=>x.label.isHidden() && x.battery.isHidden()));
  }
  c.close();
  m.fire('STUIStatusBar','didMoveToWindow',c.bar);
  assert.ok(!e.root().isHidden());
  assert.ok(!c.battery.isHidden());
  assert.ok(!m.bar.viewWithTag_(73812041).isHidden());
  m.toggle(false);
  assert.ok(!e.label.isHidden() && !e.battery.isHidden());
});
test('small Control Center trailing region and alternate UIKit status bar class',()=>{
  const m=boot({},undefined,onMobile), cc=m.make('CCUIStatusBar',[0,0,402,100],m.win);
  const bar=m.make('_UIStatusBar',[290,10,100,38],cc);
  const b=m.make('_UIBatteryView',[65,10,26,13],bar);
  b.chargePercent=()=>0.64;
  bar.currentData=m.bar.currentData;
  m.fire('_UIStatusBar','didMoveToWindow',bar);
  assert.ok(b.isHidden() && bar.viewWithTag_(73812041));
  const label=m.make('_UIStatusBarStringView',[26,9,29,15],bar);
  label.setText_('5G\u202fUW');
  m.fire(label.name,'setText:',label,label.text());
  assert.ok(label.isHidden());
  assert.ok(m.walk(bar.viewWithTag_(73812041)).some(v=>v.text()==='5G UW'));
  label.setText_('Verizon');
  m.fire(label.name,'setText:',label,label.text());
  assert.ok(!label.isHidden());
});
test('percentage and network suppression is scoped and immediate after a visibility reset',()=>{
  const m=boot({},undefined,onMobile), x=pullDown(m);
  const pct=m.make(x.label.name,[24,2,24,15],x.group);
  pct.setText_('76 %');
  m.fire(pct.name,'didMoveToWindow',pct);
  assert.ok(pct.isHidden());
  for (const view of [x.label,x.battery,pct]) {
    view.setHidden_(false);
    m.fire(view.name,'setHidden:',view,false);
    assert.ok(view.isHidden());
  }
  for (const text of ['16:22','Verizon','Work','Focus','SOS']) {
    pct.setText_(text);
    m.fire(pct.name,'setText:',pct,text);
    assert.ok(!pct.isHidden());
  }
  const other=m.make(pct.name,[20,22,30,18],x.foreground);
  other.setText_('5G');
  m.fire(other.name,'didMoveToWindow',other);
  assert.ok(!other.isHidden());
});
test('incomplete pull-down never extends the life of a borrowed reading',()=>{
  const m=boot({},undefined,onMobile), x=pullDown(m,false);
  x.battery.chargePercent=()=>NaN;
  for(let i=0;i<75;i++){x.update();m.tick(16);}
  assert.ok(x.root() && x.battery.isHidden());
  m.tick(300);
  assert.equal(x.root(),null);
  assert.ok(!x.battery.isHidden() && !x.label.isHidden());
  assert.ok(m.battery.isHidden());
  x.ready=true; x.battery.chargePercent=()=>0.19;
  x.update();
  assert.ok(x.root() && x.battery.isHidden());
  assert.ok(m.walk(x.root()).some(v=>v.text()==='19'));
});
test('a previous session cannot seed an incoming panel after switch-off',()=>{
  const m=boot({},undefined,onMobile);
  m.toggle(false); m.state.available=false;
  m.toggle(true);
  const x=pullDown(m,false);
  assert.ok(!x.root() && !x.battery.isHidden());
});
test('overlapping native bars never draw two visible CELL captions, even after a cancelled pull',()=>{
  const m=boot({},undefined,onMobile), main=panel(m);
  const captions=()=>m.walk().filter(v=>{
    if(v.text()!=='CELL') return false;
    for(let a=v;a;a=a.superview()) if(a.isHidden())return false;
    return true;
  });
  for(let i=0;i<12;i++) {
    const x=pullDown(m);
    x.label.removeFromSuperview();
    x.update();
    assert.equal(captions().length,1);
    assert.ok(main.isHidden() && !x.root().isHidden());
    x.bar.setHidden_(true);
    m.fire('STUIStatusBar','setHidden:',x.bar,true);
    assert.ok(!main.isHidden());
    assert.equal(captions().length,1);
    x.bar.setHidden_(false);
    m.fire('STUIStatusBar','setHidden:',x.bar,false);
    assert.equal(captions().length,1);
    x.close();
    assert.ok(!main.isHidden());
    assert.equal(captions().length,1);
  }
  m.tick(2000);
  assert.equal(m.timers.size,1);
  assert.equal(m.scans.length,2);
});
test('distinct status bars that do not overlap stay visible',()=>{
  const m=boot({},undefined,onMobile), main=panel(m), x=pullDown(m);
  x.bar.setFrame_([0,82,402,59]);
  x.update();
  assert.ok(!x.root().isHidden() && !main.isHidden());
  x.bar.setFrame_([0,0,402,59]); x.update();
  assert.ok(!x.root().isHidden() && main.isHidden());
  x.close();
  assert.ok(!main.isHidden());
});
test('items attached while hidden get a capsule immediately when first revealed',()=>{
  const m=boot({},undefined,x=>{onMobile(x); x.battery.setHidden_(true);});
  assert.equal(panels(m).length,0);
  m.battery.setHidden_(false);
  m.fire(m.battery.name,'setHidden:',m.battery,false);
  assert.ok(panel(m) && m.battery.isHidden());
  const v=m.make('STUIStatusBarStringView',[25,2,24,16],m.group);
  v.setText_('CELL'); v.setHidden_(true);
  m.fire(v.name,'didMoveToWindow',v);
  v.setHidden_(false);
  m.fire(v.name,'setHidden:',v,false);
  assert.ok(v.isHidden());
  m.toggle(false);
  assert.ok(!v.isHidden());
});
