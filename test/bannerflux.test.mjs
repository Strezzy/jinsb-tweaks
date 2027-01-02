// SPDX-License-Identifier: GPL-3.0-only
// Simulated JinSB callbacks and view hierarchy. This cannot test the UIKit
// compositor, native object lifetimes or SpringBoard stability on an iPhone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { inflateSync } from 'node:zlib';

const feed = JSON.parse(readFileSync(new URL('../repo.json', import.meta.url), 'utf8'));
const pkg = feed.packages.find(p => p.id === 'io.github.strezzy.bannerflux');
const script = process.env.BANNER_FLUX_SOURCE ? readFileSync(process.env.BANNER_FLUX_SOURCE, 'utf8') : pkg.script;
const jellyEffects = ['Glass Pill','Jelly'];
const jellyCases = jellyEffects.map(animation => ({animation}));
const parts = {
  Taffy:{taffy:2,capsule:1}, 'Water Balloon':{drop:[8,10],capsule:1}, Magnets:{magnet:2,spark:6},
  Slinky:{spring:5}, Ricochet:{trail:3,tether:1,capsule:1}, 'Bubble Bath':{bubble:10},
  Shockwave:{ring:3}, Whiplash:{wave:10}, Slingshot:{capsule:1,band:2,hook:2,socket:2,pearl:6},
  Domino:{domino:12}, Confetti:{capsule:1,confetti:14,streamer:6,pearl:4}
};
const motionEffects = Object.keys(parts);
const lensEffects = motionEffects.filter(name=>parts[name].capsule);
const motionCases = motionEffects.map(animation => ({animation}));
const rotationEffects = [...jellyEffects,...motionEffects];
const controller = 'NCNotificationShortLookViewController';
const bridge = {
  respondsToSelector_(sel) { return typeof this[sel.replaceAll(':', '_')] === 'function'; },
  isEqual_(v) { return this === v; }
};
const object = methods => Object.assign(Object.create(bridge), methods);
const rgba = (...components) => object({components, CGColor: () => components});
const image = (data, mode=0) => object({
  data, bytes:data.bytes, template:mode===2, renderingMode:()=>mode,
  imageWithRenderingMode_: next => image(data,next)
});
const font = size => object({pointSize: () => size, lineHeight: () => size+2});
const animation = path => object({
  path,
  setValues_(v) { this.values = Array.from(v); },
  setKeyTimes_(t) { this.times = Array.from(t); },
  setDuration_(d) { this.duration = d; },
  setAnimations_(a) { this.tracks = Array.from(a); }
});
export const walk = view => [view, ...view.children.flatMap(walk)];

export function phone({width = 402, height = 874, cut = [138,11,126,37],
                       host = 'SBBannerWindow', missing = [], rtl=false, ...overrides} = {}) {
  const prefs = Object.fromEntries(pkg.prefs.filter(p => p.key).map(p => [p.key, p.default]));
  Object.assign(prefs, overrides);
  const hooks = new Map(), timers = [], logs = [], windows = [], animations = [], gone = [], shapeTimes = [];
  let notify, switched, locked = false, lit = true, now = 0, sequence = 0;
  // Keep the random shard geometry reproducible across test runs.
  let seed = 12345;
  const math = Object.create(Math);
  math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const screen = object({ _exclusionArea: () => cut && object({rect: () => cut}) });
  const scene = object({screen: () => screen});
  function tick(seconds) {
    const end = now + Math.round(1000 * seconds);
    for (let n=0; ; n++) {
      timers.sort((a,b) => a.at-b.at);
      const job = timers[0];
      const due = job && job.at <= end;
      now = due ? job.at : end;
      for (const {layer, key, animation, at} of animations) {
        if (at + animation.duration <= now/1000 && layer.animations.get(key) === animation)
          layer.animations.delete(key);
      }
      if (!due) return;
      assert.ok(n < 1000, 'runaway timer');
      timers.shift().fn();
    }
  }

  class View {
    constructor(name, frame = [0,0,0,0]) {
      this.name = name;
      this.props = {frame, hidden:false, alpha:1, opacity:1, userInteractionEnabled:true,
                    clipsToBounds:false, transform:[1,0,0,1,0,0], effectiveUserInterfaceLayoutDirection:Number(rtl),
                    cornerRadius:0, shadowOpacity:0, backgroundHidden:false};
      this.children = [];
      this.animations = new Map();
    }
    class() { return this.name; }
    isKindOfClass_(k) {
      return this.name === k.name || k.name === 'UIView' ||
        (k.name === 'UILabel' && this.name.endsWith('Label'));
    }
    isHidden() { return this.hidden(); }
    isBackgroundHidden() { return this.backgroundHidden(); }
    initWithWindowScene_() { windows.push(this); this.setHidden_(true); return this; }
    initWithEffect_(effect) { this.effect=effect; return this; }
    initWithImage_(image) { this.props.image=image; return this; }
    setRootViewController_(vc) {
      this.root?.removeFromSuperview();
      this.root = vc?.view();
      if (this.root) this.addSubview_(this.root);
    }
    screen() { return screen; }
    windowScene() { return scene; }
    window() { return windows.includes(this) ? this : this.parent?.window() ?? null; }
    superview() { return this.parent ?? null; }
    subviews() { return this.children.slice(); }
    isDescendantOfView_(v) { return v === this || !!this.parent?.isDescendantOfView_(v); }
    removeFromSuperview() {
      if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1);
      this.parent = null;
    }
    insertSubview_atIndex_(v, index) {
      v.removeFromSuperview();
      this.children.splice(index,0,v);
      v.parent = this;
    }
    insertSubview_belowSubview_(v, ref) { this.insertSubview_atIndex_(v, this.children.indexOf(ref)); }
    addSubview_(v) { this.insertSubview_atIndex_(v, this.children.length); }
    bounds() { return [0,0,...this.frame().slice(2)]; }
    center() {
      const [x,y,w,h]=this.frame();
      return [x+w/2,y+h/2];
    }
    setCenter_([x,y]) {
      const [,,w,h]=this.frame();
      this.setFrame_([x-w/2,y-h/2,w,h]);
    }
    convertRect_toView_([x,y,w,h], to) {
      for (let v=this; v; v=v.parent) { x+=v.frame()[0]; y+=v.frame()[1]; }
      for (let v=to; v; v=v.parent) { x-=v.frame()[0]; y-=v.frame()[1]; }
      return [x,y,w,h];
    }
    convertRect_fromView_(rect,from) { return (from || this.window()).convertRect_toView_(rect,this); }
    setNeedsLayout() {}
    traitCollection() { return object({userInterfaceStyle: () => 2}); }
    layer() { return this.backing ??= Object.assign(new View('CALayer'), {view:this}); }
    addSublayer_(l) { this.addSubview_(l); }
    removeFromSuperlayer() { this.removeFromSuperview(); }
    addAnimation_forKey_(animation, key) {
      this.animations.set(key,animation);
      animations.push({layer:this, key, animation, at:now/1000});
    }
    animationForKey_(key) { return this.animations.get(key) ?? null; }
    removeAnimationForKey_(key) { this.animations.delete(key); }
  }
  Object.assign(View.prototype, bridge);
  for (const key of ('frame hidden alpha opacity opaque shadowOpacity borderWidth borderColor cornerRadius cornerConfiguration backgroundColor backgroundHidden ' +
    'clipsToBounds transform userInteractionEnabled autoresizingMask overrideUserInterfaceStyle text textColor textAlignment font image tintColor ' +
    'adjustsFontSizeToFitWidth minimumScaleFactor effectiveUserInterfaceLayoutDirection ' +
    'windowLevel fillColor strokeColor path lineWidth numberOfLines maximumNumberOfSecondaryTextLines').split(' ')) {
    View.prototype[key] = function() { return this.props[key]; };
    View.prototype['set' + key[0].toUpperCase() + key.slice(1) + '_'] = function(v) {
      this.props[key] = Array.isArray(v) ? Array.from(v) : v;
    };
  }
  function make(name, frame, parent) {
    if (name === 'CAShapeLayer') shapeTimes.push(now);
    const v = new View(name, frame);
    if (name.endsWith('Label')) {
      v.setTextAlignment_(4); // NSTextAlignmentNatural
      v.setFont_(font(name==='NCDateLabel'?14:16));
      v.setAdjustsFontSizeToFitWidth_(false);
      v.setMinimumScaleFactor_(0);
      v.setNumberOfLines_(1);
      v.sizeThatFits_ = ([w,h]) => [Math.min(w,(v.text()?.length || 0)*8),Math.min(h,v.font().lineHeight())];
    }
    parent?.addSubview_(v);
    return v;
  }
  const win = make(host, [0,0,width,height]);
  windows.push(win);
  const shared = members => ({sharedInstance: () => object(members)});
  const classes = {
    SBLockScreenManager: shared({isUILocked: () => locked, isLockScreenVisible: () => locked}),
    SBBacklightController: shared({screenIsOn: () => lit}),
    UIApplication: {sharedApplication: () => object({keyWindow: () => win, windows: () => windows})},
    UIScreen: {mainScreen: () => screen},
    UIViewController: {new() {
      const root = make('UIView', win.bounds());
      return object({view: () => root});
    }},
    UIColor: {colorWithRed_green_blue_alpha_: rgba, clearColor: () => rgba(0,0,0,0),
              whiteColor: () => rgba(1,1,1,1), blackColor: () => rgba(0,0,0,1)},
    NSData: {alloc: () => object({
      initWithBase64EncodedString_options_: base64 => object({base64,bytes:Buffer.from(base64,'base64')})
    })},
    UIImage: {_applicationIconImageForBundleIdentifier_format_scale_: () => image({}),
              imageWithData_: image},
    UIFont: {boldSystemFontOfSize_: font, systemFontOfSize_: font},
    UICornerConfiguration: {capsuleConfigurationWithMaximumRadius_: radius => object({radius})},
    UIGlassEffect: {effectWithStyle_: style => object({kind:'glass',style})},
    UIBlurEffect: {effectWithStyle_: () => object({kind:'blur'})},
    CAKeyframeAnimation: {animationWithKeyPath_: animation},
    CAAnimationGroup: {animation: () => animation()},
    CAShapeLayer: {layer: () => make('CAShapeLayer')},
    UIBezierPath: {bezierPath: () => object({
      points: [], moveToPoint_(p) { this.points.push(p); }, addLineToPoint_(p) { this.points.push(p); },
      closePath() {}, CGPath() { return this.points; }
    })}
  };
  const cache = new Map();
  function cls(name) {
    if (missing.includes(name)) return null;
    if (!cache.has(name)) cache.set(name, object({
      name, alloc: () => make(name), new: () => make(name),
      instancesRespondToSelector_: sel => !missing.includes(sel), ...classes[name]
    }));
    return cache.get(name);
  }
  function invoke(name, sel, self, orig, ...args) {
    const hook = hooks.get(name + '.' + sel);
    return hook ? hook(self,orig,...args) : orig(...args);
  }
  function banner({frame = [12,62,width-24,80], lines = 6, app = 'com.apple.MobileSMS',
                   parent = win, reentrant = false, basic = false, iconClass = 'NCBadgedIconView'} = {}) {
    const root = make('UIView', frame, parent);
    const look = make('NCNotificationShortLookView', root.bounds(), root);
    const platter = make('NCPlatterView', look.bounds(), look);
    const material = make('MTMaterialView', platter.bounds(), platter);
    const content = make('NCNotificationSeamlessContentView', platter.bounds(), platter);
    const w = frame[2];
    let icon, title, date;
    if (!basic) {
      icon = make(iconClass, [12,17,40,40], content);
      title = make('UILabel', [64,10,w-128,18], content);
      title.setText_('Messages');
      date = make('NCDateLabel', [w-52,10,36,18], content);
      date.setText_('now');
      date.setTextAlignment_(2);
    }
    const body = make('NCNotificationBodyLabel', [64,30,w-88,18*Math.min(lines,2)], content);
    body.setText_(lines===1 ? 'See you soon.' : 'A longer message. '.repeat(lines*2));
    platter.layer().setShadowOpacity_(0.35);
    look.setMaximumNumberOfSecondaryTextLines_(2);
    body.setNumberOfLines_(2);
    body.sizeThatFits_ = ([w,h]) => [Math.min(w,body.text().length*8), Math.min(h, 18*Math.min(lines,body.numberOfLines() || lines))];
    const original = new Map();
    function saveLayout() {
      original.clear();
      for (const v of walk(root)) original.set(v,{
        frame:v.frame().slice(), center:v.center(), transform:v.transform().slice(), clipsToBounds:v.clipsToBounds(),
        textAlignment:v.textAlignment(), hidden:v.isHidden(), alpha:v.alpha(),
        fit:v.adjustsFontSizeToFitWidth(), minimum:v.minimumScaleFactor()
      });
    }
    saveLayout();
    const id = ++sequence;
    const request = object({sectionIdentifier: () => app, notificationIdentifier: () => String(id)});
    const calls = [];
    const vc = object({viewIfLoaded: () => root, notificationRequest: () => request,
      _updatePreferredContentSize() { if (reentrant) fire('viewDidLayoutSubviews'); }
    });
    function fire(sel, ...args) {
      if (!calls.length) saveLayout(); // Include any customizations made before the first callback.
      return invoke(controller, sel, vc, (...args) => { calls.push({sel,args}); }, ...args);
    }
    if (reentrant) {
      const insert = platter.insertSubview_atIndex_.bind(platter);
      platter.insertSubview_atIndex_ = (...args) => { insert(...args); fire('viewDidLayoutSubviews'); };
    }
    function show() {
      fire('viewWillAppear:',true);
      fire('viewIsAppearing:',true);
      fire('viewDidLayoutSubviews');
      fire('viewDidAppear:',true);
    }
    function hide() {
      fire('viewWillDisappear:',true);
      root.removeFromSuperview();
      fire('viewDidDisappear:',true);
    }
    return {root, look, platter, material, content, icon, title, date, body, original,
            vc, request, calls, fire, show, hide};
  }
  vm.runInNewContext(script, {
    cls, pref: k => prefs[k], onPrefs: fn => { notify = fn; }, onSwitch: fn => { switched = fn; },
    hook(name,sel,fn) { hooks.set(name + '.' + sel,fn); return true; },
    after: (s,fn) => timers.push({at:now+Math.round(1000*s),fn}),
    whenGone: (...args) => gone.push(args), log: s => logs.push(s),
    Date: class extends Date { static now() { return 1000000 + now; } }, Math: math
  }, {timeout:1000});
  return {win, windows, banner, make, tick, hooks, timers, logs, animations, gone, shapeTimes,
    change(fields) { Object.assign(prefs, fields); notify(); },
    setCut(value) { cut = value; },
    toggle(value) { switched(value); },
    lock(value) {
      locked = value;
      invoke('SBLockScreenManager', '_sendUILockStateChangedNotification', null, () => {});
    },
    screenOn(value) {
      lit = value;
      invoke('SBBacklightController', '_notifyObserversDidTransitionToBacklightState:source:', null, () => {}, value,0);
    }
  };
}

const taps = b => b.calls.filter(c => c.sel === '_handleTapOnView:');
const shards = p => p.animations.filter(a => a.key === 'bannerflux.fracture');
function readable(b) {
  for (const v of [b.root,b.look,b.platter,b.content,b.body,b.icon,b.title].filter(Boolean)) {
    assert.equal(v.isHidden(), false, v.name);
    assert.equal(v.alpha(), 1, v.name);
    assert.equal(v.layer().opacity(), 1, v.name);
  }
  assert.equal(b.look.userInteractionEnabled(), true);
  assert.ok(b.body.isDescendantOfView_(b.look));
}
function oneBanner(p,b) {
  readable(b);
  assert.ok(p.win.children.at(-1) === b.root);
  assert.ok(p.win.children.length <= 2);
  if (p.win.children.length === 2) assert.equal(p.win.children[0].userInteractionEnabled(), false);
}
function restored(b) {
  readable(b);
  assert.equal(b.material.isHidden(), false);
  assert.equal(b.platter.isBackgroundHidden(), false);
  assert.equal(b.platter.layer().shadowOpacity(), 0.35);
  assert.equal(b.look.maximumNumberOfSecondaryTextLines(), 2);
  assert.equal(b.body.numberOfLines(), 2);
  const native = walk(b.root);
  assert.equal(native.length, b.original.size);
  assert.ok(native.every(v => b.original.has(v)));
  for (const v of [b.icon,b.title,b.date,b.body].filter(Boolean)) {
    const orig=b.original.get(v);
    assert.deepEqual(v.frame(),orig.frame,v.name+' frame');
    assert.deepEqual(v.transform(),orig.transform,v.name+' transform');
    assert.equal(v.textAlignment(),orig.textAlignment,v.name+' alignment');
    assert.equal(v.adjustsFontSizeToFitWidth(),orig.fit,v.name+' font fitting');
    assert.equal(v.minimumScaleFactor(),orig.minimum,v.name+' minimum font scale');
    assert.equal(v.isHidden(),orig.hidden,v.name+' visibility');
    assert.equal(v.alpha(),orig.alpha,v.name+' alpha');
  }
  for (const v of native) {
    assert.equal(v.layer().animations.size, 0, v.name + ' still animated');
    assert.equal(v.clipsToBounds(),b.original.get(v).clipsToBounds,v.name+' clipping');
  }
}
function idle(p) {
  p.tick(5);
  assert.deepEqual(p.logs, []);
  assert.equal(p.timers.length, 0);
  assert.equal(p.windows.filter(w => !w.isHidden()).length, 1);
  assert.equal(walk(p.win).length, 1);
}

test('Dynamic Island is the only presentation and defaults to Jelly', () => {
  assert.ok(!pkg.prefs.some(p => p.key === 'island'));
  assert.doesNotMatch(JSON.stringify(pkg.prefs),/Classic Notification|Include in Random|Soft Bounce/i);
  const effect = pkg.prefs.find(p => p.key === 'animation');
  assert.equal(effect.kind, 'choice');
  assert.deepEqual(effect.options, [...rotationEffects,'Random']);
  assert.equal(effect.default, 'Jelly');
  const fade = pkg.prefs.find(p => p.key === 'fadeIsland');
  assert.equal(fade.kind,'switch');
  assert.equal(fade.default,true);
});

test('Glass Pill and Jelly forward UIKit callbacks and preserve one copy of native content', () => {
  for (const settings of jellyCases) {
    const p = phone(settings), b = p.banner({lines:1});
    b.show();
    p.tick(1.5);
    assert.ok(p.animations.length);
    assert.ok(b.material.isHidden() || b.platter.isBackgroundHidden());
    const labels=walk(p.win).filter(v => v.name.endsWith('Label'));
    assert.equal(labels.length,3);
    assert.ok([b.title,b.date,b.body].every(v => labels.includes(v)));
    readable(b);
    b.fire('_handleTapOnView:', b.look);
    assert.equal(taps(b)[0].args[0], b.look);
    b.hide();
    assert.deepEqual(b.calls.map(c => c.sel), ['viewWillAppear:', 'viewIsAppearing:',
      'viewDidLayoutSubviews', 'viewDidAppear:', '_handleTapOnView:', 'viewWillDisappear:', 'viewDidDisappear:']);
    for (const c of b.calls.filter(c => c.sel.endsWith('Appear:') || c.sel.endsWith('Disappear:')))
      assert.deepEqual(c.args, [true]);
    restored(b);
    idle(p);
  }
});

test('clipped messages expand once and the next tap opens the original notification', () => {
  const p = phone(), b = p.banner({reentrant:true});
  b.show();
  p.tick(1);
  b.fire('_handleTapOnView:', b.look);
  assert.equal(taps(b).length, 0);
  assert.ok(b.look.maximumNumberOfSecondaryTextLines() >= 6);
  assert.equal(b.body.numberOfLines(), 2);
  b.fire('_handleTapOnView:', b.look);
  assert.equal(taps(b).length, 1);
  p.change({expand:false});
  assert.equal(b.look.maximumNumberOfSecondaryTextLines(), 2);
  b.fire('_handleTapOnView:', b.look);
  assert.equal(taps(b).length, 2);
  b.hide();
  restored(b);
  idle(p);
});

test('an unsupported text measurement restores the line count and forwards the tap', () => {
  const p = phone(), b = p.banner();
  b.show();
  b.body.sizeThatFits_ = () => { throw Error('measurement unavailable'); };
  b.fire('_handleTapOnView:', b.look);
  assert.equal(taps(b).length, 1);
  assert.equal(b.body.numberOfLines(), 2);
  p.toggle(false);
  restored(b);
});

test('Lock Screen and Notification Center copies never receive banner effects', () => {
  for (const host of ['CSCoverSheetWindow','SBLockScreenWindow','SBNotificationCenterWindow','ListWindow','UIWindow']) {
    const p = phone({host}), b = p.banner();
    b.show();
    b.fire('_handleTapOnView:', b.look);
    assert.equal(taps(b).length, 1);
    restored(b);
    b.hide();
    assert.equal(p.animations.length, 0, host);
    idle(p);
  }
});

test('a banner host in a generic window is supported even with no glass effect class', () => {
  const p = phone({host:'UIWindow', missing:['UIGlassEffect']});
  const parent = p.make('BNBannerHostView', p.win.bounds(), p.win);
  const b = p.banner({parent,app:'org.example.unknown'});
  b.show();
  p.tick(1);
  assert.ok(p.animations.length);
  readable(b);
  b.hide();
  restored(b);
  parent.removeFromSuperview();
  idle(p);
});

test('a material view containing native labels remains visible', () => {
  const p = phone(), b = p.banner();
  b.material.addSubview_(b.content);
  b.show();
  p.tick(1);
  readable(b);
  assert.equal(b.material.isHidden(), false);
  b.hide();
  restored(b);
  idle(p);
});

test('power changes and disable immediately clean up active banners and suppress previews', () => {
  for (const stop of [p => p.lock(true), p => p.screenOn(false), p => p.toggle(false)]) {
    const p = phone(), b = p.banner();
    b.show();
    assert.ok(p.animations.length);
    stop(p);
    restored(b);
    const count = p.animations.length;
    p.change({test:true});
    b.hide();
    const next = p.banner();
    next.show();
    restored(next);
    next.hide();
    idle(p);
    assert.equal(p.animations.length, count);
  }
});

test('reentrant layout and repeated appearance keep a single decoration', () => {
  const p = phone(), b = p.banner({reentrant:true});
  b.show();
  p.tick(1);
  const count = p.animations.length;
  assert.ok(count);
  for (let i=0; i<20; i++) b.fire('viewDidLayoutSubviews');
  b.fire('viewDidAppear:',true);
  p.change({test:true});
  assert.equal(p.animations.length, count);
  assert.equal(p.windows.length, 1);
  readable(b);
  b.hide();
  restored(b);
  idle(p);
});

test('canceling dismissal preserves the real view and cancels temporary effects', () => {
  for (const settings of jellyCases) {
    const p = phone(settings), b = p.banner();
    b.show();
    p.tick(1);
    b.fire('viewWillDisappear:',true);
    p.tick(0.05);
    b.fire('viewDidAppear:',true);
    p.tick(1);
    oneBanner(p,b);
    assert.ok(b.material.isHidden() || b.platter.isBackgroundHidden());
    assert.equal(p.windows.filter(w => !w.isHidden()).length, 1);
    p.toggle(false);
    restored(b);
    b.hide();
    idle(p);
  }
});

test('replacement notifications survive out-of-order cleanup of the previous banner', () => {
  const p = phone(), first = p.banner();
  first.show();
  p.tick(0.05);
  const second = p.banner({app:'com.apple.mobilemail'});
  second.show();
  first.hide();
  p.tick(1);
  restored(first);
  oneBanner(p,second);
  assert.ok(second.material.isHidden() || second.platter.isBackgroundHidden());
  second.hide();
  restored(second);
  idle(p);
});

test('24 finite, animated shards only on Glass Pill dismissal', () => {
  for (const settings of jellyCases) {
    const p = phone(settings), b = p.banner();
    b.show();
    p.tick(1);
    assert.equal(shards(p).length, 0);
    b.hide();
    idle(p);
    assert.equal(shards(p).length, settings.animation === 'Glass Pill' ? 24 : 0);
    for (const {layer,animation} of shards(p)) {
      assert.ok(layer.path().length >= 3 && layer.path().flat().every(Number.isFinite));
      assert.ok(animation.duration > 0 && animation.duration < 2);
      for (const {values,times} of animation.tracks) {
        assert.ok(values.every(Number.isFinite));
        assert.equal(values.length, times.length);
        assert.equal(times[0], 0);
        assert.equal(times.at(-1), 1);
        assert.ok(times.every((v,i) => !i || v > times[i-1]));
      }
    }
  }
});

test('Glass Pill prepares at most four shards per batch outside the lifecycle hooks', () => {
  const p = phone({animation:'Glass Pill'}), b = p.banner();
  b.show();
  assert.equal(p.shapeTimes.length, 0);
  p.tick(1);
  assert.equal(p.shapeTimes.length, 24);
  for (const t of new Set(p.shapeTimes)) assert.ok(p.shapeTimes.filter(n => n === t).length <= 4);
  b.hide();
  idle(p);
  assert.equal(p.shapeTimes.length, 24);
  assert.equal(shards(p).length, 24);
});

test('early dismissal and lock discard incomplete Glass Pill batches', () => {
  for (const lock of [false,true]) {
    const p = phone({animation:'Glass Pill'}), b = p.banner();
    b.show();
    p.tick(0.08);
    const partial = p.shapeTimes.length;
    assert.ok(partial > 0 && partial < 24);
    if (lock) p.lock(true);
    b.hide();
    restored(b);
    idle(p);
    assert.equal(p.shapeTimes.length, partial);
    assert.equal(shards(p).length, 0);
    if (!lock) checkBubble(motion(p)[1], [138,11,126,37],true);
  }
});

test('preview is touch-through, synthetic, and cycles examples on both switch edges', () => {
  const apps = ['Messages','Mail','YouTube','Podcasts','Snapchat','Instagram'];
  for (const options of [{}, {island:false}]) {
    const p = phone(options);
    for (let i=0; i<apps.length; i++) {
      p.change({test:i%2 === 0});
      const visible = p.windows.filter(w => !w.isHidden()).flatMap(walk);
      const labels = visible.filter(v => v.name === 'UILabel');
      assert.equal(labels.length, 3);
      assert.ok(labels.some(l=>l.text()===apps[i]));
      assert.ok(labels.some(l=>/Test notification/i.test(l.text())));
      for (const label of labels) {
        let passes = false;
        for (let v=label; v; v=v.parent) if (!v.userInteractionEnabled()) passes = true;
        assert.ok(passes);
      }
      idle(p);
    }
    assert.ok(p.windows.length <= 2, 'one reusable preview window');
    assert.ok(p.gone.length <= 2, 'preview cleanup must stay bounded');
  }
});

test('live bursts do not allocate windows or accumulate per-notification cleanup registrations', () => {
  for (const settings of jellyCases) {
    const p = phone(settings);
    for (let i=0; i<80; i++) {
      const b = p.banner();
      b.show();
      p.tick(0.6);
      b.hide();
      p.tick(2);
      restored(b);
      assert.equal(walk(p.win).length, 1);
      assert.equal(p.timers.length, 0);
    }
    idle(p);
    assert.equal(p.windows.length, 1);
    assert.ok(p.gone.length <= 2, 'registered ' + p.gone.length + ' cleanup callbacks');
    assert.equal(shards(p).length, settings.animation === 'Glass Pill' ? 80*24 : 0);
  }
});

test('an unmeasured banner holds the stock view until valid layout before didAppear', () => {
  const p = phone(), b = p.banner({frame:[12,-80,378,80]});
  b.platter.setFrame_([0,0,0,0]);
  b.fire('viewWillAppear:',true);
  b.fire('viewIsAppearing:',true);
  b.fire('viewDidLayoutSubviews');
  p.tick(0.06);
  const tracks = [...b.root.layer().animations.values()].flatMap(a => a.tracks || [a]);
  assert.ok(tracks.some(t => t.path === 'opacity' && t.values[0] === 0 && t.values[1] === 0));
  b.root.setFrame_([12,62,378,80]);
  b.platter.setFrame_(b.look.bounds());
  b.fire('viewDidLayoutSubviews');
  const n = p.animations.length;
  const backdrop = p.win.children.find(v => v !== b.root);
  assert.ok(backdrop && p.animations.some(a => a.layer.view?.isDescendantOfView_(backdrop)));
  p.tick(0.22);
  b.fire('viewDidAppear:',true);
  assert.equal(p.animations.length, n);
  p.tick(1);
  oneBanner(p,b);
  b.hide();
  restored(b);
  idle(p);
});

test('an unmeasured banner cannot stay suppressed when the next layout never arrives', () => {
  const p = phone(), b = p.banner();
  b.platter.setFrame_([0,0,0,0]);
  b.fire('viewWillAppear:',true);
  b.fire('viewIsAppearing:',true);
  p.tick(0.5);
  restored(b);
  b.hide();
  idle(p);
});

test('a late attachment hides the stock view before the native animator starts', () => {
  const p = phone(), b = p.banner();
  b.root.removeFromSuperview();
  b.fire('viewWillAppear:',true);
  assert.equal(p.animations.length, 0);
  p.win.addSubview_(b.root);
  const transition = p.hooks.get('SBBannerCustomTransitionAnimator.animateTransition:');
  const context = {};
  let calls = 0;
  transition({}, received => {
    calls++;
    assert.equal(received, context);
    const tracks = [...b.root.layer().animations.values()].flatMap(a => a.tracks || [a]);
    assert.ok(tracks.some(t => t.path === 'opacity' && t.values[0] === 0));
    oneBanner(p,b);
  }, context);
  assert.equal(calls, 1);
  const count = p.animations.length;
  b.fire('viewIsAppearing:',true);
  b.fire('viewDidLayoutSubviews');
  b.fire('viewDidAppear:',true);
  assert.equal(p.animations.length, count);
  p.tick(1);
  readable(b);
  b.hide();
  restored(b);
  idle(p);
});

test('incoming notification interrupts synthetic content and stale preview timers', () => {
  const p = phone({animation:'Glass Pill'});
  p.change({test:true});
  p.tick(0.1);
  const b = p.banner();
  b.show();
  p.tick(4);
  assert.equal(p.windows.filter(w => !w.isHidden()).length, 1);
  const labels = walk(p.win).filter(v => v.name === 'UILabel');
  assert.equal(labels.length,1);
  assert.ok(labels[0]===b.title);
  assert.equal(shards(p).length, 0);
  readable(b);
  b.hide();
  idle(p);
});

const motion = (p,name='island') => p.animations.filter(a => a.key === 'bannerflux.'+name);
const track = (entry,path) => entry.animation.tracks.find(t => t.path === path);
function close(value, target) {
  assert.ok(Math.abs(value-target)<1e-6, value + ' vs ' + target);
}
function checkBubble(entry, cut, reverse=false) {
  const {view} = entry.layer;
  const [x,y,w,h] = view.frame();
  const xs = track(entry,'position.x'), ys = track(entry,'position.y');
  const sx = track(entry,'transform.scale.x'), sy = track(entry,'transform.scale.y');
  const roll = track(entry,'transform.rotation.z');
  assert.deepEqual(xs.times, sx.times);
  assert.deepEqual(ys.times, sy.times);
  assert.deepEqual(xs.times, ys.times);
  if (roll) assert.deepEqual(roll.times,xs.times);
  const widths = sx.values.map(n=>n*w), heights = sy.values.map(n=>n*h);
  assert.equal(y,cut[1]);
  assert.ok(w>cut[2] && h>cut[3]);
  for (let i=0;i<ys.times.length;i++) {
    // Rotate the offset from layer center to the middle of its top edge.
    const angle = roll?.values[i] ?? 0;
    close(ys.values[i]-Math.cos(angle)*heights[i]/2, cut[1]);
    if (cut[0]+cut[2]/2 === x+w/2) close(xs.values[i]+Math.sin(angle)*heights[i]/2, x+w/2);
    assert.ok(xs.values[i]-widths[i]/2 >= -.01);
    assert.ok(widths[i] >= cut[2]-.01 && heights[i] >= cut[3]-.01);
  }
  const small = reverse?-1:0, big = reverse?0:-1;
  close(xs.values.at(small)-widths.at(small)/2,cut[0]);
  close(widths.at(small),cut[2]);
  close(heights.at(small),cut[3]);
  close(xs.values.at(big)-widths.at(big)/2,x);
  close(widths.at(big),w);
  close(heights.at(big),h);
  if (!reverse) {
    assert.equal(entry.animation.duration,1.18);
    assert.ok(roll);
    close(roll.values[0],0);
    close(roll.values.at(-1),0);
  } else {
    assert.equal(roll,undefined);
  }
}

const tracksOf = entry => entry.animation.tracks.map(t => [t.path,t.values,t.times,t.duration]);

// Sample the linear segments between Core Animation keyframes as well as the knots.
function sampleTrack({values,times,duration}, seconds) {
  const progress = seconds/duration;
  const i = times.findIndex(t => t >= progress);
  if (i < 0) return values.at(-1);
  if (i === 0) return values[0];
  const f = (progress-times[i-1])/(times[i]-times[i-1]);
  return values[i-1]+f*(values[i]-values[i-1]);
}

test('Island Jelly alternates stretch, squash and roll before settling', () => {
  const p=phone(), b=p.banner();
  b.show();
  const [entry]=motion(p);
  const sx=track(entry,'transform.scale.x'), sy=track(entry,'transform.scale.y');
  const roll=track(entry,'transform.rotation.z');
  assert.ok(Math.max(...roll.values)>.025 && Math.min(...roll.values)<-.025);
  // Count opposing width and height changes, ignoring near-neutral frames.
  const beats=[];
  for (const [i,y] of sy.values.entries()) {
    const x=sx.values[i];
    const beat = y>1.02 && x<.995 ? 1 : y<.98 && x>1.002 ? -1 : 0;
    if (beat && beat!==beats.at(-1)) beats.push(beat);
  }
  assert.ok(beats.length>=4);
  const swings=roll.values.filter(n=>Math.abs(n)>.004);
  assert.ok(swings.filter((n,i)=>i && n*swings[i-1]<0).length>=3);
  for (const t of [sx,sy,roll]) {
    const center=t===roll ? 0 : 1;
    close(t.values.at(-1),center);
    assert.ok(Math.abs(t.values.at(-2)-center)<.04);
  }
  p.tick(1.21);
  assert.equal(b.root.layer().animations.size,0);
  b.hide();
  restored(b);
  idle(p);
});

test('rotated Island Jelly stays on screen at 120 Hz across compact and fallback sizes', () => {
  const layouts=[{lines:1},{lines:2},{basic:true},{basic:true,height:180}];
  for (const width of [393,402,430]) for (const {height=74,...layout} of layouts) {
    const cut=[(width-126)/2,11,126,37];
    const p=phone({width,cut}), b=p.banner({...layout,frame:[12,58,width-24,height]});
    b.show();
    const [entry]=motion(p);
    checkBubble(entry,cut);
    const [,,w,h]=entry.layer.view.frame();
    for (let i=0;i/120<=entry.animation.duration;i++) {
      const at = path => sampleTrack(track(entry,path),i/120);
      const x=at('position.x'), y=at('position.y'), roll=at('transform.rotation.z');
      const a=at('transform.scale.x')*w/2, d=at('transform.scale.y')*h/2;
      const sin=Math.abs(Math.sin(roll)), cos=Math.cos(roll);
      const halfWidth=a*cos+d*sin, halfHeight=d*cos+a*sin;
      assert.ok(Math.abs(x+d*Math.sin(roll)-width/2)<.5, 'horizontal anchor drift at frame '+i);
      assert.ok(Math.abs(y-d*cos-cut[1])<.5, 'vertical anchor drift at frame '+i);
      assert.ok(x-halfWidth>=-.01 && x+halfWidth<=width+.01, 'horizontal overflow at frame '+i);
      assert.ok(y-halfHeight>=-.01 && y+halfHeight<=p.win.bounds()[3], 'vertical overflow at frame '+i);
    }
    b.hide();
    idle(p);
  }
});

test('Island Jelly reveals moving content on the original schedule, before the bounce ends', () => {
  const p=phone(), b=p.banner();
  b.show();
  const [entry]=motion(p), [reveal]=motion(p,'reveal');
  const opacity=track(reveal,'opacity');
  assert.equal(reveal.at,entry.at);
  assert.equal(reveal.animation.duration,entry.animation.duration);
  for (const key of ['times','values']) {
    assert.deepEqual(track(reveal,'transform.rotation.z')[key],track(entry,'transform.rotation.z')[key]);
  }
  close(sampleTrack(opacity,.28),0);
  assert.ok(sampleTrack(opacity,.38)>.4);
  close(sampleTrack(opacity,.47),1);
  for (const name of ['scale.x','scale.y','translation.x','translation.y','rotation.z']) {
    const t=track(reveal,'transform.'+name);
    const neutral=name.startsWith('scale') ? 1 : 0;
    assert.ok(t.values.every(Number.isFinite));
    assert.ok(t.values.some((n,i)=>t.times[i]*t.duration>.47 && Math.abs(n-neutral)>.001),name);
    close(t.values.at(-1),neutral);
  }
  p.tick(.52);
  b.hide();
  assert.equal(track(motion(p,'leave')[0],'opacity').values[0],1);
  restored(b);
  idle(p);
});

test('tapping during the Jelly wobble expands immediately and clears transient motion', () => {
  const p=phone(), b=p.banner({basic:true});
  b.vc._updatePreferredContentSize=()=>b.platter.setFrame_([0,0,378,174]);
  b.show();
  p.tick(.52);
  b.fire('_handleTapOnView:',b.look);
  assert.equal(taps(b).length,0);
  const [entry]=motion(p);
  assert.equal(b.root.layer().animations.size,0);
  assert.equal(entry.layer.animations.size,0);
  assert.deepEqual(entry.layer.view.frame(),[12,11,378,225]);
  p.tick(1);
  assert.equal(motion(p).length,1);
  b.hide();
  restored(b);
  idle(p);
});

for (const settings of jellyCases) {
  const {animation} = settings;
  test(animation + ' uses matching live and preview motion', () => {
    const cut = [138,11,126,37];
    const live = phone({...settings,cut}), sample = phone({...settings,cut});
    const b = live.banner({lines:1,frame:[12,58,378,74]});
    b.show();
    sample.change({test:true});
    const glass = animation === 'Glass Pill';
    for (const p of [live,sample]) {
      assert.equal(motion(p).length,1);
      assert.equal(motion(p,'translation.y').length,0);
      checkBubble(motion(p)[0],cut);
      assert.equal(motion(p)[0].layer.view.frame()[3],82);
      assert.deepEqual(track(motion(p,'reveal')[0],'opacity').values.slice(0,2),[0,0]);
      p.tick(1.5);
      assert.equal(shards(p).length, 0);
      if (p === live) b.hide();
      else p.tick(1);
      assert.equal(shards(p).length, glass ? 24 : 0);
      assert.equal(motion(p).length, glass ? 1 : 2);
      if (!glass) checkBubble(motion(p)[1],cut,true);
      if (glass) {
        const tray = shards(p)[0].layer.parent.view;
        assert.equal(tray.window().isHidden(), false);
        const frame = tray.convertRect_toView_(tray.bounds(),tray.window());
        assert.deepEqual(frame,motion(p)[0].layer.view.frame());
      }
      idle(p);
    }
    restored(b);
    assert.deepEqual(motion(live).map(tracksOf),motion(sample).map(tracksOf));
    assert.deepEqual(motion(live,'reveal').map(tracksOf),motion(sample,'reveal').map(tracksOf));
  });
}

test('Island Glass Pill and Jelly have identical entrances and different exits', () => {
  for (const sample of [false,true]) {
    const profiles = {};
    for (const animation of jellyEffects) {
      const p = phone({animation});
      const b = sample ? null : p.banner({lines:1});
      if (sample) p.change({test:true});
      else b.show();
      p.tick(1.5);
      assert.equal(shards(p).length,0);
      const [entry] = motion(p);
      assert.equal(entry.animation.duration,1.18);
      profiles[animation] = p.animations.map(({key,at,animation:a}) =>
        [key,at,a.duration,(a.tracks || [a]).map(t => [t.path,t.values,t.times,t.duration])]);
      if (sample) p.tick(1);
      else b.hide();
      assert.equal(shards(p).length,animation==='Glass Pill' ? 24 : 0);
      assert.equal(motion(p).length,animation==='Glass Pill' ? 1 : 2);
      if (b) restored(b);
      idle(p);
    }
    assert.deepEqual(profiles['Glass Pill'],profiles.Jelly);
  }
});

test('real and synthetic bubbles expand around the cutout and contract along the same edge', () => {
  for (const [width,cut] of [[393,[134,11,125,37]], [430,[152,12,126,37]], [402,[138,11,126,37]]]) {
    const live = phone({width,cut}), sample = phone({width,cut});
    const b = live.banner({lines:1,frame:[12,cut[1]+cut[3]+10,width-24,74]});
    b.show();
    sample.change({test:true});
    for (const p of [live,sample]) {
      const [entry] = motion(p);
      assert.equal(motion(p).length,1);
      checkBubble(entry,cut);
      const pill = entry.layer.view.parent.children.find(v=>v.frame().every((n,i)=>n===cut[i]));
      assert.deepEqual(pill.backgroundColor().components,[0,0,0,1]);
      const fade = track(motion(p,'reveal')[0],'opacity');
      assert.deepEqual(fade.values.slice(0,2),[0,0]);
      assert.ok(fade.times[1]*fade.duration >= .25);
      assert.equal(fade.values.at(-1),1);
      const settled = entry.animation.duration + .05;
      p.tick(settled);
      if (p===live) b.hide();
      else p.tick(2.4-settled);
      assert.equal(motion(p).length,2);
      checkBubble(motion(p)[1],cut,true);
      idle(p);
    }
    assert.deepEqual(motion(live).map(tracksOf),motion(sample).map(tracksOf));
    restored(b);
  }
});

test('the native slide stays concealed even with an initial thumbnail or negative origin', () => {
  for (const mini of [true,false]) {
    const p = phone(), b = p.banner({basic:true,frame:[12,-69,378,80]});
    if (mini) b.platter.setFrame_([0,0,175,45]);
    b.fire('viewWillAppear:',true);
    p.tick(.045);
    assert.ok([...b.root.layer().animations.values()].some(a=>a.tracks.some(t=>t.path==='opacity' && !t.values[0])));
    b.platter.setFrame_([0,0,378,80]);
    b.fire('viewDidLayoutSubviews');
    assert.equal(motion(p).length,1);
    b.root.setFrame_([12,62,378,80]);
    b.fire('viewIsAppearing:',true);
    b.material.setHidden_(false);
    b.platter.setBackgroundHidden_(false);
    b.fire('viewDidAppear:',true);
    assert.ok(b.material.isHidden() && b.platter.isBackgroundHidden());
    assert.equal(motion(p).length,1);
    p.tick(motion(p)[0].animation.duration + .05);
    assert.deepEqual(motion(p)[0].layer.view.frame(),[12,11,378,131]);
    b.hide();
    restored(b);
    idle(p);
  }
});

test('a lone didAppear cannot replay the banner after iOS has shown it', () => {
  const p=phone(), b=p.banner();
  b.fire('viewDidAppear:',true);
  b.fire('viewDidLayoutSubviews');
  assert.equal(motion(p).length,0);
  assert.equal(b.root.layer().animations.size,0);
  readable(b);
  b.hide();
  idle(p);
});

test('a notch, missing measurement, landscape or side cutout leaves native banners and taps alone', () => {
  const layouts = [{cut:[120,0,162,35]}, {cut:null}, {width:874,height:402}, {cut:[13,11,126,37]}];
  for (const options of layouts) for (const animation of [...rotationEffects,'Random']) {
    const p=phone({...options,animation,island:false}), b=p.banner();
    b.show();
    restored(b);
    b.fire('_handleTapOnView:',b.look);
    assert.equal(taps(b).length,1);
    p.tick(1);
    b.hide();
    restored(b);
    p.change({test:true});
    assert.equal(p.windows.filter(w=>!w.isHidden()).length,1);
    idle(p);
    assert.equal(p.animations.length,0);
    assert.equal(p.shapeTimes.length,0);
  }
});
test('rotation restores the native banner even while the bubble is expanding', () => {
  const p=phone(), b=p.banner();
  b.show();
  p.tick(.1);
  p.win.setFrame_([0,0,874,402]);
  b.fire('viewDidLayoutSubviews');
  restored(b);
  assert.equal(p.win.children.length,1);
  b.hide();
  idle(p);
});

test('a moved or missing sensor suppresses stale live and preview dismissals',()=>{
  for(const animation of rotationEffects) for(const preview of [true,false]){
    for(const cut of [null,[138,17,126,37]]){
      const p=phone({animation}), b=preview?null:p.banner({lines:1});
      if (b) b.show(); else p.change({test:true});
      p.tick(1.45);
      const count=p.animations.length;
      p.setCut(cut);
      if (b) {b.hide();restored(b);}
      idle(p);
      assert.equal(p.animations.length,count,animation);
    }
  }
});

test('interruption before content reveal cannot flash notification text', () => {
  const p=phone(), b=p.banner();
  b.show();
  p.tick(.09);
  b.fire('viewWillDisappear:',true);
  assert.ok(track(motion(p,'leave')[0],'opacity').values.every(n=>n===0));
  p.tick(.05);
  const replacement=p.banner();
  replacement.show();
  b.root.removeFromSuperview();
  b.fire('viewDidDisappear:',true);
  p.tick(1);
  oneBanner(p,replacement);
  assert.equal(motion(p).at(-1).layer.view.window(),p.win);
  replacement.hide();
  idle(p);
});

test('changing an obsolete preference, animation or height on an existing notification never replays the entrance', () => {
  const p=phone(), b=p.banner({basic:true});
  b.show();
  p.tick(motion(p)[0].animation.duration+.05);
  b.platter.setFrame_([0,0,378,174]);
  b.fire('viewDidLayoutSubviews');
  assert.deepEqual(motion(p)[0].layer.view.frame(),[12,11,378,225]);
  p.change({animation:'Taffy'});
  assert.equal(p.win.children.length,2);
  p.change({island:false});
  assert.equal(p.win.children.length,2);
  p.change({animation:'Glass Pill'});
  assert.equal(p.win.children.length,2);
  p.change({island:true});
  assert.equal(p.win.children.length,2);
  assert.equal(motion(p,'translation.y').length,0);
  assert.equal(motion(p).length,1);
  oneBanner(p,b);
  b.hide();
  restored(b);
  idle(p);
});

test('the Animations release includes the editable script and a square PNG package icon', () => {
  assert.ok(pkg.script===readFileSync(new URL('../tools/bannerflux/BannerFlux.js',import.meta.url),'utf8'),
    'Rebuild the package after changing the script');
  assert.ok(pkg.script.startsWith('// Jelly '+pkg.version+' '));
  assert.equal(pkg.section,'Animations');
  assert.equal(pkg.name,'Jelly');
  assert.doesNotMatch(pkg.description,/alpha|work in progress|classic/i);
  const icon = Buffer.from(pkg.iconData,'base64');
  assert.ok(icon.equals(readFileSync(new URL('../tools/bannerflux/icon.png',import.meta.url))),
    'Rebuild the package after changing the icon');
  assert.equal(icon.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(icon.readUInt32BE(16),icon.readUInt32BE(20));
  assert.ok(icon.readUInt32BE(16)>=100);
});

test('a ready banner skips the pending timeout and measures its window once per layout', () => {
  const p=phone(), b=p.banner({lines:1});
  b.show();
  assert.ok(!p.timers.some(t=>t.at===360));
  p.tick(2);
  assert.equal(p.timers.length,0);
  const bounds=p.win.bounds.bind(p.win);
  let reads=0;
  p.win.bounds=()=>{reads++;return bounds();};
  b.fire('viewDidLayoutSubviews');
  assert.equal(reads,1);
  b.hide();
  restored(b);
  idle(p);
});

test('a rejected host never schedules pending cleanup', () => {
  const p=phone({host:'SBCoverSheetWindow'}), b=p.banner();
  b.show();
  assert.equal(p.timers.length,0);
  b.hide();
  restored(b);
  idle(p);
});

test('an unfinished banner still releases its hold on the original deadline', () => {
  const p=phone(), b=p.banner();
  b.platter.setFrame_([0,0,0,0]);
  b.fire('viewWillAppear:',true);
  p.tick(.1);
  b.fire('viewIsAppearing:',true);
  assert.deepEqual(p.timers.map(t=>t.at),[360]);
  assert.ok(b.root.layer().animations.has('bannerflux.hold'));
  p.tick(.26);
  assert.equal(p.timers.length,0);
  assert.equal(b.root.layer().animations.size,0);
  b.hide();
  restored(b);
  idle(p);
});

test('a swipe during the pop retracts from the displayed size and shade', () => {
  const p=phone(), b=p.banner();
  b.show();
  p.tick(.13);
  const partial=[60,11,282,44];
  motion(p)[0].layer.presentationLayer=()=>object({frame:()=>partial});
  motion(p,'iris')[0].layer.presentationLayer=()=>object({opacity:()=>.89});
  b.hide();
  assert.deepEqual(motion(p)[1].layer.view.frame(),partial);
  assert.equal(track(motion(p,'iris')[1],'opacity').values[0],.89);
  checkBubble(motion(p)[1],[138,11,126,37],true);
  idle(p);
});

test('switching off a preview, live entrance or exit clears all decorations immediately', () => {
  for (const settings of jellyCases) {
    for (const phase of ['preview','enter','leave']) {
      const p=phone(settings);
      let b;
      if (phase==='preview') p.change({test:true});
      else {
        b=p.banner();
        b.show();
        if (phase==='leave') { p.tick(1); b.hide(); }
      }
      p.tick(.09);
      p.toggle(false);
      assert.equal(p.windows.filter(w=>!w.isHidden()).length,1);
      if (b) restored(b);
      if (phase==='enter') b.hide();
      assert.equal(walk(p.win).length,1);
      idle(p);
    }
  }
});

test('the preview displays exactly 24 shards for Glass Pill and never captures pixels', () => {
  const p=phone({animation:'Glass Pill'});
  p.change({test:true});
  p.tick(2.4);
  assert.equal(shards(p).length,24);
  idle(p);
  assert.doesNotMatch(pkg.script,/snapshotView|drawViewHierarchy|renderInContext|resizableSnapshot/);
});

test('live and preview glass share a clipped, rounded silhouette without edge strips', () => {
  for (const settings of jellyCases) for (const missing of [[],['UICornerConfiguration'],['setCornerConfiguration:']]) {
    const p=phone({...settings,missing}), b=p.banner();
    b.show();
    for (const host of [p.win, null]) {
      if (!host) p.change({test:true});
      const surfaces=walk(host || p.windows.at(-1)).filter(v=>v.name==='UIVisualEffectView');
      assert.equal(surfaces.length,1);
      const base=surfaces[0], shell=base.parent, radius=Math.min(44,shell.frame()[3]/2);
      for (const v of [base,shell]) {
        assert.equal(v.layer().cornerRadius(),radius);
        assert.equal(v.clipsToBounds(),true);
        assert.equal(v.opaque(),false);
      }
      if (!missing.length) assert.equal(base.cornerConfiguration().radius,radius);
      assert.equal(base.effect.kind,missing.length?'blur':'glass');
      for(const v of shell.children) assert.ok(v.frame()[3]>2,'straight highlight strip');
      p.tick(1);
      if (host) b.hide();
      idle(p);
    }
    restored(b);
  }
});

test('only native container edges are suppressed and existing values are restored on cleanup', () => {
  const p=phone(), b=p.banner();
  const layers=[b.root,b.look,b.platter].map(v=>v.layer());
  for(const layer of layers){
    layer.setBorderWidth_(.5);
    layer.setShadowOpacity_(.15);
  }
  b.body.layer().setBorderWidth_(1);
  b.show();
  for(const layer of layers){
    assert.equal(layer.borderWidth(),0);
    assert.equal(layer.shadowOpacity(),0);
  }
  assert.equal(b.body.layer().borderWidth(),1);
  b.root.layer().setBorderWidth_(2); // UIKit changed it while on screen.
  p.toggle(false);
  assert.deepEqual(layers.map(l=>l.borderWidth()),[2,.5,.5]);
  assert.deepEqual(layers.map(l=>l.shadowOpacity()),[.15,.15,.15]);
  b.hide();
  idle(p);
});

test('saved Soft Bounce, unknown and absent selections fall back to Island Jelly even with legacy settings',()=>{
  assert.ok(!pkg.prefs.some(p=>p.key==='style'));
  for (const animation of ['Soft Bounce','Unknown',undefined]) for (const island of [0,undefined]) {
    const p=phone({style:'Dynamic Island',island,animation}), b=p.banner();
    b.show();
    checkBubble(motion(p)[0],[138,11,126,37]);
    assert.equal(motion(p,'translation.y').length,0);
    p.tick(1.4);
    b.hide();restored(b);idle(p);
    p.change({test:true});
    assert.ok(walk(p.windows[1]).some(v=>v.name==='UILabel' && v.text().includes('Jelly')));
    idle(p);
    assert.equal(shards(p).length,0);
  }
});

test('a stale Island switch leaves previews running while an animation change cancels them',()=>{
  const p=phone({animation:'Glass Pill'});
  p.change({test:true});
  p.tick(.06);
  p.change({island:false});
  assert.equal(p.windows.at(-1).isHidden(),false);
  assert.equal(motion(p).length,1);
  p.tick(.09);
  p.change({animation:'Jelly'});
  assert.equal(p.windows.at(-1).isHidden(),true);
  idle(p);
  assert.equal(shards(p).length,0);
});

test('swiping during Island Jelly unwinds the current tilt without snapping to full size', () => {
  const p=phone(), b=p.banner();
  b.show();
  p.tick(.354);
  const [opening]=motion(p);
  const at=name=>sampleTrack(track(opening,name),.354);
  const angle=at('transform.rotation.z'), c=Math.cos(angle), s=Math.sin(angle);
  const sx=at('transform.scale.x'), sy=at('transform.scale.y');
  const [,,w,h]=opening.layer.view.frame();
  const bw=w*sx*c+h*sy*Math.abs(s), bh=h*sy*c+w*sx*Math.abs(s);
  opening.layer.presentationLayer=()=>object({
    frame:()=>[at('position.x')-bw/2,at('position.y')-bh/2,bw,bh],
    affineTransform:()=>[c*sx,s*sx,-s*sy,c*sy,0,0]
  });
  b.hide();
  const closing=motion(p)[1];
  const roll=track(closing,'transform.rotation.z');
  close(roll.values[0],angle);
  close(roll.values.at(-1),0);
  for(const axis of ['x','y'])close(track(closing,'position.'+axis).values[0],at('position.'+axis));
  close(closing.layer.view.frame()[2],w*sx);
  close(closing.layer.view.frame()[3],h*sy);
  restored(b);
  idle(p);
});

// The native icon scales around its center, whereas the preview sizes its image view.
function visibleIconFrame(v,win) {
  const [x,y,w,h]=v.convertRect_toView_(v.bounds(),win);
  const [sx,,,sy]=v.transform();
  return [x+w*(1-sx)/2,y+h*(1-sy)/2,w*sx,h*sy];
}

test('compact titles and messages share a leading edge beside the icon in both directions', () => {
  for (const rtl of [false,true]) for (const width of [375,393,402,430]) {
    const cut=[(width-126)/2+3,11,126,37];
    const p=phone({width,cut,rtl}), b=p.banner({lines:1});
    const group=p.make('UIView',[36,7,width-94,60],b.content);
    group.addSubview_(b.title);group.addSubview_(b.body);
    for (const v of [b.root,group,b.platter]) v.setClipsToBounds_(true);
    b.show();
    const frame=v=>v.convertRect_toView_(v.bounds(),p.win);
    const check=()=>{
      const [x,y,w,h]=frame(motion(p)[0].layer.view);
      assert.deepEqual([x,y,w,h],[12,11,width-24,82]);
      const slot=(left,top,width,height)=>[x+(rtl?w-left-width:left),y+top,width,height];
      assert.deepEqual(visibleIconFrame(b.icon,p.win),slot(19,23,42,42));
      assert.deepEqual(frame(b.title),slot(72,cut[3],w-72-24-68-8,19));
      assert.deepEqual(frame(b.date),slot(w-24-68,cut[3],68,19));
      assert.deepEqual(frame(b.body),slot(72,cut[3]+19,w-98,20));
      assert.equal(b.body.textAlignment(),rtl?2:0);
      assert.equal(b.title.textAlignment(),rtl?2:0);
      assert.equal(b.date.textAlignment(),rtl?0:2);
      assert.ok(b.title.adjustsFontSizeToFitWidth());
      for (const v of [b.root,group,b.platter]) assert.equal(v.clipsToBounds(),false);
    };
    check();
    p.hooks.get('NCNotificationSeamlessContentView.layoutSubviews')(b.content,()=>{
      for (const v of [b.title,b.body,b.icon]) v.setFrame_(b.original.get(v).frame);
    });
    check();
    assert.equal(motion(p).length,1);
    p.toggle(false);
    for (const v of [b.title,b.body,b.icon,b.date]) assert.deepEqual(v.frame(),b.original.get(v).frame);
    b.hide();restored(b);idle(p);
  }
});

test('compact preview and live notification share icon, title, date and message geometry in LTR and RTL', () => {
  for (const rtl of [false,true]) {
    const p=phone({rtl}), b=p.banner({lines:1});
    const q=phone({rtl});
    b.show();q.change({test:true});
    const preview=walk(q.windows[1]);
    const icon=preview.find(v=>v.name==='UIImageView' && !v.image()?.bytes);
    assert.deepEqual(visibleIconFrame(icon,q.windows[1]),visibleIconFrame(b.icon,p.win));
    const labels=preview.filter(v=>v.name==='UILabel');
    assert.equal(labels.length,3);
    for (const [native,pattern] of [[b.title,/^Messages$/],[b.date,/^now$/],[b.body,/Test notification/i]]) {
      const label=labels.find(v=>pattern.test(v.text()));
      assert.ok(label,native.name);
      assert.equal(label.textAlignment(),native.textAlignment());
      assert.deepEqual(label.convertRect_toView_(label.bounds(),q.windows[1]),
        native.convertRect_toView_(native.bounds(),p.win));
    }
    b.hide();restored(b);idle(p);idle(q);
  }
});

test('long compact messages gain height on tap and shatter from the updated silhouette', () => {
  for (const collapse of [false,true]) {
    const p=phone({animation:'Glass Pill'}), b=p.banner({lines:6,reentrant:true});
    b.show();p.tick(.5);
    const shell=motion(p)[0].layer.view;
    assert.equal(shell.frame()[3],98);
    b.fire('_handleTapOnView:',b.look);
    assert.equal(taps(b).length,0);
    assert.equal(shell.frame()[3],170);
    assert.deepEqual(b.body.convertRect_toView_(b.body.bounds(),p.win),[84,67,280,108]);
    if (collapse) {
      p.change({expand:false});
      assert.equal(shell.frame()[3],98);
      assert.equal(b.body.frame()[3],36);
    }
    p.tick(1);
    b.hide();
    assert.equal(shards(p).length,24);
    assert.deepEqual(shards(p)[0].layer.parent.view.bounds(),shell.bounds());
    restored(b);idle(p);
  }
});

test('attachments, additional labels and large headers retain native layout', () => {
  for (const extra of ['NCNotificationAttachmentView','UILabel','large font']) {
    const p=phone(), b=p.banner({lines:1});
    if (extra==='large font') b.title.setFont_(font(28));
    else p.make(extra,[70,44,48,20],b.content);
    b.show();p.tick(1.5);
    assert.equal(motion(p)[0].layer.view.frame()[3],131);
    for (const v of [b.icon,b.title,b.date,b.body]) assert.deepEqual(v.frame(),b.original.get(v).frame);
    b.hide();restored(b);idle(p);
  }
});

const fades=p=>p.windows.flatMap(walk).filter(v=>v.name==='UIImageView' && v.image()?.bytes && !v.image().template);
test('the fade blends smoothly to fully transparent edges on both sides and below', () => {
  const p=phone();
  p.change({test:true});
  // The embedded texture is one grayscale + alpha PNG with a Sub filter.
  const data=fades(p)[0].image().bytes;
  const w=data.readUInt32BE(16), h=data.readUInt32BE(20);
  assert.equal(data[25],4);
  const raw=inflateSync(data.subarray(41,41+data.readUInt32BE(33)));
  let last;
  for (let y=0;y<h;y++) {
    const offset=y*(2*w+1), row=[];
    assert.equal(raw[offset],1);
    for (let x=0;x<w;x++) {
      assert.equal(raw[offset+2*x+1],0);
      row.push(((row[x-1]||0)+raw[offset+2*x+2])&255);
    }
    assert.deepEqual(row.slice().reverse(),row);
    assert.equal(row[0],0);
    assert.ok(row.slice(1,Math.ceil(w/2)).every((a,i)=>a>=row[i]));
    if (y<h/2) assert.equal(row[Math.floor(w/2)],255);
    else assert.ok(row.every((a,i)=>a<=last[i]));
    last=row;
  }
  assert.ok(last.every(a=>a===0));
  idle(p);
});

test('Fade Dynamic Island can change in place on all live and test bubbles without replay', () => {
  assert.equal(pkg.prefs.find(p=>p.key==='fadeIsland').title,'Fade Dynamic Island');
  for (const animation of rotationEffects) for (const preview of [false,true]) {
    const cut=[140,11,126,37], p=phone({animation,cut,fadeIsland:undefined});
    const b=preview?null:p.banner({lines:1});
    if (b) b.show(); else p.change({test:true});
    const shell=motion(p)[0].layer.view;
    assert.equal(fades(p).length,1);
    const [v]=fades(p);
    assert.equal(v.parent,shell);
    assert.equal(v.userInteractionEnabled(),false);
    assert.deepEqual(v.frame(),[70,0,242,65]);
    assert.equal(v.image().bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    p.change({fadeIsland:0});
    assert.equal(fades(p).length,0);
    assert.ok(shell.parent.children.some(v=>v.frame().every((n,i)=>n===cut[i])));
    p.tick(1.25);
    p.change({fadeIsland:true});p.change({fadeIsland:true});
    assert.equal(fades(p).length,1);
    assert.equal(fades(p)[0].image(),v.image());
    assert.equal(motion(p).length,1);
    if (b) b.hide(); else p.tick(1.15);
    assert.equal(shards(p).length,animation==='Glass Pill'?24:0);
    idle(p);assert.equal(fades(p).length,0);
  }
});

test('fade stays absent on opt-out or missing image support', () => {
  for (const options of [{fadeIsland:false},{missing:['NSData']}]) {
    const p=phone(options), b=p.banner({lines:1});
    b.show();assert.equal(fades(p).length,0);
    b.hide();restored(b);idle(p);
    p.change({test:true});
    assert.equal(fades(p).length,0);
    assert.ok(walk(p.windows[1]).some(v=>v.name==='UILabel'));
    idle(p);
  }
});

test('native wrappers without alignment controls use measured widths at the correct edges', () => {
  for (const rtl of [false,true]) {
    const p=phone({rtl}), b=p.banner({lines:1});
    for (const v of [b.title,b.date,b.body]) v.setTextAlignment_=undefined;
    b.show();
    const [x,y,w]=b.body.convertRect_toView_(b.body.bounds(),p.win);
    assert.equal(rtl?x+w:x,rtl?402-12-72:12+72);
    assert.equal(y,67);
    assert.ok(w<280);
    const [tx,,tw]=b.title.frame(), [dx,,dw]=b.date.frame();
    assert.equal(rtl?tx+tw:tx,rtl?378-72:72);
    assert.equal(rtl?dx:dx+dw,rtl?24:378-24);
    b.hide();restored(b);idle(p);
  }
});

test('a collapsed icon or late attachment releases compact layout before the next native pass', () => {
  for (const attachment of [false,true]) {
    const p=phone(), b=p.banner({lines:1});
    b.show();p.tick(.3);
    const incoming=attachment && p.make('NCNotificationAttachmentView',[22,30,24,24],b.content);
    if (!attachment) b.icon.setFrame_([0,0,0,0]);
    b.fire('viewDidLayoutSubviews');
    assert.equal(motion(p)[0].layer.view.frame()[3],131);
    assert.deepEqual(b.icon.transform(),b.original.get(b.icon).transform);
    assert.deepEqual(b.body.frame(),b.original.get(b.body).frame);
    if (incoming) incoming.removeFromSuperview();
    else b.icon.setFrame_(b.original.get(b.icon).frame);
    b.hide();restored(b);idle(p);
  }
});

// Motion effects animate a shell and its text separately.
function singleGroup(p,key,duration) {
  const entries=motion(p,key);
  assert.equal(entries.length,1,key);
  const [entry]=entries;
  close(entry.animation.duration,duration);
  for (const t of entry.animation.tracks) {
    close(t.duration,duration);
    assert.ok(t.values.length>=2 && t.values.every(Number.isFinite), t.path);
    if (t.times) {
      assert.equal(t.times.length,t.values.length,t.path);
      close(t.times[0],0);
      close(t.times.at(-1),1);
      assert.ok(t.times.every((n,i)=>!i || n>t.times[i-1]),t.path);
    }
    if (t.path==='opacity') assert.ok(t.values.every(n=>n>=0 && n<=1));
    if (t.path.startsWith('transform.scale')) assert.ok(t.values.every(n=>n>=0));
  }
  return entry;
}
function checkArrival(p,{animation}) {
  const entry=singleGroup(p,'island',1.24);
  const reveal=singleGroup(p,'reveal',1.24);
  assert.equal(entry.at,reveal.at);
  assert.equal(motion(p,'classic').length,0);
  const fade=track(reveal,'opacity');
  close(fade.values[0],0);
  close(fade.values.at(-1),1);
  const sx=track(entry,'transform.scale.x'), sy=track(entry,'transform.scale.y');
  close(sx.values.at(-1),1);
  close(sy.values.at(-1),1);
  const [x,y,w,h]=entry.layer.view.frame();
  const px=track(entry,'position.x'), py=track(entry,'position.y');
  const roll=track(entry,'transform.rotation.z');
  assert.deepEqual([x,y,w,h],[12,11,378,82]);
  close(px.values[0],201);
  close(py.values[0],29.5);
  close(sx.values[0]*w,126);
  close(sy.values[0]*h,37);
  close(px.values.at(-1),x+w/2);
  close(py.values.at(-1),y+h/2);
  close(roll.values.at(-1),0);
  close(track(entry,'cornerRadius').values.at(-1),entry.layer.cornerRadius());
  close(track(entry,'opacity').values.at(-1),1);
  if (!['Ricochet','Slingshot','Confetti'].includes(animation)) {
    for (let i=0;i<py.values.length;i++) {
      const top=py.values[i]-Math.cos(roll.values[i])*sy.values[i]*h/2;
      assert.ok(Math.abs(top-y)<.5,animation+' anchor at frame '+i);
    }
  }
  assert.equal(fades(p).length,1);
}

for (const settings of motionCases) {
  const {animation}=settings;
  test(animation+' matches live and preview from arrival to dismissal',()=>{
    const live=phone(settings), preview=phone(settings);
    const b=live.banner({frame:[12,62,378,74],lines:1});
    b.show();
    preview.change({test:true});
    for (const p of [live,preview]) {
      checkArrival(p,settings);
      p.tick(1.3);
      assert.equal(motion(p,'depart').length,0);
      assert.equal(shards(p).length,0);
    }
    oneBanner(live,b);
    assert.equal(b.body.textAlignment(),0);
    assert.equal(walk(live.win).filter(v=>v.name.endsWith('Label')).length,3);
    const labels=walk(preview.windows[1]).filter(v=>v.name==='UILabel');
    assert.ok(labels.some(l=>l.text().includes(animation)));
    preview.tick(1.04);
    assert.equal(motion(preview,'depart').length,0);
    preview.tick(.01);
    live.tick(1.05);
    b.hide();
    restored(b);
    const leaving=motion(live,'leave');
    assert.equal(leaving.length,1);
    close(track(leaving[0],'opacity').values.at(-1),0);
    for (const p of [live,preview]) {
      const departure=singleGroup(p,'depart',.78);
      close(departure.at,2.35);
      assert.ok(departure.layer.view.window());
      close(track(departure,'opacity').values.at(-1),0);
      close(track(departure,'position.x').values.at(-1),201);
      close(track(departure,'position.y').values.at(-1),29.5);
      close(track(departure,'transform.scale.x').values.at(-1)*378,126);
      close(track(departure,'transform.scale.y').values.at(-1)*82,37);
      p.tick(.82);
      assert.equal(walk(p.win).length,1);
      assert.equal(fades(p).length,0);
      assert.equal(p.windows.filter(w=>!w.isHidden()).length,1);
      idle(p);
    }
    for (const name of ['island','reveal','depart'])
      assert.deepEqual(motion(live,name).map(tracksOf),motion(preview,name).map(tracksOf),name);
  });
}

test('each additional effect has distinct entrance and exit keyframes',()=>{
  const arrivals=new Set(), exits=new Set();
  for (const animation of motionEffects) {
    const p=phone({animation}), b=p.banner({lines:1});
    b.show();p.tick(1.4);b.hide();
    arrivals.add(JSON.stringify(tracksOf(motion(p)[0])));
    exits.add(JSON.stringify(tracksOf(motion(p,'depart')[0])));
    idle(p);
  }
  assert.equal(arrivals.size,motionEffects.length);
  assert.equal(exits.size,motionEffects.length);
});

test('swiping before and during the reveal continues from the current pose and text opacity',()=>{
  for (const settings of motionCases) for (const time of [.18,.62]) {
    const p=phone(settings), b=p.banner({frame:[12,62,378,74],lines:1});
    b.show();p.tick(time);
    const [arrival]=motion(p);
    const at=path=>sampleTrack(track(arrival,path),time);
    const visible=sampleTrack(track(motion(p,'reveal')[0],'opacity'),time);
    b.hide();
    const [departure]=motion(p,'depart');
    const first=path=>track(departure,path).values[0];
    for (const path of ['transform.scale.x','transform.scale.y','transform.rotation.z','opacity'])
      close(first(path),at(path));
    for (const path of ['position.x','position.y']) close(first(path),at(path));
    close(track(motion(p,'leave')[0],'opacity').values[0],visible);
    restored(b);
    idle(p);
  }
});

test('motion effects wait for a measured layout and never replay a completed arrival',()=>{
  for (const settings of motionCases) {
    const p=phone(settings), b=p.banner();
    b.platter.setFrame_([0,0,0,0]);
    b.fire('viewWillAppear:',true);
    b.fire('viewIsAppearing:',true);
    assert.equal(motion(p).length,0);
    p.tick(.06);
    b.platter.setFrame_(b.look.bounds());
    b.fire('viewDidLayoutSubviews');
    assert.equal(motion(p).length,1);
    b.fire('viewDidAppear:',true);
    b.fire('viewDidLayoutSubviews');
    p.tick(1.4);
    b.hide();
    restored(b);
    idle(p);
    const late=p.banner();
    late.fire('viewDidAppear:',true);
    late.fire('viewDidLayoutSubviews');
    assert.equal(motion(p).length,1);
    late.hide();restored(late);idle(p);
  }
});

test('all motion effects retain tap-to-expand and open the original notification on the next tap',()=>{
  for (const settings of motionCases) {
    const p=phone(settings), b=p.banner({reentrant:true});
    b.show();p.tick(.65);
    b.fire('_handleTapOnView:',b.look);
    assert.equal(taps(b).length,0);
    assert.ok(b.look.maximumNumberOfSecondaryTextLines()>=6);
    assert.equal(motion(p)[0].layer.view.frame()[3],170);
    b.fire('_handleTapOnView:',b.look);
    assert.equal(taps(b).length,1);
    assert.ok(taps(b)[0].args[0]===b.look);
    p.tick(.8);
    assert.equal(motion(p).length,1);
    b.hide();restored(b);idle(p);
  }
});

test('lock clears each motion effect during a live entry, exit or preview',()=>{
  for (const settings of motionCases) for (const phase of ['entry','exit','preview']) {
    const p=phone(settings), b=phase==='preview'?null:p.banner();
    if (b) b.show();
    else p.change({test:true});
    if (phase==='exit') { p.tick(1.4); b.hide(); }
    p.tick(.18);
    p.lock(true);
    if (b) restored(b);
    if (phase==='entry') b.hide();
    assert.equal(walk(p.win).length,1);
    assert.equal(p.windows.filter(w=>!w.isHidden()).length,1);
    const n=p.animations.length;
    idle(p);
    assert.equal(p.animations.length,n);
  }
});

test('switching effects and replacing an interrupted preview invalidate its old timers',()=>{
  for (const settings of motionCases) {
    const p=phone(settings);
    p.change({test:true});p.tick(.14);
    p.change({animation:'Jelly'});
    assert.ok(p.windows[1].isHidden());
    p.change({...settings,test:false});
    p.tick(.2);
    const b=p.banner();
    b.show();
    assert.ok(p.windows[1].isHidden());
    p.tick(3.5);
    assert.equal(motion(p,'depart').length,0);
    oneBanner(p,b);
    p.change({island:false});
    assert.equal(motion(p,'classic').length,0);
    oneBanner(p,b);
    p.toggle(false);
    restored(b);
    b.hide();idle(p);
  }
});

test('repeated test switches replace the current preview even during its departure',()=>{
  for (const settings of motionCases) {
    const p=phone(settings);
    p.change({test:true});p.tick(.75);
    p.change({test:false});p.tick(1.61);
    assert.equal(motion(p,'depart').length,0);
    assert.equal(p.windows[1].isHidden(),false);
    p.tick(.8);
    assert.equal(motion(p,'depart').length,1);
    p.change({test:true});p.tick(.9);
    assert.equal(p.windows.length,2);
    assert.equal(p.windows[1].isHidden(),false);
    assert.equal(motion(p).length,3);
    idle(p);
    assert.equal(motion(p,'depart').length,2);
    assert.equal(p.windows[1].root.children.length,0);
  }
});

test('interrupted swipes, cancellation and successive banners leave no temporary views',()=>{
  for (const settings of motionCases) {
    const p=phone(settings);
    const b=p.banner();
    b.show();p.tick(.42);
    b.fire('viewWillDisappear:',true);
    p.tick(.08);
    b.fire('viewDidAppear:',true);
    p.tick(1.35);
    oneBanner(p,b);
    assert.equal(motion(p).length,1);
    b.hide();
    restored(b);
    for (let i=0;i<12;i++) {
      const first=p.banner();
      first.show();p.tick(.05);
      const replacement=p.banner({app:'com.apple.mobilemail'});
      replacement.show();
      first.hide();
      restored(first);
      p.tick(.13);
      replacement.hide();
      restored(replacement);
    }
    idle(p);
    assert.equal(p.windows.length,1);
    assert.ok(p.gone.length<=2);
    assert.equal(motion(p).length,25);
  }
});

test('extra pieces are synchronized, have bounds, and disappear between the two phases',()=>{
  for (const settings of motionCases) for(const preview of [false,true]) {
    const p=phone(settings), b=preview?null:p.banner({frame:[12,62,378,74],lines:1});
    if(b)b.show();else p.change({test:true});
    for(const out of [false,true]){
      const duration=out?.78:1.24;
      const main=motion(p,out?'depart':'island')[0];
      const pieces=[];
      const expected=parts[settings.animation];
      for(const [name,count] of Object.entries(expected)){
        const groups=motion(p,name).filter(n=>n.at===main.at);
        assert.equal(groups.length,Array.isArray(count)?count[Number(out)]:count,name);
        for (const {layer,animation:a} of groups) {
          pieces.push(layer.view);
          assert.ok(layer.view.window());
          assert.equal(layer.view.userInteractionEnabled(),false);
          assert.ok(layer.view.bounds().slice(2).every(n=>Number.isFinite(n) && n>0));
          assert.equal(a.duration,duration);
          const opacity=a.tracks.find(t=>t.path==='opacity').values;
          assert.equal(opacity[0],0);
          assert.equal(opacity.at(-1),0);
          assert.ok(Math.max(...opacity)>.1);
          for (const t of a.tracks){
            assert.equal(t.duration,duration);
            assert.equal(t.times.length,t.values.length);
            assert.ok(t.values.every(Number.isFinite));
            assert.ok(t.times.every((n,i)=>!i || n>t.times[i-1]));
            assert.equal(t.times[0],0);
            assert.equal(t.times.at(-1),1);
          }
        }
      }
      assert.ok(pieces.length<=25);
      p.tick(duration+.03);
      assert.ok(pieces.every(v=>!v.window()));
      if(!out){p.tick(1.08);if(b)b.hide();}
    }
    idle(p);
  }
});

test('color and reflection masks have translucent detail and are reused across the entrance and exit',()=>{
  for (const {animation} of motionCases) {
    if (animation==='Shockwave') continue; // Outlines have no filled material.
    const p=phone({animation}), b=p.banner({lines:1});
    b.show();p.tick(1.5);b.hide();
    const images=new Set();
    for(const name of Object.keys(parts[animation])) for (const e of motion(p,name)){
      const view=e.layer.view;
      const skins=view.children.filter(v=>v.image()?.template);
      assert.equal(skins.length,2,name);
      assert.deepEqual(skins[1].tintColor().components,[1,1,1,1]);
      for (const skin of skins) {
        assert.equal(skin.userInteractionEnabled(),false);
        assert.deepEqual(skin.frame(),view.bounds());
        const image=skin.image();
        if (images.has(image))continue;
        assert.equal(e.at,0,'dismissal decoded duplicate textures');
        images.add(image);
        // gel.mjs emits one grayscale+alpha IDAT with unfiltered rows.
        const png=image.bytes,w=png.readUInt32BE(16),h=png.readUInt32BE(20);
        assert.equal(png[25],4);
        const raw=inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
        const levels=new Set();
        for (let y=0;y<h;y++){
          const row=y*(2*w+1);
          assert.equal(raw[row],0);
          for (let x=0;x<w;x++) levels.add(raw[row+2*x+2]);
        }
        assert.ok(levels.size>12,name+' transparency');
        if (skin!==skins[0])continue;
        const alpha=(x,y)=>raw[Math.floor(y*h)*(2*w+1)+Math.floor(x*w)*2+2];
        if(name==='hook'){
          // An open cuff wraps around the capsule, leaving an empty interior.
          assert.ok(alpha(.25,.5)>50 && alpha(.75,.5)===0);
          assert.ok(alpha(.75,.15)>50 && alpha(.75,.85)>50);
        }
        if(name==='band'){
          const thickness=x=>Array.from({length:h},(_,i)=>alpha(x,(i+.5)/h)).filter(v=>v>50).length;
          assert.ok(thickness(.5)<Math.min(thickness(.1),thickness(.9)));
        }
      }
    }
    assert.ok(images.size>=2,animation);
    restored(b);idle(p);
  }
});

test('missing optical masks retain translucent, rounded moving pieces',()=>{
  for (const animation of ['Slingshot','Domino','Confetti']) {
    const p=phone({animation,missing:['NSData']}), b=p.banner({lines:1});
    b.show();p.tick(1.5);b.hide();
    for(const name of Object.keys(parts[animation])){
      const entries=motion(p,name);
      assert.ok(entries.length>=2,name);
      for(const {layer} of entries){
        const opacity=layer.view.backgroundColor().components[3];
        assert.ok(opacity>0 && opacity<1,name);
        assert.ok(layer.cornerRadius()>0,name);
      }
    }
    restored(b);idle(p);
  }
});

test('a missing image view keeps the shell visible during a failed handoff and an early swipe',()=>{
  for(const animation of ['Slingshot','Domino','Confetti']){
    const p=phone({animation,missing:['UIImageView']}), b=p.banner({lines:1});
    b.show();p.tick(.18);
    readable(b);
    const entry=track(motion(p)[0],'opacity');
    assert.ok(entry.values.every(v=>v===1));
    b.hide();
    const exit=track(motion(p,'depart')[0],'opacity');
    close(exit.values[0],sampleTrack(entry,.18));
    close(exit.values.at(-1),0);
    restored(b);idle(p);
  }
});

test('the moving lens stays aligned with the Island shell and crossfades without a gap',()=>{
  for (const animation of lensEffects) for (const lines of [1,2]) {
    const p=phone({animation}), b=p.banner({lines});
    b.show();p.tick(1.5);b.hide();
    for (const shell of [motion(p)[0],motion(p,'depart')[0]]) {
      const lens=motion(p,'capsule').find(e=>e.at===shell.at);
      assert.ok(lens);
      const entry=shell.key==='bannerflux.island';
      for(let i=0;i/120<shell.animation.duration;i++){
        const at=(e,path)=>sampleTrack(track(e,path),i/120);
        if(entry)assert.ok(at(lens,'opacity')+at(shell,'opacity')>.88,'visible glass during handoff');
        if (at(lens,'opacity')<.02)continue;
        for (const key of ['position.x','position.y','transform.rotation.z'])close(at(lens,key),at(shell,key));
        for(const [k,axis] of ['x','y'].entries()){
          const size=e=>at(e,'transform.scale.'+axis)*e.layer.view.bounds()[k+2];
          close(size(lens),size(shell));
        }
      }
    }
    restored(b);idle(p);
  }
});

test('an early swipe retracts the visible lens from its current position and opacity',()=>{
  for (const animation of lensEffects) {
    const p=phone({animation}), b=p.banner({lines:1});
    b.show();
    const elapsed=.18, [entry]=motion(p), [lens]=motion(p,'capsule');
    p.tick(elapsed);b.hide();
    const [shell]=motion(p,'depart'), [returning]=motion(p,'lensReturn');
    assert.ok(returning,animation);
    const before=(e,key)=>sampleTrack(track(e,key),elapsed);
    const initial=(e,key)=>track(e,key).values[0];
    const level=initial(returning,'opacity');
    assert.ok(level>.1,animation);
    close(level,before(lens,'opacity'));
    close(initial(shell,'opacity'),before(entry,'opacity'));
    close(level+initial(shell,'opacity'),1);
    close(track(returning,'opacity').values.at(-1),0);
    for (const key of ['position.x','position.y','transform.rotation.z']){
      close(initial(returning,key),before(lens,key));
      close(initial(returning,key),initial(shell,key));
    }
    for(const [k,axis] of ['x','y'].entries()){
      const size=(e,at)=>at(e,'transform.scale.'+axis)*e.layer.view.bounds()[k+2];
      close(size(returning,initial),size(lens,before));
      close(size(returning,initial),size(shell,initial));
    }
    // Retraction must not start the full departure or its burst of particles.
    for(const name of Object.keys(parts[animation]))
      assert.ok(motion(p,name).every(e=>e.at===entry.at));
    restored(b);idle(p);
    assert.equal(returning.layer.view.window(),null);
  }
});

// Compare in window coordinates, including the interpolated frames between
// authored poses. A gap at either end would make the elastic look detached.
test('Slingshot bands stay joined to the sockets and hooks throughout stretch and recoil',()=>{
  for (const [width,cut] of [[375,[124.5,11,126,37]],[402,[138,11,126,37]],[430,[145,12,140,37]]]) {
    const p=phone({animation:'Slingshot',width,cut}), b=p.banner({lines:1});
    b.show();p.tick(1.5);b.hide();
    for (const shell of [motion(p)[0], motion(p,'depart')[0]]) {
      const atStart=name=>motion(p,name).filter(e=>e.at===shell.at);
      const sockets=atStart('socket'), hooks=atStart('hook'), bands=atStart('band');
      assert.equal(bands.length,2);
      for (const [side,band] of bands.entries()) {
        const stretches=[];
        for (let frame=0;frame/120<shell.animation.duration;frame++) {
          const at=(e,key)=>sampleTrack(track(e,key),frame/120);
          if (at(band,'opacity')<.35) continue;
          const length=band.layer.view.bounds()[2]*at(band,'transform.scale.x');
          const angle=at(band,'transform.rotation.z');
          const dx=.5*length*Math.cos(angle),dy=.5*length*Math.sin(angle);
          const gap=(v,sign)=>Math.hypot(
            at(band,'position.x')+sign*dx-at(v,'position.x'),
            at(band,'position.y')+sign*dy-at(v,'position.y'));
          const error=sign=>Math.max(gap(sockets[side],sign),gap(hooks[side],-sign));
          const distance=Math.min(error(1),error(-1));
          assert.ok(distance<2, [width,shell.key,side,frame,distance].join(' '));
          // The cuff stays on the tilted shoulder, even as width and roll
          // reverse. A thin band connected to a detached hook is still wrong.
          const x=at(hooks[side],'position.x')-at(shell,'position.x');
          const y=at(hooks[side],'position.y')-at(shell,'position.y');
          const a=at(shell,'transform.rotation.z');
          const w=at(shell,'transform.scale.x')*shell.layer.view.bounds()[2];
          const h=at(shell,'transform.scale.y')*shell.layer.view.bounds()[3];
          const edge=(side?1:-1)*(x*Math.cos(a)+y*Math.sin(a))/w;
          assert.ok(edge>.4 && edge<.51);
          assert.ok(Math.abs(y*Math.cos(a)-x*Math.sin(a))<h*.2);
          stretches.push([length,at(band,'transform.scale.y')]);
        }
        stretches.sort((a,b)=>a[0]-b[0]);
        assert.ok(stretches.length>10 && stretches.at(-1)[0]>50, 'visible stretch');
        assert.ok(stretches.at(-1)[1]<stretches[0][1], 'elastic thins under tension');
      }
    }
    restored(b);idle(p);
  }
});

test('Domino tiles turn in sequence and Confetti spins through a wide shower in both phases',()=>{
  for(const animation of ['Domino','Confetti']){
    const p=phone({animation}), b=p.banner({lines:1});
    b.show();p.tick(1.5);b.hide();
    for (const shell of [motion(p)[0],motion(p,'depart')[0]]) {
      const group=motion(p,animation.toLowerCase()).filter(e=>e.at===shell.at);
      const range=values=>Math.max(...values)-Math.min(...values);
      assert.ok(group.every(e=>range(track(e,'transform.rotation.z').values)>.1));
      const x=group.flatMap(e=>track(e,'position.x').values);
      assert.ok(range(x)>200);
      if (animation==='Domino') {
        const turns=group.map(e=>{
          const t=track(e,'transform.rotation.z');
          return t.times[t.values.findIndex(v=>Math.abs(v-t.values[0])>.3)];
        });
        assert.ok(turns.every((t,i)=>Number.isFinite(t) && (!i || turns[i-1]<t)), 'staggered cascade');
      } else {
        const arcs=group.filter(e=>{
          const y=track(e,'position.y').values;
          return Math.min(...y)<Math.min(y[0],y.at(-1));
        });
        assert.ok(arcs.length>=4,'rise and fall');
      }
    }
    restored(b);idle(p);
  }
});

function onScreen(entry,width,animation){
  const [,,w,h]=entry.layer.view.frame();
  for(let i=0;i/120<entry.animation.duration;i++){
    const value=key=>sampleTrack(track(entry,key),i/120);
    const x=value('position.x'),y=value('position.y');
    const angle=value('transform.rotation.z'),sx=value('transform.scale.x'),sy=value('transform.scale.y');
    // The tiles rotate past 90 degrees, so both projected lengths are unsigned.
    const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
    const dx=(c*w*sx+s*h*sy)/2;
    const dy=(c*h*sy+s*w*sx)/2;
    assert.ok(x>=dx && x+dx<=width && y>=dy, [animation,width,entry.key,i,x-dx,width-x-dx,y-dy].join(' '));
  }
}
test('Island shells stay on screen at 120 Hz for compact and taller notifications',()=>{
  for(const width of [375,393,402,430]) for (const animation of motionEffects) for (const lines of [1,2]) {
    const cut=[(width-126)/2,11,126,37];
    const p=phone({animation,width,cut}), b=p.banner({lines});
    b.show();p.tick(1.5);b.hide();
    for(const entry of [motion(p)[0],motion(p,'depart')[0]])onScreen(entry,width,animation);
    idle(p);
  }
});

test('every Domino tile clears the screen edges while rolling on compact and tall banners',()=>{
  for(const width of [375,393,402,430,440]) for(const lines of [1,2,3]){
    const cut=[(width-126)/2,11,126,37];
    const p=phone({animation:'Domino',width,cut});
    const b=p.banner({lines,basic:lines===3,frame:[12,62,width-24,lines===3?180:80]});
    b.show();p.tick(1.5);b.hide();
    const tiles=motion(p,'domino');
    assert.equal(tiles.length,24);
    for(const [i,tile] of tiles.entries()){
      onScreen(tile,width,'Domino, '+lines+' lines, tile '+i);
      // The whole row takes over the silhouette together. Only the individual
      // turns are staggered, so there are no transparent gaps at the far end.
      const opacity=track(tile,'opacity');
      assert.ok(sampleTrack(opacity,opacity.duration*(i<12?.54:.16))>.95);
    }
    restored(b);idle(p);
  }
});

// JinSB may still return values saved by 0.1.13 even after a row is removed.
const oldSwitches=value=>Object.fromEntries(rotationEffects.slice(0,10).map((name,i)=>[
  'random'+name.replaceAll(' ',''),value(i)
]));

// Identify the chosen effect by what was presented, without exposing internal state.
function presentedEffect(animations){
  const keys=animations.map(a=>a.key);
  const matches=motionEffects.filter(name=>Object.keys(parts[name]).every(key=>keys.includes('bannerflux.'+key)));
  if(matches.length){
    assert.equal(matches.length,1);
    assert.ok(keys.includes('bannerflux.depart'));
    assert.ok(!keys.includes('bannerflux.fracture'));
    return matches[0];
  }
  if(keys.includes('bannerflux.fracture')){
    assert.equal(keys.filter(k=>k==='bannerflux.fracture').length,24);
    return 'Glass Pill';
  }
  assert.ok(animations.some(a=>a.animation.duration===1.18));
  return 'Jelly';
}
function nextLive(p){
  const cursor=p.animations.length, b=p.banner({lines:1});
  b.show();p.tick(1.4);b.hide();
  restored(b);idle(p);
  return presentedEffect(p.animations.slice(cursor));
}
function nextPreview(p,value){
  const cursor=p.animations.length;
  p.change({test:value});
  const line=walk(p.windows[1]).find(v=>v.name==='UILabel' && /^Test notification/.test(v.text()));
  assert.ok(line);
  const name=line.text().split('·').at(-1).trim();
  idle(p);
  assert.equal(presentedEffect(p.animations.slice(cursor)),name);
  return name;
}
function checkRounds(sequence){
  const count=rotationEffects.length;
  assert.equal(sequence.length%count,0);
  for(let i=1;i<sequence.length;i++)assert.notEqual(sequence[i],sequence[i-1]);
  for(let i=0;i<sequence.length;i+=count){
    const round=sequence.slice(i,i+count);
    assert.deepEqual(new Set(round),new Set(rotationEffects));
    if(i)assert.notDeepEqual(round,sequence.slice(i-count,i));
  }
}
test('only four settings remain, with Random in the animation picker',()=>{
  assert.deepEqual(pkg.prefs.filter(p=>p.kind!=='note').map(p=>p.key),
    ['fadeIsland','animation','expand','test']);
});
test('Random visits all thirteen effects once per shuffle without repeats at round boundaries',()=>{
  for(const preview of [true,false]){
    const p=phone({animation:'Random'});
    const sequence=Array.from({length:3*rotationEffects.length},(_,i)=>preview?nextPreview(p,i%2===0):nextLive(p));
    checkRounds(sequence);
  }
});
test('missing Island measurements consume neither preview nor live shuffle turns',()=>{
  // Identically seeded phones should keep presenting the same sequence, even
  // if one of them also receives notifications in an unsupported orientation.
  const p=phone({animation:'Random'}), control=phone({animation:'Random'});
  for (let i=0;i<rotationEffects.length;i++){
    const cursor=p.animations.length;
    p.setCut(null);
    const b=p.banner();b.show();b.hide();restored(b);
    p.change({test:i%2===0});p.change({test:i%2!==0});
    idle(p);
    assert.equal(p.animations.length,cursor);
    p.setCut([138,11,126,37]);
    assert.equal(nextLive(p),nextLive(control));
    assert.equal(nextPreview(p,i%2===0),nextPreview(control,i%2===0));
  }
});
test('old Random switches cannot exclude effects or restart a shuffle, even when all were off',()=>{
  const p=phone({island:false,animation:'Random',...oldSwitches(()=>false)});
  const live=[],previews=[];
  for(let i=0;i<2*rotationEffects.length;i++){
    if(i===5)p.change(oldSwitches(index=>index%2));
    live.push(nextLive(p));
    previews.push(nextPreview(p,i%2===0));
  }
  checkRounds(live);
  checkRounds(previews);
});
test('each accepted banner uses one turn despite delayed layout, repeated callbacks and a cancelled swipe',()=>{
  const p=phone({animation:'Random'}),live=[],previews=[];
  for(let i=0;i<rotationEffects.length;i++){
    previews.push(nextPreview(p,i%2===0));
    p.lock(true);
    const blocked=p.banner();blocked.show();blocked.hide();
    p.lock(false);
    const b=p.banner({lines:1}),cursor=p.animations.length;
    b.platter.setFrame_([0,0,0,0]);b.fire('viewWillAppear:',true);b.fire('viewIsAppearing:',true);
    b.platter.setFrame_(b.look.bounds());b.fire('viewDidLayoutSubviews');b.fire('viewDidAppear:',true);
    b.fire('viewDidLayoutSubviews');b.fire('viewDidAppear:',true);
    p.tick(.02);
    p.change({fadeIsland:false});p.change({fadeIsland:true});
    b.fire('viewWillDisappear:',true);p.tick(.04);b.fire('viewDidAppear:',true);
    p.change({island:false});p.change({island:true});
    p.tick(1.4);b.hide();restored(b);idle(p);
    live.push(presentedEffect(p.animations.slice(cursor)));
  }
  checkRounds(live);
  checkRounds(previews);
});
test('switching from fixed to Random starts a fresh shuffle without repeating the last fixed effect',()=>{
  for(const preview of [true,false]){
    const p=phone({animation:'Random'});
    let value=false;
    const next=()=>preview?nextPreview(p,value=!value):nextLive(p);
    next();next();
    p.change({animation:'Taffy'});
    assert.equal(next(),'Taffy');
    assert.equal(next(),'Taffy');
    p.change({animation:'Random'});
    const sequence=Array.from({length:rotationEffects.length},next);
    assert.notEqual(sequence[0],'Taffy');
    checkRounds(sequence);
  }
});
test('stale switch changes during a banner cannot replace its Glass Pill exit',()=>{
  const p=phone({animation:'Random'}),live=[];
  for(let i=0;i<rotationEffects.length;i++){
    const cursor=p.animations.length,b=p.banner({lines:1});
    b.show();p.tick(.3);
    p.change(oldSwitches(index=>index===i));
    p.tick(1.2);b.hide();restored(b);idle(p);
    live.push(presentedEffect(p.animations.slice(cursor)));
  }
  checkRounds(live);
  assert.equal(shards(p).length,24);
});

const tints=p=>p.windows.flatMap(walk).filter(v=>v.name==='UIImageView' && v.image()?.template);
test('Island tint is strongest at the top and clears completely over the glass',()=>{
  const p=phone({fadeIsland:false});
  const b=p.banner({lines:1});b.show();
  const [tint]=tints(p);
  assert.equal(tints(p).length,1);
  assert.equal(tint.userInteractionEnabled(),false);
  assert.equal(tint.autoresizingMask(),18);
  assert.deepEqual(tint.frame(),[0,0,378,82]);
  assert.deepEqual(tint.tintColor().components,[.1,.86,.29,.86]);
  const glass=tint.parent.children.find(v=>v.name==='UIVisualEffectView');
  assert.equal(glass.effect.style,1);
  assert.equal(tint.parent.clipsToBounds(),true);
  const png=tint.image().bytes, h=png.readUInt32BE(20);
  assert.equal(png.readUInt32BE(16),1);
  assert.equal(png[25],4);
  const raw=inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
  const alpha=Array.from({length:h},(_,i)=>{assert.equal(raw[3*i],0);return raw[3*i+2];});
  assert.equal(alpha[0],255);
  assert.ok(alpha[Math.floor(h/2)]>80 && alpha[Math.floor(h/2)]<190);
  assert.ok(alpha.every((v,i)=>!i||v<=alpha[i-1]));
  assert.ok(new Set(alpha).size>40);
  assert.equal(alpha.at(-1),0);
  assert.equal(fades(p).length,0);
  p.change({fadeIsland:true});assert.equal(fades(p).length,1);
  assert.equal(tints(p)[0],tint);
  b.hide();idle(p);
  const other=p.banner({app:'com.apple.mobilemail'});other.show();
  assert.equal(tints(p)[0].image(),tint.image());
  assert.deepEqual(tints(p)[0].tintColor().components,[.04,.55,1,.86]);
  other.hide();idle(p);
  p.change({test:true});
  assert.equal(tints(p)[0].image(),tint.image());
  assert.deepEqual(tints(p)[0].tintColor().components,[.1,.86,.29,.86]);
  idle(p);
});
test('Island keeps its gradient on blur fallback and stays readable if the image is unavailable',()=>{
  for(const missing of [['UIGlassEffect'],['NSData']]){
    const p=phone({missing}),b=p.banner({lines:1});
    b.show();
    const base=walk(p.win).find(v=>v.name==='UIVisualEffectView');
    assert.equal(tints(p).length,Number(missing.includes('UIGlassEffect')));
    if(missing.includes('UIGlassEffect'))assert.equal(base.effect.kind,'blur');
    readable(b);b.hide();restored(b);idle(p);
  }
});
