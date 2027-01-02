// SPDX-License-Identifier: GPL-3.0-only
// Original portrait layers for the Weeb theme in Volt Capsule.
// Run with Node and sharp (tested with sharp 0.35.6) in a scratch directory.
// This writes the SVGs, PNGs and a contact sheet to art/ and a sprite map to
// weeb-assets.json. The map is the value of "const art" in Volt's inline script.
// All rendering happens at build time. The phone only needs the supplied PNGs.
const sharp=require('sharp'),fs=require('node:fs');
const dir='art'; fs.mkdirSync(dir,{recursive:true});
const ink='#221735',milk='#fffdf5',skin='#ffe1d0';
const path=(d,fill,stroke=ink,w=2.5)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
const spot=(cx,cy,rx,ry,c,stroke='none',w=0)=>'<ellipse cx="'+cx+'" cy="'+cy+'" rx="'+rx+'" ry="'+ry+'" fill="'+c+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
const reflect=s=>'<g transform="translate(100,0) scale(-1,1)">'+s+'</g>';
const both=s=>s+reflect(s);
const at=(x,y,k,s,a=0)=>'<g transform="translate('+x+','+y+') rotate('+a+') scale('+k+')">'+s+'</g>';
const star=(x,y,k,c=milk)=>at(x,y,k,path('M0 -10 Q1 -1 8 0 Q1 1 0 10 Q-1 1 -8 0 Q-1 -1 0 -10Z',c,'none'));
const heart=(x,y,k,c,st='none',sw=0)=>at(x,y,k,path('M0 9 C-2 7 -10 2 -10 -3 C-10 -9 -3 -11 0 -6 C3 -11 10 -9 10 -3 C10 2 2 7 0 9Z',c,st,sw));
const spec={
  mochi:{hair:'#ffa6cb',shade:'#dc4c8b',light:'#ffe0e6',iris:'#dc2572',shine:'#ff97a4',suit:'#982b63'},
  yuzu:{hair:'#ffb043',shade:'#e24c27',light:'#ffeb95',iris:'#057981',shine:'#49f1ce',suit:'#a71231'},
  sora:{hair:'#6ee6ff',shade:'#4362d8',light:'#edfffc',iris:'#6436d8',shine:'#38e8ff',suit:'#202450'}
};
function ears(n){
  if(n==='mochi')return both(
    path('M8 47 Q3 19 11 3 Q24 5 41 27Z','#ff9bbf',ink,3.6)+
    path('M13 35 Q8 20 13 9 L31 26Z','#fff0e3','none')+
    path('M15 32 L15 17 L26 28Z','#eb4986','none')+
    path('M16 34 L11 25 L18 28 L17 23 L26 29','#fff6ef','none'));
  if(n==='yuzu')return both(
    path('M8 45 Q1 23 4 2 Q21 6 37 26 L24 37Z','#ff901f',ink,3.6)+
    path('M5 4 L21 14 L14 13 L13 19 L5 16Z',ink,ink,2)+
    path('M12 35 L9 15 Q21 19 30 32Z','#ad3034','none')+
    path('M12 35 L7 24 L15 28 L14 21 L26 32 L23 33 L28 38Z','#fff8cf','none'));
  return both(
    path('M4 42 L9 5 Q9 2 14 4 L41 22 L32 32 L21 46Z','#263471',ink,3.3)+
    path('M9 35 L13 10 L32 24 L26 28 L16 19 L15 32Z','#4cfdff','none')+
    path('M19 31 L19 23 L25 28Z','#fc70ff','none')+
    path('M11 6 L20 12','none',milk,2));
}
function eyes(n,state){
  const p=spec[n];
  const lid=path('M18 62 L23 63 Q27 55 40 59 Q42 60 42 65 Q35 61 27 66 Q21 67 18 62Z',ink,ink,1.6);
  function eye(x){
    const side=x===32;
    const iris=spot(0,0,9.4,11.35,ink)+spot(.2,1.3,7.55,9.1,p.iris)+spot(.1,4.5,6.55,5.5,p.shine)+
      spot(0,-1,4.6,7,ink)+spot(-3.8,-5,3.1,3.6,milk)+spot(3,4.75,1.55,1.75,milk)+spot(1,-2,1.2,1.2,milk);
    const lash=path('M-12 -2 Q-14 -3 -16 -9 L-11 -7 L-13 -13 L-7 -10 Q2 -16 10 -7 Q11 -6 10 -4 Q3 -11 -7 -5 L-10 2Z',ink,ink,1);
    const spark=state==='charged'?star(.3,0,.81,'#fff482'):'';
    return at(x,61,1, spot(.4,0,11.6,11.25,'#fffaf5')+iris+(side?lash:'<g transform="scale(-1 1)">'+lash+'</g>')+spark);
  }
  const smile=n==='mochi'?path('M44 74 Q46 79 50 75 Q54 79 56 74','none',ink,2.7):
    n==='yuzu'?path('M45 74 Q49 76 56 72 Q51 82 45 74Z','#dc5b65',ink,1.85):
    path('M46 74 Q50 78 54 74','none',ink,2.7);
  const grin=path('M44 73 Q50 74 56 73 Q54 80 50 80 Q46 80 44 73Z','#ff698c',ink,2.1);
  if(state==='low')return both(path('M24 61 Q33 66 41 62','none',ink,4))+spot(50,76,2.75,3.2,'#a24667',ink,1.5)+at(74,57,1,path('M0 0 Q-8 10 0 10 Q7 10 0 0','#70cbff','#434572',1.3));
  if(state==='blink')return (n==='yuzu'?lid+eye(68):both(lid))+grin;
  return eye(32)+eye(68)+(state==='charged'?grin:smile);
}
function portrait(n){
  const p=spec[n], pink=n==='mochi', fox=n==='yuzu';
  let s='';
  if(pink) s+=both(path('M23 38 Q1 38 3 59 Q-1 70 9 81 L3 86 Q12 96 28 87 L32 55Z',p.shade,ink,3)+
  path('M17 49 Q2 60 13 75 Q6 62 17 49',p.light,'none'));
  if(fox)s+=both(path('M18 43 Q3 56 11 72 L3 80 L18 79 L12 85 Q17 90 34 86 L31 48Z',p.shade,ink,3.4));
  if(n==='sora')s+=both(path('M23 35 Q4 39 5 57 L6 92 L20 80 L17 93 L29 86Z',p.shade,ink,3));
  s+=path('M12 50 C10 6 85 0 89 48 L86 74 Q80 95 50 93 Q20 94 14 72Z',p.shade,ink,3.5);
  s+=path('M22 98 C22 86 37 82 50 82 C68 82 80 87 80 98Z',p.suit,ink,3.4)+
    both(path('M28 89 L40 97 L47 83Z',milk,ink,1.6));
  s+=path('M15 49 Q20 27 53 28 Q88 24 84 60 C84 97 16 98 16 61Z','#f8af9d',ink,2.8);
  s+=path('M18 58 Q18 41 52 42 Q82 37 82 58 C85 95 15 95 18 58Z',skin,'none');
  s+=both(spot(22,70,6.5,3.75,'#ff99a2')+path('M19 69L18 71M22 69L21 71M25 69L24 71','none','#ef577a',1.25));
  s+=spot(50,67,1.4,.8,'#ee947f');
  // Curl, layered fringe and side locks.
  if(pink) {
    s+=path('M39 22 Q33 13 41 9 Q49 6 53 16 Q63 5 69 13 Q57 11 54 24Z',p.hair,ink,2.7);
    s+=path('M12 69 C-6 32 24 11 48 16 Q85 9 91 44 Q95 63 82 76 L79 50 Q65 49 57 36 Q57 48 66 49 Q47 52 41 38 Q39 46 31 48 L31 42 Q27 50 18 52 L15 73Z',p.hair,ink,3);
    s+=path('M48 19 Q12 21 13 51 Q20 36 37 35 Q47 29 48 19 M58 21 Q74 23 85 42 L69 36Z',p.light,'none');
    s+=path('M38 28 Q33 43 23 48 M47 25 Q45 40 56 45 M70 36 L81 46','none',p.shade,2);
    s+=path('M18 42 L22 34 L33 31 L29 36 L27 34Z',milk,'none');
    s+=at(84,39,.96,heart(0,0,1.06,'#ee2563',ink,2.7)+heart(0,-1,.51,'#ffb2c2'),14);
    s+=star(69,29,.58);
  }else if(fox){
    s+=path('M13 72 C-2 41 17 16 41 18 Q57 9 72 22 Q97 30 85 74 L80 50 Q66 45 63 34 Q55 52 37 52 L43 43 Q30 49 21 49 L18 68Z',p.hair,ink,3.4);
    s+=path('M16 47 Q23 21 52 21 Q44 30 32 34 L42 33 Q22 41 16 47 M60 22 Q77 22 82 40Z',p.light,'none');
    s+=path('M35 40 Q48 38 55 27 Q52 41 40 47 M70 32 L79 44','none',p.shade,2.6);
    s+=path('M10 41 Q17 49 26 47 Q16 55 17 74 Q8 67 10 41Z M79 47 L88 37 Q90 58 83 72Z',milk,ink,2.1);
    s+=at(18,36,.95,Array.from({length:5},(_,j)=>'<g transform="rotate('+j*72+')">'+spot(0,-6.6,4.2,5.6,'#f62b37','#831635',1.55)+'</g>').join('')+spot(0,0,4,4,'#ffe466','#a7252d',1.2));
    s+=path('M45 18 Q50 6 63 9 Q54 12 53 18Z',p.hair,ink,2.4)+star(72,30,.55);
  }else{
    s+=path('M14 76 Q2 58 12 36 Q16 18 44 17 L40 12 L57 16 L67 12 L65 18 Q95 24 91 59 L84 73 L77 47 L66 41 L70 47 L56 45 L46 30 L50 56 Q37 49 36 40 L28 48 L20 47Z',p.hair,ink,3.1);
    s+=path('M16 44 Q18 24 41 22 L33 28 L40 26 L30 35 L23 34Z M48 22 L61 38 L57 27 L78 35 L66 24Z',p.light,'none');
    s+=path('M25 40 Q40 32 42 24 M49 25L59 40 M71 36L80 45','none',p.shade,2);
    s+=both(path('M12 44 Q2 44 3 62 Q2 75 14 75 L19 67 L18 49Z','#211638',ink,2.5)+path('M10 51 L10 66 L15 68 L15 52Z','#00edff','none')+spot(12,52,2.4,3,'#ff66f8'));
    s+=at(76,35,1,path('M-5 -5 L5 5 M5 -5 L-5 5','none','#382861',6.8)+path('M-5 -5 L5 5 M5 -5 L-5 5','none','#ff6fcf',3.8),-10);
  }
  s+=both(path('M37 89 L49 92 L41 98Z',fox?'#e12d29':pink?'#ff6ea9':'#3ef9fc',ink,2));
  s+=spot(50,93,4.9,4.9,'#ffc545',ink,2)+spot(49,91,2.2,1.6,milk);
  return s;
}
const art={
 paw:path('M10 48 Q3 20 25 21 Q38 -7 58 14 Q82 8 87 36 C107 55 83 98 54 94 Q14 98 10 48Z','#fff3ec',ink,6)+
   spot(28,42,8,10,'#fb6692')+spot(48,32,8,10,'#fb6692')+spot(70,39,8,10,'#fb6692')+
   path('M31 66 Q45 39 63 58 Q85 76 54 78 Q23 84 31 66Z','#ef4a86','none'),
 fire:path('M48 95 Q-6 85 24 43 Q27 55 38 55 Q27 32 62 3 Q54 29 74 44 Q91 58 82 74 Q74 95 48 95Z','#ff6321',ink,5)+
   path('M37 78 Q30 65 46 49 L50 60 Q59 56 61 42 Q89 83 53 86Z','#ffce26','none')+star(54,70,1.6),
 gem:at(50,50,4.6,path('M0 -10 L3 -3 L9 0 L3 3 L0 10 L-3 3 L-9 0 L-3 -3Z','#79feff',ink,1.1)+star(0,0,.61)),
 hearts:Array.from({length:5},(_,i)=>heart(10+21*i,9,.9,milk)).join(''),
 blades:Array.from({length:6},(_,i)=>at(i*16.7,0,1,path('M5 0 H19 L14 14 H0Z',milk,'none'))).join(''),
 bolt:path('M55 2 H90 L57 40 H86 L24 98 L40 56 H11Z',milk,'none')
};
const svg=(s,w=100,h=100,W=104,H=104)=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+w+' '+h+'" stroke-linejoin="round" stroke-linecap="round">'+s+'</svg>';
async function main(){
  const output={}, panels=[];
  async function png(name,s,w=100,h=100,W=96,H=96){
    const source=svg(s,w,h,W,H);fs.writeFileSync(dir+'/'+name+'.svg',source);
    const b=await sharp(Buffer.from(source)).png({palette:true,colours:128,dither:0,effort:9}).toBuffer();
    fs.writeFileSync(dir+'/'+name+'.png',b);
    output[name]=b.toString('base64');
  }
  for(const n of Object.keys(spec)){
    const e=ears(n), base=portrait(n);
    await png(n+'Ears',e); await png(n+'Head',base);
    for(const state of ['open','blink','charged','low']){
      const face=eyes(n,state);
      await png(n+state,face);
      panels.push(at(100*(panels.length%4),100*Math.floor(panels.length/4),1,e+base+face));
    }
  }
  for(const [key,s] of Object.entries(art)){
    if(key==='hearts')await png(key,s,104,18,208,36);
    else if(key==='blades')await png(key,s,103,14,206,28);
    else await png(key,s,100,100,44,44);
  }
  fs.writeFileSync('weeb-assets.json',JSON.stringify(output));
  console.log(Object.entries(output).map(([k,v])=>k+' '+v.length).join(', '),'Total bytes',JSON.stringify(output).length);
  await sharp(Buffer.from(svg(panels.join(''),400,300,880,660))).flatten({background:'#635b80'}).png().toFile('art/portraits.png');
}
main();
