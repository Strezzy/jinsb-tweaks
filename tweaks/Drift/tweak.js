// SPDX-License-Identifier: GPL-3.0-only
// Drift 0.1.0 · Strezzy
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
      const candidates = views("SBIconImageView");
      for (const icon of candidates) {
        if (deposits.length >= Math.min(16,Math.ceil(n/2))) break;
        if (!icon.window() || !icon.isDescendantOfView_(root)) continue;
        const b = icon.bounds(), width = b[2];
        if (width < 30 || width > 110 || b[3] < 30) continue;
        const strip = mount(icon,[0,0,width,16],false);
        deposits.push(strip);
        const center = width*(0.3+0.4*rnd()), offset = rnd();
        for (let k=0;k<4;k++) {
          const d = kind === "Snow" ? 3+rnd()*3 : Math.min(10,base);
          const v = particle(strip,d,kind !== "Snow");
          const x = center + (k-1.5)*4, y = 3 + rnd()*3;
          const period = 2*fade, phase = (offset+1-k*0.065)%1;
          const stop = point(x,y);
          animate(v,"position",[point(x-3,-d),stop,stop,stop,stop,stop,stop,stop,stop],period,phase);
          animate(v,"opacity",[0,1,1,1,0.85,0.55,0.25,0,0],period,phase);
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
