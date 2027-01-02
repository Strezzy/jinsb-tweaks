// Slipstream 0.1.0 • Strezzy / JinSB
// SPDX-License-Identifier: GPL-3.0-only
// Inspired by Swallow by Billie (https://github.com/Billie0x/Swallow).
// Original JinSB implementation. SpringBoard always owns the drag and dismissal.
(() => {
'use strict';
const Card='SBFluidSwitcherItemContainer', Switcher='SBFluidSwitcherViewController';
const View=cls('UIView'), Key=cls('CAKeyframeAnimation'), Group=cls('CAAnimationGroup');
const live=[], hold='slipstream.cover';
let enabled=true, drawing=false, dock=null, ticket=0;
const attempt=(fn,fallback=null)=>{try{return fn();}catch(_){return fallback;}};
const can=(o,s)=>!!o && !!attempt(()=>o.respondsToSelector_(s));
const read=(o,s)=>can(o,s)?attempt(()=>o[s]()):null;
const same=(a,b)=>a===b || !!(a && b && attempt(()=>a.isEqual_(b)));
const rect=r=>Array.isArray(r) && r.length===4 && r.every(Number.isFinite) && r[2]>0 && r[3]>0;
const trace=s=>{if(pref('diagnostics'))log('Slipstream: '+s);};
const detach=v=>{if(v)attempt(()=>v.removeFromSuperview());};
function asleep(){
  const lock=read(cls('SBLockScreenManager'),'sharedInstance');
  const lit=read(read(cls('SBBacklightController'),'sharedInstance'),'screenIsOn');
  return !!(read(lock,'isUILocked')||read(lock,'isLockScreenVisible')||lit===false||lit===0);
}
function island(win,bounds){
  const screen=read(win,'screen')||read(read(win,'windowScene'),'screen')||read(cls('UIScreen'),'mainScreen');
  const r=read(read(screen,'_exclusionArea'),'rect');
  if(!rect(bounds)||!rect(r))return null;
  const [x,y,w,h]=bounds;
  if(x||y||w>=h||r[1]<3||r[1]>38||r[2]<60||r[2]>195||r[3]<15||r[3]>60||
     Math.abs(r[0]+r[2]/2-w/2)>10)return null;
  return r;
}
function frameOf(page,win,b){
  // A fast flick can move the model offscreen before the last visible frame.
  const layer=read(page.layer(),'presentationLayer'), root=read(win.layer(),'presentationLayer');
  if(layer && root && can(layer,'convertRect:toLayer:')){
    const f=attempt(()=>layer.convertRect_toLayer_(layer.bounds(),root));
    if(rect(f))return f;
  }
  return page.convertRect_toView_(b,win);
}
function visible(f,b){
  if(!rect(f))return false;
  const [x,y,w,h]=f;
  return w>=90 && h>=100 && w<=b[2]+2 && h<=b[3]+2 &&
    Math.min(x+w,b[2])-Math.max(x,0)>=w*.35 && Math.min(y+h,b[3])-Math.max(y,0)>=h*.12;
}
function group(view,name,seconds,times,tracks){
  const g=Group.animation();
  const items=tracks.map(([path,values])=>{
    const a=Key.animationWithKeyPath_(path);
    a.setValues_(values);a.setKeyTimes_(times);a.setDuration_(seconds);
    return a;
  });
  g.setAnimations_(items);g.setDuration_(seconds);
  view.layer().addAnimation_forKey_(g,'slipstream.'+name);
}
function box(frame){
  const v=View.alloc().initWithFrame_(frame);
  v.setUserInteractionEnabled_(false);
  return v;
}

// Build all poses once per swipe. Core Animation runs the in-between frames.
function flight(mode,frame,cut,count){
  const [left,top,w,h]=frame, row=h/count, cx=left+w/2;
  const tx=cut[0]+cut[2]/2, ty=cut[1]+cut[3]/2;
  const clamp=t=>Math.max(0,Math.min(1,t));
  const ease=t=>{const p=clamp(t);return p*p*(3-2*p);};
  const blend=(a,b,t)=>a+(b-a)*t;
  const genie=mode==='Genie';
  const times=genie?Array.from({length:25},(_,i)=>i/24):
    [0,.045,.064,.13,.148,.21,.23,.29,.311,.36,.38,.43,.451,.51,.535,.59,.62,.69,.72,.78,.81,.87,.91,.96,1];
  const rows=Array.from({length:count},()=>({
    times,x:[],y:[],sx:[],sy:[],opacity:[],...(genie?{}:{split:[],tint:[]})
  }));
  if(genie){
    // Pull the leading corner in first. The lag depends on distance to
    // the mouth so the visible part still stretches on a high flick.
    const mouth=Math.min(h*.14,cut[3]*.42), neck=Math.min(w*.27,cut[2]*.51);
    const travel=Math.max(.72*h,top+h-ty-mouth/2);
    const side=cx>tx+4?-1:1;
    for(const t of times){
      // Neighbours share a boundary for every keyframe. Interpolation
      // therefore also preserves the join as the trailing edge whips up.
      let a;
      for(let i=0;i<=count;i++){
        const v=i/count, home=top+h*v, end=ty+mouth*(v-.5);
        const delay=clamp((home-end)/travel), q=clamp(t/(.355+.6*delay));
        const pull=q*(.48+.52*q), b=blend(home,end,pull*(.45+pull*(2.1-1.55*pull)));
        if(i){
          const r=rows[i-1], u=(i-.5)/count;
          const d=clamp((top+h*u-ty-mouth*(u-.5))/travel);
          const pinch=ease((t-.23*d)/(.33+.36*d));
          const bow=Math.sin(Math.PI*pinch)*Math.cos((t-.12)*5.2);
          const tail=(1-pinch)*Math.sin(t*6.8)*u*u;
          const swell=.083*u*(1-pinch)*Math.sin(Math.PI*clamp(t/.62));
          r.x.push(blend(cx,tx,pinch)+side*w*(.141*bow+.079*tail));
          r.y.push((a+b)/2);
          r.sx.push(blend(1,neck/w,pinch)+swell);
          r.sy.push((b-a)/row);
          r.opacity.push(1-ease((t-.264-.60*d)/.096));
        }
        a=b;
      }
    }
  }else{
    // Every impulse has a short attack and a held offset. Adjacent bands
    // briefly disagree on direction, then stream toward a common target.
    const jumps=[-.84,.24,.09,.68,-.27,.91,-.15,-.48,.05,.51,-1,.14];
    for(let i=0;i<count;i++){
      const r=rows[i], u=(i+.5)/count, home=top+h*u;
      const launch=.165+.31*u+.076*((i*7+3)%11)/10;
      for(let k=0;k<times.length;k++){
        const t=times[k], beat=Math.floor(k/2);
        const kick=jumps[(i+beat*5)%jumps.length], flash=clamp(t/.045);
        const p=clamp((t-launch)/.425), jet=ease(p*p), lock=1-ease((p-.35)/.58);
        const pulse=flash*lock*(beat%3===2?.39:1), dx=kick*pulse;
        const flare=Math.sin(Math.PI*p);
        const lift=clamp(t/.6)*Math.min(row*.85,Math.max(0,(home-ty)*.28));
        r.x.push(blend(cx,tx,jet)+w*(.19*dx+.047*flare*(i%2?1:-1)));
        r.y.push(blend(home-lift,ty,jet));
        r.sx.push(blend(1,Math.min(.31,cut[2]*.49/w),jet)+.13*dx+.18*flare);
        r.sy.push(blend(1,Math.min(.15,cut[3]*.24/row),ease(p))*(1-.14*Math.abs(dx)));
        r.opacity.push(1-ease((p-.75)/.25));
        r.split.push(Math.min(16,w*.063)*(.22*flash*lock+.78*Math.abs(dx)));
        r.tint.push(.84*pulse);
      }
    }
  }
  return rows;
}

// Two narrow bars tucked behind each strip show only as the image splits.
// They inherit the strip's trajectory, without more copies of the app.
function chroma(row,w,h,pose,duration,colors){
  const depth=Math.min(w/3,28);
  for(const sign of [-1,1]){
    const edge=box([sign<0?0:w-depth,0,depth,h]);
    edge.setBackgroundColor_(colors[sign<0?0:1]);
    edge.layer().setOpacity_(0);
    row.addSubview_(edge);
    const split=pose.split.map((n,j)=>sign*Math.min(depth,n/pose.sx[j]));
    group(edge,sign<0?'red':'cyan',duration,pose.times,[
      ['transform.translation.x',split],['opacity',pose.tint]
    ]);
  }
}
function assemble(stage,photo,frame,cut,mode,duration){
  const [left,top,w,h]=frame, src=photo.bounds();
  if(!rect(src)||!can(photo,'resizableSnapshotViewFromRect:afterScreenUpdates:withCapInsets:'))return false;
  const count=mode==='Genie'?22:12, height=h/count, dy=src[3]/count;
  const poses=flight(mode,frame,cut,count);
  const C=cls('UIColor');
  const colors=mode==='Glitch'?[C.colorWithRed_green_blue_alpha_(1,.05,.27,1),
    C.colorWithRed_green_blue_alpha_(.02,.96,1,1)]:null;
  // Crop only this one frozen card, never the screen or adjacent apps.
  // Extend interior edges by half a point so subpixel sampling won't open seams.
  const bleed=Math.min(.55,height*.07), pad=bleed*src[3]/h;
  for(let i=0;i<count;i++){
    const before=i?pad:0, after=i<count-1?pad:0;
    const slice=[src[0],src[1]+dy*i-before,src[2],dy+before+after];
    const part=photo.resizableSnapshotViewFromRect_afterScreenUpdates_withCapInsets_(slice,false,[0,0,0,0]);
    if(!part)return false;
    const p=poses[i], row=box([left,top+i*height,w,height]);
    row.layer().setOpacity_(0);
    if(colors)chroma(row,w,height,p,duration,colors);
    part.setFrame_([0,i?-bleed:0,w,height+(i?bleed:0)+(i<count-1?bleed:0)]);
    row.addSubview_(part);
    stage.addSubview_(row);
    group(row,mode,duration,p.times,[
      ['position.x',p.x],['position.y',p.y],['transform.scale.x',p.sx],
      ['transform.scale.y',p.sy],['opacity',p.opacity]
    ]);
  }
  return true;
}

// One empty, touch-through mount can be reclaimed if the host exits. Do not
// register each snapshot with whenGone, which would extend its lifetime.
function uncover(item){
  if(item.card)attempt(()=>item.card.layer().removeAnimationForKey_(hold));
  item.card=null;
}
function finish(id){
  const index=live.findIndex(r=>r.id===id);
  if(index<0)return;
  const [item]=live.splice(index,1);
  uncover(item);
  detach(item.stage);
  if(!live.length)detach(dock);
}
function reset(){
  while(live.length)finish(live[0].id);
}
function schedule(id,seconds){
  // Retain only a number, including when the switch is turned off mid-flight.
  after(seconds,()=>finish(id));
}
function present(card,win,bounds,stage,duration){
  if(live.length && !same(live[0].win,win))reset();
  if(live.length>=3)finish(live[0].id);
  if(!dock){
    dock=box(bounds);
    dock.setAccessibilityElementsHidden_(true);
    dock.setClipsToBounds_(true);
    if(typeof whenGone==='function')whenGone(dock,'removeFromSuperview',0);
  }
  const id=++ticket;
  live.push({card,id,win,stage});
  try{
    dock.setFrame_(bounds);
    dock.addSubview_(stage);
    if(!same(dock.superview(),win))win.addSubview_(dock);
    if(!same(stage.window(),win))throw Error('unmounted');
    schedule(id,duration+.035);
    // No changes to the card's model. Even if cleanup never runs, this
    // temporary opacity animation expires and reveals the native view.
    const cover=Key.animationWithKeyPath_('opacity');
    cover.setValues_([0,0]);cover.setDuration_(duration);
    card.layer().addAnimation_forKey_(cover,hold);
  }catch(e){finish(id);throw e;}
}
function impact(){
  const feedback=cls('UIImpactFeedbackGenerator');
  if(feedback && feedback.instancesRespondToSelector_('initWithStyle:')){
    const g=feedback.alloc().initWithStyle_(0);
    if(can(g,'impactOccurred'))g.impactOccurred();
  }
}
function start(card,via){
  if(!card || live.some(item=>same(item.card,card)))return;
  const clock=pref('diagnostics')?Date.now():null;
  if(!card.isKindOfClass_(cls(Card)))return;
  const win=read(card,'window');
  if(!win||card.isHidden()||card.alpha()<=.01||win.isHidden()||asleep()){
    trace(via+' skipped, no visible unlocked card');return;
  }
  const bounds=win.bounds(), cut=island(win,bounds);
  if(!cut){trace('no centered portrait Island');return;}
  const page=read(card,'_pageView')||card;
  if(!same(read(page,'window'),win)||page.isHidden()||page.alpha()<=.01||
      !can(page,'snapshotViewAfterScreenUpdates:')){
    trace('no visible page');return;
  }
  const b=page.bounds(), frame=rect(b)&&frameOf(page,win,b);
  if(!visible(frame,bounds)){trace(via+' skipped, card outside window');return;}
  const photo=page.snapshotViewAfterScreenUpdates_(false);
  if(!photo){trace('snapshot unavailable');return;}
  const captured=clock===null?0:Date.now()-clock;
  const selected=pref('animation'), speed=pref('speed');
  const mode=selected==='Genie'||(selected==='Random'&&Math.random()<.5)?'Genie':'Glitch';
  const duration=(mode==='Genie'?.64:.48)*(speed==='Slow'?1.35:speed==='Fast'?.75:1);
  const stage=box(bounds);
  if(!assemble(stage,photo,frame,cut,mode,duration)){
    trace('card slices unavailable');return;
  }
  if(!enabled||!same(read(card,'window'),win)||asleep())return;
  present(card,win,bounds,stage,duration);
  if(pref('haptics'))attempt(impact);
  if(clock!==null)trace(mode+' via '+via+', capture '+captured+' ms, total setup '+(Date.now()-clock)+' ms');
}

function watch(name,sel,fn,before=false){
  return attempt(()=>{
    const k=cls(name);
    if(!k||!k.instancesRespondToSelector_(sel))return false;
    return hook(name,sel,(self,orig,...args)=>{
      // Keep orig outside our guard. An original error must never retry a close.
      if(before)observe(fn,self,args);
      const result=orig(...args);
      if(!before)observe(fn,self,args);
      return result;
    })!==false;
  },false);
}
function observe(fn,self,args){
  if(!enabled||drawing)return;
  drawing=true;
  try{fn(self,args);}catch(_){attempt(()=>trace('unsupported card layout or animation, using iOS'));}
  finally{drawing=false;}
}
function released(card){
  // SpringBoard has already decided. Decelerating by itself can just mean
  // an aborted swipe is springing back. Never infer intent from velocity.
  if(read(card,'isDeceleratingTowardsKillZone'))start(card,'release');
  else trace('release without a confirmed close');
}
const reuse=watch(Card,'prepareForReuse',card=>{
  for(const item of live)if(same(item.card,card))uncover(item);
},true);
const ready=!!(reuse && View && Key && Group);
const release=ready && watch(Card,'scrollViewDidEndDragging:willDecelerate:',released);
const coast=ready && watch(Card,'scrollViewWillBeginDecelerating:',released);
// On versions without the early signal, take the last visible frame before
// iOS removes the card. No app is ever closed by this script.
const close=ready && watch(Switcher,'killContainer:forReason:',(_,args)=>start(args[0],'close'),true);
if(ready){
  // If a card is caught and dragged again, give its live view back immediately.
  watch(Card,'scrollViewWillBeginDragging:',card=>{
    const active=live.find(item=>same(item.card,card));
    if(active)finish(active.id);
  },true);
  const power=()=>{if(live.length&&asleep())reset();};
  watch('SBLockScreenManager','_sendUILockStateChangedNotification',power);
  watch('SBBacklightController','_notifyObserversDidTransitionToBacklightState:source:',power);
  watch(Switcher,'viewWillDisappear:',reset,true);
}
function status(){
  trace('hooks: reuse '+!!reuse+', release '+!!release+', coast '+!!coast+', close '+!!close);
}
onPrefs(status);
onSwitch(on=>{enabled=!!on;if(!enabled)reset();else status();});
if(!release&&!coast&&!close)log('Slipstream: compatible App Switcher callbacks unavailable. Using iOS.');
status();
})();
