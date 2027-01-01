// SPDX-License-Identifier: GPL-3.0-only
// Pulse 0.1.2 | experimental JinSB source
(() => {
  const V=cls("UIView"), tag=73148102;
  let last=new Map(), active=true, stop, warned=false;
  const enabled=k=>pref(k)==null || !!pref(k);
  function remove(v){
    const halo=v.viewWithTag_(tag);
    if(halo) halo.removeFromSuperview();
    v.layer().removeAnimationForKey_("pulse.hop");
  }
  // Rounded-square alpha mask. The outermost pixels are fully transparent.
  let feather;
  function glow(v){
    if(v.viewWithTag_(tag)) return;
    const image=v.respondsToSelector_("iconImageView") && v.iconImageView();
    if(!image || !image.isDescendantOfView_(v)) return;
    const [x,y,w,h]=image.convertRect_toView_(image.bounds(),v);
    if(!(w>=28 && w<=110 && Math.abs(w-h)<3)) return;
    const snap=image.snapshotViewAfterScreenUpdates_(false);
    if(!snap) return;
    const pad=w*.3, size=w+pad*2;
    const halo=V.new();
    halo.setFrame_([x-pad,y-pad,size,size]);
    halo.setUserInteractionEnabled_(false);
    halo.setAccessibilityElementsHidden_(true);
    halo.setTag_(tag);
    if(!feather){
      const bytes=cls("NSData").alloc().initWithBase64EncodedString_options_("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",0);
      feather=cls("UIImage").imageWithData_(bytes);
    }
    if(!feather) return;
    const mask=cls("UIImageView").alloc().initWithImage_(feather);
    mask.setFrame_([0,0,size,size]);
    halo.setMaskView_(mask);
    snap.setFrame_([0,0,size,size]);
    halo.addSubview_(snap);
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
    const next=new Map(), owners=new Set();
    let badgeViews=false;
    if(cls("SBIconBadgeView")){
      for(const b of views("SBIconBadgeView")){
        let a=b, visible=!!b.window();
        for(let i=0;a && i<7;i++,a=a.superview()){
          if(a.isHidden() || a.alpha()<.01) visible=false;
          if(a.isKindOfClass_(cls("SBIconView"))){
            badgeViews=true;
            if(visible) owners.add(String(a.hash()));
            break;
          }
        }
      }
    }
    for(const v of views("SBIconView")){
      if(!v.window() || v.isHidden() || !v.respondsToSelector_("icon")) continue;
      const icon=v.icon();
      if(!icon) { if(v.viewWithTag_(tag)) remove(v); continue; }
      const key=String(v.hash()), old=last.get(key);
      const id=(icon.respondsToSelector_("applicationBundleID") && icon.applicationBundleID()) || "icon-"+icon.hash();
      const raw=icon.respondsToSelector_("badgeValue")?icon.badgeValue():null;
      const count=typeof raw==="number" || typeof raw==="string"?Number(raw):0;
      const value=Number.isFinite(count) && count>0?count:0;
      const n=badgeViews?(owners.has(key)?value||1:0):value;
      if(!old || old.id!==id || (!n && v.viewWithTag_(tag))) remove(v);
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
