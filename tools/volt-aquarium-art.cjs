// SPDX-License-Identifier: GPL-3.0-only
// Volt Capsule • Aquarium. Original vector layers, drawn in joint coordinates.
// From a scratch folder, run with Node and sharp 0.35.6. The output PNG map
// is merged with the Weeb artwork into the script's art constant at build time.
// Each moving fin is centered on its joint so no anchor offset is needed.
const sharp=require('sharp'),fs=require('node:fs');
const out='aquarium';fs.mkdirSync(out,{recursive:true});
const A=[],paper='#fffdf2', dark='#081633', coral='#ff4821',gold='#ffc25a';
const path=(d,f,s='none',w=1,o=1)=>'<path d="'+d+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'" opacity="'+o+'"/>';
const line=(d,c,w=2,o=1)=>path(d,'none',c,w,o);
const dot=(x,y,a,b,c,o=1)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="'+c+'" opacity="'+o+'"/>';
const spin=(x,y,a,s)=>'<g transform="translate('+x+' '+y+') rotate('+a+')">'+s+'</g>';
const times=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const star=(x,y,r,c)=>spin(x,y,0,'<g transform="scale('+r/10+')">'+path('M-9 0 Q-1 -1 0 -10 Q1 -1 9 0 Q1 1 0 10 Q-1 1 -9 0Z',c)+'</g>');
function gradient(id,colors,radial=false){
  const tag=radial?'radialGradient':'linearGradient',attrs=radial?'':' x1="0" y1="0" x2="0" y2="1"';
  return '<defs><'+tag+' id="'+id+'"'+attrs+'>'+colors.map(([k,c,o=1])=>'<stop offset="'+k+'" stop-color="'+c+'" stop-opacity="'+o+'"/>').join('')+'</'+tag+'></defs>';
}
const stops=(id,...colors)=>gradient(id,colors.map((c,i)=>[i/(colors.length-1),c]));
function layer(name,viewBox,w,h,markup,pal=16){
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="'+viewBox+'" stroke-linecap="round" stroke-linejoin="round">'+markup+'</svg>';
 fs.writeFileSync(out+'/'+name+'.svg',svg);
 A.push([name,svg,pal]);
}
// Koi Garden. Separate caudal and pectoral fins, flowing rays and gold edging.
const silk=stops('silk','#ffe8a4','#fffdf3','#ffbc4e','#ff5819');
layer('koiTail','0 5 70 70',60,60,silk+
  path('M42 38 C24 37 24 12 2 12 Q11 22 7 29 Q8 37 20 40 Q5 43 2 64 Q8 56 15 60 C28 64 28 45 41 45Z','url(#silk)',dark,2.8)+
  path('M35 40 Q20 33 9 19 Q16 33 23 37 M34 42 Q20 45 10 55 Q25 51 34 42',coral)+
  line('M6 15 Q18 16 23 29 M5 59 C11 54 20 61 25 52',paper,2));
layer('koiBody','0 0 120 80',100,67,silk+stops('ivory','#ffe083','#fffdfa','#fffaf2','#ffc692','#ea663b')+
  path('M49 34 Q47 22 39 15 Q57 10 75 23 L79 33 M79 31 Q80 12 98 9 Q97 23 90 35 M55 53 Q45 70 33 64 L43 47','url(#silk)',dark,2.5)+
  line('M51 23 L62 26 M87 22 L93 14',paper,2)+
  path('M29 35 C52 36 49 17 82 18 C100 18 118 32 117 42 C116 56 91 64 71 61 C51 58 52 46 29 47 Q36 41 29 35Z','url(#ivory)',dark,3.3)+
  path('M31 37 Q38 39 47 33 Q46 42 53 46 Q50 47 46 49 L34 45 Q37 41 31 37 M57 27 C58 22 69 20 77 20 Q76 29 82 31 Q88 34 78 44 C69 54 58 50 60 41 Q62 36 55 36Z',coral)+
  path('M86 20 Q97 20 106 29 Q95 29 94 39 C94 45 81 46 83 35 Q91 27 86 20 M71 59 Q77 51 90 52 L94 58 Q85 61 71 59',coral)+
  line('M61 27 Q66 22 72 23 M90 24 L96 26','#ffb969',3)+
  line('M87 41 Q85 50 92 52','#ee8562',1.6)+
  path('M42 32 Q56 12 69 14 L66 18 L76 18 Q57 26 42 32',gold,'#ae3513',1.6)+
  line('M51 26 Q58 19 64 18',paper,2)+
  dot(101,38,6.2,6.5,dark)+dot(102.5,35.5,2.5,2.5,paper)+dot(99.5,41.5,1.6,1.1,gold)+
  line('M108 47 Q110 48 115 45',dark,1.9)+line('M112 49 Q117 50 115 55','#ffc272',1.8),128);
layer('koiFin','46 25 52 52',48,48,silk+
  path('M77 46 C58 45 54 56 50 66 Q73 76 80 56Z','url(#silk)','#993425',2)+
  line('M57 65 L70 53 M64 66 L74 54','#f6761c',1.7));
layer('bloom','-11 -11 70 70',40,40,
  spin(-2,6,-28,dot(0,0,5,2.85,'#ffb9cb')+line('M-2 0 L1 0',paper,1.5))+
  spin(49,44,48,dot(0,0,4.3,2.4,'#ff92c7'))+
  times(5,i=>spin(24,24,i*72,path('M0 1 Q-15 -13 -5 -22 L0 -18 L4 -22 Q15 -10 0 1Z','#ffacd3','#c34676',1.2)+line('M-6 -15 L-5 -12',paper,2.2)))+
  dot(24,24,5,5,gold)+dot(22,22,2.5,2.5,paper));
// Abyss. Two depths of tentacles plus a compressing translucent bell.
layer('jellyVeil','0 -24 96 136',68,96,
  stops('veil','#726fff','#bf64ff','#6682ff','#45eeff')+
  path('M28 41 Q14 56 27 72 Q34 82 18 93 Q39 95 36 72 Q25 54 45 50 M48 44 Q34 61 47 76 Q54 85 40 109 Q63 95 57 79 Q49 63 65 43 M62 41 Q77 51 67 71 Q59 89 79 96 Q69 85 78 69 Q87 51 69 41','url(#veil)','none',1,.86)+
  line('M14 36 C1 70 31 65 12 100 M38 44 C56 61 19 68 35 99 M78 42 C100 65 66 70 90 88','#7ef3ff',2,.9));
layer('jellyFrills','0 -24 96 136',68,96,
  stops('tent','#af75ff','#ff6ee9','#feadff','#78ffff')+
  line('M23 42 C11 64 44 66 24 101 M43 44 C32 74 61 66 49 106 M62 41 C78 54 49 64 68 92 M77 41 Q87 56 75 68 T86 97','url(#tent)',3.8)+
  line('M52 42 Q68 59 54 68 Q48 80 63 85','#efe9ff',2.2)+
  dot(25,99,2.5,2.5,'#ffbeff')+dot(86,97,2.1,2.1,'#8df6ff')+dot(68,92,2.3,2.3,paper));
layer('jellyBell','0 0 96 112',76,88,
  gradient('aura',[[.28,'#c2acff'],[.64,'#7783fd',.7],[1,'#752efe',0]],true)+
  stops('bell','#fcdaff','#ff83f6','#ae3afa','#742ced','#497cff')+
  dot(48,45,48,45,'url(#aura)')+
  path('M5 45 C5 -7 90 -11 91 45 Q90 62 72 53 Q61 64 50 54 Q39 61 26 53 Q8 61 5 45Z','url(#bell)','#7dffff',3.4)+
  path('M10 41 Q30 32 48 39 Q70 31 86 43 Q81 56 71 50 Q60 58 50 51 Q36 57 26 49 Q11 55 10 41Z','#5016ae')+
  line('M9 44 Q23 31 47 42 Q71 31 87 43','#ffbfff',2.1)+
  line('M45 7 Q24 10 19 31 M53 8 Q71 18 72 31 M45 10 Q34 17 35 34 M54 11 Q58 24 54 35','#ffb7f5',2.5,.84)+
  line('M21 19 Q29 10 39 10',paper,4.3)+
  times(7,i=>dot(14+11.4*i,32+Math.cos(i*1.8)*2.3,i%2?2.2:1.8,i%2?2.2:1.8,'#92ffff'))+
  times(4,i=>dot(22+17*i,46+Math.sin(i*1.9)*1.1,3.2,3.9,'#fd88ff'))+star(63,20,6.5,paper),128);
layer('motes','0 0 120 80',92,61,star(17,22,6,'#a1fffc')+star(99,54,5,'#e1bcff')+star(110,19,3.6,paper)+
  times(11,i=>dot(i%2?98+(i*9)%24:4+(i*7)%24,5+(i*47)%68,i%3?1.4:2.4,i%3?1.4:2.4,i%2?'#f1aaff':'#6df8ff')));
// Predator. Swept dorsal, hinged tail, pectoral and a wake on acceleration.
const steel=stops('steel','#b3f5ff','#56b5de','#3161a5','#132c66');
layer('sharkTail','0 12 64 64',54,54,steel+
  path('M38 39 C23 40 22 15 3 14 Q8 23 8 33 L15 44 Q6 51 3 67 Q17 64 28 50 L39 48Z','url(#steel)',dark,2.7)+
  line('M7 17 Q17 19 22 32 M7 63 L17 54','#99e5fa',2.3));
layer('sharkBody','0 0 120 80',104,69,steel+
  path('M28 37 Q42 36 53 30 Q60 15 49 4 Q68 7 78 25 Q100 24 117 40 Q120 43 111 47 L102 51 L109 52 Q97 62 74 60 Q57 60 40 51 L30 49Z','url(#steel)',dark,3.2)+
  path('M32 45 Q57 51 72 46 Q95 39 115 42 L99 50 L105 53 Q84 64 59 56Z','#e1fcff')+
  path('M82 46 Q96 49 112 43 Q102 58 89 53Z',dark)+
  path('M86 47L91 48L91 51Z M93 48 L99 47 L97 51Z M101 47 L107 45 L102 50Z',paper)+
  line('M56 10 L68 23 M82 28 Q100 29 111 39','#b9f3ff',2.8)+
  path('M86 32 L101 35 Q94 45 86 32Z',dark)+dot(94.4,36.5,1.8,1.9,'#ffb142')+
  line('M68 37 Q65 41 68 45 M73 36 Q70 40 73 44 M78 35 Q76 39 78 43','#123462',1.8)+
  path('M42 36 L35 27 L50 33Z','#5387ce',dark,1.6),128);
layer('sharkFin','46 22 56 56',47,47,steel+
  path('M74 46 Q65 50 54 75 Q73 72 81 49Z','url(#steel)',dark,2.5)+line('M63 62 L73 49','#70d6ed',2));
layer('wake','0 0 80 64',52,42,
  line('M7 14L39 14 M22 50L72 50 M10 37L22 37','#c4faff',2.1)+dot(17,23,2,2,paper)+line('M24 9H47M5 46H18','#62cfff',1.6));

// One seamless wave in a three-period strip. Highlights are in the mask.
const edge='M0 1.5'+times(3,()=> ' c8 -1.75 24 1.75 32 0');
layer('surf','0 0 96 25',288,75,
  gradient('water',[[0,'white',.66],[.27,'white',.39],[.8,'white',.25],[1,'white',.16]])+
  path(edge+' L96 25 H0Z','url(#water)')+line(edge,'white',.53,.98));
layer('glass','0 0 62 22',186,66,
  gradient('light',[[0,'white',.23],[.2,'white',.02],[.5,'white',0],[.95,'white',.03],[1,'white',.13]])+
  '<rect x=".35" y=".35" width="61.3" height="21.3" rx="10.65" fill="url(#light)" stroke="white" stroke-width=".7" stroke-opacity=".75"/>'+
  line('M3.3 6 Q6 1.8 11 1.8 H22 M54 20 Q57.2 19 58.2 17.2','white',.43,.68));
layer('bubbles','0 0 20 44',30,66,
  times(4,i=>spin([5,14,4,11][i],[39,28,14,4][i],0,
    '<circle r="'+[3.3,2.2,2.9,1.6][i]+'" fill="none" stroke="#c9ffff" stroke-width="1.1"/>'+
    dot(-.9,-1,1,1,paper))));
(async()=>{
 const data={};
 for(const [key,svg,pal] of A){
   const png=await sharp(Buffer.from(svg)).png({colours:pal,palette:true,dither:0,effort:10,compressionLevel:9}).toBuffer();
   fs.writeFileSync(out+'/'+key+'.png',png);
   data[key]=png.toString('base64');
   console.log(key,data[key].length);
 }
 fs.writeFileSync(out+'/sprites.json',JSON.stringify(data));
 console.log('All sprites',JSON.stringify(data).length);
})();
