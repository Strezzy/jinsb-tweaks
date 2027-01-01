// SPDX-License-Identifier: GPL-3.0-only
// Drift 0.1.11 · Strezzy
(() => {
  const rnd = Math.random, V = cls("UIView"), C = cls("UIColor");
  const styles = {
    Snow: ["snowflake", [0.90,0.96,1], 9, 51, 11],
    Leaves: ["leaf.fill", [1,0.53,0.14], 12, 42, 25],
    "Cherry blossoms": ["✿", [1,0.65,0.81], 15, 34, 32],
    Embers: ["", [1,0.35,0.08], 4, 65, 16],
    Fireflies: ["", [1,0.96,0.35], 5, 23, 42]
  };
  let enabled = true, generation = 0, host, root, signature, deposits = [], failed = false;
  const clamp = (key, min, max, fallback) => {
    const v = pref(key);
    return v == null || !isFinite(+v) ? fallback : Math.max(min, Math.min(max, +v));
  };
  function drop(v) {
    try { v.removeFromSuperview(); } catch (_) {}
  }
  // Freeze only our own containers. The icon and folder clocks stay untouched.
  let frozen=[], paused=false, cachePending=null, epoch=0;
  function covered(){
    try{
      const app=cls("UIApplication").sharedApplication();
      if(app && app.respondsToSelector_("_accessibilityFrontMostApplication")){
        const front=app._accessibilityFrontMostApplication();
        if(front && (!front.respondsToSelector_("bundleIdentifier") ||
           front.bundleIdentifier()!=="com.apple.springboard")) return true;
      }
    }catch(_){}
    try{
      if(root){
        const win=root.window();
        return !win || root.isHidden() || root.alpha()<0.01 ||
               win.isHidden() || win.alpha()<0.01;
      }
    }catch(_){}
    return false;
  }
  function syncVisibility(){
    if(!enabled || failed) return;
    const hide=!!covered();
    if(hide===paused) return;
    try{
      const now=Number(cls("NSProcessInfo").processInfo().systemUptime());
      if(!Number.isFinite(now)) return;
      if(hide){
        for(const v of host?[host,...deposits]:[]){
          try{
            const layer=v.layer(), parent=layer.superlayer();
            const start=Number(parent.convertTime_fromLayer_(now,null));
            const begin=Number(layer.beginTime());
            if(!Number.isFinite(start-begin)) continue;
            layer.setSpeed_(0);
            try{layer.setTimeOffset_(start-begin);}
            catch(e){layer.setSpeed_(1);continue;}
            frozen.push({layer,parent,start,begin});
          }catch(_){}
        }
        paused=true; ++epoch;
      }else{
        for(const {layer,parent,start,begin} of frozen){
          try{
            const end=Number(parent.convertTime_fromLayer_(now,null));
            if(Number.isFinite(end)) layer.setBeginTime_(begin+end-start);
          }catch(_){}
          try{layer.setTimeOffset_(0);}catch(_){}
          try{layer.setSpeed_(1);}catch(_){}
        }
        frozen=[]; paused=false;
        if(cachePending){const f=cachePending;cachePending=null;f();}
        if(!host) refresh();
      }
    }catch(_){}
  }
  function reset() {
    frozen=[]; paused=false; cachePending=null;
    deposits.forEach(drop);
    deposits = [];
    if (host) drop(host);
    host = root = signature = null;
  }
  function mount(parent, frame, back) {
    const v = V.new();
    v.setFrame_(frame);
    v.setUserInteractionEnabled_(false);
    v.setAccessibilityElementsHidden_(true);
    v.setClipsToBounds_(true);
    whenGone(v, "removeFromSuperview", 0);
    if (back) parent.insertSubview_atIndex_(v, 0);
    else parent.addSubview_(v);
    return v;
  }
  const KF=cls("CAKeyframeAnimation"), Value=cls("NSValue");
  function animate(v, key, values, seconds, phase, times) {
    // Keep both endpoints of every constant interval, including wraparound holds.
    if (values.length >= 30) {
      const v=[], t=[], end=values.length-1;
      for(let i=0;i<=end;i++){
        if(i && i<end && values[i]===values[i-1] && values[i]===values[i+1]) continue;
        v.push(values[i]); t.push(times ? times[i] : i/end);
      }
      if(v.length<values.length){ values=v; times=t; }
    }
    const a = KF.animationWithKeyPath_(key);
    a.setValues_(values);
    if (times) a.setKeyTimes_(times);
    a.setDuration_(seconds);
    a.setRepeatCount_(1e8);
    a.setTimeOffset_(seconds * phase);
    v.layer().addAnimation_forKey_(a, "drift." + key);
  }
  const point = (x,y) => Value.valueWithCGPoint_([x,y]);
  function build(w,h,mode) {
    const kind = pref("effect") || "Snow", style = styles[kind] || styles.Snow;
    const [glyph,rgb,base,velocity,spread] = style;
    const n = Math.round(clamp("count",8,48,24));
    const speed = clamp("speed",40,200,100)/100;
    const sway = spread * clamp("sway",0,200,100)/100;
    const tint = C.colorWithRed_green_blue_alpha_(rgb[0],rgb[1],rgb[2],1);
    const image = glyph && glyph !== "✿" ? cls("UIImage").systemImageNamed_(glyph) : null;
    function particle(parent,d,detail) {
      let v;
      if (detail && image) {
        v = cls("UIImageView").new();
        v.setImage_(image);
        v.setTintColor_(tint);
      } else if (glyph === "✿") {
        v = cls("UILabel").new();
        v.setFont_(cls("UIFont").systemFontOfSize_(d*0.78));
        v.setTextAlignment_(1);
        v.setTextColor_(tint);
        v.setText_(glyph);
      } else {
        v = V.new();
        v.setBackgroundColor_(tint);
        v.layer().setCornerRadius_(d/2);
      }
      v.setUserInteractionEnabled_(false);
      v.setFrame_([0,-2*d,d,d]);
      parent.addSubview_(v);
      return v;
    }
    for (let i=0; i<n; ++i) {
      const z = 0.55 + rnd()*0.65, phase = rnd();
      const detail = kind !== "Snow" || i%3 === 0;
      const d = base*z*(detail ? 1 : 0.37);
      const v = particle(host,d,detail);
      v.setAlpha_(0.65*z);
      const x = (i+rnd())*w/n, path = [];
      for (let j=0; j<=12; ++j) {
        let t = j/12;
        if (!glyph && mode !== "Collect on icons") t = 1-t;
        path.push(point(x+sway*Math.sin(j*0.91+phase*6.28), (h+2*d)*t-d));
      }
      const duration = (h+2*d)/(velocity*z*speed);
      animate(v,"position",path,duration,phase);
      if (kind === "Leaves" || glyph === "✿")
        animate(v,"transform.rotation.z",[-0.7,0.2,0.95,0.2,-0.7],4/z,phase);
      if (!glyph) animate(v,"opacity",[0.15,0.95,0.15],2/z,phase);
    }
    if (mode !== "Collect on icons") return;
    // Icon-local landing loops stay attached during paging. No global hit testing.
    try {
      const fade = clamp("fade",1,20,10);
      const density = clamp("collection",0,100,85);
      if (!density) return;
      const melt = kind === "Snow" && (pref("melt") == null || !!pref("melt"));
      const depthSetting=clamp("powderDepth",50,125,75);
      let streams = 0;
      // Keep the water layer local to the moving icon wherever clipping permits.
      function waterLayer(icon,width) {
        let parent = icon, x = 0, y = 0;
        for (let i=0; i<4 && parent.clipsToBounds(); i++) {
          const frame = parent.frame(), next = parent.superview();
          if (!next || !frame || !isFinite(frame[0]+frame[1])) return null;
          const bounds = parent.bounds();
          x += frame[0]-bounds[0]; y += frame[1]-bounds[1];
          parent = next;
        }
        const layer = mount(parent,[x,y-8,width,h+24],false);
        deposits.push(layer);
        return layer;
      }
      // Dock views can live outside the folder hierarchy. Reserve space for them.
      const docks = [];
      for (const name of ["SBDockIconListView","SBDockView","SBFloatingDockView","SBFloatingDockIconListView"]) {
        try { for (const dock of views(name)) if (dock.window()) docks.push(dock); }
        catch (_) { /* Optional on different OS builds. */ }
      }
      const dockIcons = [], pageIcons = [];
      const limit = Math.round(clamp("iconLimit",20,40,20));
      for (const icon of views("SBIconImageView")) {
        if (!icon.window()) continue;
        const inDock = docks.some(d => icon.isDescendantOfView_(d));
        if (inDock && pref("dock") === false) continue;
        const list = inDock ? dockIcons : pageIcons;
        if (list.length >= (inDock ? 6 : limit)) continue;
        if (!inDock && !icon.isDescendantOfView_(root)) continue;
        const width = icon.bounds()[2];
        if (width >= 30 && width <= 110) list.push({icon,width});
      }
      // Use one wrapper type only so nested views never double the snow.
      const widgets = [];
      if (pref("widgets") !== false) {
        for (const name of ["SBHWidgetWrapperView","SBHWidgetView","SBWidgetIconView"]) {
          try {
            for (const icon of views(name)) {
              if (!icon.window() || !icon.isDescendantOfView_(root)) continue;
              const b = icon.bounds(), width = b[2];
              if (width < 115 || width > w || b[3] < 90) continue;
              widgets.push({icon,width,widget:true});
              if (widgets.length === 3) break;
            }
          } catch (_) { /* Unsupported widget view. */ }
          if (widgets.length) break;
        }
      }
      function shoulder(width,widget) {
        return widget ? Math.min(28,width*0.18) : width*0.235;
      }
      function rim(width,widget,x) {
        const r = shoulder(width,widget);
        const dx = Math.max(0,r-Math.min(x,width-x));
        return r-Math.sqrt(Math.max(0,r*r-dx*dx));
      }
      // Only the one-shot powder growth belongs in the raster cache.
      const settled = [];
      let lastGrowth = 0;
      function powder(strip,width,widget) {
        const bank = V.new();
        bank.setFrame_([0,0,width,20]);
        bank.setUserInteractionEnabled_(false);
        strip.addSubview_(bank);
        settled.push(bank);
        const depth = (1.4+4.3*density/100)*depthSetting/100*Math.min(1,width/50);
        const radius = shoulder(width,widget);
        // Measure the curve at each grain center. Keep the diameter independent
        // of horizontal spacing so even the last grain is a circle.
        const inset = radius*(0.32+0.08*rnd());
        const span = width-2*inset;
        const count = Math.min(widget?64:28,Math.max(16,Math.ceil(span/(depth*0.53))));
        const split = Math.floor(count*(0.36+0.28*rnd()));
        const duration = clamp("buildSeconds",2,20,6)*(0.83+0.28*rnd());
        const white = C.whiteColor(), ice = C.colorWithRed_green_blue_alpha_(0.91,0.96,1,0.83);
        const wind = rnd()*6.28;
        for (let i=0;i<count;i++) {
          const u = (i+0.5+0.23*(rnd()-0.5))/count;
          const x = inset+span*(u-0.052*Math.sin(2*Math.PI*u));
          const edge = Math.min(1,Math.min(x,width-x)/radius);
          const crest = 0.94+0.14*Math.sin(wind+i*0.83)+0.27*(rnd()-0.5);
          const size = Math.min(2*Math.min(x,width-x)-1,
            depth*crest*(0.36+0.64*edge)*(i===split?0.45:1));
          const y = 8+rim(width,widget,x)-size*(0.60+0.18*rnd());
          const grain = V.new();
          grain.setFrame_([x-size/2,y,size,size]);
          grain.setBackgroundColor_(edge<0.65 || rnd()<0.15 ? ice : white);
          const layer = grain.layer();
          layer.setCornerRadius_(size/2);
          const a = KF.animationWithKeyPath_("transform.scale");
          // Start in separate patches, then fill toward the corners.
          const delay = Math.floor(4*rnd()+2*(1-edge));
          a.setValues_([...Array(delay+1).fill(0.001),0.18,0.42,0.66,0.84,0.94,1]);
          const growth = duration*(0.65+0.35*rnd());
          lastGrowth = Math.max(lastGrowth,growth);
          a.setDuration_(growth);
          bank.addSubview_(grain);
          layer.addAnimation_forKey_(a,"drift.powder.grow");
        }
      }
      let budget = 120;
      const targets = widgets.concat(dockIcons,pageIcons.slice(0,limit));
      let remaining = targets.length;
      for (const {icon,width,widget} of targets) {
        if (budget <= 0) break;
        // Allow the visible crest to straddle the edge when the parent permits.
        const strip = mount(icon,[0,-8,width,20],false);
        deposits.push(strip);
        if (kind === "Snow") powder(strip,width,widget);
        const rich = kind === "Snow" || kind === "Cherry blossoms";
        const wanted = 1+Math.round(density/100*((rich ? 7 : 4)+(widget ? 4 : 0))+rnd()*0.7);
        const amount = Math.min(Math.ceil(budget/remaining--),wanted);
        budget -= amount;
        for (let k=0;k<amount;k++) {
          const snow = kind === "Snow";
          const d = snow ? 0.9+1.6*rnd() : Math.min(10,base)*(0.67+0.33*rnd());
          const v = particle(strip,d,!snow);
          const period = fade*(rich ? 1.9+0.65*rnd() : 1.5+0.55*rnd());
          const phase = melt && !widget && k===0 ? rnd()*0.065 : rnd(), path = [], alpha = [];
          const lane = (k+rnd())/amount;
          const drip = melt && !widget && k===0 && streams<14;
          const water = [], visibility = [], stretch = [];
          // Each independently phased loop visits three different parts of the rim.
          for (let pass=0;pass<3;pass++) {
            const margin = widget ? Math.min(0.14,22/width) : 0.12;
            const u = drip ? (pass===1 ? 0.87 : 0.13)+(rnd()-0.5)*0.05 : margin+(1-2*margin)*((lane+pass*0.33+0.19*rnd())%1);
            const x = width*u, edge = widget ? 0 : Math.max(0,Math.abs(u-0.5)-0.26);
            const y = snow ? Math.max(1.4,8+rim(width,widget,x)-((1.4+4.3*density/100)*depthSetting/100)*Math.min(1,width/50)*(0.28+0.24*rnd())*Math.min(1,Math.min(x,width-x)/shoulder(width,widget))) : 8+width*edge*edge*2.5+d*(0.04+0.32*rnd());
            const rest = point(x,y);
            const peak = 0.68+0.32*rnd();
            const arrival = point(x+(rnd()-0.5)*8,-d);
            path.push(arrival,...Array(11).fill(rest));
            const opacity = rich ? [0,1,1,1,1,1,1,0.98,0.86,0.52,0.18,0] :
              [0,1,1,1,1,0.86,0.62,0.35,0.1,0,0,0];
            alpha.push(...opacity.map(a=>a*peak));
            if (drip) {
              const bottom = 8+width, dx = (rnd()-0.5)*5;
              water.push(rest,rest,rest,rest,rest,rest,rest,
                point(x+dx,y+width*0.28),point(x+dx,bottom-3),
                point(x+dx,bottom+3),point(x+dx,bottom+h*0.22),point(x+dx,bottom+h));
              visibility.push(0,0,0,0,0,0,0.86,0.95,1,1,0.88,0);
              stretch.push(1,1,1,1,1,1,1.1,1.45,1.1,1.8,1.32,1);
            }
          }
          if (drip) {
            let holder;
            try {
              holder = waterLayer(icon,width);
              if (holder) {
                const bead = particle(holder,3.8,false);
                bead.setBackgroundColor_(C.colorWithRed_green_blue_alpha_(0.47,0.84,1,0.94));
                const glint = V.new();
                glint.setFrame_([0.7,0.6,1.6,1.6]);
                glint.setBackgroundColor_(C.whiteColor());
                glint.layer().setCornerRadius_(0.8);
                bead.addSubview_(glint);
                const times = [];
                for (let i=0;i<3;i++) {
                  const detachment = (i*12+9)/35;
                  for (let step=0;step<10;step++) times.push((i*12+step)/35);
                  const fall = Math.min(2/35,0.85/(period*3));
                  times.push(detachment+fall*0.46,detachment+fall);
                }
                if (times[35] < 1) {
                  times.push(1); water.push(water[35]); visibility.push(0); stretch.push(1);
                }
                animate(bead,"position",water,period*3,phase,times);
                animate(bead,"opacity",visibility,period*3,phase,times);
                animate(bead,"transform.scale.y",stretch,period*3,phase,times);
                for (let i=0;i<3;i++) alpha.splice(i*12+5,7,alpha[i*12+4]*0.7,0,0,0,0,0,0);
                streams++;
              }
            } catch (_) { if (holder) drop(holder); }
          }
          animate(v,"position",path,period*3,phase);
          animate(v,"opacity",alpha,period*3,phase);
        }
      }
      if (settled.length) {
        const owner = host, token = generation;
        try {
          const schedule=()=>{const mark=epoch; after(lastGrowth + 0.25, () => {
            if (!enabled || generation !== token || host !== owner) return;
            if(paused){cachePending=schedule;return;}
            if(mark!==epoch){schedule();return;}
            for (const bank of settled) {
              try {
                const layer = bank.layer(), scale = Number(bank.contentScaleFactor());
                if (!(scale >= 1 && scale <= 4)) continue;
                layer.setRasterizationScale_(scale);
                layer.setShouldRasterize_(true);
              } catch (_) { /* Keep live grains on unsupported bridges. */ }
            }
          });};
          schedule();
        } catch (_) { /* Growth and live rendering still work without a timer. */ }
      }
      if (!deposits.length) log("Drift: no matching icon images, using front layer");
    } catch (_) {
      deposits.forEach(drop); deposits = [];
      log("Drift: icon deposits unavailable, using front layer");
    }
  }
  function refresh() {
    if (!enabled || failed) return;
    try {
      if(paused && root && root.window()) return;
      if(paused && root) reset();
      const r = root && root.window() ? root : views("SBRootFolderView").find(x => x.window());
      if (!r) { reset(); return; }
      const b = r.bounds(), w = b[2], h = b[3];
      if (!(w>0 && h>0)) { reset(); return; }
      const size = w+"x"+h;
      if (root === r && signature === size && host && host.superview()) return;
      reset();
      root = r;
      const mode = pref("plane") || "Collect on icons";
      host = mount(root,[0,0,w,h],mode === "Behind icons" || !mode);
      build(w,h,mode);
      signature = size;
      syncVisibility();
    } catch (e) {
      reset(); failed = true;
      log("Drift paused. Toggle to retry: "+String(e));
    }
  }
  onSwitch(value => {
    enabled = !!value; ++generation; failed = false; reset(); refresh();
  });
  onPrefs(() => {
    const id = ++generation;
    after(0.3, () => {
      if (enabled && generation === id) { failed = false; reset(); refresh(); }
    });
  });
  every(0.5,syncVisibility);
  every(6,refresh);
  refresh();
})();
