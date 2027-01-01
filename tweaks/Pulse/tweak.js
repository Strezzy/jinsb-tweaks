// SPDX-License-Identifier: GPL-3.0-only
// Pulse 0.1.5 | experimental JinSB source
(() => {
  const V=cls("UIView"), tag=73148102;
  let last=new Map(), active=true, stop, warned=false;
  const enabled=k=>pref(k)==null || !!pref(k);
  function remove(v){
    const halo=v.viewWithTag_(tag);
    if(halo) halo.removeFromSuperview();
    v.layer().removeAnimationForKey_("pulse.hop");
    if(pref("style")==="Rubber" && v.respondsToSelector_("iconImageView")){
      const image=v.iconImageView();
      if(image) image.layer().removeAnimationForKey_("pulse.rubber");
    }
  }
  // Rounded-square alpha mask. The outermost pixels are fully transparent.
  let feather;
  function glow(v,id){
    if(v.viewWithTag_(tag)) return;
    const image=v.respondsToSelector_("iconImageView") && v.iconImageView();
    if(!image || !image.isDescendantOfView_(v)) return;
    const [x,y,w,h]=image.convertRect_toView_(image.bounds(),v);
    if(!(w>=28 && w<=110 && Math.abs(w-h)<3)) return;
    const pad=w/6, size=w+pad*2;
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
    const colors=[
      [/mobilephone|mobilesms|whatsapp|facetime|cashapp/i,[.17,1,.32]],
      [/preferences/i,[.85,.89,1]],
      [/instagram/i,[1,.19,.52]],
      [/discord/i,[.45,.49,1]],
      [/doordash|youtube|mobilemusic/i,[1,.2,.08]],
      [/proton/i,[.61,.37,1]],
      [/facebook|messenger|telegram|mobilemail|signal/i,[.1,.52,1]],
      [/snapchat/i,[1,.9,.05]]
    ];
    const match=colors.find(entry=>entry[0].test(id));
    const rgb=match?match[1]:[.88,.93,1];
    halo.setBackgroundColor_(cls("UIColor").colorWithRed_green_blue_alpha_(rgb[0],rgb[1],rgb[2],1));
    const intensity=Math.max(.05,Math.min(.65,Number(pref("strength")||32)/100));
    const times=[0,.06,.14,.23,.32,.40,.46,.52,.60,.69,.78,.86,.92,1];
    const envelope=[0,.045,.21,.50,.79,.955,1,.955,.79,.50,.21,.045,0,0];
    function pulseTrack(path,values){
      const track=cls("CAKeyframeAnimation").animationWithKeyPath_(path);
      track.setValues_(values);
      track.setKeyTimes_(times);
      track.setDuration_(3.2);
      return track;
    }
    const group=cls("CAAnimationGroup").animation();
    group.setAnimations_([
      pulseTrack("opacity",envelope.map(x=>x*intensity)),
      pulseTrack("transform.scale",envelope.map(x=>.84+.16*x))
    ]);
    group.setDuration_(3.2);
    group.setRepeatCount_(1e8);
    halo.setAlpha_(0);
    halo.layer().addAnimation_forKey_(group,"pulse.breathe");
    whenGone(halo,"removeFromSuperview",0);
    v.insertSubview_atIndex_(halo,0);
  }
  function hop(v){
    if(pref("style")==="Rubber" && v.respondsToSelector_("iconImageView")){
      const image=v.iconImageView();
      const h=image && image.bounds()[3];
      if(h>=28 && h<=110){
        const times=[0,.10,.18,.27,.36,.44,.53,.59,.66,.72,.79,.86,.93,1];
        const stretch=[1,.92,1.12,1.05,1,1.03,1.10,1,.84,.96,1.05,1,.97,1];
        const lift=[0,0,.09,.155,.18,.164,.10,0,0,.012,.045,.025,0,0];
        function track(path,values){
          const a=cls("CAKeyframeAnimation").animationWithKeyPath_(path);
          a.setValues_(values);
          a.setKeyTimes_(times);
          a.setDuration_(.62);
          return a;
        }
        // Keep the bottom edge planted through compression.
        const group=cls("CAAnimationGroup").animation();
        group.setAnimations_([
          track("transform.scale.y",stretch),
          track("transform.scale.x",stretch.map(y=>1/y)),
          track("transform.translation.y",stretch.map((y,i)=>h*((1-y)/2-lift[i])))
        ]);
        group.setDuration_(.62);
        image.layer().addAnimation_forKey_(group,"pulse.rubber");
        return;
      }
    }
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
      if(run && enabled("glow")) glow(v,id);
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
