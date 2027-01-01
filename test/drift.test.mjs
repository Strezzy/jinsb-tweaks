// SPDX-License-Identifier: GPL-3.0-only
import { readFileSync } from 'node:fs';
const pkg = JSON.parse(readFileSync(new URL('../repo.json',import.meta.url),'utf8')).packages.find(p=>p.name==='Drift');
function check(pkg) {
  let cases=0;
  for(const effect of pkg.prefs[0].options) for(const plane of pkg.prefs[1].options) {
    let active=0, toggle, tick, change, pending, back=false;
    const prefs={effect,plane,melt:false};
    const mock=()=>new Proxy({}, {get(_,key){
      if(key==='bounds') return ()=>[0,0,60,60];
      if(key==='insertSubview_atIndex_') return ()=>{back=true};
      if(key==='removeFromSuperview') return ()=>{active--};
      return ()=>mock();
    }});
    const env={cls:mock,views:()=>[mock()],whenGone:()=>active++,pref:k=>prefs[k],
      onSwitch:f=>toggle=f,every:(s,f)=>tick=f,onPrefs:f=>change=f,after:(s,f)=>pending=f,
      log:m=>{throw Error(m)}};
    Function(...Object.keys(env),pkg.script)(...Object.values(env));
    const expected=plane==='Collect on icons'?2:1;
    if(active!==expected||back!==(plane==='Behind icons')) throw Error(plane);
    tick(); change(); pending();
    if(active!==expected) throw Error('duplicate');
    change(); toggle(false); pending(); tick();
    if(active) throw Error('disabled');
    toggle(true); if(active!==expected) throw Error('restart');
    cases++;
  }
  return cases;
}
console.log(check(pkg)+' simulated modes passed');

function surfaces(pkg, melt=false, effect='Snow', collection=70) {
  for (const dock of [true,false]) for (const widgets of [true,false]) {
    const prefs={effect,plane:'Collect on icons',dock,widgets,melt,collection}; let drops=0, caps=0, frame;
    const strips=[], paths=[];
    let off;
    const mock=(type='')=>new Proxy({}, {get(_,k){
      if(k==='setFrame_')return ([x,y,w,h])=>{frame=[x,y,w,h];if(x===0 && (w===60||w===320) && y>0 && y<8)throw Error('flat overhang');};
      if(k==='addAnimation_forKey_')return (_,key)=>{if(key==='drift.powder.grow'){caps++;if(frame[2]!==frame[3]||frame[0]<0||frame[2]<=0)throw Error('elongated grain')}};
      if(k==='clipsToBounds')return ()=>false;
      if(k==='setKeyTimes_')return a=>{if(a.some((x,i)=>i && x<=a[i-1]) || a.at(-1)!==1) throw Error('times'); drops++};
      if(k==='bounds')return ()=>type==='root'?[0,0,390,844]:type==='widget'?[0,0,320,145]:[0,0,60,60];
      if(k==='isDescendantOfView_')return parent=>type==='dockIcon'?parent===bar:parent===root;
      if(k==='addSubview_' && type) return ()=>strips.push(type);
      if(k==='valueWithCGPoint_')return xy=>xy;
      if(k==='setValues_')return a=>{if(a.length===36 && Array.isArray(a[0]) && a[1][1]===a[2][1] && a[0][1]<0)paths.push(a)};
      return ()=>mock();
    }});
    const root=mock('root'),bar=mock('bar');
    const views=name=>({SBRootFolderView:[root],SBDockView:[bar],SBIconImageView:[mock('page'),mock('dockIcon')],SBHWidgetView:[mock('widget')]}[name]||[]);
    const env={cls:()=>mock(),views,pref:k=>prefs[k],onSwitch:f=>off=f,whenGone(){},every(){},onPrefs(){},log:m=>{throw Error(m)}};
    Function(...Object.keys(env),pkg.script)(...Object.values(env));
    if(collection && effect==='Snow' ? caps<16*(1+Number(dock)+Number(widgets)) : caps!==0) throw Error('powder coverage');
    if(!collection){if(drops || paths.length) throw Error('zero');off(false);continue;}
    if(drops !== (melt && effect==='Snow' ? (dock?6:3):0)) throw Error('melt toggle');
    if(strips.includes('widget')!==widgets || strips.includes('dockIcon')!==dock || !strips.includes('page')) throw Error('surface selection');
    if(!paths.length || paths.some(a=>a[1][0]===a[13][0] || a[1][1]<(effect==="Snow"?1:8) || a[1][1]>14)) throw Error('rim paths');
    off(false);
  }
}
surfaces(pkg);

surfaces(pkg,true);
surfaces(pkg,true,'Cherry blossoms');
surfaces(pkg,true,'Snow',0);
surfaces(pkg,true,'Snow',100);

surfaces(pkg,true,'Snow',85);
surfaces(pkg,false,'Snow',85);

function countPowder(pkg,limit){
  let grains=0, loose=0, icons=0;
  const prefs=Object.fromEntries(pkg.prefs.map(x=>[x.key,x.default]));
  prefs.iconLimit=limit;
  const mock=(type='')=>new Proxy({}, {get(_,k){
    if(k==='bounds') return ()=>type==='root'?[0,0,390,844]:[0,0,64,64];
    if(k==='clipsToBounds') return ()=>false;
    if(k==='addAnimation_forKey_')return (a,key)=>{if(key==='drift.powder.grow') grains++};
    if(k==='setValues_')return a=>{if(a.length===36 && typeof a[0]==='number')loose++};
    if(k==='addSubview_' && type==='icon')return ()=>icons++;
    return ()=>mock();
  }});
  const env={cls:()=>mock(),views:n=>n==='SBRootFolderView'?[mock('root')]:n==='SBIconImageView'?Array.from({length:50},()=>mock('icon')):[],pref:k=>prefs[k],onSwitch(){},every(){},whenGone(){},onPrefs(){},log:m=>{throw Error(m)}};
  Function(...Object.keys(env),pkg.script)(...Object.values(env));
  if(grains<26*limit || grains>28*limit || loose!==120)throw Error('budgets '+grains+' '+loose);
  return grains;
}
for(const limit of [20,30,40])console.log(limit,countPowder(pkg,limit));
