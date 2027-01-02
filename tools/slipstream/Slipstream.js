// Slipstream 0.1.1 • Strezzy / JinSB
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

// Glitch and Genie retain their original strip renderer and timing.
const effects={
  Glitch:{duration:.48},
  Genie:{duration:.64},
  Pixels:{duration:.73,tiles:pixelMotion},
  Fold:{duration:.76,tiles:foldMotion},
  Vortex:{duration:.76,tiles:vortexMotion},
  Noodles:{duration:.69,tiles:noodleMotion}
};
const names=Object.keys(effects), manual='Pick in Switcher';
let settings=null, lastMode=null, picker=null, feedback=null;

function refresh(){
  const value=pref('animation'), speed=pref('speed');
  const next={
    animation:names.includes(value)||value==='Random'||value===manual?value:'Glitch',
    speed:speed==='Fast'||speed==='Slow'?speed:'Normal',
    haptics:!!pref('haptics')
  };
  if(!next.haptics)feedback=null;
  if(settings && settings.animation!==next.animation){
    removePicker();
    lastMode=null;
  }
  settings=next;
  return next;
}
function choose(value){
  if(value===manual)return pick();
  if(value!=='Random')return value;
  const pool=names.filter(name=>name!==lastMode);
  return pool[Math.floor(Math.random()*pool.length)];
}

// JinSB delivers pref changes to resident scripts asynchronously. The optional
// picker reads a native control directly at release, even when JinSB is closed.
// Its selection lasts in memory only and never writes back to JinSB's settings.
function pick(){
  const selected=read(picker,'superview') && read(picker,'selectedSegmentIndex');
  return names[selected]||lastMode||names[0];
}
function removePicker(){
  if(picker && read(picker,'superview')){
    lastMode=pick();
    detach(picker);
  }
}
function showPicker(vc,args){
  if(refresh().animation!==manual)return;
  const state=read(args[1],'toLayoutState');
  if(read(state,'unlockedEnvironmentMode')!==2||asleep())return;
  const host=read(vc,'viewIfLoaded'), win=read(host,'window');
  if(!win)return;
  const b=win.bounds();
  if(!island(win,b)||b[2]<360)return;
  const home=host.bounds();
  if(!rect(home)||Math.abs(home[2]-b[2])>1||Math.abs(home[3]-b[3])>1)return;
  if(picker && same(read(picker,'superview'),host))return;
  if(!picker){
    const Control=cls('UISegmentedControl');
    if(!Control||!Control.instancesRespondToSelector_('initWithItems:'))return;
    picker=Control.alloc().initWithItems_(names);
    if(!picker)return;
    if(can(picker,'setApportionsSegmentWidthsByContent:'))picker.setApportionsSegmentWidthsByContent_(true);
    if(typeof whenGone==='function')whenGone(picker,'removeFromSuperview',0);
  }
  picker.setFrame_([home[0]+10,home[1]+home[3]-85,home[2]-20,36]);
  picker.setSelectedSegmentIndex_(Math.max(0,names.indexOf(lastMode)));
  host.addSubview_(picker);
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

// The fronts of four bursts break the card up from its top edge. Each
// rectangular sample becomes a square before it crosses the screen.
function pixelMotion(frame,cut){
  const [left,top,w,h]=frame, [x,y,iw,ih]=cut;
  const dx=w/4, dy=h/6, tx=x+iw/2, ty=y+ih/2;
  const ease=t=>{const k=Math.max(0,Math.min(1,t));return k*k*(3-2*k);};
  const times=Array.from({length:25},(_,i)=>i/24);
  const result=[];
  for(let i=0;i<24;i++){
    const col=i%4, row=Math.floor(i/4), seed=(i*17+7)%23/23;
    const cx=left+(col+.5)*dx, cy=top+(row+.5)*dy;
    const wave=Math.floor(i/6), split=.038+wave*.137+.052*seed;
    const size=Math.min(dx,dy)*(.16+.22*seed);
    const side=(col-1.5)/1.5, offset=(seed-.5)*w*.26;
    const end=tx+(col-1.5)*iw*.14;
    const r={u:col/4,v:row/6,w:.25,h:1/6,times,x:[],y:[],sx:[],sy:[],angle:[],opacity:[]};
    for(const t of times){
      const k=t-split, scatter=ease(k/.127), pulse=ease((k-.11)/.074);
      const curve=Math.max(0,Math.min(1,(k-.08)/.385));
      const jet=ease(curve**1.6), cross=Math.sin(Math.PI*curve);
      const expand=scatter*(1-jet);
      const reach=(side*dx*.54+offset)*expand;
      const lift=Math.min(42,h*.083)*ease(t/.53);
      const pixel=size*(1+.24*pulse)*(1-.88*jet);
      r.x.push(cx+(end-cx)*jet+reach+cross*offset);
      r.y.push(cy+(ty-cy)*jet+(seed-.55)*dy*expand-lift*(1-jet));
      r.sx.push(1-scatter+scatter*pixel/dx);
      r.sy.push(1-scatter+scatter*pixel/dy);
      r.angle.push(0);
      r.opacity.push(1-ease((curve-.85)/.15));
    }
    result.push(r);
  }
  return result;
}

// Eight attached panels fold into four pleats. Integrate their projected
// heights from a shared spine to keep the seams closed through the tilt.
function foldMotion(frame,cut){
  const [left,top,w,h]=frame, [x,y,iw,ih]=cut;
  const times=Array.from({length:25},(_,i)=>i/24);
  const ease=t=>{const p=Math.max(0,Math.min(1,t));return p*p*(3-2*p);};
  const rows=Array.from({length:8},(_,i)=>({
    u:0,v:i/8,w:1,h:1/8,times,x:[],y:[],sx:[],sy:[],angle:[],opacity:[],shade:[]
  }));
  const cx=left+w/2, tx=x+iw/2, ty=y+ih/2, dir=cx>tx?-1:1;
  for(const t of times){
    const rise=ease(t/.62), close=ease((t-.58)/.38);
    const width=1-.09*rise+.04*Math.sin(Math.PI*rise);
    const sx=width+(Math.min(.25,.62*iw/w)-width)*close;
    const rotation=dir*(.066*Math.sin(t*9.5)*(1-close)+.105*Math.sin(close*Math.PI));
    const level=top+(Math.max(y+ih+14,top-h*.16)-top)*rise;
    const ax=cx+(tx-cx)*close+dir*.06*w*Math.sin(t*6.5)*(1-close);
    const ay=level+(ty-ih*.19-level)*close;
    let accumulated=0;
    for(let i=0;i<8;i++){
      const r=rows[i], crease=3-Math.floor(i/2);
      const start=.023+crease*.128, progress=ease((t-start)/.222);
      const flex=Math.sin(Math.PI*progress/2);
      const press=Math.cos(Math.PI*progress/2);
      const stack=Math.min(.08,ih*.38/h);
      const sy=stack+(1-stack)*press+.05*Math.sin(Math.PI*progress*2);
      const center=accumulated+h/16*sy;
      r.x.push(ax-Math.sin(rotation)*center);
      r.y.push(ay+Math.cos(rotation)*center);
      r.sx.push(sx);r.sy.push(sy);r.angle.push(rotation);
      r.opacity.push(1-ease((t-.845)/.12));
      r.shade.push((i%2?.58:.27)*flex);
      accumulated+=h/8*sy;
    }
  }
  return rows;
}

// Two counterposed strands share one accelerating spin. Alternating the
// inner and outer tiles gives each strand twelve separate passes at the eye.
function vortexMotion(frame,cut){
  const [x,y,w,h]=frame, tx=cut[0]+cut[2]/2, ty=cut[1]+cut[3]/2;
  const ease=t=>{const a=Math.min(1,Math.max(0,t));return a*a*(3-2*a);};
  const times=Array.from({length:26},(_,i)=>i/25);
  const radius=Math.min(.52*w,.81*tx,.37*h), cx=x+w/2;
  const pieces=[];
  for(let j=0;j<6;j++)for(let i=0;i<4;i++){
    const r={u:i/4,v:j/6,w:1/4,h:1/6,times,x:[],y:[],sx:[],sy:[],angle:[],opacity:[]};
    const arm=i<2?-1:1, rank=(j*2+(i===0||i===3?1:0))/11;
    const px=x+w*(i+.5)/4, py=y+h*(j+.5)/6;
    const lane=Math.max(0,y+h*(.054+.777*rank)-ty);
    const reach=radius*(.38+.62*rank), lift=.058+.24*rank, fall=.50+.18*rank;
    for(const t of times){
      const spin=ease(t/.27), tug=Math.sin(Math.PI*spin);
      const p=(t-lift)/fall, dive=ease(p);
      const phase=2*Math.PI*(1.95*t+.55*t*t-1.10*rank*ease(t/.72)-.125);
      const across=arm*Math.cos(phase), depth=arm*Math.sin(phase);
      const ring=reach*(1-ease((p-.22)/.78));
      const hub=tx+(cx-tx)*.28*(1-ease(t/.54));
      const scale=(1-ease((p-.405)/.56))*(.875+.125*depth);
      const glide=spin*(1-dive);
      r.x.push((1-spin)*px+spin*(hub+across*ring)+w*.105*(.5-rank)*tug);
      r.y.push((1-spin)*py+spin*(ty+lane*(1-dive)+.165*depth*ring)-.05*h*tug);
      r.sx.push(1-spin+spin*(.035+(.60+.37*Math.abs(depth))*scale));
      r.sy.push(1-spin+spin*(.035+.64*scale));
      r.angle.push(glide*(.59*depth-.53*across)+.26*tug);
      r.opacity.push((1-spin*(.27-.27*depth))*(1-ease((p-.81)/.19)));
    }
    pieces.push(r);
  }
  return pieces;
}

// Three connected segments per ribbon. Compute the four joints first,
// then fit the image strips to them, including a small overlap at bends.
function noodleMotion(frame,cut){
  const [x,y,w,h]=frame, tx=cut[0]+cut[2]/2, ty=cut[1]+cut[3]/2;
  const times=Array.from({length:26},(_,i)=>i/25);
  const clamp=t=>Math.max(0,Math.min(1,t));
  const ease=t=>{const a=clamp(t);return a*a*(3-2*a);};
  const delays=[.195,.074,.25,.013,.13,.315,.043,.218];
  const pieces=[], mouth=Math.min(.09*h,.43*cut[3]), stride=w/8;
  for(let i=0;i<8;i++){
    const u=(i+.5)/8, px=x+w*u, lag=delays[i], aim=tx+cut[2]*(u-.5)*.42;
    const ribbons=Array.from({length:3},(_,j)=>({
      u:i/8,v:j/3,w:1/8,h:1/3,times,x:[],y:[],sx:[],sy:[],angle:[],opacity:[]
    }));
    const joints=Array.from({length:4},(_,j)=>{
      const home=y+h*j/3, end=ty+mouth*(j/3-.5);
      const d=clamp((home-end)/Math.max(.74*h,y+h-ty-mouth/2));
      return {home,end,d,span:.31+.36*d};
    });
    for(const t of times){
      const split=ease(t/.16), a=t-lag;
      const curl=Math.min(.082*w,.05*h)*ease(t/.185);
      const path=joints.map(({home,end,d,span})=>{
        const p=clamp(a/span), pull=ease(p*(.52+.48*p));
        const neck=ease((a-.13*d)/(.302+.23*d));
        const swing=Math.sin(13*a-5.75*d+1.7*i);
        const wave=curl*swing*(1-neck);
        const off=(px-aim)*(1-neck);
        const bias=(u-.5)*w*.15*split*(1-neck);
        const lift=Math.min(h*.052,Math.max(0,home-end)*.18)*ease(t/.225)*(1-pull);
        return [aim+off+wave+bias,end+(home-end)*(1-pull)-lift,neck];
      });
      const strip=ribbons.map((_,j)=>{
        const [ax,ay,n]=path[j], [bx,by,m]=path[j+1];
        const dx=bx-ax, dy=by-ay, length=Math.hypot(dx,dy);
        const width=(1-.21*split)*(1-.755*(n+m)/2);
        return {dx,dy,length,width,turn:-Math.atan2(dx,dy)};
      });
      const lap=[0];
      for(let j=1;j<3;j++){
        const l=strip[j-1], r=strip[j];
        const bend=Math.min(.74,Math.abs(l.turn-r.turn)/2);
        lap.push(.5*stride*Math.min(l.width,r.width)*Math.tan(bend));
      }
      lap.push(0);
      ribbons.forEach((r,j)=>{
        const {dx,dy,length,width,turn}=strip[j];
        const mid=.5+(lap[j+1]-lap[j])/(2*length);
        r.x.push(path[j][0]+mid*dx);r.y.push(path[j][1]+mid*dy);
        r.sx.push(width);r.sy.push(3*(length+lap[j]+lap[j+1])/h);
        r.angle.push(turn);
        r.opacity.push(1-ease(1+(a-joints[j+1].span)/.084));
      });
    }
    pieces.push(...ribbons);
  }
  return pieces;
}

// A high flick may already have sent half the page offscreen. Use only its
// visible part, in source coordinates, so no hidden rows orbit back into view.
function mosaic(stage,photo,frame,cut,mode,duration){
  const src=photo.bounds(), bounds=stage.bounds();
  if(!rect(src)||!can(photo,'resizableSnapshotViewFromRect:afterScreenUpdates:withCapInsets:'))return false;
  const [x,y,w,h]=frame, left=Math.max(0,x), top=Math.max(0,y);
  const width=Math.min(bounds[2],x+w)-left, height=Math.min(bounds[3],y+h)-top;
  if(width<40||height<cut[3]||top+height<=cut[1]+cut[3])return false;
  const pieces=effects[mode].tiles([left,top,width,height],cut);
  const scaleX=src[2]/w, scaleY=src[3]/h;
  for(const [i,p] of pieces.entries()){
    const dx=p.w*width, dy=p.h*height, ox=left+p.u*width, oy=top+p.v*height;
    const bleed=Math.min(.55,dx*.06,dy*.06);
    const l=p.u>0?bleed:0, t=p.v>0?bleed:0;
    const sw=dx+l+(p.u+p.w<.99999?bleed:0), sh=dy+t+(p.v+p.h<.99999?bleed:0);
    const slice=[src[0]+(ox-l-x)*scaleX,src[1]+(oy-t-y)*scaleY,sw*scaleX,sh*scaleY];
    const tile=photo.resizableSnapshotViewFromRect_afterScreenUpdates_withCapInsets_(slice,false,[0,0,0,0]);
    if(!tile)return false;
    const piece=box([ox,oy,dx,dy]);
    piece.layer().setOpacity_(0);
    tile.setFrame_([-l,-t,sw,sh]);
    piece.addSubview_(tile);
    if(p.shade){
      // The alternating faces catch light as their hinges close. Keep the
      // outer two faces clear at the rounded corners of the original card.
      const inset=i===0||i===pieces.length-1?Math.min(dx*.14,dy*.42):0;
      const shade=box([0,i===0?inset:0,dx,dy-inset]);
      const C=cls('UIColor');
      shade.setBackgroundColor_(i%2?C.blackColor():C.whiteColor());
      shade.layer().setOpacity_(0);
      piece.addSubview_(shade);
      group(shade,'crease',duration,p.times,[['opacity',p.shade]]);
    }
    stage.addSubview_(piece);
    const tracks=[['position.x',p.x],['position.y',p.y],['transform.scale.x',p.sx],
      ['transform.scale.y',p.sy],['opacity',p.opacity]];
    if(p.angle.some(Boolean))tracks.push(['transform.rotation.z',p.angle]);
    group(piece,mode,duration,p.times,tracks);
  }
  return true;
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
  if(feedback && feedback.id===id)feedback=null;
  uncover(item);
  detach(item.stage);
  if(!live.length)detach(dock);
}
function reset(){
  feedback=null;
  removePicker();
  while(live.length)finish(live[0].id);
}
function schedule(id,seconds){
  // Retain only a number, including when the switch is turned off mid-flight.
  after(seconds,()=>finish(id));
}
function present(card,win,bounds,stage,duration,lip){
  if(live.length && !same(live[0].win,win))reset();
  if(live.length>=3)finish(live[0].id);
  if(!dock){
    dock=box(bounds);
    dock.setAccessibilityElementsHidden_(true);
    dock.setClipsToBounds_(true);
    if(typeof whenGone==='function')whenGone(dock,'removeFromSuperview',0);
  }
  const id=++ticket;
  live.push({card,id,win,stage,lip});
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
    // Several cards can be in flight together, but only one Island should
    // react. Let earlier cards finish underneath the new reaction.
    for(const other of live)if(other.id!==id && other.lip){
      detach(other.lip);other.lip=null;
    }
    return id;
  }catch(e){finish(id);throw e;}
}
// One clock for the moving artwork, the lip of the Island and the actuator.
// Each entry is [normalized time, strength, side]. Group the little impacts
// by arrival instead of firing the actuator for every single tile.
function rhythm(mode,frame,cut){
  switch(mode){
    case 'Glitch':return [[.045,.32,-1],[.29,.21,1],[.58,.47,-1],[.735,.35,1],[.89,.64,-1]];
    case 'Genie':{
      // A very high flick has a shorter visible tail.
      const h=frame[3], mouth=Math.min(h*.14,cut[3]*.42);
      const distance=frame[1]+h-(cut[1]+cut[3]/2)-mouth/2;
      const tail=Math.max(0,Math.min(1,distance/(.72*h)));
      return [[.09,.18,0],[.33,.37,0],[.54+.36*tail,.67,0]];
    }
    case 'Pixels':
      // Capture each of the four waves as its tiles finish their flight.
      return [[.12,.16,0],...[.32,.48,.38,.69].map((power,i)=>[.505+i*.137,power,i%2?1:-1])];
    case 'Fold':return [[.238,.22,0],[.366,.31,0],[.494,.38,0],[.622,.47,0],[.88,.72,0]];
    case 'Vortex':return [[.16,.21,1],[.44,.33,-1],[.61,.43,1],[.79,.59,-1],[.91,.37,1]];
    case 'Noodles':return [[.14,.17,0],[.42,.32,-1],[.565,.29,1],[.71,.48,-1],[.845,.39,1],[.935,.56,0]];
  }
}
function react(stage,cut,mode,duration,beats){
  // This temporary black capsule sits above our own pieces. It only expands
  // outward from the measured cutout, never resizing system windows or views.
  const [x,y,w,h]=cut, lip=box(cut);
  lip.setBackgroundColor_(cls('UIColor').blackColor());
  lip.layer().setCornerRadius_(h/2);
  lip.layer().setOpacity_(0);
  const times=Array.from({length:33},(_,i)=>i/32);
  const attack=mode==='Glitch'?.024:.058;
  const decay=mode==='Glitch'?.061:mode==='Genie'?.18:.113;
  for(const [t] of beats)times.push(t,Math.max(0,t-attack),Math.min(1,t+decay*.52));
  const stamps=[...new Set(times)].sort((a,b)=>a-b);
  const sx=[],sy=[],px=[],py=[],alpha=[];
  const clamp=v=>Math.max(0,Math.min(1,v));
  const smooth=v=>{const k=clamp(v);return k*k*(3-2*k);};
  for(const t of stamps){
    let pulse=0, pull=0;
    for(const [at,strength,side] of beats){
      const gain=strength*smooth(1-Math.abs(t-at)/(t<at?attack:decay));
      pulse+=gain;pull+=gain*side;
    }
    const active=smooth(t/.23)*(1-smooth((t-.82)/.18));
    const settle=smooth(t/.04)*(1-smooth((t-.94)/.06));
    let dw,dh,offset=0;
    if(mode==='Genie'){
      // A sustained downward stretch and a plump recoil as the tail vanishes.
      const tension=smooth(t/.32)*(1-smooth((t-beats[2][0]+.14)/.14));
      dh=9*tension+6*pulse;dw=3*tension+23*pulse;
    }else if(mode==='Glitch'){
      offset=7*pull;dw=25*pulse;dh=5*pulse;
    }else if(mode==='Pixels'){
      dw=22*pulse;dh=13*pulse;offset=3*pull;
    }else if(mode==='Vortex'){
      offset=4.6*active*Math.cos(2*Math.PI*(1.95*t+.55*t*t-.125));
      dw=11*active+10*pulse;dh=3*active+9*pulse;
    }else if(mode==='Fold'){
      // Flatten into a wide crease at each snap, puff up in between.
      dw=24*pulse;dh=5*active*(1-clamp(pulse*2.25))+6*pulse*smooth((t-.7)/.15);
    }else{
      offset=6*pull;dw=4*active+12*pulse;dh=4*active+14*pulse;
    }
    dw*=settle;dh*=settle;
    sx.push(1+dw/w);sy.push(1+dh/h);
    px.push(x+w/2+offset*settle);
    py.push(y+h/2+dh*.4);
    alpha.push(smooth(t/.025)*(1-smooth((t-.97)/.03)));
  }
  group(lip,'island',duration,stamps,[
    ['position.x',px],['position.y',py],['transform.scale.x',sx],
    ['transform.scale.y',sy],['opacity',alpha]
  ]);
  stage.addSubview_(lip);
  return lip;
}

// Queue just the next beat. Ignore superseded, interrupted and late cues.
// The timer holds a numeric ticket only, never a snapshot or a card.
function nextBeat(id){
  const score=feedback;
  if(!score||score.id!==id)return;
  while(score.index<score.beats.length){
    const now=Date.now();
    const [time,strength]=score.beats[score.index];
    const due=score.start+Math.round(score.ms*time);
    if(due-now>1){
      after((due-now)/1000,()=>attempt(()=>nextBeat(id)));
      return;
    }
    score.index++;
    if(now-due>52||now-score.last<42)continue;
    if(!enabled||!pref('haptics')||asleep()){feedback=null;return;}
    if(score.varied)score.generator.impactOccurredWithIntensity_(strength);
    else score.generator.impactOccurred();
    score.last=now;
    if(score.index<score.beats.length && score.prepare)score.generator.prepare();
  }
  feedback=null;
}
function play(id,beats,duration){
  const start=Date.now(), Type=cls('UIImpactFeedbackGenerator');
  if(!Type||!Type.instancesRespondToSelector_('initWithStyle:'))return;
  const generator=Type.alloc().initWithStyle_(0);
  if(!can(generator,'impactOccurred'))return;
  feedback={id,beats,start,ms:duration*1000,last:-Infinity,index:0,generator,
    varied:can(generator,'impactOccurredWithIntensity:'),prepare:can(generator,'prepare')};
  if(feedback.prepare)generator.prepare();
  nextBeat(id);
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
  // Refresh on the actual gesture too, even if JinSB skipped a callback.
  const {animation,speed,haptics}=refresh(), mode=choose(animation);
  const duration=effects[mode].duration*(speed==='Slow'?1.35:speed==='Fast'?.75:1);
  const stage=box(bounds), render=effects[mode].tiles?mosaic:assemble;
  if(!render(stage,photo,frame,cut,mode,duration)){
    trace('card slices unavailable');return;
  }
  const beats=rhythm(mode,frame,cut);
  const lip=attempt(()=>react(stage,cut,mode,duration,beats));
  if(!enabled||!same(read(card,'window'),win)||asleep())return;
  const id=present(card,win,bounds,stage,duration,lip);
  lastMode=mode;
  feedback=null;
  if(haptics)attempt(()=>play(id,beats,duration));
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
  const power=()=>{if((live.length||picker)&&asleep())reset();};
  watch('SBLockScreenManager','_sendUILockStateChangedNotification',power);
  watch('SBBacklightController','_notifyObserversDidTransitionToBacklightState:source:',power);
  watch(Switcher,'viewWillDisappear:',reset,true);
}
let pickerHooks=false;
function status(){
  const {animation,speed,haptics}=refresh();
  trace('received '+animation+', '+speed+', haptics '+(haptics?'on':'off'));
  if(!ready||pickerHooks||animation!==manual)return;
  // Register the two transition callbacks only when a user opts in. Without
  // a reliable exit callback, don't attach anything to the switcher.
  pickerHooks=true;
  const prefix='layoutStateTransitionCoordinator:transitionDid';
  const begin=watch(Switcher,prefix+'BeginWithTransitionContext:',removePicker,true);
  const end=begin && watch(Switcher,prefix+'EndWithTransitionContext:',showPicker);
  if(!end)log('Slipstream: picker unavailable on this layout. Choose an effect in JinSB.');
}
onPrefs(status);
onSwitch(on=>{enabled=!!on;if(!enabled)reset();else status();});
if(!release&&!coast&&!close)log('Slipstream: compatible App Switcher callbacks unavailable. Using iOS.');
trace('hooks: reuse '+!!reuse+', release '+!!release+', coast '+!!coast+', close '+!!close);
status();
})();
