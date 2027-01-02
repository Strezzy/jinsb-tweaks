// SPDX-License-Identifier: GPL-3.0-only
// Regenerate the tiny optical masks after changing the profiles below.
// Run with Node 22+, then rebuild the feed. No pixel work runs on the phone.
import {readFileSync,writeFileSync} from 'node:fs';
import {crc32,deflateSync} from 'node:zlib';
import assert from 'node:assert/strict';

const {sin,cos,PI,hypot,min,max,abs,exp}=Math;
const clamp=x=>max(0,min(1,x));
const peak=x=>exp(-x*x);
const uint=n=>{const bytes=Buffer.alloc(4);bytes.writeUInt32BE(n);return bytes;};
function chunk(type,data){
  const bytes=Buffer.concat([Buffer.from(type),data]);
  return Buffer.concat([uint(data.length),bytes,uint(crc32(bytes))]);
}
function png(width,height,rows){
  const header=Buffer.concat([uint(width),uint(height),Buffer.from([8,4,0,0,0])]);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(Buffer.from(rows),{level:9})),chunk('IEND',Buffer.alloc(0))]).toString('base64');
}

// A colored transmission layer and a white reflection share one silhouette.
// Bake a two-sample antialiased edge and quantize the alpha for a small feed.
function maps(w,h,shade){
  const rows=[[],[]];
  for(let j=0;j<h;j++){
    for(const row of rows)row.push(0);
    for(let i=0;i<w;i++){
      const px=(u,v)=>shade((i+u)*2/w-1,(j+v)*2/h-1);
      const a=px(.25,.25),b=px(.75,.75);
      rows.forEach((row,k)=>row.push(255,Math.round(255*Math.round(47*clamp((a[k]+b[k])/2))/47)));
    }
  }
  return rows.map(row=>png(w,h,row));
}

// Cylindrical refraction. Light gathers along the edges and in a narrow
// specular rail, leaving the central channel translucent.
function tube(d,u,coverage=1){
  const alpha=coverage*clamp((1-abs(d))*6);
  return [alpha*(.43+.34*d*d+.13*peak((d-.34)/.33)),
    alpha*(.14+.42*peak((d+.61)/.18)+.54*peak((d+.5)/.25)*peak((u+.32)/.31)
      +.32*peak((d-.77)/.17)-.14*peak((d-.18)/.37))];
}
const profiles={
  bead:maps(64,64,(x,y)=>{
    const r=hypot(x,y),a=clamp((1-r)*28);
    const shine=peak(hypot((x+.38)/.195,(y+.5+.52*(x+.38))/.105));
    return [a*(.24+.48*r*r+.22*peak((y+.43)/.53)),
      a*(.05+.78*peak((r-.943)/.04)+.86*shine+.55*peak((r-.79)/.09)*peak((y-.61)/.32)
        +.24*peak((r-.74)/.095)*peak((x+.52)/.3)+.64*peak(hypot(x+.64,y+.26)/.068))];
  }),
  band:maps(96,28,(x,y)=>tube((y-.08*sin(x*PI))/(.42+.58*x**4),x,clamp((1-abs(x))*18))),
  hook:maps(42,60,(x,y)=>{
    // A C-shaped cuff with two round tips. The band ends at the thick back.
    const dx=x-.56, dy=y*1.43;
    const r=dx<0?hypot(dx,dy):hypot(dx,abs(dy)-1);
    return tube((r-(dx<0?1:0))/(.4+.105*max(0,-dx)),dy);
  }),
  streamer:maps(26,72,(x,y)=>{
    const a=2.12*PI*y, u=(x-.53*sin(a))/((.31+.15*abs(cos(a)))*(1-.64*y**8));
    const [tint,shine]=tube(u,y,clamp((1-abs(y))*16)*(.86+.14*cos(a)));
    return [tint*1.24,shine];
  }),
  // Broad panels use UIKit's rounded silhouette. Fresnel highlights travel
  // with the surface when the tile turns, flexes or stretches.
  panel:maps(52,64,(x,y)=>{
    const rim=max(abs(x),abs(y));
    return [.17+.48*clamp(.66-.79*y)+.14*rim**6,
      .035+.49*peak((y+.91)/.052)+.29*peak((y-.926)/.068)+.32*peak((abs(x)-.93)/.052)
        +.21*peak((x+.43+.53*y)/.25)+.12*peak((x+.14+.53*y)/.07)];
  })
};
const source=new URL('BannerFlux.js',import.meta.url);
const js=readFileSync(source,'utf8'), declaration=/^const gelMaps=.*;$/m;
assert(declaration.test(js));
writeFileSync(source,js.replace(declaration,()=>'const gelMaps='+JSON.stringify(profiles)+';'));
