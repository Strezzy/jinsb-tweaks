// Banner Flux 0.1.10 • Strezzy / JinSB
// SPDX-License-Identifier: GPL-3.0-only
// Only decorates an existing, visible banner. iOS owns all notification data,
// delivery, dismissal, gestures and navigation. The preview uses synthetic text.
(() => {
'use strict';
const V=cls('UIView'), C=cls('UIColor'), kind='NCNotificationShortLookViewController';
let enabled=true, busy=false, cursor=0, last=!!pref('test'), fx=null;
const records=[], pending=[], palette=new Map(), warned=new Set();
let dock=null, previewWindow=null;
const action=(fn,fallback=null)=>{try{return fn();}catch(_){return fallback;}};
const can=(o,key)=>!!o && action(()=>o.respondsToSelector_(key),false);
const read=(o,key)=>can(o,key)?action(()=>o[key]()):null;
const same=(a,b)=>a===b || !!(a && b && action(()=>a.isEqual_(b),false));
const nameOf=o=>String(read(o,'class')||'');
const instance=(v,name)=>action(()=>{const K=cls(name);return K && v.isKindOfClass_(K);},false);
const rect=r=>r && r.length===4 && r.every(Number.isFinite) && r[2]>0 && r[3]>0;
const rgba=(col,opacity=1)=>C.colorWithRed_green_blue_alpha_(col[0],col[1],col[2],opacity);
const report=s=>{if(!warned.has(s)){warned.add(s);log('Banner Flux: '+s);}};
const detach=v=>{if(v)action(()=>v.removeFromSuperview());};
function guard(fn) {
  if(busy || !enabled)return;
  busy=true;
  try{return fn();}catch(_){report('Skipped an unsupported banner layout.');}finally{busy=false;}
}
function asleep(){
  const mgr=read(cls('SBLockScreenManager'),'sharedInstance');
  const on=read(read(cls('SBBacklightController'),'sharedInstance'),'screenIsOn');
  return !!(read(mgr,'isUILocked') || read(mgr,'isLockScreenVisible') || on===false || on===0);
}
// New keys keep a saved 0.1.8 "Dynamic Island" out of the animation menu.
// Missing preferences select Dynamic Island with Jelly.
function fromIsland(){
  const value=pref('island');
  return value==null || !!value;
}
function animation(){
  const value=pref('animation');
  return value==='Soft Bounce'||value==='Glass Pill'?value:'Jelly';
}
// Both Jelly entrances use the same compression, recoil and alternating roll.
// Only the classic banner translates down from above the screen.
const jelly={
  duration:1.18,
  width:[.48,.54,.67,.86,1.035,.99,.86,.82,.93,1.025,.99,.91,.94,1.015,.99,.965,.995,1.006,.994,1,1],
  height:[.61,.95,1.38,1.2,.68,.78,1.14,1.26,1.09,.83,.88,1.1,1.14,.99,.91,.98,1.06,1.01,.97,1,1],
  roll:[0,.018,.045,.052,.012,-.054,-.062,-.016,.036,.045,.012,-.027,-.03,-.005,.018,.015,-.004,-.01,.001,.004,0]
};
function animate(view,mode) {
  const glass=mode==="Glass Pill";
  const duration=mode==="Jelly"?jelly.duration:glass ? .74:.68;
  function track(path,values) {
    const a=cls("CAKeyframeAnimation").animationWithKeyPath_("transform."+path);
    a.setValues_(values);
    a.setDuration_(duration);
    view.layer().addAnimation_forKey_(a,"bannerflux."+path);
  }
  if(mode==="Jelly"){
    track("translation.y",[-108,-94,-47,15,33,16,-5,-10,-3,6,8,3,-2,-3,0,2,1,0,-.5,0,0]);
    track("scale.x",jelly.width);
    track("scale.y",jelly.height);
    track("rotation.z",jelly.roll);
  } else if(glass){
    track("translation.y",[-72,-69,-49,-10,21,25,9,-6,-7,-1,4,2,-1,0,0]);
    track("scale.x",[.31,.26,.35,.68,1.036,.99,.88,.91,1.012,1.018,.976,.99,1.006,1,1]);
    track("scale.y",[.43,.56,1.16,1.29,.76,.83,1.15,1.1,.95,.94,1.04,1.02,.99,1,1]);
  } else {
    track("translation.y",[-146,-125,-71,-8,33,39,14,-10,-14,-5,6,8,2,-2,-1,0]);
    track("scale.y",[1,1.03,1.08,1.09,.94,.89,.99,1.05,1.03,1,.97,.98,1,1.01,1,1]);
  }
}

const colors=[
 ["com.apple.mobilesms","Messages",.1,.86,.29],
 ["com.apple.mobilemail","Mail",.04,.55,1],
 ["com.google.ios.youtube","YouTube",1,.07,.09],
 ["com.apple.podcasts","Podcasts",.68,.18,1],
 ["com.toyopagroup.picaboo","Snapchat",1,.91,0],
 ["com.burbn.instagram","Instagram",1,.09,.53]
];

function identity(vc) {
  const r=read(vc,'notificationRequest');
  const id=String(read(r,'topLevelSectionIdentifier')||read(r,'sectionIdentifier')||read(r,'sectionID')||'');
  return {id,requestKey:String(read(r,'notificationIdentifier')||'')};
}
function iconFor(id) {
  const img=cls('UIImage');
  return id && can(img,'_applicationIconImageForBundleIdentifier:format:scale:')?
    action(()=>img._applicationIconImageForBundleIdentifier_format_scale_(id,0,1)):null;
}
function accent(id) {
  const key=id.toLowerCase(), known=colors.find(a=>a[0]===key);
  if(known)return known.slice(2);
  if(palette.has(key))return palette.get(key);
  const icon=iconFor(id);
  let choices=read(icon,'_lp_dominantColors');
  if(!Array.isArray(choices)||!choices.length)choices=[read(icon,'pui_averageColor')];
  let best=[.24,.52,.85], score=-1;
  for(let i=0;i<Math.min(6,choices.length);i++){
    const col=['redComponent','greenComponent','blueComponent'].map(n=>read(choices[i],n));
    if(!col.every(Number.isFinite))continue;
    const rgb=col.map(n=>Math.max(0,Math.min(1,n)));
    const high=Math.max(...rgb), low=Math.min(...rgb);
    const s=(high-low)*2+Math.min(high,1-low)*.4-i*.07;
    if(s>score){score=s;best=rgb;}
  }
  if(key){if(palette.size>=40)palette.delete(palette.keys().next().value);palette.set(key,best);}
  return best;
}
function box(f){
  const v=V.new();
  v.setFrame_(f);v.setUserInteractionEnabled_(false);
  return v;
}
function reclaim(v,sel,arg){
  if(typeof whenGone==='function')action(()=>whenGone(v,sel,arg));
}
function keys(v,id,duration,tracks) {
  const g=cls('CAAnimationGroup').animation(), K=cls('CAKeyframeAnimation');
  const a=tracks.map(([key,values,times])=>{
    const t=K.animationWithKeyPath_(key);
    t.setValues_(values);if(times)t.setKeyTimes_(times);t.setDuration_(duration);return t;
  });
  g.setAnimations_(a);g.setDuration_(duration);
  v.layer().addAnimation_forKey_(g,'bannerflux.'+id);
}
function unkey(v,id){action(()=>v.layer().removeAnimationForKey_('bannerflux.'+id));}
function roundSurface(view,radius){
  if(can(view,'setOpaque:'))view.setOpaque_(false);
  view.setClipsToBounds_(true);
  view.layer().setCornerRadius_(radius);
}
function pane(f,rgb,radius,bright=false,anchored=false) {
  const w=f[2], h=f[3], shell=box(f);
  roundSurface(shell,radius);
  // The glass renderer draws its own rim, independent of the shell's clip.
  // Give it native rounded corners or use a clipped blur without that rim.
  const corners=action(()=>{
    const K=cls('UICornerConfiguration'), E=cls('UIVisualEffectView');
    if(can(K,'capsuleConfigurationWithMaximumRadius:') && E.instancesRespondToSelector_('setCornerConfiguration:'))
      return K.capsuleConfigurationWithMaximumRadius_(radius);
  });
  const glass=cls('UIGlassEffect');
  const effect=(corners && can(glass,'effectWithStyle:') && action(()=>glass.effectWithStyle_(0)))
    || action(()=>cls('UIBlurEffect').effectWithStyle_(bright?1:2));
  if(effect){
    const base=cls('UIVisualEffectView').alloc().initWithEffect_(effect);
    if(base){
      base.setFrame_([0,0,w,h]);base.setAutoresizingMask_(18);
      roundSurface(base,radius);
      if(corners && can(base,'setCornerConfiguration:'))base.setCornerConfiguration_(corners);
      base.setUserInteractionEnabled_(false);shell.addSubview_(base);
    }
  }
  const paper=bright?[.98,.99,1]:[.035,.045,.085];
  shell.setBackgroundColor_(rgba(paper,effect ? (anchored ? .15 : .50) : .98));
  function wash(c,a) {
    const v=box([0,0,w,h]);v.setBackgroundColor_(rgba(c,a));v.setAutoresizingMask_(18);
    shell.addSubview_(v);return v;
  }
  wash(paper,anchored ? .20 : (bright ? .43 : .39));
  // Pulse the tint itself. Straight highlight strips leave square edges.
  const tint=wash(rgb,anchored ? (bright ? .31 : .46) : (bright ? .15 : .225));
  keys(tint,'glint',.79,[['opacity',[.8,1,.86,.97,1]]]);
  return shell;
}
// Only use measured portrait cutouts. Never guess an Island location on a notch,
// rotated display, compact window, or when the display APIs are unavailable.
function island(win){
  const screen=read(win,'screen') || read(read(win,'windowScene'),'screen') || read(cls('UIScreen'),'mainScreen');
  const r=read(read(screen,'_exclusionArea'),'rect'), b=read(win,'bounds');
  if(!rect(r)||!rect(b)||b[2]>=b[3]||r[1]<3||r[1]>38||r[2]<60||r[2]>195||
     r[3]<15||r[3]>60||Math.abs(r[0]+r[2]/2-b[2]/2)>10)return null;
  return r;
}
// The stationary black center and the expanding surface share window coordinates.
const closeTime=.44;
const entrances={
  'Soft Bounce':{
    duration:.68,
    wide:[0,.17,.49,.78,.96,1.009,.997,1,1,1,1],
    tall:[0,.02,.14,.57,.96,1.087,.976,1.012,.998,1,1]
  },
  'Glass Pill':{
    duration:.74,
    wide:[0,.35,.88,1.018,.91,1.035,.96,1.015,.993,1,1],
    tall:[0,.005,.048,.34,1.115,.91,1.038,.984,1.006,1,1]
  },
  Jelly:{duration:jelly.duration,revealTime:.76}
};
function core(parent,cut) {
  const v=box(cut);
  v.layer().setCornerRadius_(cut[3]/2);
  v.setBackgroundColor_(C.blackColor());
  parent.addSubview_(v);
  return v;
}
function bubbleFrame(cut,frame) {
  return [frame[0],cut[1],frame[2],frame[1]+frame[3]-cut[1]];
}
function iris(v,f,duration,opacity,phase){
  const dark=box([0,0,f[2],f[3]]);
  dark.setAutoresizingMask_(18);
  dark.setBackgroundColor_(C.blackColor());dark.layer().setOpacity_(0);
  v.addSubview_(dark);
  keys(dark,'iris',duration,[['opacity',opacity,phase]]);
  return dark;
}
function morph(v,f,cut,mode,reverse=false,shade=0,tilt=0) {
  const profile=entrances[mode], duration=reverse?closeTime:profile.duration;
  // The top midpoint stays at the cutout even when unwinding a tilt.
  const phase=reverse ? [0,.10,.24,.42,.62,.78,.91,1]
                      : [0,.08,.18,.28,.39,.51,.62,.72,.82,.91,1];
  const wide=reverse ? [1,.985,1.018,.86,.55,.22,.04,0] : profile.wide;
  const tall=reverse ? [1,1.045,.84,.46,.16,.035,0,0] : profile.tall;
  const sx=cut[2]/f[2], sy=cut[3]/f[3], edge=Number(v.layer().cornerRadius());
  const maxWidth=f[2]+Math.min(12,2*Math.max(0,f[0]-3));
  const widths=wide.map(p=>Math.min(maxWidth/f[2],sx+(1-sx)*p));
  const heights=tall.map(p=>sy+(1-sy)*p);
  const mid=cut[0]+cut[2]/2, center=f[0]+f[2]/2;
  const dark=iris(v,f,duration,reverse?[shade,shade,Math.max(shade,.28),Math.max(shade,.78),1,1,1,1]:
    [1,1,.93,.54,.13,.02,0,0,0,0,0],phase);
  const px=wide.map(p=>mid+(center-mid)*Math.min(1,p));
  const py=heights.map(s=>cut[1]+f[3]*s*.5);
  const tracks=[
    ['position.x',px,phase],['position.y',py,phase],
    ['transform.scale.x',widths,phase],['transform.scale.y',heights,phase],
    ['cornerRadius',tall.map(p=>f[3]/2+(edge-f[3]/2)*Math.min(1,p)),phase]
  ];
  if(tilt){
    const turn=[tilt,.73*tilt,.22*tilt,0,0,0,0,0];
    for(let i=0;i<3;i++){
      const half=f[3]*heights[i]/2;
      px[i]-=Math.sin(turn[i])*half;
      py[i]=cut[1]+Math.cos(turn[i])*half;
    }
    tracks.push(['transform.rotation.z',turn,phase]);
  }
  if(reverse)tracks.push(['opacity',[1,1,0],[0,.97,1]]);
  keys(v,'island',duration,tracks);
  if(reverse)v.layer().setOpacity_(0);
  return dark;
}
function jellyPop(v,f,cut,letters){
  const [left,,w,h]=f, [x,top,cw,ch]=cut;
  const center=left+w/2, origin=x+cw/2, edge=Number(v.layer().cornerRadius());
  const phase=[], px=[], py=[], sx=[], sy=[], roll=[], radius=[];
  const dx=[], dy=[], textX=[], textY=[];
  // Rotate around the top midpoint instead of the layer center. Compensating
  // in position keeps the glass attached without changing UIKit's anchorPoint.
  function frame(time,pivot,width,height,angle,r){
    const limit=Math.min(2*(top-1)/w,8/height);
    const a=Math.max(-limit,Math.min(limit,angle)), sin=Math.sin(a), cos=Math.cos(a);
    const room=center-Math.abs(pivot-center)-Math.abs(sin)*height;
    width=Math.max(cw,Math.min(width,2*room));
    phase.push(time);roll.push(a);radius.push(r);
    px.push(pivot-sin*height/2);py.push(top+cos*height/2);
    sx.push(width/w);sy.push(height/h);
    // The icon and text ride the lower half of the bubble, with less vertical
    // distortion than the glass. The native view's model frame stays untouched.
    const depth=(height+ch)/2;
    dx.push(pivot-center-sin*depth);dy.push(cos*depth-(h+ch)/2);
    textX.push(Math.min(1.015,width/w));textY.push(1+.48*(height/h-1));
  }
  // Spread out of the measured cutout first. Then use Classic's impact,
  // squash and diminishing left/right rebounds instead of a vertical drop.
  for(const [time,across,down] of [[0,0,0],[.04,.25,.008],[.08,.67,.09],[.114,.73,.68]]){
    frame(time,origin+(center-origin)*across,cw+(w-cw)*across,ch+(h-ch)*down,
      .036*down,h/2+(edge-h/2)*down);
  }
  const travel=Math.min(100,h-ch);
  for(let i=3;i<jelly.width.length;i++){
    const stretch=i===3?jelly.height[2]:jelly.height[i];
    frame(i/(jelly.width.length-1),center,w*jelly.width[i],
      h+travel*(stretch-1),jelly.roll[i],edge);
  }
  const turn=['transform.rotation.z',roll,phase];
  letters.push(['transform.translation.x',dx,phase],['transform.translation.y',dy,phase],
    ['transform.scale.x',textX,phase],['transform.scale.y',textY,phase],turn);
  keys(v,'island',jelly.duration,[
    ['position.x',px,phase],['position.y',py,phase],
    ['transform.scale.x',sx,phase],['transform.scale.y',sy,phase],turn,
    ['cornerRadius',radius,phase]
  ]);
  return iris(v,f,jelly.duration,[1,1,.9,.5,.14,0,0],[0,.04,.08,.135,.20,.29,1]);
}
function openIsland(v,f,cut,mode,content) {
  // Keep the original text reveal time even while Jelly continues to wobble.
  const {duration,revealTime=duration}=entrances[mode], ramp=revealTime/duration;
  const letters=[['opacity',[0,0,.52,1,1],[0,.38*ramp,.49*ramp,.61*ramp,1]]];
  const dark=mode==='Jelly'?jellyPop(v,f,cut,letters):morph(v,f,cut,mode);
  keys(content,'reveal',duration,letters);
  return dark;
}

// JinSB can retain each unique whenGone target until the host goes away.
// Register just one empty touch-through mount for live effects. It never
// owns notification contents. Detach every child on replacement or teardown.
function disposeFx(o=fx) {
  if(!o||o!==fx)return;
  fx=null;
  o.batch=null;
  detach(o.root);
  if(o.preview)action(()=>previewWindow.w.setHidden_(true));
  else detach(dock);
}
function stage(win,owner,behind=false) {
  const screen=read(win,'bounds');
  if(!rect(screen))return null;
  disposeFx();
  const o=fx={owner,preview:!owner,root:box(screen)};
  try{
    if(owner){
      if(!dock){
        dock=box(screen);
        reclaim(dock,'removeFromSuperview',0);
      }
      dock.setFrame_(screen);
      dock.addSubview_(o.root);
      if(behind)win.insertSubview_atIndex_(dock,0);
      else win.addSubview_(dock);
    }else{
      // Only the synthetic preview needs to be above the foreground app.
      const scene=read(win,'windowScene');
      if(!scene)throw Error('scene unavailable');
      if(!previewWindow){
        const w=cls('UIWindow').alloc().initWithWindowScene_(scene);
        if(!w)throw Error('preview unavailable');
        w.setUserInteractionEnabled_(false);w.setWindowLevel_(2101);
        w.setBackgroundColor_(C.clearColor());
        const ctrl=cls('UIViewController').new();w.setRootViewController_(ctrl);
        const root=ctrl.view();root.setBackgroundColor_(C.clearColor());
        previewWindow={w,root,scene};
        reclaim(w,'setHidden:',1);
      }
      if(!same(previewWindow.scene,scene))throw Error('preview scene changed');
      previewWindow.w.setFrame_(screen);
      previewWindow.root.addSubview_(o.root);
    }
    return o;
  }catch(_){disposeFx(o);return null;}
}
// A blank, unclipped host at the departing card's frame owns all 24 layers.
// No notification views or pixels are retained. Remove the host after 1.72 s.
function* fragments(width, height, cornerRadius, rgb) {
  if (!Number.isFinite(width) || !Number.isFinite(height) ||
      width < 48 || height < 16 || width > 1366 || height > 640) return false;
  try {
    const Shape = cls("CAShapeLayer"), Path = cls("UIBezierPath");
    const Key = cls("CAKeyframeAnimation"), Group = cls("CAAnimationGroup"), Color = cls("UIColor");
    if (!Shape || !Path || !Key || !Group || !Color) return false;
    const radius = Math.min(width / 2, height / 2, Math.max(0, Number.isFinite(cornerRadius) ? cornerRadius : 28));
    const random = Math.random;
    const tint = [0,1,2].map(i => rgb && Number.isFinite(rgb[i]) ?
      Math.max(0, Math.min(1, rgb[i])) : [.52,.78,1][i]);
    // Keep the UIColor owners alive. CGColor and CGPath are borrowed pointers
    // across the JinSB bridge, not objects that JavaScript retains.
    const ink = (r,g,b,a) => Color.colorWithRed_green_blue_alpha_(r,g,b,a);
    // Share the small palette. The glints ride the tumbling facets themselves.
    const fills = [.14,.28,.40,.55].map((v,i) => ink(tint[0]*(1-v)+.84*v,
      tint[1]*(1-v)+.95*v, tint[2]*(1-v)+v, .33-.035*i));
    const edges = [ink(.83,.96,1,.51), ink(.96,.99,1,.79)];

    // Build the curved outline once. Each plane clips only the portion of
    // the cell closer to another seed. Uncut polygons can share their arrays.
    const outline = [], sites = [];
    if (!radius) outline.push([0,0],[width,0],[width,height],[0,height]);
    else for (let c=0;c<4;c++) {
      const ox = c===0 || c===3 ? width-radius : radius, oy = c<2 ? height-radius : radius;
      for (let j=0;j<=8;j++) {
        const a = (c+j/8)*Math.PI/2;
        outline.push([ox+radius*Math.cos(a), oy+radius*Math.sin(a)]);
      }
    }
    for (let row=0;row<3;row++) for (let col=0;col<8;col++) {
      const y = (row+.1+.8*random())*height/3;
      // Keep even the four corner seeds inside the rounded silhouette.
      const dy = Math.max(0, radius-Math.min(y,height-y));
      const inset = radius-Math.sqrt(Math.max(0,radius*radius-dy*dy));
      const x = inset+(col+.12+.76*random())*(width-2*inset)/8;
      sites.push([x,y]);
    }
    function cut(poly,nx,ny,k) {
      let last = poly[poly.length-1], a = last[0]*nx+last[1]*ny-k, out = null;
      for (let i=0;i<poly.length;i++) {
        const p = poly[i], b = p[0]*nx+p[1]*ny-k;
        if ((a>0)!==(b>0)) {
          if (!out) out = poly.slice(0,i);
          const t = a/(a-b);
          out.push([last[0]+(p[0]-last[0])*t, last[1]+(p[1]-last[1])*t]);
        }
        if (b>0) { if (!out) out = poly.slice(0,i); }
        else if (out) out.push(p);
        last = p; a = b;
      }
      return out || poly;
    }
    const pieces = [];
    for (const site of sites) {
      const [x,y] = site;
      let poly = outline;
      for (const other of sites) {
        if (other===site) continue;
        const dx = other[0]-x, dy = other[1]-y;
        poly = cut(poly,dx,dy,dx*(other[0]+x)/2+dy*(other[1]+y)/2);
        if (poly.length < 3) return false;
      }
      let left=width, right=0, top=height, bottom=0;
      for (const [px,py] of poly) {
        left=Math.min(left,px); right=Math.max(right,px);
        top=Math.min(top,py); bottom=Math.max(bottom,py);
      }
      const path = Path.bezierPath();
      path.moveToPoint_([poly[0][0]-left,poly[0][1]-top]);
      for (let i=1;i<poly.length;i++) path.addLineToPoint_([poly[i][0]-left,poly[i][1]-top]);
      path.closePath();
      const piece = Shape.layer();
      piece.setFrame_([left,top,right-left,bottom-top]);
      piece.setPath_(path.CGPath());
      piece.setFillColor_(fills[Math.floor(random()*4)].CGColor());
      piece.setStrokeColor_(edges[random()<.45?1:0].CGColor());
      piece.setLineWidth_(.92);
      piece.setOpacity_(0);

      // Same 110 ms fracture beat and ballistic flight as the original.
      // Linear components need only three knots. Gravity and glints share
      // the finer sampling. The model opacity stays zero after the group ends.
      const seconds=1.32+.32*random(), flight=seconds-.11;
      const vx=(x/width-.5)*240+120*(random()-.5), vy=230*(y/height-.5)-135*random();
      const spin=9*(random()-.5), phase=random()*Math.PI;
      const short=[0,.11/seconds,1], times=[0], fall=[0], light=[.84];
      for (let j=0;j<=18;j++) {
        const t=flight*j/18, p=j===18?1:(.11+t)/seconds;
        const shine=Math.pow(Math.cos(phase+spin*t*1.4),4);
        times.push(p); fall.push(t*(420*t+vy));
        light.push((.58+.42*shine)*Math.min(1,(1-p)*3));
      }
      function track(key,values,knots) {
        const a = Key.animationWithKeyPath_(key);
        a.setValues_(values);
        a.setKeyTimes_(knots);
        a.setDuration_(seconds);
        return a;
      }
      const group = Group.animation();
      group.setAnimations_([
        track("transform.translation.x",[0,0,vx*flight],short),
        track("transform.translation.y",fall,times),
        track("transform.rotation.z",[0,0,spin*flight],short),
        track("transform.rotation.y",[0,0,spin*flight*1.4],short),
        track("opacity",light,times)
      ]);
      group.setDuration_(seconds);
      pieces.push([piece,group]);
      if(pieces.length%4===0 && pieces.length<sites.length)yield;
    }
    return pieces;
  } catch (_) { return false; }
}

// Build at most four shards per run loop turn, outside the dismissal hook.
// An interrupted preparation simply keeps the native dismissal.
function prepare(owner,frame,radius,rgb) {
  const w=frame[2], h=frame[3];
  if(owner.batch && owner.batch.w===w && owner.batch.h===h)return;
  const batch=owner.batch={w,h}, work=fragments(w,h,radius,rgb);
  function step(){
    if(!enabled||owner.batch!==batch||owner.leaving||owner.superseded||asleep())return;
    const next=work.next();
    if(next.done)batch.pieces=next.value;
    else after(.025,step);
  }
  after(.04,step);
}
function scatter(parent,batch) {
  if(!batch || !batch.pieces)return false;
  const tray=box([0,0,batch.w,batch.h]), layer=tray.layer();
  for(const [piece,animation] of batch.pieces){
    piece.addAnimation_forKey_(animation,'bannerflux.fracture');
    layer.addSublayer_(piece);
  }
  parent.addSubview_(tray);
  return true;
}
// The short-look class also appears on the Lock Screen. Require an actual banner
// window or a banner host before touching any part of its view hierarchy.
function bannerHost(view,win){
  if(instance(win,'SBBannerWindow'))return true;
  if(/CoverSheet|LockScreen|NotificationCenter|ListWindow/.test(nameOf(win)))return false;
  for(let i=0,v=read(view,'superview');v && i<12;i++,v=read(v,'superview')){
    if(instance(v,'BNBannerHostView')||instance(v,'BNBannerContextView'))return true;
  }
  return false;
}
function child(root,test){
  const todo=[root];
  for(let i=0;i<todo.length && i<72;i++){
    const v=todo[i];
    if(test(v))return v;
    if(todo.length<72)for(const u of read(v,'subviews')||[]){
      todo.push(u);if(todo.length>=72)break;
    }
  }
  return null;
}
const record=vc=>records.find(x=>same(x.vc,vc));
function location(item){
  const {win,platter}=item;
  const f=platter.convertRect_toView_(platter.bounds(),win), screen=win.bounds();
  if(!rect(f)||!rect(screen)||f[2]<145||f[3]<30||f[2]>screen[2]+4||f[3]>screen[3]*.85||
      f[1]<-1||f[1]>screen[3]*.46||Math.abs(f[0]+f[2]/2-screen[2]/2)>40)return null;
  return f;
}
function endEntrance(item){
  unkey(item.root,'reveal');
  if(item.iris){
    unkey(item.shell,'island');
    detach(item.iris);item.iris=null;
  }
}
function restoreLines(item,resize=false){
  if(item.limit==null)return;
  const limit=item.limit;item.limit=null;
  action(()=>item.look.setMaximumNumberOfSecondaryTextLines_(limit));
  action(()=>item.look.setNeedsLayout());
  if(resize&&!item.leaving&&read(item.look,'window'))action(()=>item.vc._updatePreferredContentSize());
}
function forget(item){
  if(!item)return;
  const index=records.indexOf(item);if(index<0)return;
  records.splice(index,1);
  item.batch=null;
  // A returning shell belongs only to its exit until the animation finishes.
  if(!item.returning){
    endEntrance(item);
    if(fx && fx.owner===item.token)disposeFx();
  }
  if(!item.returning||!item.cut)detach(item.shell);
  for(const k of ['leave','replaced','reveal'])unkey(item.root,k);
  for(const k of ['translation.y','scale.x','scale.y','rotation.z'])unkey(item.look,k);
  for(const v of item.hidden)action(()=>v.setHidden_(false));
  if(item.hadBg===false)action(()=>item.platter.setBackgroundHidden_(false));
  for(const {layer,shadow,border} of item.edges){
    if(shadow!=null && read(layer,'shadowOpacity')===0)action(()=>layer.setShadowOpacity_(shadow));
    if(border!=null && read(layer,'borderWidth')===0)action(()=>layer.setBorderWidth_(border));
  }
  restoreLines(item);
}
function background(item,frame){
  const {platter,look}=item;
  const b=platter.bounds();
  const bright=Number(read(read(look,'traitCollection'),'userInterfaceStyle'))===1;
  item.radius=frame?Math.min(frame[3]/2,44):Math.min(b[3]/2,Number(read(platter.layer(),'cornerRadius'))||28);
  const skin=item.shell=pane(frame||b,item.rgb,item.radius,bright,!!frame);
  if(frame){
    const o=stage(item.win,item.token,true);
    if(!o)throw Error('missing mount');
    o.root.addSubview_(skin);
    core(o.root,item.cut);
  }else{
    skin.setAutoresizingMask_(18);
    platter.insertSubview_atIndex_(skin,0);
    if(!same(skin.superview(),platter))throw Error('missing surface');
  }
  quietBackdrop(item);
}
function quietBackdrop(item){
  const {platter}=item;
  const stock=platter.subviews();
  const primary=child(platter,v=>instance(v,'NCNotificationSeamlessContentView'));
  // Ignore unfamiliar containers. If iOS has embedded the content inside a
  // material, its backdrop is left in place so the text can never be hidden.
  const old=read(platter,'isBackgroundHidden')??read(platter,'backgroundHidden');
  if((old===false||old===0)&&can(platter,'setBackgroundHidden:')){
    item.hadBg=false;platter.setBackgroundHidden_(true);
  }
  for(const v of stock){
    if(!/EffectView|MaterialView|ShadowView|BackdropView/.test(nameOf(v))||v.isHidden())continue;
    if(primary && primary.isDescendantOfView_(v))continue;
    if(child(v,n=>/ContentViewController|SeamlessContent|Label|IconView|AttachmentView/.test(nameOf(n))))continue;
    if(!item.hidden.some(u=>same(u,v)))item.hidden.push(v);
    v.setHidden_(true);
  }
  // A transparent short-look wrapper can still outline its old rectangle.
  // Limit this to the three banner containers, never their labels or icons.
  for(const view of [platter,item.look,item.root]){
    const layer=view.layer(), shadow=read(layer,'shadowOpacity'), border=read(layer,'borderWidth');
    if(!(shadow>0 || border>0))continue;
    let saved=item.edges.find(e=>same(e.layer,layer));
    if(!saved){saved={layer};item.edges.push(saved);}
    if(shadow>0 && can(layer,'setShadowOpacity:')){
      if(saved.shadow==null)saved.shadow=shadow;
      layer.setShadowOpacity_(0);
    }
    if(border>0 && can(layer,'setBorderWidth:')){
      if(saved.border==null)saved.border=border;
      layer.setBorderWidth_(0);
    }
  }
}
// UIKit sometimes starts with the banner above the display or transformed
// into a thumbnail. Use its unscaled bounds immediately in that case.
function target(item,b){
  const {cut,win}=item, width=win.bounds()[2];
  if(!cut||b[2]<=cut[2]||b[2]>width+4||b[2]<width*.65)return null;
  const f=location(item);
  const bottom=cut[1]+cut[3];
  const y=f && Math.abs(f[2]-b[2])<2 && f[1]>=bottom-2 && f[1]<bottom+48 ? f[1] : bottom+8;
  return bubbleFrame(cut,[(width-b[2])/2,y,b[2],b[3]]);
}
function layout(item){
  if(!item||item.leaving||item.superseded)return;
  const {look,win,platter,shell}=item;
  if(!same(read(look,'window'),win)||!same(read(platter,'window'),win)||asleep()){
    forget(item);return;
  }
  const b=platter.bounds();
  if(!rect(b))return;
  let next=b;
  if(item.cut){
    const cut=island(win);
    if(!cut||cut.some((n,i)=>Math.abs(n-item.cut[i])>.5)||!(next=target(item,b))){
      forget(item);return;
    }
    // Updating the model height mid-bounce would move the anchored edge.
    // Keep the target fixed until the last keyframe, then use the real size.
    if(item.iris)return;
  }
  const current=shell.frame();
  if(!current || next.some((n,i)=>Math.abs(n-current[i])>.5))shell.setFrame_(next);
  if(item.mode==='Glass Pill')prepare(item,next,item.radius,item.rgb);
}

// Only guard an attached, confirmed banner. A finite presentation-layer hold
// expires on its own even if no layout, cleanup or further hook ever arrives.
const waiting=vc=>pending.find(p=>same(p.vc,vc));
function finish(p) {
  if(!p)return;
  const i=pending.indexOf(p);
  if(i>=0)pending.splice(i,1);
  if(p.held)unkey(p.held,'hold');
}
function begin(vc) {
  if(!record(vc)&&!waiting(vc)){
    if(pending.length>=3)finish(pending[0]);
    const ticket={};
    pending.push({vc,ticket,until:Date.now()+270});
    after(.36,()=>finish(pending.find(p=>p.ticket===ticket)));
  }
  show(vc,true);
}
function show(vc,early){
  const root=read(vc,'viewIfLoaded'), win=read(root,'window');
  const p=waiting(vc);
  if(!win||!bannerHost(root,win)||asleep()){
    if(!early||win)finish(p);
    return;
  }
  const {id,requestKey}=identity(vc);
  const prior=record(vc);
  if(prior){
    if(prior.leaving){
      if(fx && fx.owner===prior.token)disposeFx();
      early=false;
    }else if(same(win,prior.win)&&same(root,prior.root)&&same(read(prior.look,'window'),win)&&
       prior.id===id && prior.requestKey===requestKey){
      layout(prior);
      // UIKit can reinstall the material during the original transition.
      if(!early&&!prior.confirmed&&!prior.superseded&&records.includes(prior)){
        prior.confirmed=true;quietBackdrop(prior);
      }
      finish(p);return;
    }
    forget(prior);
  }
  const mode=animation(), anchored=fromIsland(), cut=anchored?island(win):null;
  const animateNow=early && (!p || Date.now()<=p.until);
  if(cut && animateNow && p && !p.held){
    keys(root,'hold',.32,[['opacity',[0,0,1],[0,.88,1]]]);
    p.held=root;
  }
  const look=child(root,v=>instance(v,'NCNotificationShortLookView'));
  if(!look||look.isHidden())return;
  const platter=child(look,v=>instance(v,'NCPlatterView')) || look;
  const b=platter.bounds();
  if(!rect(b)||b[2]<145||b[3]<30)return;
  const item={vc,root,win,look,platter,id,requestKey,mode,anchored,cut,hidden:[],edges:[],token:{}};
  const frame=cut && target(item,b);
  // A half-laid-out thumbnail isn't a reason to commit to a stock entrance.
  if(cut && !frame && animateNow && p)return;
  if(!frame)item.cut=null;
  for(const older of records.slice()){
    if(same(older.look,look)||!read(older.look,'window'))forget(older);
    else if(!older.superseded){
      older.superseded=true;
      older.batch=null;
      if(!older.leaving){
        endEntrance(older);
        action(()=>keys(older.root,'replaced',.65,[['opacity',[0,0]]]));
      }
    }
  }
  if(records.length>=3)forget(records[0]);
  disposeFx();
  records.push(item);
  try{
    item.rgb=accent(id);
    background(item,frame);
    if(frame && animateNow){
      item.openedAt=Date.now();
      item.iris=openIsland(item.shell,frame,cut,mode,root);
      const token=item.token;
      after(entrances[mode].duration+.02,()=>guard(()=>{
        const live=records.find(r=>r.token===token);
        if(!live||live.leaving||live.superseded)return;
        endEntrance(live);layout(live);
      }));
    }else if(animateNow && !anchored)animate(look,mode);
    if(mode==='Glass Pill')prepare(item,frame||b,item.radius,item.rgb);
  }catch(_){
    forget(item);report('Using the standard banner on this layout.');
  }finally{finish(p);}
}
function leave(vc){
  finish(waiting(vc));
  const item=record(vc);
  if(!item||item.leaving)return;
  item.leaving=true;
  const ticket=item.departure={};
  after(.86,()=>guard(()=>{
    const old=records.find(r=>r.departure===ticket && r.leaving);
    if(old)forget(old);
  }));
  if(item.superseded)return;
  const {win,look,root,mode,token,shell}=item;
  if(!same(read(look,'window'),win)||asleep()||look.isHidden())return;
  // When interrupted, retract from the actual presentation, not the full
  // model size behind it. Only read our own layers.
  const surface=item.iris && read(shell.layer(),'presentationLayer');
  let shown=read(surface,'frame'), tilt=0;
  // A tilted layer's frame is its bounding rectangle, not its glass size.
  // Recover the unrotated dimensions so a swipe continues the current pose.
  if(mode==='Jelly' && item.cut && rect(shown)){
    const m=read(surface,'affineTransform');
    if(Array.isArray(m) && m.length===6 && m.every(Number.isFinite)){
      const b=shell.bounds(), w=b[2]*Math.hypot(m[0],m[1]), h=b[3]*Math.hypot(m[2],m[3]);
      const angle=Math.atan2(m[1],m[0]);
      if(Math.abs(angle)<.07 && w>=item.cut[2] && h>=item.cut[3]){
        const pivot=shown[0]+shown[2]/2+Math.sin(angle)*h/2;
        shown=[pivot-w/2,item.cut[1],w,h];tilt=angle;
      }
    }
  }
  const shade=item.iris && read(read(item.iris.layer(),'presentationLayer'),'opacity');
  endEntrance(item);
  let o;
  try{
    // An Island card extends above the stock platter. Fracture its entire
    // resting silhouette, using the same frame that the user actually saw.
    const batch=item.batch;
    const f=batch && (item.cut?shell.frame():location(item));
    const glass=f && batch.pieces && Math.abs(batch.w-f[2])<=2 && Math.abs(batch.h-f[3])<=2;
    if(item.cut && (!fx || fx.owner!==token || !island(win)))return;
    if(glass){
      o=stage(win,token);
      if(!o)return;
      o.root.setFrame_(f);
      if(!scatter(o.root,batch))throw Error('incomplete fracture');
      if(item.cut){
        const [x,y,w,h]=item.cut;
        core(o.root,[x-f[0],y-f[1],w,h]);
      }
    }else{
      if(!item.cut)return;
      o=fx;
      if(rect(shown)&&shown[2]>=item.cut[2]&&shown[3]>=item.cut[3]&&Math.abs(shown[1]-item.cut[1])<1){
        shell.setFrame_(shown);
        shell.layer().setCornerRadius_(Math.min(shown[3]/2,item.radius));
      }
      morph(shell,shell.frame(),item.cut,mode,true,Number.isFinite(shade)?shade:0,tilt);
    }
    // A notification dismissed before its text appeared must not flash on exit.
    const {duration,revealTime=duration}=entrances[mode];
    const visible=item.openedAt==null || (Date.now()-item.openedAt)/1000>=revealTime*.61;
    keys(root,'leave',.76,[['opacity',[visible?1:0,0,0],[0,glass ? .065 : .13,1]]]);
    item.returning=true;
    after(glass?1.72:closeTime+.02,()=>disposeFx(o));
  }catch(_){
    if(o)disposeFx(o);
    forget(item);
  }
}
function expand(item){
  if(!item||item.leaving||item.superseded||item.limit!=null||pref('expand')===false||
     !same(read(item.look,'window'),item.win)||asleep())return false;
  const {look,vc,win}=item;
  if(!can(look,'setMaximumNumberOfSecondaryTextLines:')||!can(vc,'_updatePreferredContentSize'))return false;
  const normal=read(look,'maximumNumberOfSecondaryTextLines');
  if(!Number.isFinite(normal)||normal<0)return false;
  const body=child(look,v=>/BodyLabel/.test(nameOf(v)));
  if(!body||!can(body,'sizeThatFits:')||read(body,'isHidden'))return false;
  const b=body.bounds(), height=win.bounds()[3];
  if(!rect(b)||b[2]<32)return false;
  const nc=can(body,'nc_numberOfLines')&&can(body,'nc_setNumberOfLines:');
  const saved=read(body,nc?'nc_numberOfLines':'numberOfLines');
  if(!Number.isFinite(saved)||(!nc&&!can(body,'setNumberOfLines:')))return false;
  const set=n=>nc?body.nc_setNumberOfLines_(n):body.setNumberOfLines_(n);
  const measure=()=>body.sizeThatFits_([b[2],height])[1];
  let line,full;
  try{set(1);line=measure();set(0);full=measure();}finally{set(saved);}
  if(!(line>0) || !(full>b[3]+1.5))return false;
  const room=height*.75-(look.bounds()[3]-b[3]);
  const lines=Math.min(Math.ceil(full/line)+1,Math.floor(room/line));
  if(!Number.isFinite(lines)||lines<=Math.max(normal,Math.round(b[3]/line)))return false;
  endEntrance(item);
  try{
    item.limit=normal;
    look.setMaximumNumberOfSecondaryTextLines_(lines);
    look.setNeedsLayout();
    vc._updatePreferredContentSize();
    layout(item);
    return item.limit!=null;
  }catch(_){restoreLines(item);return false;}
}
function preview(){
  for(const item of records.slice())if(!read(item.look,'window'))forget(item);
  if(asleep() || records.some(r=>!r.leaving&&!r.superseded))return;
  const app=cls('UIApplication').sharedApplication();
  const host=read(app,'keyWindow')||(read(app,'windows')||[]).find(w=>!w.isHidden()&&read(w,'windowScene'));
  if(!host)return;
  const o=stage(host,null);
  if(!o)return;
  try{
    const mode=animation(), anchored=fromIsland(), sample=colors[cursor], rgb=sample.slice(2);
    o.mode=mode;o.anchored=anchored;
    const cut=anchored?island(host):null;
    const width=host.bounds()[2], w=Math.min(width-24,420);
    const body=[(width-w)/2,cut?cut[1]+cut[3]+10:62,w,74];
    const frame=cut?bubbleFrame(cut,body):body;
    const radius=cut?Math.min(44,frame[3]/2):28;
    const card=pane(frame,rgb,radius,false,!!cut);
    card.setOverrideUserInterfaceStyle_(2);
    const lines=box(cut?body:[0,0,w,74]);
    const img=iconFor(sample[0]), left=img?72:22;
    if(img){
      const icon=cls('UIImageView').alloc().initWithImage_(img);
      icon.setFrame_([16,17,40,40]);icon.setClipsToBounds_(true);
      icon.layer().setCornerRadius_(10);
      lines.addSubview_(icon);
    }
    const font=cls('UIFont');
    for(const [y,s,bold] of [[14,sample[1],true],[37,'Test notification  ·  '+mode,false]]){
      const label=cls('UILabel').new();
      label.setFrame_([left,y,w-left-12,22]);label.setText_(s);label.setTextColor_(C.whiteColor());
      label.setFont_(bold?font.boldSystemFontOfSize_(16):font.systemFontOfSize_(15));
      lines.addSubview_(label);
    }
    o.root.addSubview_(card);
    if(!cut)card.addSubview_(lines);
    if(cut){
      core(o.root,cut);
      o.root.addSubview_(lines);
      openIsland(card,frame,cut,mode,lines);
    }else if(!anchored)animate(card,mode);
    else keys(card,'arrive',.22,[['opacity',[0,1]]]);
    if(mode==='Glass Pill')prepare(o,frame,radius,rgb);
    previewWindow.w.setHidden_(false);cursor=(cursor+1)%colors.length;
    after((anchored||mode==='Glass Pill')?2.35:3,()=>{
      if(fx!==o||!enabled)return;
      try{
        if(asleep()){disposeFx(o);return;}
        const exit=cut && island(host);
        if(cut && !exit){disposeFx(o);return;}
        if(mode==='Glass Pill' && o.batch && o.batch.pieces){
          const tray=box(frame);o.root.insertSubview_atIndex_(tray,0);
          if(!scatter(tray,o.batch)){disposeFx(o);return;}
          detach(lines);detach(card);after(1.72,()=>disposeFx(o));
        }else if(exit){
          keys(lines,'letters',closeTime,[['opacity',[1,0,0],[0,.23,1]]]);
          lines.layer().setOpacity_(0);
          morph(card,frame,exit,mode,true);
          after(closeTime+.02,()=>disposeFx(o));
        }else{
          keys(card,'close',.24,[['opacity',[1,.54,0]],['transform.translation.y',[0,-24,-105]]]);
          card.layer().setOpacity_(0);
          after(.26,()=>disposeFx(o));
        }
      }catch(_){disposeFx(o);}
    });
  }catch(_){disposeFx(o);report('Test preview unavailable.');}
}
function reset(){
  disposeFx();
  for(const p of pending.slice())finish(p);
  for(const item of records.slice())forget(item);
}
function watch(name,selector,fn,before=false){
  try{
    const k=cls(name);
    if(!k||!k.instancesRespondToSelector_(selector))return false;
    return hook(name,selector,(self,orig,...args)=>{
      if(before&&guard(()=>fn(self,args))===true)return;
      const value=orig(...args);
      if(!before)guard(()=>fn(self,args));
      return value;
    })!==false;
  }catch(_){return false;}
}
// Begin before UIKit commits its first visible frame. If the controller is
// not attached yet, retry at the transition boundary and first layout only.
// Never cancel the transition, suppress delivery, or disable UIKit animations.
const will=watch(kind,'viewWillAppear:',begin);
const early=watch(kind,'viewIsAppearing:',begin,true);
watch('SBBannerCustomTransitionAnimator','animateTransition:',()=>{
  for(const p of pending.slice())show(p.vc,true);
},true);
const late=watch(kind,'viewDidAppear:',vc=>{
  // A late-only callback may decorate, but must never replay an entrance.
  finish(waiting(vc));show(vc,false);
});
if(!will&&!early&&!late)report('Only the test preview is available on this system.');
watch(kind,'viewDidLayoutSubviews',vc=>{
  if(waiting(vc))show(vc,true);
  else if(records.length)layout(record(vc));
});
watch(kind,'viewWillDisappear:',vc=>{leave(vc);},true);
watch(kind,'viewDidDisappear:',vc=>{finish(waiting(vc));forget(record(vc));});
watch(kind,'_handleTapOnView:',vc=>expand(record(vc)),true);
function power(){
  if((fx||records.length||pending.length)&&asleep())reset();
}
watch('SBLockScreenManager','_sendUILockStateChangedNotification',power);
watch('SBBacklightController','_notifyObserversDidTransitionToBacklightState:source:',power);
onPrefs(()=>{
  const value=!!pref('test'), changed=value!==last;last=value;
  guard(()=>{
    if(fx && fx.preview && (fx.mode!==animation()||fx.anchored!==fromIsland()))disposeFx();
    for(const item of records.slice()){
      if(item.leaving||item.superseded)continue;
      if(pref('expand')===false)restoreLines(item,true);
      if(item.mode!==animation()||item.anchored!==fromIsland()){
        forget(item);show(item.vc,false);
      }
    }
    if(changed)preview();
  });
});
onSwitch(on=>{
  enabled=!!on;last=!!pref('test');
  if(!enabled){reset();palette.clear();}
});
})();
