// SPDX-License-Identifier: GPL-3.0-only
// Volt Capsule 0.1.13 • Strezzy. An original JinSB status display.
// Concept credit to DuoBar by 34306 and Lober26's Capsule. No third-party tweak code.
(() => {
  'use strict';
  const tag = 73812041, records = [], colors = new Map(), icons = new Map();
  const V = cls('UIView'), L = cls('UILabel'), C = cls('UIColor'), F = cls('UIFont');
  const I = cls('UIImage'), IV = cls('UIImageView'), T = cls('CATransaction');
  // Keep the classic filled palettes. The final pair supplies stronger
  // accents on Porcelain and when the status bar uses black lettering.
  const schemes = { // body, text, meter, dots, light-surface meter and dots
    Original:        ['18191D','FFFFFF','34C759','FFFFFF','363943','292933'],
    'Cosmic Orange': ['201512','FFF7EF','FF873C','FFC080','CA5100','A03C09'],
    Glacier:         ['061C32','F4FDFF','62DBFF','A1F2FF','0076AA','005D85'],
    Aura:            ['071F26','F1FFF9','55EDB4','B6A6FF','008462','6744BD'],
    Orchid:          ['211537','FCF5FF','C0A0FF','FF94D3','7345BF','A1337B'],
    Sakura:          ['FFE7EE','49132B','BD215E','802859','BD215E','802859'],
    Lemon:           ['19230D','FDFFE3','DAF35B','9BE487','817000','486D1D'],
    Ink:             ['111114','FFFFFF','FFFFFF','FFFFFF','111114','111114']
  };
  const designs = ['Duo','Duo Filled','Porcelain','Tinted Fill','Underline','Weeb','Aquarium','Toon Aquarium'];
  const cast=["Mochi · Hearts","Yuzu · Foxfire","Sora · Orbit","Luna · Moonrise","Rin · Nightfall","Kiko · Bamboo"];
  const same = (a,b) => a === b || !!(a && b && a.isEqual_(b));
  const within = (x,min,max) => Math.max(min,Math.min(x,max));
  const can = (o,k) => o && o.respondsToSelector_(k);
  const get = (o,k) => can(o,k) ? o.call(k) : null;
  const frameOK = a => a && a.length === 4 && a.every(Number.isFinite) && a[2]>0 && a[3]>0;
  const model = typeof device === 'object' && device ? device.model : '';
  const supported = model === 'iPhone18,1' || model === 'iPhone 17 Pro';
  const groupName = v => (String(v).match(/^<([^: >]+)/) || [])[1] || '';
  const asNum = (k,d,min,max) => {
    const n = Number(pref(k) ?? d);
    return within(Number.isFinite(n) ? Math.round(n) : d,min,max);
  };
  const transaction = can(T,'begin') && can(T,'setDisableActions:') && can(T,'commit');
  const bars=['STUIStatusBar','_UIStatusBar'].filter(k=>cls(k));
  const strings=['STUIStatusBarStringView','_UIStatusBarStringView'].filter(k=>cls(k));
  const signals=bars.flatMap(k=>['WifiSignalView','CellularSignalView','DualCellularSignalView'].map(s=>k+s));
  const grace=1400;
  let recent=null;
  let live = false, busy = false, epoch = 0, pulse = null, cfg, warned = false;
  let asleep=false, locked=false, checkAt=0, needsDiscovery=false;
  const fallbackClasses=new Set();
  function settings() {
    // The old theme key can contain either a color or a design. Keep both
    // new choice lists independent of those retired, ambiguous values.
    const design=pref('design'), selected=pref('color');
    const style=designs.includes(design)?design:'Duo';
    const toon=style==='Toon Aquarium';
    const tank=(style==='Aquarium'||toon)?Math.max(0,tanks.indexOf(pref('tank'))):-1;
    const swim=tank<0?0:Math.max(0,['Always','Charging only','Off'].indexOf(pref('swim')));
    return {
      duo:style==='Duo', style, guard:style==='Duo'||style==='Weeb'||tank>=0,
      toon,tank,swim,tilt:tank>=0 && !!(pref('tilt') ?? true),speed:tank<0?100:asNum('speed',100,50,150),
      clarity:tank<0?30:asNum('clarity',30,0,90),
      character:style==='Weeb'?Math.max(0,cast.indexOf(pref('character'))):0,
      motion:tank>=0?swim!==2:style==='Weeb' && !!(pref('motion') ?? true),
      palette:Object.prototype.hasOwnProperty.call(schemes,selected)?schemes[selected]:schemes.Original,
      scale: asNum('scale',100,70,130)/100,
      number: !!(pref('percent') ?? true), track: !!(pref('track') ?? true),
      stateColors: !!(pref('colors') ?? true), gap: asNum('gap',6,0,16),
      dx: (pref('auto') ?? true) ? (supported ? 20 : 0) : asNum('offsetX',20,-40,40)
    };
  }
  function color(rgb,alpha=1) {
    const id=rgb+'/'+alpha;
    if (!colors.has(id)) {
      const v=parseInt(rgb,16);
      colors.set(id,C.colorWithRed_green_blue_alpha_((v>>16)/255,((v>>8)&255)/255,(v&255)/255,alpha));
    }
    return colors.get(id);
  }
  function make(K,parent,frame) {
    const v=K.alloc().initWithFrame_(frame);
    if (!v) throw Error('UI unavailable');
    v.setUserInteractionEnabled_(false);
    if (parent) parent.addSubview_(v);
    return v;
  }
  function box(parent,x,y,w,h,c,r=0) {
    const v=make(V,parent,[x,y,w,h]);
    if (c) v.setBackgroundColor_(c);
    if (r) v.layer().setCornerRadius_(r);
    return v;
  }
  function label(parent,x,y,w,h,size,c) {
    const v=make(L,parent,[x,y,w,h]);
    v.setTextAlignment_(1);
    v.setFont_(F.boldSystemFontOfSize_(size));
    v.setAdjustsFontSizeToFitWidth_(true);
    v.setTextColor_(c);
    return v;
  }
  function symbol(n) {
    if (!icons.has(n)) {
      let icon=null;
      if (can(I,'systemImageNamed:variableValue:configuration:'))
        icon=I.systemImageNamed_variableValue_configuration_('wifi',n/3,null);
      else if (n===3 && can(I,'systemImageNamed:')) icon=I.systemImageNamed_('wifi');
      icons.set(n,icon);
    }
    return icons.get(n);
  }
  // Duo shares one open path between two shape layers. The colored layer
  // clips from left to right, so changing charge only changes its width.
  function buildDuo() {
    const P=cls('UIBezierPath'), S=cls('CAShapeLayer'), pi=Math.PI;
    if (!can(P,'bezierPath') || !can(S,'layer')) return null;
    const path=P.bezierPath();
    if (!can(path,'CGPath') || !can(path,'addArcWithCenter:radius:startAngle:endAngle:clockwise:')) return null;
    const root=box(null,0,0,62,22,null);
    root.setTag_(tag);
    function stroke(p,width,round) {
      const layer=S.layer();
      layer.setFrame_([0,0,62,22]);
      layer.setFillColor_(null);
      layer.setLineWidth_(width);
      if (round) layer.setLineCap_('round');
      layer.setPath_(p.CGPath());
      root.layer().addSublayer_(layer);
      return layer;
    }
    path.moveToPoint_([20,20.3]);
    path.addLineToPoint_([10.7,20.3]);
    path.addArcWithCenter_radius_startAngle_endAngle_clockwise_([10.7,11],9.3,pi/2,1.5*pi,true);
    path.addLineToPoint_([51.3,1.7]);
    path.addArcWithCenter_radius_startAngle_endAngle_clockwise_([51.3,11],9.3,-pi/2,pi/2,true);
    path.addLineToPoint_([42,20.3]);
    const track=stroke(path,1.9,false), meter=stroke(path,1.9,false);
    track.setOpacity_(0.27);
    meter.setMasksToBounds_(true);
    const x=cfg.number?46:31, fg=color('FFFFFF');
    const value=label(root,4.5,1,26.5,19,11.8,fg);
    value.setHidden_(!cfg.number);
    const bolt=label(root,29,1,7,19,10,fg);
    bolt.setText_('ϟ');
    const radio=label(root,x-10,1,20,19,9,fg);
    const arcs=[4.8,8.6].map(radius=>{
      const arc=P.bezierPath();
      arc.addArcWithCenter_radius_startAngle_endAngle_clockwise_([x,14.4],radius,pi*1.25,pi*1.75,true);
      return stroke(arc,2.05,true);
    });
    const point=box(root,x-1.65,12.75,3.3,3.3,fg,1.65);
    const dots=[0,1,2,3].map(i=>box(root,22.15+i*5,18.95,2.7,2.7,fg,1.35));
    return {root,duo:true,track,meter,value,bolt,radio,arcs,point,dots,cache:{}};
  }
  function paintDuo(u,s) {
    const p=u.cache, tint=!same(p.ink,s.ink);
    if (tint) {
      const palette=cfg.palette;
      const light=same(s.ink,get(C,'blackColor'));
      const pink=palette===schemes.Sakura && !light;
      const original=palette===schemes.Original;
      const dots=original?s.ink:color(light?palette[5]:pink?'FFAFCD':palette[3]);
      u.accent=original ? (cfg.stateColors?color('34C759'):s.ink) :
        color(light?palette[4]:pink?'FF689F':palette[2]);
      u.track.setStrokeColor_(s.ink.CGColor());
      for (const a of u.arcs) a.setStrokeColor_(s.ink.CGColor());
      for (const v of [u.value,u.bolt,u.radio]) v.setTextColor_(s.ink);
      u.point.setBackgroundColor_(s.ink);
      for (const d of u.dots) d.setBackgroundColor_(dots);
    }
    if (s.power!==p.power || tint) {
      let hue=u.accent;
      if (cfg.stateColors && s.power)
        hue=color(s.power===2?'FF3B30':s.power===3 && cfg.palette!==schemes.Original?'FFCC00':'34C759');
      u.meter.setStrokeColor_(hue.CGColor());
    }
    if (s.power!==p.power) {
      const charging=cfg.number && s.power===1;
      u.bolt.setHidden_(!charging);
      u.value.setFrame_([4.5,1,charging?23.5:26.5,19]);
    }
    if (s.pct!==p.pct) {
      u.meter.setFrame_([0,0,62*s.pct/100,22]);
      if (cfg.number) u.value.setText_(s.pct+'%');
    }
    if (s.wifi!==p.wifi) {
      const connected=s.wifi>=0;
      u.radio.setHidden_(connected);
      u.point.setHidden_(!connected);
      u.point.setAlpha_(s.wifi>0?1:0.27);
      u.arcs.forEach((a,i)=>a.setOpacity_(connected ? (s.wifi>i+1?1:0.27) : 0));
    }
    if (s.wifi<0 && (s.radio!==p.radio || p.wifi>=0)) u.radio.setText_(s.radio);
    if (s.cell!==p.cell) u.dots.forEach((d,i)=>d.setAlpha_(s.cell>i?1:0.3));
    u.cache=s;
  }
  // Weeb: registered character layers, drawn for a 62 x 22 pt status bar.
  // Decode only selected artwork. Neither the outer frame nor the readings animate.
  const art={
    "mochiEars": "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",
    "mochiHead": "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",
    "mochiopen": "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",
    "mochiblink": "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAABnlBMVEVMaXEhFjUhFzQiFzU/AD8oGjUAAAAiFzUiFzUiFzQqFSoiFzUiFzUcHDgqKioiFjQiFzUiFjQgFjUiFzQhGDMiFjUkGDYhFjUgGjQhFzMiGDMhFzQhFzQhFjUhFzYhFjQiFjUgGDEiFzQiFzYiFjUhFzQhFzUiFzkhFzUjFzUAAAAhFzQfDy8hFjQkJCQiFjQhFjMhFjUiFzQhGDQiFTMhFjUhFjUhFjUiFjUhFjQiFzQiFzQiFzUiFzQAAFUiFjUhFzQiFjMhFjUiFjUiFjQiFjMiFTUiFzQiFzQeFzYiFjUiFjUiFjQiETMiFjQjFjQhFjQiFzQlFjQiGDUiFzQhFjQXFy4ZGTMhFjUiFzUhFjQiFjQiFjMiFzUjFTYhFjYiFjQeHjwkFDQhFDYjFjUgFTYkFTMiFzQhFzQiFDciFjUiFzUiFjQmGTMhFTQgFjQzADMhFjUhFjUiFjQiFjQhFjUjFjMiFzX/aYwiFzTCUnWJPV3+aYuuSmyQQGGYQ2RzNVWXQ2M0Hj3OV3lxNFRbLEtdLUzQWHmVQmIzHTz4mW2bAAAAd3RSTlMA+vx3BBMB/v39DOj8CQb3hallWFR8Ku0nNkqm/eRj/EMfLEL++48WmCsC5xCRB37T6fxqO56o68B6jI3mxwOVg1nWWpxnaZabIcpoyQ/8ZteEIl/++QsK1bv42di6XtSHETE9OS8jYWIlUYv2FFNOBafq7u2KT7ZV9K8AAAAJcEhZcwAACxMAAAsTAQCanBgAAAHVSURBVGiB7ZTnUxpRFMUvRZcFpApSLGBDjdIFLMTYkpjeE03R9N7LiYqapkn+a2c3zMLiOCzMbCaZub9Pb/aee859b94+IoZhGIZhGIZhGIZhGIZhmL+FORDyeNuDZw9XjAbbvZ5Q4GhT9v4THfjDkXB39GA92h22lQUdM/6G7c0XB8RyO9AD4/lawaIRPYpANBwzN+jvxrrSDkAQhtWCYUGorgM5rQnxe21ENKbuBixDatmQpVYxRkRtD+N1AzIwJscTNeMBV1bVshsHFEJiPGlEpm5ASwrrIuzK5HagX5rWoJYNSLV+4JyyEztEwNZS/4yyzrTiDvHMSZ9pcPkqAOnkFK4DWLk9aPItnBKhZKSdD+r7E93PQ95/J+ZOlweyXr5psFZrrIZbd66Vt3z8AjrlM0Iqq8Wf6O6afMG7Zlsr30Ziak1spLJune+SfxfXqDZ/qeVSX6TXoVlOjt5I31LVOMx/ysR08e2Uy2RyTeWK0xM6BLir3wW3DgGf8G1rZ3tzc3tn6zde6xDgyOPnZ5nvePdGhwCaxF5J8i/t4qMe/vTyPb5KAb/wQcOb2QyvBHzZ2PgB4Zk+/kRPnNINevFYL3+ip5OFwvNH+vkzDMMwzD/LPgMloISDG+FNAAAAAElFTkSuQmCC",
    "mochicharged": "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",
    "mochilow": "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAABuVBMVEVMaXEkFDQgFjUcHDgeHjwiFjUhFzQzADMhFDYhFjQkEjYmGTMiFzQqFSoeFDMfHz8jGjQhFjUiFzQiFzYiFzUiFjUiFzQiGTMiFzUiFzQhFzQhFjRESXUhFzUjFTUiFzYhFzQhFjQiFzVBIkAiFzUlEjgiFzUiFzUhFjQgFjQhFjUhFjMiFjUiFjQhFzUAAAAiFjUhFjQiFjUiFjUhFjUiFjQiFjUjFjMfGDdDRnNDSXhFSnckGzZDRXN/f39DSXYiFzUAAABESng/P3JER3RDRXE1MVhFSXdJV4VESHZFRXMrJUchFzVESXYlGjoZGTMgFTQkGDAhFjUhGDQ1M1tDRnMiFzkiGDQhFzMiFjUcHDgjFTYjFzUiFzUgFTVDSHNDSXQiFzZERHMnIEBXgbFDR3RDRnNCRXNDRnJDRXNESHVairpNYpE/R282Hj0jFzU1HjwiFzVwy/+iRmdgnM1YhrehRmdgmctjo9Zbi70oHj5FTnotJ0pDRXJuxPhpt+lHUX49P2pDRnNwyv1Ve6tfmcozL1Rwyv5GUX5uxvpptehaK0uMPl5bLEuOP1+NP19SKUiLPl5RKEfAyHxGAAAAcXRSTlMAMWUJEeHGBT1cDhSWDBkIHYrRQub16B67/Nq+7IFIuKFE/v2OG+Wx6U75cWjtxALJ7JXY4m/XTylmzPkchALtwwHUFPeAxNH41wvq+v3aCl0Ve2p9/hZJbH0SXvX5R4m4+ktH/vXvVP3+mP75IPv2+0Nmmd0AAAAJcEhZcwAACxMAAAsTAQCanBgAAAFxSURBVGiB7dRXTwJBFAXgAcEFC1UERUDA3nvvvffee293Fnvvvf5iA8S4akKymjEm3u9pZu7dc96WEIQQQgghhBBCCCGEEPqDRhfY5s/OzU+I+0KhTxWxvTy9ODUzKSbfApCp5AQPEmXgx41ApeT9MrZ0eX11YRFRkAMAEBel9/PcNFJ/AHmwcCFYDuAv1XjOrV3dN5Sen7SIKMhwFwBAQrjZlBLqPSuECwrvW2iZyRzedHxGKT09qhFRwGXHwCchAcKFgJD3yc7+IaWUrteKKCBEnZQmjE/Xqj7OVdrkt9nerjufblWVi2ogJC8xNisMAAy6oHj117FfbpDOAABhjc0H7oLNUvINnDFa5msuKzJyDfV12y7XemExYaWyuiIioiC/hFkB+lWDNlsby/x+cDqhg11+z/g9z98OtzMrsMIDzz/CCLMCO9zx/DPYmRUMrD5tbLwM+fx5/EyfY2XN0ckun5DeyEgry3yEEELo33oFMQpdq4BNe6AAAAAASUVORK5CYII=",
    "yuzuEars": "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",
    "yuzuHead": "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",
    "yuzuopen": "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",
    "yuzublink": "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAADAFBMVEVMaXEAAC8hFzUhFTQhFjUhFjUAAAAiFjUiFzQhFjQhFjQ/AD8cHDkgFzMhFjQiFzQlGzYoKCghFjUhFjQhFzQiFjQiFjUiFjMhFzQkFSshFjMhFDQiFzUiFjQiFjQhFzQiFDUhFjQiFzQzADP///////8hFjQhFzQhFjQiFjQhFzQhFjQhFzQiGDMhFjQiFzQiFDUhFjQiFjUkGDYiFjQhFjUhFjUhFzMiFzUiFzQhFjX/+fT/+fT/+vYhFzQeFDMiFzQgGjQiETMiFjQiFzQjGDQhFjUiGDUiFzUjGjQiFjRjWW5qYHQiFzQhFjQnHDtmXHAiFjUvIz87MUuCeYl4cH6UjJnt5OSro6v38+4gFjQjFjNXTWP/+fTj3uD/+PUkGTX///8sIT3v6OdiWW3n4uH/+vb/+vb/+fT///H/+fT/+fX/9fX/+/P/+vX/+fX/+vTNyMn/+fX/+fX/+fX/+vQiFzVJ8c7//fX/aYwFeYH/+vUhGTaYQ2QmHDlqYXP++fQdJ0FXTmTCUnWJPV3+aYtyNFSuSmwzHTyQQGHPV3klGTctVmIqHzx1bH0cLEWBeokjGDYNYG5I8M4fITwXPVNC5MYzKEM93cEQU2MgHDlH5MUSTV8OWmhgV2ohq6EZN01sYnWv+OQ2LEdeWGstIz9waHgZUGDb19aclp/7+PH39e4urqIbX2uLhJAZNEtSSV9FO1MHc318dYQhN0yAeIfe2tgaL0gKaHQZSVsGd4AtIT5EOlKVQmJbLEtdLUxE5se+ur0nV2QlJkA2LEYuW2Xd5+JTSl8gKUMwJUHh7OapoaoWQFUnHToKb3lPRVxE6ck2k5hCyrM9sKEIcnskNUtkW28TSFsxrqGzrLJtZHcNXWxA4cTn4uDHwMWtpq6Ad4czybQUk5Enm5U+tqQaQVQPV2ZKQVc0g4IlLUZZWGuknKann6jSzM48173+/PQJf4UUk5KLk5pAvKohOk/I+unDvMEuvaxP8M9NQ1skIz0vwrGi9+EjgYI71Ltd89K95uSeAAAAdnRSTlMAAmJT9foB/v388QQIIPMrEgbm7XmpQliXC948d8H3jiSnxwUGCmXokn1p1J9K2qQwsd8V9uvqNoWMi/QuPM8ZmycPyYR01l+7HYeDT7fz+p3K+fq7f90dQLROT/2WjFLyBPnC+vI/cl4TYIAbRJm/rbbytejfIvylvQAAAAlwSFlzAAALEwAACxMBAJqcGAAAAxZJREFUaIHtlVVw1FAUhm+3kt0tdaNKlQpQWkopLe4+uLu7w5+QpVRxqEORAqW4u7trcXd3d4fJsgsTyjCByc7wcL+35Jz5/pPk5l5CKBQKhUKhUCgUCoVCoVAo/4ZREWciL+UUoWVd3AMcjYQLM+NijIWs+hpFLS0BgFGHV/ExMy6mRrCsfoWlKfRY2rqoAQ97GfVGRbXTizCxIJ72+WTyh+b1w8WpvqnaXJ4ABxNg7JxZ8bOHAkN1fpVSDVV+efxWaqSmrprPcdxcYMoyfQSgDpEnIKLd+APxnMACAOtWJuv8jPffWMwrFCnoZBxR8Tclnw5nxu7TBiwVvOs3xukewFW63iq/nW4sfy/Frz+Qb+fzyN3LcdzCFcvXDEMWn6btLF5Y+vSVVcofL1YFVUFxuYsmBcnHD3KLkrCWi8EEns8AULeO5DVq7iBegAxjJap301zAWf7I5vFAyo7dyOb5wwAa2EhQ24QIUwT8usSV4uXXVTMd0/hT+uptnp+M3E1NpMweBFWhwoFMnoBCoq4emplI42fs0lXvPeenITezuZQA6xKAEqofYhXACF/DVNTVW3MNF2+k79F1vZz47A5iDrWWEkBcPX7aoaxUPtCtQHVhVxN9P79SVzH5OntS2xbz4h07IyszVtNWUgBxDYf2DSlRNcj6+y3nasGm4rOk3+XUCZdYdhyAu0+5T+zH7AuaUn7SAoh1TX8hwNbJ7Oc9ozBxT+nY6RmTWHbqOOABx+Wwb6e80fSU6BcOJwtHR6s/r7k+V3COZVn2xK2pOa+/sp/fxw6W+gDS8O2bdPoYq+fLh8cDSsvqJ6R7x6M7t+v8T149HFRGZj8h7du0Wr14IsumT7p5/9HAXrL7CSFNGzWMm7dkw/5O/eUY397W2yuypJtbyUgvb1v96W5Wu1a9xs3ay6AnRLT9ORD5aYlRI6NHJyaOjh45Ci0MEGATjjFDtIxBCR8DBJBIbBsu+IdvRZQh/CTMDtFCwBbY6bYouTFmMCIhYQSYlobxE6Lw0J7sCkP5CfGMdHeP8jScn0KhUCiU/5ZvNK9NReTDtwoAAAAASUVORK5CYII=",
    "yuzucharged": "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",
    "yuzulow": "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAABuVBMVEVMaXEkFDQgFjUcHDgeHjwiFjUhFzQzADMhFDYhFjQkEjYmGTMiFzQqFSoeFDMfHz8jGjQhFjUiFzQiFzYiFzUiFjUiFzQiGTMiFzUiFzQhFzQhFjRESXUhFzUjFTUiFzYhFzQhFjQiFzVBIkAiFzUlEjgiFzUiFzUhFjQgFjQhFjUhFjMiFjUiFjQhFzUAAAAiFjUhFjQiFjUiFjUhFjUiFjQiFjUjFjMfGDdDRnNDSXhFSnckGzZDRXN/f39DSXYiFzUAAABESng/P3JER3RDRXE1MVhFSXdJV4VESHZFRXMrJUchFzVESXYlGjoZGTMgFTQkGDAhFjUhGDQ1M1tDRnMiFzkiGDQhFzMiFjUcHDgjFTYjFzUiFzUgFTVDSHNDSXQiFzZERHMnIEBXgbFDR3RDRnNCRXNDRnJDRXNESHVairpNYpE/R282Hj0jFzU1HjwiFzVwy/+iRmdgnM1YhrehRmdgmctjo9Zbi70oHj5FTnotJ0pDRXJuxPhpt+lHUX49P2pDRnNwyv1Ve6tfmcozL1Rwyv5GUX5uxvpptehaK0uMPl5bLEuOP1+NP19SKUiLPl5RKEfAyHxGAAAAcXRSTlMAMWUJEeHGBT1cDhSWDBkIHYrRQub16B67/Nq+7IFIuKFE/v2OG+Wx6U75cWjtxALJ7JXY4m/XTylmzPkchALtwwHUFPeAxNH41wvq+v3aCl0Ve2p9/hZJbH0SXvX5R4m4+ktH/vXvVP3+mP75IPv2+0Nmmd0AAAAJcEhZcwAACxMAAAsTAQCanBgAAAFxSURBVGiB7dRXTwJBFAXgAcEFC1UERUDA3nvvvffee293Fnvvvf5iA8S4akKymjEm3u9pZu7dc96WEIQQQgghhBBCCCGEEPqDRhfY5s/OzU+I+0KhTxWxvTy9ODUzKSbfApCp5AQPEmXgx41ApeT9MrZ0eX11YRFRkAMAEBel9/PcNFJ/AHmwcCFYDuAv1XjOrV3dN5Sen7SIKMhwFwBAQrjZlBLqPSuECwrvW2iZyRzedHxGKT09qhFRwGXHwCchAcKFgJD3yc7+IaWUrteKKCBEnZQmjE/Xqj7OVdrkt9nerjufblWVi2ogJC8xNisMAAy6oHj117FfbpDOAABhjc0H7oLNUvINnDFa5msuKzJyDfV12y7XemExYaWyuiIioiC/hFkB+lWDNlsby/x+cDqhg11+z/g9z98OtzMrsMIDzz/CCLMCO9zx/DPYmRUMrD5tbLwM+fx5/EyfY2XN0ckun5DeyEgry3yEEELo33oFMQpdq4BNe6AAAAAASUVORK5CYII=",
    "soraEars": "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",
    "soraHead": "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",
    "soraopen": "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",
    "sorablink": "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAABnlBMVEVMaXEhFjUhFzQiFzU/AD8oGjUAAAAiFzUiFzUiFzQqFSoiFzUiFzUcHDgqKioiFjQiFzUiFjQgFjUiFzQhGDMiFjUkGDYhFjUgGjQhFzMiGDMhFzQhFzQhFjUhFzYhFjQiFjUgGDEiFzQiFzYiFjUhFzQhFzUiFzkhFzUjFzUAAAAhFzQfDy8hFjQkJCQiFjQhFjMhFjUiFzQhGDQiFTMhFjUhFjUhFjUiFjUhFjQiFzQiFzQiFzUiFzQAAFUiFjUhFzQiFjMhFjUiFjUiFjQiFjMiFTUiFzQiFzQeFzYiFjUiFjUiFjQiETMiFjQjFjQhFjQiFzQlFjQiGDUiFzQhFjQXFy4ZGTMhFjUiFzUhFjQiFjQiFjMiFzUjFTYhFjYiFjQeHjwkFDQhFDYjFjUgFTYkFTMiFzQhFzQiFDciFjUiFzUiFjQmGTMhFTQgFjQzADMhFjUhFjUiFjQiFjQhFjUjFjMiFzX/aYwiFzTCUnWJPV3+aYuuSmyQQGGYQ2RzNVWXQ2M0Hj3OV3lxNFRbLEtdLUzQWHmVQmIzHTz4mW2bAAAAd3RSTlMA+vx3BBMB/v39DOj8CQb3hallWFR8Ku0nNkqm/eRj/EMfLEL++48WmCsC5xCRB37T6fxqO56o68B6jI3mxwOVg1nWWpxnaZabIcpoyQ/8ZteEIl/++QsK1bv42di6XtSHETE9OS8jYWIlUYv2FFNOBafq7u2KT7ZV9K8AAAAJcEhZcwAACxMAAAsTAQCanBgAAAHVSURBVGiB7ZTnUxpRFMUvRZcFpApSLGBDjdIFLMTYkpjeE03R9N7LiYqapkn+a2c3zMLiOCzMbCaZub9Pb/aee859b94+IoZhGIZhGIZhGIZhGIZhmL+FORDyeNuDZw9XjAbbvZ5Q4GhT9v4THfjDkXB39GA92h22lQUdM/6G7c0XB8RyO9AD4/lawaIRPYpANBwzN+jvxrrSDkAQhtWCYUGorgM5rQnxe21ENKbuBixDatmQpVYxRkRtD+N1AzIwJscTNeMBV1bVshsHFEJiPGlEpm5ASwrrIuzK5HagX5rWoJYNSLV+4JyyEztEwNZS/4yyzrTiDvHMSZ9pcPkqAOnkFK4DWLk9aPItnBKhZKSdD+r7E93PQ95/J+ZOlweyXr5psFZrrIZbd66Vt3z8AjrlM0Iqq8Wf6O6afMG7Zlsr30Ziak1spLJune+SfxfXqDZ/qeVSX6TXoVlOjt5I31LVOMx/ysR08e2Uy2RyTeWK0xM6BLir3wW3DgGf8G1rZ3tzc3tn6zde6xDgyOPnZ5nvePdGhwCaxF5J8i/t4qMe/vTyPb5KAb/wQcOb2QyvBHzZ2PgB4Zk+/kRPnNINevFYL3+ip5OFwvNH+vkzDMMwzD/LPgMloISDG+FNAAAAAElFTkSuQmCC",
    "soracharged": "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",
    "soralow": "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAABuVBMVEVMaXEkFDQgFjUcHDgeHjwiFjUhFzQzADMhFDYhFjQkEjYmGTMiFzQqFSoeFDMfHz8jGjQhFjUiFzQiFzYiFzUiFjUiFzQiGTMiFzUiFzQhFzQhFjRESXUhFzUjFTUiFzYhFzQhFjQiFzVBIkAiFzUlEjgiFzUiFzUhFjQgFjQhFjUhFjMiFjUiFjQhFzUAAAAiFjUhFjQiFjUiFjUhFjUiFjQiFjUjFjMfGDdDRnNDSXhFSnckGzZDRXN/f39DSXYiFzUAAABESng/P3JER3RDRXE1MVhFSXdJV4VESHZFRXMrJUchFzVESXYlGjoZGTMgFTQkGDAhFjUhGDQ1M1tDRnMiFzkiGDQhFzMiFjUcHDgjFTYjFzUiFzUgFTVDSHNDSXQiFzZERHMnIEBXgbFDR3RDRnNCRXNDRnJDRXNESHVairpNYpE/R282Hj0jFzU1HjwiFzVwy/+iRmdgnM1YhrehRmdgmctjo9Zbi70oHj5FTnotJ0pDRXJuxPhpt+lHUX49P2pDRnNwyv1Ve6tfmcozL1Rwyv5GUX5uxvpptehaK0uMPl5bLEuOP1+NP19SKUiLPl5RKEfAyHxGAAAAcXRSTlMAMWUJEeHGBT1cDhSWDBkIHYrRQub16B67/Nq+7IFIuKFE/v2OG+Wx6U75cWjtxALJ7JXY4m/XTylmzPkchALtwwHUFPeAxNH41wvq+v3aCl0Ve2p9/hZJbH0SXvX5R4m4+ktH/vXvVP3+mP75IPv2+0Nmmd0AAAAJcEhZcwAACxMAAAsTAQCanBgAAAFxSURBVGiB7dRXTwJBFAXgAcEFC1UERUDA3nvvvffee293Fnvvvf5iA8S4akKymjEm3u9pZu7dc96WEIQQQgghhBBCCCGEEPqDRhfY5s/OzU+I+0KhTxWxvTy9ODUzKSbfApCp5AQPEmXgx41ApeT9MrZ0eX11YRFRkAMAEBel9/PcNFJ/AHmwcCFYDuAv1XjOrV3dN5Sen7SIKMhwFwBAQrjZlBLqPSuECwrvW2iZyRzedHxGKT09qhFRwGXHwCchAcKFgJD3yc7+IaWUrteKKCBEnZQmjE/Xqj7OVdrkt9nerjufblWVi2ogJC8xNisMAAy6oHj117FfbpDOAABhjc0H7oLNUvINnDFa5msuKzJyDfV12y7XemExYaWyuiIioiC/hFkB+lWDNlsby/x+cDqhg11+z/g9z98OtzMrsMIDzz/CCLMCO9zx/DPYmRUMrD5tbLwM+fx5/EyfY2XN0ckun5DeyEgry3yEEELo33oFMQpdq4BNe6AAAAAASUVORK5CYII=",
    "paw": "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",
    "fire": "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",
    "gem": "iVBORw0KGgoAAAANSUhEUgAAACwAAAAsCAMAAAApWqozAAABZVBMVEVMaXEjFTEiFzUjGjQhFjQgGDEhFzUiFjQhFzUiGTMiFjUhFzQiFjQgFTYkGDYhFjUhFjUiFzQkJCQhFjUhFDYiFzQhFjQhFjQgGDUfHz8cHDglEjghFzQiFjUiFzQhFzYiFTMZGTMiFzUiFjQiFjQhFjQhFjUiFzQgGDQiFzV5/v8iFzX//fV4+ft3+PlTmactM05ZqLUvOVL+/fV4+vxdsr04UGclHzyj/fyF/v79/fWi/fwuNU81S2JXpLFq1txEcoT6/fX7/fWC/v68/fq6/foiGDak/fzI/vnL/vnJ/vmD/v6h/fx//v/x/fZ+/v8mID2E/v7f/fdz7fBRkqFFc4Vp1NtEcYOg/fxp09p4+/2L/v4sMk2M/v57/v96/v/8/fXK/vnG/vn5/fXE/vnz/fbH/vnF/vny/fbC/vq5/fri/fe4/fpz7/Lh/fdy7vFRk6JQkaAtNE43UWhds75csrw3T2YbMnXzAAAAKnRSTlMAJKIdkR+Z9/oehmKqLyr4+fwH6z3P6cw+CAkb+6thYzwKhYft7NPQP6xUsPltAAAACXBIWXMAAAsTAAALEwEAmpwYAAABuUlEQVQ4jZXV51daQRAF8DUWFKyoQCyJvdy7miLI44GKvfcWY6KmN03UlL/fszxPAgTYYT7/zp59983OKFWoGhqUuCqbmirF2E/6pbZjkBzoFeIA43EGhHiYh2kOyewIeTSzxIgIj/InMMluie2s5S8gxi5Jev18FT07f5mSpBcM8RqvT3HA1g4rfsz4PpIvcLUjSC/MQ2BhEUiz3WYj5BHwbQ+YWWKbBddzEki47q5Jr74kra5pYQxY0PqrSa+lproEbSanotj8oPXWNqJTZHMRXlflI58+GQfeaq31e2Ds2XOy9kFFCYrlCYMnkijCsyiWL4zVes5BIZ5N19cy52bOXpn/nzf6yNT0GICEszqrs2p21UkYPp0ifY35OPkmB79bS+bjnGvMr/y7xscC18jjztz9B24UpHncyZztGitI+pPBX0rQnN/92fq7sxppUetLWyP9bdFd1123t6hSbeQJ8N00P9ljwSrMtPesju3PSgXuH+yPHT6y4mCIB2YU3LD1oRUrvzdkbtknG18x4LdsfKluk94fa25eRcgTwdBQXoWZluTmVVlrIhiiKDevyllt5S3NYuv4DpYqcnbHLDgMAAAAAElFTkSuQmCC",
    "hearts": "iVBORw0KGgoAAAANSUhEUgAAANAAAAAkCAMAAADPeURJAAABLFBMVEVMaXH//PT///H//PT//////PT//PT//////PX//PT//PX//PX///b//////PX///b//PX//PT/+/T/+/T//PT//PT//+z//PX//PX//////PT//PX/+/P//fT//fX/+/T//////fX//Pb//PT//////fX///X///f//fT//PX//fX//PX///P//Pb//////fX//Pb//PT/+/T//fX//PP//PT//PX//fT///j//fX///P//fT//fX//PX/+/P//fT//fX//////fX//fX///L//PX///X//PT///b///f//PT//PX//fX//////fT//fX//PT///b//fX//PX/+/P/+/T//fX//+7//////fX//PT//fX//PT//PT///b//PT//fT//PX//fT//fVBBY/aAAAAY3RSTlMA9CfDAt36BtT76O0fCGY97PVLSvnaDurQBf3pQpW6SASbWfcJgTggrs60bBdyA5pY9kyAWn/nrSWzFpO4cEWYvQyjhCnmNuUdI8vRtwGXosU7tm5DSZwPCoLeh13EOsmv7pDC2f8hAAAACXBIWXMAAAsTAAALEwEAmpwYAAABSUlEQVRYhe3YxW7DQBSF4ZvGju0wU5mZGVNmZqZ5/3eooji1PYnndnuknp1/fRsvPCOZ6H8Yi/Vsm7q5GM/XQz4+ZOrmxVQMU77uidoi62fVZ238yw4Hc4ByYlI4G+kjerx2hXMNTq66shBrXaUOT/gmMHnnyULMPklhBktqutQtSwo5DUpmBLtOQpIVHrYTkizycJiQZJKHBUKSIR5mCUm28nCBkOQlD4OEJPt5OE9IcqnMuXILQcllDn7WHIzcZc6PkP3iOPJFDXfqDkYaxyr3USI4GVWc8eFDx+HI94CfCwy4HY5M+MjpNq/DkRu9zVw2LTscmU41ulSm0eHI/YLsIlfNHI48ynnd8+9FhSrH3twuuOLncKRx77huw9/hSLqxfw1Zo0oGJBPhqkvecg5HDp4IUYzyDkdunW4+/MXhSEP9mQFKAt4PW+TYHmQEZYYAAAAASUVORK5CYII=",
    "blades": "iVBORw0KGgoAAAANSUhEUgAAAM4AAAAcCAMAAAAeN3DSAAAByFBMVEVMaXH//fT//+///PT//////PX/+/X//////PT//PT///b//////PT//////fX//PT///X//PX//////fX//PT//PT/+/P//fT//PT//////fX//fX///P//PT///////P///b//PT//PX//PT//PT//PT//PX//PT//PX//PX/+/T/+/X//Pb//PT//////fX//fX//PT//PT///T//fT//PT//PX//PX///T///b//PX//fX///P//Pb/+/T//PX//PT//////fX//fX//PT//PT//fX///P//PP//PT///T//PT//PX//PX///j//PX///P///f//PX///L//fX//PT/+/T//fX//PP//fX//PT//fX//PT//PT///L///X//PT///b//fT///f//fT//PX//fX//PX///H/+/P///D//fT//PX//Pb//fX//PT/+/T//////PT//////fX//PT//+z//fT///H///X//PT///b//PX//PX///X//PT//fT//fT//PX/+/P//fT//Pb//fX/+/X//+7//////PT//PT//PP//fX//PT//fT//PX//PX///X///f//PT//fT//fX//fUUXaTsAAAAl3RSTlMArRD4B+9SAv3iHQH+BJv8OGwDmvvHQJP6DImILvMFLT9l0sB3ZL920dRITln3CYGle8MyqWHo7RgfzrQXckfY9gifgNx6hStafzFg5+wlzRYk8RW49Uuec6PbhOB+KTblPI0jsfC3bxNEEpfWVrz0Sgb5C6LaDqYnNeQ76mkbyrCRbkOWVbtPDwreXVyMxKrpaBohyZC1aoRCVwAAAAlwSFlzAAALEwAACxMBAJqcGAAAAflJREFUWIXt1us3VGEYBfAZY8YYlzGiIblWCqlUcr+TdEGlqFy7ECW6kEJFkkQp4t+19vuOZa2z5tnr/diHd3/+rX32l3PO43Id5PienDNKpBORAlBOQC9A0zMZlK5BhElFyGymzjHiTgM8SZRBawLEK1LxFWCSgMsASVdkkFZrNFMnLl5m/gBEBylqAfgblMFwKsRTUlECcJ+AGrOZOkdJUaESDUTMAfQRsAkw8UYGFa8h3pOKs2YzdZKJOwUwRMCOqqgm4jrAIgErAG+zZTCVaTRTJ9YrM08MxBIpWgYYJOClesgvIuYBfhLwzmymjo8UuQFSb8ogWAlxlVS0AVSRb0m/+pb0kIp6o5mRuInzARQTMAqQsC6DxG2IMlLxCKA7TQZbSUYzdWI8MvPGQjwgRRsAIwRcVA8pIqIdYIyAf2YzdfJJ0RGAH+Qlvade0hek4g/AJQK61IrPRHwwmhnJCeLyAK4RcAEg55YMMp5DPCYVdQC3CXhoNlMn4JdZfBzELimaBvhOwBf1A/woA/8niPOkYsBsps5JUpQFcDdDBgs5EL9JxTeAcQJW1YoZIjqNZkZSQFwuQIiAMMBsowzunINoJhU3AFIISDebqWOP6cPYY9oZe0w7Yo/p6LHHtCP2mHbGHtNRY49pZ+wx7Yg9pvei5r87pvcB9/+5BwHG+54AAAAASUVORK5CYII=",
    "bolt": "iVBORw0KGgoAAAANSUhEUgAAACwAAAAsCAMAAAApWqozAAABUFBMVEVMaXH//////PT//PT//PT///////////f//fT//PX///////j///H//////PX/+/P//////+v//PT//PT///X//PX/+/P//fX//PT//fT//PX//fX//PT//Pb//PX//PT///b//PX//PX//////Pb//fX//PT//PT///X//PT//fX//fT//PT//PT//fX//PT///L///T//PT//PT///b///f//fT//fX//PX/+/P///D//fX/+/X//PT///P//PX//fT//fX//PX/+/X//fX//PT//PT//PT//fX///P///X//PT///T//fX//PT//PX//PT//fX//////fX///P//PX///f///L//fX///////b//PX//PT//PT//PX///D//fT//+7//fT//PT//fT/+/X///L/+/T//fX//PT/+/X//PT//PP//PX///b//fU0fRGyAAAAb3RSTlMABPj8/gECIqpmBSYTCPFFDA3k8xzNQJrBp+aIynLU4jln7QNYvnX7N2WzmPX6o9spMF/GHSOxt29EEp1QXi7vkbbVT6F3/d6HLRrJGbrc0n2BCbQXayQVmQc81vnA6hGWD5R0rk0qRoljVPda7DrMHaqDAAAACXBIWXMAAAsTAAALEwEAmpwYAAABSUlEQVQ4jY3UxXLDMBCA4Y3jpK0dTpoGy5wyMzNzU2YGvf+t07iuvcpopf/8HVbSjgAEDVWgAkC0uMLcfZmE7Qsh+/FN2IleZPVPwjaNIsseqIHnsK2h7DS28x7C1mvIVkcIuxVDNpYgbHAT2dAMNfAkst1hyrbiwzVQNuxFdp+y5iyyaR9ho7XIps4I6+9E9uKGGmIN2esTyjbreCOqnJK87e/Ct+Z+8VPOHtUJbeqOs8aV0B4e8EMUhTZt8PZYaAt+3p5fimy27BGN20qnXRfVl6m7BoBtlx2T2ISzd20DEgt7/1abklnfjm3j4zILSds2tkstLP3ZzLrcRuKWXR2WW+iw7MKGgoXBks2RX7edWdr/lqiKhddfOxJUsp4MY6yH+jRdPTHG7stWUtAjY1lFCgFNz6tayHvflC3k3tXt84u6BerLtPoBp13mHJ7W+dgAAAAASUVORK5CYII=",
    "lunaHead": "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",
    "lunaEars": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXEoHDohFjQhFjQhFjQhFjT/9v4iFzX3nc324u/Tytb6vt9TSGF9c4ijmqq6sb8p7pihAAAABnRSTlMA8mEpl8KjPlbkAAAACXBIWXMAAAsTAAALEwEAmpwYAAACnklEQVRIx+1Vv4sTQRTeSyK2Z4RbrpHzRNIeIqQ9QUkrypHa5pHNJTk3Jjw8Nl4XJqS6Jga09kCwDfEfuDRXm0pLUynYeGDlvDf7Y2Z28B9wv27fPL753vfevPU8hYdPju55TjzY37Mi91HiuSO1/EgePDNCFWQc5pPv8kFVDzUx+vZjhcNc7g3E6Mo3aCoYfQA48fGpndzEOzNor7Gfher4BSTe4yBHHM3kQXsVHqSxRgSMFe7ZxMwC59qBf6aSO/jKqnukDrqZwDK+hoBigW+WWMdLldzG7SRWoljwWQavTR1+SIqXEwjwpZE8Fwu67rah4lTmHguxCDJ9nCzElHQMPNukpRBjm1kIot5g5pHXIBWSWIwNzTtMMCGPsl6V8Q2QPMnSM93g4Ax6mnkV9kJQvKtxkM/HSocmuo7fVVjIBmQuNUaKQpa4DjXJsYopXGil1EJVtQB4m3GwZCKewCbUPZJD12IdWWNLuBurWMBqoA+XNDRgjpO0wi0Ktri+tj4zTEI6pGg/Gd0aXbdkyd3M5kRei81bD7W5pdvE2JjQeKADlpcWjmep5A2as/gb4iZ2Yv9Z2pxdNuqjCi+Vjqns4XZWtLCKjmlOYx2QTONNeVmgVHSsh9zkV7hkT/tpo1qqqxfW06yx6BaVHttBIzBnFbAa2m9+R+mYSJ50uLgjUnLfWmnstNQxhRd8aYkesVLRye0efhXkK6jZrSQPm17xgZUcL6Xg3ayH1f3HRz4Nc7x6citQvWTOVxsVZ/F3z9o8XFCUMnHuKPk8d2ziWnrvr/Dq688/CTGsc5LJvF1woZ1brWzeyJncMWbZbGIO1/Ya/pcOf+j6hUkdH/P45DCOm4hOHDqTt5y5oftXWr7lQtUrUKBAgQIFCvwX+AtHN81uOayzPwAAAABJRU5ErkJggg==",
    "lunaopen": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXH9+/QpHj4hFjR4fY8iFzXY09TV0dAhFjTy8OoiFzVf5PxdS4V6W7pFOlpjntWewoWTAAAACnRSTlMA/u4s+3X4UrWZwT9XNQAAAAlwSFlzAAALEwAACxMBAJqcGAAAAchJREFUSMftlD9IQlEUxq2HqVsXoiBCggjiDfGIXNqiluwvtYRTLgkSUoutEbQ4OTS29FKRw9OWthtJEIEvrKVJ1DDCwZKWpv7Rub2eie8aQVvc3yB83/ne8Xi959lsAoFAIBAIBH8gqdg820NLjdanliKccERdBmTr23EyvSMnLVFJ8cEnqlK3ZMOJS0pT2KlieJjVBkxrhKlbDMtbzZ2xECMh1tq0WOMK8eKnYhkZoEy6QQVYMAw7gAx+4gawDj0GME4IaHps3TAcXk0HQroADizhdoBT1rmQXjGMjmqOde4D6LeE8VsTrFKUOw2jTS2y54P1uRoBuTZZxbAeMHRYw3B6sqQC50/xeXOYhbe8GU7doEwXYnFOeDSY0/HgMnlzjNQLHp5WSExwwq7e3DPAHS2Z4RqdAzgs7Ec5YYf76gQ0Qq+/iq5ZSnS4fy2v867d6mNGjhF6bp7zGiVelb77uXd0o0aP5inNmnqP0qdpWurhhl2hF0rpcX1E1wXKTCXKv/7hGhaz33oPHy4FWi3L7kPxrOHnOGaKl1OtV2tz82fNQcJF9Ci/XF2nqkiW7WiFHQYXeVeND65j/NevECmSVMSLVPDf+QCsz8klsHj1aQAAAABJRU5ErkJggg==",
    "lunablink": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXEgFjUhFjQhFjQhFjQhFjQiFjUoGDciFjQhFjQiFzXtZo2EPV+qTHBjMFHMWX79oxBLAAAACnRSTlMAEk2Vb9Eq7jq1QZg81AAAAAlwSFlzAAALEwAACxMBAJqcGAAAANJJREFUSMdjYBgFo2AUjIJRMApGwSgYBXgBh7NJAz4+MhCpWrVqqQOCzxK1atVyR+xqmYBqgaoTYHy2KBB/uQJWxVarwKAIxteC8BdjUyu5CgqgRjHB+BOxKJ4Fk1wG4WfB+CuxKI5aaqImKJjkWbUCwu9aPgXEd45aikWxkAA0vBpQaUbF0TRFLGAsNVHLUA4XIE4xON6WE6eYIervmTdnFhPpDqvbu3fvW0Gk4qzq3btvTSBSMfO633tXJRAbHrOWVy0iOvCYpgYnjCahUTA4AAA2xFKP6STRwAAAAABJRU5ErkJggg==",
    "lunacharged": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXE0JUOTgnbNzrIhFjT39O4hFjQiFzXb19UiFzX98pJi5ftjR3p4XrrpZItglst+6aY0AAAACXRSTlMA8vzoK/avbWDNOnhVAAAACXBIWXMAAAsTAAALEwEAmpwYAAABz0lEQVRIx+2UT0sCQRjGDU09Fv2BiaxDXVYqSghKDLYIolsRgkEHPYm3DlF4E0Lw0GW2cpmwQ7un/AoTSEWQtBHWSTCiPsBCZwub2W1V2jEWunSY57DwPPObd17Yecfl4uLi4uLi4uL6g/KiayUxuNMeGd6TYsApuIuI4q3ES30S5G2oR0wjQ1BsRsBMZI/4A/ZCCkMBoX4rWkRIorwM4j8rG0Wkc7LBigh4IhixaGuZpkMKRGjbDHwIgeAZTe1N0y5AsDhcljJm4BcKl0W6Gck2uAvBsSKRqq2ZQbcWpj4EUI8NJqcGDRhYMDRgpdlXuxDoo4sLZQsuPFE/AxHjp6SFe1Ja/azGTJ89fSGllZokM+CleQorpapV+bROfe1wnAG7N+9JJRVXLDiAqa8dTzNg/9ZDWA1G8eP3onsSR5Ww+nGTYV27jdFwWYria8tHcFQoqO+zzDuaDeBSA+Nbyx9g3KjjSowJ+9frGOOLZovuO2JLAxn29d8PkMXrlo+QzZW5TsMS0p6v2gr5J561sc6jlcvRb29yeXmvt+V/lTkgDkcXvGmalncIp6Z0/fXIIbw6outC3CHshfqbfe469gGR7Phx8iUGRf5Ec/0PfQHGEclN/3xMYgAAAABJRU5ErkJggg==",
    "lunalow": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXEiFzUhFjQhFzUiFzUiFjUhFzU1JkPc9f/IT2ZQTWasvMvL4Otvc4mNl6mWPldj81qZAAAACHRSTlMA/nMYs+M1/gLXIikAAAAJcEhZcwAACxMAAAsTAQCanBgAAADxSURBVEjHY2AYBaNgFIyCUTAKRsEooDYwUkogXrHXrcIQJQMiFUd39Oy7FUykYvW1r090LCJSMbNS4J0+Yk1mYJLrWUqsH5m9Tmx3wCZhhkIxMCQDceqN3iBsatkEncH2CipAHQBkMFX3LBTE5gomQVFlIBkoCLWWRVBUwfBE361CbEYzOwoKhrgICopCTWILFBR0BAZcz0YDrEaDgTOMbwLiia99jVUxgxHQLEE3BD8FyBV1cg3CHlBsSqjpBp0/fIBqEPFqmeQ/KhCtmPHnfAGiFRvOnClMG5NZKqc7EK2Y2VHEgPjgYDYYLV9HwVAEADHdMA08MPdGAAAAAElFTkSuQmCC",
    "rinHead": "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",
    "rinEars": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXHAiv+/i/++jP+/i/+/i/86Ilm/iv/yVZeRZ8ZXMW2neOGTO3fMSoltS5ooGTmH7E/DAAAABnRSTlMAVN0dg65CNXqaAAAACXBIWXMAAAsTAAALEwEAmpwYAAACiElEQVRIx+2Vy2saURTGJ47SrfaB25QY3KaG4taKxW2aFvwPTuP1VV85GMFluMi4VRKhy0lCabtTbKBLcSPdyVAM3SltIUsXpcWeMQ6j82gWobv5Vvee8+Pj83DmKgj/TRuxmG/ndkz0xWJeIYykgPcWx6hKFQUP9tp0ePEv9hEBRO0JQrwGcNHFgG0WMYrVU4Bpic5ulAHgJ5ZtaDGBnwlgGFFviSad4QJLlrQYx1O1nywvrqFapj9X6cdW8H2VnadH063F1V1ljfkM4B2+NLNP8RNAbq7I3chNISgPJLKGacE0wY1gTWUHEissK/HJAR/N+sC6JSMcr8qQzmX4cVZr+Ttpzj8ygKw6ylV5cAIg/+K8n8ovS+FDxnmdrGG6Pj8xQSHSuXPO5dfFZc11BJzzXEamIFurcIhCsNGMmnC2qcMK599+SzSRwoq1GKRJDL784byxBg8VysEpyKp1qEohOKVojNdggPcNGhBASrcWgx0ylubKV2rrcOUtXRWyUK21quBaGNdnDWp+b2nle6iuSuZqyI8ptTYjwU+JD/j4aqSuGb7R4FIUm8D4uEH7l9RhWjCmDLkMSQzENVjcEfwVyiGNwAhDZkApWnmV0XeArAeSbIYZ/eokGnbGX4PzPphhSNdhmjeuF8oMrGCQGZqWMdEBaxhSZdOWu2p28HTT/DQsvlsL2CIFfS8TazhbsHh0qnYxut67ZfYf2k4jb4ITEzs4axqdiGAHAxqfKk/FHm4ZvnkhfGQPnxWNr0nTHk4a3x7Ey5PrH+bl/3B9cologPdxoWqvrcO9dvemum0ax5OHz/eD1NFhuhS2Xz17YPefsOuLRbSzO+bbFRw5cuTIkSNHju6qv4rSdLjKdstpAAAAAElFTkSuQmCC",
    "rinopen": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXEjFzX9+vKxrrAiFzV/coImHDmqo6ry7+n6+PH8fFjSLFpVK0rh1tKONFHnaY8a2amkAAAACnRSTlMA/v4nZu2w+3LBlg/V2gAAAAlwSFlzAAALEwAACxMBAJqcGAAAAexJREFUSMftVLFLAlEY107k3PxIDfK84kW0KFgStgRK0a5REEEkVHs1OOQgNAcurUHrkwSHCDwRzqXBILShiBwcGsqp/oCu9zpP7e4FRzQ0vN903+/7fd/73nff9xwODg4ODg4ODofwsytqJmLOQIItdWW8MROVXAbYYWlXAJZ9Jm4WCKzJXRnKj5pYJ3xh91t9wrrOes0pdBqk/IAT1R5pPlDo8eDv5xZSBmdpBylOylJ3/zZJGpol2QOWWxNXCE0PHfpVWBo1h8KHb5hGEZAh1DtUaEIHWjTeaxG7qRiBVPUXdMKTaqiAqHjb+qMA6mgGQIFJnRghn3CAwtZmEABMtPaJWJ3S7TmJiMcibwCM/5pRG7SvSvlOtxeDCu17VQowxMn9LhUXB+IKFdfGfAyxp9ntECcuGzUHMQmWa6ECQyyGu+cgtXHV6EYDt1UYr9XzrOmfbpTAjx6vek7x6AKl4LWajrIm9ySIOzLCL4Z9hlFHxuUH5kp4cpigeGjY8Qq1rwvsLTx9Jc7LfoniJjFLG1H2tok5BdcOB3a8i5Xr/E9rvLD2vDpsz2+tHf/pE7K3ROZqz6ZYat8Dc3xYgNbTzU3ApjjzrmkfPpvi5K2mvXltit2ypqkJuw8qSKrPdu/czL37xWPNwfGP8QlNDIUXcp/zhgAAAABJRU5ErkJggg==",
    "rinblink": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXEjFzV3cn0hFjX//fUkGTYhFjTs5eB/coKup63x7uj8fFjSLFpbLEzpbo+NNVImYPKWAAAAC3RSTlMA/h6U/shV8O37Zh2ZDZQAAAAJcEhZcwAACxMAAAsTAQCanBgAAAFkSURBVEjHY2AYBaNgFIyCUTAKRgE+oEC8UjZDASVi1aYKChoLE2usIBAIEaOUqVUQDAKIUMt1EaJW0IAIcxuhagUJBwcTyLkSM4GEKA4FSGxmkJktLoWCgmJYlQKDKQzh4omCHwVLXDxwBAY4mODGsDfKXIQoxhYYqqheZxE8Iyg4xcVXUDABS/hDvQ7zjrosULGk+0NBQSwGJ8ICCmqrugxQsaDsWVlskR0oKBhsbGwKd7W6zGmQ4vOS2AIj1UwBEiRBUDfL7AbGoPx58QIiIpv9zu5KQUHp8yILiEkZc/a5NAr+PttCVNqv313+UX73wSqi0rLm6d1AcLOAKMVcPUC1+9uJzIGaf3afubmA2Py3or9jEVXLCeMkBgY1Y+LUMsmWVxKVl8BAsKRW9q4okc4wfPLu3XsxIhUn3nv37mEAkYpZ5d+9u5hApGKmQNmLwkSHnbKgaALxIc2kwDAKRsEQBAAZCFH7MKkLtAAAAABJRU5ErkJggg==",
    "rincharged": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVFQFUkGDb18OmOfXYiFzU1K0T08+vz8OopHjv+6F75emLTMlxgMUuNNE/Tt7PSvVXIkpVhAAAACXRSTlMB/vT0lFQthtAruu3QAAAACXBIWXMAAAsTAAALEwEAmpwYAAAB10lEQVRIx+2Vv0sCYRzGS+xs7FsK0p1mJ9RSgwmBqJBgu0JBY9TQFtLQnEN/gdMLltT4isHR5mlwOIn9oJzSIGoIaggaDwp639Pr4nyDC5rifbbvcx98v8/jezo0xMXFxcXFxfU7DXsz7AcjqTG7lUoDLLPYFYC01+ZlgWjww0dS1PfZ3FEwtL/+3RTWeu6eDXb3bJBylufR+uaS/cC+DxOWFTG9gSB5g3wji39lBpgyeP8AbCRsFqxD6WKxIisf6ZnaOrqAYD+j8AB3qETdgZ6NOhoIvSsT/YieiHiFUIJRBmkUIHCLUEmFUM9wgaojdHANwPhqAUREpGozvXlDUumsMMog4bWWTmHFhEUKl2qSlwFnH7pkjULZgqsxskY96GPAnulumwTEirmziEnAZH08x4aPdPSKaybcwq+oNMmGhXCr0jyUX87M6uIn8nOxU1tYZ93cHRHfF2R8Y87zWI59YGWW+Uq4Epio/GTO21U6N0JMWAh3yMPTr1OFOBkr7C3IlgkV1xetebOL1Ubup5d2K9pe/D5vJqO7f/qrkF4l9yrtEJbkMDCvD0vwOCed+x3CqeMXXPE5hLOXGCt7DuHRAC5DxmkdeUnzOu7ODf4M/1/h+u/6BOQSlLCH+I4yAAAAAElFTkSuQmCC",
    "rinlow": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXEiFzUqHzwhFjQhFjMhFjUiFjQhFTUiFjRZPlghFjTX7/nHT2Z0eI2wwM+WobKsiWcrAAAAC3RSTlMA/vOrEYjWWyj+QVOIt6gAAAAJcEhZcwAACxMAAAsTAQCanBgAAADvSURBVEjHY2AYBaNgFIyCUTAKRsEwAoViplUOxCrO2/d3klAAkYpzX+/evU+LSMXNiZq3dxOrmIEl8/UjYp3BsOj2XnVi1bLq757WgM3C4AYkioGBw9SBgSNz96dkbEHHLigKEi4SNIDwmQXVGdhu7xUUNMGimEtQULiqK0xQEOofVkHB1EJgwP2dhs19ywTBQBTGDwRyNO+/3r0Jq6ODQGqF4VIchmDNmtOwh2lxopApkjEcwYpi5g7tJaNZhASw2Ip4teySEwuIVsw056QC0Yodz5wRoY1itjknE4hWzKGk1EB8cLiPprRRMApQAABXETdkbSJe8gAAAABJRU5ErkJggg==",
    "kikoHead": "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",
    "kikoEars": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXExHDQhFjQhFjQhFjQiFzX/79P1ZDVVIzP41rl9Pz/AUDX7sIv2h17SuKebd3bxYfOhAAAABXRSTlMA9W80sq4dTW4AAAAJcEhZcwAACxMAAAsTAQCanBgAAAMGSURBVEjH7VUxTFNhEIa27hLyAokxIQ+6A7W7Qbr7hIukJI6/1EANgx6lMjgAP5jA9sqgcUKaEjUMpEacMUYcXCAaO9oQFzaDDuDd/f9rHxVGB5N323/3vfu/++7uf21t/9birtt7cXTQdfubp5gDAKM950NjGQp6PWewYccZbEuQPl2uPCbPOegYubsrZbrYnBPgbSDiWwe8/r+KIecmBWcduC6OJCwiW9GBW63gJHhVCc6YWBzGEL/tfaLPwX7esATAhg3Oy7UJ6MIvSqmniG9aiBCJJ4gfKPgMpyXRJag+UkocuA6dYfAAZFESKfW+CDeZloe7clYlLJ5RhJSoYsHEJtFh0pnsnLJ2gNvhGpNwBZuxdRYvM04sTk/M56RIs1eshFx6dEo8tg24oO5pvVpnZrjVTM2JuZr8sdYvVKkBXtOE9pXKkURB6hhLyj7C6qUG+KE6pLN+JTVOw4gBp0lSru4Hx1bUXQPOFgxY1yW1A/2mV54kzmsDLkmByQZ4SVJvGa0HiDEnXmuAuZi0V1AT4lk2gpgSk2CkKEtoQZWcEengO1bD8pgiHkI6TSz2AxakxkfpYAJeqvuBi2igqTANyDRsmp/qq8xGDK4G36+w0igp6EJklQ+DOz8bSZ1xP2dcq9zxIlxmbztxpl4fm4if2/ZMp8Z2bRmapSuaoU4QmKTTtvTJ+VGr/n6QoD7JK2DBNPa7+eDKKdurBCxYNVf9KQb3mG4TeD93bDswYZcoDnek6OUTEWMmAC+KHEdlkek72B3KZFm7E1/GjsC23Ysih8odsXLrwTC2g597XZcRpz2eDsBddBBn/refMxLJjb98sw4kBj4A44XbKJMk/ufNnchQa+dqtT1eedosCx5HfgX2arUDGoHRxrKlufLArPrUq6ZvNhhy4SGBnZ1KWTvBq0YvYLeubO5U5bbQ0me8ijavJUAIbMzTlRALnvSmeTeM75oTcna2PKwAHcNDbir0fsVTbt9wh4TOPMZ9bm/qor9EatAdaossssgiiyyyyCL7z+0PJvjQEYVAmuEAAAAASUVORK5CYII=",
    "kikoopen": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXEjGTZUVmUwJkDk5d5iXGsjGDYiFzV9hYu9yMDv7OYgRk5OzW///fUTg25193c9kZYFAAAAC3RSTlMA/f2B7RXFP+/3UKZ7au8AAAAJcEhZcwAACxMAAAsTAQCanBgAAAFPSURBVEjHY2AYBaNgFIyCUTAKRsEoGAXUAuwBDKzlAcgiIC5rAVbFbGLliYJiSHLsQG55YgJWg5kFQUAYIWIIFjDAZjSjmKCgEkgSJgDSDBRIFMCiGCgncrdRUFAcJlAoKChx1xFJN7JvBAV17zpKb1SGCRhJbxS5e0lQMACbow2BiicKPhSB8R33CUoCFQtjDY1AQckrioLvEIrfCQr5ThQUxR50QvuAXnonCbWWdeI7IPe1YgL2SGkCKf63Bcaf/R6kWAN7pDB47FEU1PgDV+x9vklQ6HQLjvheueegoO8fLRh30fkrgjKnZ+FQzKL3Z/eUPxNgXM7znrvPP3LAoZjL+/z//ycWwLk9////2bIAV7qL3HfmXBeCu+LNmddTcafSFUpdeLhYASswNTAHEJkLmIWZDQwNiFTMmigoKEasyQxhyWapo8XMKBiCAABADVU2wEfH8QAAAABJRU5ErkJggg==",
    "kikoblink": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXEiGDMhFjQYGDEiFjQhFjQiFjQhFjQhFjQuGC4hFjQiFjQiFjQiGDQhFjQiFjUhomJEAAAAD3RSTlMAGcAKa9jsrIMFMZBVScwXbIV6AAAACXBIWXMAAAsTAAALEwEAmpwYAAAAhUlEQVRIx2NgGAWjYBSMglEwCkbBKBgFo4AmgBmboAEOxfergATjYRjXRgBILP+LQ/Gy/9+ClOK/wLj+X5VU8/9n4VDMuO0/EBTCuOIgXrYATkef1lN3RHBFih7tMRjxMcnoycAwRYBIxSw/ZnT2OxCbRuLzv30lOoDFI1oLR/PVKBiCAACeeiGbVJMq3gAAAABJRU5ErkJggg==",
    "kikocharged": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXElHjoiFzUnHDkjGDbw7efO0cr39O5gdHyRiZT+ja1RO1Rs5nXgcpQ1qW2wVnjXBzpeAAAACnRSTlMA+zqBuEr13d3tZ3FfTQAAAAlwSFlzAAALEwAACxMBAJqcGAAAAU9JREFUSMdjYBgFo2AUjIJRMApGwSgYBdQCTECshCoE4ipgVcwoouQoKIIkxwTkKjkKYDWYWRAEhBEihmABAwWsBgtK7xbcvdEAJsAM5gpiNRpo8K5Vu1etFoIJKIK5QKOxuUNQ8NaqVavW7oDxu8FcQUGsHjQEK14lDuMXrgIrFsaqWFHwF1B2vRiMnwjmCgphVcwiLQuUXY1QvAvIvbjRAXukzJYGyu5DKH4N5G7ciT1SGCrl9q5aeQ7h5jezVt1+OB1HfIfJHbxbfmYrjBt9pvyuzMNUHIrZ953ZfexcAozL9iZn95nXBTgUsya+OXPmRACc23PmzDmxAFzpLmzfmXOtCG7EmzOvU3Gn0sgOkFoWYwUmZVCIRXRMJZiwGUGJTYDIXMCy9///jwZEKmaWv3t3owKxGUzw7n1honOjojSOFIEVmDiPll+jgHYAAIqGba/zsaXzAAAAAElFTkSuQmCC",
    "kikolow": "iVBORw0KGgoAAAANSUhEUgAAAFgAAABYBAMAAACDuy0HAAAAMFBMVEVMaXEjGDYhFjQiFTMnGjgjFzQhFjRSNE8iFzUhFjbb8/1maH/C1eKkssLQUWmIkKKGUGNbAAAACnRSTlMA/m4Q58ZF/JgpCQGiowAAAAlwSFlzAAALEwAACxMBAJqcGAAAANJJREFUSMdjYBgFo2AUjIJRMApGwSgYBQwMzAYkKFYUjFCbQKxi3zX3tws2EKk4+s6qVWvKiFRsESK+a40bse7gDD91UYFoH+5aTbTBFr5rSrGHHhtYOBnGNQM6wnvVRxyOaARZmCKBxGX5tVowQhlHDASlqQoiFAsGKZ5ateb+FqyKmRwFBQVFFJC54vvvrFqIPQqNAgVFlVG4IhEh4qW40s1MAwyuWcKAJWMjZRKSvHsJ8Ymeqe450YmHgaPueQNtTGYIcSUhNNgSRgu2UTBIAACoTy4NgRHzjAAAAABJRU5ErkJggg==",
    "moon": "iVBORw0KGgoAAAANSUhEUgAAACQAAAAkBAMAAAATLoWrAAAAMFBMVEUlGjWDfV8hFjT/9KMhFjQhFjT89J3/+Jn/+Jj/+Jn/95n/1VlrVkH/+ee0lVLlvlQmUA6fAAAAC3RSTlP+A0r+ms7fMWKzh9TICzsAAAAJcEhZcwAACxMAAAsTAQCanBgAAAE1SURBVCjPfZI9TsNAEIUfwabBJGQVB4nKtsIJLEFBk0RJb6McgjZHoKFHHGeisD0BCsooUnqMoA8Fsz/etUAw1erTzOybN4Pur8B/KJtMJ+MmEkOoSD0SBbCqEDayCjzvSIapRwleiBYY+fYCHSKSrcaPSZSrJC6bWyTw9Eq05aSTG4viaHNJpDqd3lmU7HPSUr36FxYV72tuFfDr/twggQ3/98mtbvP8WqNem+tou2fQXKH4YK1Q2Sg8PnKobp8YxIVOhEGqvZNqkBZRD6SVstTUG50c8jjeCP1jWxF24sqhXqQRSczG2WBa6oEMepB6Iy01Nt4sq2S0wkihYYdcLGAt9Ii9NUY/1mTJ3tp17Oqk0C3Nsi+U9WpjRB9MKgT+AM60JISNM+kO+E4QpD/uK8v+vMJv4aim/AzGaloAAAAASUVORK5CYII=",
    "bat": "iVBORw0KGgoAAAANSUhEUgAAACQAAAAkBAMAAAATLoWrAAAAMFBMVEXwsfPhsfz+rd/yse72suzrs/f2s+3bh89hNJn/RIWOZLL7jMX/8ZW3id38bKrTvZaF1CThAAAACHRSTlMB+/e7hVQr5WWWB0MAAAAJcEhZcwAACxMAAAsTAQCanBgAAAElSURBVCjPY2CgAwhOAJFsDkhChmIgMlAUSchWMICBgVlWBElItleUgVVwhTCSkFTHRQfHGx2XoVw2Z2NXqY5eQamOjoUpxiYgi4y0dytJdHSsXQEUUtq9SZmBIUlv5szZQCEQaNw5c+YjNQalmahCM5UYnIDU7BsQoV4QW4WBBahxEkxIEqgR6AWjmTMn3ugAGt7V0QUUAhrPEPRy5sQV/ec7Ov786JKbOU8VKMS0Eyi05kxHx5lTHXIzZysAhZhRhQyAQiyayEKTHGBCELPgQnq7N0Jt7JDeDXIDA7OSsiLU9V1CRkogs9gCGFhgQgIMrAmwIIS63gARhI4rwEILAxBCzFJgIeSAZjC8BVIkhizEKih796JwAkrksjoLmiTQIxUxAADGmpCO+4rW1wAAAABJRU5ErkJggg==",
    "tail": "iVBORw0KGgoAAAANSUhEUgAAACQAAAAkBAMAAAATLoWrAAAAMFBMVEUgGDQjFzUhFjQiFjQhFjQiFjTuYib/3If7xHVNKDLzq2PxdjaFPzHyjUmoTjDSWiqnx+vTAAAABnRSTlMC/nExrtydoQ9gAAAACXBIWXMAAAsTAAALEwEAmpwYAAABYElEQVQoz5WRsU7DMBCGQwg7hnqwFKUN8ADpwN4gXiDwBCwuaip1vIgCY1OVyQsSbCwtA3NadeuCBIiVCMHCioIQS2fOTtOYkUzR57v/v/vPMP7zre4EhO79IT5hV4JsaMhn35zzjBwsyS6bI7kdvJNa0UbukfBjgNeidc15kygEiIS3UHqGC8lGADcNRUyGLQmiFOB0U6GVKj53EY0BTnIx/wnwH1ETxSrKT/YB5FWgkOWkEr1oqH4pCQyVfKS03M8Cocu5cgzmU4l6nMfFXIzziUJhv39HlaGNq8SqKhP52qad2/c6glTyIEwHUQuHmNHtRQwKhRC1qVfEZ9oTnDLu/hyWsdvNKOHpcFYrc8cVz/g4EV6JAqnd4kK7jvul0tKRXDtCpDVazkhG89HQLs3k7PxoXT/1I6BnW79+vSqj71ANmSyV0euzGu41DLIHoukbFhOEEKpXGQHd31qO9Qu1x5XY2o57xQAAAABJRU5ErkJggg==",
    "stars": "iVBORw0KGgoAAAANSUhEUgAAAGgAAAAUBAMAAACT0mUoAAAAMFBMVEVMaXH//PT//fX//fX//PT//fX///b///D//PT//PT//PX//fX//PX///f//PX//fVHCrfbAAAAD3RSTlMAQb5/d6k4EVnG6pHLImbfa8m0AAAACXBIWXMAAAsTAAALEwEAmpwYAAAA5UlEQVQ4y53SsU7CUBTG8a9FCgNDGXAzEEeW9g18AAbqzKBhctPJFQZ26XuQkPAAbs7yCj5C24DU5ZNT2+N4TzhD88/vpid3uMB5vBDN9LVc6I80b804zHQTQyMiynUTR0b0qKuGzIzoU1dFzC34utptyZ+P95vO02RMcjP72jsQU9ZTXDXF2IFQjfV/NzZaQNWNjZ6xVgv+qWCtFsRC8luqU52/GBDPkkepoDp/NCDeJE9S3ep8aUDc6U1b/9d3IB6YznmQarO8jpgYEJ8pMC+lemWIIFobEPfyGVRL5Ql7iQEvmF96ioSKrKW5wwAAAABJRU5ErkJggg==",
    "rubies": "iVBORw0KGgoAAAANSUhEUgAAAGgAAAAUBAMAAACT0mUoAAAAMFBMVEVMaXH//PX///H//PX//////fX//PX/+/T//fX///j//PT//fX///X//PT//Pb//fVg5Lx7AAAAD3RSTlMA9hLlBr3TRI4kc6MzX1h68vECAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAqUlEQVQ4y2NgAAKuBQwwsArOIiT4/i+Mxff/ApGC7PIfC6DMwv/iRAoe/P9fBsLikf//8QBRgpz2//9/ngBmTv7//78lUYJqQMH/RiAWUz6Q9VmBWMH/3xRggv+TiBB0BQv+D2FgYIkHs746EBRk2A9h/mZg4Iaw/m8gKMgBFfzfwNAPZf0gKEiWJrKcR15AQESRAjKJCEGyIpe8ZERWgiUva5CVCUnO7gDdIrJSLzoLoQAAAABJRU5ErkJggg==",
    "leaves": "iVBORw0KGgoAAAANSUhEUgAAAGgAAAAUBAMAAACT0mUoAAAAMFBMVEVMaXH///z//PX//PX//fX//PX//PX//PX//fX//PX//PT///f///T//fX//fX//fXyievXAAAAD3RSTlMACl70psTV5z12+SgXtZJU2YOIAAAACXBIWXMAAAsTAAALEwEAmpwYAAAA70lEQVQ4y53Tvw8BMRTA8XcXIjkiYjBYWMRGiInFyMRgZxEjicSK/8BotBn5DyQSZpPF3yAS5+cgT9tXXV+j0zefy6XttQfw94jkjsMF5fbcK1thvI2IA1lORtTTBt2xKOzIzMp6WGBEvo3YFLlTdbfAvSqsCuyruvHoEOIMIEH15jFKhROAC9WLxw2VH4OwxgKL0MDfmgNo1sygszLTJ830HLoaDwB5qg+Penf+2my5wmOQ8iqOgY4O0zyGzLeH8e9AWPRUFeXNUhv10xaYUttcy8us8GSBKksT0M/9GlggeKPWPEY/2LJbn4IV/jO+O1kSzkHY4nYAAAAASUVORK5CYII=",
    "koiTail": "iVBORw0KGgoAAAANSUhEUgAAAC4AAAAuBAMAAACllzYEAAAAMFBMVEVMaXH+yZz+2K3/89b/5sP+uIj7bSz1UxX/06v9oW75iVL/5sP/787/4rv/byb/rHMUSMHgAAAAEHRSTlMA+PXv8/f7/iT6+nm2SYa2LS7fFwAAAAlwSFlzAAALEwAACxMBAJqcGAAAAUBJREFUOMtjYKAx4MAh3my8A6s4r7HxCawSR1yMN2ATv+ziYoNNnMVISfkAFnEelyAlH6ziWkoqWGzgdvFcKGiNRVzJaZWg8AVMDwipSKUKWmBqCFRSXD5VGVP8opKiZFkQplP5A5UCw6uwODVQUFRweRKmhv6pgkKu5SINGBKvVk5V8azywZDg+LUsS9gw1en3DXSJV2nlU4yjguLQdTxLSy+vclbLQxNuSwOKl1dOQxPnKweCScYm0+pQxZ+XZU50NkpPdXqBItw7c2qgilb5In9Uh3LcnxkoJFaW6I3uyK2hglJlWRgBxPs1UDRt1RSMqOwOFJq2aqUtRuh0C0qtnBmMGZEblWbOnIoZjxybVENDhTEDmfeQaGgQlmjndhIUxAx6BoYWJyVnbAl6swvWDADMF2ex5iObHSTlOxoDAGDgWNj0T6/GAAAAAElFTkSuQmCC",
    "koiBody": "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",
    "koiFin": "iVBORw0KGgoAAAANSUhEUgAAACMAAAAjBAMAAADs965qAAAAMFBMVEVMaXH/4bz726P94rL/zKL/qGr/7s7/ikb74an94an+0Jj/wIL/cir73KP/WxH9pGPZ3pJ7AAAAEHRSTlMA9Mrg+/f9+kYa7PP8hP7cfP+KpwAAAAlwSFlzAAALEwAACxMBAJqcGAAAAH5JREFUKM9jYBjZgPOSEbqIsqAwmtBlY+NkVBGmVauWJaEKae3enbYJVdHW0LDUvShCquXlaeEKKIpqzoSlHm1AdoDOuyMi+2qRFU2qKRFxKUfWx6EaIujiGjQBSeiWo6CgiBeyokmCiYKCjhbIJjUbGgoaa6D5uKNjwqCLGADG0R3GRm1dwAAAAABJRU5ErkJggg==",
    "bloom": "iVBORw0KGgoAAAANSUhEUgAAACcAAAAnBAMAAAB+jUwGAAAAMFBMVEX/vNL/v9D/m7//r8b/ztj/wdL/zNf/5eL/x9b/y9n/irP/dqf+YZvxTYzwfm3/xWABhXkAAAAACnRSTlMB/v7+/VfA/oUfPSLkmQAAAAlwSFlzAAALEwAACxMBAJqcGAAAATZJREFUKM9jYBiMgDUARHYycExAEjOUAJElAe0JCMHAclEgyeLi5uKKEGx0BmkPFBQUFEM3srnY2Nh4AopdU0ObipSUlMLSUhFi0xyNVoHAYkd3hOIpjkarT+/evVtd0A2hkgMoePbMmdOLDJEcwCqstfvs3bundymLwsU4U4S19hwufntml7II3Ca2EqDg9fJ/d4CCpXDdjoJaey7XAwUXGSK82uhifebe/393Ty8yQ7IoafWZu+/e3tm9KADJRxyrdp+5e+f0rmXI3pystHrP2TO7lxQ3IAkGGmmt3nN6lZKLAJJgo7DRqt27FhkLeiIJtjgaK2ovUjZ0qUQSbE8TNNdSMhRLS0C2idNRxDJZEBQcyI5ycQzgEAFqZlVCCv6WTqAA0EGcSgpYUkGTKrak0TDQiRMAt+Zjr/EMwRkAAAAASUVORK5CYII=",
    "koiBow": "iVBORw0KGgoAAAANSUhEUgAAACMAAAAjBAMAAADs965qAAAAMFBMVEXcwJT35rzXsY3FkHD4yYe9dlK+dk62Yj37z5ovNTr/89P01KT/gSH+yob/rlqQPBgliXpqAAAACnRSTlMB/v3+Zkr7nbriqhX4jQAAAAlwSFlzAAALEwAACxMBAJqcGAAAAOpJREFUKM9jYKAFcMEQYRHEEOLe7YAu5HsXQ+jdO3QhFkyhrlWrGlBFGFetWrUFVUhq1arVqOazABWte/cUWYhp1cLbd84cQxaaqbX6zJkzmROQhaxWAYV+IgvVS63ac+bM+QIkoZpz74CqziAJhfS9e5eW9+5dSwBMxOPu3bv3/v8DkjegTuPYvXuj9EUzw9uCu3fvgHtv4V5BQUHZjaugHmUB8gQvKQHBRSBDBKpv9+5NxsbGRiAGWCcTSIFSaHlpEJgBEgoGKjAG2+QMYoHcEZaWlg51T3haWhqIGV4eCncza3h5AAP9AQAfsWC5BEbi4gAAAABJRU5ErkJggg==",
    "sharkBow": "iVBORw0KGgoAAAANSUhEUgAAACMAAAAjBAMAAADs965qAAAAMFBMVEVpk7Dg8/lUfJePvtPs9vpViKjo9fri8vcqWn3p9fp6tNEoVng6Z4d0m7IbMUO+2+ixQN9oAAAAC3RSTlMC/v75N2DTcY6gvx91xvUAAAAJcEhZcwAACxMAAAsTAQCanBgAAADGSURBVCjPY2AgCbBiCjERJRQTgCHU04Ah1I0ptHsDYSHWxcbGS1FFjC8p6RqbIgst1jkDBJcXIESYtXeDwWUkB+yGAoRD3p2GiJx7ADf83WuI0LunMCGOfXvOgMG+HXBVSjCgChe6CwNX4cYb2+jaGtve1TE2gAvV/9fW09PepP+/ACbCkigofO7dO31BwRSYUKEgEPwHEYJQZZyCgmKJIH6moKAkTNt0BpbKtMwSBpZpEK2OmQ4I37onAjksJSghh8YdMAAAdvZSJOEXk58AAAAASUVORK5CYII=",
    "jellyVeil": "iVBORw0KGgoAAAANSUhEUgAAADgAAABPBAMAAABMjxtUAAAAMFBMVEVnmf5nhvttffd0Z/KEXO6oS/HKRvXxTfqJ1vyC3f6flfndf/qDzP2lqfuDT8vCd/ZAaj9EAAAAEHRSTlMCFStFX3GGl8iTkMpey8e4xrfpEwAAAAlwSFlzAAALEwAACxMBAJqcGAAAA6BJREFUSMft1U1oG0cUAOCVeyrosKv0ouCDtTIGhZQ2mj3IcdIeNClrgxRKd4RxkEKod1wwydFbEG1w5TTxT5tKvligS2sJVBs1F0eG+pBYuUQQ3ZzUuA6BJjI5CVpcURpK+mZmdy0rbqH0mncRmk/vvdlh9kmSXsfr+E/hUSD+wRQR8r/YkQqrKovAEepRfKrq6Kt7UVVX5e6isBpEEK8qL4pEgHajnSc0cKgrJDLTMBbamcoSYRGziCIUPpQqEjF2tBt5TREs9aCuqArLhBCDpULdTgyyREKEHqrLq9rGlKUeQg2fI4RSCgqpHU1FVUISlF6hHJHblLVkRZOQeKVl8j11otYqtsjYowlrqrVHSCr2LOzsyOMLplrXmoQ+sSxQk6Tmvn56gP3N5z80E/QTQIt13Z5phV2Mk+dxwKs/AX6+R4xkJv6LjcqxZrwMOGHdZHUBU7NaM2Bj/7OUHm/SCeuPjXXL2jON2Pa9+CkbBz7e0z9oA366sWFZbdMYLWbe+9DGd4x9/RzDz34GrJqk/FFh4JLs4nDpJWB6XuDjaH3gNwfH10auTdqYBrwZjQz86vTcv63NXaxOWNb8upWeMpMPUeT9S/ZzvnW7isuJdcDHFiAZ3UeRIXtDnmPVSayXXkxx3KCkMo7qQ6ecE1q9MA5NoS6c7rpJ5g1UuBBwcGhsDc8l7lDrunWV7wdlbjmonNj/EZfJC0qvT6XbZOwJ4IpzT5T+tVWsk8n25TZNm2R0NXomt+Jek+Cf54t6KVEtU/rSJPrq8mAH+m6d3houkb++pPQOMfSRrcHa+T7n3vpi2tZwkWyXSOIhwTreGay9/a57qc9qWxE88hUhF383sI5i32dPfHuApwH1SokkixhQ25n27bq3+mxsOa/lY0WcNBiqjQWl4TZt7KAZbQawAjc6ElaDN+Tj3zlYWQ7d0zIxDIgYBu7f9azYqb27al49sxiLogq8uoM1VfFPS8ftLTVy/px6cnEFcQzlAsobs1LPJreeG5t1mCYLuwg14B06mVNkz+w3dkvvgsyG1NIiQnoYxtAXiuTJ5W30Z/kIu59R1UgNMCcDvpkVe13q4zMsn1dV2ExAKUCnaanOj753iX0ovTkYcdBPUULQKSt5OYZC/IlCm7DuK8C49cuS/65zBH6O9QAb03V4pXskuybfEP/ZA5lNa794upo7wLwMPQXxzIWuMS3O4oH4Uu/rUrEvserNHvXX4e3r+OX/jb8BYcJricNpCDUAAAAASUVORK5CYII=",
    "jellyFrills": "iVBORw0KGgoAAAANSUhEUgAAADoAAABSBAMAAAD3MtosAAAAMFBMVEW5sPmus/rvofjzt/qzau3MmfbFj/PeePHWjvWs2/zQz/ujQdvor/mO4f9k1v6V3f5T62O0AAAAEHRSTlMBIez64+1J5nrm9MaxW9+fak2JdgAAAAlwSFlzAAALEwAACxMBAJqcGAAAAlxJREFUSMftlLFv00AUxt8xWKkaiJMBtVFoqB3Uqupki5o1cEFIWYDmGNwlTRiQulDHkocuKV2iiKEZQHKlVioCRC2kQuQ2Q5fSMABiKGMWCn8AUVgZgDs3kXxOVImFKW+wn+73vnfvu5MOYBjDGMYw/n+gXiKyz2KAjuWj7BdFq4BEtB+g98VMGWCUVNKwd+9iOtC4Aq6J06Muzt5awiYu8/TmA+xmReRibNIsJ3JU0F9k3SzdgBzgJQfjPE/fE5LZZ1XPqZKQtzwlC5k39B8irp5b2JuNcjShmnVWHyYHbi5VP+RnDimWxLQJY6VhWKU7AUeqdc3rcaRdX2mocwGtKmnMRUK2SlPG4ueAI1kz2AnEFLdEuxRWeXFBkZjHc6qlUSpM8+KwakwyqsiWTJsU+KMEWVFofVMrmWw8YZqnMWW+TI3Jyl1v4Ef8WSLZmoRCqqQ1PGtj73hxUZPEpimp1mWv+ANPw1dvVGRjeU3yKDzmpw7NOEcpNV+c8qxBLHCJMpHwLMTVjOcmwXsSZohWfwio6RwOoKFPz7Qr3mW+Zk3DPA078zlmNeSQV/00bjuYUeHjxm5/56qtE3braDvpdCjlZhaczape9ijYOyLEOb/jdqeosxX0FFp2B1p+iuzvUCW3T6mwsQ5//NILWwCtJ9uM1gBGdtGmn7boIJGd9S6NtIWaD573Sn+9ZCldR230xS89Pp2M2oj8pFkb+qQwskVbJ1nhJT9Ndrqea13KxUTX3Dg9QyQG6dfuCmofD3hxTnr1v78NoD0tTPwYQHv70tZnUTg566X7p/gLiCmgWUZYpU4AAAAASUVORK5CYII=",
    "jellyBell": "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",
    "motes": "iVBORw0KGgoAAAANSUhEUgAAAEYAAAAvBAMAAACs+6ElAAAAMFBMVEVMaXFpsP4nyf87wP8y1P//qvda4P9s8P909P/ttvmC+f//rPj/rPj7r/h99v+vxfsSBoQJAAAAEHRSTlMAEC8fSDllhq/Z/Gue+MybMltXygAAAAlwSFlzAAALEwAACxMBAJqcGAAAANVJREFUOMtjYBiMQJQINXtwSwkKQBmMOJUwKykStEHoZzJhNXM/oVqJTU2+M9gxSsq4vcJoZAhiMeUVCRAKEqGuRwKEnMXskURQDaMR4SDAE4LEAGUi1DghmAJEKC8mymJhQ5xSoTCfqTjhtG83LBh9rxgQDGrPKQTV4LOLGDdTBQgRocaMBPPM6VceMBKRMoyUCecKjSf4okoYJMnstQyPGmYVUJJmVC/Co0aoqkkA7B6gwgBcarqaYK5lPYDLLjVnAv4BGmFMINEwTiUieAMGZSXAAAC1bBo4KXdD1wAAAABJRU5ErkJggg==",
    "sharkTail": "iVBORw0KGgoAAAANSUhEUgAAAEAAAABABAMAAABYR2ztAAAAMFBMVEVMaXEiQGQ4YodEdJhRiq6O2+8fPV9GcpA4ZIhhn796wdodPV51vNg6ZYksT3UXMFD9XGWFAAAADnRSTlMA/v79/vyxIHX+/j2dsgm8DPoAAAAJcEhZcwAACxMAAAsTAQCanBgAAAGGSURBVEjH7ZSxS8NAFMZThFYoCqcggpDgS5cuhfayVJBCSaAIOrWI4iAIOqmti+BicXEQdCgFdRe0U9Q/QEcHNwX3tFQXT1KhOHmmFrfkyyYIvvX9+L53d+8+RfmFug8DdpZCgLg1H0Jcn91iYHCqVIZAbKUeYnKVLGGTKJ3ik8QpieccIh1LDBJlQyTyiRk8xSOZWGJgzsAScd4yG1VEPGRM6xwBh3nDXEASwy2dW8cIEE1uIImocDi3CgBgKufZYhUATOe8PosAhyhRfAockrERIrJqdgAQ6QN6Y7oMAUouFvyJiiZV55soXdz5IRWmuYwJQWSc1Bwf4LJnIRhTHZ4Srz7AkXT1DKUEU4UQLz7ApuxMip969gV0t99dP9j2O4XWyX322u39gJWTTa3n3g66yKibdlFfiby/edegBr/2DUnG2FrwvmzkPIFxECGj0gNssHBpCQ2ULW/EMfivpJTo18RyUk7AeNCkC4NwT8plBTt84BSUXZy0u10bB+2qrfzXn6gv8fWUMVzy0SMAAAAASUVORK5CYII=",
    "sharkBody": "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",
    "sharkFin": "iVBORw0KGgoAAAANSUhEUgAAADgAAAA4BAMAAABaqCYtAAAAMFBMVEVMaXGe0ud+ttFRfJQtSGMSIzwUJTySyeCHv9dEYHgQHzZPhaw/bZUuUnhhn8EeOFfHx8kSAAAACnRSTlMA/v4rYrLm1aLYSZvz6QAAAAlwSFlzAAALEwAACxMBAJqcGAAAAOJJREFUOMtjYBgFo2BIAGOcMsztgoIFOOQsBAWVlBqwy5mD5HYF4NKn9+7dL6ySLIqCQu/evVnlgE3SSFDw9e7du1YZYJMsFJTbvXv3raVYfQHU+Hr3nlWLsUmygzXux26loaDO7jNnsJvK0Ch0es+Z86sSsEoW6pw+c+YXdreyCO7Zc/f+qiVYNTJJn757dxV25zA0vjl79xcOjSxKIENxaDTSBsklY4/kR3vv/1qF3Y8M1tpAORyGsuw7D5TDHssM3m+BcsHY5Vh2/1q1DIc+5rm/VqUa4EhzbmmhBiM8swIAnaBZLr39rjAAAAAASUVORK5CYII=",
    "wake": "iVBORw0KGgoAAAANSUhEUgAAADAAAAAmBAMAAABwowUyAAAAMFBMVEVMaXHA9//K9//C9//J+/+++P/J/P/I+//D+f+29P/G+v/A+P/H+/+n7f+n7f/D9v/Eu/5RAAAAEHRSTlMAEwMJTx8nXT42fC5xZJW1kyJTewAAAAlwSFlzAAALEwAACxMBAJqcGAAAANhJREFUKM9jYBhkIC4Ah4SFAQpXOwGHOlYBEGmMy/ydBgxMYrMDFaBcrwKYBHOEu8tUBbg6Ziit2r7GUwDTGGufVd8UUKxdCyLNfJZPRFPJfIOBgbF9eSMWtzCllGzG5kZrl4lYRE2ZMlvBDMbZqBKKolCXcN9FDSNm0expAjjCwbTF3SMRh5xY1ZmKYAhTAVVGlDmjankrSNARU5tZ+xo3AzQfQmOTccsZV7ggI9BNjB/gjkwpSYIyOScg67WcxJTRhmY/Ay9QIPYiUFcgmk18QD6TAsPIAAD+OyeTmfvkIAAAAABJRU5ErkJggg==",
    "glass": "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",
    "gleam": "iVBORw0KGgoAAAANSUhEUgAAAIcAAAAwCAMAAAAM9pn1AAACbVBMVEVMaXHh9f/a///S8P/t///v+f/1///l///h///l+P/X///n///2+v/////////////6///9///9///6///////////////////////////9///////7///////////5/P/P8//8///5/P/Y+v/j9v/M9f+////V///U///b+v/Y7P/i9//U6f/////////////3+//v///////////39//////+///7///////////9/v/////////////////////+///////+///////a///i///U///u///i8P+q///k+v/+///9///////+///////5///9///8///////t+f/7///6/f/////9///7///////////////4+//////8/v/i4v/////////5/P/////////////5///9/f/////////7///8///+///+///8/v/////////////8///////6/v/////////////////////////////////////////////////////f///k///r///h///G///W///m9v/g9P/v+f9/f//k8f/k///a2v/MzP/r9f/8///8///9///7///8///////4+//5///7///2+v/5/P/6///z///8///3+//2+v/////////////////9///////////9///2///6///6///x///8///5/P/////8/P/6/P/////////////////////////////////5///2/P/9///x+v/9/f/////9///9/f/9/f/9///9///9///9///////////////3///1///////////yL3bAAAAAznRSTlMAGhURLDE1HiMoDQs6CL0GP4jbPgQBAwKaBZKLS5cNYAU/Wg8JCAQKBg4NFAwLhpRGIC92CpyaUKUOj7na7fsyWBBjGAcRDA8RAxdkQAdMrSqCWrwqRko2PFONUjtPcX4JkSFWFajLMIUeq0Rtxq1e2a/UddN7v8T3QxpGJn9agrVpERATDRoJEx8ZMAITHQcFGndckE92oE0sVDxYORdxQD40ekhhl7O62Fl8czlvZHt6Zxco4iNec+qyX1jWN9EtvqWru7jlqaP+3EQ37xjGG1cAAAAJcEhZcwAACxMAAAsTAQCanBgAAAI8SURBVFjDY2AYBUMFiFpmZhcf5yu3PiEFBYmC2EGggwAe4BMaJgMBfuYyoT4RcxelByTN0xUlzhUmB4yzio6dPAcCtkLYwcq0YP/pU6ZN9hHGBkKnBnnnTAqU1jeTQAbLEqX14ud7z/KZ6exL0BUJ6Vb7bWxsTtlW2NlVnC0pP3K08PAhUzMpq6iMjPiNxes2rVdKjjXgIRIsXGBgMCM2co6SklK+PAgEzYk0D5vNwxPijt8Zm3fnFhTsPWhhVZqTb376DBvtQIAubleIG64pySvds4+VHqB7Iq6EImq4avVaFvoBQ3Hs7mDkDOGkK+jE6hBlDrqDNizOUOtjpz9oxXSHKyM1gJd2i4e7po6KqoakgpiYp7i4qKi4uJiYmqRkf4KJlrJHr7YXsvIuEXRnKDBRBDqaNbnbNdSIKStFxTRU3DRdtcH6uNBldZjJBMpa6i4TesioPjwVVHWUmdGSqjgX6cBNXVVBTJTCugxNvyQ3KUBdxUWSUhdgB/y8xAFffkkxcVHaVfX8BICkpIiYOA0dAE/DYmIiGAAoCLJcVHS0TTYKRsEoGAWjYBSMguECwk0GgytSNsQNAlck7bDOsxxoR2xL3bqzxNpoQN0gFxFnkWsHHPSKGTAnNIXX1VrwgUBZ2q4tAzACmWK0ZOlifX8+OCjczksnuyUdq2rsK6O9jfXMslbwoYAV+tG0dIWcnHOmkX2MYrWfg5OxnjQEyIKBaepyiBMaTOsbfeQGMnmKWzrK6Y4W3UMMAADyDafcqJgN6QAAAABJRU5ErkJggg==",
    "shade": "iVBORw0KGgoAAAANSUhEUgAAAD4AAAAWBAMAAABqEDIsAAAAMFBMVEVMaXH////////////////////////////////////////////////////////////6w4mEAAAAEHRSTlMAOlJsQzFJWiZlXwl0HBgSWvvN2QAAAAlwSFlzAAALEwAACxMBAJqcGAAAACxJREFUKM9jaA10S6qabFnkGHF/AwMEcL8ITFp8xnhWkZqLIMOo/Kj8IJYHAGPy39++CgIWAAAAAElFTkSuQmCC",
    "surf": "iVBORw0KGgoAAAANSUhEUgAAANgAAABABAMAAACKO6TwAAAAMFBMVEX///////////////////////////9MaXH///////////////////////////////+sI7h7AAAAEHRSTlMtNTxDJFhOABxuY30UmsH28V7cMgAAAAlwSFlzAAAD6AAAA+gBtXtSawAABIZJREFUWMPNljFu41YQhkeADkDyBqKatCEBFalUsNAFqMJJKsE8QYA0KQ0sC7UpqK1diDdYEHKTIlvwAolA5wTWnmDt/P/MI6XdJikGQR5gm+/545t5/8y8ofz8Hw75Pxnri/0/7vGvma+N/fK7/f04i+b1+rvT29vbn++8GPnhFvkNi8Ov3y6//+uN4/Xl/Hy5PH/2YuTTH9/0fa/ITz++nrthuHx6vQzDuWua4+ml67rnwYuR4Zm2Pw9dc3o7Nx08wHgZwOLXhwZQ9+TFyBOe8XDC8mm44BG+dN17+HNo27Z5r5QTI90TXRhInT80toi/GO1j2R7VJS9GFGxoXIdC6kzbluUdIdPAgxEuNwc1rkMdUuYxQPaqByN2Up2PLvGd8k4hiG1auDDCc3NehvNztS23pQ1dPHgxEk5a2VwlPzxuq+reoKMuOjHCp8dyW9n5NcBtWWFM0KH1YsSOCQ/ujk3IHjiUrwy6G8VxYaTSk04Q18vtLs/H87cHddCFoTHM+dM2mj70L8/z1X1wiQ46MULjBupJ9aUqT5eAWnPJHPRghMYDdDQ1qmp3A40OejCCOVwqAeGkLUKKd64Qk2m782IkS1MN4r3JCjU4rhAd9GIkXSRcYK0jf6AyPMzzDG4CGpV3YiSNA6RZs8sWcWpOsUCCg17M1RhlrXZpjPkEVXmGVzIvBsbiEeJJF5HEt1Cqw4m5PRnDvBAJ50e0t1Qj5kY+zDVBWCl5FovMkFY7Zu491ZA4Sb0YgU8KVTsLs0GVlSjVELrtw5ixymII96IAqUsV1Rg3cmBGYzg9QpzGCq0q8y/PIikw92JEU8ZiGnN8AaXRvFjPEi9G8gmirDdQqmoQSr0YM7YKMQSF+lAIVYp0lutGDowZy1e7fCHFWlQBDWxmYhTTRg6M5FA1s8ooEMQRsuSNgtdOjOQoBd7QjCGgBDdBCjlMDVFo6cXISluRxZDWOfJc1ShIEfJi1Jgmq1yhJdXgVJ2yjTwYypjF0SxA0DlTl1SNIkBeDI2lo6yAlrl1A6ixeTCIgfZhmPqI4dog7UHpArFFTtW1ZtVMW4ULo8ZEZSXEWycNlUEo1IsTg7sxI8STztcBgr4SoCTW/u7D8NaHrHXIGIUiU14htvvEi5FEY1g/XKEF+0GA2IG5kw9DNSPMAfHUDKyqgbGZIC+GeSIK4SFiVmUjhIE2hUp1Y3SMUGyfSVRDGfQ7vBO5MnODEuZqYnGuv4Z8GCRrYdAk/bzuNdC8vHF8vcZdGNOVUEwoSN9/tKxSKEjvwIjKyvpQmU36/RXCm3jJiZEgK7MzG8tQoRk+I2axxdmJkX3IGNYhIJMekH0hxQlL1YsRzIs1mjY90jgXV4guaZydGOn7emw3uHCKzYPGWYtev6E1zk7Ml8a0LA2aGWRxdmJozO5O7XSbWgMNcoLmupELo8Zm+rUcL5Aw+94CzYtA44yx92JgzO5O/WSeb3oGeoLmdmt7MczGNfsoBRAkFSExyBoUN3JixG6YcP8XCo1Fv2CDAlV7MTI27SnOAcKiZjT+v/Fi/gZrAmMFmR86TAAAAABJRU5ErkJggg==",
    "far": "iVBORw0KGgoAAAANSUhEUgAAANgAAABABAMAAACKO6TwAAAAMFBMVEX///////////////////////////////////////////////////////////////9Or7hAAAAAEHRSTlMBGyQKQi0SOzVfSoNzlL3dsIOktgAAAAlwSFlzAAALEwAACxMBAJqcGAAAALVJREFUWMPtzbEJwlAUheG7wmssLK1sRXCAYGVvb+UAaVzBFQJOkA1EHEB0g5A4Qa4b5GkStBFudTmQcP7mwbsHPhHm0vReqWpxS/9PqxDCxHPzjNoXY31Odt1xMd+crp+Pvqbw2khd/mqHjeordo9+vyv12kgJTC7AsNgDGBbLgI0Yy4GNGFsDI0bMxg7AiPlgR2DEfLAtMGLEbGwGjBgxGwvAiBGzsT0wYgPElsCIEbMxNrjeMNcO8v4v0scAAAAASUVORK5CYII=",
    "foam": "iVBORw0KGgoAAAANSUhEUgAAAQ4AAAAcBAMAAABi9kyyAAAAMFBMVEVMaXHS///a/f/L/P/a///D/f/F+//Y//+v8v/n//+e6v+d6//p//+d6v/s//+d6v+khUxcAAAAEHRSTlMAKg8KGAMeIxY3KzZDc3NTMblMvwAAAAlwSFlzAAALEwAACxMBAJqcGAAAAVtJREFUSMdjYBgFo2AUUB8wK6kOBsVcu3fvbqCzYtauVSsCIGru3r2rwDLnzEkFDgMG5gBaKs6/+wtdNfe2ji4FFsmZExXYAhhYGdhdGZgMIDK0U8z/LaAfGCrGUOczvnv3TgHCKjJWU0AzhnaKoWrOnDzjwJS1e5kBO8iZ+AFtFAuCgKRgiikD94qOLmh6YUqGSTPBHR6kklZIM8XlDJBQY7UoFIGwOCcwBCWKKaCoZi9WKRQsc1I2pp1iiBhIYYg4OMUwuQmKoWVnk5rjTgYILu0UMwsKlqV0tE10AQamuBMswzFrpAuCFDFnGKCUOjRTDALGSi4uLo4zS5SNQ0ODjZVa0gUFxVOUA7CnKdophhUzGm7lheLlZSlNBBTSQDGLAyYLJ6CdYgZWLO5jwlLMMBvQVDH2GtAA0xNMCnRXDAHsBSS0CmineEAAgaChl2IGRoFBoXgUDDYAADaktul2j/g/AAAAAElFTkSuQmCC",
    "spray": "iVBORw0KGgoAAAANSUhEUgAAARoAAAAeBAMAAAABe8wrAAAAMFBMVEVMaXGP2v+g4v+b5v95yv922f+V4f+C3P+R4//6/v+88v+o6//d+v/w/f/f+v/4//9o754dAAAAEHRSTlMAFStjCCBEOFHwlnmj2cBn3STyAwAAAAlwSFlzAAALEwAACxMBAJqcGAAAAflJREFUWMPtljtIw0AYx6+xVYdCbAUXBdtSnBSUgoM6lCLOXdx94WMQnRScnEQEV+HUxEEQ+7BQnGwXH5PFtNBBjCQ4p5RaF0Go1S996WHq5F0d+of76H03/P58908ThJr6XZzjPxn4X250TTfMSpdB77lhboo/Oh/IiVBrB3MnpimE7EAnm+or1KVL5m6se1BWVHIMVvUJ6kCeuRs+DeVdJcdQlNU84tzwi+XTxcHyORCvCkRouRwWDpFVd8hyPLx+K5foVsa570Po0XBOy3Nwe049REys6FGxA8zBizksXn07CePsnXQAYzEdwm7Zy8CM+R7KLVjiL5S7JE58MVskORMMC9fgRoFtL5PZvMCSwE2/nAhGBGWwdrAhB0GyEkUubzlbLARRMbtQpyTocOGk2rZE9mEfETVlqFDJFgvpz0uqUxK1DNADGX+l3R0IxePx2GNME1Jedm9QAJkLshg6K9H3o5U8jYbjFUVknH1L25iYsQ0cJbGQqaIT5+Uct3tqGvPEkhrGmP6fDg8UMRvy3HzBN0sHsx5Cx7D81N1YgDJCgof1fts2oZ0HKHPU3UwAZfeURK9Cv2+e0OIwlAXqbtaAMrtFomdgZOtGon1V9ah2l5HclN34DKlONGksuq8qcx0qshmL7jepqQ4VjdcRVTcNgTb1h/oEALwAJN6xUFEAAAAASUVORK5CYII=",
    "bubbles": "iVBORw0KGgoAAAANSUhEUgAAABwAAAA+BAMAAADKR2aaAAAAMFBMVEVMaXHJ///J///S//7N///K///S//3M///J///+/fLJ///N///k/vnJ///9/fLo/fgewTUJAAAAEHRSTlMA/u0JGEIsatD8s35Vk6jxTMHQHwAAAAlwSFlzAAALEwAACxMBAJqcGAAAAQlJREFUKM9jYCAGMKPw7Ce2IXNPzltkgMStf+IYgMQ95BCYgMS10NJCMXhvAQOtAU9TN7L7Fl7f1ILgsevNYelCcJl2zmMIdIBzHcOfMRgifANiInmOYwEDwyaE0ayyBuziyD7XUNyA7NXTJViddw5FmG3mxwMo3LMNyFxRdgVk1R2XLiBzfVcbUCnMXJHjjMHqo5QDEvfmvIwFSFzNeWxiCB6LzGFmUSRZbQZWESRu4dYiZCezK2qjOJmF+tHPWo6cHNkalSSQ/Ja0jCFLDcFdcfIBMyI1sIi+nIKUGliF8zYgRT8byFuOcLOY1YFEEcIzmxIY2LQRJnPphl5EDrQKwXYUVxrjdD8AVqg7ZTFVRWIAAAAASUVORK5CYII=",
    "t_koiTail": "iVBORw0KGgoAAAANSUhEUgAAADwAAAA8BAMAAADI0sRBAAAAMFBMVEVMaXEKFzMHFTIHFTIHFTL/+ef/TyX+z4b85b7+rUn/iEH9t2pLRUd+e3m1r6SseENDr70aAAAABXRSTlMA/rgvatDkeKYAAAAJcEhZcwAACxMAAAsTAQCanBgAAAHdSURBVDjL7ZSxThtBEIZt3z0AY1wYdAbO8AAcyQPYEa8wkpXELjfK+QHOEvWalQlt0AFtDryiRSi5wro2IpGooHHhwgIJKFwhRMOc6bhZtzRM++38O7Pzz+ZybxjW+kxcB1hbn4mhWDPiAvxLoGjOd8e4C0Uj9v4jtmDVhG24ktgEo7xbVhJH80b1JaVky5hecDpK4WjFeHlPIjZNxVuw/QsRkxUTHmvCo5IJy+4pGnuzAT+3KR3mDZUjCkofFQ19I3b9VJ0tLk/4i6DiL0omcYyExK9QY0sbk7r4ho2ETYeyUkqIY/WDnasHN0r1hOiohJO3oULpkfDVLuvLOlQ6aicSbXVHxsy0Z7ngXAbBVtQO7oF5POJwHdCBsyC4mGMxkWkwmMSfpozOZOe+AZVp7u9oj8EWOHEa++J7PDjPtO7BU0ojIQ4G1Njrxt3lkIJoP6R128ws4eML9cND5tE9h+jPlIbAjMxdCMN9kUofMhOxU+2U7oXcvAvQp4v9figHnNm8Za2Fr/VRY8JZ1V3UkaaQPdbo8FcfxPGZbJxwVrHggfYTsfGHNaLtYGs4vI31hN2CQqVJ7wznCbAuzpP7PnxKT7B/nzfN+lit1gyf5sw/t16a+SNv1HLvkYlnZpC4agV5WKQAAAAASUVORK5CYII=",
    "t_koiBody": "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",
    "t_koiFin": "iVBORw0KGgoAAAANSUhEUgAAADAAAAAwBAMAAAClLOS0AAAAMFBMVEWZMiSaNSWZMySYNCWZMyT/+eX4eCP/8Mn7xHf9jjT/t0/9okb837LDXDT+15nJiWnA76t9AAAABXRSTlMB/Y48yfHn1BoAAAAJcEhZcwAACxMAAAsTAQCanBgAAAEkSURBVDjLY2AYBcMGMBspKSlgEVYRBAIhDHEmR8H7/zs6BDHUC8r2lAPBRQM0CUf54yDx8o9olpjIQsTLDzqgafgeCgGxAijiLPIgwYitoaHxqM5y/AqS2NYa2RojguIk2VKgeHVG6LajoSjuZZQDWlszrb06A+gsZPcq/jlz5szLjDNte86cEUTx3Lt3716k9b3IfPfuPbLlTPIdHR1tGSDU0SiMbIVER0dX2ooOIOr4iOxBxVurVm3LWrUye9WqVYLIdgvuWrUybdeqabNWrVorhOKL3bunZe/embl79+6LyCaxiM2cmTZz5rTMmTPnophkKDtzZiZYbuZFYZQQFJS9lgYGF0VQo8lIECyVe1FQAWs6EBRUxpJElFxclAyGQBIHAKaScsQP4P+6AAAAAElFTkSuQmCC",
    "t_bloom": "iVBORw0KGgoAAAANSUhEUgAAACgAAAAoBAMAAAB+0KVeAAAAMFBMVEXMWYPYapbPWojmgq3RW4r1ksDba5fLU4LJUYD/rsr/rdP6pMv/ztz+wGf/8+79uKExfQs3AAAACnRSTlMB+OD5Vf4vxJGYkEQeHgAAAAlwSFlzAAALEwAACxMBAJqcGAAAAS9JREFUKM9jYBiMgC0BRLozsBQgic1aCSRZRNWcLBCCWedAgkyrNmktTIALzjk1AUgmr1q1ajVCP+cUENn6BiiqgGIXSwtYUEJJHWFCunKooc2qVUtFz6wWgQs6A1UZrloVuOYNkglMQMHFUkul1p1CsovFCigqunAXUMoBLtgE5K46fx/kKnGYTewghWve3f0FEoUZygRSuP7d3dtAaiFMP4vUu1er1t69e1F41SqE/532rFptePfur8WiGxsQAVUkKGj1F2jRQjUkb4Icukp61apXIkiCIC+tMl216t1yJMFWqMo1i5AEq4Fip6RALkpAEVzzCl2wSMlq3WGpVUvV1VGCWWvN9kawukwktVqL1ViUNwEZU0MQgk0aQO+2AxmuoViSBmdoAhbRlIFOsQDx34YI79I/vQAAAABJRU5ErkJggg==",
    "t_jellyVeil": "iVBORw0KGgoAAAANSUhEUgAAAEQAAABgBAMAAABWAMmhAAAAMFBMVEVMaXGUbP+2Zf+Bcf+lav9mi/9+t/9+7f99o/957f+Hd/+Ybf977v9hvP988f9ilf+gKycKAAAAEHRSTlMA3Nvb29wZ6DZdY5ic4MSgBReuGAAAAAlwSFlzAAALEwAACxMBAJqcGAAAAvVJREFUSMftlU1oE1EQgMe/uLsJqbloMQiyiBS9CAsKzaWIh4IIXl4qQnC12vbgT0ub0JQKC2qjBzEngwclWnMpCPEHEfRQvAhSc7L4u9BTvUjopVIE0Zl5m923NbAnwUPmkHmZ9715b+bNvAXoSEc60pGO/I8SsyOR5HwkMlyORCrRG33/yzI0FF4VK9JvfE0xzVoZG+4FmF6Q1hdwhxaMXJ+be2lZvXBxOUCW8EezLOt5pQyGRXJw0LKq2rSPJCjmTTTzahIGGaniigyU/EiTZd6HpGk/JZUBQF1NFFrIVkJSLIfestoOcDqV6g5CJcSQyK4xVlUMEBVUHCW5cZ5K32AkTccn0r8Z8rKBp2yNkW6QO9f1UQU5ewSlDvqY1Cio+7SCctFX0XIU458gpOoh/TLvlJcl6aUfHb4nhK3PVIQu4Ixpmn0ApcOo97MVRz0+QoONOIVH+IbK7GErDvb6Z4EFDJoRfYKQ3WTTaOBHRBkyeGr4tY+QoR5ULI5i5BcadCSTYya31eAe6bxPTHOfXqQJk2Mm2G4ERTbNpj3Jec1HHmBkfkCyvg3MxxsbQpnTC+EuwVThoode/mlFXe0vmd9jUwCbPSSO2lH7izwaqR1fZA1sA66odKi/+FypD1Qn97nmSO2Eyvpme3yZkDjN4R8iQ126QAWez3jNggp/61ByFIRyVBsnhErfgRg1SvjFIOSRRGZpPflyQJ9ch/wa76XhFcs6wF5wl2b4LNrA4kkanhMiCyCEQKQ0H4qoa2AxGyCrjChdTXmp5fIrNL4mxAn8JwRdVWVZya4hcnnHQ9DLFoloTTu4o5rITfEY1x/HOSHY53nbv2lDiJy8+lU5WRPZ8Hs4hBNrsoCEt4U4FX4Pjd8/Z/gWaAfBzi8JNf1aMXhbu1z3s7Te+gHhimq90Bdcd8UzjyiI1wsJaqy7ruu0eZobSmG57qd2r3erF27jsVy37QdBKa5Eeyeq3HQjvyrvPkYR+tfI704y+uM188++v38AANvzrChpmGEAAAAASUVORK5CYII=",
    "t_jellyFrills": "iVBORw0KGgoAAAANSUhEUgAAAEQAAABgBAMAAABWAMmhAAAAMFBMVEVMaXH4du7Gc/n+nfrkwP/gqvrhn/n8ivPx6v7vfvOg6P/ZdvbP4f/X2v/Hcvjj2v5mKyegAAAAEHRSTlMA/P37/Bg3wPSI+V1bk7+/vvAFGAAAAAlwSFlzAAALEwAACxMBAJqcGAAAAnpJREFUSMftlTFv01AQx68KdhRiJ1hVgyKWKhIslapKT2rowOYihKgwlKGjQxkqJlv5AgwNClKtNPQLdKgYLBABxJ6hQ4QYMnRAnaADMwMS2eDevWf72UnUkcU33Pm9/O7d/y55MUBuueWWW265qVZ20WmfM5s/40cH4OMKxspqGnks1toAoAfwtIGxwp1ir1co8MzRGMqNW4g3llOIXPLDzAArrSZpkZTGIUUSMRliETcuLq3Et9AubqLb6YDOUypyU1ilIet9R2cE4kGXR0MsE+LNb45gyWWQsuhzZ6wRe7E8XUhKqnbK00jJcpRgHJQszv64pjZtDRRECxYsHn0V0SxPQSD4UOdBbEbm3xCImETg1+hotWloXVfq6QHlFy11dLgcJPXMV7QSabHpFknzl7jf+0OaRPHE+vXYa13KL6XVAjyixAXuRy+pob5sTxneocw0um6/xqXXsj9pa0k2X+3QzFrWIIuIabUsZ28IPqrw61MXQ8wc6+FPAcuVs2L5h4wuz+L6BGDRgyJzphCd0bg/NRFhHhSaM64go5OLDJH2GmxvzEDanjgMLwAiuzORNRFuv4CjddhuzkeO7vQcPKLA5iO7G6MD1Fpig7lIoWl0/zJXZ96MjgRSZGB29z1oT+vVbJFWtPEK7G/CE9vNIoY9pGjaONbTLVxvZhFTZhFSxcWZnf0KrtiQIPq9DmJ3M8izrQjhfoJ/Z7+zas5kTpWQUY8/PUg3FP6SyHsSP0Z3Ho5TakPREFx9lzQZhqri0/vy4XmCwJcoj8x+GG2/VWYVpmYbSTt/M+dfXz+JlIXH894MX+POxpe9RIyUwplmhs7lp/y3t+A/IJeYNStm8XMAAAAASUVORK5CYII=",
    "t_jellyBell": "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",
    "t_motes": "iVBORw0KGgoAAAANSUhEUgAAAFwAAAA9BAMAAADSaROUAAAAMFBMVEVMaXG74v7tr//IzP97+v9t+P/xtP59+v6h//x5+v/qsv+M/P3tsv/ntf///fL86/XPxLptAAAAD3RSTlMADf0sc/xYQ/rJhKTWsrVHhhKuAAAACXBIWXMAAAsTAAALEwEAmpwYAAAA+klEQVRIx2NgoClgnOpAinKW0EBSlLOHBpDkGm8DIhQJk2Qks9IFUpRzKSmSopxN6QCaSDle9WYC6OFJUvBzhk4gxeuETWdMQLBFGIwJqJbKe4jgeAgQsv+Q/j+4GvaODYSUK+nATWff0dHpSEB50mGE2607WgRICccZBSSloWrS8hQLiVmQNOXspLldlLQcyOLAMPAgjbTwU6Kl6VBQaUCS8q2kBaM4wyggMztwCTCwkRA3MgsYjA4QX4Ie0hKQSiBauZWSLkIxuyNB9UZIVRN3CEHlvEj+ZCZsOjPt44rtMmlxpUZaSkigwGmcE0lTHkia0wRGM+qgBQDBRyHR4x+FAAAAAABJRU5ErkJggg==",
    "t_sharkTail": "iVBORw0KGgoAAAANSUhEUgAAADYAAAA2BAMAAAB+a3fuAAAAMFBMVEVMaXEIFjQHFTMHFTIHFTIHFTIIFTI8e7UzZKVSpNGS3/ZqwONGjsIoUYwVLVIfQnCVNUc0AAAAB3RSTlMA/kN00qIZ96UQlgAAAAlwSFlzAAALEwAACxMBAJqcGAAAAZRJREFUOMvVlL1Lw0AYxoup3d+aWD9IoktnU8Fdxc5NBef2rxAcFDcXkW6mKo61l1pwTRBxUqQOmfzqtQQcikWhmwoWL9faIXnvD/BZfzx3z/txF0tk0jGRJIDVgoCNAYAigsvflzAhYMYMqfk5nMWnCDmT8VMljRBSyqIsAWVC7FdBmGdmvMBvNN4Yq+JR52dd1yHeHMaK067rknoWL4Ixp6ZgbFx1A6O/gDGds1ISK54zp471RtI4syGHTdBiOrJ3FaxpXwG0TgFJY6Q4s3qIMa5ZQ+MKshZPnB17sLYYbp2ZanDd+ACTkUMHrHHb8pORQ5tD2LiOzMpMbQ61HWFFfcQidZgjtiOHJwEdITP0vT+1IByzMwDtD/Y4Qkm0AeoxIudDSVSO9kFeT0cq/+TMQwYf1yh9PKQ00spgd3VKtyrUA2R7zXf6QE4oJLGV+KF3VdrDbBLQJrlvY7YgSrlCfczGoryQgz6gT8VQnfM+KPiz7dotwFaTCbpXABuCf4k1Py/8z0SIzVxeEv2DiUwh9s/1C+SiwRxyQ/6CAAAAAElFTkSuQmCC",
    "t_sharkBody": "iVBORw0KGgoAAAANSUhEUgAAAGgAAABFCAMAAACR8FN7AAADAFBMVEVMaXEHFTIIFTMHFDIIFTIGFDIGFDIAEy8AABYHFjIAEDIOEzAAFjMHFjIIFTMIFTIHFjIHFjMIFjMHFTIHFTIHFTMIFjIHFTIGFDMIFTIIFjIJFTIHFTMIFjIKFTAHFjIHFTMIFTMHFTIHFTMHFjMIFDMIFTMGFjEYLlMIFTIIFjImQ3IIFjPh/P80aKo2ba258/8yY6Y5crEwX6IuXJ87eLQsWJtEjMJCh789fbg/grtGkcYqVZcoUpNJl8lNodBLnM0IFjRPptQKGDVSq9dUsdtnweQSNGILHj4KGThXtt5duuAePmcOIkERIDxuxeYMHDolNU648v9iveIXPG0kSoWzzdgZJj5Th84TKEsPI0l6zevb9vt0yei+2+gaPnL+/PEgRn94jJxwlLyPtNWpyN4RKFIdQ3IWNWWYudXL5/AdQXotWZjS7fSx7vxBa6Su7PtxpsCn4/Z/0u6F1O+GqMoWOWuOrszW8fglT4yL2fGh5fgoVow7ZJ+hv9YhM097osqX4PVfg7BndIMhR3lhibq08P4yaZ9/lqgnU4JLXHEzUGvf+v6sxM1Kk8cpRWKOx+A2caal5/kjUIUtYpUtW5wXM1oxapAvXXw7fK1EZZgqWY+qrrCbtMRTfLIYMmNjeI01V3GQ3fNogqCr6fqc4/c2Z6fJ4ukuX5o9TGIcLEZulsM4dKuU0eZUg7n/sULQkz97vtxtgZFCgbpusNej3fCZ1+5EdbKLyud3msBXlrM8fLdOYnocPVvMzcu41eZFk7qBo8Y9f7clTXBXYHBYbILBw8IwYp+wz+NAVngxPFMzV42CyeRNfsJXp9TY2dSFrdFHc444RFjg4NpgjaRjmbI2X5g+Z4Q2a6yvx9BuoMtTfpxZmrhLiKhgud9UqM1rirA5eZ03dpk6dbGMkpqjusVfboDv7uZLcqlBcK5gqtRmqsZIfZpRhMl+us98qbuPpbKGjJSDYzt7Xzr+sEIzMTWDiZO+wb9AhLtytdpyjaaaxd1vhpxNiMUVIDhTrtnRLELGAAAALHRSTlMAe/hhVWwlBQHNDxEL5Zy9ZUTaxoijtz5L0/w14PMXH+uQqLDwMF4p/naT/pI9NesAAAAJcEhZcwAACxMAAAsTAQCanBgAAAWcSURBVFjD7ZhnXFNXFMBNSCDIJuy9xHWAx6y2RpumzahJGA1hiCyL7GVBCrKXiKi49957b1u3VWsdrau1e++9P/W8lzCkyQuhvn6R/4fcl/t77/1zT86799w3ZMjjC9fKxoHj/T+IXIHElWXKtMgEtJgHmjFrckBJnYhUeXAtmRTxHAHW7749j1K5MGkaagVQWjLj+/XksPy8GDS5APxAxG1u2D8bTT52DJpsYHYc0dqwYcOdJAA3LqNDuk0QrRuqqq6tx0FZM5Z+PA9QNhBEUVVZWdktIYAjjymTNcA3mwli00vIiRgcE4+5p/bbSWhaMAl5Vwbgy5DIHeDe5MkzCGLGZOQEmkyYEZkCLIuOjkZTAzbR7wmBPYwRkRfAebFYHL2AIKqwFS8DsLdgQjQcR/QCIt5EEGXYvv8Kph4TIjuApRNJxCVE3CRsP1AAODMgsgX4+HkKcRHROhHbjzB4DDy3OIGfeU6DuGgB1WLw7M3Nzfn+o1iB7o9MaQXSZ/twRgY9sPm+nKEDuK8Z5+GUGgYgf6YvSxVSqUIh6pE5mRidiKZubMfef/UozIUJOri+iSiadqSz9ME8jc/Nz91IEwuEYM/t+oGWARAz/mkdXI8jtJR03qGWYOBzjJoGef7KmtEytp8dXmXJxRX2/HidfL3/2rEj07S6w6WUy9WoldHCY8R3b7yeBPYOvj54cczyp2iYO+HQMcoW13kPFxHwN6Y0G8YenZiYWCwXiYQgki9/Qj/Ld1HN3L+OkK7Dt8i8YJkZszLcTSRVChDNH0PHOYUoST5r5p9jxszdjzMUsZusLPj9q229nFn+PkLZUTJ40uz5T+rkXPVJzcEiMlyQQNoOHpqGASxVAngGGkhslrWTPVvzYIhiRKIli06O1cHMhWPHLpLM135rxpN/3rsPU1y66+ChEozfbIOVhX3386dYkj1i1q7If5OxMvITVVpkZLaqu0sOsG/v3t9AuBK/HNyNdcwDvIONBe1cgymWtASjEKaHbZLqsGrJtrCwnIU9nc2iX37dJ4qp1nx7pwjDhzOUqzddBQevhdCSprofkq0KCdkiqezVW5CToJB3X7kH/6liKYDVcL0iX4DqYDpCJQuDg1XZeCSJ13/W0c7O+9uScQdCt/A0h9KxWFIZGpqmwqPpab37v9rTsrP+5oskN+vrd7Yc3RIagSa9lbozQE44HRGSjPDweIkgPDxDEkV2bNlTn3s5LyWoLx25d6XgpnefYwEwNYKWtJyCiMXTVRER41QFa+qz8oJ0sbXt7zXNWGj60S5xUeFRNAgk+VFRlfmL15SfTtEp6VBnbhcmZSSTm0QL2rQT1LSU7/yyYJwe4ivH1UypLdTcVV348Eg+y2z6dFUCyEgNONItuph2GQKBoDErJbX2bGNxgaAvxS0VqT13nqPc0Z554MCBzMx1Fz9v2g4XbqS/mqB54vl2huod6dS1+fGVNeXUjy1MzcqtOHt8CnK8PDcrtW+43lZCU/qN3yH20hfp6VfhQpfH3MVwlU2BtozGy0GGmaOEN9/6A/AjfRXOKpcoj1M/Fj+uTYDWJUzKX1HxskETjmnHT+T0veoqORNTw2H1qyTimXIcNDZhclp8Y1Y/xtSDUFOmOPS/ajDlelCT+FrDw5oT26URtavzTpEHRu1zzWwplWzq9PgPU+lVqW1N7dvb1/1YGHR6HQ7J08ToQpKvzYycFbkphhOjo/YKGTnzgbw3crf2pFyyZPnGWtoQdqg3jiDP9OEOsBK3DHRyA63sSptatyxv9cY66pwAh6FDBo6XiZ9nd1rFnspcrd7aHcg89eq2i3Vdb8Bs//NrKTNnllNArzQGZSxJXUx3hxuf9aj2tTxvl5HWTq4+0Be2q99IFyb2tJYW3qbudhwTW1sOh+M8nJFt8yCDDDLIII8D/wBRqHhr64uyHgAAAABJRU5ErkJggg==",
    "t_sharkFin": "iVBORw0KGgoAAAANSUhEUgAAAC8AAAAvBAMAAACBCY6fAAAAMFBMVEVMaXEIFzQHFTIHFTIHFTIIFDMGFTNwzukmTYhAgbcxYaNXs9wXMlpLmsqH2fA/c5IwN29jAAAAB3RSTlMA/pTRXxUsoh8uZwAAAAlwSFlzAAALEwAACxMBAJqcGAAAAOtJREFUOMtjYBgFIwAoq2EXTxYUNMEmziJ4shGrjKN83fOPgg5YNHyve/dcMAFDIlG+/N2798IY4qyG7eXl5TUiGBLMMkDx8okCmFbLlu/evfugAro4m+D36t27dwoGYDEJqOGOEKZJ0uV37979KIrhJsHvtXfv3hTEsIJJpvzmzJlzMH0RKFs7c+bMRjEMCcWTQA2zBLE4tmvVqlULMU1ikgGKrxI0xQxACaB4o3AAphUnOjo6BM0YMK0Aih/EooFJBiiO6SSgL2SA4iJYYltR5qCgEKZBwIASFBRKwJpuhFUCsKY0lwRS0isA93BIG23WEjkAAAAASUVORK5CYII=",
    "t_wake": "iVBORw0KGgoAAAANSUhEUgAAADQAAAAqBAMAAAAOimUzAAAAMFBMVEVMaXHD+v9izv9iz/9hz//E+v+88vvD+v/x/vbP+v3//fJd0P/D+f9hzv+p5fvE+v8Gf33rAAAAD3RSTlMAZpl3ZewSdzZT9wvKilYLjLVlAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAZElEQVQ4y2NgGFSAxRgCHDClmJUg4AKxZk0UhAFJNBm2+P8w8JUevkrDKcO2qgGXFAduKYZOhiELxMvLyydgD4tQIDgw0O7b4gIEG7BKJYGSXwJZpnL8RwM/Ed4WRANiDMMWAABZfyxRZslfMwAAAABJRU5ErkJggg==",
    "t_surf": "iVBORw0KGgoAAAANSUhEUgAAASAAAABLBAMAAAAi6UeeAAAAMFBMVEX///////////////////////////////////////9MaXH///////////////////8PMZlJAAAAEHRSTlNURVxMZD2OczUvAICdKvTI8h2ragAAAAlwSFlzAAALEwAACxMBAJqcGAAAAN1JREFUaN7tz6ENwkAYxfGPEcBh2YCwQAVBYxAsgKlD0BUwDMAGhASNYIUvqSfpCscCTY8W0UugoaK58I6+v+37Lr/KGSwBBF1GO01tWa5xEk0P95YTv3tZFOYjq9do3Hx38r2X8rNVV/UnRX0XbwfrzP3q8vW6373k2ljq7ox5uGes773o96qpra+0tc57UbBkAxZB4YFuYBEUHigBi6DwQHOwCCLo/0ATsAgiiKD+gRhjjL01A4sgggjqH2gIFkEEEUTQz0ErsAgiqDNoDxZB4YGOYBEUHigDCw70BIJhKXKAn4mYAAAAAElFTkSuQmCC",
    "t_glass": "iVBORw0KGgoAAAANSUhEUgAAALoAAABCBAMAAAAS4dG2AAAAMFBMVEX///9MaXH///////////////////////////////////////////////////////+ffRXzAAAAEHRSTlMEAAYDAg6+KxjJIUoypWqH4PEa+wAAAAlwSFlzAAALEwAACxMBAJqcGAAAAphJREFUWMO12E9okmEcB/CHHVsJbxR7KZMl7NIfgnbsEEHXLguji7v1Q7e9r3jp3WFBb7AhSVfhPUWXTQQPLZBRufRSh8zVyKehS+ehN8jJYIEUy61HTfdO7SDv7/c9icgHeV59nuf3ZZIl8mqdg50opYpuBdnhy1NZ7jfsJqJs99Xlqt8o7b+yl526ESnqvbpsGoHtjP1ka4aqd+unTaP4TtPm3vd8HfHuQJmrGur5Lv2Dv6Bp2YM+D/W7NmiSkc2jusM/HVvagf3K657PxgZPIrJr1WX+NLZULb2MIeW3olv0OKyEksVoCCthyB/qI/AltFYMIeYBBDv6ohINl2Yx9cd8qq3LfMOT+OZBzZPmyjf0E8r8ZAEX99zl6/900+dOLruRs6i2dCekhgsMO8ch3dS9KotvoevMzDV1Mzd0MIqve9WGLkPKsYGPi6XRhe4KsOEUgc5qZaEvzDCa3PcJ3fw5TpPrqtD5CyL9mnKDOeE2kX4V0syljlPFLLNzMzepkvjEFu6R6Xd8LPGZTL81zcyyRBWXymrPyfSzAcbTZLpTYTxIpo8oDJ6R6WeErpPpMlDrpCtD+1Rpf5GE/yZxptLuBLS7GO0OTHt60J58tKc25Y2D/LZEdtN762vdUmnSvKWKGzYJ3rphi+mARG9NB9JllcAeZeZ6eypDx4/l21OZZE6h61d22xOlmIYfIuND1Sj/2Jnkc8ij8OSmtzPJS3HlESp+oT7L85YGJY+JjyV/xZWgtf1ZxsQLF63tj1h5dQILv1QtzptHmivJAQUs/OveRBK2uhpD+IOk/3CvQVdjKJ00YQ9nccbeQE/bKZpaCKwglErhGvQ2tY2WGaBUyWh2klmtR6BfyyyS5WC7IYf/NOQU7f5fdZ4j2Exob6gAAAAASUVORK5CYII=",
    "t_bubbles": "iVBORw0KGgoAAAANSUhEUgAAAB4AAABCBAMAAACyUnsdAAAAMFBMVEVMaXHK///N//7J///M///O///S//3J///S///+/fPJ///J///V//3Y//v0/fX6/fPNGWsDAAAAEHRSTlMA/oXdJAtoogX9x+42RbTe9noJ9QAAAAlwSFlzAAALEwAACxMBAJqcGAAAAPNJREFUOMtjYCAOsLqicn8KJiDzmWa+kkXms88/Ko7CF2VF4fNKaaGoZ0hENQ/dPmqCFg8UbtNGaQ0kLsfCRcpSDUg+k5vHoKiA4Hevn+nAvAPBd1Sbx8AkgsQHqkXmdxswMDBvQDJPiAHFPI6FRij2obsH6F4HhiEJQlG5pwTXIHN5JL9vPIDE55o5xXsBEj/w5QN2UWR+AQMKn2sLA4p6HulyFPPQ7cNwD/WAL2oEJQsKI6dldmE1ZeS0n1ibwVqIpMD45iSGYAM4l0Xo5CTkBMQrxpvBwCaLJM+AmsCMAxiQ9TMkljKgmI9uP7r7MNyPAgAR2DJJmMi7xgAAAABJRU5ErkJggg=="
  };
  const images=new Map(), motionKey='volt.weeb';
  const characters=[
    ['mochi','paw','3D112D','FFF4FB','FF70AC','FFCCDA'],
    ['yuzu','fire','291522','FFFAE8','FFB638','FF7250'],
    ['sora','gem','101331','F2FBFF','56F7FF','BEA2FF'],
    ['luna','moon','2A1D4F','FFFAFF','FFDC72','DFBDFF'],
    ['rin','bat','1E102D','FFF2FF','FF578B','B590FF'],
    ['kiko','tail','0D2929','F1FFF5','8CF79A','FFBC72']
  ];
  // The two readings stay in fixed columns. Only the portrait and charm move.
  const layouts={
    luna:{value:19.8, width:19, radio:10.2, face:[40.8,.85,20.8], prop:[38.55,14.35,6.5,6.5],
      shape:'stars', shell:[0,1,58,20,10]},
    rin:{value:2.3, width:17.8, radio:51.4, face:[20.45,.45,21.1], prop:[36.4,.05,7.2,7.2],
      shape:'rubies', shell:[0,1,62,20,4.5]},
    kiko:{value:39.8, width:19.2, radio:30.75, face:[.5,.1,21.25], prop:[14.8,12.4,8.6,9],
      shape:'leaves', shell:[4,1,58,20,7]}
  };
  function sprite(key,tinted=false) {
    if (images.has(key)) return images.get(key);
    const data=cls('NSData').alloc().initWithBase64EncodedString_options_(art[key],0);
    let img=data && I.imageWithData_(data);
    if (!img) throw Error('Image unavailable');
    if (tinted) img=img.imageWithRenderingMode_(2);
    images.set(key,img);
    return img;
  }
  function picture(parent,key,frame,tint) {
    const view=make(IV,parent,frame);
    view.setImage_(sprite(key,!!tint));
    if (tint) view.setTintColor_(tint);
    return view;
  }
  function orbit(parent,ink) {
    const path=cls('UIBezierPath').bezierPath(), pi=Math.PI;
    path.addArcWithCenter_radius_startAngle_endAngle_clockwise_([11,11],10.2,-pi/2,1.5*pi,true);
    function rim(alpha) {
      const layer=cls('CAShapeLayer').layer();
      layer.setFrame_([0,0,22,22]);
      layer.setPath_(path.CGPath());
      layer.setFillColor_(null);
      layer.setStrokeColor_(ink.CGColor());
      layer.setOpacity_(alpha);
      layer.setLineWidth_(1.5);
      layer.setLineCap_('round');
      parent.layer().addSublayer_(layer);
      return layer;
    }
    rim(.25);
    const arc=rim(1);
    if (!can(arc,'setStrokeEnd:')) throw Error('No arc progress');
    return arc;
  }
  function buildWeeb() {
    const [name,charm,body,text,ink,signal]=characters[cfg.character];
    const fox=name==='yuzu', cyber=name==='sora';
    const [bg,fg,accent,lights]=cfg.palette===schemes.Original?[body,text,ink,signal]:cfg.palette;
    const paper=color(bg), type=color(fg), tint=color(accent), pips=color(lights);
    const root=box(null,0,0,62,22,null);
    root.setTag_(tag);
    const profile=layouts[name], bat=name==='rin', panda=name==='kiko';
    const [x,y,width,h,radius]=profile?profile.shell:cyber?[0,2,62,18,9]:fox?[0,1,58,20,5.8]:[4,1,58,20,10];
    const shell=box(root,x,y,width,h,tint,radius);
    box(shell,.8,.8,width-1.6,h-1.6,paper,radius-.8);
    const left=profile?profile.value:cyber?1.6:fox?3.2:22, mid=profile?profile.radio:cyber?51.2:fox?31.2:51.5;
    const numberWidth=profile?profile.width:cyber?18.4:20;
    const value=label(root,left,cyber?4.1:1.45,numberWidth,cyber?13.8:12.5,11.55,type);
    value.setHidden_(!cfg.number);
    const radioWidth=profile?16.2:18.7;
    const radio=label(root,mid-radioWidth/2,2.4,radioWidth,10.6,8.3,type);
    const wifi=make(IV,root,[mid-6.5,3.1,13,9.3]);
    wifi.setContentMode_(1);
    wifi.setTintColor_(type);
    const dots=[0,1,2,3].map(i=>{
      if (bat) return box(root,mid-6.8+i*3.6,14,2.9,2.9,pips,.45);
      if (panda) return box(root,mid-6.45+i*3.5,13.7,2.4,3.9,pips,1.2);
      const height=fox ? 2+i*1.08 : 2.85;
      return box(root,mid-6.65+i*3.63,fox?17.65-height:13.9,2.6,height,pips,fox ? .65 : 1.3);
    });
    let arc=null, row=null, meter=null, fill=null, full=0;
    if (cyber) {
      const dial=box(root,20,0,22,22,paper,11);
      arc=orbit(dial,tint);
    } else {
      // The colored image is clipped, never stretched. Even a fraction
      // of a heart or a blade reflects the real charge.
      const glyph=profile?profile.shape:fox?'blades':'hearts', my=cfg.number?14:8.2, mh=cfg.number?4:5.6;
      full=profile?numberWidth:fox?19.4:20.4;
      row=box(root,left,my,full,mh,null);
      picture(row,glyph,[0,0,full,mh],type).setAlpha_(.22);
      meter=box(row,0,0,full,mh,null);
      meter.setClipsToBounds_(true);
      fill=picture(meter,glyph,[0,0,full,mh],tint);
    }
    const size=profile?profile.face[2]:cyber?19.2:21.6;
    const actor=box(root,profile?profile.face[0]:cyber?21.4:fox?40.55:.05,profile?profile.face[1]:(22-size)/2,size,size,null);
    const rect=[0,0,size,size];
    const ears=picture(actor,name+'Ears',rect);
    picture(actor,name+'Head',rect);
    const eyes=picture(actor,name+'open',rect);
    const blink=picture(actor,name+'blink',rect);
    blink.setAlpha_(0);
    const accessory=picture(root,charm,profile?profile.prop:cyber?[37.5,0,5.2,5.2]:fox?[37.2,12.8,7.3,8.3]:[15.65,14.5,6.9,6.9]);
    const bolt=picture(root,'bolt',[left,4,4.5,7.4],tint);
    return {root,weeb:true,name,fox,cyber,profile,numberWidth,actor,ears,eyes,blink,accessory,arc,row,fill,meter,full,
      value,radio,wifi,dots,bolt,left,accent,darkText:bg==='FFE7EE',cache:{},moving:false};
  }
  function paintWeeb(u,s) {
    const p=u.cache;
    if (p.power!==s.power) {
      const charging=s.power===1;
      const hex=cfg.stateColors && s.power ? (u.darkText?
        ['','008553','BE273D','916500']:['','53EA91','FF545F','FED24C'])[s.power] : u.accent;
      const tint=color(hex);
      if (u.arc) u.arc.setStrokeColor_(tint.CGColor());
      else u.fill.setTintColor_(tint);
      u.eyes.setImage_(sprite(u.name+(charging?'charged':s.power===2?'low':'open')));
      const center=u.cyber && !cfg.number;
      u.bolt.setHidden_(!charging && !center);
      u.bolt.setTintColor_(tint);
      if (center) {
        u.bolt.setImage_(charging?sprite('bolt',true):sprite('gem'));
        u.bolt.setFrame_(charging?[6.3,5.3,9,11.4]:[4.9,5.1,11.8,11.8]);
      } else if (!cfg.number) {
        u.row.setFrame_([u.left,charging?11.8:8.2,u.full,5.6]);
        u.bolt.setFrame_([u.left+u.full/2-2.6,3.4,5.2,7.3]);
      } else {
        u.bolt.setFrame_([u.left+.2,u.cyber?7.2:4.3,4.6,7.1]);
        const inset=charging?4.9:0;
        u.value.setFrame_([u.left+inset,u.cyber?4.1:1.45,u.numberWidth-inset,u.cyber?13.8:12.5]);
      }
    }
    if (s.pct!==p.pct) {
      if (u.arc) u.arc.setStrokeEnd_(s.pct/100);
      else u.meter.setFrame_([0,0,u.full*s.pct/100,cfg.number?4:5.6]);
      if (cfg.number) u.value.setText_(String(s.pct));
    }
    if (s.wifi!==p.wifi || s.radio!==p.radio) {
      const icon=s.wifi>=0 ? symbol(s.wifi) : null;
      if (icon) u.wifi.setImage_(icon);
      u.wifi.setHidden_(!icon);
      u.radio.setHidden_(!!icon);
      if (!icon) u.radio.setText_(s.wifi>=0?'W'+s.wifi:s.radio);
    }
    if (s.cell!==p.cell) u.dots.forEach((d,i)=>d.setAlpha_(s.cell>i?1:.25));
    u.cache=s;
  }
  // One native timeline per moving part, shared phase across bar handoffs.
  // All five layers have a readable resting pose when their keys are removed.
  function stopMotion(u) {
    if (!u || !u.moving) return;
    u.moving=false;
    if (u.aquarium) {
      dropTilt(u);
      if (u.span) u.phase=Math.max(0,Date.now()/1000-u.origin)%u.span/u.span;
      for (const v of u.tracks) {
        try { v.layer().removeAnimationForKey_(aquariumKey); } catch (_) {}
      }
      u.tracks.length=0;
      return;
    }
    for (const v of [u.actor,u.ears,u.eyes,u.blink,u.accessory]) {
      try { v.layer().removeAnimationForKey_(motionKey); } catch (_) {}
    }
  }
  function companionMotion(u,animate,mode) {
    const tilt='transform.rotation.z', lift='transform.translation.y';
    const stretch='transform.scale.y', scale='transform.scale';
    const charging=mode===1, tired=mode===2;
    const bunny=u.name==='luna', vampire=u.name==='rin';
    // A sleeping face has no blink tracks. Its head and prop settle without
    // showing the happy pose between naps.
    if (tired) {
      const sleep=[0,.15,.33,.48,.58,.73,.87,1];
      animate(u.actor,sleep,[[tilt,[0,.037,.066,.035,0,-.05,-.04,0]],
        [lift,[0,.12,.25,.08,0,-.17,-.12,0]]]);
      animate(u.ears,sleep,[[stretch,[1,.94,.88,.91,.96,.93,.91,1]]]);
      const rest=vampire?Math.PI:0;
      animate(u.accessory,sleep,[[tilt,[0,.05,.1,.05,0,-.09,-.06,0].map(x=>rest+x)],
        [lift,[0,.16,.36,.14,0,-.13,-.08,0]]]);
      return;
    }
    const close=bunny?[.218,.72]:vampire?[.38,.84]:[.235,.661];
    const times=[0], lids=[0];
    for (const a of close) {
      const b=a+(vampire ? .07 : bunny ? .041 : charging ? .04 : .094);
      times.push(a,a+.001,b,b+.001); lids.push(0,1,1,0);
    }
    times.push(1); lids.push(0);
    animate(u.eyes,times,[['opacity',lids.map(v=>1-v)]]);
    animate(u.blink,times,[['opacity',lids]]);
    if (bunny) {
      // A small crouch, takeoff and landing. The ears follow a beat later.
      const beats=[0,.11,.153,.177,.214,.242,.269,.292,.325,.36,.403,.45,.58,.65,.698,.731,.764,.79,.84,1];
      const hop=[0,0,.22,-.26,-.83,-.65,-.1,.27,-.25,-.64,.18,0,0,.13,-.3,-.66,.12,-.1,0,0];
      animate(u.actor,beats,[[lift,hop.map(v=>v*(charging?1.4:.87))],
        [tilt,[0,-.02,.028,-.025,-.052,-.053,-.018,.025,.045,.054,.02,0,.02,.025,-.033,-.045,.02,.01,0,0]]]);
      animate(u.ears,beats,[[stretch,[1,1,.8,.87,1,.99,1,.82,.9,1,.79,.94,1,.86,.95,1,.82,.9,1,1]],
        [tilt,[0,0,-.13,.06,.08,0,-.05,.14,-.06,-.11,.09,0,0,.12,-.07,-.06,.12,-.05,0,0]]]);
      animate(u.accessory,beats,[[lift,hop.map(v=>v*(charging?3.9:1.9))],
        [tilt,hop.map(v=>v*(charging?-.86:-.4))]]);
    } else if (vampire) {
      // Flutter, swoop, then hang by the rim. A charging bat loops upright.
      const beat=[0,.09,.16,.23,.29,.37,.44,.55,.65,.7,.76,.82,.9,1];
      animate(u.actor,beat,[[lift,[0,-.26,-.38,-.09,.16,.26,.03,-.2,-.32,-.19,0,.22,.16,0]],
        [tilt,[0,.017,.04,.02,0,-.054,-.025,0,.02,.03,.02,0,-.02,0]]]);
      animate(u.ears,beat,[[stretch,[1,.7,1,.73,1,.91,.75,1,.78,1,.66,.97,.83,1]]]);
      const angle=charging?[0,-.3,.15,1,2.8,4.9,6.28,6.4,6.23,6,6.38,6.29,6.18,Math.PI*2]:
        [0,.13,-.32,.31,1.4,3.25,3.07,Math.PI,3.24,3.08,2.84,1.7,-.17,0];
      animate(u.accessory,beat,[[tilt,angle],[lift,[0,1.4,3.1,2.5,1,.1,0,.2,0,.1,1.6,3.2,1.8,0]],
        [stretch,[1,.62,1,.66,.94,.84,.91,.89,.91,.94,.65,1,.6,1]]]);
    } else {
      // A long sleepy nod and a striped tail curling back over the shoulder.
      const beat=[0,.055,.11,.18,.236,.28,.34,.4,.47,.55,.63,.7,.77,.84,.9,1];
      animate(u.actor,beat,[[lift,[0,.08,.12,.19,.36,.42,.2,-.18,-.04,.16,.25,.42,.18,-.19,-.14,0]],
        [tilt,[0,0,.02,.064,.092,.09,.03,.01,0,-.02,-.066,-.074,-.015,.014,0,0]]]);
      animate(u.ears,beat,[[tilt,[0,0,-.125,.05,0,0,.07,-.08,0,0,.07,-.05,0,-.11,.022,0]]]);
      const wag=charging?[0,.34,-.32,.35,-.38,.36,-.3,.12,0,.21,-.32,.4,-.32,.35,-.23,0]:
        [0,.01,.06,.13,.19,.2,.13,.03,0,-.09,-.21,-.24,-.18,-.19,-.03,0];
      animate(u.accessory,beat,[[tilt,wag],[lift,wag.map(v=>-Math.abs(v)*2.6)],
        [scale,wag.map(v=>1-.22*Math.abs(v))]]);
    }
  }
  function syncMotion(r) {
    const u=r.ui;
    if (!u || (!u.weeb && !u.aquarium) || u.staticOnly) return;
    if (u.aquarium && (cfg.tank<0 || (cfg.swim===1 && u.cache.power!==1))) {
      stopMotion(u); return;
    }
    const play=live && cfg.motion && !locked && !asleep && !r.covered && !u.cache.saver &&
      !r.bar.isHidden() && (!u.aquarium || r.bar.alpha()>0.001) && !u.root.isHidden() && !!u.root.window();
    if (!play) { stopMotion(u); return; }
    if (u.aquarium) return u.toon ? swimToon(u) : swimTank(u);
    const mode=u.profile?u.cache.power:0;
    if (u.moving && mode===u.motionMode) return;
    if (u.moving) stopMotion(u);
    u.motionMode=mode;
    u.moving=true;
    try {
      const Key=cls('CAKeyframeAnimation'), Group=cls('CAAnimationGroup');
      const span=5.6, offset=(Date.now()%5600)/1000;
      const animate=(view,times,tracks)=>{
        const group=Group.animation();
        group.setAnimations_(tracks.map(([path,values])=>{
          const k=Key.animationWithKeyPath_(path);
          k.setValues_(values); k.setKeyTimes_(times); k.setDuration_(span);
          return k;
        }));
        group.setDuration_(span);
        group.setRepeatCount_(1e8);
        if (can(group,'setTimeOffset:')) group.setTimeOffset_(offset);
        view.layer().addAnimation_forKey_(group,motionKey);
      };
      if (u.profile) return companionMotion(u,animate,mode);
      const tilt='transform.rotation.z', lift='transform.translation.y', size='transform.scale';
      const beat=[0,.08,.14,.19,.22,.27,.34,.45,.56,.65,.72,.76,.8,.86,.94,1];
      const drift=[0,-.2,-.45,.05,.34,-.44,-.26,.1,-.18,-.45,.16,.33,-.46,-.21,.15,0];
      const nod=[0,-.025,-.035,.012,.05,-.055,-.024,0,.02,.042,-.025,.045,-.052,-.04,.012,0];
      animate(u.actor,beat,[[lift,drift.map(v=>v*(u.cyber ? .65 : u.fox?1:1.45))],
        [tilt,nod.map(v=>v*(u.fox?-1.45:u.cyber ? .48 : 1))]]);
      animate(u.ears,[0,.11,.135,.151,.178,.22,.55,.62,.64,.67,.7,.75,1],
        [[tilt,[0,0,-.105,.068,-.025,0,0,0,.12,-.075,.038,0,0]],
         ['transform.scale.y',[1,1,.88,1.04,.99,1,1,1,.87,1.045,.98,1,1]]]);
      // Switch cels in under one display frame so two faces never linger.
      const times=[0,.184,.185,.215,.216,.699,.7,.729,.73,.767,.768,.794,.795,1];
      const shut=[0,0,1,1,0,0,1,1,0,0,1,1,0,0];
      animate(u.eyes,times,[['opacity',shut.map(v=>1-v)]]);
      animate(u.blink,times,[['opacity',shut]]);
      if (u.fox) animate(u.accessory,beat,[[size,[1,.83,1.08,.91,1.12,.95,1.02,.85,1.1,.8,1.14,.96,1.05,.87,1.07,1]],
        [lift,[0,-.7,-1.25,-.7,.25,-.6,-.95,-.4,-.96,-.5,.25,-.5,-1.26,-.9,-.35,0]]]);
      else if (u.cyber) animate(u.accessory,beat,[[size,[1,.5,.3,1.15,.81,1,.49,.7,1,.48,.9,1.11,.75,.65,1.02,1]],
        [tilt,beat.map(t=>t*2*Math.PI)]]);
      else animate(u.accessory,[0,.1,.14,.18,.215,.25,.29,.33,.38,.48,.68,.71,.76,.81,.86,.93,1],[
        [lift,[0,0,-.4,-2.05,-2.9,-2.1,-2.95,-1.9,-.6,0,0,-.6,-2.6,-2.25,-.7,0,0]],
        [tilt,[0,0,-.12,-.46,.32,-.39,.35,-.21,.12,0,0,-.17,.41,-.32,.15,0,0]]]);
    } catch (_) {
      stopMotion(u);
      u.staticOnly=true;
    }
  }
  // All optical textures are baked at build time. Only the selected species is decoded.
  const tanks=['Koi Garden','Abyss','Predator'], aquariumKey='volt.aquarium';
  function buildTank() {
    const jelly=cfg.tank===1, shark=cfg.tank===2;
    const [base,ink,water,signal]=cfg.palette===schemes.Original?[
      ['022730','F4FFFF','26EED7','FFD195'],
      ['100D32','F7FDFF','946AFF','8AFCFF'],
      ['03172B','F5FDFF','28B3FF','ABEFFF']
    ][cfg.tank]:cfg.palette;
    const text=color(ink),tint=color(water);
    const root=box(null,0,0,62,22,null,11);
    root.setClipsToBounds_(true); root.setTag_(tag);
    // Tilt only the contents. Each 108 pt strip covers the aperture, one
    // 36 pt wave period and the two margins needed by the rotated corners.
    const pool=box(root,0,0,62,22,null);
    const rear=picture(pool,'far',[-41,0,108,32],color(signal));
    const sea=picture(pool,'surf',[-5,0,108,32],tint);
    const cx=cfg.number?31.7:25.8;
    const fizz=picture(pool,'bubbles',[cx-10,5,5,11]);
    fizz.setHidden_(true);
    const w=jelly?13.2:shark?22.8:22.4,h=jelly?w*112/96:w*2/3;
    const actor=box(pool,cx-w/2,11-h/2,w,h,null);
    const size=box(actor,0,0,w,h,null);
    const side=jelly?size:box(size,0,0,w,h,null);
    const part=(key,x,y,width,height)=>{
      const d=w/(jelly?96:120);
      return picture(side,key,[x*d,y*d,width*d,height*d]);
    };
    let tail,fin,body,detail,face;
    if (jelly) {
      tail=part('jellyVeil',0,-24,96,136);
      fin=part('jellyFrills',0,-24,96,136);
      body=part('jellyBell',0,0,96,112);
      detail=picture(pool,'motes',[cx-15,4,30,16]);
    } else {
      if (shark) {
        detail=picture(side,'wake',[-5,4,9,8]);
        detail.setAlpha_(.08);
        tail=part('sharkTail',0,12,64,64);
        body=part('sharkBody',0,0,120,80);
        fin=part('sharkFin',46,22,56,56);
      } else {
        tail=part('koiTail',0,5,70,70);
        body=part('koiBody',0,0,120,80);
        fin=part('koiFin',46,25,52,52);
        detail=picture(pool,'bloom',[cx+1,0,5.7,5.7]);
      }
      face=picture(size,shark?'sharkBow':'koiBow',[(w-h)/2,0,h,h]);
      face.setAlpha_(0);
    }
    const foam=picture(pool,'foam',[-5,0,108,11]);
    const spray=picture(pool,'spray',[-16,0,94,10]);
    spray.setHidden_(true);
    // An inner vignette protects contrast where a fish passes behind the digits.
    picture(root,'shade',[0,0,62,22],color(base==='FFE7EE'?'FFF4F5':'030B19'));
    const glass=picture(root,'glass',[0,0,62,22]);
    const gleam=picture(root,'gleam',[0,0,62,22]);
    const value=label(root,2.25,2.6,17.3,16.8,12.1,text);
    value.setHidden_(!cfg.number);
    const bolt=picture(root,'bolt',[2.1,7.2,4.7,7.6],tint);
    const wifi=make(IV,root,[45.25,3.4,13,9.1]);
    wifi.setContentMode_(1); wifi.setTintColor_(text);
    const radio=label(root,43.65,2.7,16.2,10.6,8.4,text);
    const dots=[0,1,2,3].map(i=>box(root,45.3+3.46*i,14,2.6,2.75,color(signal),1.3));
    return {aquarium:true,root,base,water,sea,rear,glass,fizz,value,bolt,radio,wifi,dots,actor,
      size,side,face,pool,foam,spray,gleam,tail,body,fin,detail,jelly,shark,cx,cache:{},moving:false,tracks:[],effects:[]};
  }
  function paintTank(u,s) {
    const p=u.cache, low=s.power===2, charging=s.power===1, full=s.pct===100;
    if (u.clarity!==cfg.clarity || p.power!==s.power) {
      u.clarity=cfg.clarity;
      const amount=(1-cfg.clarity/100)*(u.water==='FFFFFF' ? .65 : u.water==='DAF35B' ? .82 : 1);
      u.root.setBackgroundColor_(color(u.base,.70+.26*amount));
      u.sea.setAlpha_(amount); u.foam.setAlpha_(.9*amount);
      u.spray.setAlpha_(amount); u.rear.setAlpha_(amount*.46);
      u.actor.setAlpha_(low ? .8 : 1);
      const hue=cfg.stateColors && s.power?(u.base==='FFE7EE'?
        ['','008553','BE273D','916500']:['','53EA91','FF545F','FED24C'])[s.power]:u.water;
      const tint=color(hue);
      u.sea.setTintColor_(tint); u.bolt.setTintColor_(tint);
      u.bolt.setHidden_(!charging);
      u.bolt.setFrame_(cfg.number?[2.1,7.2,4.7,7.6]:[4.6,5.8,6.1,10.4]);
      if (cfg.number) u.value.setFrame_(charging?[7,2.6,12.8,16.8]:[2.25,2.6,17.3,16.8]);
    }
    if (s.pct!==p.pct || u.tilted!==cfg.tilt) {
      u.tilted=cfg.tilt;
      const depth=22*s.pct/100,y=cfg.tilt?waterline(s.pct):22-depth;
      u.waterY=y;
      const f=full&&!cfg.tilt?-4.6:y-2.5;
      u.sea.setFrame_([-5,f,108,32]); u.rear.setFrame_([-41,f-.62,108,32]);
      u.foam.setFrame_([-5,f-1.64,108,11]);
      u.spray.setCenter_([31+(u.lean||0)*16,y-1.5]);
      u.sea.setHidden_(!s.pct);u.rear.setHidden_(!s.pct);
      u.foam.setHidden_(!s.pct||(full&&!cfg.tilt));
      const q=within(depth/17.5,.39,1);
      u.size.setTransform_([q,0,0,q,0,0]);
      u.actor.setCenter_([u.cx,Math.min(17.6,21.55-depth*.50)]);
      if (!u.shark&&!u.jelly) u.detail.setCenter_([u.cx+5,within(y-1.5,3.4,13.8)]);
      if (cfg.number) u.value.setText_(String(s.pct));
    }
    if (p.power!==s.power || full!==(p.pct===100)) u.fizz.setHidden_(!charging || full);
    if (s.wifi!==p.wifi || s.radio!==p.radio) {
      const icon=s.wifi>=0?symbol(s.wifi):null;
      if (icon) u.wifi.setImage_(icon);
      u.wifi.setHidden_(!icon); u.radio.setHidden_(!!icon);
      if (!icon) u.radio.setText_(s.wifi>=0?'W'+s.wifi:s.radio);
    }
    if (s.cell!==p.cell) u.dots.forEach((d,i)=>d.setAlpha_(i<s.cell?1:.25));
    u.cache=s;
  }
  // Reserve a little headspace for the wave at very high charge.
  const waterline=p=>22*(1-p/100)+Math.max(0,p-76)*.14;
  // One Core Motion source for every visible tank. Sensor values are used
  // in memory only, with a slower sample interval after the water settles.
  const swimmers=new Set();
  let sensor=null,meterStop=null,slow=false,motionUnavailable=false,fused=false,started=false,reported=false;
  let tiltPos=0,velocity=0,still=0,misses=0,orientation=1,checkAxis=0;
  function angleTank(u,n) {
    if (u.lean!=null && Math.abs(n-u.lean)<.008 && (n || !u.lean)) return;
    u.lean=n;
    const a=n*(u.cache.power===2 ? .143 : .252),c=Math.cos(a),s=Math.sin(a);
    u.pool.setTransform_([c,s,-s,c,0,0]);
    if (u.spray) {
      u.spray.setCenter_([31+n*16,u.waterY-1.5]);
      u.gleam.setCenter_([31-n*2.25,11]);
    }
  }
  function haltWater(){
    if (meterStop) { meterStop(); meterStop=null; }
    if (started) {
      started=false;
      try {
        if (fused) sensor.stopDeviceMotionUpdates();
        else sensor.stopAccelerometerUpdates();
      } catch (_) {}
    }
    still=misses=tiltPos=velocity=checkAxis=0;
  }
  function dropTilt(u) {
    if (swimmers.delete(u)) {
      if (!swimmers.size) haltWater();
      if (u.lean) angleTank(u,0);
      u.lean=null;
    }
    for (const [v,e] of u.effects) {
      try { v.removeMotionEffect_(e); } catch (_) {}
    }
    u.effects.length=0;
    if (u.spray) u.spray.setHidden_(true);
  }
  // Retain UIKit parallax when a host has no usable Core Motion samples.
  function parallax(u) {
    if (u.noTilt) return;
    try {
      const M=cls('UIInterpolatingMotionEffect');
      if (!M || !M.instancesRespondToSelector_('initWithKeyPath:type:') ||
        !can(u.pool,'addMotionEffect:') || !can(u.pool,'removeMotionEffect:')) { u.noTilt=true; return; }
      const attach=(v,key,extent)=>{
        const e=M.alloc().initWithKeyPath_type_(key,0);
        if (!can(e,'setMinimumRelativeValue:') || !can(e,'setMaximumRelativeValue:')) throw Error('Tilt unavailable');
        e.setMinimumRelativeValue_(-extent); e.setMaximumRelativeValue_(extent);
        u.effects.push([v,e]);
        v.addMotionEffect_(e);
      };
      const low=u.cache.power===2;
      attach(u.pool,'layer.transform.rotation.z',low ? .143 : .252);
      if (u.spray) {
        attach(u.spray,'center.x',low?10:16);
        attach(u.gleam,'center.x',-2.25);
        u.spray.setHidden_(false);
      }
    } catch (_) { dropTilt(u); u.noTilt=true; }
  }
  function fallbackWater(){
    haltWater();
    motionUnavailable=true;
    for (const u of swimmers) {
      if (u.lean) angleTank(u,0);
      u.lean=null;
      parallax(u);
    }
    swimmers.clear();
    log('Volt Aquarium: using UIKit tilt. No live motion data.');
  }
  function paceWater(idle) {
    if (meterStop) { meterStop(); meterStop=null; }
    slow=idle;
    const interval=idle ? .20 : .05;
    if (fused) sensor.setDeviceMotionUpdateInterval_(interval);
    else sensor.setAccelerometerUpdateInterval_(interval);
    meterStop=every(interval,waterTick);
  }
  function startWater(useAttitude) {
    fused=useAttitude;
    const mode=fused?'DeviceMotion':'Accelerometer';
    if (!sensor || !get(sensor,'is'+mode+'Available') ||
        !can(sensor,'start'+mode+'Updates') || !can(sensor,'stop'+mode+'Updates') ||
        !can(sensor,'set'+mode+'UpdateInterval:') || !can(sensor,fused?'deviceMotion':'accelerometerData')) return false;
    if (!sensorRegistered.has(mode) && typeof whenGone==='function') {
      whenGone(sensor,'stop'+mode+'Updates',0); sensorRegistered.add(mode);
    }
    paceWater(false);
    started=true;
    if (fused) sensor.startDeviceMotionUpdates();
    else sensor.startAccelerometerUpdates();
    return true;
  }
  const sensorRegistered=new Set();
  function retryWater(){
    haltWater();
    try { if (!fused && startWater(true)) return; } catch (_) {}
    fallbackWater();
  }
  function waterTick() {
    if (!live || !meterStop || busy || !swimmers.size) return;
    try {
      if (!powerReady() || locked || !swimmers.size) return;
      if (Date.now()>=checkAxis) {
        checkAxis=Date.now()+1100;
        for (const r of records) if (swimmers.has(r.ui) &&
          (!r.ui.root.window() || r.bar.isHidden() || r.bar.alpha()<=.001)) stopMotion(r.ui);
        if (!swimmers.size) return;
        const tank=swimmers.values().next().value;
        orientation=get(get(tank.root.window(),'windowScene'),'interfaceOrientation')||1;
      }
      const sample=fused?sensor.deviceMotion():sensor.accelerometerData();
      const g=sample && (fused?sample.gravity():sample.acceleration());
      let x=g?.[0]??g?.x, y=g?.[1]??g?.y, z=g?.[2]??g?.z;
      if (sample && fused && (!Number.isFinite(x+y+z) || Math.abs(x)+Math.abs(y)+Math.abs(z)<.02)) {
        // Scalar angles also work where three-component structs aren't bridged.
        const a=get(sample,'attitude'),pitch=get(a,'pitch'),roll=get(a,'roll');
        if (Number.isFinite(pitch) && Number.isFinite(roll)) {
          x=Math.sin(roll)*Math.cos(pitch); y=-Math.sin(pitch); z=-Math.cos(roll)*Math.cos(pitch);
        }
      }
      if (!Number.isFinite(x+y+z) || Math.abs(x)+Math.abs(y)+Math.abs(z)<.02) {
        if (++misses>=(slow?6:22)) retryWater();
        return;
      }
      if (!reported) {
        reported=true;
        log('Volt Aquarium: live tilt active.');
      }
      misses=0;
      const across=orientation===3?y:orientation===4?-y:orientation===2?-x:x;
      // Lowering the right edge should make the surface climb the right wall.
      const target=Math.abs(across)<.024?0:within(-across*2.55,-1,1);
      const delta=target-tiltPos;
      if (Math.abs(delta)<.024 && Math.abs(velocity)<.013) {
        velocity=0;
        if (!target && tiltPos) {
          tiltPos=0;
          for(const u of swimmers) angleTank(u,0);
        }
        if (!slow && ++still>=20) paceWater(true);
        return;
      }
      if (slow) paceWater(false);
      still=0;
      velocity=velocity*.55+delta*.29;
      tiltPos=within(tiltPos+velocity,-1.12,1.12);
      for(const u of swimmers) angleTank(u,tiltPos);
    } catch (_) { retryWater(); }
  }
  function tiltTank(u) {
    if (!cfg.tilt || !u.cache.pct) return;
    if (motionUnavailable) return parallax(u);
    swimmers.add(u);
    if (u.spray) u.spray.setHidden_(false);
    if (meterStop) { angleTank(u,tiltPos);return; }
    try {
      if (!sensor) {
        const M=cls('CMMotionManager');
        if (M && M.instancesRespondToSelector_('isAccelerometerAvailable')) sensor=M.alloc().init();
      }
      if (!startWater(fused)) retryWater();
    } catch (_) { retryWater(); }
  }
  function beginSwim(u,mode,low,charging,full) {
    if (u.moving && u.motionMode===mode && u.rate===cfg.speed && u.tilt===cfg.tilt) return;
    stopMotion(u);
    u.motionMode=mode; u.rate=cfg.speed; u.tilt=cfg.tilt; u.moving=true;
    const K=cls('CAKeyframeAnimation'), G=cls('CAAnimationGroup'), now=Date.now()/1000;
    const span=(low?14.4:charging?5.4:full?9.6:7.2)*100/cfg.speed;
    // Carry the pose across a pause, speed change or power transition.
    const phase=u.phase ?? ((now%span)/span);
    u.span=span;
    u.origin=now-phase*span;
    const dx='transform.translation.x',dy='transform.translation.y',angle='transform.rotation.z';
    const wide='transform.scale.x',tall='transform.scale.y',size='transform.scale',fade='opacity';
    const sin=t=>Math.sin(2*Math.PI*t), wave=(n,a,b=0)=>t=>a*sin(n*t+b);
    function play(view,cycles,steps,channels) {
      const seconds=span/cycles;
      const times=Array.from({length:steps+1},(_,i)=>i/steps);
      const g=G.animation();
      g.setAnimations_(channels.map(([key,curve])=>{
        const a=K.animationWithKeyPath_(key);
        a.setKeyTimes_(times);
        a.setValues_(times.map(t=>Math.round(curve(t)*10000)/10000));
        a.setDuration_(seconds);
        return a;
      }));
      g.setDuration_(seconds);
      g.setRepeatCount_(1e8);
      if (can(g,'setTimeOffset:')) g.setTimeOffset_((phase*span)%seconds);
      u.tracks.push(view);
      view.layer().addAnimation_forKey_(g,aquariumKey);
    }
    return {play,dx,dy,angle,wide,tall,size,fade,sin,wave};
  }
  function buildToon() {
    const jelly=cfg.tank===1, shark=cfg.tank===2;
    const [base,ink,water,signal]=cfg.palette===schemes.Original?[
      ['04292F','FFFDF5','34E8CF','FFCB96'],
      ['120D38','FFFAFF','9670FF','7FF7FF'],
      ['041A34','F4FCFF','33BBFF','95EBFF']
    ][cfg.tank]:cfg.palette;
    const text=color(ink), tint=color(water);
    const root=box(null,0,0,62,22,null,11);
    root.setClipsToBounds_(true);
    root.setTag_(tag);
    const pool=box(root,0,0,62,22,null);
    const rear=picture(pool,'t_surf',[-32,0,96,32],color(signal));
    const sea=picture(pool,'t_surf',[0,0,96,32],tint);
    const cx=cfg.number?31.9:25.5;
    const fizz=picture(pool,'t_bubbles',[cx-10,5,5,11]);
    fizz.setHidden_(true);
    const w=jelly?15.5:shark?21.2:20.3, h=jelly?w*112/96:w*2/3;
    const actor=box(pool,cx-w/2,11-h/2,w,h,null);
    const part=(key,x,y,width,height)=>{
      const d=w/(jelly?96:120);
      return picture(actor,key,[x*d,y*d,width*d,height*d]);
    };
    let tail,fin,body,detail;
    if (jelly) {
      tail=part('t_jellyVeil',0,-24,96,136);
      fin=part('t_jellyFrills',0,-24,96,136);
      body=part('t_jellyBell',0,0,96,112);
      detail=picture(pool,'t_motes',[cx-12,3,24,16]);
    } else if (shark) {
      tail=part('t_sharkTail',0,12,64,64);
      body=part('t_sharkBody',0,0,120,80);
      fin=part('t_sharkFin',46,22,56,56);
      detail=picture(pool,'t_wake',[cx-11.8,6.1,10,8]);
      detail.setAlpha_(.24);
    } else {
      tail=part('t_koiTail',0,5,70,70);
      body=part('t_koiBody',0,0,120,80);
      fin=part('t_koiFin',46,25,52,52);
      detail=picture(pool,'t_bloom',[cx+2.6,-.1,7.6,7.6]);
    }
    const glass=picture(root,'t_glass',[0,0,62,22],tint);
    const value=label(root,2,2.6,17.6,16.8,12.3,text);
    value.setHidden_(!cfg.number);
    const bolt=picture(root,'bolt',[2.1,7.2,4.7,7.6],tint);
    const wifi=make(IV,root,[45.25,3.4,13,9.1]);
    wifi.setContentMode_(1); wifi.setTintColor_(text);
    const radio=label(root,43.65,2.7,16.2,10.6,8.4,text);
    const dots=[0,1,2,3].map(i=>box(root,45.3+3.46*i,14,2.6,2.75,color(signal),1.3));
    return {aquarium:true,toon:true,effects:[],pool,root,base,water,sea,rear,glass,fizz,value,bolt,radio,wifi,dots,actor,
      tail,body,fin,detail,jelly,shark,cx,w,h,cache:{},moving:false,tracks:[]};
  }
  function paintToon(u,s) {
    const p=u.cache, low=s.power===2, charging=s.power===1, full=s.pct===100;
    if (u.clarity!==cfg.clarity || p.power!==s.power) {
      u.clarity=cfg.clarity;
      const amount=(1-cfg.clarity/100)*(u.water==='FFFFFF' ? .65 : u.water==='DAF35B' ? .82 : 1);
      u.root.setBackgroundColor_(color(u.base,.79+.21*amount));
      u.sea.setAlpha_(amount);
      u.rear.setAlpha_(amount*.41);
      u.actor.setAlpha_(low ? .8 : 1);
      const hue=cfg.stateColors && s.power?(u.base==='FFE7EE'?
        ['','008553','BE273D','916500']:['','53EA91','FF545F','FED24C'])[s.power]:u.water;
      const tint=color(hue);
      u.sea.setTintColor_(tint);
      u.glass.setTintColor_(tint);
      u.bolt.setTintColor_(tint);
      u.bolt.setHidden_(!charging);
      u.bolt.setFrame_(cfg.number?[2.1,7.2,4.7,7.6]:[4.6,5.8,6.1,10.4]);
      if (cfg.number) u.value.setFrame_(charging?[7,2.6,12.8,16.8]:[2,2.6,17.6,16.8]);
    }
    if (s.pct!==p.pct || u.tilted!==cfg.tilt) {
      u.tilted=cfg.tilt;
      const y=22*(1-s.pct/100),h=cfg.tilt?32:25,f=cfg.tilt?waterline(s.pct)-.06*h:full?-2.5:y-.06*h;
      u.sea.setFrame_([0,f,96,h]);
      u.rear.setFrame_([-32,full?f:f-.45,96,h]);
      u.sea.setHidden_(!s.pct);
      u.rear.setHidden_(!s.pct);
      if (cfg.number) u.value.setText_(String(s.pct));
    }
    if (p.power!==s.power || full!==(p.pct===100)) {
      u.fizz.setHidden_(!charging || full);
      u.actor.setCenter_([u.cx,low?(u.jelly?12.45:14):11]);
    }
    if (s.wifi!==p.wifi || s.radio!==p.radio) {
      const icon=s.wifi>=0?symbol(s.wifi):null;
      if (icon) u.wifi.setImage_(icon);
      u.wifi.setHidden_(!icon); u.radio.setHidden_(!!icon);
      if (!icon) u.radio.setText_(s.wifi>=0?'W'+s.wifi:s.radio);
    }
    if (s.cell!==p.cell) u.dots.forEach((d,i)=>d.setAlpha_(i<s.cell?1:.25));
    u.cache=s;
  }
  function swimToon(u) {
    const s=u.cache, full=s.pct===100, low=s.power===2, charging=s.power===1 && !full;
    const mode=(full?'full':low?'rest':charging?'charge':'swim')+(s.pct?'':'-empty');
    try {
      const kit=beginSwim(u,mode,low,charging,full);
      if (!kit) return;
      const {play,dx,dy,angle,wide,tall,size,fade,sin,wave}=kit;
      if (full) {
        play(u.glass,2,16,[[fade,t=>.8+.2*sin(t)]]);
      } else if (s.pct) {
        play(u.sea,1,1,[[dx,t=>-32*t]]);
        if (!low) play(u.rear,2,1,[[dx,t=>32*t]]);
      }
      if (charging) play(u.fizz,3,24,[[dy,t=>10-20*t],[dx,wave(1,.85)],
        [fade,t=>.87*sin(.5*t)**2],[size,t=>.62+.44*t]]);
      const travel=low ? .27 : cfg.number ? 1 : 2.45;
      const energy=low ? .35 : charging ? 1.12 : 1;
      if (u.jelly) {
        const pulse=t=>sin(t)*.75+sin(2*t-.12)*.25;
        play(u.actor,1,40,[[dx,wave(1,2.3*travel)],[dy,wave(2,1.15*energy,.07)],[angle,wave(1,.13*energy,.19)]]);
        play(u.body,2,22,[[wide,t=>1+.18*energy*pulse(t)],[tall,t=>1-.115*energy*pulse(t)]]);
        play(u.tail,2,24,[[angle,wave(1,.23*energy,-.13)],[tall,t=>1+.075*energy*sin(t-.18)]]);
        play(u.fin,2,24,[[angle,wave(1,-.18*energy,.09)],[wide,t=>1+.1*energy*sin(t-.28)]]);
        if (!low) play(u.detail,2,20,[[dy,wave(1,1.2)],[fade,t=>.65+.35*sin(t)]]);
      } else if (u.shark) {
        const burst=t=>((1+sin(t-.11))/2)**6;
        play(u.actor,1,56,[[dx,t=>travel*(-1.25+3.15*burst(t)+.37*sin(2*t))],
          [dy,wave(1,-1.35*energy,-.05)],[angle,wave(2,-.105*energy,.03)]]);
        play(u.tail,1,72,[[angle,t=>energy*(.23+.22*burst(t))*sin(5*t+.22*sin(t-.11))],
          [wide,t=>1-.16*energy*sin(5*t)**2]]);
        play(u.fin,2,22,[[angle,wave(1,.16*energy,.32)]]);
        if (!low) play(u.detail,1,40,[[dx,t=>travel*(1.6-3*burst(t-.06))],[fade,t=>.08+.85*burst(t-.045)]]);
      } else {
        play(u.actor,1,36,[[dx,wave(1,1.8*travel,.05)],[dy,wave(2,-1.42*energy)],[angle,wave(2,-.16*energy,.22)]]);
        play(u.tail,4,24,[[angle,wave(1,.41*energy,-.16)],[wide,t=>1-.1*energy*sin(t-.1)**2]]);
        play(u.fin,3,22,[[angle,wave(1,.36*energy,.12)],[tall,t=>1+.12*energy*sin(t-.09)]]);
        if (!low) play(u.detail,1,32,[[dx,wave(1,2.1)],[dy,t=>.38-.84*sin(2*t+.15)],[angle,t=>t*2*Math.PI]]);
      }
      tiltTank(u);
    } catch (_) {
      stopMotion(u); u.staticOnly=true;
    }
  }
  function swimTank(u) {
    const s=u.cache, full=s.pct===100, low=s.power===2, charging=s.power===1 && !full;
    const mode=(full?'full':low?'rest':charging?'charge':'swim')+(s.pct?'':'-empty');
    try {
      const kit=beginSwim(u,mode,low,charging,full);
      if (!kit) return;
      const {play,dx,dy,angle,wide,tall,size,fade,sin,wave}=kit;
      if (full) {
        play(u.gleam,2,16,[[fade,t=>.79+.21*sin(t)]]);
      } else if (s.pct) {
        // Layers carrying the same wave period return to exactly the same crest.
        play(u.sea,1,1,[[dx,t=>-36*t]]);
        play(u.foam,1,1,[[dx,t=>-36*t]]);
        if (!low) play(u.rear,2,1,[[dx,t=>36*t]]);
      }
      if (charging) play(u.fizz,3,24,[[dy,t=>10-20*t],[dx,wave(1,.85)],
        [fade,t=>.87*sin(.5*t)**2],[size,t=>.62+.44*t]]);
      const travel=(cfg.number?9.05:15.6)*(low ? .62 : 1);
      const energy=low ? .38 : charging ? 1.09 : 1;
      if (u.jelly) {
        const pulse=t=>sin(t)*.75+sin(2*t-.12)*.25;
        play(u.actor,1,40,[[dx,wave(1,travel*.86)],[dy,wave(3,.96*energy,.07)],[angle,wave(1,.19*energy,.23)],[size,t=>1-.19*sin(t)**2]]);
        play(u.body,3,22,[[wide,t=>1+.16*energy*pulse(t)],[tall,t=>1-.105*energy*pulse(t)]]);
        play(u.tail,3,24,[[angle,wave(1,.23*energy,-.13)],[tall,t=>1+.075*energy*sin(t-.18)]]);
        play(u.fin,3,24,[[angle,wave(1,-.18*energy,.09)],[wide,t=>1+.1*energy*sin(t-.28)]]);
        if (!low) play(u.detail,2,20,[[dy,wave(1,1.2)],[fade,t=>.65+.35*sin(t)]]);
      } else {
        // A curved path slows at the ends. Project the heading onto the
        // glass, blending through an actual head-on pose as the fish turns.
        const turn=t=>t+(u.shark ? .023 : .009)*sin(2*t);
        const heading=t=>{
          const c=sin(turn(t)+.25);
          return c/Math.sqrt(.087+.913*c*c);
        };
        const bank=t=>Math.abs(heading(t)), depth=t=>1-.39*sin(turn(t))**2;
        const burst=t=>((1+sin(2*t+.245))/2)**5;
        play(u.actor,1,64,[[dx,t=>travel*sin(turn(t))],
          [dy,t=>energy*(-.68*sin(2*t-.17)+.21*sin(3*t)-.36*sin(t)**2)],
          [angle,t=>energy*(-.09*sin(2*t+.1)+.037*sin(4*t))]]);
        play(u.side,1,96,[[wide,t=>heading(t)*depth(t)],[tall,depth],[fade,t=>Math.min(1,bank(t)*1.45)]]);
        play(u.face,1,96,[[fade,t=>Math.max(0,1-1.18*bank(t))],[dx,t=>heading(t)*2],[size,t=>.74+.17*bank(t)]]);
        if (u.shark) {
          play(u.tail,2,42,[[angle,t=>energy*(.19+.19*burst(t/2))*sin(4*t+.195*sin(t+.2))],
            [wide,t=>1-.2*energy*sin(4*t)**2]]);
          play(u.fin,4,20,[[angle,wave(1,.17*energy,.32)]]);
          if (!low) play(u.detail,2,28,[[dx,t=>-1.8*burst((t-.08)/2)],[fade,t=>.06+.8*burst((t-.065)/2)]]);
        } else {
          play(u.tail,6,24,[[angle,wave(1,.39*energy,-.16)],[wide,t=>1-.14*energy*sin(t-.1)**2]]);
          play(u.fin,4,22,[[angle,wave(1,.34*energy,.12)],[tall,t=>1+.11*energy*sin(t-.09)]]);
          if (!low) play(u.detail,1,36,[[dx,wave(1,5.15)],[dy,t=>.24-.57*sin(2*t+.15)],[angle,t=>t*2*Math.PI]]);
        }
      }
      tiltTank(u);
      // A short arc of spray is revealed only at the raised bank. Its
      // lateral travel follows the phone and its vertical travel to the wave.
      if ((u.effects.length || swimmers.has(u)) && !low) play(u.spray,5,18,[
        [dy,t=>.44-1.35*sin(.5*t)**2],[tall,t=>.84+.31*sin(.5*t)**2]]);
    } catch (_) {
      stopMotion(u); u.staticOnly=true;
    }
  }
  // The meter changes width. Its rounded mask, text, and signal pips are reused.
  function build() {
    if (cfg.tank>=0) {
      try { return cfg.toon ? buildToon() : buildTank(); }
      catch (_) { log('Volt Capsule: tank art unavailable. Using the solid capsule.'); }
    }
    if (cfg.style==='Weeb') {
      try { return buildWeeb(); }
      catch (_) { log('Volt Capsule: character artwork unavailable. Using the solid capsule.'); }
    }
    if (cfg.duo) {
      const duo=buildDuo();
      if (duo) return duo;
    }
    const porcelain=cfg.style==='Porcelain', palette=cfg.palette;
    const base=porcelain?'FAFAF8':palette[0], ink=porcelain?'121419':palette[1];
    const signal=palette[porcelain?5:3], darkText=porcelain||base==='FFE7EE';
    const bg=color(base), fg=color(ink), accent=color(signal);
    const outline=cfg.style==='Duo Filled'||porcelain||cfg.guard, rail=cfg.style==='Underline';
    const root=box(null,0,0,62,22,outline?color(darkText?'CDBFC9':'494957'):bg,11);
    root.setTag_(tag);
    root.setClipsToBounds_(true);
    const meter=rail ? box(root,9,18.4,44,1.65,null,0.8) : box(root,0,0,62,22,null);
    if (outline) box(root,1.5,1.5,59,19,bg,9.5);
    const x=cfg.number?36:21.5, dy=rail?-1:0;
    const value=label(root,6,dy,26,22,12.5,fg);
    const bolt=label(root,cfg.number?27:7,dy,9,22,10.5,fg);
    bolt.setText_('+');
    const radio=label(root,x-2,2+dy,23,11,8,fg);
    const wifi=IV?make(IV,root,[x+2,3+dy,15,10]):null;
    if (wifi) { wifi.setContentMode_(1); wifi.setTintColor_(fg); }
    const dots=[0,1,2,3].map(i=>box(root,x+1.2+i*4.6,14.6+dy,3,3,accent,1.5));
    return {root,meter,rail,darkText,value,bolt,radio,wifi,dots,cache:{}};
  }
  function paint(u,s) {
    if (u.aquarium) return u.toon ? paintToon(u,s) : paintTank(u,s);
    if (u.weeb) return paintWeeb(u,s);
    if (u.duo) return paintDuo(u,s);
    const p=u.cache;
    if (s.power!==p.power || s.pct!==p.pct) {
      let hue=cfg.palette[cfg.style==='Porcelain'?4:2];
      if (cfg.stateColors && s.power) hue=(u.darkText ?
        ['','008553','BE273D','916500'] : ['','53EA91','FF545F','FED24C'])[s.power];
      if (s.power!==p.power) {
        u.meter.setBackgroundColor_(color(hue,cfg.style==='Tinted Fill'?0.29:1));
        u.bolt.setHidden_(s.power!==1);
        u.value.setHidden_(!cfg.number);
        u.value.setFrame_([s.power===1?5:6,u.rail?-1:0,s.power===1?22:26,22]);
      }
      if (s.pct!==p.pct) {
        u.meter.setFrame_(u.rail?[9,18.4,44*s.pct/100,1.65]:[0,0,62*s.pct/100,22]);
        if (cfg.number) u.value.setText_(String(s.pct));
      }
    }
    if (s.wifi!==p.wifi || s.radio!==p.radio) {
      const icon=s.wifi>=0 && u.wifi ? symbol(s.wifi) : null;
      if (u.wifi) {
        if (icon) u.wifi.setImage_(icon);
        u.wifi.setHidden_(!icon);
      }
      u.radio.setHidden_(!!icon);
      if (!icon) u.radio.setText_(s.wifi>=0 ? 'W'+s.wifi : s.radio);
    }
    if (s.cell!==p.cell) u.dots.forEach((d,i)=>d.setAlpha_(s.cell>i?1:0.22));
    u.cache=s;
  }
  const asRect = (v,bar) => v.convertRect_toView_(v.bounds(),bar);
  function statusText(v) {
    const t=String(get(v,'text')||get(v,'originalText')||'').trim().toUpperCase()
      .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g,'').replace(/\s+/g,' ');
    if (/^(?:100|\d{1,2}) ?%$/.test(t)) return '%';
    return /^(?:[2345]G(?:[ +]?(?:UC|UW|UWB|E|SA|\+))?|LTE\+?|CELL|EDGE|GPRS|1X)$/.test(t) ? t : '';
  }
  // Some OS versions use ordinary image views for charge, signal and radio.
  // Only accept those via an explicit status item. A generic image, carrier
  // name, SOS alert or privacy indicator is never selected by proximity.
  function itemViews(bar,add) {
    const items=get(bar,'items');
    if (!items || typeof items!=='object') return;
    for (const item of Object.values(items)) {
      if (!item || typeof item.respondsToSelector_!=='function') continue;
      const kind=groupName(item);
      const link=(field,type)=>{
        const v=get(item,field);
        if (v && typeof v.isDescendantOfView_==='function' &&
            v.isDescendantOfView_(bar) && v.tag()!==tag) add(v,type);
      };
      if (/StatusBarBatteryItem$/i.test(kind)) {
        link('batteryView','battery');
        link('staticBatteryView','battery');
        link('percentView','percent');
        link('chargingView','charge');
      } else if (/StatusBarWifiItem$/i.test(kind)) {
        link('signalView','wifi');
        link('networkIconView','wifi');
        link('rawStringView','wifi');
      } else if (/StatusBarCellularItem$/i.test(kind)) {
        link('signalView','cell');
        link('networkTypeView','network');
        link('rawStringView','cell');
      }
    }
  }
  function inspect(r) {
    const bar=r.bar, found=[], fg=get(bar,'foregroundView');
    function add(v,type) {
      if (!found.some(a=>same(a.v,v))) found.push({v,type});
    }
    if (cfg.guard) {
      try { itemViews(bar,add); } catch (_) { /* Continue with the foreground hierarchy. */ }
    }
    if (r.incoming && r.incoming.isDescendantOfView_(bar)) add(r.incoming,'battery');
    let budget=240;
    function visit(v,depth) {
      if (--budget<0 || depth>18 || v.tag()===tag) return;
      const name=groupName(v);
      if (bars.includes(name)) return;
      if (v.isKindOfClass_('_UIBatteryView')) { add(v,'battery'); return; }
      if (/StatusBar.*StringView$/i.test(name) || strings.includes(name)) {
        if (statusText(v)) add(v,'label');
        return;
      }
      if (/StatusBar.*(?:Cellular|Wifi).*View$/i.test(name) &&
          !/Service|Carrier|Warning|Privacy|SOS|Forwarding|Container/i.test(name)) {
        add(v,/wifi/i.test(name)?'wifi':'cell');
      }
      for (const child of v.subviews()||[]) {
        if (budget<=0) break;
        visit(child,depth+1);
      }
    }
    // Inspect the real foreground first, then adjacent transition groups.
    const primary=fg && !same(fg,bar) && fg.isDescendantOfView_(bar) ? fg : null;
    if (primary) visit(primary,0);
    for (const v of bar.subviews()||[]) if (!same(v,primary) && budget>0) visit(v,0);
    r.parts=found;
    r.foreground=primary || bar;
    r.foregroundSize=r.foreground.subviews().length;
    r.inspected=Date.now();
    r.measured=false;
  }
  function readStrength(data,sel,view,max) {
    const entry=get(data,sel);
    const enabled=get(entry,'isEnabled');
    if (enabled!=null && !enabled) return -1;
    const n=get(entry,'displayValue') ?? get(view,'numberOfActiveBars');
    if (n==null || !Number.isFinite(Number(n))) return -1;
    return within(Math.round(Number(n)),0,max);
  }
  // Control Center can briefly measure only the radio label or Wi-Fi.
  // Compare both ends in this bar's coordinates, before applying user offsets.
  function controlStart(r,w,start,edge,missingCell,provisional) {
    let a=r.controlAnchor;
    if (!a || Math.abs(a.width-w)>1) {
      let first=start;
      // On the first frame the signal group's bounds may be ready before
      // its cellular icon. Only trust a tight container around this row.
      if (missingCell) {
        const container=r.battery.superview();
        const group=container && asRect(container,r.bar);
        if (frameOK(group) && group[2]<=132 && edge-group[0]>=62 &&
            edge<=group[0]+group[2]+1 && start>group[0] && start-group[0]<=44)
          first=group[0];
      }
      // A full-width foreground has no useful group bounds. Borrow only
      // the measured span of a matching row in the same window.
      if (first===start) {
        const source=records.find(x=>x!==r && !x.cc && x.ui && x.lost==null && x.row &&
          Math.abs(x.row.width-w)<=1 && Math.abs(x.row.edge-edge)<=1 &&
          same(x.bar.window(),r.bar.window()));
        if (source) {
          const prior=edge-source.row.span;
          if (start-prior>2 && start-prior<=44) first=prior;
        }
      }
      a=r.controlAnchor={width:w,start:first,edge,until:0,revealUntil:0,seen:r.last};
    }
    const shift=start-a.start, travel=edge-a.edge;
    // A hidden row can spend an entire scroll at an intermediate position.
    // Do not let it replace the last visible measurement before the crossfade.
    if (r.covered && shift>2) return a.start;
    if (a.resume || r.last-a.seen>1000) {
      a.resume=false; a.until=0; a.revealUntil=r.last+160;
    }
    a.seen=r.last;
    const revealing=r.last<a.revealUntil;
    if (shift>2 && (shift-travel>2 || revealing)) {
      if (!a.until) a.until=r.last+160;
      if (!provisional && r.last<a.until) schedule(r,(a.until-r.last)/1000,true);
      // An expected but unmeasurable cell is not a new left edge. After the
      // single recheck, wait for a real status event without polling.
      if (r.last<a.until || missingCell)
        return revealing || missingCell ? a.start : a.start+Math.max(0,travel);
    }
    a.start=start; a.edge=edge; a.until=0;
    return start;
  }
  function snapshot(r) {
    const bar=r.bar, bounds=bar.bounds(), w=bounds[2];
    const compact=r.cc && w<210;
    if (!frameOK(bounds) || w<(compact?62:210) || bounds[3]>120) return;
    const minimum=compact?0:w/2;
    // During a transition iOS can attach the new battery before retiring the old one.
    const candidates=[];
    for (const a of r.parts) {
      if (a.type!=='battery' || !a.v.isDescendantOfView_(bar) || (a.v.isHidden()&&!ownerOf(a.v))) continue;
      const z=asRect(a.v,bar);
      if (frameOK(z) && z[0]>=minimum && z[0]<w && z[2]<=65 && z[3]<=40) candidates.push({v:a.v,z});
    }
    if (!candidates.length) return;
    const battery=candidates.find(t=>same(t.v,r.incoming) && can(t.v,'chargePercent')) ||
      candidates.find(t=>can(t.v,'chargePercent')) || candidates[candidates.length-1];
    const b=battery.v, box=battery.z;
    const y=box[1]+box[3]/2;
    if (y<0 || y>bounds[3]) return;
    r.battery=b; r.incoming=null;
    let left=box[0], radio='', wifiView=null, cellView=null;
    const targets=candidates.filter(t=>Math.abs(t.z[1]+t.z[3]/2-y)<=12).map(t=>t.v);
    for (const {v,type} of r.parts) {
      if (type==='battery' || !v.isDescendantOfView_(bar) || (v.isHidden()&&!ownerOf(v))) continue;
      const z=asRect(v,bar);
      if (!frameOK(z) || z[0]<minimum || z[0]>=w || Math.abs(z[1]+z[3]/2-y)>12 ||
        z[2]>54 || z[3]>32 || Math.abs(z[0]-box[0])>104) continue;
      if (type==='charge' || type==='percent') {
        if (Math.abs(z[0]-box[0])<54) targets.push(v);
        continue;
      }
      if (type==='label' || type==='network') {
        const name=statusText(v);
        if (!name && (type!=='network' || get(v,'text'))) continue;
        if (name==='%') {
          if (Math.abs(z[0]-box[0])<52) targets.push(v);
          continue;
        }
        if (name) radio=name;
      } else if (z[0]>=box[0]+box[2]) continue;
      else if (type==='wifi') wifiView=v;
      else cellView=v;
      left=Math.min(left,z[0]);
      targets.push(v);
    }
    r.validTargets=targets;
    const data=get(bar,'currentData')||get(bar,'currentAggregatedData');
    const raw=get(b,'chargePercent');
    const valid=Number.isFinite(raw) && raw>=0 && raw<=1;
    // A pull-down creates a different status bar. Carry only measured values,
    // never view references. A borrowed reading cannot renew its own deadline.
    const provisional=!data || !valid;
    if (provisional) {
      if (r.lost!=null && Date.now()-r.lost>=grace) return;
      // After a long idle period, sample a live sibling on demand. Inactive
      // status bars don't need a timer just to maintain a handoff cache.
      if (!recent || Date.now()-recent.time>20000) {
        const source=records.find(x=>x!==r && x.ui && x.lost==null && x.battery &&
          x.bar.window() && !x.bar.isHidden() && x.battery.isDescendantOfView_(x.bar));
        if (!source) return;
        const level=get(source.battery,'chargePercent');
        if (!Number.isFinite(level) || level<0 || level>1) return;
        recent={time:Date.now(),reading:{...source.ui.cache,pct:Math.round(level*100)}};
      }
    }
    const powerEntry=get(data,'mainBatteryEntry');
    const charging=get(b,'chargingState') ?? get(powerEntry,'state');
    const saver=get(b,'saverModeActive') ?? get(powerEntry,'saverModeActive');
    const pct=valid?Math.round(100*raw):recent.reading.pct;
    const power=provisional && charging==null ? recent.reading.power :
      charging===1 ? 1 : pct<=20 ? 2 : saver ? 3 : 0;
    const wifi=data || wifiView ? readStrength(data,'wifiEntry',wifiView,3) :
      radio ? -1 : recent.reading.wifi;
    const cell=data || cellView ? readStrength(data,'cellularEntry',cellView,4) : recent.reading.cell;
    if (provisional && !radio && wifi<0) radio=recent.reading.radio;
    // Keep the measured Wi-Fi value or real cellular text. Never invent a radio type.
    const reading={pct,power,wifi,cell,radio:radio || (cell>0?'CELL':'–')};
    if (cfg.style==='Weeb'||cfg.tank>=0) reading.saver=!!saver;
    if (cfg.duo) {
      const ink=get(bar,'foregroundColor')||get(cellView||wifiView,'activeColor');
      reading.ink=can(ink,'CGColor') ? ink : get(C,'labelColor')||color('FFFFFF');
    }
    let host=bar;
    // In Control Center the signal group itself can slide while covered,
    // even without a layout callback. Position on the stable bar instead.
    if (cfg.track && !r.cc && left<box[0]) {
      let parent=b.superview();
      for (let i=0;i<12 && parent && !same(parent,bar);i++,parent=parent.superview()) {
        if (!parent.isHidden() && !parent.clipsToBounds() &&
            targets.every(t=>!same(parent,t) && t.isDescendantOfView_(parent))) {
          host=parent;
          break;
        }
      }
    }
    const end=w-(compact?1:18), edge=box[0]+box[2];
    let start=left<box[0] ? left : edge-82;
    if (r.cc && cfg.track) {
      start=controlStart(r,w,start,edge,!cellView && cell>=0,provisional);
    } else if (cfg.track && !provisional && cellView && left<box[0]) {
      const span=edge-start;
      if (!r.row || r.row.width!==w || r.row.edge!==edge || r.row.span!==span)
        r.row={width:w,edge,span};
    }
    const scale=Math.min(cfg.scale,(end-minimum)/62);
    const anchor=cfg.track ? start+cfg.gap+31*scale : w-72;
    const x=within(anchor+cfg.dx,minimum+31*scale,end-31*scale);
    const xy=bar.convertPoint_toView_([x,y],host);
    if (!xy || !xy.every(Number.isFinite)) return;
    return {targets,host,xy,scale,reading,provisional};
  }
  const owns = (r,v) => r.muted.some(t=>same(t,v));
  const ownerOf = v => records.find(r=>owns(r,v));
  function restore(r,v) {
    const extra=r.guards.find(g=>same(g.v,v));
    try { if (v.isHidden()) v.setHidden_(false); } catch (_) {}
    if (extra) {
      try { if (extra.layer.isHidden()) extra.layer.setHidden_(false); } catch (_) {}
      r.guards=r.guards.filter(g=>g!==extra);
    }
  }
  function suppress(r,v) {
    const previous=ownerOf(v);
    if (previous && previous!==r) {
      // UIKit can move an entire group to a new bar without replacing its views.
      // Hand ownership over before releasing the old capsule.
      previous.muted=previous.muted.filter(t=>!same(t,v));
      const g=previous.guards.find(t=>same(t.v,v));
      if (g) {
        previous.guards=previous.guards.filter(t=>t!==g);
        r.guards.push(g);
      }
      r.muted.push(v);
      if (previous.ui && !previous.ui.root.isDescendantOfView_(previous.bar)) {
        stopMotion(previous.ui);
        previous.ui.root.removeFromSuperview();
        previous.ui=null;
        previous.parts=null;
      }
    }
    if (!previous) {
      if (v.isHidden() || v.layer().isHidden()) return true;
      if (typeof whenGone==='function') whenGone(v,'setHidden:',0);
      r.muted.push(v);
    }
    if (!v.isHidden()) v.setHidden_(true);
    if (!cfg.guard) return !!v.isHidden();
    // Some signal views manage their backing layer separately. Change only
    // that leaf, and only when its native visibility write didn't propagate.
    const layer=v.layer();
    if (!layer.isHidden()) {
      if (!r.guards.some(g=>same(g.v,v))) {
        if (typeof whenGone==='function') whenGone(layer,'setHidden:',0);
        r.guards.push({v,layer});
      }
      layer.setHidden_(true);
    }
    return !!layer.isHidden();
  }
  function parentMatching(view,match) {
    for (let v=view.superview(),i=0;v && i<32;v=v.superview(),i++) if (match(v)) return v;
    return null;
  }
  // Control Center crossfades two independent trailing bars. Suppress only
  // our extra copy, keeping the underlying originals owned by their own bars.
  function show(r,on) {
    if (on && r.covered && r.cc && r.controlAnchor) {
      r.controlAnchor.resume=true;
      schedule(r,.016,true);
    }
    r.covered=!on;
    if (r.ui && !!r.ui.root.isHidden()!==!on) r.ui.root.setHidden_(!on);
    if (r.ui && (r.ui.weeb || r.ui.aquarium)) syncMotion(r);
  }
  // A temporary pull-down bar can also sit beside the ordinary bar in one
  // container. Only merge overlapping displays under this exact parent.
  function selectSiblings(parent) {
    if (!parent) return;
    const peers=records.filter(r=>r.ui && r.parent && same(r.parent,parent));
    if (peers.length<2) {
      if (peers.length && peers[0].covered) show(peers[0],true);
      return;
    }
    const order=parent.subviews()||[], list=[];
    for (const r of peers) {
      const index=order.findIndex(v=>same(v,r.bar));
      if (index<0 || !r.ui.root.window()) { show(r,true); continue; }
      let opacity=1;
      for (let p=r.ui.root.superview(), i=0;p && i<16 && !same(p,parent);p=p.superview(),i++) {
        if (p.isHidden()) { opacity=0; break; }
        opacity*=p.alpha();
      }
      const rect=asRect(r.ui.root,parent);
      if (opacity<=0.001 || !frameOK(rect)) { show(r,true); continue; }
      list.push({r,opacity,index,rect});
    }
    list.sort((a,b)=>b.opacity-a.opacity || b.index-a.index);
    const visible=[];
    for (const {r,rect:[x,y,w,h]} of list) {
      const cx=x+w/2, cy=y+h/2;
      const overlap=visible.some(t=>Math.abs(t.cx-cx)<0.7*Math.min(t.w,w) &&
        Math.abs(t.cy-cy)<0.7*Math.min(t.h,h));
      show(r,!overlap);
      if (!overlap) visible.push({cx,cy,w,h});
    }
  }
  function selectTrailing(cc) {
    if (!cc) return;
    const pair=records.filter(r=>r.ui && r.cc && same(r.cc,cc));
    if (pair.length<2) {
      if (pair.length && (pair[0].covered || pair[0].ui.aquarium)) show(pair[0],true);
      return;
    }
    const expanded=get(cc,'expandedStatusBar');
    const a=get(cc,'compactTrailingAlpha'), b=get(cc,'expandedTrailingAlpha');
    const usable=r=>r.ui.root.window() && !r.bar.isHidden() && r.bar.alpha()>0.001;
    const wide=expanded && pair.find(r=>same(r.bar,expanded) || r.bar.isDescendantOfView_(expanded));
    const small=pair.find(r=>r!==wide && usable(r));
    if (!wide || !small || !usable(wide) || !Number.isFinite(a) || !Number.isFinite(b)) {
      for (const r of pair) if (r.covered || r.ui.aquarium) show(r,true);
      return;
    }
    const winner=b>=a ? wide : small;
    show(winner,true);
    show(winner===wide?small:wide,false);
  }
  function selectPanel(r) {
    if (r.cc) selectTrailing(r.cc);
    else selectSiblings(r.parent);
  }
  function bindCenter(r) {
    const old=r.cc, parent=r.parent;
    r.cc=cls('CCUIStatusBar') ? parentMatching(r.bar,v=>v.isKindOfClass_('CCUIStatusBar')) : null;
    if (!same(old,r.cc)) r.controlAnchor=r.row=null;
    r.parent=r.cc ? null : r.bar.superview();
    if (old && !same(old,r.cc)) {
      show(r,true);
      selectTrailing(old);
    }
    if (parent && !same(parent,r.parent)) {
      show(r,true);
      selectSiblings(parent);
    }
  }
  function clear(r) {
    r.verify=null;
    r.controlAnchor=r.row=null;
    for (const v of r.muted) restore(r,v);
    r.muted=[];
    if (r.ui) {
      stopMotion(r.ui);
      try { r.ui.root.removeFromSuperview(); } catch (_) {}
    }
    r.ui=null; r.pos=null; r.parts=null; r.battery=null; r.incoming=null; r.validTargets=null;
    r.foreground=null; r.group=null;
    r.covered=false;
    if (live) selectPanel(r);
  }
  function commit(r,s) {
    const previous=r.ui, old=r.settings;
    const fresh=!previous || old.duo!==cfg.duo || old.palette!==cfg.palette || old.style!==cfg.style ||
      old.number!==cfg.number || old.stateColors!==cfg.stateColors || old.character!==cfg.character || old.tank!==cfg.tank;
    const ui=fresh ? build() : previous, root=ui.root;
    paint(ui,s.reading);
    const key=s.xy.join(',')+'/'+s.scale;
    const attach=!same(root.superview(),s.host);
    if (fresh || attach || key!==r.pos) {
      if (fresh || r.scale!==s.scale) root.setTransform_([s.scale,0,0,s.scale,0,0]);
      root.setCenter_(s.xy);
    }
    if (fresh && typeof whenGone==='function') whenGone(root,'removeFromSuperview',0);
    if (attach) s.host.addSubview_(root);
    if (!root.window() || !root.isDescendantOfView_(r.bar)) {
      if (fresh) root.removeFromSuperview();
      throw Error('No attached display');
    }
    if (!!root.isHidden()!==!!r.covered) root.setHidden_(!!r.covered);
    r.ui=ui; r.pos=key; r.scale=s.scale; r.settings=cfg;
    if (fresh && previous) { stopMotion(previous); previous.root.removeFromSuperview(); }
    // Only take ownership after the replacement is in the same window.
    if (!syncVisibility(r,s.targets)) { clear(r); report(); return false; }
    if (fresh || attach || !r.measured) {
      r.measured=true;
      r.group=r.battery.superview();
      r.count=r.group?(r.group.subviews()||[]).length:0;
      if (r.foreground) r.foregroundSize=r.foreground.subviews().length;
    }
    selectPanel(r);
    if (ui.weeb || ui.aquarium) syncMotion(r);
    if (cfg.guard && (fresh || attach)) checkMount(r);
    return true;
  }
  function syncVisibility(r,targets) {
    r.muted=r.muted.filter(v=>{
      if (targets.some(t=>same(v,t))) return true;
      // A collapsing status item can measure zero during the switch between
      // compact and full size. Do not reveal it while the row is unsettled.
      if (v.isDescendantOfView_(r.bar) && !frameOK(v.bounds())) {
        const part=r.parts && r.parts.find(a=>same(a.v,v));
        if (part && (part.type==='battery'||part.type==='cell'||part.type==='wifi')) return true;
      }
      restore(r,v);
      return false;
    });
    for (const v of targets) {
      if (!suppress(r,v)) return false;
    }
    return true;
  }
  function checkMount(r) {
    // Check only this bar while iOS finishes inserting replacement views.
    // A new session, sleep or removal invalidates both one-shot callbacks.
    const generation=epoch, ticket=r.verify={};
    function check(final) {
      if (!live || generation!==epoch || r.verify!==ticket || !cfg.guard || !powerReady()) return;
      const fg=get(r.bar,'foregroundView')||r.bar;
      const incomplete=r.ui && ((r.ui.cache.wifi>=0 && !r.parts.some(a=>a.type==='wifi')) ||
        (r.ui.cache.cell>=0 && !r.parts.some(a=>a.type==='cell')));
      refresh(r,incomplete || !same(fg,r.foreground) || fg.subviews().length!==r.foregroundSize);
      if (!final && r.verify===ticket) after(.18,()=>check(true));
      else if (r.verify===ticket) r.verify=null;
    }
    after(.02,()=>check(false));
  }
  function forget(r) {
    clear(r);
    const index=records.indexOf(r);
    if (index!==-1) records.splice(index,1);
    r.pending=null;
    if (r.fallback) syncFallback();
  }
  function schedule(r,delay,structural=false) {
    if (asleep || !live) return;
    if (r.pending) { if (structural) r.pending.structural=true; return; }
    const ticket=r.pending={structural}, generation=epoch;
    after(delay,()=>{
      if (!live || generation!==epoch || r.pending!==ticket) return;
      r.pending=null;
      if (powerReady()) {
        if (locked && r.lockData!=null) r.lockData=Date.now();
        refresh(r,ticket.structural || r.lost!=null);
      }
    });
  }
  function retry(r) {
    if (r.lost==null) r.lost=Date.now();
    const remaining=grace-(Date.now()-r.lost);
    if (remaining<=0 || r.pending) return;
    const delays=[0.016,0.05,0.12,0.25,0.45,0.65];
    schedule(r,Math.min(delays[Math.min(delays.length-1,r.attempt++)],remaining/1000+0.002));
  }
  function stale(r) {
    // A brief data gap is normal when changing windows. Keep the attached display.
    if (r.ui && (!r.ui.root.window() || !r.ui.root.isDescendantOfView_(r.bar))) clear(r);
    if (r.lost==null) r.lost=Date.now();
    if (Date.now()-r.lost>=grace) {
      if (r.ui) clear(r);
      return;
    }
    if (r.ui) {
      if (!r.covered && r.ui.root.isHidden()) r.ui.root.setHidden_(false);
      if (r.validTargets) {
        if (!syncVisibility(r,r.validTargets)) clear(r);
      } else for (const v of r.muted)
        if (v.isDescendantOfView_(r.bar) && !suppress(r,v)) { clear(r); break; }
    }
    retry(r);
  }
  function report() {
    if (!warned) { warned=true; log('Volt Capsule: unsupported or incomplete status bar. Retrying with stock fallback.'); }
  }
  function refresh(r,rescan) {
    if (busy || !live || asleep) return;
    busy=true;
    let began=false;
    try {
      if (!r.bar.window()) { forget(r); return; }
      r.last=Date.now();
      r.validTargets=null;
      if (r.bar.isHidden()) { stopMotion(r.ui); selectPanel(r); return; }
      if (rescan || !r.parts || !r.ui || r.last-r.inspected>=2500 ||
          (r.group && (r.group.subviews()||[]).length!==r.count) ||
          r.parts.some(p=>!p.v.isDescendantOfView_(r.bar))) inspect(r);
      const s=snapshot(r);
      if (!s) { stale(r); return; }
      if (!s.provisional && r.ui && r.settings===cfg && r.lost==null &&
          r.pos===s.xy.join(',')+'/'+s.scale && same(r.ui.root.superview(),s.host) &&
          !!r.ui.root.isHidden()===r.covered && r.muted.length===s.targets.length &&
          s.targets.every(v=>owns(r,v) && v.isHidden()) &&
          (!cfg.guard || r.guards.every(g=>g.layer.isHidden())) &&
          Object.keys(s.reading).every(k=>k==='ink'?same(s.reading[k],r.ui.cache[k]):s.reading[k]===r.ui.cache[k])) {
        recent={time:r.last,reading:s.reading};
        if (records.length>1) selectPanel(r);
        if ((r.ui.weeb || r.ui.aquarium) && !r.ui.moving) syncMotion(r);
        else if (r.ui.aquarium && r.bar.alpha()<=0.001) stopMotion(r.ui);
        return;
      }
      if (transaction) { T.begin(); began=true; T.setDisableActions_(true); }
      if (!commit(r,s)) return;
      if (s.provisional) retry(r);
      else {
        recent={time:Date.now(),reading:s.reading};
        r.lost=null; r.attempt=0;
      }
    } catch (_) {
      report();
      try { stale(r); } catch (_) { clear(r); }
    } finally {
      try { if (began) T.commit(); } finally { busy=false; }
    }
  }
  function find(bar) { return records.find(r=>same(r.bar,bar)); }
  function event(bar,reason,incoming) {
    if (busy || !live || !bar) return;
    let r=find(bar);
    if (!r) {
      if (!bar.window()) return;
      r={bar,muted:[],guards:[],last:0,attempt:0,covered:false,
        fallback:[...fallbackClasses].some(name=>bar.isKindOfClass_(name))};
      records.push(r);
      bindCenter(r);
      if (r.fallback) syncFallback();
    } else if (reason==='window') bindCenter(r);
    if (incoming) r.incoming=incoming;
    if (r.ui && (reason==='layout'||reason==='data') &&
        (r.muted.some(v=>!v.isHidden()) || !r.ui.root.window())) {
      refresh(r,true);
      return;
    }
    if (reason==='data' && r.ui && locked && r.lost==null) {
      // Only coalesce bursts. Isolated battery/charging changes appear immediately.
      if (r.lockData!=null && Date.now()-r.lockData<400) {
        schedule(r,Math.max(.016,(400-Date.now()+r.lockData)/1000));
        return;
      }
      r.lockData=Date.now();
    } else if (reason==='data' && r.ui) {
      const now=Date.now();
      if (r.dataTime!=null && now-r.dataTime<90 && r.lost==null && r.battery && r.battery.isHidden() && ++r.burst>5) {
        schedule(r,0.09);
        return;
      }
      if (r.dataTime==null || now-r.dataTime>=90) { r.dataTime=now; r.burst=1; }
    }
    const layoutDelay=locked?320:120;
    if (reason==='layout' && r.ui && (r.pending || Date.now()-r.last<layoutDelay)) {
      // Only the geometry pass can wait. Exposed native items were handled above.
      schedule(r,layoutDelay/1000,cfg.guard);
      return;
    }
    refresh(r,reason!=='data' && (reason!=='layout'||cfg.guard));
  }
  function observe(name,sel,callback,powerEvent=false) {
    try {
      const K=cls(name);
      if (!K || !K.instancesRespondToSelector_(sel)) return;
      return hook(name,sel,(self,orig,...args)=>{
        const value=orig(...args);
        if (live && !busy) {
          try {
            if (powerEvent || powerReady()) callback(self);
            else if (sel==='didMoveToWindow' || sel==='layoutSubviews') needsDiscovery=true;
          } catch (_) { report(); }
        }
        return value;
      })!==false;
    } catch (_) { report(); }
  }
  const statusParent=v=>parentMatching(v,p=>bars.some(name=>p.isKindOfClass_(name)));
  for (const name of bars) {
    observe(name,'layoutSubviews',bar=>event(bar,'layout'));
    if (!observe(name,'updateWithData:',bar=>event(bar,'data'))) fallbackClasses.add(name);
    observe(name,'didMoveToWindow',bar=>event(bar,'window'));
    observe(name,'setHidden:',bar=>{
      const r=find(bar);
      if (bar.isHidden()) {
        if (r && r.controlAnchor) r.controlAnchor.resume=true;
        if (r) { stopMotion(r.ui); selectPanel(r); }
      }
      else event(bar,'shown');
    });
  }
  function changedLabel(v) {
    if (!v.window()) return;
    const owner=records.find(r=>owns(r,v));
    if (!owner && !statusText(v)) return;
    const bar=statusParent(v);
    if (owner && !same(owner.bar,bar)) refresh(owner,true);
    if (bar) event(bar,'text');
  }
  for (const name of strings) {
    observe(name,'didMoveToWindow',changedLabel);
    observe(name,'setText:',changedLabel);
  }
  // UIKit can reveal an item after layout, including one that was still hidden
  // when it joined the window. Keep this callback specific to status items.
  function exposed(v) {
    if (v.isHidden() || !v.window()) return;
    const r=records.find(x=>x.ui && owns(x,v));
    if (r && v.isDescendantOfView_(r.bar)) {
      if (same(v,r.battery) && r.ui.root.window() && r.lost==null && r.ui.root.isDescendantOfView_(r.bar)) {
        busy=true;
        try { if (!suppress(r,v)) clear(r); } finally { busy=false; }
      } else refresh(r,true);
      return;
    }
    if (v.isKindOfClass_('_UIBatteryView')) event(statusParent(v),'attach',v);
    else if (statusText(v)) changedLabel(v);
  }
  for (const name of [...strings,'STUIStatusBarBatteryView','STUIStatusBarStaticBatteryView',
    '_UIStatusBarBatteryView','_UIStatusBarStaticBatteryView']) observe(name,'setHidden:',exposed);
  function signalChanged(v) {
    const old=ownerOf(v);
    const bar=v.window() && statusParent(v);
    if (old && !same(bar,old.bar) && !bar) schedule(old,.03,true);
    if (!bar || (!old && v.isHidden())) return;
    if (old && same(bar,old.bar) && old.ui && old.ui.root.window() && old.lost==null) {
      const z=asRect(v,bar);
      if (frameOK(z) && z[0]>=bar.bounds()[2]/2 && old.ui.root.isDescendantOfView_(bar)) {
        busy=true;
        try { if (!suppress(old,v)) clear(old); } finally { busy=false; }
        return;
      }
    }
    event(bar,'signal');
  }
  for (const name of signals) {
    observe(name,'didMoveToWindow',signalChanged);
    observe(name,'setHidden:',v=>{ if (!v.isHidden()) signalChanged(v); });
  }
  observe('CCUIStatusBar','layoutSubviews',cc=>{
    // Moving an existing bar or its wrapper inside the same window does
    // not necessarily cause didMoveToWindow. Only revisit changed members.
    for (const r of records.slice()) {
      if (same(r.cc,cc)===!!r.bar.isDescendantOfView_(cc)) continue;
      bindCenter(r);
      refresh(r,true);
    }
    selectTrailing(cc);
  });
  observe('CCUIStatusBar','setExpandedTrailingAlpha:',selectTrailing);
  observe('_UIBatteryView','didMoveToWindow',b=>{
    if (!b.window()) {
      for (const r of records.slice()) if (owns(r,b)) {
        if (!r.bar.window()) refresh(r,true);
        else schedule(r,0.05);
      }
      return;
    }
    event(statusParent(b),'attach',b);
  });
  // The normal path is event-only. A bar without a data callback uses one
  // compatibility timer while the phone is awake and unlocked.
  function syncFallback() {
    const needed=live && !asleep && !locked && records.some(r=>r.fallback);
    if (!needed && pulse) { pulse(); pulse=null; }
    if (needed && !pulse) pulse=every(15,()=>{
      if (!live || !powerReady() || locked) return;
      for (const r of records.slice()) if (r.fallback && Date.now()-r.last>1000) refresh(r,false);
    });
  }
  function discover() {
    needsDiscovery=false;
    for (const name of bars) for (const bar of views(name)||[]) if (!find(bar)) event(bar,'start');
  }
  function service(name) {
    const type=cls(name);
    return can(type,'sharedInstanceIfExists') ? type.sharedInstanceIfExists() : get(type,'sharedInstance');
  }
  function updatePower() {
    if (!live) return;
    const wasDark=asleep, wasLocked=locked;
    const light=service('SBBacklightController');
    const on=get(light,'screenIsOn');
    locked=!!get(service('SBLockScreenManager'),'isUILocked');
    const off=on===false || on===0;
    asleep=off || (locked && !!get(service('SBCoverSheetPresentationManager'),'_isInAlwaysOn'));
    checkAt=Date.now()+(asleep?350:1100);
    if (wasDark===asleep && wasLocked===locked) return;
    for (const r of records) r.lockData=null;
    if (wasDark!==asleep) {
      epoch++;
      recent=null;
      for (const r of records) {
        r.pending=null;
        r.verify=null;
        r.controlAnchor=r.row=null;
        r.lost=null;
        r.attempt=0;
        r.dataTime=null;
      }
    }
    syncFallback();
    if (locked || asleep) for (const r of records) stopMotion(r.ui);
    if (asleep) return;
    if (wasDark) {
      for (const r of records.slice()) refresh(r,true);
      if (needsDiscovery || !records.length) discover();
    } else if (!locked && wasLocked) {
      for (const r of records.slice()) if (r.fallback) refresh(r,true);
    }
    if (!locked) for (const r of records) if (r.ui && (r.ui.weeb || r.ui.aquarium)) syncMotion(r);
  }
  // If a lifecycle selector isn't available on a particular OS build, check
  // for a change on a real status event. No timer is needed to detect wake.
  function powerReady() {
    if (Date.now()>=checkAt) updatePower();
    return !asleep;
  }
  observe('SBBacklightController','_notifyObserversDidTransitionToBacklightState:source:',updatePower,true);
  observe('SBLockScreenManager','backlightController:didTransitionToBacklightState:source:',updatePower,true);
  observe('SBLockScreenManager','_sendUILockStateChangedNotification',updatePower,true);
  function start(on) {
    if (live===!!on) return;
    live=!!on; epoch++;
    if (pulse) { pulse(); pulse=null; }
    for (const r of records.slice()) forget(r);
    asleep=false; locked=false; checkAt=0; needsDiscovery=true;
    if (!live) { motionUnavailable=false; fused=false; colors.clear(); icons.clear(); images.clear(); recent=null; return; }
    cfg=settings();
    log('Volt Capsule 0.1.13 • horizontal offset '+(cfg.dx>0?'+':'')+cfg.dx+' pt');
    updatePower();
    if (!asleep) discover();
  }
  onSwitch(start);
  onPrefs(()=>{
    if (!live) return;
    const before=cfg;
    cfg=settings();
    if (!before.tilt && cfg.tilt) { motionUnavailable=false; if(!swimmers.size) fused=false; }
    if (before.toon!==cfg.toon || before.tank!==cfg.tank || (cfg.tank<0 && cfg.style!=='Weeb')) images.clear();
    if (!cfg.motion) for (const r of records) stopMotion(r.ui);
    if (!cfg.track) for (const r of records) r.controlAnchor=r.row=null;
    if (!powerReady()) return;
    for (const r of records.slice()) refresh(r,true);
  });
  start(true);
})();
