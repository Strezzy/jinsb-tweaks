// SPDX-License-Identifier: GPL-3.0-only
// Deterministic JinSB fixture. Models the view hierarchy and JS callbacks only.
import vm from 'node:vm';

export function mock({model = 'iPhone18,1', prefs = {}} = {}) {
  const writes = [], scans = [], logs = [], gone = [], hooks = new Map(), timers = new Map();
  const stats={descriptions:0, timers:0};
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
      if (name.endsWith('Layer')) this.animations = new Map();
      this.children = [];
      this.parent = null;
    }
    hash() { return this.id; }
    toString() { stats.descriptions++; return '<' + this.name + ': ' + this.id + '>'; }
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
    initWithImage_(image) { this.setImage_(image); return this; }
    init() { return this; }
    isHidden() { return this.props.hidden; }
    layer() { return this.backing ??= new Node('CALayer'); }
    addMotionEffect_(effect) {
      (this.effects??=new Set()).add(effect);
      writes.push({view:this,key:'motion+',value:effect});
    }
    removeMotionEffect_(effect) {
      this.effects?.delete(effect);
      writes.push({view:this,key:'motion-',value:effect});
    }
    addSublayer_(l) { (this.layers??=[]).push(l); }
    addAnimation_forKey_(animation, key) {
      this.animations.set(key, animation);
      writes.push({view:this, key:'addAnimation', value:key, animation});
    }
    animationForKey_(key) { return this.animations.get(key) ?? null; }
    removeAnimationForKey_(key) {
      this.animations.delete(key);
      writes.push({view:this, key:'removeAnimation', value:key});
    }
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
    'font text textColor textAlignment adjustsFontSizeToFitWidth minimumScaleFactor contentMode image maskView ' +
    'backgroundColor tintColor transform opaque accessibilityLabel accessibilityElementsHidden isAccessibilityElement ' +
    'autoresizingMask borderWidth borderColor lineCap lineWidth fillColor strokeColor strokeEnd path').split(' ')) {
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
  // Keep the original base64 bytes and animation tracks for frame-level inspection.
  const imageWithData = data => data?.bytes ? {
    ...bridge, bytes:data.bytes, mode:0,
    imageWithRenderingMode_(mode) { return {...this,mode}; }
  } : null;
  const animation = path => ({
    ...bridge, path, offset:0, repeats:0,
    setValues_(values) { this.values=Array.from(values); },
    setKeyTimes_(times) { this.times=Array.from(times); },
    setAnimations_(tracks) { this.animations=Array.from(tracks); },
    setDuration_(duration) { this.duration=duration; },
    setRepeatCount_(repeats) { this.repeats=repeats; },
    setTimeOffset_(offset) { this.offset=offset; }
  });
  const transactions = [];
  function rgba(...values) {
    return Object.assign({values},bridge,{CGColor(){return values;},isEqual_(other){
      return values.every((n,i)=>other?.values?.[i]===n);
    }});
  }
  const labelColor=rgba(1,1,1,1);
  const classes = {
    UIInterpolatingMotionEffect: {alloc:()=>({...bridge,
      initWithKeyPath_type_(path,type){this.path=path;this.type=type;return this;},
      setMinimumRelativeValue_(v){this.min=v;},setMaximumRelativeValue_(v){this.max=v;}
    })},
    NSData: {alloc:()=>({...bridge, initWithBase64EncodedString_options_(bytes) {
      this.bytes=bytes;
      return this;
    }})},
    CAKeyframeAnimation: {animationWithKeyPath_:animation},
    CAAnimationGroup: {animation:()=>animation()},
    CATransaction: {begin: () => transactions.push('begin'), commit: () => transactions.push('commit'),
      setDisableActions_: flag => transactions.push(flag)},
    UIColor: {colorWithRed_green_blue_alpha_: rgba, labelColor:()=>labelColor, clearColor: () => rgba(0,0,0,0),
      whiteColor: () => labelColor, blackColor: () => rgba(0,0,0,1)},
    UIBezierPath: {bezierPath:()=>({
      ...bridge, steps:[],
      moveToPoint_(v){this.steps.push(['M',...v]);},
      addLineToPoint_(v){this.steps.push(['L',...v]);},
      addArcWithCenter_radius_startAngle_endAngle_clockwise_(v,r,start,end,cw){
        this.steps.push(['A',...v,r,start,end,cw]);
      },
      CGPath(){return this.steps.slice();}
    })},
    CAShapeLayer:{layer:()=>make('CAShapeLayer')},
    UIFont: {boldSystemFontOfSize_: size => size, systemFontOfSize_: size => size,
      systemFontOfSize_weight_: size => size, monospacedDigitSystemFontOfSize_weight_: size => size},
    UIImage: {imageWithData_:imageWithData, systemImageNamed_: symbol, systemImageNamed_variableValue_configuration_: symbol}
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
      stats.timers++;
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
    win, bar, foreground, group, cell, wifi, battery, state, writes, scans, logs, hooks, timers, gone, transactions, stats,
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

// Synthetic Core Motion samples for exercising the actual JS timer and transforms.
export function mockMotion(m) {
  const data={vector:[0,-1,0],gravity:null,reads:0,interval:0,active:0,starts:0,stops:0,allocations:0,angle:undefined};
  const K=m.api.cls('CMMotionManager'),allocate=K.alloc;
  const sample=allocate(),attitude=allocate();
  Object.assign(attitude,{pitch:()=>0,roll:()=>data.angle});
  Object.assign(sample,{acceleration:()=>data.vector,gravity:()=>data.gravity,
    attitude:()=>data.angle==null?null:attitude});
  K.alloc=()=>{
    data.allocations++;
    return Object.assign(allocate(),{
      isAccelerometerAvailable:()=>true,isDeviceMotionAvailable:()=>true,
      setAccelerometerUpdateInterval_:v=>{data.interval=v;},
      setDeviceMotionUpdateInterval_:v=>{data.interval=v;},
      startAccelerometerUpdates(){data.active++;data.starts++;},
      startDeviceMotionUpdates(){data.active++;data.starts++;},
      stopAccelerometerUpdates(){data.active--;data.stops++;},
      stopDeviceMotionUpdates(){data.active--;data.stops++;},
      accelerometerData(){data.reads++;return data.vector==null?null:sample;},
      deviceMotion(){data.reads++;return data.gravity||data.angle!=null?sample:null;}
    });
  };
  const scene=allocate();
  scene.interfaceOrientation=()=>data.orientation||1;
  m.win.windowScene=()=>scene;
  return data;
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const feed = JSON.parse(fs.readFileSync(new URL('../repo.json',import.meta.url),'utf8'));
const json = feed.packages.find(p=>p.id==='io.github.strezzy.voltcapsule');
assert.ok(json,'Expected Volt Capsule in repo.json');
const js = json.script;
const defaults = Object.fromEntries(json.prefs.filter(p=>p.key).map(p=>[p.key,p.default]));
test('the release is listed as Volt Capsule and opens directly to Theme',()=>{
  assert.equal(json.name,'Volt Capsule');
  assert.equal(json.section,'Animations');
  assert.equal(json.prefs[0].key,'design');
  assert.equal(json.prefs[0].title,'Theme');
  assert.doesNotMatch([json.description,...json.prefs.map(p=>p.title)].join(' '),/\balpha\b|disable other/i);
});
// Exercise the original solid layout in the pre-existing lifecycle fixtures.
const solid = {...defaults,design:'Duo Filled',color:'Cosmic Orange'};
const boot = (prefs={}, model, prep=()=>{}) => {
  const m=mock({model,prefs:{...solid,...prefs}});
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
  assert.ok(m.timers.size<=1);
  m.tick(60_000);
  assert.deepEqual(m.scans,['STUIStatusBar','_UIStatusBar']);
  assert.equal(m.writes.length,0);
  assert.equal(panel(m),u);
  assert.equal(m.timers.size,0);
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
  assert.equal(m.timers.size,0);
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
const choices=k=>json.prefs.find(p=>p.key===k).options;
const hex=rgba=>rgba.slice(0,3).map(n=>Math.round(n*255).toString(16).padStart(2,'0')).join('').toUpperCase();
const meterColor=root=>{
  if(root.clipsToBounds() && root.children[0]?.children[1]?.image()?.mode===2)
    return hex(root.children[0].children[1].tintColor().values);
  const dial=root.children.find(v=>v.backing?.layers)?.backing.layers[1];
  const clip=root.children.flatMap(v=>v.children).find(v=>v.clipsToBounds());
  return hex(dial?.strokeColor() ?? clip?.children[0].tintColor().values ??
    root.layer().layers?.[1].strokeColor() ?? root.subviews()[0].backgroundColor().values);
};
test('Weeb style and motion are opt-in through Theme, preserving the original transparent Duo default',()=>{
  assert.deepEqual(json.prefs.filter(p=>p.kind==='choice').map(p=>p.title),['Theme','Color','Weeb style','Aquarium style','Aquarium motion']);
  assert.deepEqual(choices('design'),['Duo','Duo Filled','Porcelain','Tinted Fill','Underline','Weeb','Aquarium','Toon Aquarium']);
  assert.deepEqual(choices('character'),['Mochi · Hearts','Yuzu · Foxfire','Sora · Orbit',
    'Luna · Moonrise','Rin · Nightfall','Kiko · Bamboo']);
  assert.equal(defaults.character,choices('character')[0]);
  assert.equal(defaults.motion,true);
  assert.ok(Buffer.byteLength(js)<196608);
  assert.deepEqual(choices('color'),['Original','Cosmic Orange','Glacier','Aura','Orchid','Sakura','Lemon','Ink']);
  assert.equal(defaults.design,'Duo');
  assert.equal(defaults.color,'Original');
  assert.ok(!('meter' in defaults || 'theme' in defaults));
  for(const prefs of [defaults,{}, {...defaults,theme:'Aurora',meter:'Underline'}, {design:'?',color:'constructor'}]){
    const m=mock({prefs:{...prefs}});
    m.run(js);
    assert.equal(panel(m).backgroundColor(),undefined);
    assert.equal(meterColor(panel(m)),'34C759');
    assert.deepEqual(displayed(m),['76%']);
    assert.equal(origin(m),320);
    m.toggle(false);
  }
});
test('all 80 original theme, color and number combinations render the selected style and clean up',()=>{
  const m=boot(defaults);
  for (const design of choices('design').filter(d=>d!=='Weeb' && !d.endsWith('Aquarium'))) {
    const accents=new Set();
    for (const color of choices('color')) for (const percent of [true,false]) {
      m.setPrefs({design,color,percent});
      const root=panel(m);
      assert.equal(root.window(),m.win);
      assert.deepEqual(displayed(m),percent?[design==='Duo'?'76%':'76']:[]);
      assert.deepEqual(hidden(m),[true,true,true]);
      accents.add(meterColor(root));
      if(design==='Duo') {
        assert.equal(root.backgroundColor(),undefined);
        assert.equal(root.layer().layers[1].fillColor(),null);
      } else {
        const [meter,second]=root.subviews();
        assert.equal(root.backgroundColor().values[3],1);
        assert.equal(meter.backgroundColor().values[3],design==='Tinted Fill'?0.29:1);
        assert.equal(meter.frame()[3],design==='Underline'?1.65:22);
        assert.equal(second.name==='UIView',design==='Duo Filled'||design==='Porcelain');
        if(design==='Porcelain') assert.equal(hex(second.backgroundColor().values),'FAFAF8');
      }
    }
    assert.equal(accents.size,choices('color').length,design);
  }
  m.toggle(false);
  m.tick(1000);
  assert.equal(m.walk().filter(v=>v.name==='UILabel').length,0);
  assert.deepEqual(hidden(m),[false,false,false]);
  assert.equal(m.timers.size,0);
});
test('Duo Filled reproduces the classic solid Cosmic Orange capsule',()=>{
  const m=boot({design:'Duo Filled',color:'Cosmic Orange'});
  const root=panel(m),[meter,body,value]=root.subviews();
  assert.equal(hex(root.backgroundColor().values),'494957');
  assert.deepEqual(body.frame(),[1.5,1.5,59,19]);
  assert.equal(hex(body.backgroundColor().values),'201512');
  assert.equal(hex(value.textColor().values),'FFF7EF');
  assert.equal(hex(meter.backgroundColor().values),'FF873C');
  assert.equal(hex(root.subviews().at(-1).backgroundColor().values),'FFC080');
  assert.equal(meter.frame()[2],62*76/100);
  assert.deepEqual(displayed(m),['76']);
});
test('Glacier stays selected through theme changes, power changes and a restart',()=>{
  const m=boot(defaults);
  m.setPrefs({color:'Glacier'});
  for(const design of [...choices('design'),'Duo']) {
    m.setPrefs({design});
    const root=panel(m), shade=design==='Porcelain'?'0076AA':'62DBFF';
    assert.equal(meterColor(root),shade);
    m.state.charging=1; event(m); m.tick(100); // Allow a coalesced status update.
    assert.notEqual(meterColor(root),shade);
    m.setPrefs({colors:false});
    assert.equal(meterColor(panel(m)),shade);
    m.state.charging=0; event(m); m.tick(100);
    m.setPrefs({colors:true});
    assert.equal(meterColor(panel(m)),shade);
    assert.deepEqual(hidden(m),[true,true,true]);
  }
  m.toggle(false);
  m.toggle(true);
  assert.equal(meterColor(panel(m)),'62DBFF');
  assert.equal(panel(m).backgroundColor(),undefined);
  m.bar.foregroundColor=()=>m.api.cls('UIColor').blackColor();
  event(m);
  assert.equal(meterColor(panel(m)),'0076AA');
  assert.equal(panel(m).backgroundColor(),undefined);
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
  assert.equal(m.timers.size,0);
});
test('bursts of data notifications have a bounded trailing refresh',()=>{
  const m=boot();
  m.writes.length=0;
  for(let i=1;i<=100;i++){m.state.charge=i/100;event(m);}
  assert.ok(m.writes.filter(w=>w.key==='text').length<10);
  assert.ok(m.timers.size<=1);
  m.tick(200);
  assert.deepEqual(displayed(m),['100']);
  assert.equal(m.timers.size,0);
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
  assert.equal(m.timers.size,0);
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
// Control Center can lay out the radio label before the cellular bars.
function controlRow(m,{wide=false,late=false,batteryFirst=false}={}) {
  const cc=m.make('CCUIStatusBar',[0,0,402,130],m.win);
  const bar=m.make(m.bar.name,wide?[0,0,402,59]:[290,10,100,38],cc);
  const fg=m.make(m.foreground.name,bar.bounds(),bar);
  const group=m.make(m.group.name,wide?[276,21,110,20]:[0,8,100,20],fg);
  const battery=m.make(m.battery.name,[65,5,26,13],group);
  const label=m.make('STUIStatusBarStringView',batteryFirst?[0,0,0,0]:[26,4,29,15],group);
  label.setText_('5G UW');
  const frame=[0,4,19,15];
  const cell=m.make(m.cell.name,late?[0,0,0,0]:frame,group);
  Object.assign(bar,{foregroundView:()=>fg,currentData:m.bar.currentData});
  battery.chargePercent=m.battery.chargePercent;
  cell.numberOfActiveBars=m.cell.numberOfActiveBars;
  const update=()=>m.fire(bar.name,'updateWithData:',bar,bar.currentData());
  const layout=()=>m.fire(bar.name,'layoutSubviews',bar);
  m.fire(bar.name,'didMoveToWindow',bar);
  const root=()=>bar.viewWithTag_(73812041);
  const left=()=>root().convertRect_toView_(root().bounds(),bar)[0];
  return {cc,bar,group,battery,cell,label,frame,root,left,layout,update};
}
test('Control Center keeps the capsule in place when the left signal vanishes for a frame',()=>{
  for(const wide of [false,true]) for(const design of choices('design')) {
    const m=boot({...defaults,design},undefined,onMobile), x=controlRow(m,{wide});
    m.tick(300);
    const initial=x.left(), root=x.root();
    assert.equal(initial,wide?302:26);
    x.cell.setFrame_([0,0,0,0]);
    m.state.charge=.41;
    x.update();
    assert.equal(x.left(),initial,design);
    assert.equal(x.root(),root);
    assert.ok(m.walk(root).some(v=>v.text()===(design==='Duo'?'41%':'41')));
    assert.ok([x.cell,x.battery,x.label].every(v=>v.isHidden()));
    m.tick(16);
    x.cell.setFrame_(x.frame);
    x.layout();
    m.tick(300);
    assert.equal(x.left(),initial);
    assert.equal(m.timers.size,0);
    m.toggle(false);
    assert.ok([x.cell,x.battery,x.label].every(v=>!v.isHidden()));
  }
});
test('Control Center handles a late first cell and a displaced cell during a pull',()=>{
  for(const wide of [false,true]) for(const design of ['Duo','Duo Filled']) {
    const m=boot({...defaults,design},undefined,onMobile);
    const x=controlRow(m,{wide,late:true}), initial=wide?302:26;
    assert.equal(x.left(),initial);
    m.tick(16); x.cell.setFrame_(x.frame); x.layout(); m.tick(240);
    assert.equal(x.left(),initial);
    assert.ok(x.cell.isHidden() && x.label.isHidden() && x.battery.isHidden());
    x.cell.setFrame_([13,4,19,15]); x.update();
    assert.equal(x.left(),initial);
    m.tick(16); x.cell.setFrame_(x.frame); x.layout();
    assert.equal(x.left(),initial);
    m.tick(300);
    assert.equal(x.left(),initial);
    assert.equal(m.timers.size,0);
  }
});
test('Control Center follows a moving group, accepts real layout changes and respects manual offsets',()=>{
  const m=boot({...defaults,auto:false,offsetX:0},undefined,onMobile);
  const x=controlRow(m,{wide:true});
  m.tick(350);
  assert.equal(x.left(),282);
  x.group.setFrame_([289,21,110,20]); x.update();
  assert.equal(x.left(),295);
  x.cell.setFrame_([10,4,19,15]); x.update();
  assert.equal(x.left(),295);
  for(let i=0;i<15;i++){m.tick(16);x.update();}
  assert.equal(x.left(),305);
  m.setPrefs({offsetX:-12});
  assert.equal(x.left(),293);
  m.setPrefs({track:false});
  const fixed=x.left();
  x.cell.setFrame_([0,0,0,0]); x.update(); m.tick(500);
  assert.equal(x.left(),fixed);
  assert.equal(m.timers.size,0);
});
test('a battery arriving before both signals stays on the stable Control Center bar',()=>{
  const m=boot(defaults,undefined,onMobile);
  const x=controlRow(m,{wide:true,late:true,batteryFirst:true});
  const root=x.root();
  assert.equal(x.left(),302);
  assert.equal(root.superview(),x.bar);
  m.tick(8); x.label.setFrame_([26,4,29,15]); x.update();
  assert.equal(x.left(),302);
  assert.equal(root.superview(),x.bar);
  m.tick(8); x.cell.setFrame_(x.frame); x.update();
  assert.equal(x.left(),302);
  assert.equal(x.root(),root);
  assert.ok(x.battery.isHidden() && x.label.isHidden() && x.cell.isHidden());
});
test('a persistent change is remeasured once and a cancelled pull cannot revive a capsule',()=>{
  const m=boot({...solid,auto:false,offsetX:0},undefined,onMobile), main=panel(m);
  const x=controlRow(m);
  x.cell.setFrame_([12,4,19,15]); x.update();
  assert.equal(x.left(),6);
  assert.equal(m.timers.size,1);
  m.tick(240);
  assert.equal(x.left(),18);
  assert.equal(m.timers.size,0);
  for(let i=0;i<12;i++) {
    const row=controlRow(m,{wide:i%2===0});
    row.cell.setFrame_([0,0,0,0]); row.update(); m.tick(8);
    row.bar.removeFromSuperview();
    m.fire(row.bar.name,'didMoveToWindow',row.bar);
    assert.equal(row.root(),null);
    assert.ok(!row.cell.isHidden() && !row.battery.isHidden() && !row.label.isHidden());
  }
  m.tick(500);
  assert.equal(m.timers.size,0);
  assert.equal(x.left(),18);
  assert.equal(panels(m).length,2);
  assert.equal(m.bar.viewWithTag_(73812041),main);
  assert.ok(!main.isHidden());
});
test('Control Center position checks stop while dark and wake with current geometry',()=>{
  const {m,p}=powerFixture();
  const x=controlRow(m,{wide:true});
  let reads=0;
  x.battery.chargePercent=()=>{reads++;return m.state.charge;};
  x.cell.setFrame_([14,4,19,15]); x.update();
  assert.equal(x.left(),302);
  p.lock(true); p.display(false);
  const before=reads, writes=m.writes.length;
  m.tick(60000);
  assert.equal(reads,before);
  assert.equal(m.writes.length,writes);
  assert.equal(m.timers.size,0);
  p.display(true);
  assert.equal(x.left(),316);
});
test('a long signal gap and a hidden interval do not commit the Wi-Fi or radio position',()=>{
  for(const design of choices('design')) {
    const m=boot({...defaults,design},undefined,onMobile);
    const x=controlRow(m,{wide:true}), root=x.root();
    m.tick(500);
    x.cell.setFrame_([0,0,0,0]); x.update();
    m.tick(220);
    assert.equal(x.left(),302);
    assert.equal(m.timers.size,0);
    x.bar.setHidden_(true); m.fire(x.bar.name,'setHidden:',x.bar,true);
    m.tick(30000);
    x.bar.setHidden_(false); m.fire(x.bar.name,'setHidden:',x.bar,false);
    assert.equal(x.left(),302);
    x.group.setFrame_([294,21,110,20]); x.update();
    m.tick(200);
    assert.equal(x.left(),302);
    x.group.setFrame_([276,21,110,20]);
    m.tick(16); x.cell.setFrame_(x.frame); x.layout();
    assert.equal(x.left(),302);
    m.tick(400);
    assert.equal(x.root(),root);
    assert.equal(x.left(),302);
    assert.equal(m.timers.size,0);
    assert.ok(x.cell.isHidden() && x.label.isHidden() && x.battery.isHidden());
  }
});
test('a delayed full-width Control Center row uses the matching pre-scroll signal span',()=>{
  for(const design of ['Duo','Duo Filled']) for(const shift of [null,13]) {
    const m=boot({...defaults,design},undefined,m=>{
      m.group.setFrame_([276,21,110,20]);
      m.battery.setFrame_([65,5,26,13]);
    });
    for(let i=0;i<80;i++){layout(m);m.tick(16);}
    m.tick(300);
    const initial=origin(m);
    assert.equal(initial,302);
    m.bar.setHidden_(true); m.fire(m.bar.name,'setHidden:',m.bar,true);
    const cc=m.make('CCUIStatusBar',[0,0,402,110],m.win);
    const bar=m.make(m.bar.name,m.bar.frame(),cc);
    const fg=m.make(m.foreground.name,bar.bounds(),bar);
    const cell=m.make(m.cell.name,shift==null?[0,0,0,0]:[276+shift,25,19,15],fg);
    const wifi=m.make(m.wifi.name,[302,25,18,15],fg);
    const battery=m.make(m.battery.name,[341,26,26,13],fg);
    battery.chargePercent=m.battery.chargePercent;
    Object.assign(bar,{foregroundView:()=>fg,currentData:m.bar.currentData});
    m.fire(bar.name,'didMoveToWindow',bar);
    const root=bar.viewWithTag_(73812041);
    const left=()=>root.convertRect_toView_(root.bounds(),bar)[0];
    assert.equal(left(),initial);
    bar.setFrame_([0,0,402.5,59]);
    m.fire(bar.name,'updateWithData:',bar,bar.currentData());
    assert.equal(left(),initial);
    m.tick(shift==null?250:16);
    assert.equal(left(),initial);
    cell.setFrame_([276,25,19,15]); m.fire(bar.name,'layoutSubviews',bar);
    m.tick(400);
    assert.equal(left(),initial);
    assert.ok(cell.isHidden() && wifi.isHidden() && battery.isHidden());
    assert.equal(m.timers.size,0);
  }
});
test('a covered signal group cannot drag the incoming capsule sideways at crossfade',()=>{
  for(const design of ['Duo','Duo Filled']) {
    const m=boot({...defaults,design},undefined,onMobile);
    const c=controlRow(m,{wide:true}), e=controlRow(m,{wide:true}), cc=c.cc;
    let mix=.1;
    cc.expandedStatusBar=()=>e.bar;
    cc.compactTrailingAlpha=()=>1-mix;
    cc.expandedTrailingAlpha=()=>mix;
    cc.addSubview_(e.bar);
    m.fire(e.bar.name,'didMoveToWindow',e.bar);
    m.tick(30000);
    assert.ok(!c.root().isHidden() && e.root().isHidden());
    e.group.setFrame_([294,21,110,20]);
    mix=.65; m.fire(cc.name,'setExpandedTrailingAlpha:',cc,mix);
    assert.ok(c.root().isHidden() && !e.root().isHidden());
    assert.equal(e.left(),302);
    e.update(); m.tick(32);
    assert.equal(e.left(),302);
    e.group.setFrame_([276,21,110,20]); e.layout(); m.tick(300);
    assert.equal(e.left(),302);
    e.group.setFrame_([286,21,110,20]); e.update();
    assert.equal(e.left(),312);
    assert.equal(m.timers.size,0);
  }
});
test('Control Center picks up a bar moved inside its window without a window callback',()=>{
  const m=boot(defaults,undefined,onMobile);
  const x=pullDown(m), cc=m.make('CCUIStatusBar',[0,0,402,130],m.win);
  const wrapper=m.make('UIView',x.bar.bounds(),m.win);
  wrapper.addSubview_(x.bar);
  m.fire(x.bar.name,'didMoveToWindow',x.bar);
  const initial=x.root().convertRect_toView_(x.root().bounds(),x.bar)[0];
  cc.addSubview_(wrapper);
  m.fire(cc.name,'layoutSubviews',cc);
  assert.ok(x.root().superview()===x.bar);
  x.cell.setFrame_([0,0,0,0]); x.update();
  m.tick(250);
  assert.equal(x.root().convertRect_toView_(x.root().bounds(),x.bar)[0],initial);
  const writes=m.writes.length, scans=m.scans.length;
  for(let i=0;i<120;i++) m.fire(cc.name,'layoutSubviews',cc);
  assert.equal(m.writes.length,writes);
  assert.equal(m.scans.length,scans);
  assert.equal(m.timers.size,0);
  m.win.addSubview_(wrapper); m.fire(cc.name,'layoutSubviews',cc);
  x.cell.setFrame_(m.cell.frame()); x.update();
  assert.ok(x.root().superview()===x.group);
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
  assert.equal(m.timers.size,0);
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
// Extra power tests
function powerFixture({screen=true, locked=false, alwaysOn=false, missingDataHook=false}={}) {
  const m=mock({prefs:{...solid}});
  const p={screen,locked,alwaysOn,starts:0,reads:0};
  function service(name, extra) {
    const K=m.api.cls(name);
    const instance=Object.assign({},K,extra);
    K.sharedInstance=()=>instance;
    return instance;
  }
  const lock=service('SBLockScreenManager',{isUILocked:()=>p.locked});
  const light=service('SBBacklightController',{screenIsOn:()=>p.screen});
  service('SBCoverSheetPresentationManager',{_isInAlwaysOn:()=>p.alwaysOn});
  if (missingDataHook) for (const name of ['STUIStatusBar','_UIStatusBar']) {
    m.api.cls(name).instancesRespondToSelector_=selector=>selector!=='updateWithData:';
  }
  const every=m.api.every;
  m.api.every=(...args)=>{p.starts++; return every(...args);};
  p.repeats=()=>[...m.timers.values()].filter(t=>t.repeat).length;
  m.battery.chargePercent=()=>{p.reads++;return m.state.charge;};
  p.display=(on,aod=false)=>{
    p.screen=on; p.alwaysOn=aod;
    m.fire('SBBacklightController','_notifyObserversDidTransitionToBacklightState:source:',light,on?1:0,0);
  };
  p.lock=value=>{
    p.locked=value;
    m.fire('SBLockScreenManager','_sendUILockStateChangedNotification',lock);
  };
  p.data=()=>m.fire('STUIStatusBar','updateWithData:',m.bar,m.bar.currentData());
  p.layout=()=>m.fire('STUIStatusBar','layoutSubviews',m.bar);
  p.shows=(value,bar=m.bar)=>{
    const root=bar.viewWithTag_(73812041);
    return !!root && !root.isHidden() && m.walk(root).some(v=>!v.isHidden() && v.text()===String(value));
  };
  m.run(js);
  return {m,p};
}
test('normal status callbacks need no periodic work, even after a long idle',()=>{
  const {m,p}=powerFixture();
  assert.ok(p.shows(76));
  m.tick(2000);
  const reads=p.reads, scans=m.scans.length;
  m.tick(600_000);
  assert.equal(p.starts,0);
  assert.equal(p.reads,reads);
  assert.equal(m.scans.length,scans);
  m.state.charge=0.37; p.data(); m.tick(200);
  assert.ok(p.shows(37));
  assert.equal(p.starts,0);
});
test('starting with the display off performs no scans and wakes to a fresh reading',()=>{
  const {m,p}=powerFixture({screen:false,locked:true});
  m.tick(60_000);
  assert.deepEqual(m.scans,[]);
  assert.equal(p.reads,0);
  assert.equal(p.starts,0);
  assert.ok(!m.battery.isHidden());
  m.state.charge=0.41; p.display(true); m.tick(300);
  assert.ok(p.shows(41) && m.battery.isHidden());
  assert.equal(p.starts,0);
});
test('turning the display off stops pending retries, data and layout work',()=>{
  const {m,p}=powerFixture();
  m.state.available=false; p.data();
  p.display(false);
  const reads=p.reads, scans=m.scans.length, writes=m.writes.length;
  m.state.available=true; m.state.charge=0.54;
  for(let i=0;i<50;i++){p.data(); p.layout(); m.tick(16);}
  m.tick(60_000);
  assert.equal(p.reads,reads);
  assert.equal(m.scans.length,scans);
  assert.equal(m.writes.length,writes);
  assert.equal(m.timers.size,0);
  p.display(true); m.tick(300);
  assert.ok(p.shows(54));
  assert.equal(p.starts,0);
});
test('an illuminated Lock Screen receives charge changes through events only',()=>{
  const {m,p}=powerFixture();
  p.lock(true); m.tick(300);
  m.state.charge=0.38; p.data(); m.tick(200);
  assert.ok(p.shows(38));
  const reads=p.reads;
  m.tick(60_000);
  assert.equal(p.reads,reads);
  p.lock(false); m.tick(300);
  assert.ok(p.shows(38));
  assert.equal(p.starts,0);
});
test('Always-On Display suppresses data work until a normal lit lock screen returns',()=>{
  const {m,p}=powerFixture({locked:true});
  p.display(true,true);
  const reads=p.reads;
  m.state.charge=0.53;
  p.data(); p.layout(); m.tick(60_000);
  assert.equal(p.reads,reads);
  assert.equal(p.starts,0);
  p.display(true,false); m.tick(300);
  assert.ok(p.shows(53));
});
test('wake discovers a replacement bar attached while the display was dark',()=>{
  const {m,p}=powerFixture();
  p.display(false);
  m.bar.removeFromSuperview();
  const next=m.make(m.bar.name,m.bar.frame(),m.win);
  const foreground=m.make(m.foreground.name,m.foreground.frame(),next);
  const group=m.make(m.group.name,m.group.frame(),foreground);
  const battery=m.make(m.battery.name,m.battery.frame(),group);
  m.make(m.cell.name,m.cell.frame(),group);
  m.make(m.wifi.name,m.wifi.frame(),group);
  Object.assign(next,{foregroundView:()=>foreground,currentData:m.bar.currentData,currentAggregatedData:m.bar.currentAggregatedData});
  Object.assign(battery,{chargePercent:()=>0.28,chargingState:()=>0,saverModeActive:()=>false});
  m.fire('_UIBatteryView','didMoveToWindow',battery);
  m.fire('STUIStatusBar','layoutSubviews',next);
  m.tick(400);
  assert.ok(!next.viewWithTag_(73812041) && !battery.isHidden());
  p.display(true); m.tick(300);
  assert.ok(p.shows(28,next) && battery.isHidden());
  assert.ok(!m.bar.viewWithTag_(73812041));
  assert.equal(p.starts,0);
});
test('missing status-data callback uses one fallback only while unlocked and awake',()=>{
  const {m,p}=powerFixture({missingDataHook:true});
  assert.equal(p.repeats(),1);
  m.state.charge=0.45; m.tick(90_000);
  assert.ok(p.shows(45));
  p.lock(true); m.tick(300);
  assert.equal(p.repeats(),0);
  p.lock(false); m.tick(300);
  assert.equal(p.repeats(),1);
  p.display(false); m.tick(300);
  assert.equal(p.repeats(),0);
  p.display(true); m.tick(300);
  assert.equal(p.repeats(),1);
  m.toggle(false); m.tick(2000);
  assert.equal(m.timers.size,0);
});
test('Duo has a transparent interrupted outline with a left-to-right meter and four centered dots',()=>{
  const m=boot(defaults), root=panel(m);
  const [track,meter,inner,outer]=root.layer().layers;
  assert.equal(root.backgroundColor(),undefined);
  assert.equal(track.fillColor(),null);
  assert.equal(meter.masksToBounds(),true);
  assert.equal(track.path().length,6);
  assert.equal(track.path()[0][1],20);
  assert.equal(track.path().at(-1)[1],42);
  assert.ok(Math.abs(meter.frame()[2]-62*.76)<1e-8);
  assert.deepEqual(displayed(m),['76%']);
  const dots=root.subviews().filter(v=>v.center()[1]>19);
  assert.equal(dots.length,4);
  assert.ok(Math.abs(dots.reduce((n,v)=>n+v.center()[0],0)/4-31)<1e-6);
  assert.ok(inner.opacity()===1 && outer.opacity()===1);
  const prior=m.stats.descriptions;
  m.writes.length=0;
  m.state.charge=.75; event(m);
  assert.equal(m.stats.descriptions,prior);
  assert.deepEqual(m.writes.map(w=>w.key),['frame','text']);
  assert.equal(panel(m),root);
});
test('Duo uses status tint, red at 20%, green during charging, and handles zero and full',()=>{
  const m=boot(defaults);
  const root=panel(m), [track,meter]=root.layer().layers;
  m.bar.foregroundColor=()=>m.api.cls('UIColor').blackColor();
  m.state.charge=.20; event(m);
  assert.deepEqual(track.strokeColor(),[0,0,0,1]);
  assert.ok(meter.strokeColor()[0]>meter.strokeColor()[1]);
  m.state.charging=1; m.state.charge=0; event(m);
  assert.ok(meter.strokeColor()[0]<meter.strokeColor()[1]);
  assert.equal(meter.frame()[2],0);
  assert.deepEqual(displayed(m),['0%','ϟ']);
  m.state.charge=1; m.state.charging=0; event(m);
  assert.equal(meter.frame()[2],62);
  assert.deepEqual(displayed(m),['100%']);
  m.setPrefs({percent:false});
  assert.deepEqual(displayed(m),[]);
  m.setPrefs({design:'Duo Filled',color:'Ink',percent:true});
  assert.deepEqual(displayed(m),['100']);
  assert.equal(root.window(),null);
});
test('Duo changes Wi-Fi levels without creating new paths and reuses one radio label',()=>{
  const m=boot(defaults), root=panel(m), [, ,a,b]=root.layer().layers;
  m.state.wifi=1; event(m);
  assert.ok(a.opacity()<1 && b.opacity()<1);
  m.state.wifi=2; event(m);
  assert.ok(a.opacity()===1 && b.opacity()<1);
  m.state.wifi=-1;
  const name=m.make('STUIStatusBarStringView',[18,2,28,15],m.group);
  name.setText_('5G UW'); m.fire(name.name,'didMoveToWindow',name);
  assert.deepEqual(displayed(m),['76%','5G UW']);
  assert.ok(a.opacity()===0 && b.opacity()===0 && name.isHidden());
  m.state.wifi=3; event(m);
  assert.deepEqual(displayed(m),['76%']);
  assert.equal(panel(m).layer().layers[2],a);
  m.toggle(false);
  assert.ok(!name.isHidden());
});
test('a quiet period does not break the first pull-down frame',()=>{
  const m=boot(defaults,undefined,onMobile);
  m.tick(5*60_000);
  const x=pullDown(m,false);
  assert.ok(x.root() && x.battery.isHidden() && x.label.isHidden());
  assert.ok(m.walk(x.root()).some(v=>v.text()==='76%'));
  x.close();
  assert.ok(!panel(m).isHidden());
});
test('unchanged measurements do not scan the bar or submit another transaction',()=>{
  const m=boot(defaults);
  const transactions=m.transactions.length, visits=m.stats.descriptions;
  m.writes.length=0;
  for(let i=0;i<20;i++){m.tick(100); event(m);}
  assert.equal(m.transactions.length,transactions);
  assert.equal(m.stats.descriptions,visits);
  assert.equal(m.writes.length,0);
});
test('lock screen bursts reach the final reading with bounded reads and no lasting timer',()=>{
  const {m,p}=powerFixture({locked:true});
  const initial=p.reads;
  for(let i=0;i<100;i++) {
    m.state.charge=i/100; p.data(); m.tick(100);
  }
  m.tick(500);
  assert.ok(p.shows(99));
  assert.ok(p.reads-initial<=28);
  assert.equal(m.timers.size,0);
});
test('wake callback missed by the system recovers with the next status event',()=>{
  const {m,p}=powerFixture({locked:true});
  p.display(false);
  m.tick(1000);
  p.screen=true;
  m.state.charge=.62; p.data();
  assert.ok(p.shows(62));
  m.toggle(false);
  assert.equal(p.repeats(),0);
  assert.ok(!m.battery.isHidden());
});
test('Duo retains a usable battery when shape layers are unavailable',()=>{
  const m=boot(defaults,undefined,m=>{m.api.cls('CAShapeLayer').layer=undefined;});
  assert.ok(panel(m).window() && m.battery.isHidden());
  assert.deepEqual(displayed(m),['76']);
  m.toggle(false);
  assert.ok(!m.battery.isHidden());
});
test('transparent Duo finds signal variants without masking its parent, clock or nearby icons',()=>{
  const m=mock({prefs:{...defaults,design:'Duo'}});
  m.cell.name='STUIStatusBarDualCellularView';
  m.wifi.name='_UIStatusBarWiFiView';
  const other=['STUIStatusBarImageView','STUIStatusBarCellularWarningView',
    'STUIStatusBarCellularServiceView','STUIStatusBarCellularSOSView',
    'STUIStatusBarPrivacyView'].map(name=>m.make(name,[21,1,20,15],m.group));
  const clock=m.make('STUIStatusBarStringView',[26,22,52,17],m.foreground);
  clock.setText_('9:45');
  m.run(js);
  assert.deepEqual(hidden(m),[true,true,true]);
  const u=panel(m);
  assert.equal(u.backgroundColor(),undefined);
  assert.equal(u.layer().layers[0].fillColor(),null);
  assert.equal(u.layer().layers[1].fillColor(),null);
  for (const v of [u,m.group,m.foreground,m.bar,clock,...other]) {
    assert.ok(!v.isHidden() && !v.layer().isHidden());
    assert.equal(v.alpha(),1);
  }
  m.toggle(false);
  for (const v of stock(m)) assert.ok(!v.isHidden() && !v.layer().isHidden());
});
test('status items identify separate battery percentage, charging and generic network images',()=>{
  const m=mock({prefs:{...defaults,design:'Duo'}});
  const leaf=(x,w)=>m.make('STUIStatusBarImageView',[x,2,w,16],m.group);
  const charge=leaf(79,9), percent=leaf(33,22), carrier=leaf(5,23), warning=leaf(25,18), unrelated=leaf(23,14);
  const service=(name,parts)=>Object.assign(m.make('STUIStatusBar'+name+'Item'),parts);
  m.cell.name=m.wifi.name='STUIStatusBarImageView';
  const items={
    power:service('Battery',{batteryView:()=>m.battery,chargingView:()=>charge,percentView:()=>percent}),
    mobile:service('Cellular',{signalView:()=>m.cell,serviceNameView:()=>carrier,warningView:()=>warning}),
    wifi:service('Wifi',{networkIconView:()=>m.wifi})
  };
  m.bar.items=()=>items;
  m.run(js);
  const selected=[...stock(m),charge,percent];
  assert.ok(selected.every(v=>v.isHidden()));
  assert.ok([carrier,warning,unrelated].every(v=>!v.isHidden()));
  assert.equal(panel(m).backgroundColor(),undefined);
  m.toggle(false);
  assert.ok(selected.every(v=>!v.isHidden() && !v.layer().isHidden()));
});
test('Duo continues hiding native signals when UIKit resets visibility after layout',()=>{
  const m=boot(defaults);
  m.tick(500);
  for (const v of [m.cell,m.wifi,m.battery]) {
    v.setHidden_(false); v.layer().setHidden_(false);
    if (m.hooks.has(v.name+'.setHidden:')) m.fire(v.name,'setHidden:',v,false);
    assert.ok(v.isHidden(),v.name+' was shown again');
  }
  assert.equal(m.timers.size,0);
  assert.equal(panel(m).backgroundColor(),undefined);
});
test('Duo verifies late Wi-Fi replacement without an additional layout callback or polling',()=>{
  const m=boot(defaults);
  m.tick(35);
  const old=m.wifi;
  old.removeFromSuperview();
  const next=m.make(old.name,old.frame(),m.group);
  m.tick(200);
  assert.ok(next.isHidden() && !old.isHidden());
  const count=m.stats.timers;
  m.tick(3600000);
  assert.equal(m.stats.timers,count);
  assert.equal(m.timers.size,0);
  m.toggle(false);
  assert.ok(!next.isHidden() && !next.layer().isHidden());
});
test('Duo rechecks sibling groups inserted during a coalesced layout',()=>{
  const m=boot(defaults);
  m.tick(500);
  event(m);
  const sibling=m.make(m.group.name,m.group.frame(),m.foreground);
  const copies=stock(m).map(v=>m.make(v.name,v.frame(),sibling));
  copies[0].chargePercent=m.battery.chargePercent;
  layout(m); m.tick(180);
  assert.ok(copies.every(v=>v.isHidden()));
  assert.ok(stock(m).every(v=>v.isHidden()));
  assert.equal(panel(m).backgroundColor(),undefined);
  m.toggle(false);
  assert.ok([...stock(m),...copies].every(v=>!v.isHidden() && !v.layer().isHidden()));
});
test('zero-size signal frames during a transition keep their original hidden ownership',()=>{
  const m=boot(defaults);
  m.tick(300);
  const frames=[m.wifi.frame(),m.cell.frame()];
  for (const v of [m.wifi,m.cell]) v.setFrame_([0,0,0,0]);
  event(m);
  assert.ok(m.wifi.isHidden() && m.cell.isHidden());
  [m.wifi,m.cell].forEach((v,i)=>v.setFrame_(frames[i]));
  assert.deepEqual(hidden(m),[true,true,true]);
  m.toggle(false);
  assert.deepEqual(hidden(m),[false,false,false]);
});
test('Duo uses a reversible layer hide when a native view ignores setHidden',()=>{
  const m=boot(defaults,undefined,x=>{
    x.cell.setHidden_=()=>{};
    x.cell.setAlpha_(.62);
    x.wifi.setHidden_(true);
  });
  assert.ok(!m.cell.isHidden() && m.cell.layer().isHidden());
  assert.equal(m.cell.alpha(),.62);
  assert.equal(panel(m).backgroundColor(),undefined);
  m.toggle(false);
  assert.ok(!m.cell.layer().isHidden() && !m.cell.isHidden());
  assert.equal(m.cell.alpha(),.62);
  assert.ok(m.wifi.isHidden());
});
test('a failed native hide falls back to stock rather than stacking displays',()=>{
  const m=boot(defaults,undefined,x=>{
    x.wifi.setHidden_=()=>{};
    x.wifi.layer().setHidden_=()=>{};
  });
  assert.equal(panels(m).length,0);
  assert.ok(stock(m).every(v=>!v.isHidden() && !v.layer().isHidden()));
});
test('Duo uses the foreground ahead of large unrelated subtrees and handles a renamed battery subclass',()=>{
  const m=mock({prefs:{...defaults,design:'Duo'}});
  const clutter=m.make('UIView',m.bar.bounds(),m.bar);
  for(let i=0;i<250;i++)m.make('UIView',[0,0,1,1],clutter);
  m.bar.addSubview_(m.foreground);
  m.battery.name='UICompactChargeGlyph';
  const kind=m.battery.isKindOfClass_.bind(m.battery);
  m.battery.isKindOfClass_=name=>name==='_UIBatteryView'||kind(name);
  m.run(js);
  assert.ok(panel(m).window() && !clutter.isHidden());
  assert.deepEqual(hidden(m),[true,true,true]);
});
test('reparenting an entire signal group transfers the hidden views to the new status bar',()=>{
  const m=boot(defaults);
  const bar=m.make('STUIStatusBar',m.bar.frame(),m.win);
  const fg=m.make(m.foreground.name,m.foreground.frame(),bar);
  bar.foregroundView=()=>fg;bar.currentData=m.bar.currentData;
  fg.addSubview_(m.group);
  m.fire('_UIBatteryView','didMoveToWindow',m.battery);
  m.bar.removeFromSuperview();
  m.fire('STUIStatusBar','didMoveToWindow',m.bar);
  assert.deepEqual(hidden(m),[true,true,true]);
  assert.ok(panel(m).isDescendantOfView_(bar));
  m.toggle(false);
  assert.ok(stock(m).every(v=>!v.isHidden() && !v.layer().isHidden()));
});
test('Duo mount checks do no UI work while dark and resume on wake',()=>{
  const {p,m}=powerFixture();
  m.setPrefs({design:'Duo'});
  p.display(false);
  const visits=m.stats.descriptions, reads=p.reads;
  m.tick(60_000);
  assert.equal(m.stats.descriptions,visits);
  assert.equal(p.reads,reads);
  assert.equal(p.repeats(),0);
  m.cell.setHidden_(false);m.cell.layer().setHidden_(false);
  p.display(true);m.tick(250);
  assert.ok(m.cell.isHidden() && m.cell.layer().isHidden());
  assert.equal(panel(m).backgroundColor(),undefined);
  assert.equal(m.timers.size,0);
});

test('all 96 Weeb layouts keep the right charge, expression and radio as power changes',()=>{
  const m=boot(defaults);
  const faces=new Set();
  for (const [index,character] of choices('character').entries()) {
    const accents=new Set();
    for (const color of choices('color')) for (const percent of [true,false]) {
      Object.assign(m.state,{charge:.76,charging:0,cell:4,wifi:3});
      m.setPrefs({design:'Weeb',character,color,percent});
      const root=panel(m), actor=root.children.find(v=>v.children.length===4);
      const [,head,face,blink]=actor.children, bolt=root.children.at(-1);
      faces.add(head.image().bytes);
      const dots=root.children.slice(4,8);
      const dial=root.children.find(v=>v.backing?.layers)?.backing.layers[1];
      const clip=m.walk(root).find(v=>v.clipsToBounds());
      const ratio=()=>dial?dial.strokeEnd():clip.frame()[2]/clip.parent.frame()[2];
      const awake=face.image();
      assert.equal(index===2,!!dial);
      assert.ok(Math.abs(ratio()-.76)<1e-6);
      assert.equal(origin(m),320);
      assert.deepEqual(displayed(m),percent?['76']:[]);
      assert.equal(bolt.isHidden(),percent||!dial);
      if (!bolt.isHidden()) assert.equal(bolt.image().mode,0);
      for (const v of m.walk(root)) {
        if (!v.image()?.bytes) continue;
        const data=Buffer.from(v.image().bytes,'base64');
        assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
        assert.equal(data.subarray(-8,-4).toString(),'IEND');
      }
      assert.notEqual(awake.bytes,blink.image().bytes);
      accents.add(meterColor(root));
      const update=state=>{Object.assign(m.state,state); event(m); m.tick(150);};
      update({charge:.2,wifi:-1,cell:2});
      const low=face.image();
      assert.notEqual(low.bytes,awake.bytes);
      assert.ok(Math.abs(ratio()-.2)<1e-6);
      assert.deepEqual(displayed(m),percent?['20','CELL']:['CELL']);
      assert.deepEqual(dots.map(v=>v.alpha()),[1,1,.25,.25]);
      assert.equal(meterColor(root),color==='Sakura'?'BE273D':'FF545F');
      update({charge:0});
      assert.equal(ratio(),0);
      update({charge:1,charging:1,wifi:2});
      assert.equal(ratio(),1);
      assert.equal(bolt.isHidden(),false);
      assert.equal(bolt.image().mode,2);
      assert.notEqual(face.image().bytes,low.bytes);
      assert.notEqual(face.image().bytes,awake.bytes);
      assert.equal(meterColor(root),color==='Sakura'?'008553':'53EA91');
      assert.deepEqual(displayed(m),percent?['100']:[]);
      if (!percent && clip) assert.ok(bolt.frame()[1]+bolt.frame()[3]<=clip.parent.frame()[1]);
      update({charge:.76,charging:0});
      assert.equal(awake,face.image());
      assert.equal(panel(m),root);
      assert.deepEqual(hidden(m),[true,true,true]);
      assert.equal(bolt.isHidden(),percent||!dial);
      if (!bolt.isHidden()) assert.equal(bolt.image().mode,0);
    }
    assert.equal(accents.size,8);
  }
  assert.equal(faces.size,6);
  m.toggle(false);
  assert.deepEqual(hidden(m),[false,false,false]);
});
test('Weeb only decodes selected sprites, and returns to the solid meter if image support is missing',()=>{
  let decoded=0;
  const m=boot({},undefined,x=>{
    const image=x.api.cls('UIImage'), read=image.imageWithData_;
    image.imageWithData_=data=>{decoded++;return read(data);};
  });
  assert.equal(decoded,0);
  m.setPrefs({design:'Weeb',character:'unknown'});
  const first=decoded;
  assert.ok(first>=6 && first<=8);
  for (const color of choices('color')) m.setPrefs({color});
  assert.equal(decoded,first);
  m.toggle(false);
  const fallback=boot({design:'Weeb'},undefined,x=>{x.api.cls('UIImage').imageWithData_=undefined;});
  assert.deepEqual(displayed(fallback),['76']);
  assert.equal(panel(fallback).subviews()[0].frame()[2],62*76/100);
  assert.deepEqual(hidden(fallback),[true,true,true]);
  fallback.toggle(false);
  assert.deepEqual(hidden(fallback),[false,false,false]);
});

// Inspect Core Animation registrations without advancing a JavaScript frame loop.
const weebGroups=(m,root)=>m.walk(root).map(v=>v.backing?.animations.get('volt.weeb')).filter(Boolean);
test('Weeb motion uses synchronized native tracks and no idle JavaScript callbacks',()=>{
  for (const character of choices('character')) {
    const m=boot({design:'Weeb',character}), root=panel(m);
    const groups=weebGroups(m,root);
    assert.equal(groups.length,5,character);
    assert.ok(!root.layer().animationForKey_('volt.weeb'));
    for (const group of groups) {
      assert.ok(group.duration>0 && group.repeats>1 && group.animations.length);
      assert.equal(group.duration,groups[0].duration);
      assert.equal(group.offset,groups[0].offset);
      for (const track of group.animations) {
        assert.equal(track.duration,group.duration);
        assert.equal(track.times.length,track.values.length,track.path);
        assert.equal(track.times[0],0);
        assert.equal(track.times.at(-1),1);
        assert.ok(track.times.every((t,i)=>!i || t>track.times[i-1]));
        assert.ok(track.values.every(Number.isFinite));
      }
    }
    const lids=groups.flatMap(g=>g.animations).filter(t=>t.path==='opacity');
    assert.equal(lids.length,2);
    assert.deepEqual(lids[0].times,lids[1].times);
    assert.ok(lids[0].values.every((v,i)=>v+lids[1].values[i]===1));
    m.tick(500);
    m.writes.length=0;
    const callbacks=m.stats.timers;
    m.tick(600000);
    assert.equal(m.stats.timers,callbacks);
    assert.equal(m.writes.length,0);
    for (let i=0;i<100;i++) { event(m); layout(m); }
    m.tick(500);
    assert.equal(m.timers.size,0);
    assert.ok(!m.writes.some(w=>w.key==='addAnimation'||w.key==='removeAnimation'));
    assert.ok(weebGroups(m,root).every((g,i)=>g===groups[i]));
  }
});
test('Weeb motion pauses for lock, Always-On and a dark screen, then resumes even with unchanged data',()=>{
  const {m,p}=powerFixture();
  m.setPrefs({design:'Weeb'});
  const root=panel(m), count=()=>weebGroups(m,root).length;
  assert.equal(count(),5);
  p.lock(true);
  assert.equal(count(),0);
  p.display(true,true);
  m.tick(60000);
  assert.equal(count(),0);
  p.display(true,false);
  assert.equal(count(),0);
  p.lock(false);
  assert.equal(count(),5);
  p.display(false);
  assert.equal(count(),0);
  const reads=p.reads;
  m.tick(60000);
  assert.equal(p.reads,reads);
  p.display(true);
  assert.equal(panel(m),root);
  assert.equal(count(),5);
  assert.equal(p.starts,0);
});
test('Weeb motion respects Low Power Mode even when charging or low battery takes color priority',()=>{
  const m=boot({design:'Weeb'},undefined,x=>{x.state.saver=true;});
  const root=panel(m), count=()=>weebGroups(m,root).length;
  assert.equal(count(),0);
  for (const charging of [0,1]) {
    m.state.charge=.15; m.state.charging=charging;
    m.state.saver=false; event(m); m.tick(100);
    assert.equal(count(),5);
    m.state.saver=true; event(m); m.tick(100);
    assert.equal(count(),0);
  }
  m.setPrefs({motion:false});
  m.state.saver=false; event(m); m.tick(300);
  assert.equal(count(),0);
  m.setPrefs({motion:true});
  assert.equal(count(),5);
});
test('Weeb motion stops on a hidden status bar and follows only the visible Control Center row',()=>{
  const m=boot({design:'Weeb'},undefined,onMobile), home=panel(m);
  for (const hide of [true,false]) {
    m.bar.setHidden_(hide); m.fire(m.bar.name,'setHidden:',m.bar,hide);
    assert.equal(weebGroups(m,home).length,hide?0:5);
  }
  const small=controlRow(m), wide=controlRow(m,{wide:true}), cc=small.cc;
  let mix=0;
  cc.expandedStatusBar=()=>wide.bar;
  cc.compactTrailingAlpha=()=>1-mix;
  cc.expandedTrailingAlpha=()=>mix;
  cc.addSubview_(wide.bar);
  m.fire(wide.bar.name,'didMoveToWindow',wide.bar);
  for (mix of [0,.3,.7,1,.2]) {
    m.fire(cc.name,'setExpandedTrailingAlpha:',cc,mix);
    m.tick(20);
    assert.equal(weebGroups(m,small.root()).length,mix<.5?5:0);
    assert.equal(weebGroups(m,wide.root()).length,mix<.5?0:5);
  }
  const outgoing=small.root();
  small.bar.removeFromSuperview(); m.fire(small.bar.name,'didMoveToWindow',small.bar);
  assert.equal(weebGroups(m,outgoing).length,0);
  assert.equal(weebGroups(m,wide.root()).length,5);
});
test('Weeb motion cleans up detached characters, theme replacements and switch-off',()=>{
  const m=boot({design:'Weeb'});
  for (const patch of [{character:choices('character')[1]},{design:'Duo'}]) {
    const old=panel(m);
    assert.equal(weebGroups(m,old).length,5);
    m.setPrefs(patch);
    assert.equal(old.window(),null);
    assert.equal(weebGroups(m,old).length,0);
  }
  assert.equal(weebGroups(m,panel(m)).length,0);
  m.setPrefs({design:'Weeb'});
  const root=panel(m);
  assert.equal(weebGroups(m,root).length,5);
  m.toggle(false); m.tick(1000);
  assert.equal(weebGroups(m,root).length,0);
  assert.equal(m.timers.size,0);
  assert.deepEqual(hidden(m),[false,false,false]);
});
test('Weeb motion falls back to a static character without retrying partial animation installs',()=>{
  let attempts=0;
  const m=boot({design:'Weeb'},undefined,x=>{
    const group=x.api.cls('CAAnimationGroup'), create=group.animation;
    group.animation=()=>{
      if (++attempts===3) throw Error('Animation unavailable');
      return create();
    };
  });
  const root=panel(m);
  assert.equal(attempts,3);
  assert.equal(weebGroups(m,root).length,0);
  m.state.charge=.47; event(m); layout(m); m.tick(500);
  assert.ok(displayed(m).includes('47'));
  assert.equal(panel(m),root);
  assert.equal(attempts,3);
  assert.equal(m.timers.size,0);
});

test('new Weeb companions keep distinct charge reactions and rest at 20 percent',()=>{
  const signatures=new Set();
  for(const character of choices('character').slice(3)){
    const {m,p}=powerFixture();
    m.setPrefs({design:'Weeb',character,scale:90,auto:false,offsetX:7});
    const u=panel(m), origin=u.frame(), groups=()=>weebGroups(m,u);
    const change=(charge,charging,saver=false)=>{
      Object.assign(m.state,{charge,charging,saver});
      p.data(); m.tick(250);
      assert.equal(panel(m),u);
      assert.deepEqual(panel(m).frame(),origin);
      assert.deepEqual(panel(m).transform(),[.9,0,0,.9,0,0]);
      for(const g of groups()) for(const track of g.animations){
        assert.equal(track.values.length,track.times.length);
        assert.equal(track.times[0],0);
        assert.equal(track.times.at(-1),1);
        assert.ok(track.values.every(Number.isFinite));
        assert.ok(track.times.every((v,i)=>!i || v>track.times[i-1]));
        const delta=track.values.at(-1)-track.values[0];
        assert.ok(Math.abs(delta)<.001 || (track.path==='transform.rotation.z' && Math.abs(delta-2*Math.PI)<.001));
      }
      for(const v of u.children.filter(child=>child.name==='UILabel'))assert.equal(v.backing?.animations.size||0,0);
      return JSON.stringify(groups().map(g=>g.animations));
    };
    const ordinary=change(.21,0);
    assert.equal(groups().length,5);
    const original=groups();
    assert.equal(change(.64,0),ordinary);
    assert.ok(original.every((g,i)=>g===groups()[i]));
    const nap=change(.2,0);
    assert.equal(groups().length,3);
    assert.ok(groups().every(g=>g.animations.every(t=>t.path!=='opacity')));
    assert.equal(change(.01,0),nap);
    const charging=change(.01,1);
    assert.equal(groups().length,5);
    assert.notEqual(ordinary,charging);
    assert.equal(change(1,1),charging);
    signatures.add(ordinary);signatures.add(charging);
    change(.9,1,true); assert.equal(groups().length,0);
    change(.9,0); assert.equal(groups().length,5);
    p.lock(true); assert.equal(groups().length,0);
    p.display(true,true); m.tick(60000); assert.equal(groups().length,0);
    p.display(true,false); p.lock(false);assert.equal(groups().length,5);
    m.setPrefs({motion:false});
    change(.15,0); change(.2,1); assert.equal(groups().length,0);
    m.setPrefs({motion:true});assert.equal(groups().length,5);
    m.toggle(false);m.tick(3000);
    assert.equal(groups().length,0);
    assert.equal(p.repeats(),0); assert.equal(m.timers.size,0);
    assert.deepEqual(hidden(m),[false,false,false]);
  }
  assert.equal(signatures.size,6);
});

test('continuous switching through all six companions, Duo and switch off/on respects saved size',()=>{
  const m=boot({design:'Duo',scale:85,auto:false,offsetX:8});
  for(const scale of [85,70,100,130]){
    for(const character of choices('character')){
      const previous=panel(m);
      m.setPrefs({design:'Weeb',character,scale});
      assert.equal(weebGroups(m,previous).length,0);
      assert.equal(previous.window(),null);
      const root=panel(m);
      assert.equal(root.transform()[0],scale/100);
      assert.equal(root.transform()[3],scale/100);
      assert.equal(weebGroups(m,root).length,5);
      m.toggle(false);
      assert.equal(weebGroups(m,root).length,0);
      assert.equal(panels(m).length,0);
      m.toggle(true);
      assert.equal(panel(m).transform()[0],scale/100);
      assert.equal(weebGroups(m,panel(m)).length,5);
    }
    m.setPrefs({design:'Duo'});
    assert.equal(panel(m).transform()[0],scale/100);
    assert.deepEqual(displayed(m),['76%']);
  }
  m.toggle(false);m.tick(5000);
  assert.equal(m.timers.size,0);
  assert.deepEqual(hidden(m),[false,false,false]);
});

// Inspect the native timelines across views and sublayers without relying on
// the number or order of parts in a particular Aquarium illustration.
const aquariumCases=['Koi Garden','Abyss','Predator'];
function aquariumTracks(m,root=panel(m)) {
  const result=[];
  function visit(layer) {
    const group=layer?.animations?.get('volt.aquarium');
    if (group) result.push(group);
    for (const child of layer?.layers||[]) visit(child);
  }
  for (const view of m.walk(root)) visit(view.backing);
  return result;
}
test('Aquarium without a live sensor uses native motion with no idle callbacks or animation restarts',()=>{
  for (const tank of aquariumCases) {
    const m=boot({design:'Aquarium',tank});
    m.tick(1000);
    const initial=aquariumTracks(m);
    assert.ok(initial.length>0,tank);
    const callbacks=m.stats.timers;
    m.writes.length=0;
    m.tick(600000);
    assert.equal(m.stats.timers,callbacks,tank);
    assert.equal(m.writes.length,0,tank);
    for (let n=0;n<100;n++) { layout(m); event(m); }
    m.tick(500);
    assert.equal(m.timers.size,0,tank);
    assert.ok(!m.writes.some(w=>w.value==='volt.aquarium'),tank);
    const after=aquariumTracks(m);
    assert.equal(after.length,initial.length,tank);
    assert.ok(after.every((g,i)=>g===initial[i]),tank);
    m.toggle(false);
  }
});
test('Aquarium honors charging-only, Off and Low Power Mode while updating battery and radio readings',()=>{
  for (const tank of aquariumCases) {
    const m=boot({design:'Aquarium',tank,swim:'Charging only',percent:true});
    const running=()=>aquariumTracks(m).length>0;
    const change=state=>{ Object.assign(m.state,state); event(m); m.tick(300); };
    assert.equal(running(),false,tank);
    change({charging:1});
    assert.equal(running(),true,tank);
    change({saver:true,charge:.12});
    assert.equal(running(),false,tank);
    change({saver:false});
    assert.equal(running(),true,tank);
    change({charging:0});
    assert.equal(running(),false,tank);
    m.setPrefs({swim:'Always'});
    change({charge:.65});
    assert.equal(running(),true,tank);
    change({saver:true});
    assert.equal(running(),false,tank);
    m.setPrefs({swim:'Off'});
    change({saver:false,charging:1,charge:.47,wifi:-1,cell:2});
    assert.equal(running(),false,tank);
    assert.ok(displayed(m).some(text=>/47/.test(text)),tank);
    const label=m.make('STUIStatusBarStringView',[25,2,22,15],m.group);
    label.setText_('LTE'); change({charging:0});
    assert.ok(label.isHidden() && displayed(m).includes('LTE'),tank);
    label.removeFromSuperview();
    change({wifi:3,charge:.73,cell:4});
    assert.ok(!displayed(m).includes('LTE') && displayed(m).some(text=>/73/.test(text)),tank);
    assert.equal(running(),false,tank);
    m.setPrefs({swim:'Always'});
    assert.equal(running(),true,tank);
    m.toggle(false);
  }
});
test('Aquarium stops for lock, Always-On and dark screens and resumes with unchanged readings',()=>{
  for (const tank of aquariumCases) {
    const {m,p}=powerFixture();
    m.setPrefs({design:'Aquarium',tank,swim:'Always'});
    const running=()=>aquariumTracks(m).length>0;
    assert.ok(running(),tank);
    p.lock(true);
    assert.equal(running(),false,tank);
    p.display(true,true); m.tick(60000);
    assert.equal(running(),false,tank);
    p.display(true,false);
    assert.equal(running(),false,tank);
    p.lock(false);
    assert.ok(running(),tank);
    p.display(false);
    assert.equal(running(),false,tank);
    const reads=p.reads;
    m.tick(60000);
    assert.equal(p.reads,reads,tank);
    p.display(true);
    assert.ok(running(),tank);
    assert.equal(p.starts,0,tank);
    m.toggle(false);
  }
});
test('Aquarium animates only the visible Control Center row and retires detached rows',()=>{
  for (const tank of aquariumCases) {
    const m=boot({design:'Aquarium',tank},undefined,onMobile);
    for (const hide of [true,false]) {
      m.bar.setHidden_(hide); m.fire(m.bar.name,'setHidden:',m.bar,hide);
      assert.equal(aquariumTracks(m).length>0,!hide,tank);
    }
    const compact=controlRow(m), wide=controlRow(m,{wide:true}), cc=compact.cc;
    let mix=0;
    cc.expandedStatusBar=()=>wide.bar;
    cc.compactTrailingAlpha=()=>1-mix;
    cc.expandedTrailingAlpha=()=>mix;
    cc.addSubview_(wide.bar);
    m.fire(wide.bar.name,'didMoveToWindow',wide.bar);
    for (mix of [0,.25,.5,.9,1,.65,.15]) {
      m.fire(cc.name,'setExpandedTrailingAlpha:',cc,mix);
      compact.layout(); wide.layout(); m.tick(20);
      for (const row of [compact,wide]) {
        const visible=(row===wide)===(mix>=.5);
        assert.equal(!row.root().isHidden(),visible,tank);
        assert.equal(aquariumTracks(m,row.root()).length>0,visible,tank);
      }
    }
    const old=compact.root();
    compact.bar.removeFromSuperview(); m.fire(compact.bar.name,'didMoveToWindow',compact.bar);
    assert.equal(aquariumTracks(m,old).length,0,tank);
    assert.ok(aquariumTracks(m,wide.root()).length,tank);
    m.toggle(false);
  }
});
test('Aquarium clears old tracks across theme and switch changes and restores stock on disable',()=>{
  const m=boot({design:'Duo'});
  for (const tank of aquariumCases) {
    m.setPrefs({design:'Aquarium',tank});
    const old=panel(m);
    assert.ok(aquariumTracks(m,old).length,tank);
    m.toggle(false); m.tick(2000);
    assert.equal(aquariumTracks(m,old).length,0,tank);
    assert.equal(panels(m).length,0,tank);
    assert.deepEqual(hidden(m),[false,false,false]);
    assert.equal(m.timers.size,0,tank);
    m.toggle(true);
    const fresh=panel(m);
    assert.ok(aquariumTracks(m,fresh).length,tank);
    m.setPrefs({design:'Weeb'});
    assert.equal(aquariumTracks(m,fresh).length,0,tank);
    assert.equal(aquariumTracks(m).length,0,tank);
    assert.ok(weebGroups(m,panel(m)).length,tank);
    m.setPrefs({design:'Duo'});
    assert.equal(aquariumTracks(m).length,0,tank);
  }
  m.toggle(false);
});

const swimGroup=v=>v.backing?.animations?.get('volt.aquarium');
test('Aquarium keeps a single 62×22 readout across all eight colors with and without numbers',()=>{
  assert.deepEqual(choices('tank'),aquariumCases);
  assert.equal(choices('color').length,8);
  for(const tank of aquariumCases) {
    let decoded=0;
    const m=boot({design:'Aquarium',tank},undefined,x=>{
      const image=x.api.cls('UIImage'),read=image.imageWithData_;
      image.imageWithData_=data=>{decoded++;return read(data);};
    });
    const first=decoded;
    assert.equal(first,tank==='Abyss'?13:14);
    for(const color of choices('color')) for(const percent of [false,true]) {
      m.setPrefs({color,percent});
      const root=panel(m),[pool,shade,glass]=root.children;
      const [rear,sea,,actor]=pool.children;
      assert.deepEqual(root.frame().slice(2),[62,22]);
      assert.ok(root.clipsToBounds() && root.layer().cornerRadius()===11);
      assert.equal(actor.children[0].children.length,tank==='Abyss'?3:2);
      assert.notEqual(sea.image().bytes,rear.image().bytes);
      assert.equal(sea.image().mode,2);
      assert.equal(shade.image().mode,2);
      assert.equal(glass.image().mode,0);
      assert.equal(Buffer.from(glass.image().bytes,'base64').readUInt32BE(16),186);
      assert.equal(Buffer.from(glass.image().bytes,'base64').readUInt32BE(20),66);
      assert.deepEqual(displayed(m),percent?['76']:[]);
      assert.deepEqual(hidden(m),[true,true,true]);
      assert.equal(decoded,first);
      assert.ok(swimGroup(actor));
      for(const g of aquariumTracks(m)) for(const ch of g.animations) {
        assert.equal(ch.times[0],0); assert.equal(ch.times.at(-1),1);
        assert.equal(ch.values.length,ch.times.length);
        assert.ok(ch.values.every(Number.isFinite));
      }
    }
    m.toggle(false);
  }
});
test('Aquarium leaves wave headroom above 76 percent, stops hidden waves at zero, and shimmers at full',()=>{
  for(const tank of aquariumCases) {
    const m=boot({design:'Aquarium',tank});
    const [pool,,,gleam,value,bolt]=panel(m).children;
    const [rear,sea,fizz,actor]=pool.children;
    for(const [pct,charging] of [[50,0],[20,0],[0,0],[1,0],[0,1],[16,1],[98,1],[100,1],[100,0],[51,0]]) {
      Object.assign(m.state,{charge:pct/100,charging}); event(m); m.tick(300);
      const low=pct<=20 && !charging;
      assert.equal(value.text(),String(pct));
      assert.equal(sea.isHidden(),!pct);
      assert.equal(rear.isHidden(),!pct);
      assert.equal(!!swimGroup(sea),pct>0&&pct<100);
      assert.equal(!!swimGroup(rear),!low&&pct>0&&pct<100);
      assert.equal(!!swimGroup(fizz),!!charging&&pct<100);
      assert.equal(!!swimGroup(gleam),pct===100);
      assert.equal(!!pool.effects?.size,pct>0);
      assert.equal(fizz.isHidden(),!charging||pct===100);
      assert.equal(!!bolt.isHidden(),!charging);
      assert.equal(actor.alpha(),low ? .8 : 1);
      assert.equal(swimGroup(actor).duration,pct===100?9.6:low?14.4:charging?5.4:7.2);
      const y=sea.frame()[1];
      assert.ok(Math.abs(y+2.5-22*(1-pct/100)-Math.max(0,pct-76)*.14)<1e-5);
    }
    m.toggle(false);
  }
});
test('Changing transparency leaves motion intact, speed and resume preserve phase',()=>{
  for(const tank of aquariumCases) {
    const m=boot({design:'Aquarium',tank,color:'Original'});
    const root=panel(m),[,sea,,actor]=root.children[0].children,g=swimGroup(actor);
    m.tick(750);
    m.setPrefs({clarity:90});
    assert.equal(panel(m),root);
    assert.equal(swimGroup(actor),g);
    assert.ok(Math.abs(sea.alpha()-.1)<1e-5);
    m.setPrefs({speed:150,clarity:0});
    const h=swimGroup(actor);
    assert.equal(sea.alpha(),1);
    assert.equal(h.duration,4.8);
    const phase=((g.offset+.75)%g.duration)/g.duration;
    assert.ok(Math.abs(h.offset/h.duration-phase)<1e-5);
    m.setPrefs({swim:'Off'});
    assert.equal(aquariumTracks(m).length,0);
    m.tick(5000);m.setPrefs({swim:'Always',speed:50});
    const j=swimGroup(actor);
    assert.equal(j.duration,14.4);
    assert.ok(Math.abs(j.offset/j.duration-phase)<1e-5);
    m.toggle(false);
  }
});
test('Unavailable Aquarium effects fall back to working readings and leave no partial animations',()=>{
  for(const tank of aquariumCases){
    let attempts=0;
    const m=boot({design:'Aquarium',tank},undefined,x=>{
      const group=x.api.cls('CAAnimationGroup'),create=group.animation;
      group.animation=()=>{
        if (++attempts===3) throw Error('Unavailable effect');
        return create();
      };
    });
    m.state.charge=.51;event(m);layout(m);m.tick(500);
    assert.equal(attempts,3);
    assert.equal(aquariumTracks(m).length,0);
    assert.deepEqual(displayed(m),['51']);
    assert.equal(m.timers.size,0);
    m.toggle(false);
    const bare=boot({design:'Aquarium',tank},undefined,x=>{x.api.cls('UIImage').imageWithData_=undefined;});
    assert.deepEqual(displayed(bare),['76']);
    assert.equal(panel(bare).children[0].frame()[2],62*76/100);
    assert.equal(aquariumTracks(bare).length,0);
    bare.toggle(false);
    assert.deepEqual(hidden(bare),[false,false,false]);
  }
});

test('Aquarium stops and resumes when a status row fades without being hidden',()=>{
  for(const tank of aquariumCases) {
    const m=boot({design:'Aquarium',tank},undefined,onMobile);
    for(const alpha of [0,.75,0,1]){
      m.bar.setAlpha_(alpha);
      layout(m);m.tick(300);
      assert.equal(aquariumTracks(m).length>0,alpha>0,tank);
    }
    const a=controlRow(m),b=controlRow(m,{wide:true}),cc=a.cc;
    cc.expandedStatusBar=()=>b.bar;
    cc.compactTrailingAlpha=()=>a.bar.alpha();
    cc.expandedTrailingAlpha=()=>b.bar.alpha();
    cc.addSubview_(b.bar);
    m.fire(b.bar.name,'didMoveToWindow',b.bar);
    for(const mix of [0,.25,.5,1,0,1,0]){
      a.bar.setAlpha_(1-mix);b.bar.setAlpha_(mix);
      m.fire(cc.name,'setExpandedTrailingAlpha:',cc,mix);
      assert.equal(aquariumTracks(m,a.root()).length>0,mix<.5,tank);
      assert.equal(aquariumTracks(m,b.root()).length>0,mix>=.5,tank);
    }
    m.toggle(false);
  }
});

const waterEffects=(m,root=panel(m))=>m.walk(root).flatMap(v=>[...(v.effects||[])].map(e=>({v,e})));
test('UIKit fallback attaches only to the water, spray and glass glint',()=>{
  for(const tank of aquariumCases){
    const m=boot({design:'Aquarium',tank});
    const root=panel(m),[pool,,rim,glint,...readings]=root.children;
    const splash=pool.children.at(-1);
    const initial=waterEffects(m);
    assert.deepEqual(initial.map(({e})=>e.path),['layer.transform.rotation.z','center.x','center.x']);
    for(const {v,e} of initial) {
      assert.equal(e.type,0);
      assert.equal(e.min,-e.max);
      assert.ok(![root,rim,...readings].includes(v));
    }
    assert.equal(initial[0].v,pool);
    assert.equal(initial[1].v,splash);
    assert.equal(initial[2].v,glint);
    assert.ok(initial[0].e.max>.2 && initial[0].e.max<.28);
    assert.ok(initial[1].e.max>0 && initial[2].e.max<0);
    assert.equal(splash.isHidden(),false);
    m.tick(1000);m.writes.length=0;
    for(const pct of [.32,.51,.79,.88,.49]){
      m.state.charge=pct; event(m); layout(m);m.tick(300);
    }
    assert.equal(m.writes.filter(w=>w.key==='motion+'||w.key==='motion-').length,0);
    assert.ok(waterEffects(m).every(({e},i)=>e===initial[i].e));
    m.setPrefs({tilt:false});
    assert.equal(waterEffects(m).length,0);
    assert.equal(splash.isHidden(),true);
    assert.equal(swimGroup(splash),undefined);
    assert.ok(swimGroup(pool.children[3]));
    m.setPrefs({tilt:true});
    assert.equal(waterEffects(m).length,3);
    m.setPrefs({design:'Duo'});
    assert.equal(waterEffects(m,root).length,0);
    assert.equal(waterEffects(m).length,0);
    m.toggle(false);
  }
});
test('Tilt detaches at lock, darkness, Low Power Mode, charging-only idle and switch off',()=>{
  for(const tank of aquariumCases){
    const {m,p}=powerFixture();
    m.setPrefs({design:'Aquarium',tank,tilt:true});
    const root=panel(m),count=()=>waterEffects(m,root).length;
    const change=state=>{Object.assign(m.state,state);event(m);m.tick(300);};
    assert.equal(count(),3);
    p.lock(true);assert.equal(count(),0);
    p.display(true,true);m.tick(15000);assert.equal(count(),0);
    p.display(true,false);p.lock(false);assert.equal(count(),3);
    p.display(false);assert.equal(count(),0);
    p.display(true);assert.equal(count(),3);
    change({saver:true,charging:1});assert.equal(count(),0);
    change({saver:false});assert.equal(count(),3);
    m.setPrefs({swim:'Charging only'});
    change({charging:0});assert.equal(count(),0);
    change({charging:1});assert.equal(count(),3);
    m.setPrefs({swim:'Off'});assert.equal(count(),0);
    m.setPrefs({swim:'Always'});assert.equal(count(),3);
    m.toggle(false);m.tick(2000);
    assert.equal(count(),0);assert.equal(m.timers.size,0);
  }
});
test('Tilt unavailability or a partial UIKit attachment keeps regular swimming and no orphaned effects',()=>{
  for(const reason of ['missing','partial']){
    let attempts=0;
    const m=boot({design:'Aquarium',tank:'Predator'},undefined,x=>{
      const K=x.api.cls('UIInterpolatingMotionEffect'),alloc=K.alloc;
      if(reason==='missing')K.instancesRespondToSelector_=()=>false;
      else K.alloc=()=>{
        if(++attempts===2)throw Error('Unavailable motion effects');
        return alloc();
      };
    });
    for(const charging of [1,0,1]){
      m.state.charging=charging;event(m);m.tick(300);
      assert.equal(waterEffects(m).length,0);
      assert.ok(aquariumTracks(m).length);
      assert.ok(displayed(m).includes('76'));
    }
    assert.equal(attempts,reason==='missing'?0:2);
    m.toggle(false);
  }
});
test('Aquarium fish travel in both directions with a face-on pose and continuous loops',()=>{
  for(const tank of ['Koi Garden','Predator'])for(const percent of [true,false]){
    const m=boot({design:'Aquarium',tank,percent});
    const [pool]=panel(m).children, actor=pool.children[3], rig=actor.children[0];
    const [side,face]=rig.children;
    const values=(v,path)=>swimGroup(v).animations.find(a=>a.path===path).values;
    const dx=values(actor,'transform.translation.x');
    const w=values(side,'transform.scale.x'), front=values(face,'opacity');
    assert.ok(Math.max(...dx)-Math.min(...dx)>=(percent?18:30));
    assert.ok(w[0]>.95&&w[(w.length-1)/2]<-.95);
    for(const fraction of [.25,.75]){
      const ix=(w.length-1)*fraction;
      assert.ok(Math.abs(w[ix])<.005&&front[ix]>.99);
    }
    for(const v of [side,actor,face])for(const ch of swimGroup(v).animations){
      assert.ok(Math.abs(ch.values[0]-ch.values.at(-1))<.0001);
    }
    const before=rig.transform()[0];
    m.state.charge=.20; event(m);m.tick(300);
    assert.ok(rig.transform()[0]<before);
    m.toggle(false);
  }
});
test('Wave edges cover the entire glass aperture through the widest tilt',()=>{
  const m=boot({design:'Aquarium',tank:'Abyss'});
  const pool=panel(m).children[0];
  const limit=waterEffects(m)[0].e.max;
  for(const layer of pool.children.slice(0,2)){
    const [x,,width,height]=layer.frame();
    const tx=swimGroup(layer).animations[0].values;
    for(const a of [-limit,0,limit]){
      const radiusX=20*Math.cos(a)+11, radiusY=Math.abs(20*Math.sin(a))+11;
      for(const offset of tx){
        assert.ok(x+offset<=31-radiusX && x+offset+width>=31+radiusX);
        assert.ok(height-3.2>11+radiusY);
      }
    }
  }
  m.toggle(false);
});

const aquariums=['Aquarium','Toon Aquarium'];
const surfaceAngle=root=>{
  const t=root.children[0].transform()||[1,0];
  return Math.atan2(t[1],t[0]);
};
test('All six tanks respond to simulated accelerometer readings in both directions, including full charge',()=>{
  for(const design of aquariums) for(const tank of aquariumCases) {
    let d;
    const m=boot({design,tank},undefined,x=>{d=mockMotion(x);});
    const root=panel(m),frame=root.frame().slice();
    assert.equal(d.allocations,1);
    assert.equal(d.active,1);
    assert.equal(waterEffects(m).length,0);
    const roll=x=>{d.vector=[x,-Math.sqrt(1-x*x),0];m.tick(950);return surfaceAngle(root);};
    for(const charge of [.48,1,.1]){
      m.state.charge=charge;event(m);m.tick(300);
      assert.ok(roll(.28)<-.08,design+' '+tank+' right edge');
      assert.ok(roll(-.28)>.08,design+' '+tank+' left edge');
      assert.equal(roll(0),0);
      assert.deepEqual(root.frame(),frame);
      assert.deepEqual(displayed(m),[String(charge*100)]);
      assert.ok(root.children[0].children[1].frame()[1]+2.5>0);
    }
    m.toggle(false);
    assert.equal(d.active,0);
    assert.equal(d.stops,d.starts);
    assert.equal(m.timers.size,0);
  }
});
test('Quiet water backs off, suppresses noise and wakes for tilt without restarting swim tracks',()=>{
  let d;
  const m=boot({design:'Aquarium'},undefined,x=>{d=mockMotion(x);});
  const root=panel(m),[pool]=root.children,initial=aquariumTracks(m);
  m.tick(2000);m.writes.length=0;
  assert.equal(d.interval,.2);
  const before=d.reads;
  d.vector=[.008,-.99,.02];m.tick(5000);
  assert.equal(d.reads-before,25);
  assert.equal(m.writes.length,0);
  d.vector=[-.4,-.9,0];m.tick(350);
  assert.ok(surfaceAngle(root)>.18);
  assert.equal(d.interval,.05);
  assert.ok(aquariumTracks(m).every((a,i)=>a===initial[i]));
  const [spray,glint]=[pool.children.at(-1),root.children[3]];
  assert.ok(spray.center()[0]>37&&glint.center()[0]<31);
  m.setPrefs({tilt:false});
  assert.equal(d.active,0);assert.equal(surfaceAngle(root),0);
  assert.deepEqual(glint.center(),[31,11]);assert.ok(spray.isHidden());
  const reads=d.reads;
  m.tick(5000);assert.equal(d.reads,reads);
  assert.ok(aquariumTracks(m).length);
  m.toggle(false);
});
test('Tilt is shared across rows and stops for sleep, Low Power Mode, motion Off and non-aquarium themes',()=>{
  for(const design of aquariums){
    const {m,p}=powerFixture(),d=mockMotion(m);
    m.setPrefs({design,tank:'Abyss'});
    const x=controlRow(m);
    d.vector=[-.34,-.92,.01];m.tick(450);
    assert.equal(d.allocations,1);
    assert.equal(d.active,1);
    assert.ok(surfaceAngle(x.root())>.16);
    assert.deepEqual(m.walk(m.bar).filter(v=>v.tag()===73812041).map(surfaceAngle),[surfaceAngle(x.root())]);
    p.lock(true);assert.equal(d.active,0);
    const n=d.reads;
    p.display(true,true);m.tick(30000);assert.equal(n,d.reads);
    p.display(true,false);p.lock(false);assert.equal(d.active,1);
    p.display(false);assert.equal(d.active,0);
    p.display(true);assert.equal(d.active,1);
    x.bar.removeFromSuperview();m.fire(x.bar.name,'didMoveToWindow',x.bar);
    assert.equal(d.active,1);
    const change=state=>{Object.assign(m.state,state);event(m);m.tick(300);};
    change({saver:true});assert.equal(d.active,0);
    change({saver:false});assert.equal(d.active,1);
    m.setPrefs({swim:'Off'});assert.equal(d.active,0);
    m.setPrefs({swim:'Charging only'});assert.equal(d.active,0);
    change({charging:1});assert.equal(d.active,1);
    change({charging:0});assert.equal(d.active,0);
    m.setPrefs({swim:'Always'});assert.equal(d.active,1);
    m.setPrefs({design:'Weeb'});assert.equal(d.active,0);
    assert.equal(d.starts,d.stops);
    m.toggle(false);assert.equal(p.repeats(),0);
    const reads=d.reads;
    m.tick(2000);assert.equal(m.timers.size,0);assert.equal(d.reads,reads);
  }
});
test('Missing motion data falls back to device motion or native parallax with no abandoned polling',()=>{
  for(const mode of ['gravity','scalar','missing']){
    let d;
    const m=boot({design:'Aquarium'},undefined,x=>{
      d=mockMotion(x);d.vector=null;
      if(mode==='gravity') d.gravity={x:.39,y:-.88,z:0};
      if(mode==='scalar') d.angle=.48;
    });
    m.tick(3200);
    assert.equal(d.starts,2);
    if(mode==='missing'){
      assert.equal(d.active,0);assert.equal(m.timers.size,0);
      assert.equal(waterEffects(m).length,3);
      const reads=d.reads;m.tick(20000);assert.equal(d.reads,reads);
    }else{
      assert.equal(d.active,1);assert.equal(waterEffects(m).length,0);
      assert.ok(surfaceAngle(panel(m))<-.18);
    }
    assert.ok(aquariumTracks(m).length);
    m.toggle(false);assert.equal(d.active,0);
  }
});
test('Switching back and forth preserves the saved tank, scale, colors, and sensor cleanup',()=>{
  let d;
  const m=boot({design:'Duo',color:'Glacier',scale:85},undefined,x=>{d=mockMotion(x);});
  const sprites=new Set();
  for(const tank of aquariumCases) for(const design of aquariums){
    const old=panel(m);
    m.setPrefs({design,tank});
    const root=panel(m),pool=root.children[0];
    assert.equal(aquariumTracks(m,old).length,0);
    assert.equal(d.active,1);
    assert.equal(meterColor(root),'62DBFF');
    assert.equal(root.transform()[0],.85);
    sprites.add(m.walk(pool.children[3]).find(v=>v.image()?.bytes).image().bytes);
  }
  assert.equal(sprites.size,6);
  m.toggle(false);assert.equal(d.active,0);assert.equal(d.allocations,1);
  assert.deepEqual(hidden(m),[false,false,false]);
});

test('Tilt follows the screen orientation, stops on a silent hide and can resume',()=>{
  let d;
  const m=boot({design:'Aquarium'},undefined,x=>{d=mockMotion(x);});
  d.vector=[0,.38,-.92];d.orientation=3;
  m.tick(1350);assert.ok(surfaceAngle(panel(m))<-.2);
  d.orientation=4;m.tick(2100);assert.ok(surfaceAngle(panel(m))>.2);
  m.bar.setAlpha_(0);m.tick(1800);assert.equal(d.active,0);
  const reads=d.reads;m.tick(6000);assert.equal(d.reads,reads);
  m.bar.setAlpha_(1);layout(m);m.tick(350);assert.equal(d.active,1);
  assert.ok(m.logs.some(line=>line.includes('live tilt active')));
  m.toggle(false);assert.equal(d.active,0);
});
