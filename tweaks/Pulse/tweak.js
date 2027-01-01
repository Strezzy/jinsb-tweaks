// SPDX-License-Identifier: GPL-3.0-only
// Pulse 0.1.0 | experimental JinSB source
(() => {
  const V=cls("UIView"), tag=73148102;
  let last=new Map(), active=true, stop, warned=false;
  const enabled=k=>pref(k)==null || !!pref(k);
  function remove(v){
    const halo=v.viewWithTag_(tag);
    if(halo) halo.removeFromSuperview();
    v.layer().removeAnimationForKey_("pulse.hop");
  }
  function glow(v){
    if(v.viewWithTag_(tag)) return;
    const image=v.respondsToSelector_("iconImageView") && v.iconImageView();
    if(!image || !image.isDescendantOfView_(v)) return;
    const [x,y,w,h]=image.convertRect_toView_(image.bounds(),v);
    if(!(w>=28 && w<=110 && Math.abs(w-h)<3)) return;
    const snap=image.snapshotViewAfterScreenUpdates_(false);
    if(!snap) return;
    const pad=w*.105, size=w+pad*2;
    const halo=V.new();
    halo.setFrame_([x-pad,y-pad,size,size]);
    halo.setUserInteractionEnabled_(false);
    halo.setAccessibilityElementsHidden_(true);
    halo.setTag_(tag);
    halo.setClipsToBounds_(true);
    halo.layer().setCornerRadius_(size*.26);
    snap.setFrame_([0,0,size,size]);
    halo.addSubview_(snap);
    const blur=cls("UIVisualEffectView").alloc().initWithEffect_(cls("UIBlurEffect").effectWithStyle_(16));
    blur.setFrame_([0,0,size,size]);
    halo.addSubview_(blur);
    const a=cls("CAKeyframeAnimation").animationWithKeyPath_("opacity");
    const intensity=Math.max(.05,Math.min(.65,Number(pref("strength")||32)/100));
    halo.setAlpha_(intensity);
    a.setValues_([intensity*.58,intensity,intensity*.58]);
    a.setDuration_(3.2);
    a.setRepeatCount_(1e8);
    halo.layer().addAnimation_forKey_(a,"pulse.breathe");
    whenGone(halo,"removeFromSuperview",0);
    v.insertSubview_atIndex_(halo,0);
  }
  function hop(v){
    const a=cls("CAKeyframeAnimation").animationWithKeyPath_("transform.translation.y");
    a.setValues_([0,-3,-6,-7,-6,-3,0,-1.4,0]);
    a.setDuration_(.43);
    v.layer().addAnimation_forKey_(a,"pulse.hop");
  }
  function scan(){
    if(!active) return;
    const next=new Map();
    for(const v of views("SBIconView")){
      if(!v.window() || v.isHidden() || !v.respondsToSelector_("icon")) continue;
      const icon=v.icon();
      if(!icon || !icon.respondsToSelector_("badgeValue") || !icon.respondsToSelector_("applicationBundleID")) continue;
      const id=icon.applicationBundleID();
      if(!id) continue;
      const raw=icon.badgeValue(), n=raw==null?0:(typeof raw==="number"||typeof raw==="string"?Math.max(0,Number(raw)||0):0);
      const key=String(v.hash()), old=last.get(key);
      if(old && old.id!==id) remove(v);
      const same=old && old.id===id, raised=same && n>old.n;
      const only=!!pref("newOnly"), now=Date.now();
      const until=raised?now+3200:(same?old.until:0);
      const run=n>0 && (!only || now<until);
      const bounce=run && (raised || (!only && (!same || !old.n || now-old.time>=4500)));
      next.set(key,{v,id,n,until,run,time:bounce?now:(same?old.time:0)});
      if(run && enabled("glow")) glow(v);
      else if(!run && same && old.run) remove(v);
      if(enabled("bounce") && bounce) hop(v);
    }
    for(const [k,r] of last) if(!next.has(k) && r.n) remove(r.v);
    last=next;
    if(!last.size && !warned){warned=true;log("Pulse: no supported app icon views. Check JinSB and iOS compatibility.");}
  }
  function clear(){
    if(stop) stop();
    stop=null;
    for(const r of last.values()) remove(r.v);
    last.clear();
  }
  function tick(){
    try{scan();}catch(e){active=false;clear();log("Pulse paused: "+String(e));}
  }
  function start(){
    clear();
    if(active){stop=every(1.5,tick);tick();}
  }
  onSwitch(value=>{active=!!value;start();});
  onPrefs(start);
  start();
})();
