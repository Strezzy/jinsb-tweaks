// SPDX-License-Identifier: GPL-3.0-only
import { readFileSync } from 'node:fs';
const pkg = JSON.parse(readFileSync(new URL('../repo.json',import.meta.url),'utf8')).packages.find(p=>p.name==='Drift');
function check(pkg) {
  let cases=0;
  for(const effect of pkg.prefs[0].options) for(const plane of pkg.prefs[1].options) {
    let active=0, toggle, tick, change, pending, back=false;
    const prefs={effect,plane};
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
