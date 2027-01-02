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
  // Keep only referenced palette entries. The PNG filter byte at the start
  // of every row is zero, so index zero must remain zero.
  const used=[...new Set(pixels)].sort((a,b)=>a-b);
  const index=new Uint8Array(256);
  used.forEach((value,i)=>{index[value]=i;});
  const palette=used.flatMap(i=>colors.slice(3*i,3*i+3));
  const opacity=used.map(i=>alpha[i]);
  while(opacity.length>1&&opacity.at(-1)===255)opacity.pop();
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([word(w),word(h),Buffer.from([8,3,0,0,0])])),
    chunk('PLTE',Buffer.from(palette)),chunk('tRNS',Buffer.from(opacity)),
    chunk('IDAT',deflateSync(Buffer.from(pixels.map(v=>index[v])),{level:9})),chunk('IEND',Buffer.alloc(0))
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
const mint=[[0,0x00aaff,0],[.21,0x20ffd5,.35],[.55,0x5bffeb,.65],[.79,0xc2ffee,.93],[1,0xffffff,1]];
const maps={
  // Chomp's idle eyes and irises move independently. A dark rim merges
  // with the cutout while the sclera stays visible just outside the glass.
  hungryEye:texture(82,66,[[0,0x060617,0],[.07,0x060617,1],[.17,0x19162c,1],[.25,0x594a81,1],
    [.39,0xc1baeb,1],[.64,0xf3eeff,1],[1,0xffffff,1]],(x,y)=>{
    const r=hypot(2*x-1,2*y-1);
    if(r>=1)return 0;
    if(r>.80)return r>.946?.155+.082*(1-y):.07;
    return .40+floor(14*clamp(1.1-1.2*r-.23*y))/21;
  }),
  hungryLid:texture(50,40,[[0,0x050413,0],[.13,0x050413,1],[.5,0x241e48,1],[1,0xab93ec,1]],(x,y)=>{
    const u=2*x-1,v=2*y-1,r=hypot(u,v);
    if(r>=1)return 0;
    if(r<.68&&abs(v-.23+.58*u*u)<.067)return .95;
    return r<.82?.25-floor(4*y)*.035:r>.91?.35:.13;
  }),
  hungryIris:texture(38,38,[[0,0x160936,0],[.11,0x0b0720,1],[.38,0x5221c2,1],
    [.68,0x9a56f5,1],[.91,0xeaacff,1],[1,0xffffff,1]],(x,y)=>{
    const u=2*x-1,v=2*y-1,r=hypot(u,v);
    if(r>=1)return 0;
    if(hypot(u+.33,v+.38)<.235||hypot(u-.34,v-.32)<.114)return 1;
    if(r<.617||r>.93)return .11;
    return .3+floor(16*y)/26;
  }),
  ...Object.fromEntries(['hungryLeft','hungryRight'].map((id,i)=>[id,
    texture(62,30,[[0,0x110d24,0],[.25,0x060516,1],[.6,0x251e45,1],[1,0x9882d9,1]],(x,y)=>{
      const u=i?1-x:x,t=y-.08-.61*u*u;
      return t<0||t>.165+.3*sin(PI*(.86*u+.06))?0:t<.055?.88:t<.17?.55:.25;
    })])),
  hungryDrip:texture(24,54,glass,(x,y)=>{
    const width=.19+.8*(1-y)**9+.47*bell((y-.838)/.12),a=(2*x-1-.083*sin(6*y))/width;
    if(abs(a)>1||y>.98)return 0;
    return abs(a)>.77?.88:a<-.29?.95:y>.81?.67:.47;
  }),
  // Chomp's teeth interleave. The second and eighth pairs are longer fangs.
  jaws:texture(306,152,[[0,0x140522,0],[.055,0x25051b,1],[.35,0x781536,1],
    [.47,0xe43669,1],[.54,0xff7b8b,1],[.57,0xffb1ab,1],
    [.61,0xc7bad6,1],[.8,0xffede5,1],[1,0xfffffa,1]],(x,y)=>{
    const u=abs(x-.5),v=min(y,1-y);
    if(hypot(max(0,u-.405)*2,max(0,.19-v))>.19)return 0;
    const z=x*9+(y<.5?0:.5), k=abs(2*(z-floor(z))-1);
    const tooth=(1-k*k)*([1,7].includes(floor(z))?.222:.146);
    if(v<tooth)return .61+floor(11*smooth(v/.092))/29;
    const tongue=hypot((x-.502)/.349,(y-1.024)/.271);
    if(tongue<1){
      if(hypot((x-.399)/.073,(y-.804+.18*(x-.399))/.027)<1)return .57;
      return tongue>.938?.54:.46+floor(y*8)/140;
    }
    return .056+floor(38*y*y)/95;
  }),
  peeper:texture(64,46,[[0,0x070512,0],[.18,0x0a0821,1],[.43,0x7640e2,1],
    [.56,0xcc93ff,1],[.65,0xa097ce,1],[.81,0xebe8ff,1],[1,0xffffff,1]],(x,y)=>{
    const r=hypot((x-.5)*2,(y-.5)*2),iris=hypot((x-.5)*1.4,y-.56);
    if(r>1)return 0;
    if(hypot((x-.425)*1.4,y-.43)<.095||hypot((x-.57)*1.4,y-.66)<.039)return 1;
    if(iris<.24)return .18;
    if(iris<.365)return .36+.22*y;
    return .97-.27*r**6;
  }),
  glintStar:texture(30,36,[[0,0xff6f38,0],[.34,0xffad31,1],[.67,0xffed68,1],[1,0xfffbe3,1]],(x,y)=>{
    const d=Math.sqrt(abs(2*x-1))+Math.sqrt(abs(2*y-1));
    return smooth((1.16-d)*6);
  }),
  gobbler:texture(262,224,[[0,0x03030c,0],[.15,0x020108,1],[.54,0x12122b,1],
    [.73,0x302751,1],[1,0xb1aff0,1]],(x,y)=>{
    const r=hypot(max(0,abs(x-.5)-.343),.842*max(0,abs(y-.5)-.314));
    if(r>.159)return 0;
    if(r>.154)return .15*smooth((.159-r)*200);
    if(r>.151)return .54+.27*bell((x-.32)*4);
    return .15+floor(14*(1-y)*(.17+.72*(1-x)))/31;
  }),
  // Printed outer band and two contrasting facets along the folded spine.
  airFoil:texture(128,152,[[0,0x77dfff,0],[.065,0x468fff,.16],
    [.14,0x1e356b,.96],[.25,0x688bcf,.92],[.48,0xadceff,.69],
    [.68,0xd9efff,.79],[.86,0xfafaff,.96],[1,0xffffff,1]],(x,y)=>{
    const u=abs(2*x-1),rim=y-u,hinge=.13/.75*y,back=.75+(u-.13)*.25/.87;
    if(rim<0||y>max(back,.906-u*1.2))return 0;
    if(rim<.016||abs(u-hinge)<.009||u<.009||abs(back-y)<.009)return 1;
    if(u<hinge)return x<.5?.32:.14;
    const r=y/back;
    if(r>.86)return .065;
    if(r>.825)return .91;
    if(r>.806)return .29;
    const v=(u-hinge)/(.001+y-hinge);
    return .41+floor(6*v)*.05+(x<.5?.16:0);
  }),
  airCorners:texture(68,34,[[0,0xcceaff,0],[.12,0x538aff,.97],
    [.48,0xafd0ff,.89],[1,0xffffff,1]],(x,y)=>{
    const d=abs(x*2-1);
    if(d>y)return 0;
    if(d<.036||y-d<.064||y>.951)return 1;
    return .17+.067*floor(8*d)+(x<.5?.25:0);
  }),
  // Interlocking rows, pressed slider and articulated chrome pull.
  zipRail:texture(26,84,[[0,0x0b1125,.38],[.16,0x102039,1],[.6,0x6388ba,1],[1,0xe7fcff,1]],(x,y)=>{
    const u=abs(2*x-1),v=y*3%1;
    if(u>.9)return .8;
    if(u>.72)return .11;
    if(v<.51&&u<.69)return v<.11?.99:.89-.58*v-.33*bell((u-.4)/.095);
    return .13+.29*bell((u-.32)/.072);
  }),
  zipSlider:texture(92,86,[[0,0x12263b,0],[.12,0x0f213c,1],[.56,0x8397b7,1],[1,0xf6ffff,1]],(x,y)=>{
    const u=abs(x-.5)*2, edge=.62+.33*smooth((y-.17)*2.1)-.27*smooth((y-.78)*4);
    const d=min((edge-u)*.5, y-.03-.085*smooth((u-.44)*6), min(.978,.737+.37*u)-y);
    if(d<0)return 0;
    if(d<.026)return 1;
    if(u<.44&&y>.15&&y<.713){
      if(y>.275&&y<.513)return y>.47?.13:.2+.78*bell((y-.345)/.08);
      if(u>.34||y<.19||y>.67)return .115;
    }
    return .59-.28*cos(17*x)+.176*sin(37*x);
  }),
  zipPull:texture(46,86,[[0,0x091126,0],[.12,0x132443,1],[.51,0x6384a9,1],[.88,0xf9ffff,1],[.89,0x23cfe6,1],[1,0xd8ffff,1]],(x,y)=>{
    const u=abs(2*x-1),rect=(w,m,h,r)=>hypot(max(0,u*.25-w+r),max(0,abs(y-m)-h+r))-r;
    const d=max(rect(.23,.5,.48,.13),-rect(.126,.389,.212,.096),-rect(.13,.823,.073,.051));
    if(d>0)return 0;
    if(d>-.018)return .88;
    if(abs(y-.677)<.047&&u<.57)return u>.43||abs(y-.677)>.022?.09:.973;
    return min(.87,.51+.314*cos(15*x)+.157*bell((y-.145)/.04));
  }),
  zipFlash:texture(19,19,white,(x,y)=>{
    const u=abs(x*2-1),v=abs(y*2-1);
    return max(1-6*u*v-u-v,1-45*u*v-max(u,v))*smooth((.036-u*v)*72);
  }),
  // A rotationally symmetric foil print stays readable as each card flips.
  foil:texture(112,176,[[0,0x140f3f,0],[.04,0x1d1145,1],[.31,0x64218a,1],
    [.39,0xbb61d4,1],[.5,0xd5795b,1],[.63,0xffdc86,1],[.79,0xfffad0,1],[1,0xb9fcff,1]],(x,y)=>{
    const u=abs(x-.5)*112,v=abs(y-.5)*176, a=atan2(v,u), r=hypot(u,v);
    const edge=10-hypot(max(0,u-46),max(0,v-78));
    if(edge<=0)return 0;
    if(edge<1.8)return .84;
    const foil=.8+.189*cos(9*x-5*y), base=.10+.2*bell((x-y*.69-.1)/.32);
    const petal=abs(r-24*abs(cos(6*a))-8);
    if(abs(edge-6)<.84||abs(edge-9)<.47||abs(r-36)<.75||
       (abs(r-40)<1.37&&cos(32*a)>.57)||abs(r-13)<.9||
       (r>13&&petal<.86)||u+v*.57<7||abs(hypot(u,v-71)-26)<.71||
       hypot(u,v-59)<3.7||abs(hypot(u-42,v-71)-16)<1.1)return foil;
    return base;
  }),
  flare:texture(36,36,[[0,0xffda71,0],[.46,0xffe5bc,.58],[1,0xffffff,1]],(x,y)=>{
    const u=abs(x*2-1),v=abs(y*2-1);
    return .91*bell((u*v)/.027)*smooth((1-max(u,v))*1.4)+.52*bell(hypot(u,v)/.28);
  }),
  tractor:texture(88,128,mint,(x,y)=>{
    const width=.16+.84*y,d=(2*x-1)/width,distance=width-abs(2*x-1);
    const edge=smooth(distance*17);
    return edge*(.50+.09*cos(42*d)+.13*bell(d/.4)+.32*bell((distance-.046)/.025))*(1-y**1.25);
  }),
  halo:texture(132,32,mint,(x,y)=>{
    const r=hypot((x-.5)*2.12,(y-.5)*2.4);
    return (.89*bell((r-1)/.043)+.27*bell((r-1)/.123))*(.29+.71*y);
  }),
  scan:texture(40,28,mint,(x,y)=>smooth(min(x,1-x)*17)*(.82*bell((y-.5)/.07)+.33*bell((y-.5)/.277))),
  saucer:texture(180,46,[[0,0x1c4f6e,0],[.048,0x112445,1],[.23,0x3e5389,1],
    [.41,0x8ba8ca,1],[.56,0xe3f3fa,1],[.65,0xb074ef,1],[.72,0x23d9cc,1],
    [.88,0xacffff,1],[1,0xffffff,1]],(x,y)=>{
    const u=2*x-1,v=(y-.44)*2.64,r=hypot(u,v);
    if(hypot(u*2.16,(y-.76)*5.3)<1)return .76+.23*bell(u/.26);
    if(r>1)return 0;
    const pos=9*Math.acos(u)/PI;
    if(v>0&&hypot((pos-Math.round(pos))*1.54,(r-.74)*3.82)<.42)return .96;
    if(r>.948)return .76;
    if(v<0||r<.51)return .29+.269*cos(v*3.5-.6+u);
    return .084+.17*bell((r-.90)*19)+.33*bell((r-.545)*37);
  }),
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
if(process.argv.includes('--check'))assert(before===after,'Refresh Chomp materials');
else writeFileSync(path,after);
console.log(Object.keys(maps).length,'textures ·',JSON.stringify(maps).length,'bytes');
