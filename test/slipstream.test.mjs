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
    initWithImage_(image){this.image=image;return this;}
    setMaskView_(mask){this.maskView=mask;}
    setMask_(layer){this.mask=layer;}
    addSublayer_(layer){(this.sublayers??=[]).push(layer);}
    setPath_(points){this.points=points;}
    setFillColor_(color){this.fill=color;}
    setStrokeColor_(color){this.stroke=color;}
    setLineWidth_(value){this.lineWidth=value;}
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
    convertTime_fromLayer_(seconds){return seconds*(options.rate??1)-125.75;}
    setSpeed_(value){this.speed=value;}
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
    'selected accessibilityLabel font adjustsFontSizeToFitWidth minimumScaleFactor '+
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
  if(options.safeInsets)win.safeAreaInsets=()=>options.safeInsets;
  function button(){
    const label=make('UILabel');
    return Object.assign(make('UIButton'),{
      titleLabel:()=>label,
      setTitle_forState_(text,state){assert.equal(state,0);this.title=text;},
      setTitleColor_forState_(color,state){assert.equal(state,0);this.titleColor=color;},
      addTarget_action_forControlEvents_(target,action,events){Object.assign(this,{target,action,events});},
      tap(){
        assert.ok(this.window()&&!this.hidden()&&this.userInteractionEnabled());
        assert.equal(this.events,64); // UIControlEventTouchUpInside
        return invoke(this.name,'sendAction:to:forEvent:',this,this.action,this.target,object({}));
      }
    });
  }
  const rgba=(...components)=>object({components,CGColor:()=>components});
  const animation=path=>object({path,setValues_(v){this.values=Array.from(v);},setKeyTimes_(t){this.times=Array.from(t);},
    setDuration_(d){this.duration=d;},setAnimations_(a){this.tracks=Array.from(a);}});
  const shared=m=>({sharedInstance:()=>object(m)});
  const classes={
    UIButton:{buttonWithType_:button},
    UIFont:{systemFontOfSize_:size=>({size})},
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
  if(options.recent)classes[options.recent.owner]=shared({recentAppLayouts:options.recent.layouts});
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
    after:(s,fn)=>timers.push({at:now+Math.round(1000*(options.resident?Math.max(.02,s):s)),fn}),
    whenGone:(...args)=>{if(!options.resident)gone.push(args);},log:s=>logs.push(s),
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
    if(dock.children[0]?.name==='UIButton'){
      assert.equal(dock.children.length,names.length+1);
      assert.ok(dock.children.every(v=>v.name==='UIButton'));
      continue;
    }
    assert.equal(dock.children.length,0);
  }
}

test('Chomp upgrades the existing Slipstream package in Animations with its original ID',()=>{
  assert.equal(feed.packages.filter(p=>p.id===pkg.id).length,1);
  assert.equal(pkg.section,'Animations');
  assert.equal(pkg.name,'Chomp');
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
  const p=phone({prefs:{animation:'Glitch'}}), b=p.card({frame:[65,-650,272,570]});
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

test('rapid ordinary swipes keep the oldest card, bound work and share one mount',()=>{
  const p=phone({prefs:{animation:'Glitch',haptics:true}});
  for(let i=0;i<12;i++){
    const b=p.card({committed:true});
    p.change({animation:i%2?'Genie':'Glitch'});
    release(b);b.kill();
    assert.ok(p.gone[0][0].children.length<=3);
    assert.equal(groups(p,'island').filter(a=>a.layer.view.window()).length,1);
    p.tick(.02);
  }
  assert.equal(p.gone.length,1);
  assert.ok(groups(p,'Glitch')[0].layer.view.window()===p.win);
  assert.equal(groups(p,'cover').length,3);
  assert.equal(p.calls.length,24);
  const choices=p.animations.filter(a=>names.includes(a.key.slice('slipstream.'.length)))
    .filter((a,i,rows)=>!i||a.at!==rows[i-1].at).map(a=>a.key);
  assert.equal(choices.length,3);
  assert.ok(choices.every((mode,i)=>!i||mode!==choices[i-1]));
  clean(p);
  assert.ok(p.haptics>=3 && p.haptics<=7);
});

test('speed affects duration only and diagnostics are opt-in',()=>{
  const p=phone({prefs:{animation:'Glitch'}}),b=p.card();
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
  const old=phone({missing:['impactOccurredWithIntensity:'],prefs:{animation:'Glitch',haptics:true}});
  old.card().kill();clean(old);
  assert.equal(old.haptics,5);
  assert.ok(old.pulses.every(p=>p.strength==null));
  const unavailable=phone({missing:['UIImpactFeedbackGenerator'],prefs:{haptics:true}});
  unavailable.card().kill();clean(unavailable);
  assert.equal(unavailable.haptics,0);
  assert.equal(groups(unavailable,'island').length,1);
});

test('delivered preferences apply on the next swipe even without a callback or another injection',()=>{
  const p=phone({prefs:{animation:'Glitch',diagnostics:true}}), b=p.card({committed:true});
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

function transition(p,mode,phase='End',host=p.win){
  const bridge={respondsToSelector_(s){return typeof this[s]==='function';}};
  const ctx={...bridge,toLayoutState:()=>({...bridge,unlockedEnvironmentMode:()=>mode})};
  const sel='layoutStateTransitionCoordinator:transitionDid'+phase+'WithTransitionContext:';
  p.controller.viewIfLoaded=()=>host;
  assert.equal(p.invoke(p.controller.name,sel,p.controller,null,ctx),p.sentinel);
}
const picker=p=>walk(p.win).find(v=>v.name==='UIView'&&v.children[0]?.name==='UIButton');
const buttonAction='sendAction:to:forEvent:';
test('every picker button applies on the next swipe and the session selection survives reopening',()=>{
  const p=phone();
  transition(p,2);
  assert.equal(picker(p),undefined);
  assert.ok(!p.hooks.has('UIButton.'+buttonAction));
  p.change({animation:'Pick in Switcher'});
  transition(p,1);
  assert.equal(picker(p),undefined);
  transition(p,2);
  const panel=picker(p), [toggle,...buttons]=panel.children;
  assert.deepEqual(buttons.map(v=>v.title),names);
  let previous=names[0];
  for(const button of buttons){
    assert.ok(buttons.every(v=>v.hidden()));
    assert.equal(toggle.tap(),p.sentinel);
    assert.deepEqual(buttons.filter(v=>v.selected()).map(v=>v.title),[previous]);
    assert.equal(button.tap(),p.sentinel);
    assert.ok(buttons.every(v=>v.hidden()));
    assert.ok(toggle.title.includes(button.title));
    transition(p,2); // A repeated transition must not undo the tap.
    const start=p.animations.length;
    p.card().kill();
    assert.ok(p.animations.slice(start).some(a=>a.key==='slipstream.'+button.title));
    p.tick(2);
    previous=button.title;
  }
  transition(p,1,'Begin');
  assert.equal(picker(p),undefined);
  transition(p,2);
  assert.ok(picker(p)===panel);
  assert.ok(toggle.title.includes(previous));
  toggle.tap();toggle.tap(); // Done keeps the previous choice.
  assert.ok(buttons.every(v=>v.hidden()));
  assert.ok(toggle.title.includes(previous));
  p.change({animation:'Vortex'});
  assert.equal(picker(p),undefined);
  const before=groups(p,'Vortex').length;
  p.card().kill();
  assert.equal(groups(p,'Vortex').length-before,24);
  clean(p);
});
test('picker is removed on lock, exit and disable, and absent on unsupported layouts',()=>{
  const prefs={animation:'Pick in Switcher'};
  for(const opt of [{cut:null},{width:300},{missing:['UIButton']},{missing:['UIButton.'+buttonAction]},
    {missing:['UIButton.addTarget:action:forControlEvents:']},{missing:[
    'layoutStateTransitionCoordinator:transitionDidBeginWithTransitionContext:']}]){
    const p=phone({...opt,prefs});
    transition(p,2);
    assert.equal(picker(p),undefined);
  }
  const p=phone({prefs});
  for(const stop of [()=>p.lock(true),()=>p.screenOn(false),()=>p.toggle(false),
    ()=>p.invoke(p.controller.name,'viewWillDisappear:',p.controller,true)]){
    transition(p,2);
    const [toggle,...buttons]=picker(p).children;
    assert.ok(buttons.every(v=>v.hidden()));
    toggle.tap();
    stop();
    assert.equal(picker(p),undefined);
    p.lock(false);p.screenOn(true);p.toggle(true);
  }
  assert.equal(p.gone.length,1);
  clean(p);
});

test('collapsed and expanded picker stay in the safe area with nonoverlapping touch targets',()=>{
  for(const [width,height] of [[320,568],[375,812],[393,852],[402,874],[430,932]]){
    const safeInsets=width===320?[54,0,34,0]:[59,8,48,14];
    const [top,left,bottom,right]=safeInsets;
    const p=phone({prefs:{animation:'Pick in Switcher'},width,height,safeInsets});
    const host=p.make('SwitcherHost',[6,10,width-12,height-20],p.win);
    transition(p,2,'End',host);
    const panel=picker(p), [toggle,...buttons]=panel.children;
    assert.ok(panel.clipsToBounds()&&panel.userInteractionEnabled());
    for(const open of [false,true,false]){
      const [x,y,w,h]=panel.convertRect_toView_(panel.bounds(),p.win);
      assert.ok(x>=left&&x+w<=width-right&&y>=top&&y+h<=height-bottom);
      const visible=panel.children.filter(v=>!v.hidden());
      assert.equal(visible.length,open?names.length+1:1);
      assert.ok(open?h>200:h<=50);
      if(open){
        assert.equal(new Set(buttons.map(v=>v.frame()[0])).size,4);
        assert.equal(new Set(buttons.map(v=>v.frame()[1])).size,4);
      }
      const seen=[];
      for(const button of visible){
        const [a,b,c,d]=button.frame();
        assert.ok(c>=44&&d>=44&&a>=0&&b>=0&&a+c<=w&&b+d<=h);
        assert.ok(button.titleLabel().adjustsFontSizeToFitWidth());
        for(const [i,j,k,l] of seen)assert.ok(a+c<=i||i+k<=a||b+d<=j||j+l<=b);
        seen.push(button.frame());
      }
      toggle.tap();
    }
    transition(p,1);
    assert.equal(picker(p),undefined);
    clean(p);
  }
});

test('picker ignores unrelated control events and stale actions from a detached panel',()=>{
  const p=phone({prefs:{animation:'Pick in Switcher'}});
  transition(p,2);
  const panel=picker(p), [toggle,...buttons]=panel.children;
  const event={}, other=p.make('UIButton');
  function send(sender,action,target){
    const n=p.calls.length;
    assert.equal(p.invoke(sender.name,buttonAction,sender,action,target,event),p.sentinel);
    assert.equal(p.calls.length,n+1);
    const call=p.calls.at(-1);
    assert.ok(call.self===sender&&call.args[0]===action&&call.args[1]===target&&call.args[2]===event);
  }
  toggle.tap();
  send(other,'setNeedsDisplay',panel);
  send(buttons[1],'setNeedsDisplay',other);
  send(buttons[1],'unrelatedAction:',panel);
  send(p.make('UIControl'),'setNeedsDisplay',panel);
  assert.ok(buttons.every(v=>!v.hidden()));
  assert.deepEqual(buttons.filter(v=>v.selected()).map(v=>v.title),[names[0]]);
  transition(p,1,'Begin');
  send(toggle,'setNeedsDisplay',panel);
  send(buttons[1],'setNeedsDisplay',panel);
  transition(p,2);
  assert.ok(toggle.title.includes(names[0])&&buttons.every(v=>v.hidden()));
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

test('a second dismissal waits for a mouth or saucer to complete before it takes the Island',()=>{
  for(const [animation,id] of [['Abduction','saucer'],['Chomp','gobbler']]){
    const p=phone({prefs:{animation,haptics:true}});
    p.card().kill();p.tick(.22);
    const first=groups(p,id)[0].layer.view;
    assert.equal(first.window(),p.win);
    p.change({animation:'Air Mail'});p.card().kill();
    assert.ok(first.window()===p.win);
    assert.equal(groups(p,'Air Mail').length,0);
    p.tick(.93);
    assert.ok(!first.window());
    assert.ok(groups(p,'Air Mail')[0].layer.view.window()===p.win);
    clean(p);
  }
});

test('resident playback finishes full-length effects on successive isolated swipes',()=>{
  for(const animation of names){
    const p=phone({resident:true,prefs:{animation,haptics:true}});
    let baseline;
    for(let i=0;i<4;i++){
      const card=p.card({committed:true});
      release(card);card.fire(coast,card.scroll);card.kill();
      const body=groups(p,animation).at(-1), duration=body.animation.duration;
      const before=p.pulses.length;
      // The original card can be recycled while its snapshot is still flying.
      card.fire('prepareForReuse');
      p.tick(duration-.01);
      assert.ok(body.layer.view.window()===p.win,animation+' cut short on swipe '+(i+1));
      const beats=p.pulses.slice(before).map(cue=>cue.strength);
      if(animation==='Chomp')assert.equal(beats.filter(v=>v>.6).length,3);
      assert.ok(beats.length>=3);
      if(!baseline)baseline={duration,beats};
      assert.deepEqual({duration,beats},baseline);
      p.tick(2-duration+.01);
      assert.ok(!body.layer.view.window());
    }
    assert.equal(groups(p,'cover').length,4);
    clean(p);
  }
});

test('rapid Island scenes finish in order with complete haptics while iOS closes each card immediately',()=>{
  for(const order of [['Chomp','Abduction','Chomp'],['Abduction','Chomp','Abduction']]){
    const p=phone({resident:true,prefs:{haptics:true}});
    const mounted=()=>groups(p,'island').filter(a=>a.layer.view.window()===p.win);
    const bodies=()=>p.animations.filter(a=>['slipstream.gobbler','slipstream.saucer'].includes(a.key));
    for(const [i,animation] of order.entries()){
      p.tick([0,.22,.25][i]);
      p.change({animation});
      const card=p.card();
      assert.equal(card.kill(i),p.sentinel);
      assert.equal(p.calls.length,i+1);
      assert.equal(p.calls[i].at,[0,.22,.47][i]);
      assert.equal(p.calls[i].args[0],card.container);
      assert.equal(mounted().length,1);
      assert.ok(bodies()[0].layer.view.window()===p.win);
    }
    // Check playback near the end of each animation, past the last cue.
    let now=.47;
    for(let i=0;i<3;i++){
      if(i){p.tick(.17);now+=.17;}
      const current=bodies()[i];
      assert.ok(current);
      assert.equal(current.key,order[i]==='Chomp'?'slipstream.gobbler':'slipstream.saucer');
      const end=current.at+current.animation.duration;
      p.tick(end-now-.01);
      now=end-.01;
      assert.equal(mounted().length,1);
      assert.ok(current.layer.view.window()===p.win);
      const beats=p.pulses.slice(i*7);
      assert.equal(beats.length,7);
      assert.ok(beats.every(b=>b.at>=current.at*1000&&b.at<=end*1000));
      if(order[i]==='Chomp')assert.equal(beats.filter(b=>b.strength>.6).length,3);
    }
    clean(p);
    assert.equal(bodies().length,3);
    assert.equal(groups(p,'cover').length,3);
    assert.equal(p.calls.length,3);
  }
});

test('overflow uses native dismissal without evicting a playing scene or growing the backlog',()=>{
  const p=phone({resident:true,prefs:{animation:'Chomp'}});
  for(let i=0;i<8;i++){
    const card=p.card();
    assert.equal(card.kill(),p.sentinel);
    if(i>=3)assert.ok(!card.container.layer().animationForKey_(cover));
    p.tick(.06);
  }
  assert.equal(p.calls.length,8);
  assert.ok(groups(p,'gobbler')[0].layer.view.window()===p.win);
  p.tick(4);
  assert.equal(groups(p,'gobbler').length,3);
  assert.equal(groups(p,'cover').length,3);
  assert.equal(p.calls.length,8);
  clean(p);
});

test('an early cleanup callback cannot remove Chomp before its third bite',()=>{
  const p=phone({resident:true,prefs:{animation:'Chomp',haptics:false}});
  p.card().kill();
  const face=groups(p,'gobbler')[0].layer.view;
  p.timers[0].at=242;
  p.tick(1);
  assert.ok(face.window()===p.win);
  assert.equal(p.haptics,0);
  clean(p);
});

test('only the temporary scene compensates for inherited playback speed, without drift between swipes',()=>{
  for(const rate of [.5,1,1.25,2,4]){
    const p=phone({resident:true,prefs:{animation:'Chomp'},rate});
    for(let i=0;i<3;i++){
      const card=p.card();
      card.kill();
      const stage=groups(p,'gobbler').at(-1).layer.view.superview();
      approx(rate*(stage.layer().speed??1),1);
      for(const original of [p.win,stage.superview(),card.container,card.page]){
        assert.equal(original.layer().speed,undefined);
      }
      p.tick(2);
    }
    clean(p);
  }
});

test('two different effects waiting behind Chomp start in order with separate haptics',()=>{
  const p=phone({resident:true,prefs:{haptics:true}});
  for(const animation of ['Chomp','Air Mail','Unzip']){
    p.change({animation});
    p.card().kill();
    p.tick(.2);
  }
  p.tick(3);
  const islands=groups(p,'island');
  assert.equal(islands.length,3);
  for(const [i,a] of islands.entries()){
    const end=a.at+a.animation.duration;
    if(i<2)assert.ok(islands[i+1].at>=end);
    assert.equal(p.pulses.filter(b=>b.at>=a.at*1000&&b.at<=end*1000).length,[7,6,7][i]);
  }
  clean(p);
});

test('a completed dismissal survives a recycled drag and another window disappearing',()=>{
  const p=phone({resident:true,prefs:{animation:'Chomp',haptics:true,diagnostics:true}});
  const b=p.card({committed:true});release(b);b.kill();
  const face=groups(p,'gobbler')[0].layer.view;
  p.tick(.12);
  b.fire('scrollViewWillBeginDragging:',b.scroll);
  const other=p.make(p.controller.name),win=p.make('OtherWindow');
  other.viewIfLoaded=()=>({respondsToSelector_:k=>k==='window',window:()=>win});
  p.invoke(other.name,'viewWillDisappear:',other,true);
  p.tick(.86);
  assert.ok(face.window()===p.win);
  assert.equal(p.haptics,7);
  assert.ok(!b.container.layer().animationForKey_(cover));
  clean(p);
  assert.match(p.logs.at(-1),/Chomp ended .*complete, 1115\/1080ms/);
});

test('late native playback keeps the scene mounted beyond its nominal duration',()=>{
  const p=phone({resident:true,prefs:{animation:'Abduction',haptics:false}});
  p.card().kill();
  const saucer=groups(p,'saucer')[0], nominal=saucer.animation.duration;
  for(const {animation} of p.animations)animation.duration+=.22;
  p.tick(nominal+.16);
  assert.ok(saucer.layer.animations.has(saucer.key));
  assert.ok(saucer.layer.view.window()===p.win);
  clean(p);
});

test('lock, screen off, disable and switcher exit discard waiting scenes and their haptics',()=>{
  for(const cancel of ['lock','dark','disable','exit']){
    const p=phone({resident:true,prefs:{animation:'Chomp',haptics:true}});
    p.card().kill();p.tick(.22);
    p.change({animation:'Abduction'});
    p.card().kill();p.tick(.25);
    p.card().kill();
    const count=p.haptics;
    assert.ok(count>0);
    if(cancel==='lock')p.lock(true);
    if(cancel==='dark')p.screenOn(false);
    if(cancel==='disable')p.toggle(false);
    if(cancel==='exit')p.invoke(p.controller.name,'viewWillDisappear:',p.controller,true);
    assert.ok(!groups(p,'gobbler')[0].layer.view.window());
    if(cancel==='lock')p.lock(false);
    if(cancel==='dark')p.screenOn(true);
    if(cancel==='disable')p.toggle(true);
    p.tick(4);
    assert.equal(groups(p,'saucer').length,0);
    assert.equal(p.haptics,count);
    clean(p);
  }
});

// A tentative destination can change again before a layout transition ends.
// The visible switcher and its controller never disappear in this sequence.
function swipeDuringLayout(animation,speed,transient,manual=false){
  const p=phone({resident:true,prefs:{animation:manual?'Pick in Switcher':animation,speed,haptics:true,diagnostics:true}});
  const host=p.make('SwitcherHost',p.win.bounds(),p.win);
  transition(p,2,'End',host);
  if(manual){
    const [toggle,...buttons]=picker(p).children;
    toggle.tap();buttons[names.indexOf(animation)].tap();
  }
  const card=p.card({committed:true});
  release(card);card.kill();card.fire('prepareForReuse');
  const lip=groups(p,'island')[0],duration=lip.animation.duration;
  const count=p.animations.length;
  p.tick(.08);
  if(transient!==null)transition(p,transient,'Begin',host);
  p.tick(.016);
  if(transient!==null)transition(p,2,'End',host);
  p.tick(duration-.106);
  const active=!!lip.layer.view.window()&&!!lip.layer.animationForKey_(lip.key);
  const reinstalled=p.animations.length!==count;
  const pulses=p.pulses.slice();
  p.tick(.10);
  if(manual)p.invoke(p.controller.name,'viewWillDisappear:',p.controller,true);
  clean(p);
  return {active,reinstalled,duration,pulses,end:p.logs.find(s=>s.includes(' ended '))};
}

test('tentative switcher destinations preserve all 16 effects and taps at every speed',()=>{
  const failures=[];
  for(const animation of names)for(const speed of ['Normal','Fast','Slow']){
    const baseline=swipeDuringLayout(animation,speed,null);
    assert.ok(baseline.active&&baseline.pulses.length>=3);
    for(const mode of [0,1]){
      const result=swipeDuringLayout(animation,speed,mode);
      if(!result.active||result.pulses.length!==baseline.pulses.length){
        failures.push([animation,speed,mode,result.end]);continue;
      }
      assert.deepEqual(result,baseline);
    }
  }
  assert.equal(failures.length,0,JSON.stringify(failures.slice(0,3)));
});

test('a picker transition may dismiss the picker but never the running swipe',()=>{
  for(const animation of ['Glitch','Genie','Chomp','Unzip']){
    const a=swipeDuringLayout(animation,'Normal',null,true);
    const b=swipeDuringLayout(animation,'Normal',1,true);
    assert.ok(b.active);
    assert.deepEqual(b,a);
  }
});

test('the original speeds, complete tap sequences and single native pass are preserved',()=>{
  const durations=[.48,.64,.73,.76,.76,.69,.79,.86,.84,.79,.94,1.08,1.06,.96,.99,1.02];
  for(const [i,animation] of names.entries()){
    const p=phone({resident:true,prefs:{animation,haptics:true}});
    p.card().kill();
    const original=p.animations.slice();
    assert.equal(groups(p,'island')[0].animation.duration,durations[i]);
    assert.ok(![...p.hooks.keys()].some(k=>k.includes('layoutStateTransitionCoordinator:')));
    clean(p);
    assert.equal(p.animations.length,original.length);
    if(scenes.includes(animation))assert.equal(p.haptics,animation==='Air Mail'?6:7);
    if(animation==='Chomp')assert.deepEqual(p.pulses.map(v=>v.at),[189,294,471,554,714,806,953]);
    if(animation==='Unzip')assert.deepEqual(p.pulses.map(v=>v.at),[86,249,387,501,612,851,929]);
  }
});

test('an unrelated disappearing controller cannot cancel confirmed custom artwork and taps',()=>{
  for(const animation of scenes)for(const detached of [false,true])for(const releaseFirst of [true,false]){
    const p=phone({resident:true,prefs:{animation,haptics:true,diagnostics:true}});
    p.controller.viewIfLoaded=()=>p.win;
    const card=p.card({committed:true});
    if(releaseFirst)release(card);
    card.kill();card.fire('prepareForReuse');
    const other=p.make(p.controller.name);
    const sibling=p.make('SwitcherHost',p.win.bounds(),detached?null:p.win);
    other.viewIfLoaded=()=>sibling;
    const lip=groups(p,'island')[0];
    p.tick(.78);
    p.invoke(other.name,'viewWillDisappear:',other,true);
    p.tick(lip.animation.duration-.79);
    assert.ok(lip.layer.view.window()===p.win);
    assert.ok(lip.layer.animationForKey_(lip.key));
    assert.equal(p.haptics,animation==='Air Mail'?6:7);
    clean(p);
    assert.match(p.logs.at(-1),/ended \(complete,/);
  }
});

test('real exits and unconfirmed ownership still clean up promptly',()=>{
  for(const confirmed of [true,false]){
    const p=phone({resident:true,prefs:{animation:'Chomp',haptics:true}});
    const card=p.card({committed:true});
    release(card);
    if(confirmed)card.kill();
    p.tick(.35);
    const count=p.haptics,lip=groups(p,'island')[0];
    p.invoke(p.controller.name,'viewWillDisappear:',p.controller,true);
    assert.equal(lip.layer.view.window(),null);
    clean(p);
    assert.equal(p.haptics,count);
  }
});

test('a hidden or detached switcher never keeps custom playback alive on an exit',()=>{
  for(const state of ['hidden','transparent','detached','window hidden','window transparent']){
    const p=phone({resident:true,prefs:{animation:'Chomp',haptics:true}});
    const host=p.make('SwitcherHost',p.win.bounds(),p.win);
    p.controller.viewIfLoaded=()=>host;
    p.card().kill();
    p.tick(.35);
    const count=p.haptics,lip=groups(p,'island')[0];
    if(state==='detached')host.removeFromSuperview();
    if(state==='hidden')host.setHidden_(true);
    if(state==='transparent')host.setAlpha_(0);
    if(state==='window hidden')p.win.setHidden_(true);
    if(state==='window transparent')p.win.setAlpha_(0);
    const other=p.make(p.controller.name);
    p.invoke(other.name,'viewWillDisappear:',other,true);
    assert.equal(lip.layer.view.window(),null);
    clean(p);
    assert.equal(p.haptics,count);
  }
});

// The switcher sometimes starts a transition without actually leaving the
// screen. Exercise its own controller here, distinct from the sibling above.
function visibleSwitcher(animation,speed='Normal',missing=[]){
  const p=phone({resident:true,missing,prefs:{animation,speed,haptics:true,diagnostics:true}});
  const host=p.make('SwitcherHost',p.win.bounds(),p.win);
  p.controller.viewIfLoaded=()=>host;
  const event=(name,vc=p.controller)=>p.invoke(vc.name,name+':',vc,true);
  return {p,host,event};
}

test('a tentative exit leaves all five custom timelines and their last taps intact',()=>{
  for(const animation of scenes)for(const speed of ['Fast','Normal','Slow']){
    function run(interrupt){
      const {p,event}=visibleSwitcher(animation,speed);
      const b=p.card({committed:true});
      release(b);b.kill();b.fire('prepareForReuse');
      const lip=groups(p,'island')[0], duration=lip.animation.duration;
      const count=p.animations.length;
      const at=speed==='Fast'?.51:.78;
      p.tick(at);
      if(interrupt)event('viewWillDisappear');
      p.tick(.02);
      if(interrupt==='return')event('viewDidAppear');
      p.tick(duration-at-.03);
      assert.ok(lip.layer.view.window()===p.win,animation+' at '+speed);
      assert.ok(lip.layer.animationForKey_(lip.key));
      assert.equal(p.animations.length,count,'no replay');
      const taps=p.pulses.slice();
      clean(p);
      assert.match(p.logs.at(-1),/ended \(complete,/);
      return taps;
    }
    const baseline=run(null);
    assert.equal(baseline.length,animation==='Air Mail'?6:7);
    assert.deepEqual(run('return'),baseline);
    assert.deepEqual(run('pending'),baseline);
  }
});

test('confirmed disappearance cancels the pending custom effects and their taps',()=>{
  for(const animation of scenes){
    const {p,event}=visibleSwitcher(animation);
    p.card().kill();
    p.tick(.53);
    p.change({animation:'Chomp'});p.card().kill();
    const first=groups(p,'island')[0];
    event('viewWillDisappear');
    event('viewDidDisappear',p.make(p.controller.name));
    assert.ok(first.layer.view.window()===p.win);
    p.tick(.04);
    const taps=p.haptics;
    event('viewDidDisappear');
    assert.equal(first.layer.view.window(),null);
    clean(p);
    assert.equal(p.haptics,taps);
    assert.equal(groups(p,'island').length,1);
  }
});

test('custom exit protection yields to real dismissal, power, disable and unsupported hosts',()=>{
  for(const reason of ['dismiss','remove','hidden','detach','unsupported','lock','dark','off']){
    const {p,host,event}=visibleSwitcher('Chomp','Normal',reason==='unsupported'?['viewDidDisappear:']:[]);
    p.card().kill();p.tick(.78);
    const lip=groups(p,'island')[0], count=p.haptics;
    if(reason==='dismiss')p.controller.isBeingDismissed=()=>true;
    if(reason==='remove')p.controller.isMovingFromParentViewController=()=>true;
    if(reason==='hidden')host.setHidden_(true);
    if(reason==='detach')host.removeFromSuperview();
    event('viewWillDisappear');
    if(reason==='lock')p.lock(true);
    if(reason==='dark')p.screenOn(false);
    if(reason==='off')p.toggle(false);
    assert.equal(lip.layer.view.window(),null,reason);
    clean(p);
    assert.equal(p.haptics,count);
  }
});

test('an abandoned transition cannot cancel a later or newly selected effect',()=>{
  const {p,event}=visibleSwitcher('Chomp');
  p.card().kill();p.tick(.78);
  event('viewWillDisappear');
  event('viewDidAppear');
  event('viewDidDisappear');
  p.tick(.21);
  assert.equal(p.haptics,7);
  clean(p);
  p.change({animation:'Glitch'});
  p.card().kill();p.tick(.12);
  event('viewDidDisappear');
  assert.ok(groups(p,'Glitch')[0].layer.view.window()===p.win);
  clean(p);
  assert.equal(p.haptics,12);
});

test('all eleven original effects still stop immediately on the same will-disappear event',()=>{
  for(const animation of names.filter(name=>!scenes.includes(name))){
    const {p,event}=visibleSwitcher(animation);
    p.card().kill();p.tick(.18);
    const hits=p.haptics;
    event('viewWillDisappear');
    assert.equal(groups(p,'island')[0].layer.view.window(),null);
    clean(p);
    assert.equal(p.haptics,hits);
    assert.match(p.logs.at(-1),/ended \(switcher exit,/);
  }
});

test('a release still in its switcher gets the full timeline even before the close callback',()=>{
  for(const animation of scenes)for(const catchCard of [false,true]){
    const {p,event,host}=visibleSwitcher(animation);
    const b=p.card({committed:true});
    host.addSubview_(b.container);
    release(b);
    const lip=groups(p,'island')[0];
    p.tick(.41);
    event('viewWillDisappear');
    assert.ok(lip.layer.view.window()===p.win);
    const count=p.haptics;
    if(catchCard)b.fire('scrollViewWillBeginDragging:',b.scroll);
    else b.kill();
    event('viewDidAppear');
    clean(p);
    assert.equal(p.haptics,catchCard?count:animation==='Air Mail'?6:7);
    if(!catchCard&&animation==='Chomp')assert.match(p.logs.at(-1),/exit canceled, last tap 953ms/);
  }
});

test('a deferred custom exit cannot stop a new original effect in the same window',()=>{
  const {p,event}=visibleSwitcher('Unzip');
  p.card().kill();p.tick(.78);
  event('viewWillDisappear');
  p.change({animation:'Glitch'});
  p.card().kill();
  const lip=groups(p,'island').at(-1);
  const count=p.haptics;
  event('viewDidDisappear');
  assert.ok(lip.layer.view.window()===p.win);
  assert.equal(groups(p,'Unzip')[0].layer.view.window(),null);
  clean(p);
  assert.equal(p.haptics,count+5);
});

test('normal-only sessions install no extra exit callbacks',()=>{
  for(const animation of names.filter(name=>!scenes.includes(name))){
    const {p}=visibleSwitcher(animation);
    p.card().kill();
    for(const selector of ['viewDidDisappear:','viewDidAppear:']){
      assert.equal(p.hooks.has(p.controller.name+'.'+selector),false);
    }
    clean(p);
  }
});

test('mixed batches preserve only the custom scene during a tentative exit',()=>{
  for(const [first,second] of [['Chomp','Genie'],['Genie','Air Mail']]){
    const {p,event}=visibleSwitcher(first);
    p.card().kill();p.tick(.11);
    p.change({animation:second});
    const b=p.card();b.kill();p.tick(.11);
    event('viewWillDisappear');
    event('viewDidAppear');
    const scene=groups(p,first==='Chomp'?first:second)[0];
    assert.ok(scene.layer.view.window()===p.win);
    if(first==='Genie')assert.equal(groups(p,'Genie')[0].layer.view.window(),null);
    else assert.equal(b.container.layer().animationForKey_(cover),null);
    assert.ok(p.logs.some(line=>/Genie ended \(switcher exit,/.test(line)));
    clean(p);
    assert.match(p.logs.at(-1),/ended \(complete,.*exit canceled/);
    if(first==='Chomp')assert.equal(p.haptics,7);
  }
});

function switcherCard(p){
  const b=p.card({committed:true});
  const host=p.make('SwitcherHost',p.win.bounds(),p.win);
  host.addSubview_(b.container);
  b.container.nextResponder=()=>host;
  host.nextResponder=()=>p.controller;
  p.controller.viewIfLoaded=()=>host;
  return b;
}

test('all five last-card effects finish before a simulated 780ms switcher exit',()=>{
  for(const animation of scenes)for(const speed of ['Normal','Fast','Slow'])for(const via of ['release','coast','close']){
    const p=phone({resident:true,prefs:{animation,speed,haptics:true,diagnostics:true}});
    const b=switcherCard(p);
    let remaining=1;
    p.controller.appLayouts=()=>Array(remaining).fill({});
    if(via==='release')release(b);
    if(via==='coast')b.fire(coast,b.scroll);
    if(via!=='close')p.tick(.05);
    b.kill();
    remaining=0;
    b.fire('prepareForReuse');
    b.container.removeFromSuperview();
    assert.equal(groups(p,'cover').length,1);
    const lip=groups(p,'island')[0];
    const times=key(lip,'position.x').times;
    for(const {animation:a} of p.animations){
      assert.equal(a.duration,.70);
      for(const t of a.tracks||[])assert.equal(t.duration,.70);
    }
    p.tick(via==='close'?.68:.63);
    p.invoke(p.controller.name,'viewWillDisappear:',p.controller,true);
    assert.ok(lip.layer.view.window()===p.win);
    p.tick(.10);
    p.win.setHidden_(true);
    p.invoke(p.controller.name,'viewDidDisappear:',p.controller,true);
    assert.equal(lip.layer.view.window(),null);
    assert.match(p.logs.at(-1),/ended \(complete, 735\/700ms/);
    assert.equal(p.haptics,animation==='Air Mail'?6:7);
    for(const pulse of p.pulses)assert.ok(times.some(t=>Math.round(t*700)===pulse.at));
    if(animation==='Chomp'){
      assert.deepEqual(p.pulses.filter(t=>t.strength>.6).map(t=>t.at),[190,359,522]);
      assert.equal(p.pulses.at(-1).at,617);
    }
    clean(p);
  }
});

test('original effects never check the number of cards, even when swiping the last one',()=>{
  const durations=[.48,.64,.73,.76,.76,.69,.79,.86,.84,.79,.94];
  for(const [i,normal] of durations.entries())for(const [speed,scale] of [['Fast',.75],['Normal',1],['Slow',1.35]]){
    const animation=names[i];
    const p=phone({resident:true,prefs:{animation,speed,haptics:true}});
    let reads=0;
    p.controller.appLayouts=()=>{reads++;return [{}];};
    for(const early of [true,false]){
      const b=switcherCard(p);
      b.container.nextResponder=()=>{reads++;return p.controller;};
      if(early)release(b);
      b.kill();
      approx(groups(p,'island').at(-1).animation.duration,normal*scale);
      clean(p);
    }
    assert.equal(reads,0,animation);
  }
});

test('custom speed is chosen per swipe and only a known single card gets the cap',()=>{
  for(const animation of scenes){
    const p=phone({prefs:{animation,speed:'Slow'}});
    const ordinary=switcherCard(p);
    p.controller.appLayouts=()=>[{},{}];
    ordinary.kill();
    const duration=groups(p,'island')[0].animation.duration;
    assert.ok(duration>1);
    clean(p);
    for(const [layouts,isFinal] of [[[{}],true],[[],false],[null,false],[{length:1},false],
      [{respondsToSelector_:s=>s==='count',count:()=>1},true],[[{},{},{}],false]]){
      p.controller.appLayouts=()=>layouts;
      const b=switcherCard(p);
      release(b);b.kill();
      assert.equal(groups(p,'island').at(-1).animation.duration,isFinal?.70:duration);
      clean(p);
    }
  }
});

test('early releases can use the recent layouts when there is no controller in the responder chain',()=>{
  for(const owner of ['SBMainSwitcherControllerCoordinator','SBMainSwitcherViewController']){
    const recent={owner,layouts:()=>[{}]};
    const p=phone({recent,prefs:{animation:'Chomp'}});
    const b=p.card({committed:true});
    b.container.nextResponder=()=>b.container;
    release(b);
    assert.equal(groups(p,'island')[0].animation.duration,.70);
    clean(p);
    const other=switcherCard(p);
    p.controller.appLayouts=()=>[{},{}];
    release(other);
    assert.equal(groups(p,'island').at(-1).animation.duration,1.08);
    clean(p);
  }
});

test('Random and the in-switcher picker apply last-card timing to the resolved effect only',()=>{
  for(const method of ['Random','Pick in Switcher']){
    const p=phone({prefs:{animation:method,diagnostics:true}});
    p.controller.appLayouts=()=>[{}];
    const seen=new Set();
    for(const name of names){
      if(method==='Pick in Switcher'){
        transition(p,2);
        const [button,...options]=picker(p).children;
        button.tap();options[names.indexOf(name)].tap();
      }
      p.card().kill();
      const selected=names.find(n=>p.logs.at(-1).includes(n+' via close'));
      assert.ok(selected);
      const custom=scenes.includes(selected);
      seen.add(custom);
      assert.equal(groups(p,'island').at(-1).animation.duration===.70,custom);
      if(method==='Pick in Switcher')p.invoke(p.controller.name,'viewWillDisappear:',p.controller,true);
      clean(p);
    }
    assert.equal(seen.size,2);
  }
});

test('Chomp is the new installation default, Hungry Chomp is opt-in and saved effects win',()=>{
  const pref=key=>pkg.prefs.find(p=>p.key===key);
  assert.equal(pref('animation').default,'Chomp');
  assert.equal(pref('hungryChomp').title,'Hungry Chomp');
  assert.equal(pref('hungryChomp').kind,'switch');
  assert.equal(pref('hungryChomp').default,false);
  for(const [prefs,expected] of [[{},'Chomp'],[{animation:null},'Chomp'],[{animation:'Glitch'},'Glitch']]){
    const p=phone({prefs});
    p.card().kill();
    assert.equal(groups(p,expected).length,expected==='Chomp'?3:12);
    clean(p);
  }
});

// Exercise the packaged artwork and its real view hierarchy. Sample the
// visible sprites instead of substituting a test version of the animation.
const material=JSON.parse(pkg.script.match(/^const materials=(.*);$/m)[1]);
function sprites(p,name){
  const image=Buffer.from(material[name],'base64');
  return walk(p.win).filter(v=>v.image?.equals(image));
}
function chompSwitcher(count=1,prefs={},options={}){
  const p=phone({resident:true,prefs:{hungryChomp:true,...prefs},...options});
  const host=p.make('SwitcherHost',p.win.bounds(),p.win);
  const vc=p.controller;
  host.nextResponder=()=>vc;
  const cards=Array.from({length:count},(_,i)=>{
    const b=p.card({frame:[68+i*288,141,266,578]});
    host.addSubview_(b.container);
    b.container.nextResponder=()=>host;
    b.scroll.contentOffset=()=>[0,0];
    return b;
  });
  const layouts=cards.map(()=>p.make('SBAppLayout'));
  vc.appLayouts=()=>layouts;
  vc._itemContainerForAppLayoutIfExists_=layout=>cards[layouts.indexOf(layout)]?.container;
  const event=name=>p.invoke(vc.name,name+':',vc,true);
  transition(p,2,'End',host);
  event('viewDidAppear');
  const b=cards[0];
  function pull(y){
    b.page.setFrame_([0,-y,266,578]);
    b.scroll.contentOffset=()=>[0,y];
    b.fire('scrollViewDidScroll:',b.scroll);
  }
  return {p,host,cards,event,b,pull};
}

test('Hungry Chomp peeks out, looks down, blinks at the user and returns to the only card',()=>{
  const {p,event}=chompSwitcher();
  p.tick(.38);
  const eyes=sprites(p,'hungryEye'), irises=sprites(p,'hungryIris'),lid=sprites(p,'hungryLid')[0];
  assert.equal(eyes.length,2);
  assert.equal(irises.length,2);
  assert.ok(eyes[0].center()[0]<201&&eyes[1].center()[0]>201);
  assert.ok(!eyes[0].superview().userInteractionEnabled());
  const height=eyes[0].frame()[3];
  const gaze=()=>irises[0].center()[1]-eyes[0].center()[1];
  const down=gaze();
  assert.ok(height>8&&down>0);
  const frames=Array.from({length:44},()=>{
    p.tick(.03);
    return {height:eyes[0].frame()[3]*eyes[0].alpha(),lid:lid.alpha(),y:gaze()};
  });
  assert.ok(frames.some(f=>f.height>.8*height&&f.y<.5*down),'looks at viewer');
  assert.ok(frames.some(f=>f.height<.5*height&&f.lid>.8),'blinks');
  assert.ok(gaze()>.6*down,'looks down again');
  p.tick(3);
  assert.equal(p.timers.length,0,'idle eyes must stop ticking');
  assert.equal(p.haptics+p.snapshots.length,0);
  event('viewWillDisappear');
  clean(p);
});

test('Hungry Chomp watches multiple cards and follows their horizontal movement',()=>{
  const {p,cards,event}=chompSwitcher(2);
  p.tick(.38);
  const eye=sprites(p,'hungryEye')[0],iris=sprites(p,'hungryIris')[0];
  const x=()=>iris.center()[0]-eye.center()[0];
  const initial=x();
  const frames=Array.from({length:50},()=>{p.tick(.05);return x();});
  assert.ok(frames.some(offset=>Math.abs(offset-initial)>1),'glances sideways');
  p.tick(1);
  const carousel=p.make('UIScrollView');
  function move(distance){
    carousel.contentOffset=()=>[distance,0];
    cards.forEach(({container},i)=>container.setFrame_([68+288*i-distance,141,266,578]));
    p.invoke(p.controller.name,'scrollViewDidScroll:',p.controller,carousel);
    p.tick(.65); // Let the scroll settle and the eyes find the nearest card.
    return x();
  }
  assert.ok(move(109)<initial&&move(182)>initial,'tracks the nearest card on either side');
  event('viewWillDisappear');
  clean(p);
});

test('a held pull opens the jaws and drools, pulling away closes them and brings out the angry brows',()=>{
  const {p,b,pull,event}=chompSwitcher();
  p.tick(.6);
  const jaws=sprites(p,'jaws')[0];
  const closed=jaws.frame()[3]*jaws.alpha();
  b.fire('scrollViewWillBeginDragging:',b.scroll);
  pull(60);p.tick(.26);
  const partial=jaws.frame()[3]*jaws.alpha();
  pull(154);p.tick(.33);
  const open=jaws.frame()[3]*jaws.alpha();
  assert.ok(closed<partial&&partial<open,'gradual reveal');
  const drool=[...sprites(p,'hungryDrip'),...sprites(p,'bead')];
  const visible=()=>drool.some(v=>v.alpha()>.25&&!v.isHidden());
  assert.ok(Array.from({length:24},()=>{p.tick(.05);return visible();}).some(Boolean));
  pull(0);p.tick(.45);
  assert.ok(jaws.frame()[3]*jaws.alpha()<open*.15);
  assert.ok(!visible());
  assert.ok(sprites(p,'hungryLeft')[0].alpha()>.4);
  assert.ok(sprites(p,'hungryRight')[0].alpha()>.4);
  release(b);
  assert.equal(p.haptics+p.snapshots.length,0,'teasing never dismisses a card');
  event('viewWillDisappear');
  clean(p);
});

test('committing a pull replaces the eyes with all three bites, including a last-card swipe',()=>{
  for(const count of [1,2]){
    const {p,b,pull}=chompSwitcher(count,{haptics:true});
    p.tick(.5);
    b.fire('scrollViewWillBeginDragging:',b.scroll);
    pull(126);p.tick(.8);
    assert.equal(sprites(p,'hungryEye').length,2);
    b.container.committed=true;
    release(b);b.kill();b.fire('prepareForReuse');
    assert.equal(sprites(p,'hungryEye').length,0);
    assert.equal(groups(p,'Chomp').length,3);
    assert.equal(groups(p,'cover').length,1);
    assert.equal(groups(p,'island')[0].animation.duration,count===1?.70:1.08);
    clean(p);
    assert.equal(p.haptics,7);
    assert.equal(p.pulses.filter(v=>v.strength>.6).length,3);
  }
});

test('the opt-in face stays out of other effects and exits promptly during an active pull',()=>{
  for(const animation of [...names,'Random']){
    const {p}=chompSwitcher(2,{animation,hungryChomp:animation!=='Chomp'});
    p.tick(.4);
    assert.equal(sprites(p,'hungryEye').length,0,animation);
    assert.equal(p.timers.length,0);
    clean(p);
  }
  for(const reason of ['preference','animation','exit','lock','dark','disabled']){
    const {p,event,b,pull}=chompSwitcher();
    p.tick(.45);b.fire('scrollViewWillBeginDragging:',b.scroll);pull(135);p.tick(.75);
    assert.equal(sprites(p,'hungryEye').length,2);
    if(reason==='preference')p.change({hungryChomp:false});
    if(reason==='animation')p.change({animation:'Glitch'});
    if(reason==='exit')event('viewWillDisappear');
    if(reason==='lock')p.lock(true);
    if(reason==='dark')p.screenOn(false);
    if(reason==='disabled')p.toggle(false);
    assert.equal(sprites(p,'hungryEye').length,0,reason);
    clean(p);
  }
});

test('empty, unsupported and rapidly reopened switchers never accumulate hungry eyes',()=>{
  for(const [count,options] of [[0,{}],[1,{cut:null}],[1,{missing:['UIImageView']}]]){
    const {p}=chompSwitcher(count,{},options);
    clean(p);
    assert.equal(sprites(p,'hungryEye').length,0);
  }
  const {p,event}=chompSwitcher(1,{},{resident:false});
  for(let i=0;i<4;i++){
    p.tick(.16);
    assert.equal(sprites(p,'hungryEye').length,2);
    event('viewWillDisappear');
    event('viewDidAppear');
  }
  p.tick(.3);
  assert.equal(sprites(p,'hungryEye').length,2);
  assert.equal(p.gone.length,1,'only the reusable empty mount is registered with the host');
  event('viewWillDisappear');
  clean(p);
});

test('Pick in Switcher shows the face for Chomp and removes it when another effect is selected',()=>{
  const {p,b,event}=chompSwitcher(2,{animation:'Pick in Switcher'});
  const [toggle,...buttons]=picker(p).children;
  const select=name=>{toggle.tap();buttons[names.indexOf(name)].tap();};
  assert.equal(sprites(p,'hungryEye').length,0);
  select('Chomp');p.tick(.45);
  assert.equal(sprites(p,'hungryEye').length,2);
  select('Glitch');
  assert.equal(sprites(p,'hungryEye').length,0);
  b.kill();
  assert.equal(groups(p,'Glitch').length,12);
  event('viewWillDisappear');
  clean(p);
});

test('screen lock immediately removes idle eyes after their animation timers have stopped',()=>{
  const {p}=chompSwitcher();
  p.tick(4);
  assert.equal(p.timers.length,0);
  assert.equal(sprites(p,'hungryEye').length,2);
  p.lock(true);
  assert.equal(sprites(p,'hungryEye').length,0);
  p.lock(false);
  clean(p);
});

test('a full mouth continues from its held position into the first bite',()=>{
  const {p,b,pull}=chompSwitcher();
  p.tick(.45);
  p.invoke(p.controller.name,'viewWillDisappear:',p.make(p.controller.name),true);
  b.fire('scrollViewWillBeginDragging:',b.scroll);
  pull(146);p.tick(.71);
  const mouth=sprites(p,'jaws')[0];
  assert.ok(mouth.alpha()>.99);
  const [x,y]=mouth.center(),[,,w,h]=mouth.frame();
  b.container.committed=true;
  release(b);b.kill();
  const track=groups(p,'jaws')[0];
  const [,,width,height]=track.layer.view.frame();
  for(const [path,first] of [['position.x',x],['position.y',y],['opacity',1],
      ['transform.scale.x',w/width],['transform.scale.y',h/height]]){
    approx(key(track,path).values[0],first);
  }
  clean(p);
});

test('the switcher scroll view can wake idle eyes if the controller lacks a scroll callback',()=>{
  const {p,host,event}=chompSwitcher(2,{}, {missing:['SBFluidSwitcherViewController.scrollViewDidScroll:']});
  p.tick(3);
  assert.equal(p.timers.length,0);
  const carousel=p.make('SBAppSwitcherScrollView',host.bounds(),host);
  carousel.contentOffset=()=>[100,0];
  const eye=sprites(p,'hungryIris')[0];
  const x=eye.center()[0];
  p.invoke(carousel.name,'setContentOffset:',carousel,[100,0]);
  p.tick(.15);
  assert.ok(eye.center()[0]<x);
  p.tick(1);
  assert.equal(p.timers.length,0);
  event('viewWillDisappear');
  clean(p);
});
