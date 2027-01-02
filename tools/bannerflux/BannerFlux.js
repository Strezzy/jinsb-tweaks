// Banner Flux 0.1.13 • Strezzy / JinSB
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
const motionNames=['Taffy','Water Balloon','Magnets','Slinky','Ricochet','Bubble Bath','Shockwave','Whiplash'];
const effects=['Glass Pill','Jelly',...motionNames];
function animation(){
  const value=pref('animation');
  return value==='Random'||effects.includes(value)?value:'Jelly';
}
// Keep the picker value separate from the effect assigned to this banner.
// Only an accepted alert takes a turn. Test previews have their own bag.
const liveRotation={}, previewRotation={};
function chooseEffect(choice,rotation){
  if(choice!=='Random'){
    rotation.key=null;
    rotation.last=choice;
    return choice;
  }
  const pool=effects.filter(name=>{
    const on=pref('random'+name.replace(/ /g,''));
    return on==null || !!on;
  });
  if(!pool.length)pool.push('Jelly');
  const key=pool.join('|');
  if(rotation.key!==key || !rotation.bag.length){
    for(let i=pool.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [pool[i],pool[j]]=[pool[j],pool[i]];
    }
    rotation.key=key;
    rotation.bag=pool;
  }
  const bag=rotation.bag, end=bag.length-1;
  if(end>0 && bag[end]===rotation.last){
    const j=Math.floor(Math.random()*end);
    [bag[end],bag[j]]=[bag[j],bag[end]];
  }
  rotation.last=bag.pop();
  return rotation.last;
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
  const duration=mode==="Jelly"?jelly.duration:.74;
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
  } else {
    track("translation.y",[-72,-69,-49,-10,21,25,9,-6,-7,-1,4,2,-1,0,0]);
    track("scale.x",[.31,.26,.35,.68,1.036,.99,.88,.91,1.012,1.018,.976,.99,1.006,1,1]);
    track("scale.y",[.43,.56,1.16,1.29,.76,.83,1.15,1.1,.95,.94,1.04,1.02,.99,1,1]);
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
// One 1 x 65 alpha ramp, tinted with the current app's color. Stretch it
// with the shell on expansion. The last row exposes the glass completely.
const tintRamp='iVBORw0KGgoAAAANSUhEUgAAAAEAAABBCAQAAAC6RAZuAAAAgUlEQVR42oXCIQwBAQBA0X/szGa7zXZBEBTlkiRJmnZN00RRE0VRvChqonZNunbpkqIIgmBmvk1QvT2UP9/4wic+8I43vOIFz1hhiQWeMMcjHnCPO8xwixtc4wqXuMA5znCKKU5wjCMc4gAT7GMPu9jBGNsYYQub2MAQ61jD4JvfD+VnYjTneTn3AAAAAElFTkSuQmCC';
let rampImage=null;
function imageFromData(encoded){
  const data=cls('NSData').alloc().initWithBase64EncodedString_options_(encoded,0);
  return data && cls('UIImage').imageWithData_(data);
}
function glassTint(shell,rgb,w,h){
  if(!rampImage){
    const img=imageFromData(tintRamp);
    if(!can(img,'imageWithRenderingMode:'))return null;
    rampImage=img.imageWithRenderingMode_(2);
  }
  if(!rampImage)return null;
  const v=cls('UIImageView').alloc().initWithImage_(rampImage);
  v.setUserInteractionEnabled_(false);v.setFrame_([0,0,w,h]);v.setAutoresizingMask_(18);
  v.setTintColor_(rgba(rgb,.86));
  shell.addSubview_(v);
  return v;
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
  const effect=(corners && can(glass,'effectWithStyle:') && action(()=>glass.effectWithStyle_(anchored?1:0)))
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
  shell.setBackgroundColor_(rgba(paper,effect ? (anchored ? .035 : .50) : .98));
  function wash(c,a) {
    const v=box([0,0,w,h]);v.setBackgroundColor_(rgba(c,a));v.setAutoresizingMask_(18);
    shell.addSubview_(v);return v;
  }
  wash(paper,anchored ? (bright ? .2 : .16) : (bright ? .43 : .39));
  if(anchored){
    const layer=shell.layer();
    if(can(layer,'setBorderColor:') && can(layer,'setBorderWidth:')){
      layer.setBorderColor_(rgba([1,1,1],.32).CGColor());layer.setBorderWidth_(.55);
    }
  }
  // Pulse the tint itself. Straight highlight strips leave square edges.
  const tint=(anchored && action(()=>glassTint(shell,rgb,w,h))) ||
    wash(rgb,anchored ? .35 : (bright ? .15 : .225));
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
const wobble={duration:jelly.duration,revealTime:.76};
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
// A single black alpha texture avoids passing CGColor pointer arrays across
// the bridge. Smoothstep from a 126 x 37 capsule to clear over 58 pt at
// each side and 28 pt below. The app tint shows through the feather.
const feather='iVBORw0KGgoAAAANSUhEUgAAAHkAAAAhCAQAAABXLsxYAAAEF0lEQVR42tWYi5KiQAxFG5WXoP//naO8BGGbzrMbdZ2tEWZJ4VapTO3xJp2bRIauyOzM3sQmMZmN3BxtFKZUUbi7sO/nNjKT2u/G5mCf2tmnI/Ppa7IxmrsZTG9upjOtaWzUprJxdbdEZd+v7aetjZv9/t0+OREoXQScMnCJyCd8BeSjQ56BUwe8s7HmNdqYoTuErh30DHlxsBdEvjJ0x9AecmSBDxYhXSh8csgn1Jk0nhVO7DP7FdRdqn23cXNKa50B94LQWunOIg/2mUkj7xzwrPEMVLgQ3BOqDMiZ0xhSen1gggal58QF5EoBwyu8O/8ooPMAOkcPNRZgDV1gWkMVQw1vdUFNQ0XXrLMAC/RC52hRx1TFJwV9wkqmOoak3m2kMeg8YnJTPUM1XxTwhSvaq+dIpXXq0lo0Ls1ZKV2yxtnmGmudW9b5qhT+wsomnTvUGZEjRqa0LgOFBRmOri3reFnPdIRp5AsfY35q21ZFyDEjwyEFaX1+gJxxc9oaeeQjrHmgMqU2HGGA3AsyHV75QuUzIxe/Hrli5K+Fyo0cYKHKx78m9v+hso9cL1WeazlxVvMYtKhz0JUJOf4VyD0j+535K2hTtbOdN6ll41xU7FlN0vms3Jd2XvGvOL56z4FdA2TwYNqBza4t6MuZSu2wL2t/nWBqb9ukYLzQPjvsy5LWbdiX4QBLgjZVBrUMVkS7r2jjFiXuq0ZN/TrWLermuy9JbfHYPnSpzEiupqho46OrUxpfPbN5xUpu2Ii4tA4nqSRw2c8mKRodtzGdYDb1+PhsknqgsT8vH7x5uQimZUIuvAXB+uMjjI56SVB5yDIxV968PITzsrad1J9lSaA3I0d22gK9ltagrwBTHfsbEVkQQD9mqxkiaxdGPkwneMEq07kNExWtgnbBX/tpWNiH0BoIxomGB0e9Cqp4OSDjxJ2Aw//kDn0Y7b8owQsFTMi5y4bEff+wgtKy94LWRP2YkCteCpDFpNbUux/LPEYGaHBiqbf2OzIuGRI6xHydP7vzklUf1TEcXjWj6jVfx45rNOY5sqQ3JThhS+SulukIA+TDh7ecEzYmSmtAbh1e7UXjPunQU3sp/QxZ1rsxa52hrjkvdEXjLVQWnWmx22C0rG/vr3JfI5MFPWCKJw4vQ1CKVKX1msiS2h0CtgjfundumM6DrHHfQyatATt2cNC+Uo5EHV5rHV9ygBE2oHdO2c59QrjTM7BXl2BDmvsRK+D1kAm6Rz0loHZf4pq3OilgA/gBIWP+VwN/GtmHJvCBUQf32Uvc95DhWwRO8Hu+oYrXQh45veke8GcA2OkdmPcvAIcg1D3jroFM2HdGHzHegv0+sjwRIaa8Gr4/ZzgnrOjJezXvw/4r8hL/07hL7G9j/hzyf3n9AcgxY08+jmGfAAAAAElFTkSuQmCC';
let fadeImage=null;
function updateFade(o,card=o.card,cut=o.cut){
  if(!card||!cut)return;
  o.card=card;o.cut=cut;
  const value=pref('fadeIsland');
  if(value!=null&&!value){detach(o.fade);o.fade=null;return;}
  action(()=>{
    if(!o.fade){
      if(!fadeImage){
        fadeImage=imageFromData(feather);
      }
      if(!fadeImage)return;
      const v=cls('UIImageView').alloc().initWithImage_(fadeImage);
      v.setUserInteractionEnabled_(false);
      card.addSubview_(v);o.fade=v;
    }
    o.fade.setFrame_([cut[0]-card.frame()[0]-58,0,cut[2]+116,cut[3]+28]);
  });
}
function iris(v,f,duration,opacity,phase){
  const dark=box([0,0,f[2],f[3]]);
  dark.setAutoresizingMask_(18);
  dark.setBackgroundColor_(C.blackColor());dark.layer().setOpacity_(0);
  v.addSubview_(dark);
  keys(dark,'iris',duration,[['opacity',opacity,phase]]);
  return dark;
}
function retract(v,f,cut,shade=0,tilt=0) {
  // The top midpoint stays at the cutout even when unwinding a tilt.
  const phase=[0,.10,.24,.42,.62,.78,.91,1];
  const wide=[1,.985,1.018,.86,.55,.22,.04,0];
  const tall=[1,1.045,.84,.46,.16,.035,0,0];
  const sx=cut[2]/f[2], sy=cut[3]/f[3], edge=Number(v.layer().cornerRadius());
  const maxWidth=f[2]+Math.min(12,2*Math.max(0,f[0]-3));
  const widths=wide.map(p=>Math.min(maxWidth/f[2],sx+(1-sx)*p));
  const heights=tall.map(p=>sy+(1-sy)*p);
  const mid=cut[0]+cut[2]/2, center=f[0]+f[2]/2;
  iris(v,f,closeTime,[shade,shade,Math.max(shade,.28),Math.max(shade,.78),1,1,1,1],phase);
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
  tracks.push(['opacity',[1,1,0],[0,.97,1]]);
  keys(v,'island',closeTime,tracks);
  v.layer().setOpacity_(0);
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
function openIsland(v,f,cut,content) {
  // Keep the original text reveal time even while Jelly continues to wobble.
  const {duration,revealTime}=wobble, ramp=revealTime/duration;
  const letters=[['opacity',[0,0,.52,1,1],[0,.38*ramp,.49*ramp,.61*ramp,1]]];
  const dark=jellyPop(v,f,cut,letters);
  keys(content,'reveal',duration,letters);
  return dark;
}

// Author the eight entrances and dismissals in the same normalized time as
// the motion studies. A pose stores time, center x/y, size, roll and opacity.
// All effects run as finite Core Animation groups. No per-frame JS callbacks.
const popTime=1.24, departTime=.78;
const clamp01=t=>Math.max(0,Math.min(1,t)), mix=(a,b,t)=>a+(b-a)*t;
const readsAt={
  Taffy:[.36,.53], 'Water Balloon':[.34,.53], Magnets:[.38,.55], Slinky:[.45,.68],
  Ricochet:[.51,.64], 'Bubble Bath':[.37,.57], Shockwave:[.27,.46], Whiplash:[.49,.72]
};
function samplePose(poses,t){
  const i=poses.findIndex(p=>p[0]>=t);
  if(i<=0)return poses[i<0?poses.length-1:0];
  const a=poses[i-1], b=poses[i], fraction=(t-a[0])/(b[0]-a[0]);
  return a.map((n,j)=>mix(n,b[j],fraction));
}
function posesFor(mode,f,cut,out,interrupted){
  const [left,top,w,h]=f, cx=left+w/2, cy=top+h/2;
  const home=cut?cut[0]+cut[2]/2:cx, startY=cut?cut[1]+cut[3]/2:-h/2-8;
  const width=cut?cut[2]:w*.26, height=cut?cut[3]:h*.48;
  const rest=[out?0:1,cx,cy,w,h,0,1];
  const origin=[out?1:0,home,startY,width,height,0,out?0:1];
  const poses=[out?(interrupted||rest):origin];
  // Track the cutout's top midpoint through compression and rotation. A
  // Classic banner instead enters from offscreen and rebounds below its rest.
  function pose(t,sx,sy,drop,roll=0,alpha=1,offset=0,free=false){
    const stretch=h+(sy-1)*Math.min(106,h);
    const high=free?sy*Math.min(h,106):cut?Math.max(height,stretch):Math.max(4,stretch);
    const limit=cut&&!free?Math.min((top-1)*2/w,9/high):.45;
    const angle=Math.max(-limit,Math.min(limit,roll));
    const pivot=cx+offset*w;
    const x=cut&&!free?pivot-Math.sin(angle)*high/2:pivot;
    const room=w+2*Math.max(0,left-2)-2*Math.abs(x-cx)-Math.abs(Math.sin(angle))*high;
    const wide=Math.min(Math.max(10,room),w*sx);
    // The ricocheting pill can leave the sensor, but its rotated top and
    // corners need room on the screen all the way through a bank.
    const clearance=(Math.cos(angle)*high+Math.abs(Math.sin(angle))*wide)/2+3;
    const y=!cut?cy+drop:free?Math.max(clearance,cy+drop):top+Math.cos(angle)*high/2;
    poses.push([t,x,y,wide,high,angle,alpha]);
  }
  if(!out){
    switch(mode){
      case 'Taffy':
        pose(.085,.25,.86,-43,.024);pose(.17,.19,1.59,22,-.046);
        pose(.235,.55,1.17,11,-.086);pose(.32,1.046,.66,-9,.102);
        pose(.43,.79,1.35,12,-.085);pose(.55,1.028,.81,-6,.067);
        pose(.67,.932,1.15,4,-.033);pose(.80,1.012,.94,-2,.018);pose(.9,.987,1.023,1,-.008);
        break;
      case 'Water Balloon':
        pose(.105,.29,1.03,-34);pose(.19,.34,1.51,20);pose(.265,.72,1.2,32);
        pose(.31,1.045,.56,24);pose(.37,.96,.94,7);pose(.43,.83,1.33,-11);
        pose(.54,1.035,.79,9);pose(.68,.94,1.13,-5);pose(.78,1.012,.94,2);pose(.9,.994,1.02,-1);
        break;
      case 'Magnets':
        pose(.07,.4,.52,-58,0,0);pose(.27,.84,.97,0,0,0);pose(.325,.98,1.12,2,0,.36);
        pose(.36,.91,.87,-3,0,.22);pose(.415,1.035,1.13,4,0,.88);pose(.49,.963,.91,-3);
        pose(.58,1.018,1.05,1);pose(.7,.997,.98,0);pose(.79,1,1,0);
        break;
      case 'Slinky':
        pose(.06,.37,.58,-55,0,0);pose(.19,.89,1.54,18,0,0);
        pose(.31,1,.53,-15,0,0);pose(.43,1,1.29,10,0,.27);
        pose(.54,.98,.78,-6,0,.79);pose(.65,1,1.15,4);pose(.77,1,.94,-2);
        pose(.89,1,1.035,1);
        break;
      case 'Ricochet':
        pose(.06,.24,.41,cut?-4:-52,-.22,1,.197,true);pose(.132,.166,.83,cut?17:-24,.04,1,.393,true);
        pose(.221,.35,.47,cut?46:18,.29,1,.055,true);pose(.313,.166,.79,cut?8:-20,-.04,1,-.393,true);
        pose(.43,.445,.7,17,-.21,1,.115,true);pose(.521,.76,.89,3,.075,1,-.072,true);
        pose(.605,1.032,1.15,-3,-.024);pose(.68,.954,.91,4,.018);pose(.79,1.01,1.04,-1);
        break;
      case 'Bubble Bath':
        pose(.055,.34,.49,-55,0,0);pose(.29,.68,.79,6,0,0);
        pose(.4,.875,1.19,4,.022,.47);pose(.53,1.018,.92,-5,-.026);
        pose(.59,.956,1.17,4,.017);pose(.68,1.006,.94,-2,-.01);pose(.8,1,1.024,1);
        break;
      case 'Shockwave':
        pose(.065,.33,.48,-56);pose(.15,.79,.67,-19);pose(.22,1.042,1.32,12);
        pose(.29,.96,.76,-6);pose(.36,1.028,1.18,5);pose(.45,.981,.88,-3);
        pose(.55,1.011,1.07,2);pose(.66,.995,.97,-1);pose(.75,1,1,0);
        break;
      case 'Whiplash':
        pose(.09,.49,.64,-28,.14,1);pose(.2,.97,.94,10,.145,.22);
        pose(.27,1,1.05,9,-.17,.12);pose(.37,.97,1.06,-8,-.082,.26);
        pose(.46,1,.93,7,.11,.52);pose(.54,1,1.08,-5,.044,.82);pose(.645,1,.97,4,-.047);
        pose(.73,1,1.02,-2,.018);pose(.85,1,1,0,-.006);
        break;
    }
    poses.push(rest);
  }else{
    switch(mode){
      case 'Taffy':
        pose(.14,1.026,.81,9,.03);pose(.32,.56,1.26,16,-.048);
        pose(.54,.16,1.52,8,.038);pose(.72,.105,1.12,-29,-.03);
        pose(.89,.22,.61,-84,.012,.64);
        break;
      case 'Water Balloon':
        pose(.14,1.02,1.3,7);pose(.21,.84,1.04,4,0,.78);pose(.31,.08,.13,-2,0,0);
        break;
      case 'Magnets':
        pose(.1,.9,1.1,3,0,.74);pose(.26,1,.83,-7,0,0);pose(.73,.52,.51,-45,0,0);
        break;
      case 'Slinky':
        pose(.13,1,1.25,13,0,.88);pose(.36,.98,.89,-8,0,.2);pose(.5,1,.64,-22,0,0);
        pose(.78,.72,.48,-48,0,0);
        break;
      case 'Ricochet':
        pose(.09,.83,1.08,7,.026);pose(.25,.36,.64,14,-.32,1,-.23,true);
        pose(.39,.17,.86,cut?7:-19,.03,1,-.39,true);pose(.58,.32,.45,cut?46:18,.34,1,-.01,true);
        pose(.72,.16,.76,cut?16:-14,-.045,1,.39,true);pose(.89,.19,.49,cut?-6:-34,-.26,.9,.15,true);
        break;
      case 'Bubble Bath':
        pose(.095,1.022,1.09,3,-.017,.84);pose(.22,.984,.87,-3,.023,.37);
        pose(.35,.85,.81,-6,0,0);
        break;
      case 'Shockwave':
        pose(.17,.97,.9,-1);pose(.31,1.025,1.19,5);pose(.4,1,.97,0);
        pose(.58,.73,.73,-14);pose(.74,.28,.44,-37,0,.96);pose(.88,.055,.1,-62,0,0);
        break;
      case 'Whiplash':
        pose(.12,.97,1.07,3,-.06);pose(.26,1,.92,8,.16,.39);
        pose(.46,.83,.82,-13,-.14,.15);pose(.67,.62,.71,-26,.15,.1);pose(.86,.3,.52,-55,-.06,0);
        break;
    }
    poses.push(origin);
  }
  return poses;
}

// Companion layers share the card's clock. Keep each layer invisible outside
// its own interval instead of scheduling separate callbacks for the particles.
function liquid(mode,f,cut,out,part){
  const [x,y,w,h]=f, cx=x+w/2, cy=y+h/2, unit=Math.min(w/378,1.2);
  const origin=cut?cut[1]+cut[3]/2:-35;
  const smooth=t=>{const q=clamp01(t);return q*q*(3-2*q);};
  function emit(id,width,height,start,end,steps,tracks,style){
    const ts=steps.map(q=>mix(start,end,q));
    ts[0]=start;ts[ts.length-1]=end;
    if(start>0)ts.unshift(0);
    if(end<1)ts.push(1);
    part(id,width,height,Math.min(width,height)/2,tracks.map(([path,sample])=>{
      const values=steps.map(sample);
      if(start>0)values.unshift(values[0]);
      if(end<1)values.push(values[values.length-1]);
      return [path,values,ts];
    }),style);
  }
  if(mode==='Water Balloon'){
    // A splash at the compressed edges on entry, then a full-width burst.
    for(let i=0;i<(out?10:8);i++){
      const a=i*2.4, dx=out?Math.sin(a)*148:Math.sign(Math.sin(a+.1))*(112+40*Math.cos(a));
      const d=2*(3+5*(i%4)/3)*unit;
      emit('drop',d,d,out ? .14 : .265,out?1:.725,[0,.075,.25,.45,.6,.8,1],[
        ['position.x',q=>cx+unit*(dx+Math.cos(a)*q*64)],
        ['position.y',q=>y+h*.57+unit*q*(Math.sin(a)*62-51+148*q)],
        ['transform.scale',q=>Math.max(.015,1-q*q)],
        ['opacity',q=>smooth(q/.075)*(1-smooth((q-.55)/.45))]
      ],'shine');
    }
  }else if(mode==='Bubble Bath'){
    // Interleave two rows. The bubbles farthest from the center travel in arcs.
    for(let i=0;i<10;i++){
      const dx=(i-4.5)*w/11.45, dy=(i%2?14:-12)*unit, d=2*(21+i*7%13)*unit;
      const delay=i%6*.027, pop=.42+i%6*.079, end=out?pop+.11:.53;
      const k=q=>out?clamp01(q*end*1.16):smooth((q*end-delay)/.35);
      const spread=q=>out?smooth(q*end/.35):1-smooth((q*end-.29)/.24);
      const size=q=>out?1-smooth((q*end-pop)/.11):smooth(k(q)/.45);
      const steps=out?[0,.16,.35/end,pop/end,(pop+.055)/end,1]:[0,.16,.27,.4,.55,.7,.85,1];
      emit('bubble',d,d,0,end,steps,[
        ['position.x',q=>cx+dx*(out?1+.22*k(q):k(q))+11*unit*Math.sin(i*4+12*(out?1-q*end:q*end))*spread(q)],
        ['position.y',q=>out?cy+dy-k(q)*(53+i%5*19)*unit:
          mix(origin,cy+dy,k(q))+Math.sin(k(q)*Math.PI)*(13+i%4*13)*unit],
        ['transform.scale',q=>Math.max(.015,size(q))],
        ['opacity',q=>size(q)*spread(q)]
      ],'shine');
    }
  }else if(mode==='Shockwave'){
    const width=w*1.24, height=Math.min(width,h+111*unit);
    for(let i=0;i<3;i++){
      const start=out?(.7-i*.23)/1.7:.11+i*.19/1.65;
      const end=out?(1.7-i*.23)/1.7:start+1/1.65;
      const phase=q=>out?1-q:q;
      emit('ring',width,height,start,end,[0,.06,.19,.35,.55,.76,.94,1],[
        ['position.x',()=>cx],['position.y',()=>cy],
        ['transform.scale.x',q=>mix(20*unit/width,1,smooth(phase(q)))],
        ['transform.scale.y',q=>mix(10*unit/height,1,smooth(phase(q)))],
        ['borderWidth',q=>1+10*(1-phase(q))],
        ['opacity',q=>(1-phase(q))*smooth(phase(q)/.06)]
      ],'ring');
    }
  }
}

// Additional silhouettes are made from blank tinted views. They never hold
// an icon, a message or a snapshot. One noninteractive tray owns the group.
function accents(o,mode,f,cut,rgb,out,poses){
  const [left,top,w,h]=f, cx=left+w/2, cy=top+h/2;
  const duration=out?departTime:popTime;
  const tray=o.accents=box(o.root.bounds());
  const light=rgb.map(c=>mix(c,1,.58)), deep=rgb.map(c=>mix(c,.04,.38));
  function part(id,width,height,radius,tracks,style){
    const v=box([0,0,width,height]), layer=v.layer();
    layer.setCornerRadius_(radius);layer.setOpacity_(0);
    if(style==='ring'){
      layer.setBorderWidth_(2);layer.setBorderColor_(rgba(light,.95).CGColor());
    }else{
      const shine=style==='shine';
      v.setBackgroundColor_(rgba(style==='light'?light:shine?rgb:deep,.97));
      if(shine){
        const r=Math.min(width,height)*.17, glint=box([width*.24,height*.16,r,r]);
        glint.layer().setCornerRadius_(r/2);glint.setBackgroundColor_(rgba(light,.94));
        v.addSubview_(glint);
      }
    }
    tray.addSubview_(v);keys(v,id,duration,tracks);
  }
  // Apply a sequence of local poses to a rounded piece of the moving surface.
  function piece(id,width,height,ts,frames,style){
    const paths=['position.x','position.y','transform.scale.x','transform.scale.y','transform.rotation.z','opacity'];
    part(id,width,height,Math.min(width,height)/2,paths.map((key,i)=>[key,frames.map(p=>p[i]),ts]),style);
  }
  if(mode==='Magnets'){
    const ts=out?[0,.1,.26,.45,.7,.88,1]:[0,.07,.14,.23,.285,.35,.4,.49,1];
    const gaps=out?[0,14,43,53,27,6,0]:[0,23,49,18,0,17,0,0,0];
    const half=out?[1,.9,.67,.48,.37,.31,.26]:[.26,.36,.47,.73,.91,.855,1,1,1];
    const alpha=out?[0,.52,1,1,.93,.55,0]:[0,1,1,1,1,1,.9,0,0];
    for(const sign of [-1,1]){
      const frames=ts.map((t,i)=>{
        const [,,y,,height]=samplePose(poses,t), dx=gaps[i]*w/378+half[i]*w/4;
        return [cx+sign*dx,y,half[i],height/h,sign*.15*Math.sin(t*17)*alpha[i],alpha[i]];
      });
      piece('magnet',w/2,h,ts,frames);
    }
    const a=out?.08:.275, stamps=[0,a,a+.04,a+.14,a+.26,1];
    for(let i=0;i<6;i++){
      const angle=(i+.5)*Math.PI/3;
      const frames=[0,9,22,45,69,69].map((r,j)=>[
        cx+r*Math.cos(angle),cy+r*Math.sin(angle),1,1,angle,[0,0,1,.72,0,0][j]
      ]);
      piece('spark',13,2.6,stamps,frames,'light');
    }
  }else if(mode==='Slinky'){
    const ts=poses.map(p=>p[0]);
    for(let i=0;i<5;i++){
      const frames=poses.map(([t,x,y,width,height,,alpha])=>{
        const flex=Math.sin(t*27+i*1.1), spread=1-alpha;
        const row=(i-2)/5;
        const visible=t===0||t===1?0:out?spread*clamp01((1-t)*3):spread;
        return [x+6*spread*flex,y+height*row,width/w*(.865+.024*i),
          (height*.25+6)/(h*.25+6),.014*flex,visible];
      });
      piece('spring',w,h*.25+6,ts,frames,i%2?'light':null);
    }
  }else if(mode==='Whiplash'){
    // The trailing sections crest later than the leading edge. Merge their
    // overlapping rounded ends into the real surface before revealing text.
    const ts=Array.from({length:23},(_,i)=>i/22);
    const wide=Math.min(w*.32,Math.max(64,h*1.13));
    for(let i=0;i<10;i++){
      const side=i/4.5-1;
      const frames=ts.map(t=>{
        const [,x,y,width,height,angle]=samplePose(poses,t);
        const k=out?clamp01(t/.26)*clamp01((1-t)/.21):clamp01(t/.19)*clamp01((.63-t)/.3);
        const dx=side*(w-wide)/2*width/w, phase=4.85*side-17*t;
        const bend=(out?22:27)*k*Math.sin(phase);
        const sweep=out?-w*.52*clamp01((t-.26)/.74):0;
        const cy=y+dx*angle+bend;
        // Align each section with the moving crest so the wave stays smooth.
        const slope=angle+4.85*(out?22:27)*k*Math.cos(phase)/((w-wide)*.5);
        return [x+dx+sweep,cut?Math.max(1+height*.46,cy):cy,
          width/w,height/h,.66*Math.atan(slope),k];
      });
      piece('wave',wide,h*.95,ts,frames);
    }
  }else if(mode==='Ricochet'){
    // A short afterimage follows the ricochet without moving the actual sensor.
    const ts=poses.map(p=>p[0]);
    if(cut){
      // Stretch a fine tether between the moving pellet and the cutout.
      const x=cut[0]+cut[2]/2, y=cut[1]+cut[3]/2;
      const times=Array.from({length:33},(_,i)=>i/32);
      piece('tether',w/2,7,times,times.map(t=>{
        const [,px,py]=samplePose(poses,t), dx=px-x, dy=py-y;
        const k=out?clamp01((t-.19)/.12):clamp01((.57-t)/.14);
        return [(px+x)/2,(py+y)/2,Math.max(.01,Math.hypot(dx,dy)*2/w),1,
          Math.atan2(dy,dx),k*Math.min(1,t*15,(1-t)*15)];
      }));
    }
    for(let i=1;i<=3;i++){
      const d=31-i*4;
      part('trail',d,d,d/2,[
        ['position.x',ts.map(t=>samplePose(poses,Math.max(0,t-i*.019))[1]),ts],
        ['position.y',ts.map(t=>samplePose(poses,Math.max(0,t-i*.019))[2]),ts],
        ['opacity',ts.map(t=>t===0||t===1?0:(.52-i*.11)*(out?clamp01((t-.16)/.18):clamp01((.55-t)/.2))),ts]
      ],'light');
    }
  }else if(mode==='Taffy'){
    // The two ends follow the stretched middle with slightly different delays.
    const ts=poses.map(p=>p[0]);
    for(const sign of [-1,1]){
      const frames=ts.map(t=>{
        const [,x,y,width,height,a]=samplePose(poses,Math.max(0,t-(sign>0?.035:.01)));
        const dx=sign*width*.35;
        const k=out?clamp01(t/.26)*clamp01((.82-t)/.29):clamp01(t/.2)*clamp01((.66-t)/.32);
        const py=y+dx*a+sign*12*k*Math.sin(t*23);
        return [x+dx,cut?Math.max(1+height*.46,py):py,width/w,height/h,a,k*.9];
      });
      piece('taffy',w*.29,h*.91,ts,frames);
    }
  }else liquid(mode,f,cut,out,part);
  // Leave the stationary black core in front of the animated glass.
  if(mode==='Ricochet'||mode==='Taffy')o.root.insertSubview_atIndex_(tray,0);
  else if(cut)o.root.insertSubview_atIndex_(tray,1);
  else o.root.addSubview_(tray);
}
function clearAccents(o){
  if(o && o.accents){detach(o.accents);o.accents=null;}
}

function playMotion(o,card,content,f,cut,mode,rgb,out=false,current=null){
  const w=f[2], h=f[3], cx=f[0]+w/2, cy=f[1]+h/2;
  const duration=out?departTime:popTime, relative=!cut&&!out;
  const poses=posesFor(mode,f,cut,out,current), ts=poses.map(p=>p[0]);
  const track=(path,fn)=>[path,poses.map(fn),ts];
  const tracks=[
    track(relative?'transform.translation.x':'position.x',p=>relative?p[1]-cx:p[1]),
    track(relative?'transform.translation.y':'position.y',p=>relative?p[2]-cy:p[2]),
    track('transform.scale.x',p=>p[3]/w),track('transform.scale.y',p=>p[4]/h),
    track('transform.rotation.z',p=>p[5]),track('opacity',p=>p[6])
  ];
  if(!relative){
    const edge=Number(card.layer().cornerRadius());
    tracks.push(track('cornerRadius',p=>mix(h/2,edge,clamp01((p[3]/w-.48)/.52))));
  }
  // A very early dismissal should not conjure a full-size effect or flash
  // unread text. Continue from the current pose directly back to the source.
  const early=out && current && (current[6]<.8 || current[3]<w*.69);
  clearAccents(o);
  if(early){
    for(const [,values] of tracks){
      const a=values[0], b=values[values.length-1];
      ts.forEach((t,i)=>{values[i]=mix(a,b,clamp01(t/.42));});
    }
  }else if(o){
    // If a decoration is unavailable, the card and text still animate.
    try{accents(o,mode,f,cut,rgb,out,poses);}catch(_){clearAccents(o);}
  }
  keys(card,out?'depart':cut?'island':'classic',duration,tracks);
  if(cut && mode==='Ricochet' && o.fade){
    // Leave the black feather at the camera while the colored pill is loose.
    keys(o.fade,'feather',duration,[['opacity',out?[1,0,0]:[0,0,1],out?[0,.13,1]:[0,.49,1]]]);
  }
  if(out){card.layer().setOpacity_(0);return;}
  if(content){
    const [from,to]=readsAt[mode];
    const letters=[['opacity',[0,0,1,1],[0,from,to,1]]];
    // Classic content rides inside the moving look. Island content sits
    // above a separate surface, so give it a gentler version of that motion.
    if(cut)letters.push(
      track('transform.translation.x',p=>p[1]-cx),
      track('transform.translation.y',p=>(p[2]-cy)*.8),
      track('transform.scale.x',p=>Math.min(1.014,p[3]/w)),
      track('transform.scale.y',p=>1+.34*(p[4]/h-1)),
      track('transform.rotation.z',p=>p[5]*.72));
    keys(content,'reveal',duration,letters);
  }
  return {poses,shade:cut?iris(card,f,duration,[1,1,.52,0,0],[0,.025,.068,.155,1]):null};
}
function liveFrame(item,b){
  const f=location(item);
  if(f && Math.abs(f[2]-b[2])<2)return f;
  // UIKit may still be moving the banner into the window.
  const inset=Number((read(item.win,'safeAreaInsets')||[])[0])||54;
  return [(item.win.bounds()[2]-b[2])/2,inset+8,b[2],b[3]];
}
function startMotion(item,frame,b){
  const {win,token,cut,look,root,mode,rgb,shell}=item;
  const o=cut?fx:stage(win,token,true);
  const text=cut?root:child(look,v=>instance(v,'NCNotificationSeamlessContentView'));
  item.motionText=text;
  const start=playMotion(o,cut?shell:look,text,frame||liveFrame(item,b),cut,mode,rgb);
  item.poses=start.poses;item.iris=start.shade;item.openedAt=Date.now();
}
function finishMotion(item){
  const {cut,token,win,shell,mode,root,platter}=item;
  const age=item.poses?clamp01((Date.now()-item.openedAt)/(popTime*1000)):1;
  const current=age<1?samplePose(item.poses,age):null;
  if(current)current[0]=0;
  endEntrance(item);
  const sensor=cut && island(win);
  if(cut && (!sensor || sensor.some((n,i)=>Math.abs(n-cut[i])>.5) || !fx || fx.owner!==token))return;
  const frame=cut?shell.frame():location(item);
  if(!rect(frame)||(!cut&&!same(shell.superview(),platter)))return;
  const o=cut?fx:stage(win,token);
  if(!o)return;
  try{
    // Only our empty glass travels beyond viewDidDisappear. All private
    // content, the original look and user interactions remain with UIKit.
    if(!cut){
      shell.setAutoresizingMask_(0);o.root.addSubview_(shell);shell.setFrame_(frame);
    }
    playMotion(o,shell,null,frame,cut,mode,item.rgb,true,current);
    const [from,to]=readsAt[mode], visible=clamp01((age-from)/(to-from));
    keys(root,'leave',departTime,[['opacity',[visible,0,0],[0,.125,1]]]);
    item.returning=true;
    after(departTime+.02,()=>disposeFx(o));
  }catch(_){disposeFx(o);forget(item);}
}

// JinSB can retain each unique whenGone target until the host goes away.
// Register just one empty touch-through mount for live effects. It never
// owns notification contents. Detach every child on replacement or teardown.
function disposeFx(o=fx) {
  if(!o||o!==fx)return;
  fx=null;
  clearAccents(o);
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
// Share the icon gutter and the text column between native and test banners.
// The full title row starts below the sensor, leaving room for longer names.
const textStart=72, messageWidth=w=>w-textStart-26;
function compactRows(left,w,cut,measured=0,rtl=false,header=19){
  const [x,,cw,ch]=cut, leading=rtl?left+w-x-cw:x-left;
  if(ch<28||leading<76||messageWidth(w)<150)return null;
  const h=Math.max(20,Math.ceil(measured)), row=Math.max(19,Math.ceil(header));
  const slot=(x,y,width,height)=>[rtl?w-x-width:x,y,width,height];
  return {
    height:ch+row+h+6,
    icon:slot(19,ch-14,42,42),
    title:slot(textStart,ch,w-textStart-24-68-8,row),
    date:slot(w-24-68,ch,68,row),
    body:slot(textStart,ch+row,messageWidth(w),h)
  };
}
// Only reposition native, unambiguous text banners. Do not read or copy a
// message, move a view between parents, or cover a subtitle or attachment.
function compactParts(item){
  const old=item.compact;
  const content=old?old.content:child(item.platter,v=>instance(v,'NCNotificationSeamlessContentView'));
  if(!content || !content.isDescendantOfView_(item.platter) || !item.platter.isDescendantOfView_(item.root))return null;
  const parts={content,clips:[]}, views=Array.from(content.subviews());
  for(let i=0;i<views.length;i++){
    const v=views[i];
    if(v.isHidden()||!rect(v.bounds()))continue;
    const type=nameOf(v);
    const key=/BadgedIconView/.test(type)?'icon':/DateLabel/.test(type)?'date':
      /BodyLabel/.test(type)?'body':/Label/.test(type)?'title':null;
    if(!key){
      if(/Image|Thumbnail|Attachment|Button/.test(type))return null;
      if(type==='UIView')views.push(...v.subviews());
      if(views.length>36)return null;
      continue;
    }
    if(parts[key] || (old && !same(old[key].v,v)))return null;
    if(old){parts[key]=old[key];continue;}
    const frame=v.frame(), alignment=can(v,'setTextAlignment:')?read(v,'textAlignment'):null;
    if(!rect(frame))return null;
    parts[key]={v,frame,alignment,parent:v.superview()};
  }
  const {icon,title,date,body}=parts;
  if(!icon||!title||!date||!body)return null;
  if(old)return old;
  if(!can(body.v,'sizeThatFits:'))return null;
  parts.header=Math.max(19,...[title,date].map(p=>Number(read(read(p.v,'font'),'lineHeight'))||0));
  if(parts.header>23)return null;
  icon.transform=read(icon.v,'transform');
  icon.center=read(icon.v,'center');
  if(!Array.isArray(icon.transform)||icon.transform.length!==6||!icon.transform.every(Number.isFinite)||
     !Array.isArray(icon.center)||icon.center.length!==2||!icon.center.every(Number.isFinite))return null;
  title.fit=read(title.v,'adjustsFontSizeToFitWidth');
  title.minimum=read(title.v,'minimumScaleFactor');
  parts.rtl=Number(read(content,'effectiveUserInterfaceLayoutDirection'))===1;
  return parts;
}
function restoreCompact(item){
  const parts=item.compact;
  if(!parts)return;
  item.compact=null;
  const {icon,title,date,body,clips}=parts;
  action(()=>icon.v.setTransform_(icon.transform));
  if(same(icon.parent,read(icon.v,'superview')))action(()=>icon.v.setCenter_(icon.center));
  if(title.fit!=null && title.minimum!=null)action(()=>{
    title.v.setMinimumScaleFactor_(title.minimum);title.v.setAdjustsFontSizeToFitWidth_(title.fit);
  });
  for(const p of [title,date,body]){
    if(p.alignment!=null)action(()=>p.v.setTextAlignment_(p.alignment));
    if(same(p.parent,read(p.v,'superview')))action(()=>p.v.setFrame_(p.frame));
  }
  for(const v of clips)action(()=>v.setClipsToBounds_(true));
  action(()=>parts.content.setNeedsLayout());
}
function positionCompact(item){
  const parts=item.compact;
  if(!parts)return;
  const {icon,title,date,body,rows,rtl,clips}=parts;
  const {platter,root}=item, visited=[];
  const move=(p,slot,align)=>{
    const v=p.v, parent=v.superview();
    // The header sits above the original platter. Only relax clipping along
    // the paths to these four views, and restore it on every teardown.
    for(let a=parent;a;a=a.superview()){
      if(visited.some(v=>same(v,a)))break;
      visited.push(a);
      if(a.clipsToBounds()){
        if(!clips.some(c=>same(c,a)))clips.push(a);
        a.setClipsToBounds_(false);
      }
      if(same(a,root))break;
    }
    let [x,y,w,h]=slot;
    // Some OS versions expose a wrapping view instead of a UILabel. Fit
    // its bounds to the text it reports and place that box in the slot.
    if(p!==icon && p.alignment==null){
      const measured=can(v,'sizeThatFits:') && action(()=>v.sizeThatFits_([w,h])[0]);
      const size=Math.min(w,Number.isFinite(measured)&&measured>0?Math.ceil(measured)+2:p.frame[2]);
      x+=align===1?(w-size)/2:align===2?w-size:0;
      w=size;
    }
    const frame=platter.convertRect_toView_([x+parts.dx,y+parts.dy,w,h],parent);
    if(!rect(frame))throw Error('invalid slot');
    if(p===icon){
      const b=v.bounds();
      if(!rect(b) || Math.max(b[2],b[3])<1)throw Error('invalid icon');
      const k=w/Math.max(b[2],b[3]);
      const center=[frame[0]+w/2,frame[1]+h/2];
      if(Math.abs(v.transform()[0]-k)>.001)v.setTransform_([k,0,0,k,0,0]);
      const pos=v.center();
      if(center.some((n,i)=>Math.abs(n-pos[i])>.25))v.setCenter_(center);
    }else{
      if(p.alignment!=null && v.textAlignment()!==align)v.setTextAlignment_(align);
      const current=v.frame();
      if(frame.some((n,i)=>Math.abs(n-current[i])>.25))v.setFrame_(frame);
    }
  };
  if(title.fit!=null && title.minimum!=null && !title.v.adjustsFontSizeToFitWidth()){
    title.v.setMinimumScaleFactor_(.75);title.v.setAdjustsFontSizeToFitWidth_(true);
  }
  move(icon,rows.icon);move(title,rows.title,rtl?2:0);
  move(date,rows.date,rtl?0:2);move(body,rows.body,rtl?2:0);
}
function location(item){
  const {win,platter}=item;
  const f=platter.convertRect_toView_(platter.bounds(),win), screen=win.bounds();
  if(!rect(f)||!rect(screen)||f[2]<145||f[3]<30||f[2]>screen[2]+4||f[3]>screen[3]*.85||
      f[1]<-1||f[1]>screen[3]*.46||Math.abs(f[0]+f[2]/2-screen[2]/2)>40)return null;
  return f;
}
function endEntrance(item){
  if(item.poses){
    if(!item.cut)unkey(item.look,'classic');
    if(item.motionText)unkey(item.motionText,'reveal');
    item.poses=null;item.motionText=null;
    if(fx && fx.owner===item.token){
      if(item.cut)clearAccents(fx);
      else disposeFx();
    }
  }
  unkey(item.root,'reveal');
  if(item.iris){
    unkey(item.shell,'island');
    detach(item.iris);item.iris=null;
  }
}
function restoreLines(item,resize=false){
  if(item.limit==null)return;
  const limit=item.limit;item.limit=null;item.expandedHeight=null;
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
  if(!item.returning||(!item.cut&&!item.custom))detach(item.shell);
  for(const k of ['leave','replaced','reveal'])unkey(item.root,k);
  for(const k of ['translation.y','scale.x','scale.y','rotation.z'])unkey(item.look,k);
  for(const v of item.hidden)action(()=>v.setHidden_(false));
  if(item.hadBg===false)action(()=>item.platter.setBackgroundHidden_(false));
  for(const {layer,shadow,border} of item.edges){
    if(shadow!=null && read(layer,'shadowOpacity')===0)action(()=>layer.setShadowOpacity_(shadow));
    if(border!=null && read(layer,'borderWidth')===0)action(()=>layer.setBorderWidth_(border));
  }
  restoreCompact(item);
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
    updateFade(o,skin,item.cut);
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
  const placed=f && Math.abs(f[2]-b[2])<2 && f[1]>=bottom-2 && f[1]<bottom+48;
  const left=(width-b[2])/2, y=placed?f[1]:bottom+8;
  const parts=action(()=>compactParts(item));
  if(parts){
    const h=item.expandedHeight || action(()=>parts.body.v.sizeThatFits_([messageWidth(b[2]),win.bounds()[3]])[1]);
    const rows=Number.isFinite(h) && h>0 && h<win.bounds()[3]*.8 && compactRows(left,b[2],cut,h,parts.rtl,parts.header);
    if(rows){
      parts.dx=left-(placed?f[0]:left)+b[0];
      parts.dy=cut[1]-y+b[1];
      parts.rows=rows;
      item.compact=parts;
      return [left,cut[1],b[2],rows.height];
    }
  }
  if(item.compact){endEntrance(item);restoreCompact(item);}
  return bubbleFrame(cut,[left,y,b[2],b[3]]);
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
    try{positionCompact(item);}catch(_){forget(item);return;}
    // Updating the model height mid-bounce would move the anchored edge.
    // Keep the target fixed until the last keyframe, then use the real size.
    if(item.iris)return;
  }
  const current=shell.frame();
  if(!current || next.some((n,i)=>Math.abs(n-current[i])>.5)){
    shell.setFrame_(next);
    if(item.cut && fx && fx.owner===item.token)updateFade(fx);
  }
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
function show(vc,early,previous=null){
  const root=read(vc,'viewIfLoaded'), win=read(root,'window');
  const p=waiting(vc);
  if(!win||!bannerHost(root,win)||asleep()){
    if(!early||win)finish(p);
    return;
  }
  const {id,requestKey}=identity(vc);
  const prior=record(vc);
  if(prior){
    if(prior.id===id && prior.requestKey===requestKey)previous=prior;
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
  const choice=animation(), anchored=fromIsland(), cut=anchored?island(win):null;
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
  for(const older of records.slice())if(same(older.look,look))forget(older);
  const item={vc,root,win,look,platter,id,requestKey,choice,anchored,cut,hidden:[],edges:[],token:{}};
  const frame=cut && target(item,b);
  // A half-laid-out thumbnail isn't a reason to commit to a stock entrance.
  if(cut && !frame && animateNow && p)return;
  if(!frame)item.cut=null;
  // Reattaching after a cancelled swipe or a placement change must not take
  // another turn. In Island mode a missing cutout uses the normal iOS motion.
  let mode;
  if(choice==='Random' && previous)mode=previous.mode;
  else if(choice==='Random' && anchored && !frame)mode='Jelly';
  else mode=chooseEffect(choice,liveRotation);
  item.mode=mode;
  item.custom=motionNames.includes(mode) && (!anchored||!!frame);
  for(const older of records.slice()){
    if(!read(older.look,'window'))forget(older);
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
    positionCompact(item);
    if((frame||item.custom) && animateNow){
      if(item.custom)startMotion(item,frame,b);
      else{
        item.openedAt=Date.now();
        item.iris=openIsland(item.shell,frame,cut,root);
      }
      const token=item.token;
      after((item.custom?popTime:wobble.duration)+.02,()=>guard(()=>{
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
  if(item.custom){finishMotion(item);return;}
  // When interrupted, retract from the actual presentation, not the full
  // model size behind it. Only read our own layers.
  const surface=item.iris && read(shell.layer(),'presentationLayer');
  let shown=read(surface,'frame'), tilt=0;
  // A tilted layer's frame is its bounding rectangle, not its glass size.
  // Recover the unrotated dimensions so a swipe continues the current pose.
  if(item.cut && rect(shown)){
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
      retract(shell,shell.frame(),item.cut,Number.isFinite(shade)?shade:0,tilt);
    }
    // A notification dismissed before its text appeared must not flash on exit.
    const {revealTime}=wobble;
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
    item.expandedHeight=Math.min(full,lines*line);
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
    const choice=animation(), mode=chooseEffect(choice,previewRotation), anchored=fromIsland();
    const sample=colors[cursor], rgb=sample.slice(2);
    o.choice=choice;o.anchored=anchored;
    const cut=anchored?island(host):null;
    const custom=motionNames.includes(mode) && (!anchored||!!cut);
    const width=host.bounds()[2], w=Math.min(width-24,420);
    const body=[(width-w)/2,cut?cut[1]+cut[3]+10:62,w,74];
    const rtl=Number(read(host,'effectiveUserInterfaceLayoutDirection'))===1;
    const rows=cut && compactRows(body[0],w,cut,0,rtl);
    const frame=rows?[body[0],cut[1],w,rows.height]:cut?bubbleFrame(cut,body):body;
    const radius=cut?Math.min(44,frame[3]/2):28;
    const card=pane(frame,rgb,radius,false,!!cut);
    card.setOverrideUserInterfaceStyle_(2);
    const lines=box(rows?frame:cut?body:[0,0,w,74]);
    const img=iconFor(sample[0]), left=img?72:22;
    if(img){
      const icon=cls('UIImageView').alloc().initWithImage_(img);
      icon.setFrame_(rows?rows.icon:[16,17,40,40]);icon.setClipsToBounds_(true);
      icon.layer().setCornerRadius_(10);
      lines.addSubview_(icon);
    }
    const font=cls('UIFont'), message='Test notification  ·  '+mode;
    const labels=rows?
      [[rows.title,sample[1],15,true,rtl?2:0],[rows.date,'now',14,false,rtl?0:2],[rows.body,message,15,false,rtl?2:0]]:
      [[[left,14,w-left-12,22],sample[1],16,true],[[left,37,w-left-12,22],message,15,false]];
    for(const [bounds,s,size,bold,alignment] of labels){
      const label=cls('UILabel').new();
      label.setFrame_(bounds);label.setText_(s);label.setTextColor_(C.whiteColor());
      label.setFont_(bold?font.boldSystemFontOfSize_(size):font.systemFontOfSize_(size));
      if(rows){
        label.setTextAlignment_(alignment);
        if(can(label,'setAdjustsFontSizeToFitWidth:')){
          label.setMinimumScaleFactor_(.75);label.setAdjustsFontSizeToFitWidth_(true);
        }
        if(bounds===rows.date)label.setAlpha_(.8);
      }
      lines.addSubview_(label);
    }
    o.root.addSubview_(card);
    if(!cut)card.addSubview_(lines);
    if(cut){
      updateFade(o,card,cut);
      core(o.root,cut);
      o.root.addSubview_(lines);
    }
    if(custom){
      playMotion(o,card,lines,frame,cut,mode,rgb);
      after(popTime+.02,()=>{if(fx===o)clearAccents(o);});
    }else if(cut){
      openIsland(card,frame,cut,lines);
    }else if(!anchored)animate(card,mode);
    else keys(card,'arrive',.22,[['opacity',[0,1]]]);
    if(mode==='Glass Pill')prepare(o,frame,radius,rgb);
    previewWindow.w.setHidden_(false);cursor=(cursor+1)%colors.length;
    after((anchored||custom||mode==='Glass Pill')?2.35:3,()=>{
      if(fx!==o||!enabled)return;
      try{
        if(asleep()){disposeFx(o);return;}
        const exit=cut && island(host);
        if(cut && !exit){disposeFx(o);return;}
        if(custom){
          keys(lines,'letters',departTime,[['opacity',[1,0,0],[0,.125,1]]]);
          lines.layer().setOpacity_(0);
          playMotion(o,card,null,frame,cut,mode,rgb,true);
          after(departTime+.02,()=>disposeFx(o));
        }else if(mode==='Glass Pill' && o.batch && o.batch.pieces){
          const tray=box(frame);o.root.insertSubview_atIndex_(tray,0);
          if(!scatter(tray,o.batch)){disposeFx(o);return;}
          detach(lines);detach(card);after(1.72,()=>disposeFx(o));
        }else if(exit){
          keys(lines,'letters',closeTime,[['opacity',[1,0,0],[0,.23,1]]]);
          lines.layer().setOpacity_(0);
          retract(card,frame,exit);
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
// A native content-only layout can put labels back without laying out its VC.
watch('NCNotificationSeamlessContentView','layoutSubviews',v=>{
  const item=records.find(r=>r.compact && same(r.compact.content,v));
  if(item && !item.leaving && !item.superseded)layout(item);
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
    const choice=animation(), anchored=fromIsland();
    if(fx && fx.preview && (fx.choice!==choice||fx.anchored!==anchored))disposeFx();
    if(fx && fx.card)updateFade(fx);
    for(const item of records.slice()){
      if(item.leaving||item.superseded)continue;
      if(pref('expand')===false && item.limit!=null){restoreLines(item,true);layout(item);}
      if(item.choice!==choice||item.anchored!==anchored){
        forget(item);show(item.vc,false,item);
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
