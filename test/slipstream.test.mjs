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
  const hooks=new Map(), timers=[], calls=[], logs=[], animations=[], snapshots=[], gone=[];
  let now=0, haptics=0, notify, switched, locked=false, lit=true, seed=12345;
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
    SBLockScreenManager:shared({isUILocked:()=>locked,isLockScreenVisible:()=>locked}),
    SBBacklightController:shared({screenIsOn:()=>lit}),
    UIScreen:{mainScreen:()=>screen},UIApplication:{sharedApplication:()=>object({keyWindow:()=>win,windows:()=>[win]})},
    UIColor:{colorWithRed_green_blue_alpha_:rgba,clearColor:()=>rgba(0,0,0,0),whiteColor:()=>rgba(1,1,1,1),blackColor:()=>rgba(0,0,0,1)},
    UIImpactFeedbackGenerator:{alloc:()=>object({initWithStyle_(style){this.style=style;return this;},prepare(){},impactOccurred(){haptics++;}})},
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
  return {win,card,controller,make,tick,hooks,invoke,sentinel,timers,calls,logs,animations,snapshots,gone,get haptics(){return haptics;},
    setCut(value){cut=value;},toggle(on){switched(on);},change(fields){Object.assign(prefs,fields);notify();},
    lock(on){locked=on;invoke('SBLockScreenManager','_sendUILockStateChangedNotification',null);},
    screenOn(on){lit=on;invoke('SBBacklightController','_notifyObserversDidTransitionToBacklightState:source:',null,on,0);}
  };
}

const drag='scrollViewDidEndDragging:willDecelerate:';
const coast='scrollViewWillBeginDecelerating:';
const release=b=>b.fire(drag,b.scroll,true);
const cover='slipstream.cover';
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
    assert.equal(dock.children.length,0);
  }
}

test('beta is a self-contained WIP package with its own ID and icon',()=>{
  assert.equal(feed.packages.filter(p=>p.id===pkg.id).length,1);
  assert.equal(pkg.section,'Work in Progress, Don’t Download');
  assert.equal(pkg.name,'Slipstream (Beta)');
  assert.deepEqual(pkg.prefs.find(p=>p.key==='animation').options,['Glitch','Genie','Random']);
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
    assert.equal(p.haptics,1);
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
    assert.equal(p.timers.length,1);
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
    p.tick(.02);
  }
  assert.equal(p.gone.length,1);
  assert.equal(p.haptics,12);
  assert.equal(groups(p,'cover').length,12);
  assert.ok(groups(p,'Glitch').length>0 && groups(p,'Genie').length>0);
  clean(p);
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
