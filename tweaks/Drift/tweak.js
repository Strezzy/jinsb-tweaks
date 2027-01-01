// SPDX-License-Identifier: GPL-3.0-only
// Drift 0.1.2 · Strezzy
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
  function reset() {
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
  function animate(v, key, values, seconds, phase) {
    const a = cls("CAKeyframeAnimation").animationWithKeyPath_(key);
    a.setValues_(values);
    a.setDuration_(seconds);
    a.setRepeatCount_(1e8);
    a.setTimeOffset_(seconds * phase);
    v.layer().addAnimation_forKey_(a, "drift." + key);
  }
  const point = (x,y) => cls("NSValue").valueWithCGPoint_([x,y]);
  function build(w,h,mode) {
    const kind = pref("effect"), style = styles[kind] || styles.Snow;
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
      const fade = clamp("fade",1,10,4);
      // Dock views can live outside the folder hierarchy. Reserve space for them.
      const docks = [];
      for (const name of ["SBDockIconListView","SBDockView","SBFloatingDockView","SBFloatingDockIconListView"]) {
        try { for (const dock of views(name)) if (dock.window()) docks.push(dock); }
        catch (_) { /* Optional on different OS builds. */ }
      }
      const dockIcons = [], pageIcons = [];
      const limit = Math.min(16,Math.ceil(n/2));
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
      let budget = 64;
      for (const {icon,width,widget} of widgets.concat(dockIcons,pageIcons.slice(0,limit))) {
        if (budget <= 0) break;
        // Allow the visible crest to straddle the edge when the parent permits.
        const strip = mount(icon,[0,-8,width,20],false);
        deposits.push(strip);
        const amount = Math.min(budget,widget ? Math.min(9,Math.ceil(width/32)) : 2+Math.floor(4*rnd()));
        budget -= amount;
        for (let k=0;k<amount;k++) {
          const snow = kind === "Snow";
          const d = snow ? 2.6+3.1*rnd() : Math.min(10,base)*(0.67+0.33*rnd());
          const v = particle(strip,d,!snow);
          const period = fade*(1.55+0.85*rnd());
          const phase = rnd(), path = [], alpha = [];
          const lane = (k+rnd())/amount;
          // Each independently phased loop visits three different parts of the rim.
          for (let pass=0;pass<3;pass++) {
            const margin = widget ? Math.min(0.14,22/width) : 0.12;
            const u = margin+(1-2*margin)*((lane+pass*0.33+0.19*rnd())%1);
            const x = width*u, edge = widget ? 0 : Math.max(0,Math.abs(u-0.5)-0.26);
            const y = 8+width*edge*edge*2.5+d*(0.04+0.32*rnd());
            const rest = point(x,y);
            const peak = 0.68+0.32*rnd();
            path.push(point(x+(rnd()-0.5)*8,-d),rest,rest,rest,rest,rest,rest);
            alpha.push(0,peak,peak,peak*(0.65+0.35*rnd()),peak*0.39,0,0);
          }
          animate(v,"position",path,period*3,phase);
          animate(v,"opacity",alpha,period*3,phase);
        }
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
      const r = root && root.window() ? root : views("SBRootFolderView").find(x => x.window());
      if (!r) { reset(); return; }
      const b = r.bounds(), w = b[2], h = b[3];
      if (!(w>0 && h>0)) { reset(); return; }
      const size = w+"x"+h;
      if (root === r && signature === size && host && host.superview()) return;
      reset();
      root = r;
      const mode = pref("plane");
      host = mount(root,[0,0,w,h],mode === "Behind icons" || !mode);
      build(w,h,mode);
      signature = size;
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
  every(6,refresh);
  refresh();
})();
