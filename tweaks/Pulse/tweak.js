// SPDX-License-Identifier: GPL-3.0-only
// Pulse 0.1.8 | JinSB source
(() => {
  const V=cls("UIView"), tag=73148102;
  let last=new Map(), active=true, stop, warned=false;
  const enabled=k=>pref(k)==null || !!pref(k);
  function remove(v){
    const halo=v.viewWithTag_(tag);
    if(halo) halo.removeFromSuperview();
    v.layer().removeAnimationForKey_("pulse.hop");
    if(pref("style")!=="Classic" && v.respondsToSelector_("iconImageView")){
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
    // Separate bounce transforms from the repeating pulse scale.
    const carrier=V.new();
    carrier.setFrame_([x-pad,y-pad,size,size]);
    carrier.setUserInteractionEnabled_(false);
    carrier.setAccessibilityElementsHidden_(true);
    halo.setFrame_([0,0,size,size]);
    halo.setUserInteractionEnabled_(false);
    halo.setAccessibilityElementsHidden_(true);
    carrier.setTag_(tag);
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
    carrier.addSubview_(halo);
    whenGone(carrier,"removeFromSuperview",0);
    v.insertSubview_atIndex_(carrier,0);
  }
  function hop(v){
    const factor=Math.min(200,Math.max(50,Number(pref("height"))||100))/100;
    if(pref("style")!=="Classic" && v.respondsToSelector_("iconImageView")){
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
          track("transform.translation.y",stretch.map((y,i)=>h*((1-y)/2-lift[i]*factor)))
        ]);
        group.setDuration_(.62);
        image.layer().addAnimation_forKey_(group,"pulse.rubber");
        const carrier=enabled("glow") && v.viewWithTag_(tag);
        if(carrier) carrier.layer().addAnimation_forKey_(group,"pulse.follow");
        return;
      }
    }
    const a=cls("CAKeyframeAnimation").animationWithKeyPath_("transform.translation.y");
    a.setValues_([0,-3,-6,-7,-6,-3,0,-1.4,0].map(y=>y*factor));
    a.setDuration_(.43);
    v.layer().addAnimation_forKey_(a,"pulse.hop");
  }
  function scan(){
    if(!active) return;
    const next=new Map(), owners=new Map(), iconClass=cls("SBIconView");
    let badgeViews=false;
    if(cls("SBIconBadgeView")){
      for(const b of views("SBIconBadgeView")){
        let a=b, visible=!!b.window();
        for(let i=0;a && i<7;i++,a=a.superview()){
          if(a.isHidden() || a.alpha()<.01) visible=false;
          if(a.isKindOfClass_(iconClass)){
            badgeViews=true;
            if(visible) owners.set(String(a.hash()),a);
            break;
          }
        }
      }
    }
    const only=!!pref("newOnly"), now=Date.now();
    const candidates=badgeViews && !only && last.size ? owners.values() : views("SBIconView");
    for(const v of candidates){
      if(!v.window() || v.isHidden() || !v.respondsToSelector_("icon")) continue;
      const icon=v.icon();
      if(!icon) { if(v.viewWithTag_(tag)) remove(v); continue; }
      const key=String(v.hash()), old=last.get(key);
      const id=(icon.respondsToSelector_("applicationBundleID") && icon.applicationBundleID()) || "icon-"+icon.hash();
      const raw=icon.respondsToSelector_("badgeValue")?icon.badgeValue():null;
      const count=typeof raw==="number" || typeof raw==="string"?Number(raw):0;
      const value=Number.isFinite(count) && count>0?count:0;
      const n=badgeViews?(owners.has(key)?value||1:0):value;
      if(old ? old.id!==id : v.viewWithTag_(tag)) remove(v);
      const same=old && old.id===id, raised=same && n>old.n;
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
    if(!badgeViews && !last.size && !warned){warned=true;log("Pulse: no supported app icon views. Check JinSB and iOS compatibility.");}
  }
  function clear(){
    if(stop) stop();
    stop=null;
    for(const r of last.values()) if(r.run) remove(r.v);
    last.clear();
  }
  function tick(){
    // Avoid competing with page animations during touch tracking.
    try{
      const loop=cls("NSRunLoop");
      if(loop && loop.currentRunLoop().currentMode()==="UITrackingRunLoopMode") return;
    }catch(_){}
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
