// SPDX-License-Identifier: GPL-3.0-only
// Simulated JinSB callbacks and hierarchy. UIKit snapshots, selector availability
// and SpringBoard gesture timing still need verification on the target device.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import test from 'node:test';
const feed=JSON.parse(readFileSync(new URL('../repo.json',import.meta.url),'utf8'));
const pkg=feed.packages.find(p=>p.id==='io.github.strezzy.slipstream');

const walk = v => [v,...v.children.flatMap(walk)];
function phone(options={}) {
  const {width=402,height=874,host='SBMainSwitcherWindow',missing=[]}=options;
  let {cut=[(width-126)/2,11,126,37]}=options;
  const prefs=Object.fromEntries(pkg.prefs.filter(p=>p.key).map(p=>[p.key,p.default]));
  Object.assign(prefs,options.prefs);
  const hooks=new Map(), timers=[], calls=[], logs=[], animations=[], snapshots=[], gone=[], pulses=[];
  let now=0, notify, switched, locked=false, lit=true, seed=12345;
  const math=Object.create(Math);
  math.random=()=>(seed=seed*16807%2147483647)/2147483647;
  function tick(seconds) {
    const end=now+Math.round(seconds*1000);
    for(let n=0;;n++) {
      timers.sort((a,b)=>a.at-b.at);
      const due=timers[0]?.at<=end;
      now=due?timers[0].at:end;
      for(const {layer,key,animation:a,at} of animations)
        if(at+a.duration<=now/1000 && layer.animations.get(key)===a)layer.animations.delete(key);
      if(!due)return;
      assert.ok(n<1000,'runaway timer');
      timers.shift().fn();
    }
  }
  const absent=(name,sel)=>missing.includes(sel)||missing.includes(name+'.'+sel);
  const bridge={
    respondsToSelector_(s){return !absent(this.name,s)&&typeof this[s.replaceAll(':','_')]==='function';},
    isEqual_(v){return this===v;}
  };
  const object=methods=>Object.assign(Object.create(bridge),methods);
  const screen=object({_exclusionArea:()=>cut&&object({rect:()=>cut})}), scene=object({screen:()=>screen});
  class View {
    constructor(name,frame){
      this.name=name;this.children=[];this.animations=new Map();
      this.props={frame,hidden:false,alpha:1,opacity:1,windowLevel:0,userInteractionEnabled:true,
        clipsToBounds:false,cornerRadius:0,transform:[1,0,0,1,0,0]};
    }
    class(){return this.name;}
    isKindOfClass_(c){return c.name===this.name||c.name==='UIView'||(c.name==='UIWindow'&&this===win);}
    initWithFrame_(r){this.setFrame_(r);return this;}
    initWithItems_(labels){this.labels=Array.from(labels);return this;}
    initWithImage_(image){this.image=image;return this;}
    setMaskView_(mask){this.maskView=mask;}
    setMask_(layer){this.mask=layer;}
    addSublayer_(layer){(this.sublayers??=[]).push(layer);}
    setPath_(points){this.points=points;}
    setFillColor_(color){this.fill=color;}
    setStrokeColor_(color){this.stroke=color;}
    setLineWidth_(value){this.lineWidth=value;}
    setSelectedSegmentIndex_(i){this.index=i;}
    selectedSegmentIndex(){return this.index;}
    isHidden(){return this.hidden();}
    window(){return this===win?win:this.parent?.window()??null;}
    screen(){return screen;}
    windowScene(){return scene;}
    superview(){return this.parent??null;}
    subviews(){return this.children.slice();}
    isDescendantOfView_(v){return this===v||!!this.parent?.isDescendantOfView_(v);}
    removeFromSuperview(){if(this.parent)this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null;}
    insertSubview_atIndex_(v,i){v.removeFromSuperview();this.children.splice(i,0,v);v.parent=this;}
    addSubview_(v){this.insertSubview_atIndex_(v,this.children.length);}
    bounds(){return [0,0,...this.frame().slice(2)];}
    center(){const [x,y,w,h]=this.frame();return [x+w/2,y+h/2];}
    setCenter_([x,y]){const [,,w,h]=this.frame();this.setFrame_([x-w/2,y-h/2,w,h]);}
    convertRect_toView_([x,y,w,h],to){
      for(let v=this;v;v=v.parent){x+=v.frame()[0];y+=v.frame()[1];}
      for(let v=to;v;v=v.parent){x-=v.frame()[0];y-=v.frame()[1];}
      return [x,y,w,h];
    }
    convertRect_fromView_(r,v){return (v||win).convertRect_toView_(r,this);}
    layer(){return this.backing??=Object.assign(make('CALayer'),{view:this});}
    addAnimation_forKey_(animation,key){
      this.animations.set(key,animation);animations.push({layer:this,key,animation,at:now/1000});
    }
    animationForKey_(key){return this.animations.get(key)??null;}
    removeAnimationForKey_(key){this.animations.delete(key);}
    removeAllAnimations(){this.animations.clear();}
    snapshotViewAfterScreenUpdates_(after){return snapshot(this,this.bounds(),after);}
    resizableSnapshotViewFromRect_afterScreenUpdates_withCapInsets_(r,after,insets){return snapshot(this,r,after,insets);}
  }
  Object.assign(View.prototype,bridge);
  for(const key of ('frame hidden alpha opacity opaque clipsToBounds masksToBounds cornerRadius backgroundColor windowLevel '+
    'scrollsToTop directionalLockEnabled showsVerticalScrollIndicator contentSize contentOffset '+
    'transform userInteractionEnabled accessibilityElementsHidden shadowOpacity borderWidth borderColor').split(' ')){
    View.prototype[key]=function(){return this.props[key];};
    View.prototype['set'+key[0].toUpperCase()+key.slice(1)+'_']=function(v){this.props[key]=Array.isArray(v)?Array.from(v):v;};
  }
  function make(name,frame=[0,0,0,0],parent){
    const v=new View(name,frame);parent?.addSubview_(v);return v;
  }
  function snapshot(source,r,after,insets){
    const view=make('Snapshot',[0,0,r[2],r[3]]);
    snapshots.push({source,rect:Array.from(r),after,insets,view});return view;
  }
  const win=make(host,[0,0,width,height]);
  const rgba=(...components)=>object({components,CGColor:()=>components});
  const animation=path=>object({path,setValues_(v){this.values=Array.from(v);},setKeyTimes_(t){this.times=Array.from(t);},
    setDuration_(d){this.duration=d;},setAnimations_(a){this.tracks=Array.from(a);}});
  const shared=m=>({sharedInstance:()=>object(m)});
  const classes={
    NSData:{alloc:()=>({initWithBase64EncodedString_options_:s=>Buffer.from(s,'base64')})},
    UIImage:{imageWithData_:data=>data},
    CAShapeLayer:{layer:()=>make('CAShapeLayer')},
    UIBezierPath:{bezierPath:()=>({pts:[],moveToPoint_(p){this.pts.push(p);},addLineToPoint_(p){this.pts.push(p);},
      closePath(){this.closed=true;},CGPath(){return this.pts;}})},
    SBLockScreenManager:shared({isUILocked:()=>locked,isLockScreenVisible:()=>locked}),
    SBBacklightController:shared({screenIsOn:()=>lit}),
    UIScreen:{mainScreen:()=>screen},UIApplication:{sharedApplication:()=>object({keyWindow:()=>win,windows:()=>[win]})},
    UIColor:{colorWithRed_green_blue_alpha_:rgba,clearColor:()=>rgba(0,0,0,0),whiteColor:()=>rgba(1,1,1,1),blackColor:()=>rgba(0,0,0,1)},
    UIImpactFeedbackGenerator:{alloc:()=>object({initWithStyle_(style){this.style=style;return this;},prepare(){},
      impactOccurred(){pulses.push({at:now});},impactOccurredWithIntensity_(strength){pulses.push({at:now,strength});}})},
    CAKeyframeAnimation:{animationWithKeyPath_:animation},CAAnimationGroup:{animation:()=>animation()}
  };
  const cache=new Map();
  function cls(name){
    if(missing.includes(name))return null;
    if(!cache.has(name))cache.set(name,object({name,new:()=>make(name),alloc:()=>make(name),
      instancesRespondToSelector_:sel=>!absent(name,sel),...classes[name]}));
    return cache.get(name);
  }
  const sentinel='original';
  function invoke(name,sel,self,...args){
    const hook=hooks.get(name+'.'+sel);
    const orig=(...params)=>{calls.push({name,sel,self,args:params,at:now/1000});return sentinel;};
    return hook?hook(self,orig,...args):orig(...args);
  }
  const controller=make('SBFluidSwitcherViewController');
  function card({frame=[(width-266)/2,40,266,578],committed=false}={}){
    const container=make('SBFluidSwitcherItemContainer',frame,win);
    const scroll=make('UIScrollView',container.bounds(),container);
    const page=make('SBAppSwitcherPageView',scroll.bounds(),scroll);
    Object.assign(container,{committed,_pageView:()=>page,isDeceleratingTowardsKillZone:()=>container.committed});
    return {container,scroll,page,fire:(sel,...args)=>invoke(container.name,sel,container,...args),
      kill:(reason=0)=>invoke(controller.name,'killContainer:forReason:',controller,container,reason)};
  }
  vm.runInNewContext(pkg.script,{
    cls,pref:k=>prefs[k],onPrefs:fn=>{notify=fn;},onSwitch:fn=>{switched=fn;},
    hook(name,sel,fn){if(!cls(name)||absent(name,sel))return false;hooks.set(name+'.'+sel,fn);return true;},
    after:(s,fn)=>timers.push({at:now+Math.round(1000*s),fn}),
    whenGone:(...args)=>gone.push(args),log:s=>logs.push(s),
    Date:class extends Date{static now(){return 1000000+now;}},Math:math
  },{timeout:1000});
  return {win,card,controller,make,tick,hooks,invoke,sentinel,timers,calls,logs,animations,snapshots,gone,pulses,get haptics(){return pulses.length;},
    deliverWithoutCallback(fields){Object.assign(prefs,fields);},
    setCut(value){cut=value;},toggle(on){switched(on);},change(fields){Object.assign(prefs,fields);notify();},
    lock(on){locked=on;invoke('SBLockScreenManager','_sendUILockStateChangedNotification',null);},
    screenOn(on){lit=on;invoke('SBBacklightController','_notifyObserversDidTransitionToBacklightState:source:',null,on,0);}
  };
}

const drag='scrollViewDidEndDragging:willDecelerate:';
const coast='scrollViewWillBeginDecelerating:';
const release=b=>b.fire(drag,b.scroll,true);
const cover='slipstream.cover';
const scenes=['Chomp','Cardistry','Air Mail','Unzip','Abduction'];
const names=['Glitch','Genie','Pixels','Fold','Vortex','Noodles','Liquid','Ink','Burn','Shatter','Smoke',...scenes];
const groups=(p,id)=>p.animations.filter(a=>a.key==='slipstream.'+id);
const key=(a,k)=>a.animation.tracks.find(t=>t.path===k);
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
function clean(p){
  p.tick(2);
  assert.equal(p.timers.length,0);
  for(const {layer,key} of p.animations)assert.ok(!layer.animations.has(key),'active '+key);
  assert.ok(!walk(p.win).some(v=>v.name==='Snapshot'||v.name==='UIView'));
  for(const [dock] of p.gone){
    assert.equal(dock.superview(),null);
    if(dock.name==='UIScrollView'){
      assert.deepEqual(dock.children.map(v=>v.name),['UISegmentedControl']);
      continue;
    }
    assert.equal(dock.children.length,0);
  }
}

test('Slipstream upgrades the same package in Animations with its own ID and icon',()=>{
  assert.equal(feed.packages.filter(p=>p.id===pkg.id).length,1);
  assert.equal(pkg.section,'Animations');
  assert.equal(pkg.name,'Slipstream');
  assert.match(pkg.version,/^1\.[0-9]+\.[0-9]+$/);
  assert.deepEqual(pkg.prefs.find(p=>p.key==='animation').options,[...names,'Random','Pick in Switcher']);
  assert.equal(pkg.prefs.find(p=>p.key==='haptics').default,false);
  const read=f=>readFileSync(new URL('../tools/slipstream/'+f,import.meta.url));
  assert.ok(read('Slipstream.js').toString()===pkg.script);
  assert.ok(Buffer.from(pkg.iconData,'base64').equals(read('icon.png')));
  const {script,iconData,...metadata}=pkg;
  assert.deepEqual(metadata,JSON.parse(read('package.json')));
});

for(const [animation,n,duration] of [['Glitch',12,.48],['Genie',22,.64]]){
  test(animation+' captures one page and follows the native decision exactly once',()=>{
    const p=phone({prefs:{animation,haptics:true}}), b=p.card({committed:true});
    assert.equal(release(b),p.sentinel);
    assert.equal(b.fire(coast,b.scroll),p.sentinel);
    assert.equal(b.kill(7),p.sentinel);
    assert.deepEqual(p.calls.map(c=>c.sel),[drag,coast,'killContainer:forReason:']);
    assert.deepEqual(p.calls.map(c=>c.args),[[b.scroll,true],[b.scroll],[b.container,7]]);
    assert.equal(p.haptics,0);
    assert.equal(p.snapshots.length,n+1);
    const [source,...slices]=p.snapshots;
    assert.equal(source.source,b.page);
    assert.ok(slices.every(s=>s.source===source.view && !s.after && !s.insets.some(Boolean)));
    const dock=p.gone[0][0];
    assert.equal(p.gone.length,1);
    assert.equal(dock.userInteractionEnabled(),false);
    assert.equal(dock.accessibilityElementsHidden(),true);
    assert.equal(dock.children.length,1);
    assert.equal(walk(dock).filter(v=>v.name==='Snapshot').length,n);
    assert.ok(b.container.layer().animations.has(cover));
    assert.equal(b.container.alpha(),1);
    assert.equal(b.container.isHidden(),false);
    assert.equal(groups(p,'cover').length,1);
    assert.equal(groups(p,animation).length,n);
    assert.equal(groups(p,'cover')[0].animation.duration,duration);
    assert.equal(p.timers.length,2); // cleanup plus one pending impact
    p.tick(.08);
    assert.equal(p.haptics,1);
    assert.deepEqual(p.logs,[]);
    clean(p);
  });

  test(animation+' starts aligned, converges into the measured Island and fades',()=>{
    for(const width of [375,402,430])for(const top of [-245,40,183]){
      const cut=[(width-118)/2,14,118,36],frame=[22,top,252,567];
      const p=phone({width,cut,prefs:{animation}}), b=p.card({frame,committed:true});
      release(b);
      const rows=groups(p,animation);
      assert.equal(rows.length,n);
      const step=frame[3]/n;
      rows.forEach((a,i)=>{
        assert.equal(a.animation.duration,duration);
        const [x,y,sx,sy,opacity]=['position.x','position.y','transform.scale.x','transform.scale.y','opacity'].map(k=>key(a,k).values);
        approx(x[0],frame[0]+frame[2]/2);approx(y[0],top+(i+.5)*step);
        approx(sx[0],1);approx(sy[0],1);
        assert.equal(opacity[0],1);assert.equal(opacity.at(-1),0);
        assert.ok(opacity.every(v=>v>=0&&v<=1));
        approx(x.at(-1),width/2);
        assert.ok(sx.at(-1)*frame[2]<=cut[2]);
        assert.ok(y.at(-1)>=cut[1]&&y.at(-1)<=cut[1]+cut[3]);
        assert.ok(sx.concat(sy).every(v=>v>0));
        for(const track of a.animation.tracks){
          assert.equal(track.duration,duration);
          assert.equal(track.times.length,track.values.length);
          assert.equal(track.times[0],0);assert.equal(track.times.at(-1),1);
          assert.ok(track.times.every((v,j,t)=>!j||v>t[j-1]));
          assert.ok(track.values.every(Number.isFinite));
        }
        if(i && animation==='Genie'){
          const prev=rows[i-1];
          y.forEach((center,j)=>approx(center-step*sy[j]/2,key(prev,'position.y').values[j]+
            step*key(prev,'transform.scale.y').values[j]/2));
        }
      });
      if(animation==='Genie'){
        assert.ok(key(rows[0],'transform.scale.x').values[8] < key(rows.at(-1),'transform.scale.x').values[8]*.55);
      }else{
        assert.equal(groups(p,'red').length,n);
        assert.equal(groups(p,'cyan').length,n);
        const offsets=c=>key(groups(p,c)[0],'transform.translation.x').values;
        assert.ok(Math.max(...offsets('cyan'))>4);
        offsets('cyan').forEach((v,i)=>approx(v,-offsets('red')[i]));
      }
      clean(p);
    }
  });
}

test('cancelled swipes and ordinary deceleration leave the card untouched',()=>{
  const p=phone({prefs:{haptics:true}}),b=p.card();
  assert.equal(b.fire(drag,b.scroll,false),p.sentinel);
  assert.equal(release(b),p.sentinel);
  assert.equal(b.fire(coast,b.scroll),p.sentinel);
  assert.equal(p.calls.length,3);
  assert.equal(p.snapshots.length+p.haptics+p.animations.length+p.timers.length,0);
  assert.ok(!p.hooks.has('SBFluidSwitcherItemContainer.scrollViewDidScroll:'));
  clean(p);
});

test('coast or a confirmed close can supply a missing early signal',()=>{
  for(const signal of ['coast','close']){
    const p=phone({missing:signal==='close'?['isDeceleratingTowardsKillZone']:[]}), b=p.card();
    release(b);
    assert.equal(p.snapshots.length,0);
    b.container.committed=true;
    if(signal==='coast')b.fire(coast,b.scroll);
    else b.kill();
    assert.equal(groups(p,'cover').length,1);
    assert.equal(p.haptics,0);
    clean(p);
  }
});

test('standard iOS fallback when required hooks, snapshots or geometry are unavailable',()=>{
  for(const options of [
    {missing:['prepareForReuse']},{missing:['CAKeyframeAnimation']},{missing:['CAAnimationGroup']},
    {missing:['snapshotViewAfterScreenUpdates:']},
    {missing:['resizableSnapshotViewFromRect:afterScreenUpdates:withCapInsets:']},
    {width:874,height:402},{cut:null},{cut:[120,0,162,36]},{cut:[10,10,126,37]},
    {cut:[12,NaN,100,30]},{frame:[-600,50,248,512]},{frame:[100,-600,248,512]}
  ]){
    const p=phone(options), b=p.card({frame:options.frame,committed:true});
    assert.equal(release(b),p.sentinel);
    assert.equal(b.kill(9),p.sentinel);
    assert.equal(p.calls.length,2);
    assert.equal(p.animations.length,0);
    assert.equal(p.timers.length,0);
    clean(p);
  }
});

test('missing, detached and half-built snapshots cannot hide a card or block iOS',()=>{
  for(const phase of ['detached','hidden','null','throw','slice','mount']){
    const p=phone({prefs:{haptics:true}}), b=p.card();
    if(phase==='detached')b.page.removeFromSuperview();
    if(phase==='hidden')b.page.setHidden_(true);
    if(phase==='null')b.page.snapshotViewAfterScreenUpdates_=()=>null;
    if(phase==='throw')b.page.snapshotViewAfterScreenUpdates_=()=>{throw Error('unavailable');};
    if(phase==='slice'){
      const capture=b.page.snapshotViewAfterScreenUpdates_.bind(b.page);
      b.page.snapshotViewAfterScreenUpdates_=()=>{
        const photo=capture(false), slice=photo.resizableSnapshotViewFromRect_afterScreenUpdates_withCapInsets_.bind(photo);
        photo.resizableSnapshotViewFromRect_afterScreenUpdates_withCapInsets_=(...args)=>p.snapshots.length>4?null:slice(...args);
        return photo;
      };
    }
    if(phase==='mount')p.win.addSubview_=()=>{throw Error('unavailable');};
    assert.equal(b.kill(),p.sentinel);
    assert.equal(p.calls.length,1);
    assert.equal(p.haptics,0);
    assert.equal(b.container.layer().animations.size,0);
    assert.equal(p.timers.length,0);
    clean(p);
  }
});

test('the close hook captures before removal, the release hooks check after the original',()=>{
  for(const sel of [drag,coast]){
    const p=phone(), b=p.card();
    let count=0;
    const run=p.hooks.get(b.container.name+'.'+sel);
    const result=run(b.container,()=>{
      count++;
      assert.equal(p.snapshots.length,0);
      b.container.committed=true;
      return p.sentinel;
    },b.scroll,true);
    assert.equal(result,p.sentinel);
    assert.equal(count,1);
    assert.equal(groups(p,'cover').length,1);
    clean(p);
  }
  const p=phone(), b=p.card();
  const kill=p.hooks.get(p.controller.name+'.killContainer:forReason:');
  let calls=0;
  assert.equal(kill(p.controller,(card,reason)=>{
    calls++;
    assert.equal(card,b.container);
    assert.equal(reason,6);
    assert.equal(groups(p,'cover').length,1);
    card.removeFromSuperview();
    return p.sentinel;
  },b.container,6),p.sentinel);
  assert.equal(calls,1);
  clean(p);
});

test('the last visible position wins when a fast swipe already moved the model offscreen',()=>{
  const p=phone(), b=p.card({frame:[65,-650,272,570]});
  const root=p.make('CALayer');
  const shown=p.make('CALayer');
  shown.convertRect_toLayer_=(_,to)=>to===root?[66,21,270,540]:null;
  p.win.layer().presentationLayer=()=>root;
  b.page.layer().presentationLayer=()=>shown;
  b.kill();
  const first=groups(p,'Glitch')[0];
  assert.equal(key(first,'position.x').values[0],201);
  assert.equal(key(first,'position.y').values[0],21+540/24);
  clean(p);
});

test('new gestures, lock, backlight, leaving and disabling clear effects immediately',()=>{
  for(const action of ['drag','lock','dark','exit','disable']){
    const p=phone(), b=p.card({committed:true});
    release(b);p.tick(.1);
    assert.ok(b.container.layer().animations.has(cover));
    if(action==='drag')b.fire('scrollViewWillBeginDragging:',b.scroll);
    if(action==='lock')p.lock(true);
    if(action==='dark')p.screenOn(false);
    if(action==='exit')p.invoke(p.controller.name,'viewWillDisappear:',p.controller,true);
    if(action==='disable')p.toggle(false);
    assert.equal(b.container.layer().animations.size,0);
    assert.equal(p.gone[0][0].window(),null);
    assert.equal(p.gone[0][0].children.length,0);
    if(['lock','dark','disable'].includes(action)){
      b.kill();
      assert.equal(groups(p,'cover').length,1);
      p.lock(false);p.screenOn(true);p.toggle(true);
    }
    p.change({animation:'Genie'});
    release(b);
    p.tick(.45);
    assert.ok(b.container.layer().animations.has(cover),'old deadline interrupted new card');
    clean(p);
  }
});

test('card reuse restores the live view before iOS reassigns it',()=>{
  const p=phone(), b=p.card({committed:true});
  release(b);p.tick(.12);
  const run=p.hooks.get(b.container.name+'.prepareForReuse');
  assert.equal(run(b.container,()=>{
    assert.equal(b.container.layer().animations.size,0);
    return p.sentinel;
  }),p.sentinel);
  release(b);
  assert.equal(groups(p,'cover').length,2);
  p.tick(.405);
  assert.ok(b.container.layer().animations.has(cover));
  clean(p);
});

test('rapid swipes bound the number of cards and share a single reclaimable mount',()=>{
  const p=phone({prefs:{animation:'Random',haptics:true}});
  for(let i=0;i<12;i++){
    const b=p.card({committed:true});
    release(b);b.kill();
    assert.ok(p.gone[0][0].children.length<=3);
    assert.equal(groups(p,'island').filter(a=>a.layer.view.window()).length,1);
    p.tick(.02);
  }
  assert.equal(p.gone.length,1);
  // These swipes are closer together than the first cue. Only the last can play.
  assert.equal(p.haptics,0);
  assert.equal(groups(p,'cover').length,12);
  const choices=p.animations.filter(a=>names.includes(a.key.slice('slipstream.'.length)))
    .filter((a,i,rows)=>!i||a.at!==rows[i-1].at).map(a=>a.key);
  assert.equal(choices.length,12);
  assert.ok(choices.every((mode,i)=>!i||mode!==choices[i-1]));
  clean(p);
  assert.ok(p.haptics>=3 && p.haptics<=7);
});

test('speed affects duration only and diagnostics are opt-in',()=>{
  const p=phone(),b=p.card();
  b.kill();clean(p);
  assert.deepEqual(p.logs,[]);
  const baseline=groups(p,'Glitch')[0];
  for(const [speed,mult] of [['Fast',.75],['Slow',1.35]]){
    p.change({speed,diagnostics:true});
    b.kill();
    const changed=groups(p,'Glitch').at(-12);
    approx(changed.animation.duration,baseline.animation.duration*mult);
    changed.animation.tracks.forEach((t,i)=>assert.deepEqual(t.values,baseline.animation.tracks[i].values));
    assert.match(p.logs.at(-1),/Glitch via close, capture \d+ ms, total setup \d+ ms/);
    clean(p);
  }
});

const variants={Pixels:24,Fold:8,Vortex:24,Noodles:24,Liquid:24};
for(const [animation,count] of Object.entries(variants)){
  test(animation+' tiles only the visible page and reaches the Island',()=>{
    for(const frame of [[68,40,266,578],[55,-480,284,560],[-58,30,260,558],[145,360,282,600]]){
      const p=phone({prefs:{animation}});
      p.card({frame}).kill();
      const rows=groups(p,animation);
      assert.equal(rows.length,count);
      assert.equal(p.snapshots.length,count+1);
      const [x,y,w,h]=frame;
      const visible=[Math.max(x,0),Math.max(y,0),Math.min(x+w,402),Math.min(y+h,874)];
      const seen=[];
      let area=0;
      rows.forEach((row,i)=>{
        const [left,top,width,height]=row.layer.view.frame();
        const [sx,sy,sw,sh]=p.snapshots[i+1].rect;
        assert.ok(sx+x>=visible[0]-.001 && sy+y>=visible[1]-.001);
        assert.ok(sx+x+sw<=visible[2]+.001 && sy+y+sh<=visible[3]+.001);
        approx(left+width/2,key(row,'position.x').values[0]);
        approx(top+height/2,key(row,'position.y').values[0]);
        assert.ok(!seen.some(([a,b,c,d])=>Math.min(a+c,left+width)-Math.max(a,left)>1e-6 &&
          Math.min(b+d,top+height)-Math.max(b,top)>1e-6));
        seen.push([left,top,width,height]);
        area+=width*height;
        for(const track of row.animation.tracks){
          assert.equal(track.times.length,track.values.length);
          assert.equal(track.times[0],0);assert.equal(track.times.at(-1),1);
          assert.ok(track.times.every((v,j,t)=>!j||v>t[j-1]));
          assert.ok(track.values.every(Number.isFinite));
          if(track.path.includes('scale')){
            assert.ok(track.values.every(v=>v>0));
            approx(track.values[0],1);
          }
        }
        const opacity=key(row,'opacity').values;
        assert.equal(opacity[0],1);assert.equal(opacity.at(-1),0);
        assert.ok(opacity.every(v=>v>=0&&v<=1));
        assert.ok(Math.abs(key(row,'position.x').values.at(-1)-201)<63);
        assert.ok(Math.abs(key(row,'position.y').values.at(-1)-29.5)<18.5);
      });
      approx(area,(visible[2]-visible[0])*(visible[3]-visible[1]));
      assert.equal(groups(p,'crease').length,animation==='Fold'?8:0);
      assert.deepEqual(p.logs,[]);
      clean(p);
    }
  });
}

test('all 16 Island reactions start and end at the sensor and track each speed',()=>{
  const shapes=new Set();
  for(const animation of names){
    let normal=null;
    for(const [speed,k] of [['Normal',1],['Slow',1.35],['Fast',.75]]){
      const p=phone({cut:[142,14,118,36],prefs:{animation,speed,haptics:true}});
      const b=p.card({committed:true});
      release(b);b.fire(coast,b.scroll);b.kill();
      const lips=groups(p,'island');
      assert.equal(lips.length,1);
      const a=lips[0], lip=a.layer.view;
      assert.equal(lip.userInteractionEnabled(),false);
      assert.deepEqual(lip.frame(),[142,14,118,36]);
      assert.equal(lip.layer().cornerRadius(),18);
      const duration=a.animation.duration;
      assert.equal(duration,groups(p,animation)[0].animation.duration);
      assert.equal(duration,groups(p,'cover')[0].animation.duration);
      const x=key(a,'position.x'),y=key(a,'position.y').values;
      const sx=key(a,'transform.scale.x').values,sy=key(a,'transform.scale.y').values;
      const opacity=key(a,'opacity').values;
      assert.equal(opacity[0],0);assert.equal(opacity.at(-1),0);
      assert.ok(x.times.every((v,i)=>!i||x.times[i-1]<v));
      assert.ok(Math.max(...sx)>1.04&&Math.max(...sy)>1.04);
      for(let i=0;i<x.times.length;i++){
        assert.ok(Math.abs(x.values[i]-201)<=(sx[i]-1)*59+.001);
        assert.ok(Math.abs(y[i]-32)<=(sy[i]-1)*18+.001);
        assert.ok(sx[i]>=1&&sy[i]>=1&&sx[i]<1.35&&sy[i]<1.6);
      }
      for(const i of [0,-1]){
        approx(x.values.at(i),201);approx(y.at(i),32);approx(sx.at(i),1);approx(sy.at(i),1);
      }
      clean(p);
      assert.ok(p.haptics>=3&&p.haptics<=(scenes.includes(animation)?7:6));
      for(const [i,pulse] of p.pulses.entries()){
        assert.ok(pulse.strength>0&&pulse.strength<=1);
        assert.ok(!i||pulse.at-p.pulses[i-1].at>=42);
        assert.ok(x.times.some(t=>Math.round(duration*t*1000)===pulse.at),'pulse must match a lip frame');
      }
      const shape=JSON.stringify([x.values,y,sx,sy]);
      if(!normal){normal={duration,shape,pulses:p.pulses};shapes.add(shape);}
      else{
        assert.equal(shape,normal.shape);
        approx(duration,normal.duration*k);
        assert.equal(p.haptics,normal.pulses.length);
        p.pulses.forEach((v,i)=>assert.ok(Math.abs(v.at-normal.pulses[i].at*k)<=1.2));
      }
    }
  }
  assert.equal(shapes.size,names.length);
});

test('each pixel wave pulses the Island as its six tiles arrive',()=>{
  const p=phone({prefs:{animation:'Pixels',haptics:true}});
  p.card().kill();
  const rows=groups(p,'Pixels'), lip=groups(p,'island')[0];
  const width=key(lip,'transform.scale.x');
  clean(p);
  assert.equal(p.haptics,5);
  for(let i=0;i<4;i++){
    const t=p.pulses[i+1].at/730;
    const arrival=rows.slice(i*6,i*6+6).map(row=>{
      const a=key(row,'opacity');
      return a.times[a.values.findIndex(v=>v<.6)];
    });
    assert.ok(arrival.every(v=>Math.abs(t-v)<.07));
    const peak=width.times.findIndex(v=>Math.abs(t-v)<.001);
    assert.ok(width.values[peak]>1.04);
    assert.ok(width.values[peak]>width.values[peak-1] && width.values[peak]>width.values[peak+1]);
  }
});

test('haptics stop immediately on cancellation or disabling and have a legacy fallback',()=>{
  for(const phase of ['off','setting','lock','dark','exit','grab']){
    const p=phone({prefs:{animation:'Pixels',haptics:true}});
    const b=p.card({committed:true});
    release(b);p.tick(.16);
    assert.equal(p.haptics,1);
    if(phase==='off')p.toggle(false);
    if(phase==='setting'){p.change({haptics:false});p.change({haptics:true});}
    if(phase==='lock')p.lock(true);
    if(phase==='dark')p.screenOn(false);
    if(phase==='exit')p.invoke(p.controller.name,'viewWillDisappear:',p.controller,true);
    if(phase==='grab')b.fire('scrollViewWillBeginDragging:',b.scroll);
    clean(p);
    assert.equal(p.haptics,1);
  }
  const old=phone({missing:['impactOccurredWithIntensity:'],prefs:{haptics:true}});
  old.card().kill();clean(old);
  assert.equal(old.haptics,5);
  assert.ok(old.pulses.every(p=>p.strength==null));
  const unavailable=phone({missing:['UIImpactFeedbackGenerator'],prefs:{haptics:true}});
  unavailable.card().kill();clean(unavailable);
  assert.equal(unavailable.haptics,0);
  assert.equal(groups(unavailable,'island').length,1);
});

test('delivered preferences apply on the next swipe even without a callback or another injection',()=>{
  const p=phone({prefs:{diagnostics:true}}), b=p.card({committed:true});
  release(b);
  const first=groups(p,'Glitch')[0];
  p.change({animation:'Noodles',speed:'Fast',haptics:true});
  assert.match(p.logs.at(-1),/received Noodles, Fast, haptics on/);
  p.card().kill();
  assert.equal(first.animation.duration,.48);
  assert.equal(groups(p,'Noodles').length,24);
  approx(groups(p,'Noodles')[0].animation.duration,.69*.75);
  clean(p);
  assert.ok(p.haptics>0);
  const hits=p.haptics;
  p.deliverWithoutCallback({animation:'Vortex',speed:'Slow',haptics:false});
  p.card().kill();
  assert.equal(groups(p,'Vortex').length,24);
  approx(groups(p,'Vortex')[0].animation.duration,.76*1.35);
  clean(p);
  assert.equal(p.haptics,hits);
  p.toggle(false);
  p.deliverWithoutCallback({animation:'Fold'});
  p.toggle(true);
  p.card().kill();
  assert.equal(groups(p,'Fold').length,8);
  clean(p);
});

function transition(p,mode,phase='End'){
  const bridge={respondsToSelector_(s){return typeof this[s]==='function';}};
  const ctx={...bridge,toLayoutState:()=>({...bridge,unlockedEnvironmentMode:()=>mode})};
  const sel='layoutStateTransitionCoordinator:transitionDid'+phase+'WithTransitionContext:';
  p.controller.viewIfLoaded=()=>p.win;
  assert.equal(p.invoke(p.controller.name,sel,p.controller,null,ctx),p.sentinel);
}
const picker=p=>walk(p.win).find(v=>v.name==='UISegmentedControl');
test('optional native picker works on the next swipe with no host update and yields to settings',()=>{
  const p=phone();
  transition(p,2);
  assert.equal(picker(p),undefined);
  p.change({animation:'Pick in Switcher'});
  transition(p,1);
  assert.equal(picker(p),undefined);
  transition(p,2);
  const control=picker(p);
  assert.deepEqual(control.labels,names);
  assert.equal(control.userInteractionEnabled(),true);
  control.setSelectedSegmentIndex_(names.indexOf('Genie'));
  transition(p,2); // a repeated end notification must not undo that tap
  p.card().kill();
  assert.equal(groups(p,'Genie').length,22);
  p.tick(1);
  control.setSelectedSegmentIndex_(names.indexOf('Fold'));
  p.card().kill();
  assert.equal(groups(p,'Fold').length,8);
  transition(p,1,'Begin');
  assert.equal(picker(p),undefined);
  transition(p,2);
  assert.equal(picker(p),control);
  assert.equal(control.selectedSegmentIndex(),names.indexOf('Fold'));
  p.change({animation:'Vortex'});
  assert.equal(picker(p),undefined);
  p.card().kill();
  assert.equal(groups(p,'Vortex').length,24);
  clean(p);
});
test('picker is removed on lock, exit and disable, and absent on unsupported layouts',()=>{
  const prefs={animation:'Pick in Switcher'};
  for(const opt of [{cut:null},{missing:['UISegmentedControl']},{missing:[
    'layoutStateTransitionCoordinator:transitionDidBeginWithTransitionContext:']}]){
    const p=phone({...opt,prefs});
    transition(p,2);
    assert.equal(picker(p),undefined);
  }
  const p=phone({prefs});
  for(const stop of [()=>p.lock(true),()=>p.screenOn(false),()=>p.toggle(false),
    ()=>p.invoke(p.controller.name,'viewWillDisappear:',p.controller,true)]){
    transition(p,2);
    assert.ok(picker(p));
    stop();
    assert.equal(picker(p),undefined);
    p.lock(false);p.screenOn(true);p.toggle(true);
  }
  assert.equal(p.gone.length,1);
  clean(p);
});

test('all 16 effects fit in a scrolling picker and the selected end stays visible on reopen',()=>{
  const p=phone({width:375,prefs:{animation:'Pick in Switcher'}});
  transition(p,2);
  const control=picker(p), strip=control.superview();
  assert.equal(strip.name,'UIScrollView');
  assert.equal(strip.scrollsToTop(),false);
  assert.equal(strip.clipsToBounds(),true);
  assert.equal(strip.directionalLockEnabled(),true);
  assert.ok(strip.userInteractionEnabled());
  assert.ok(strip.frame()[2]<375);
  assert.equal(strip.contentSize()[0],control.frame()[2]);
  assert.ok(control.frame()[2]/names.length>=75);
  assert.equal(strip.contentOffset()[0],0);
  control.setSelectedSegmentIndex_(names.length-1);
  p.card().kill();
  assert.equal(groups(p,'Abduction').length,1);
  transition(p,1,'Begin');transition(p,2);
  assert.equal(picker(p),control);
  assert.equal(control.selectedSegmentIndex(),names.length-1);
  assert.equal(strip.contentOffset()[0]+strip.frame()[2],strip.contentSize()[0]);
  p.toggle(false);
  clean(p);
});

const added=['Liquid','Ink','Burn','Shatter','Smoke',...scenes];
test('each animation has an independent impact pattern and all six original choices still work',()=>{
  const rhythms=new Set();
  for(const animation of names){
    const p=phone({prefs:{animation,haptics:true}});
    p.card().kill();
    const duration=groups(p,animation)[0].animation.duration;
    clean(p);
    assert.ok(p.pulses.every(s=>s.at<duration*1000));
    const pattern=p.pulses.map(s=>[Math.round(s.at/duration),s.strength]);
    rhythms.add(JSON.stringify(pattern));
    if(animation==='Smoke')assert.ok(p.pulses.every(s=>s.strength<.3));
    if(animation==='Shatter')assert.ok(p.pulses[0].strength>.8);
  }
  assert.equal(rhythms.size,names.length);
});

test('Shatter masks partition the visible card and finish inside the Island',()=>{
  for(const frame of [[68,40,266,578],[68,-461,266,578],[-75,95,292,631],[211,375,240,520]]){
    const p=phone({prefs:{animation:'Shatter'}}), b=p.card({frame});
    b.kill();
    const [x,y,w,h]=frame, area=(Math.min(x+w,402)-Math.max(0,x))*(Math.min(y+h,874)-Math.max(0,y));
    const shards=groups(p,'Shatter');
    assert.equal(shards.length,18);
    assert.equal(groups(p,'glint').length,18);
    let covered=0;
    for(const [i,a] of shards.entries()){
      const panel=a.layer, [,,width,height]=panel.view.frame();
      const pts=panel.mask.points;
      assert.ok(pts.length>=3 && pts.length<=5);
      assert.equal(panel.sublayers.length,1);
      assert.equal(panel.sublayers[0].fill[3]===0,i%2===0);
      let twice=0;
      const get=k=>key(a,k).values.at(-1);
      const rot=get('transform.rotation.z'), sx=get('transform.scale.x'), sy=get('transform.scale.y');
      pts.forEach(([px,py],j)=>{
        assert.ok(px>=-1e-6 && px<=width+1e-6 && py>=-1e-6 && py<=height+1e-6);
        const [qx,qy]=pts[(j+1)%pts.length];
        twice+=px*qy-py*qx;
        const u=(px-width/2)*sx,v=(py-height/2)*sy;
        const fx=get('position.x')+u*Math.cos(rot)-v*Math.sin(rot);
        const fy=get('position.y')+u*Math.sin(rot)+v*Math.cos(rot);
        assert.ok(Math.abs(fx-201)<63&&Math.abs(fy-29.5)<18.5);
      });
      assert.ok(Math.abs(twice)>0);
      covered+=Math.abs(twice)/2;
      approx(get('opacity'),0);
    }
    approx(covered,area);
    clean(p);
  }
});

test('Ink, Burn and Smoke use one visible page crop, and their particles expire with the card',()=>{
  for(const [animation,id,n] of [['Ink','inkDrop',9],['Burn','sparks',18],['Smoke','plume',15]]){
    const p=phone({prefs:{animation}}), b=p.card({frame:[-21,-304,266,578]});
    b.kill();
    assert.equal(p.snapshots.length,2);
    assert.deepEqual(p.snapshots[1].rect,[21,304,245,274]);
    const card=groups(p,animation)[0];
    assert.equal(key(card,'opacity').values[0],1);
    assert.equal(key(card,'opacity').values.at(-1),0);
    if(animation==='Ink'){
      assert.equal(groups(p,'ink').length,1);
      assert.equal(groups(p,'spout').length,1);
    }else{
      const mask=groups(p,'front')[0];
      assert.equal(mask.layer.view,card.layer.view.maskView);
      const track=key(mask,'position.y').values;
      assert.equal(track[0]>track.at(-1),animation==='Burn');
    }
    const parts=groups(p,id);
    assert.equal(parts.length,n);
    for(const a of parts){
      assert.equal(a.animation.duration,card.animation.duration);
      assert.equal(key(a,'opacity').values[0],0);
      approx(key(a,'opacity').values.at(-1),0);
      assert.ok(key(a,'opacity').values.some(v=>v>.5));
      assert.ok(a.layer.view.image.equals(parts[0].layer.view.image));
    }
    assert.equal(p.haptics,0);
    clean(p);
  }
});

test('all new modes handle a quick catch, switch off, lock or exit without a second impact',()=>{
  for(const animation of added)for(const cancel of ['grab','off','lock','exit']){
    const p=phone({prefs:{animation,haptics:true}}), b=p.card({committed:true});
    release(b);
    p.tick(.29);
    const count=p.pulses.length;
    assert.ok(count>0);
    if(cancel==='grab')b.fire('scrollViewWillBeginDragging:',b.scroll);
    if(cancel==='off')p.toggle(false);
    if(cancel==='lock')p.lock(true);
    if(cancel==='exit')p.invoke(p.controller.name,'viewWillDisappear:',p.controller,true);
    assert.equal(p.gone[0][0].window(),null);
    assert.equal(b.container.layer().animations.size,0);
    clean(p);
    assert.equal(p.pulses.length,count);
  }
});

test('no artwork or unsupported masking keeps native closure and no haptics',()=>{
  for(const animation of added){
    const missing=animation==='Shatter'?['CAShapeLayer']:['UIImage'];
    const p=phone({prefs:{animation,haptics:true},missing}), b=p.card();
    assert.equal(b.kill(2),p.sentinel);
    assert.equal(p.calls.length,1);
    assert.equal(p.timers.length+p.haptics,0);
    assert.equal(groups(p,'cover').length,0);
    clean(p);
  }
});

test('Random selects every new effect and never repeats the previous one',()=>{
  const p=phone({prefs:{animation:'Random'}}), seen=new Set();
  let previous;
  for(let i=0;i<65;i++){
    const first=p.animations.length;
    p.card().kill();
    const selected=p.animations.slice(first).find(a=>names.includes(a.key.slice(11)));
    assert.ok(selected);
    assert.notEqual(selected.key,previous);
    previous=selected.key;
    seen.add(previous.slice(11));
    p.tick(1.2);
  }
  assert.deepEqual([...seen].sort(),[...names].sort());
  clean(p);
});

const frames=[[68,104,266,578],[-70,12,280,610],[63,-481,277,560],[176,355,266,588]];
test('the five new scenes use bounded tracks and only crop the visible app card',()=>{
  for(const animation of scenes)for(const frame of frames){
    const p=phone({prefs:{animation}}), b=p.card({frame});
    assert.equal(b.kill(),p.sentinel);
    assert.equal(p.calls.length,1);
    assert.ok(p.animations.length<=40);
    const [first,...crops]=p.snapshots;
    assert.equal(first.source,b.page);
    assert.ok(crops.length>0&&crops.length<=31);
    const [x,y,w,h]=frame;
    for(const {rect:[u,v,sw,sh],source} of crops){
      assert.equal(source,first.view);
      assert.ok(sw>0&&sh>0&&u>=0&&v>=0);
      assert.ok(x+u>=-1e-6&&y+v>=-1e-6);
      assert.ok(u+sw<=Math.min(w,402-x)+1e-6);
      assert.ok(v+sh<=Math.min(h,874-y)+1e-6);
    }
    const main=groups(p,animation)[0];
    assert.equal(key(main,'opacity').values[0],1);
    for(const {animation:a} of p.animations){
      assert.equal(a.duration,main.animation.duration);
      if(!a.tracks)continue;
      for(const {path,values,times} of a.tracks){
        assert.equal(values.length,times.length);
        assert.ok(times.every((t,i)=>!i||t>times[i-1]));
        assert.equal(times[0],0);
        assert.equal(times.at(-1),1);
        assert.ok(values.every(Number.isFinite));
        if(path.startsWith('transform.scale'))assert.ok(values.every(v=>v>0));
        if(path==='opacity'){
          assert.ok(values.every(v=>v>=0&&v<=1));
          approx(values.at(-1),0);
        }
      }
    }
    clean(p);
  }
});

test('Air Mail flies straight up after the fold, holding the nose in the Island until the tail disappears',()=>{
  for(const frame of frames)for(const width of [375,402,430]){
    const cut=[width/2-57,14,114,36],p=phone({width,cut,prefs:{animation:'Air Mail',haptics:true}});
    p.card({frame}).kill();
    assert.equal(groups(p,'airWing').length,2);
    assert.equal(groups(p,'airCorner').length,2);
    const plane=groups(p,'Air Mail')[0],foil=groups(p,'airFoil')[0];
    const x=key(plane,'position.x'), y=key(plane,'position.y');
    const sy=key(plane,'transform.scale.y'), h=plane.layer.view.frame()[3];
    assert.equal(key(plane,'transform.rotation.z'),undefined);
    for(const k of ['position.x','position.y','transform.scale.x','transform.scale.y']){
      assert.deepEqual(key(foil,k).values,key(plane,k).values);
    }
    let lastNose=Infinity,lastTail=Infinity;
    for(const [i,t] of x.times.entries()){
      if(t<.468)continue;
      approx(x.values[i],width/2);
      const nose=y.values[i]-sy.values[i]*h/2, tail=y.values[i]+sy.values[i]*h/2;
      assert.ok(nose<=lastNose+1e-6&&tail<=lastTail+1e-6);
      if(t<.774)assert.ok(nose>32);
      else approx(nose,32);
      if(t===.774)assert.ok(tail>50);
      if(t>=.916)assert.ok(tail<=50);
      lastNose=nose;lastTail=tail;
    }
    clean(p);
    for(const time of [.774,.916])assert.ok(p.pulses.some(v=>v.at===Math.round(plane.animation.duration*time*1000)));
  }
});

test('Chomp takes three bites in sync and leaves a toothed edge after each one',()=>{
  const p=phone({prefs:{animation:'Chomp',haptics:true}});
  p.card().kill();
  const bites=groups(p,'Chomp');
  assert.equal(bites.length,3);
  assert.equal(groups(p,'peeper').length,2);
  assert.equal(groups(p,'crumb').length,8);
  const jaw=key(groups(p,'jaws')[0],'transform.scale.y');
  clean(p);
  bites.forEach((a,i)=>{
    const opacity=key(a,'opacity'), j=opacity.values.findIndex(v=>v<1e-6);
    const t=opacity.times[j];
    assert.ok(jaw.values[j]<jaw.values[j-1]);
    assert.ok(p.pulses.some(v=>v.at===Math.round(t*a.animation.duration*1000)&&v.strength>.6));
    if(i)assert.equal(new Set(a.layer.mask.points.slice(0,17).map(pt=>pt[1])).size,2);
  });
});

test('Cardistry deals fifteen cards in order using a single visible app crop',()=>{
  const p=phone({prefs:{animation:'Cardistry'}});
  p.card().kill();
  assert.equal(p.snapshots.length,2);
  const backs=groups(p,'deal'), front=groups(p,'Cardistry')[0];
  assert.equal(backs.length,14);
  assert.ok(backs.every(a=>a.layer.view.image===backs[0].layer.view.image));
  let previous=0;
  for(const a of [...backs,front]){
    const x=key(a,'position.x'), y=key(a,'position.y'), opacity=key(a,'opacity');
    const i=opacity.values.findLastIndex(v=>v>0)+1;
    assert.ok(opacity.times[i]>previous);
    assert.ok(Math.abs(x.values[i]-201)<63);
    approx(y.values[i],29.5);
    previous=opacity.times[i];
  }
  clean(p);
});

test('Unzip moves the slider up both rails, then lands the two tails independently',()=>{
  const p=phone({prefs:{animation:'Unzip',haptics:true}});
  p.card().kill();
  const pieces=groups(p,'Unzip');
  assert.equal(pieces.length,30);
  assert.ok(pieces.every(a=>a.layer.view.children[1].image));
  const slider=key(groups(p,'zipSlider')[0],'position.y');
  assert.ok(slider.values.every((y,i,ys)=>!i||y<=ys[i-1]+1e-6));
  approx(slider.values.at(-1),29.5);
  clean(p);
  for(const [j,t] of [[0,.86],[15,.938]]){
    const part=pieces[j], opacity=key(part,'opacity');
    const i=opacity.times.indexOf(t);
    assert.ok(opacity.values[i-1]>0);
    assert.equal(opacity.values[i],0);
    assert.ok(p.pulses.some(v=>v.at===Math.round(part.animation.duration*t*1000)));
  }
});

test('Abduction lifts the card through four rings into the saucer',()=>{
  const p=phone({prefs:{animation:'Abduction'}});
  p.card().kill();
  const page=groups(p,'Abduction')[0], x=key(page,'position.x'), y=key(page,'position.y');
  assert.equal(groups(p,'tractor').length,1);
  assert.equal(groups(p,'saucer').length,1);
  assert.equal(groups(p,'halo').length,4);
  assert.ok(y.values.every((v,i,ys)=>!i||v<=ys[i-1]+1e-6));
  approx(x.values.at(-1),201);approx(y.values.at(-1),29.5);
  clean(p);
});

test('a quick second dismissal retires the mouth or saucer without interrupting the new Island',()=>{
  for(const [animation,id] of [['Abduction','saucer'],['Chomp','gobbler']]){
    const p=phone({prefs:{animation,haptics:true}});
    p.card().kill();p.tick(.22);
    const first=groups(p,id)[0].layer.view;
    assert.equal(first.window(),p.win);
    p.change({animation:'Air Mail'});p.card().kill();
    assert.equal(first.window(),null);
    assert.equal(groups(p,'Air Mail')[0].layer.view.window(),p.win);
    clean(p);
  }
});
