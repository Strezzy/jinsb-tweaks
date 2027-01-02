// SPDX-License-Identifier: GPL-3.0-only
// node tools/slipstream/optics.mjs [--check] (Node 22+), then run build.mjs.
// Bake small indexed PNGs off-device. All moving parts use UIKit and Core Animation.
import {crc32,deflateSync} from 'node:zlib';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const {min,max,hypot,abs,sin,cos,exp,atan2,PI,floor}=Math;
const clamp=t=>min(1,max(0,t)), smooth=t=>clamp(t)**2*(3-2*clamp(t));
const mix=(a,b,t)=>a+(b-a)*t, bell=t=>exp(-t*t);
function word(n){const buf=Buffer.alloc(4);buf.writeUInt32BE(n);return buf;}
function chunk(id,data){
  const raw=Buffer.concat([Buffer.from(id),data]);
  return Buffer.concat([word(data.length),raw,word(crc32(raw))]);
}
function texture(w,h,stops,f){
  const colors=[],alpha=[],pixels=[];
  for(let i=0;i<256;i++){
    const p=i/255;
    const j=stops.findIndex(([at])=>at>=p);
    const [a,c,u]=stops[max(0,j-1)], [b,d,v]=stops[j], t=b>a?(p-a)/(b-a):0;
    for(const k of [16,8,0])colors.push(Math.round(mix((c>>k)&255,(d>>k)&255,t)));
    alpha.push(Math.round(255*mix(u,v,t)));
  }
  for(let j=0;j<h;j++){
    pixels.push(0);
    for(let i=0;i<w;i++)pixels.push(Math.round(255*clamp(f((i+.5)/w,(j+.5)/h))));
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([word(w),word(h),Buffer.from([8,3,0,0,0])])),
    chunk('PLTE',Buffer.from(colors)),chunk('tRNS',Buffer.from(alpha)),
    chunk('IDAT',deflateSync(Buffer.from(pixels),{level:9})),chunk('IEND',Buffer.alloc(0))
  ]).toString('base64');
}
function hash(x,y){
  let r=Math.imul(x,0x1f123bb5)^Math.imul(y,0x5f356495);
  r=Math.imul(r^(r>>>15),0x2c1b3c6d);
  return ((r^(r>>>12))>>>0)/4294967296;
}
function noise(x,y){
  const a=floor(x), b=floor(y), u=smooth(x-a);
  return mix(mix(hash(a,b),hash(a+1,b),u),mix(hash(a,b+1),hash(a+1,b+1),u),smooth(y-b));
}
const cloud=(x,y)=>.51*noise(x,y)+.28*noise(2*x,2*y)+.14*noise(4*x,4*y)+.07*noise(8*x,8*y);
const white=[[0,0xffffff,0],[1,0xffffff,1]];
const heat=[[0,0x38090a,0],[.12,0x391310,.56],[.26,0x240d08,.97],[.39,0x8c1d0e,1],
  [.58,0xf5440f,1],[.76,0xff9e1e,1],[.88,0xffdd61,1],[1,0xfff9d7,1]];
const soot=[[0,0x554e70,0],[.2,0x575669,.24],[.48,0x848597,.64],[.72,0xb1bdd2,.89],[1,0xf4f8ff,.96]];
const oil=[[0,0x080714,0],[.28,0x0b0814,.93],[.43,0x080712,1],[.61,0x151024,1],
  [.78,0x463469,1],[.9,0x8c83bc,1],[1,0xe5dafa,1]];
const glass=[[0,0x4bb4fc,0],[.2,0x529dc9,.3],[.43,0x78d6fd,.61],[.65,0xb4f7ff,.77],[1,0xffffff,.98]];
// Burn's opaque edge and flame front share the same contour. The hot band
// occupies the bottom fifth of the mask, so the tear never loses its glow.
const fireLine=x=>.89+.072*(cloud(8*x,11)-.48)+.028*(noise(61*x,17)-.5)+.005*sin(211*x);
// Shared silhouette for the moving Liquid clip and its glancing reflection.
function bulb(x,y){
  const span=y<.636?.116+.884*sin(PI*.5*y/.636)**1.55:Math.sqrt(max(0,1-((y-.636)/.364)**2));
  return span-abs(2*x-1);
}
const maps={
  bulb:texture(180,192,white,(x,y)=>smooth(.5+bulb(x,y)*82)),
  sheen:texture(112,128,glass,(x,y)=>{
    const d=bulb(x,y),glint=bell((d-.14)/.06)*bell((y-.46)/.128)*(x<.5?1:.2);
    return smooth(d*88)*(.57*bell((d-.018)/.024)+.91*glint+
      .35*bell((y-.876)/.08)*bell((d-.085)/.07)+.14*bell(d/.19));
  }),
  burnMask:texture(144,224,white,(x,y)=>smooth(.5+220*(fireLine(x)-y))),
  fire:texture(144,72,heat,(x,y)=>{
    const d=(.8+.2*y-fireLine(x))*5;
    const streak=cloud(23*x,4*y+noise(x*9,11));
    const tongue=d>0?d/(.1+.51*streak**2):d/.35;
    const flame=.72*bell(tongue)+.23*bell(d/.075)+.15*(streak-.35);
    return flame*smooth(10*min(x,1-x,y,1-y));
  }),
  sparks:texture(56,80,[[0,0xd61900,0],[.35,0xfb3b06,.58],[.6,0xff7d06,.94],[1,0xfff8b1,1]],(x,y)=>{
    let v=0;
    for(const [u,w,r] of [[.5,.46,.104],[.21,.71,.043],[.72,.16,.064],[.76,.82,.035],[.38,.22,.03]]){
      const d=hypot(x-u+.14*(y-w),.76*(y-w))/r;
      v+=.98*bell(d/.56)+.38*bell(d*1.4)+.23*bell(d*.46);
    }
    return v;
  }),
  hazeMask:texture(96,144,white,(x,y)=>smooth((y-.27)*4+.5+1.13*(cloud(6*x,10*y)-.5))),
  plume:texture(100,100,soot,(x,y)=>{
    const u=x*2-1,v=y*2-1,r=hypot(u,v),t=atan2(v,u)+1.45*r;
    const d=cloud(9+3*r*cos(t),8+3*r*sin(t));
    const n=cloud(4+6*x+1.9*d,11+6*y+2*d);
    const body=smooth((.94-r+.39*(d-.5))*2.65);
    return smooth((1-r)*10)*body*(.15+.98*n+.12*sin(11*d)-v*.25);
  }),
  // A continuous flowing front with seven uneven lobes and a reflected rim.
  ink:texture(128,180,oil,(x,y)=>{
    const z=x*7+.123*sin(17*x), i=floor(z), k=2*(z-i)-1;
    const edge=.739+(.076+.19*hash(i,19))*Math.sqrt(max(0,1-k*k));
    const d=edge-y;
    const rim=.46*bell((d-.012)/.008)*(.35+.65*bell((k+.45)/.43));
    const margin=min(x,1-x)-.4*max(0,1-y/.142)**3-.096*max(0,1-y/.114);
    return smooth(d*180)*smooth(margin*92)*(.44+rim+.3*bell((k+.8)/.12)*bell((y-.76)/.12)
      +.09*cloud(11*x,3*y)+.22*bell((margin-.035)/.018)*bell((y-.092)/.085));
  }),
  inkDrop:texture(40,48,oil,(x,y)=>{
    const u=x*2-1,v=y*2-1,r=hypot(u,v);
    return smooth((1-r)*18)*(.44+.24*bell((r-.84)/.14)+.41*bell(hypot(u+.4,v+.59)/.15));
  }),
  bead:texture(48,48,glass,(x,y)=>{
    const u=x*2-1,v=y*2-1,r=hypot(u,v);
    return smooth((1-r)*24)*(.15+.29*r*r+.45*bell((r-.905)/.077)+.78*bell(hypot((u+.4)/.21,(v+.54+.5*(u+.4))/.1))
      +.44*bell((r-.72)/.12)*bell((v-.67)/.18));
  })
};
const path=new URL('Slipstream.js',import.meta.url);
const before=readFileSync(path,'utf8'), pattern=/^const materials=.*;$/m;
assert(pattern.test(before),'Missing material declaration');
const after=before.replace(pattern,()=>'const materials='+JSON.stringify(maps)+';');
if(process.argv.includes('--check'))assert(before===after,'Refresh Slipstream materials');
else writeFileSync(path,after);
console.log(Object.keys(maps).length,'textures ·',JSON.stringify(maps).length,'bytes');
