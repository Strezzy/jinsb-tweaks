// Jelly 1.0.1 • Strezzy / JinSB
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
const report=s=>{if(!warned.has(s)){warned.add(s);log('Jelly: '+s);}};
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
const motionNames=['Taffy','Water Balloon','Magnets','Slinky','Ricochet','Bubble Bath',
  'Shockwave','Whiplash','Slingshot','Domino','Confetti'];
const effects=['Glass Pill','Jelly',...motionNames];
function animation(){
  const value=pref('animation');
  return value==='Random'||effects.includes(value)?value:'Jelly';
}
// Keep the picker value separate from the effect assigned to this banner.
// Only an accepted alert takes a turn. Test previews have their own bag.
const liveRotation={bag:[]}, previewRotation={bag:[]};
function chooseEffect(choice,rotation){
  if(choice!=='Random'){
    rotation.bag.length=0;
    rotation.last=choice;
    return choice;
  }
  const bag=rotation.bag;
  if(!bag.length){
    // Shuffle every available effect, including any disabled in 0.1.13.
    bag.push(...effects);
    for(let i=bag.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [bag[i],bag[j]]=[bag[j],bag[i]];
    }
    // A fresh shuffle must not start with the previous banner's animation.
    const end=bag.length-1;
    if(end>0 && bag[end]===rotation.last){
      const j=Math.floor(Math.random()*end);
      [bag[end],bag[j]]=[bag[j],bag[end]];
    }
  }
  rotation.last=bag.pop();
  return rotation.last;
}
// Glass Pill shares Jelly's recoil and alternating roll on entry.
const jelly={
  duration:1.18,
  width:[.48,.54,.67,.86,1.035,.99,.86,.82,.93,1.025,.99,.91,.94,1.015,.99,.965,.995,1.006,.994,1,1],
  height:[.61,.95,1.38,1.2,.68,.78,1.14,1.26,1.09,.83,.88,1.1,1.14,.99,.91,.98,1.06,1.01,.97,1,1],
  roll:[0,.018,.045,.052,.012,-.054,-.062,-.016,.036,.045,.012,-.027,-.03,-.005,.018,.015,-.004,-.01,.001,.004,0]
};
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
function pane(f,rgb,radius,bright=false) {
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
  const effect=(corners && can(glass,'effectWithStyle:') && action(()=>glass.effectWithStyle_(1)))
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
  shell.setBackgroundColor_(rgba(paper,effect ? .035 : .98));
  function wash(c,a) {
    const v=box([0,0,w,h]);v.setBackgroundColor_(rgba(c,a));v.setAutoresizingMask_(18);
    shell.addSubview_(v);return v;
  }
  wash(paper,bright ? .2 : .16);
  const layer=shell.layer();
  if(can(layer,'setBorderColor:') && can(layer,'setBorderWidth:')){
    layer.setBorderColor_(rgba([1,1,1],.32).CGColor());layer.setBorderWidth_(.55);
  }
  const tint=action(()=>glassTint(shell,rgb,w,h)) || wash(rgb,.35);
  keys(tint,'glint',.79,[['opacity',[.8,1,.86,.97,1]]]);
  return shell;
}
// Only use measured portrait cutouts. Never guess an Island location on a notch,
// rotated display, compact window, or when the display APIs are unavailable.
function island(win,b=read(win,'bounds')){
  const screen=read(win,'screen') || read(read(win,'windowScene'),'screen') || read(cls('UIScreen'),'mainScreen');
  const r=read(read(screen,'_exclusionArea'),'rect');
  if(!rect(r)||!rect(b)||b[2]>=b[3]||r[1]<3||r[1]>38||r[2]<60||r[2]>195||
     r[3]<15||r[3]>60||Math.abs(r[0]+r[2]/2-b[2]/2)>10)return null;
  return r;
}
function sameIsland(win,cut,b){
  const r=island(win,b);
  return !!r && r.every((v,i)=>Math.abs(v-cut[i])<=.5);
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
  // Spread out of the measured cutout before the first impact.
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

// A pose stores normalized time, center x/y, size, roll, shell opacity
// and (when present) the complementary opacity of the small glass lens.
// All effects run as finite Core Animation groups. No per-frame JS callbacks.
const popTime=1.24, departTime=.78;
const clamp01=t=>Math.max(0,Math.min(1,t)), mix=(a,b,t)=>a+(b-a)*t;
const readsAt={
  Taffy:[.36,.53], 'Water Balloon':[.34,.53], Magnets:[.38,.55], Slinky:[.45,.68],
  Ricochet:[.51,.64], 'Bubble Bath':[.37,.57], Shockwave:[.27,.46], Whiplash:[.49,.72],
  Slingshot:[.44,.61], Domino:[.56,.75], Confetti:[.445,.64]
};
function samplePose(poses,t){
  const i=poses.findIndex(p=>p[0]>=t);
  if(i<=0)return poses[i<0?poses.length-1:0];
  const a=poses[i-1], b=poses[i], fraction=(t-a[0])/(b[0]-a[0]);
  return a.map((n,j)=>mix(n,b[j],fraction));
}
function posesFor(mode,f,cut,out,interrupted){
  const [left,top,w,h]=f, cx=left+w/2, cy=top+h/2;
  const home=cut[0]+cut[2]/2, startY=cut[1]+cut[3]/2;
  const width=cut[2], height=cut[3];
  const rest=[out?0:1,cx,cy,w,h,0,1];
  const origin=[out?1:0,home,startY,width,height,0,out?0:1];
  const poses=[out?(interrupted||rest):origin];
  // Keep the top midpoint attached through compression and rotation. The
  // few airborne poses also specify a vertical offset from the resting center.
  function pose(t,sx,sy,roll=0,alpha=1,offset=0,drop=null){
    const free=drop!=null;
    const stretch=h+(sy-1)*Math.min(106,h);
    const high=free?sy*Math.min(h,106):Math.max(height,stretch);
    const limit=!free?Math.min((top-1)*2/w,9/high):.45;
    const angle=Math.max(-limit,Math.min(limit,roll));
    const pivot=cx+offset*w;
    const x=!free?pivot-Math.sin(angle)*high/2:pivot;
    const room=w+2*Math.max(0,left-2)-2*Math.abs(x-cx)-Math.abs(Math.sin(angle))*high;
    const wide=Math.min(Math.max(10,room),w*sx);
    // Reserve room for the tilted corners throughout a bank.
    const clearance=(Math.cos(angle)*high+Math.abs(Math.sin(angle))*wide)/2+3;
    const y=free?Math.max(clearance,cy+drop):top+Math.cos(angle)*high/2;
    poses.push([t,x,y,wide,high,angle,alpha]);
  }
  if(!out){
    switch(mode){
      case 'Slingshot':
        // Cock to the left, hold tension for a beat, then release into the
        // first wide compression and three decreasing rolls about the sensor.
        pose(.056,.27,.54,.02,1,-.007,-16);
        pose(.127,.22,.82,.094,1,-.03,14);
        pose(.225,.323,.69,.143,1,-.065,65);
        pose(.285,.36,.6,.144,1,-.071,77);
        pose(.32,.35,.65,.105,1,-.06,74);
        pose(.376,.29,.99,-.014,1,-.019,46);
        pose(.419,.67,.95,-.07,1,.015,11);
        pose(.468,1.054,.62,-.037);
        pose(.521,.974,.82,.026);pose(.582,.825,1.32,.061);
        pose(.635,.94,1.08,.026);pose(.684,1.03,.83,-.042);
        pose(.746,.932,1.116,-.026);pose(.816,1.015,.943,.024);
        pose(.89,.983,1.034,-.012);pose(.948,1.005,.989,.004);
        break;
      case 'Domino':
        // The tiles carry the silhouette until the last few click home.
        pose(.09,.39,.59,0,0);pose(.34,.7,.92,0,0);
        pose(.49,.91,.98,.03,.12);pose(.588,.992,.96,-.035,.73);
        pose(.653,1.032,1.14,-.046);pose(.713,.95,.896,.036);
        pose(.782,1.014,1.06,.02);pose(.86,.983,.974,-.012);
        pose(.925,1.006,1.014,.006);
        break;
      case 'Confetti':
        pose(.06,.257,.5,-.081,1,0,-16);
        pose(.15,.176,.84,-.19,1,-.012,23);
        pose(.25,.162,.79,.142,1,.012,51);
        pose(.317,.211,.576,.216,1,.017,60);
        pose(.363,.276,.405,.095,1,.008,61);
        pose(.402,.36,.94,-.081,1,-.003,34);
        pose(.49,1.047,1.185,-.05);pose(.567,.844,.725,.048);
        pose(.627,.95,1.149,.019);pose(.69,1.025,.935,-.034);
        pose(.771,.962,1.091,.024);pose(.858,1.014,.958,-.018);
        pose(.94,.993,1.015,.008);
        break;
      case 'Taffy':
        pose(.085,.25,.86,.024);pose(.17,.19,1.59,-.046);
        pose(.235,.55,1.17,-.086);pose(.32,1.046,.66,.102);
        pose(.43,.79,1.35,-.085);pose(.55,1.028,.81,.067);
        pose(.67,.932,1.15,-.033);pose(.80,1.012,.94,.018);pose(.9,.987,1.023,-.008);
        break;
      case 'Water Balloon':
        pose(.105,.29,1.03);pose(.19,.34,1.51);pose(.265,.72,1.2);
        pose(.31,1.045,.56);pose(.37,.96,.94);pose(.43,.83,1.33);
        pose(.54,1.035,.79);pose(.68,.94,1.13);pose(.78,1.012,.94);pose(.9,.994,1.02);
        break;
      case 'Magnets':
        pose(.07,.4,.52,0,0);pose(.27,.84,.97,0,0);pose(.325,.98,1.12,0,.36);
        pose(.36,.91,.87,0,.22);pose(.415,1.035,1.13,0,.88);pose(.49,.963,.91);
        pose(.58,1.018,1.05);pose(.7,.997,.98);pose(.79,1,1);
        break;
      case 'Slinky':
        pose(.06,.37,.58,0,0);pose(.19,.89,1.54,0,0);
        pose(.31,1,.53,0,0);pose(.43,1,1.29,0,.27);
        pose(.54,.98,.78,0,.79);pose(.65,1,1.15);pose(.77,1,.94);
        pose(.89,1,1.035);
        break;
      case 'Ricochet':
        pose(.06,.24,.41,-.22,1,.197,-4);pose(.132,.166,.83,.04,1,.393,17);
        pose(.221,.35,.47,.29,1,.055,46);pose(.313,.166,.79,-.04,1,-.393,8);
        pose(.43,.445,.7,-.21,1,.115,17);pose(.521,.76,.89,.075,1,-.072,3);
        pose(.605,1.032,1.15,-.024);pose(.68,.954,.91,.018);pose(.79,1.01,1.04);
        break;
      case 'Bubble Bath':
        pose(.055,.34,.49,0,0);pose(.29,.68,.79,0,0);
        pose(.4,.875,1.19,.022,.47);pose(.53,1.018,.92,-.026);
        pose(.59,.956,1.17,.017);pose(.68,1.006,.94,-.01);pose(.8,1,1.024);
        break;
      case 'Shockwave':
        pose(.065,.33,.48);pose(.15,.79,.67);pose(.22,1.042,1.32);
        pose(.29,.96,.76);pose(.36,1.028,1.18);pose(.45,.981,.88);
        pose(.55,1.011,1.07);pose(.66,.995,.97);pose(.75,1,1);
        break;
      case 'Whiplash':
        pose(.09,.49,.64,.14,1);pose(.2,.97,.94,.145,.22);
        pose(.27,1,1.05,-.17,.12);pose(.37,.97,1.06,-.082,.26);
        pose(.46,1,.93,.11,.52);pose(.54,1,1.08,.044,.82);pose(.645,1,.97,-.047);
        pose(.73,1,1.02,.018);pose(.85,1,1,-.006);
        break;
    }
    poses.push(rest);
  }else{
    switch(mode){
      case 'Slingshot':
        pose(.08,1.018,.85,-.026);pose(.18,.9,1.08,.034);
        pose(.29,.54,.835,-.038,1,.034,21);
        pose(.438,.304,.737,-.109,1,.06,62);
        pose(.536,.325,.615,-.164,1,.069,76);
        pose(.602,.34,.566,-.149,1,.057,78);
        pose(.671,.268,.85,-.047,1,.036,69);
        pose(.77,.218,1.01,.102,1,-.006,19);
        pose(.847,.29,.534,.038,1,-.016,-9);
        pose(.91,.385,.48,.008,.57);
        break;
      case 'Domino':
        pose(.089,.985,1.048,.017,.91);pose(.18,1,.984,-.014,.29);
        pose(.257,.943,1,0,0);pose(.76,.46,.78,0,0);
        break;
      case 'Confetti':
        pose(.075,.958,1.135,.029);pose(.151,.788,1.26,.057);
        pose(.207,1.036,.756,-.041);pose(.25,.864,.95,-.054,1,0,5);
        pose(.302,.565,.75,.09,1,-.006,18);
        pose(.347,.186,.535,.234,.94,.007,22);
        pose(.382,.11,.17,.29,0,.012,22);pose(.74,.19,.26,0,0);
        break;
      case 'Taffy':
        pose(.14,1.026,.81,.03);pose(.32,.56,1.26,-.048);
        pose(.54,.16,1.52,.038);pose(.72,.105,1.12,-.03);
        pose(.89,.22,.61,.012,.64);
        break;
      case 'Water Balloon':
        pose(.14,1.02,1.3);pose(.21,.84,1.04,0,.78);pose(.31,.08,.13,0,0);
        break;
      case 'Magnets':
        pose(.1,.9,1.1,0,.74);pose(.26,1,.83,0,0);pose(.73,.52,.51,0,0);
        break;
      case 'Slinky':
        pose(.13,1,1.25,0,.88);pose(.36,.98,.89,0,.2);pose(.5,1,.64,0,0);
        pose(.78,.72,.48,0,0);
        break;
      case 'Ricochet':
        pose(.09,.83,1.08,.026);pose(.25,.36,.64,-.32,1,-.23,14);
        pose(.39,.17,.86,.03,1,-.39,7);pose(.58,.32,.45,.34,1,-.01,46);
        pose(.72,.16,.76,-.045,1,.39,16);pose(.89,.19,.49,-.26,.9,.15,-6);
        break;
      case 'Bubble Bath':
        pose(.095,1.022,1.09,-.017,.84);pose(.22,.984,.87,.023,.37);
        pose(.35,.85,.81,0,0);
        break;
      case 'Shockwave':
        pose(.17,.97,.9);pose(.31,1.025,1.19);pose(.4,1,.97);
        pose(.58,.73,.73);pose(.74,.28,.44,0,.96);pose(.88,.055,.1,0,0);
        break;
      case 'Whiplash':
        pose(.12,.97,1.07,-.06);pose(.26,1,.92,.16,.39);
        pose(.46,.83,.82,-.14,.15);pose(.67,.62,.71,.15,.1);pose(.86,.3,.52,-.06,0);
        break;
    }
    poses.push(origin);
  }
  // Scaling a wide rectangle to a marble also squeezes its corner radii.
  // Transfer the small airborne phase to a naturally rounded lens.
  if(lenses[mode]){
    for(const p of poses){
      if(p===interrupted)continue;
      p[7]=p[6]*lens(mode,p[0],out);
      p[6]-=p[7];
    }
  }
  return poses;
}
function ease(t){
  const u=clamp01(t);
  return u*u*(3-2*u);
}
const lenses={
  // lens-in, merge start/end, lens-out start/end
  Slingshot:[.056,.376,.466,.18,.42],
  Confetti:[.06,.402,.482,.25,.347],
  Ricochet:[.06,.43,.54,.09,.25],
  'Water Balloon':[.105,.175,.27,.14,.21],
  Taffy:[.085,.177,.275,.33,.54]
};
function lens(mode,t,out){
  const [start,a,b,c,d]=lenses[mode];
  return out?ease((t-c)/(d-c)):ease(t/start)*(1-ease((t-a)/(b-a)));
}

function capsule(mode,poses,piece,id='capsule'){
  const sling=mode==='Slingshot', width=sling?115:74, height=60;
  const frames=poses.map(([,x,y,w,h,a,,opacity])=>[x,y,w/width,h/height,a,opacity]);
  piece(id,width,height,poses.map(p=>p[0]),frames,{profile:sling?'panel':'bead'});
}

// The two sockets ride the sensor rim. The cuffs follow the rotated
// shoulders of the moving lens. Sample between the authored beats, since
// length and angle aren't linear even when both endpoints are.
function slingshot(poses,cut,out,piece){
  const [x,y,w,h]=cut, u=Math.min(1.14,w/126);
  const ts=[0];
  for(let i=1;i<poses.length;i++){
    const a=poses[i-1][0], b=poses[i][0], n=Math.ceil((b-a)*64);
    for(let j=1;j<=n;j++)ts.push(j===n?b:mix(a,b,j/n));
  }
  const samples=ts.map(t=>samplePose(poses,t));
  const birth=out ? .675 : .365, release=samplePose(poses,birth);
  for(const side of [-1,1]){
    const band=[],socket=[],hook=[];
    let lastAngle=Math.PI/2;
    for(let i=0;i<ts.length;i++){
      const t=ts[i], [,cx,cy,width,height,a]=samples[i];
      const k=out?ease((t-.205)/.185)*(1-ease((t-.764)/.105)):
        ease((t-.018)/.085)*(1-ease((t-.38)/.07));
      const dx=side*width*.465, dy=-height*.064;
      const hx=cx+dx*Math.cos(a)-dy*Math.sin(a), hy=cy+dy*Math.cos(a)+dx*Math.sin(a);
      const ax=x+w*(.5+.418*side), ay=y+h*.787;
      const length=Math.hypot(hx-ax,hy-ay), pull=clamp01(length/102);
      let angle=Math.atan2(hy-ay,hx-ax);
      // The left tether crosses atan2's seam when it recoils.
      while(angle-lastAngle>Math.PI)angle-=2*Math.PI;
      while(angle-lastAngle<-Math.PI)angle+=2*Math.PI;
      lastAngle=angle;
      const recoil=.095*Math.sin(39*t+side*.68)*(1-pull);
      const thickness=(1.18-.49*pull+recoil)*u;
      band.push([(ax+hx)/2,(ay+hy)/2,Math.max(.001,length/100),thickness,angle,k]);
      socket.push([ax,ay,(1.14-.29*pull)*u,(.81+.31*pull+recoil)*u,angle,k]);
      hook.push([hx,hy,(1.12-.21*pull+recoil)*u,(.91+.19*pull)*u,
        a+(side>0?Math.PI:0)-.18*Math.cos(angle),k]);
    }
    piece('band',100,17,ts,band,{profile:'band'});
    piece('socket',17,17,ts,socket,{profile:'bead'});
    piece('hook',20,32,ts,hook,{profile:'hook'});
    // Tiny drops detach at the moment the tension releases.
    const [,cx,cy,width]=release;
    for(let i=0;i<3;i++){
      const size=(8.4-1.8*i)*u;
      const times=[0,birth,birth+.021,birth+.067,birth+.124,birth+.193,birth+.257,1];
      const frames=times.map(t=>{
        const q=clamp01((t-birth)/.257), swell=.58+.58*Math.sin(q*Math.PI);
        return [cx+side*(width*.43+q*(34+i*30)*u),cy+q*((i-1)*76-52+90*q)*u,
          swell,swell*(1.34-.64*q),side*2.4*q,ease(q*8)*(1-ease((q-.49)/.51))];
      });
      piece('pearl',size,size,times,frames,'shine');
    }
  }
}

// Each pane turns about its lower edge. Foreshortening, tilt
// and a delayed compression give the wave a direction and a soft landing.
function domino(f,cut,out,piece){
  const [x,y,w,h]=f, n=12, stride=w/n, height=Math.min(h,122);
  const home=cut[0]+cut[2]/2, origin=cut[1]+cut[3]/2;
  const r=Math.min(44,h/2);
  for(let i=0;i<n;i++){
    const pos=x+stride*(i+.5), edge=Math.min(pos-x,x+w-pos);
    // Shorten the outermost tiles to fit beneath the curved shoulder.
    const inset=r-Math.sqrt(r*r-Math.pow(Math.max(0,r-edge),2));
    const endHeight=height-2*inset, mid=y+height/2;
    const lag=i*(out ? .046 : .033), start=out ? .12+lag : lag;
    const span=out ? .366 : .304;
    const phase=[0,.07,.14,.23,.32,.43,.52,.6,.69,.78,.9,1];
    // Sample both the local flip and the shared handoff. Otherwise later
    // tiles would still be appearing long after the shell has vanished.
    const blend=out?[.065,.135]:[.558,.64,.723];
    const ts=[0,...phase.map(q=>start+q*span),...blend,1].sort((a,b)=>a-b)
      .filter((t,j,all)=>!j||t-all[j-1]>.0001);
    const frames=ts.map(t=>{
      const q=clamp01((t-start)/span), v=out?1-q:q;
      const land=ease(v/.68), kick=Math.sin((v-.5)*Math.PI*4)*Math.sin(v*Math.PI)*ease((v-.45)/.2);
      const turn=(1-land)*1.42-.135*kick;
      const angle=out?1.56*ease(q/.85)+q*q*.91:.71*(1-land)-.194*kick;
      const size=.32+.68*land-.137*kick, tall=endHeight*size;
      const foot=mid+endHeight/2;
      const drop=out?q*q*(endHeight+118):0;
      const px=out?pos+q*stride*.91:mix(home,pos,land);
      const py=out?foot+drop:mix(origin+tall/2,foot,land);
      const alpha=out?ease(t/.135)*(1-ease((q-.61)/.39)):
        ease(q/.2)*(1-ease((t-.558)/.165));
      // Ease the hinge inward near a screen edge, allowing headroom for
      // the nonlinear change of the rotated bounds between two samples.
      const scale=(.93+.065*land)*Math.max(.1,Math.cos(turn));
      const spanX=(Math.abs(Math.sin(angle))*tall+Math.abs(Math.cos(angle))*stride*scale)/2+3;
      const center=px+Math.sin(angle)*tall/2;
      return [Math.max(spanX,Math.min(x*2+w-spanX,center)),
        py-Math.cos(angle)*tall/2,scale,size,angle,alpha];
    });
    piece('domino',stride,endHeight,ts,frames,{radius:Math.min(stride*.25,7)});
  }
}

// Use an even fan with different lift, spin and drag for each fragment.
// Narrowing a piece as it turns edge-on gives the ribbons a glint on each
// half turn. The shell and particle flight are one finite CA transaction.
function confetti(f,rgb,poses,out,piece){
  const unit=Math.min(1.15,f[2]/378);
  const palette=[rgb,[.19,.93,1],[1,.38,.68],[1,.79,.18],[.59,.46,1],[.28,1,.68]];
  const burst=out ? .332 : .363;
  const [,x,y]=samplePose(poses,burst);
  for(let i=0;i<24;i++){
    const strip=i<6, bead=i>=20;
    const sign=i%2?-1:1, seed=i*2.39996+(out?1.24:0);
    const side=((i*7)%23)/23;
    const speed=sign*(39+179*side)*unit;
    const rise=(out?116:162)+86*Math.sin(seed)+i%4*19;
    const length=(strip?24+i%3*6:bead?7+i%3:9+i%5)*unit;
    const width=bead?length:strip?13*unit:(5.6+i%3)*unit;
    const start=burst+(i%4)*.011, end=.915+.082*(i%5)/4;
    const steps=Array.from({length:22},(_,j)=>j/21);
    const ts=[0,...steps.map(q=>mix(start,end,q)),1];
    const frames=ts.map(t=>{
      const q=clamp01((t-start)/(end-start));
      const spin=seed+sign*q*(strip?6.2:9.7+i%4);
      const air=1-(1-q)**2.45, drag=strip?1.08:.95;
      const px=x+speed*air*drag+Math.sin(spin)*q*13;
      const py=y+unit*q*((out?322:361)*q-rise)+7*q*Math.cos(seed+q*10);
      const widthScale=bead?1:.16+.91*Math.abs(Math.cos(spin));
      const heightScale=bead?1+.23*Math.sin(spin):1+.14*Math.sin(spin*1.6);
      const alpha=ease(q/.074)*(1-ease((q-.61)/.39));
      return [px,py,widthScale,heightScale,strip ? .58*Math.sin(spin)+sign*.4 : spin,alpha];
    });
    const tint=palette[i%palette.length].map((c,j)=>mix(c,rgb[j],.18));
    piece(bead?'pearl':strip?'streamer':'confetti',width,length,ts,frames,
      {profile:bead?'bead':strip?'streamer':'panel',color:tint,radius:1.65,rich:!bead&&!strip});
  }
}

// Companion layers share the card's clock. Keep each layer invisible outside
// its own interval instead of scheduling separate callbacks for the particles.
function liquid(mode,f,cut,out,part){
  const [x,y,w,h]=f, cx=x+w/2, cy=y+h/2, unit=Math.min(w/378,1.2);
  const origin=cut[1]+cut[3]/2;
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

// Two reusable alpha maps per shape, generated by gel.mjs. Template images
// let every notification reuse the same light and tint it with the app color.
const gelMaps={"bead":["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"],"band":["iVBORw0KGgoAAAANSUhEUgAAAGAAAAAcCAQAAAA0cXIJAAAC0UlEQVR42tWYrXODQBDFY6JiUBhUTE1UTBQmqiYmChOFQWEwKAwKcwaFQWHyX27f7nF8Q0knMw3zJtPm4473Y/fudtnRnnZb1o4sOtJhk+b38G7tYP9GD3LxZlv2HXh2yWGABxWkKALIaSOxsOhMAaVwfmQSj3Kq6ImXopDu+NL+4JVhw58PpyVuu8cRcGA5w5sCH1WiAmwM4iI61kehcNoEYr7CS8GjANxgWCEKuWAYkKcwKkoA88BvLvQFIAdIh3+AspHeHrzk4o2d5XB9YwAbf2LEgKVEeQ+mbCJT1gMVfplgTIhQehh9BdypxrPfHDPeIy+4gWy9bKwbDzXANxZwAh6jrIfTIrVYLZqBq0aTRwj2Q/DOHbjfo8ebo4MRZ4wNMI/CrO3N07Nn4jOGc5sBrriXMZQMlI6UDaQmIKcBS/lMXz4VvBD2fCAa+XjPPlKZ1ySyGZfLNYx17S8aAqxTMqlpzPkIlrMyv8h7trvGk9pJCOcNQPRHrQOdj6IaqPudGdG3rRVJDGcB4pf0OmKySr9dpwewPH26qOXLxi9HcW3cGwC9Cy3vQ908Hms6CcaAa+O4biXWi5gPsmTiHOhumcvLbrj8+suwCziGm47iuvjHcG7rUiJd2Offo2IBbxzFdapP4rYWmjddjfTsqJrUezCnpZEzUwt5Uh7N29Ymi94ZOz6CIklEnYL6GJpHfE9ElalGPakzhsafUs5xyRQgVFwOOCvqnD2KBQsbg4PigcuBq7RLAfD0CTuG+3sE8zGAsV7hkwQXvkhB/d4m0MCdMDvjeYhgW0IMAZegegDtXS9g3cP09j/0uAcp5BjPlciFTRU6xOkA6JbSdGQB95kf1rgf4ekOmAymuyA5nNcApZj3pZn83GcQ3EzesZpUkyvSEzMAL9TLRp5LHJDeN2Bwavm6qb9+WNqs69RcaZeO/K+10adzB2SPvenHirwyfgC28Tqdk3+dAQAAAABJRU5ErkJggg==","iVBORw0KGgoAAAANSUhEUgAAAGAAAAAcCAQAAAA0cXIJAAADc0lEQVR42tVYIXTbMBA1MTIxMjEyCTEKCQoJMjEJMjEKMTIJCSoJCikJKikaKSopGSoZKikaGRkaGSoZKrl9fUm2lDhdute+1v2veY4lW//fne5OCSQYNwIJgbHSB/dAIkmAaHQyQnCOJQrwkcsM/6n6OiLyqUwkkziA9edSyVIKR0b4ycknYDqXEoyTAJSXcgG0soKQUhYyhbbUhFX4CS2vyC+lAeNSUuWBUrayl0tgCyFrDNWYoKTMKCbDnNh45qMkabtPwKeAmRvw3IEtBcTQo25sKWFvcMkJF7KBoJaSKooqIGtOYTmlpZ04Ky986zzTUV+AwQp8tuCm+K1xJ1FZaMKhCoMNbmope7mSa/kiN3Ird8RXQl3dAjcYu8acPYVuPL/ND+S9VlxoaMfcqFNGe433bzrqKk5WWC1XWSjklpjCqjNMXcDGJcTUmNDiEeWqPajegPi9PMh3+SG/5En+yDOg/57x7Ul+y0+MPmDWHcRdMSA33Fk1U4TrOS0upUAL9S0DJmSjmJQ0amuI74ypWlIvaKZUC4jNoxlfnRO+oKURZP1zRUm38Mi9fAPpR1Dv8Qg84P49PWa9dRiWKjBXRM23rxgBDVfZcJ1dR7vfmYXZmdrDsSpkoSllibFJj+ykLCusZOhpAnrxlgQOsSEuiK3BbhB6zN97Je3tei8z3usExK+G73rXg1askutj1kGbYEEz+NB355w19SgfBx3zok1RkbfVhjG01Q4RdRgSO+Rn19fZ0UjiEe5h+QYumXdruAYFHsocQjSAA6Oet/DpRf/x+v+QeI73vXZ6+FU9Ue12m+ByL6LtdX4Uq67LTwXoG50HXOKWtqY8YZ867xKpn2t8NIROirZmH+f+zInrlwLlFR7pN3FPPDfVr2L9swRtQlt0+SF38o1bMyoj1RfYi+tbEptt8gEfpgOb91gkBUSGui7bhWkq2q7mTdnORWe32b0vXYMsToqzHrRFzRc5cwqXH54mC6lKnLFFLUzpVq+r8HD+Die104F6LHDtVGzf/7bTinQhS9lf23BR1Ceqxn3MGdcU1oTSdAdamwZjbcRUXS+UKAExLmpOaDAwpdU/3wks604Cujlp+m404XlgBQflH2T386XEFFKaxrIBc3MmLrQ7RnSgn/FwwwNNzBwzvh9VEqbdZMw/bIW2Gx01/gJW+KCZw62mogAAAABJRU5ErkJggg=="],"hook":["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"],"streamer":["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"],"panel":["iVBORw0KGgoAAAANSUhEUgAAADQAAABACAQAAAD/wpy3AAABpklEQVR42u3QLXcCMRCF4fwq1JpVGEwVpgqDqsFUYVA1NSgMqqYKU1OFQfVXbZPNXGZmP3o4yWQR5bw685wb1/xMk2suzbl4l+YyDXQG9F04AX0V7H7QqUD/CPo07AE9oAc0IfSR0J8QmPTz4yQoD8U9pw5yzEhjp7gpQJo5GqUpD2GPRA6ZSYw2uQ5zMExRDDGzN0hSBGlmb5iiGGLm3SBJEQSmj7wlNIS1VICwJv38OIlVHsIejewy0hhtCpBmdkZpykPYI5FtZhKjTa7DbA1TFEPMvBokKYI0M/Roc0Nj2JViiJmNQZIiCEwfeUloCGupAGFN+vlxEqs8hD0aWWekMdoUIM2sjdKUh7BHIqvMJEabXIdZGaYohph5NkhSBGmm/2R5Y8PYlWKImaVBkiIITBd5SqyPtVSAsCYPGAaxykPYo5FFRhqjTQHSzMIoTXkIeyQyz0xitMl1mLlhimKImdogSRGkmdowRUUoMnWBItVCcQ+YyjCm/CbX7omfVhUIH+gh7KkKRZsCBGZWIFAewp5ZoWiTK/xx1d2gsl2h8rXQJP0CRj5ZS5yv5CoAAAAASUVORK5CYII=","iVBORw0KGgoAAAANSUhEUgAAADQAAABACAQAAAD/wpy3AAADBUlEQVR42rWZrZerMBDF8c9UYarWYFAYFAaFwaBqUBhUTQ2qpqqmpmpNVc1TNTWrnnlq/f4/s5NJ2g0kQLoZzj2HphDy4yaXfgwBZNDCBmJYT+gNFWGfBFLIoYASVdG2wPcZ7cvxaIT9hufGOHoLWYCbMxyhppNMlWrQCrvX0GDvHXSwV+rw3Ra1Q4nLLRVcP7/G0c/QBnCBT/iHzf2IDqgj6oR9LnCFv3CDO+mG7avad4V37HOwnH/G0T/hElDjjp06uq6+OqU9wX5QUgLyjrrQ65EcdoNxOtx/F0YCstahxWxEuVoVOXmtmiqxbXEq5XQ2eEyulqmSYHWAy9vgIBGEI5JhEFFI1bIXzxCkal+Kx9cj50c4egNpQKkosNsfq1aosIeSHgUkUTlM6TJXIyOscXRMtQBVjqBEgaQERoISPDqGkaDKHfS4ix6YVAOJafME2SZOBz38hKOYl0HjfuJJP06gvh8bKKWPnZAT9Fs/jiBxH/j5cQC5+JkO9oug6WCHviCOYL8Iij2CMAuaC3biGISXQH5+ZkEcwZ4FcQXbARSyBHsGxBdsZ1DsHYQJkFuw3f04gHj8TID4gj0B4g22AdpoIM5gj4BW7MG2gt56IK4gjIL0YPP4GYDKHojTjxXk/9PKCRSyB3sSxBlsKyhyCvbrGAtovUAQDFBFIN4b1QKqRWMhPxYQf7AHoEQD8fsZgDZ0zdzBNkANgWL2YFtANU3PEhOngVIFStiDbYBEiSVbyI8GygiUq3ILZ7ANkCgf5Qv5MUCFsT7+wR6AciqK9UExS7ANkCjllQtNnAYqFChnD/YAVMJeA3H7GYA6bObswR6AKjg8Qfx+NNCGisiVUb7kA5Wy1FnDiQrs/XJsRqBHAXb1a8nibQ1JgEEQxfEtff3JKnxFf2SEp4hB4kN7B8VPgX2nKtktvdaq5OyvChfmBE2Afr7gP3o6qEr8nuIuvgw35M1XDdX/d/LZxAcyO6rOywcazfNZiq+0hyAHuCFsq65f+sgpfzLqfkpwrK14JPENxab5CzBK6bcAAAAASUVORK5CYII="]};
const optics=new Map();
function gel(v,shape,rgb,width,height,radius){
  const layer=v.layer(), panel=shape==='panel';
  if(panel)roundSurface(v,radius);
  let maps=optics.get(shape);
  if(!maps){
    maps=action(()=>gelMaps[shape].map(s=>imageFromData(s).imageWithRenderingMode_(2)));
    if(maps && maps.every(Boolean))optics.set(shape,maps);
    else maps=null;
  }
  // A clipped gradient and soft rim still work without template images.
  if(panel || !maps){
    if(!panel)layer.setCornerRadius_(radius);
    if(can(layer,'setBorderColor:') && can(layer,'setBorderWidth:')){
      const rim=rgba([.91,.97,1],panel ? .62 : .51);
      layer.setBorderColor_(rim.CGColor());layer.setBorderWidth_(.7);
    }
  }
  if(!maps){
    v.setBackgroundColor_(rgba(rgb,.49));
    return;
  }
  const ImageView=cls('UIImageView');
  for(let i=0;i<2;i++){
    const skin=ImageView.alloc().initWithImage_(maps[i]);
    skin.setFrame_([0,0,width,height]);skin.setUserInteractionEnabled_(false);
    skin.setTintColor_(i?C.whiteColor():rgba(rgb));
    v.addSubview_(skin);
  }
}

// Additional silhouettes are made from blank tinted views. They never hold
// an icon, a message or a snapshot. One noninteractive tray owns the group.
function accents(o,mode,f,cut,rgb,out,poses,interrupted=false){
  const [left,top,w,h]=f, cx=left+w/2, cy=top+h/2;
  const duration=out?departTime:popTime;
  const tray=o.accents=box(o.root.bounds());
  const light=rgb.map(c=>mix(c,1,.43));
  function part(id,width,height,radius,tracks,style){
    const v=box([0,0,width,height]), layer=v.layer();
    layer.setCornerRadius_(radius);layer.setOpacity_(0);
    if(style==='ring'){
      const rim=rgba(light,.68), inset=box([2,2,width-4,height-4]);
      layer.setBorderWidth_(2);layer.setBorderColor_(rim.CGColor());
      inset.layer().setCornerRadius_(radius-2);
      inset.layer().setBorderWidth_(.9);inset.layer().setBorderColor_(rgba([1,1,1],.71).CGColor());
      v.addSubview_(inset);
    }else{
      const profile=style==='shine'||id==='trail'?'bead':id==='tether'?'band':style?.profile||'panel';
      if(style?.rich)v.setBackgroundColor_(rgba(style.color,.26));
      gel(v,profile,style==='light'?light:style?.color||rgb,width,height,style?.radius??radius);
    }
    tray.addSubview_(v);keys(v,id,duration,tracks);
  }
  // Apply a sequence of local poses to a rounded piece of the moving surface.
  function piece(id,width,height,ts,frames,style){
    const paths=['position.x','position.y','transform.scale.x','transform.scale.y','transform.rotation.z','opacity'];
    part(id,width,height,Math.min(width,height)/2,paths.map((key,i)=>[key,frames.map(p=>p[i]),ts]),style);
  }
  if(interrupted){
    capsule(mode,poses,piece,'lensReturn');
  }else if(mode==='Slingshot'){
    slingshot(poses,cut,out,piece);
    capsule(mode,poses,piece);
  }else if(mode==='Domino'){
    domino(f,cut,out,piece);
  }else if(mode==='Confetti'){
    capsule(mode,poses,piece);
    confetti(f,rgb,poses,out,piece);
  }else if(mode==='Magnets'){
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
    const samples=ts.map(t=>samplePose(poses,t));
    const wide=Math.min(w*.32,Math.max(64,h*1.13));
    for(let i=0;i<10;i++){
      const side=i/4.5-1;
      const frames=ts.map((t,j)=>{
        const [,x,y,width,height,angle]=samples[j];
        const k=out?clamp01(t/.26)*clamp01((1-t)/.21):clamp01(t/.19)*clamp01((.63-t)/.3);
        const dx=side*(w-wide)/2*width/w, phase=4.85*side-17*t;
        const bend=(out?22:27)*k*Math.sin(phase);
        const sweep=out?-w*.52*clamp01((t-.26)/.74):0;
        const cy=y+dx*angle+bend;
        // Align each section with the moving crest so the wave stays smooth.
        const slope=angle+4.85*(out?22:27)*k*Math.cos(phase)/((w-wide)*.5);
        return [x+dx+sweep,Math.max(1+height*.46,cy),
          width/w,height/h,.66*Math.atan(slope),k];
      });
      piece('wave',wide,h*.95,ts,frames);
    }
  }else if(mode==='Ricochet'){
    // A short afterimage follows the ricochet without moving the actual sensor.
    const ts=poses.map(p=>p[0]);
    {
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
      const trail=ts.map(t=>samplePose(poses,Math.max(0,t-i*.019)));
      part('trail',d,d,d/2,[
        ['position.x',trail.map(p=>p[1]),ts],
        ['position.y',trail.map(p=>p[2]),ts],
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
        return [x+dx,Math.max(1+height*.46,py),width/w,height/h,a,k*.9];
      });
      piece('taffy',w*.29,h*.91,ts,frames);
    }
  }else liquid(mode,f,cut,out,part);
  if(!interrupted && (mode==='Ricochet'||mode==='Taffy'||mode==='Water Balloon'))capsule(mode,poses,piece);
  // Leave the stationary black core in front of the animated glass.
  if(mode==='Ricochet'||mode==='Taffy')o.root.insertSubview_atIndex_(tray,0);
  else o.root.insertSubview_atIndex_(tray,1);
}
function clearAccents(o){
  if(o && o.accents){detach(o.accents);o.accents=null;}
}

function playMotion(o,card,content,f,cut,mode,rgb,out=false,current=null){
  const w=f[2], h=f[3], cx=f[0]+w/2, cy=f[1]+h/2;
  const duration=out?departTime:popTime;
  const poses=posesFor(mode,f,cut,out,current), ts=poses.map(p=>p[0]);
  // A swipe before the handoff retracts only what is currently visible,
  // including any airborne lens. Never start a new burst on interruption.
  const early=out && current && (current[6]<.8 || current[3]<w*.69 || current[7]>0);
  clearAccents(o);
  if(early){
    const end=poses[poses.length-1];
    for(const p of poses){
      const q=clamp01(p[0]/.42);
      for(let i=1;i<p.length;i++)p[i]=mix(current[i],end[i],q);
    }
  }
  if(!early || current[7]>0){
    try{accents(o,mode,f,cut,rgb,out,poses,early);}
    catch(_){
      clearAccents(o);
      // Keep the card visible if a companion view is unavailable.
      for(const p of poses){
        if(p[7]){p[6]+=p[7];p[7]=0;}
        if(!early)p[6]=out?1-ease(p[0]):1;
      }
    }
  }
  const track=(path,fn)=>[path,poses.map(fn),ts];
  const tracks=[
    track('position.x',p=>p[1]),track('position.y',p=>p[2]),
    track('transform.scale.x',p=>p[3]/w),track('transform.scale.y',p=>p[4]/h),
    track('transform.rotation.z',p=>p[5]),track('opacity',p=>p[6])
  ];
  const edge=Number(card.layer().cornerRadius());
  tracks.push(track('cornerRadius',p=>mix(h/2,edge,clamp01((p[3]/w-.48)/.52))));
  keys(card,out?'depart':'island',duration,tracks);
  if(o.fade && lenses[mode]){
    // Leave the black feather at the camera while the colored pill is loose.
    keys(o.fade,'feather',duration,[['opacity',out?[1,0,0]:[0,0,1],out?[0,.13,1]:[0,.49,1]]]);
  }
  if(out){card.layer().setOpacity_(0);return;}
  if(content){
    const [from,to]=readsAt[mode];
    const letters=[['opacity',[0,0,1,1],[0,from,to,1]]];
    // Let the icon and labels follow the shell with less distortion.
    letters.push(
      track('transform.translation.x',p=>p[1]-cx),
      track('transform.translation.y',p=>(p[2]-cy)*.8),
      track('transform.scale.x',p=>Math.min(1.014,p[3]/w)),
      track('transform.scale.y',p=>1+.34*(p[4]/h-1)),
      track('transform.rotation.z',p=>p[5]*.72));
    keys(content,'reveal',duration,letters);
  }
  return {poses,shade:iris(card,f,duration,[1,1,.52,0,0],[0,.025,.068,.155,1])};
}
function startMotion(item,frame){
  const {cut,root,mode,rgb,shell}=item;
  const start=playMotion(fx,shell,root,frame,cut,mode,rgb);
  item.poses=start.poses;item.iris=start.shade;item.openedAt=Date.now();
}
function finishMotion(item){
  const {cut,token,win,shell,mode,root}=item;
  const age=item.poses?clamp01((Date.now()-item.openedAt)/(popTime*1000)):1;
  const current=age<1?samplePose(item.poses,age):null;
  if(current)current[0]=0;
  endEntrance(item);
  const o=fx;
  if(!sameIsland(win,cut) || !o || o.owner!==token)return;
  const frame=shell.frame();
  if(!rect(frame))return;
  try{
    // Only blank glass travels beyond viewDidDisappear.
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
function location(item,b,screen){
  const {win,platter}=item;
  const f=platter.convertRect_toView_(b,win);
  if(!rect(f)||!rect(screen)||f[2]<145||f[3]<30||f[2]>screen[2]+4||f[3]>screen[3]*.85||
      f[1]<-1||f[1]>screen[3]*.46||Math.abs(f[0]+f[2]/2-screen[2]/2)>40)return null;
  return f;
}
function endEntrance(item){
  if(item.poses){
    item.poses=null;
    if(fx && fx.owner===item.token)clearAccents(fx);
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
    detach(item.shell);
  }
  for(const k of ['leave','replaced','reveal'])unkey(item.root,k);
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
  const bright=Number(read(read(item.look,'traitCollection'),'userInterfaceStyle'))===1;
  item.radius=Math.min(frame[3]/2,44);
  const skin=item.shell=pane(frame,item.rgb,item.radius,bright);
  const o=stage(item.win,item.token,true);
  if(!o)throw Error('missing mount');
  o.root.addSubview_(skin);
  updateFade(o,skin,item.cut);
  core(o.root,item.cut);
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
function target(item,b,screen){
  const {cut}=item, width=screen[2];
  if(b[2]<=cut[2]||b[2]>width+4||b[2]<width*.65)return null;
  const f=location(item,b,screen);
  const bottom=cut[1]+cut[3];
  const placed=f && Math.abs(f[2]-b[2])<2 && f[1]>=bottom-2 && f[1]<bottom+48;
  const left=(width-b[2])/2, y=placed?f[1]:bottom+8;
  const parts=action(()=>compactParts(item));
  if(parts){
    const h=item.expandedHeight || action(()=>parts.body.v.sizeThatFits_([messageWidth(b[2]),screen[3]])[1]);
    const rows=Number.isFinite(h) && h>0 && h<screen[3]*.8 && compactRows(left,b[2],cut,h,parts.rtl,parts.header);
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
  const screen=read(win,'bounds');
  if(!sameIsland(win,item.cut,screen)){forget(item);return;}
  const next=target(item,b,screen);
  if(!next){forget(item);return;}
  try{positionCompact(item);}catch(_){forget(item);return;}
  // Freeze model dimensions until the last anchored keyframe.
  if(item.iris)return;
  const current=shell.frame();
  if(!current || next.some((n,i)=>Math.abs(n-current[i])>.5)){
    shell.setFrame_(next);
    if(fx && fx.owner===item.token)updateFade(fx);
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
  if(record(vc)||waiting(vc))return show(vc,true);
  if(pending.length>=3)finish(pending[0]);
  const ticket={}, start=Date.now();
  pending.push({vc,ticket,until:start+270});
  try{show(vc,true);}finally{
    // Only an unfinished first layout needs a timeout. Keep the original deadline.
    if(pending.some(p=>p.ticket===ticket)){
      after(Math.max(0,start+360-Date.now())/1000,()=>finish(pending.find(p=>p.ticket===ticket)));
    }
  }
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
  const screen=read(win,'bounds'), cut=island(win,screen);
  if(!cut){finish(p);return;}
  const choice=animation();
  const animateNow=early && (!p || Date.now()<=p.until);
  if(animateNow && p && !p.held){
    keys(root,'hold',.32,[['opacity',[0,0,1],[0,.88,1]]]);
    p.held=root;
  }
  const look=child(root,v=>instance(v,'NCNotificationShortLookView'));
  if(!look||look.isHidden())return;
  const platter=child(look,v=>instance(v,'NCPlatterView')) || look;
  const b=platter.bounds();
  if(!rect(b)||b[2]<145||b[3]<30)return;
  for(const older of records.slice())if(same(older.look,look))forget(older);
  const item={vc,root,win,look,platter,id,requestKey,choice,cut,hidden:[],edges:[],token:{}};
  const frame=target(item,b,screen);
  if(!frame){
    // Wait for a real layout, then leave unsupported layouts to UIKit.
    if(!animateNow)finish(p);
    return;
  }
  // A cancelled swipe must not take another turn in the shuffle.
  const mode=choice==='Random' && previous?previous.mode:chooseEffect(choice,liveRotation);
  item.mode=mode;
  item.custom=motionNames.includes(mode);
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
    if(animateNow){
      if(item.custom)startMotion(item,frame);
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
    }
    if(mode==='Glass Pill')prepare(item,frame,item.radius,item.rgb);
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
  if(rect(shown)){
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
    const f=batch && shell.frame();
    const glass=f && batch.pieces && Math.abs(batch.w-f[2])<=2 && Math.abs(batch.h-f[3])<=2;
    if(!fx || fx.owner!==token || !sameIsland(win,item.cut))return;
    if(glass){
      o=stage(win,token);
      if(!o)return;
      o.root.setFrame_(f);
      if(!scatter(o.root,batch))throw Error('incomplete fracture');
      const [x,y,w,h]=item.cut;
      core(o.root,[x-f[0],y-f[1],w,h]);
    }else{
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
  const cut=host && island(host);
  if(!cut)return;
  const o=stage(host,null);
  if(!o)return;
  try{
    const choice=animation(), mode=chooseEffect(choice,previewRotation);
    const sample=colors[cursor], rgb=sample.slice(2);
    o.choice=choice;
    const custom=motionNames.includes(mode);
    const width=host.bounds()[2], w=Math.min(width-24,420);
    const body=[(width-w)/2,cut[1]+cut[3]+10,w,74];
    const rtl=Number(read(host,'effectiveUserInterfaceLayoutDirection'))===1;
    const rows=compactRows(body[0],w,cut,0,rtl);
    const frame=rows?[body[0],cut[1],w,rows.height]:bubbleFrame(cut,body);
    const radius=Math.min(44,frame[3]/2);
    const card=pane(frame,rgb,radius);
    card.setOverrideUserInterfaceStyle_(2);
    const lines=box(rows?frame:body);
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
    updateFade(o,card,cut);
    core(o.root,cut);
    o.root.addSubview_(lines);
    if(custom){
      playMotion(o,card,lines,frame,cut,mode,rgb);
      after(popTime+.02,()=>{if(fx===o)clearAccents(o);});
    }else openIsland(card,frame,cut,lines);
    if(mode==='Glass Pill')prepare(o,frame,radius,rgb);
    previewWindow.w.setHidden_(false);cursor=(cursor+1)%colors.length;
    after(2.35,()=>{
      if(fx!==o||!enabled)return;
      try{
        if(asleep()){disposeFx(o);return;}
        if(!sameIsland(host,cut)){disposeFx(o);return;}
        if(custom){
          keys(lines,'letters',departTime,[['opacity',[1,0,0],[0,.125,1]]]);
          lines.layer().setOpacity_(0);
          playMotion(o,card,null,frame,cut,mode,rgb,true);
          after(departTime+.02,()=>disposeFx(o));
        }else if(mode==='Glass Pill' && o.batch && o.batch.pieces){
          const tray=box(frame);o.root.insertSubview_atIndex_(tray,0);
          if(!scatter(tray,o.batch)){disposeFx(o);return;}
          detach(lines);detach(card);after(1.72,()=>disposeFx(o));
        }else{
          keys(lines,'letters',closeTime,[['opacity',[1,0,0],[0,.23,1]]]);
          lines.layer().setOpacity_(0);
          retract(card,frame,cut);
          after(closeTime+.02,()=>disposeFx(o));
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
  if(!records.length)return;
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
    const choice=animation();
    if(fx && fx.preview && fx.choice!==choice)disposeFx();
    if(fx && fx.card)updateFade(fx);
    for(const item of records.slice()){
      if(item.leaving||item.superseded)continue;
      if(pref('expand')===false && item.limit!=null){restoreLines(item,true);layout(item);}
      if(item.choice!==choice){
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
