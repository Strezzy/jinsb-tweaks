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
// Kohaku. Pearl scales, translucent paired fins and red markings under one curved backlight.
{
const fin=gradient('silk',[[0,'#fff4d5',.9],[.32,'#ffc07e',.95],[.58,'#ff560a'],[.89,'#ffcea4',.94],[1,'#fbffff',.9]]);
const white='#fff9dd';
layer('koiTail','0 5 70 70',46,46,fin+
  path('M42 38 C21 39 22 15 1 13 C9 21 1 25 10 34 Q14 38 21 40 C7 45 11 58 1 67 C24 63 21 49 42 45Z','url(#silk)')+
  path('M37 39 Q14 28 9 19 Q16 38 28 41 L10 58 Q26 46 38 44Z','#eb3b07','none',1,.83)+
  times(7,i=>line('M37 41 Q18 36 '+(3+i)+' '+(14+3*i)+'M37 43 Q18 46 '+(3+i)+' '+(66-3*i),white,.82,.69))+
  line('M40 39 C22 38 21 15 2 13 M39 45 C22 49 23 63 2 67',white,1.4),16);
const shape='M29 37 C53 35 61 16 88 23 Q105 25 118 40 Q118 45 109 48 Q96 60 74 57 C55 55 54 46 29 45Z';
layer('koiBody','0 0 120 80',102,68,fin+
  stops('ivory','#def8f4','#fffdf1','#edf5eb','#ffeedb','#c88e76','#715355')+
  stops('flush','#ffaf39','#ff6211','#ef3605','#c72605','#a7240b')+
  gradient('back',[[0,'white',.98],[.22,'#feffe9',.16],[.5,'#ffebe0',0],[.76,'#883309',.23],[1,'#362838',.72]])+
  path('M50 48 Q46 59 32 54 Q41 49 43 43 M76 51 L58 66 L66 51 M48 34 Q56 22 50 16 Q63 15 73 25 L82 24 L87 26 L82 36Z','url(#silk)')+
  times(8,i=>line('M'+(54+3.5*i)+' 34 l-3 '+(-16+i),white,.85,.76))+
  '<defs><clipPath id="skin">'+path(shape,'white')+'</clipPath></defs>'+
  path(shape,'url(#ivory)')+'<g clip-path="url(#skin)">'+
  path('M33 38 Q45 38 48 28 L53 36 L50 39 L54 45 Q48 43 43 48 L33 43 Z M57 22 Q61 39 67 34 C72 34 62 45 74 46 C80 45 79 38 83 37 Q91 37 85 31 Q91 23 85 18Z M94 21 C96 31 84 40 95 40 L101 36 L109 37 L114 26Z M54 48 Q64 45 69 55 L56 55Z','url(#flush)')+
  times(9,r=>times(13,i=>spin(31+i*4.6+(r%2)*2.3,25+3.25*r,0,
    line('M0 0 Q-3 -1.7 0 -3.5','#5c230d',.75,.2)+line('M.3 .2 Q-1.2 -.5 -1.1 -1.5','white',1,.27+.21*Math.sin(r*i)))))+
  path(shape,'url(#back)')+
  line('M32 41 Q71 36 88 41','#af3810',.6,.5)+line('M56 31 Q76 19 94 26 M98 28 L103 30',white,1.7,.84)+
  line('M88 32 Q79 48 95 51','#924022',1.5,.68)+line('M88 31 Q81 47 95 50',white,1.2,.94)+
  '</g>'+line('M30 37 C53 35 61 16 88 23 Q105 25 117 40','#eeffff',1.15)+
  dot(102,38,4.4,3.7,'#ce5513')+dot(102,38,3.8,3.34,'#ffc86e')+dot(102.6,38,2.98,2.96,'#161426')+dot(103.3,36.8,1,1,'white')+
  dot(111.1,38.2,.95,.65,'#83583f')+line('M108 44 Q114 46 117 42','#70291f',1.17)+
  line('M110 45 C117 48 113 55 108 54 M116 44 Q120 47 117 51','#ffd28e',1.3),64);
layer('koiFin','46 25 52 52',35,35,fin+
  path('M78 45 C66 45 63 56 50 64 Q70 69 78 51Z','url(#silk)','#fbe2aa',1)+
  times(6,i=>line('M77 48 Q70 57 '+(51+i*3)+' '+(64-i*.27),white,.81,.82)),16);
}
layer('bloom','-11 -11 70 70',39,39,
  spin(-2,6,-28,dot(0,0,5,2.85,'#ffb9cb')+line('M-2 0 L1 0',paper,1.5))+
  spin(49,44,48,dot(0,0,4.3,2.4,'#ff92c7'))+
  stops('petal','#fff2eb','#ffabc6','#ff5c98','#b6115e')+
  times(5,i=>spin(24,24,i*72,path('M0 1 Q-15 -13 -5 -22 L0 -18 L4 -22 Q15 -10 0 1Z','url(#petal)')+line('M-6 -15 L-5 -12',paper,1.4)))+
  dot(24,24,4,4,gold)+dot(22,22,2.5,2.5,paper));
// Face-on poses bridge the two swimming directions during a turn.
for(const shark of [false,true]){
 const skin=shark?['#6ca8ce','#1e4e72','#366483','#ccecf8','#f8fafb']:['#fffedd','#ffa828','#ff640e','#fffacf','#a55237'];
 layer(shark?'sharkBow':'koiBow','0 0 80 80',35,35,stops('front',...skin)+
   path(shark?'M34 34 L40 3 L46 34 M30 42 L2 64 L34 54 M50 42 L78 64 L46 54':'M32 32 Q41 4 46 12 L48 32 M30 44 Q5 44 6 66 Q30 64 36 54 M50 44 Q75 44 74 66 Q50 64 44 54','url(#front)')+
   dot(40,41,shark?23:16,18,'url(#front)')+
   (shark?line('M21 32 Q38 16 59 32','#aeedff',1.4):path('M25 35 Q32 17 46 25 L42 34 Q31 30 39 41 Q26 45 25 35','#fff1d2')+line('M30 30 Q36 21 46 25',paper,1.8))+
   times(2,i=>dot(40+(i?1:-1)*(shark?18:14),37,2.8,3.2,'#0b1721')+dot(40+(i?1:-1)*(shark?17:13),36,.95,.95,'white'))+
   (shark?path('M24 46 Q40 49 56 46 Q39 60 24 46','#0a2037')+times(6,i=>path('M'+(28+4*i)+' 47l1.7 3.1l1.6 -3Z',paper)):dot(40,47,4,2.7,'#9f300d')+line('M35 48 Q30 49 29 55 M45 48 Q50 49 51 55','#ffca73',1.5)),16);
}

// Abyss. A translucent sea nettle with radial canals, frilled oral arms
// and two separately articulated curtains of trailing filaments.
{
  const aqua='#82f9ff',ice='#eeffff',rose='#ffacf8';
  const halo=gradient('halo',[[0,'#ffb0f9',.96],[.25,'#f231fb',.7],[.59,'#7755ee',.44],[1,'#598afe',0]],true);
  const glint=gradient('glint',[[0,'#faffff'],[.22,aqua,.88],[.5,'#13ccff',.36],[1,'#52a3ff',0]],true);
  const strand=(d,c,w=1.15)=>line(d,c,w*2.65,.24)+line(d,c,w,.9);
  layer('jellyVeil','0 -24 96 136',56,79,
    halo+dot(47,55,42,49,'url(#halo)',.78)+
    gradient('stalk',[[0,'#4e3aa8'],[.32,'#e879ff'],[.76,'#89c8ff',.84],[1,aqua,.6]])+
    strand('M22 42 C-4 61 38 71 9 97 M24 43 C4 67 40 71 17 86 C12 90 12 97 14 104 M29 42 C19 61 54 70 35 95 Q30 103 34 107 M51 40 C77 54 32 79 59 106 M68 43 C81 57 55 63 75 80 C81 85 82 94 77 100 M72 42 C97 58 67 65 90 86','url(#stalk)',1.5)+
    strand('M25 43 C14 60 45 69 22 89 M37 41 Q55 64 38 77 Q30 88 40 94 M72 42 C76 62 56 60 68 98 M69 44 C93 65 58 69 89 95',aqua,.94),16);
  const arm=(x,l,p,a)=> {
    const cord=(i,f=0)=>{
      const t=i/72, r=(1-t)**.62;
      return [(x+7*Math.sin(t*6.8+p)+a*t+f*r*(6.6+1.8*Math.sin(t*54+p))).toFixed(2),
              (44+t*l+f*r*1.5*Math.cos(t*58)).toFixed(2)].join(' ');
    };
    return path('M'+times(73,i=>cord(i,-1)+' ')+times(73,i=>cord(72-i,1)+' ')+'Z','url(#silkArm)','none',1,.8)+
      line('M'+times(73,i=>cord(i,-.6)+' '),'url(#frill)',2.5,.84)+
      line('M'+times(73,i=>cord(i,.61)+' '),'url(#frill)',1.75,.9)+
      times(11,i=>line('M'+cord(i*6,-.8)+'L'+cord(i*6+4,.5),i%2?ice:rose,1.7,.6));
  };
  layer('jellyFrills','0 -24 96 136',58,82,
    stops('silkArm','#6630bf','#e335ee','#8e51ea','#5b9ff6')+
    stops('frill','#9d6afc','#ffcaff','#ffadf8','#b9f3ff','#45d5ff')+
    arm(36,47,3.1,-7)+arm(61,51,1.3,7)+arm(50,63,.37,-4)+
    strand('M26 42 C14 61 51 68 23 94 Q17 98 19 108 M54 42 C38 74 68 64 59 98 M71 41 C61 68 92 58 80 92','url(#frill)',1.48),16);
  const dome='M6 45 C9 19 23 6 48 6 C75 6 88 23 90 45 Q86 54 79 49 Q75 56 67 52 Q61 59 54 54 Q48 59 41 54 Q34 59 28 52 Q20 56 17 49 Q9 54 6 45Z';
  const rim='M6 45 Q12 48 17 44 Q23 52 29 48 Q35 55 42 50 Q48 56 54 50 Q61 55 67 48 Q73 52 79 44 Q84 48 90 45';
  layer('jellyBell','0 0 96 112',63,74,
    halo+glint+
    gradient('bell',[[0,'#33dcff',.88],[.17,'#4668ff',.74],[.48,'#6617b9',.88],[.75,'#942de0',.7],[1,'#7aeaff',.92]])+
    gradient('edge',[[.36,'#7428d6',0],[.7,'#4b83fe',.16],[.91,'#689aff',.68],[1,'#c1fffe',.91]],true)+
    dot(48,37,48,37,'url(#halo)',.68)+path(dome,'url(#bell)',aqua,1.65)+
    dot(48,45,41,10,'#281075',.76)+
    '<clipPath id="domeClip">'+path(dome,'white')+'</clipPath><g clip-path="url(#domeClip)">'+
    dot(48,40,44,35,'url(#edge)')+
    dot(50,33,37,24,'url(#halo)')+
    times(6,i=>spin(48,32,60*i,dot(0,7,5.5,10,rose,.55)))+
    dot(48,32,21,13,'url(#halo)')+
    times(13,i=>{
      const n=i/6-1,x=48+40*n,y=48-8*n*n;
      return line('M'+(48+n*9)+' 8 C'+(48+n*33)+' 11 '+(x-n*2)+' 25 '+x+' '+y,i%2?rose:aqua,i%2?1.45:1,.58)+
        times(4,j=>dot(x-(1+j*j)*n*.48,y-1-j*3.1,1.2-.18*j,1.4-.18*j,ice,.94-.12*j));
    })+
    path('M12 30 Q25 2 56 10 C31 9 31 21 12 30',aqua,'none',1,.48)+
    line('M18 22 Q26 11 42 9 M50 9 Q65 10 73 17',ice,2.55,.89)+
    dot(22,19,14,11,'url(#glint)')+dot(84,32,9,13,'url(#glint)',.78)+
    times(36,i=>dot(17+(i*11.77)%60,11+(i*7.39)%26,.61,.73,i%3?aqua:ice,.77))+'</g>'+
    line(rim,'#2894ff',5,.6)+line(rim,'#b6ffff',1.85)+
    times(7,i=>dot(13+11.7*i,48-Math.pow((i-3)/3,2)*5,2.7,3.2,'url(#glint)'))+
    line('M7 42 Q13 1 51 6 Q86 8 89 43',aqua,1.33,.88),48);
  const specks=[[13,21],[19,9],[9,52],[24,39],[15,33],[21,67],[109,65],[97,71],[101,29],[112,14],[105,48],[98,18],[7,62],[115,36]];
  layer('motes','0 0 120 80',70,47,
    glint+times(specks.length,i=>{
      const [x,y]=specks[i], r=i%3?1+(i%2)*.36:1.84;
      return (i%3?'':dot(x,y,r*3.2,r*3.2,'url(#glint)',.64))+dot(x,y,r,r,i%2?rose:aqua,i%3 ? .75 : 1);
    }),8);
}

// Predator. Countershaded great white, hinged lunate tail and paired pectorals.
const sharkSkin=gradient('flank',[[0,'#abecff'],[.045,'#6bbddc'],[.15,'#2b607d'],[.28,'#153954'],[.44,'#507996'],[.56,'#89b4ca'],[.71,'#5685a0'],[1,'#0a253b']]);
const sharkFins=gradient('fins',[[0,'#94d9ec'],[.18,'#569cc3'],[.54,'#345982'],[.84,'#1b385d'],[1,'#07182c']]);
const sharkWhite=gradient('white',[[0,'#bcd4da'],[.41,'#f6ffff'],[.77,'#d4e6e9'],[1,'#5997bf']]);
layer('sharkTail','0 12 64 64',64,64,sharkFins+
  path('M40 42 C26 42 20 23 2 15 Q8 21 8 24 L7 25 Q15 29 13 40 Q13 51 4 64 C16 61 22 46 39 46Z','url(#fins)')+
  path('M2 15 Q14 24 19 38 Q18 42 20 46 Q10 61 4 64 Q14 49 13 40 Q15 29 7 25 L8 24Z','#081934','none',1,.45)+
  path('M4 64 Q12 57 19 49 Q22 44 36 44 L38 46 Q22 46 17 55Z','url(#white)','none',1,.8)+
  line('M3 15.8 C18 23 25 43 37 42','#9ff0ff',1.15,.85)+
  line('M6 61 Q18 44 20 44 L34 43 M10 26 L16 33','#80bfdb',1,.55)+
  line('M15 41 Q20 43 31 44','#163353',1.4,.8),16);
layer('sharkBody','0 0 120 80',120,80,sharkSkin+sharkFins+sharkWhite+
  gradient('gleam',[[0,'#c2fcff',.7],[1,'#9edfff',0]],true)+
  path('M51 50 Q48 56 42 59 Q50 59 57 52 M44 47 L38 53 L52 49 M71 50 Q63 58 57 65 Q64 65 80 53','url(#fins)')+
  path('M53 33 Q62 28 53 6 Q64 6 75 27 L85 32Z','url(#fins)')+
  path('M37 41 Q41 39 37 32 Q43 33 46 39','url(#fins)')+
  path('M53 6 Q63 15 63 23 Q62 27 73 28 L55 32 Q61 27 53 6 M37 32 Q41 37 42 40 L38 41Z','#142a4e','none',1,.55)+
  line('M54 6.4 Q65 8 74 27 M38 32.6 L43 36','#96e8ff',1.15)+
  path('M28 41 Q36 42 51 34 C73 21 95 24 108 33 Q124 42 118 43 Q116 44 112 45 L105 49 L110 49 Q103 55 89 57 Q73 60 50 51 Q40 47 28 46 L30 44 L28 41Z','url(#flank)')+
  dot(86,35,27,8,'url(#gleam)',.72)+
  path('M31 45 Q46 48 57 48 L62 49 Q72 47 78 47 L82 49 L90 46 L96 46 Q103 42 110 43 L118 43 Q116 44 112 45 L105 49 L110 49 Q103 55 89 57 Q73 60 50 51 Q40 47 31 46Z','url(#white)')+
  path('M93 45 Q101 48 112 44.8 L105 49 L109 49 Q99 52 93 45Z','#1b293d')+
  path('M96 46 L98 46.6 L97 47.5Z M98 46.7L100 46.75 L99 48Z M100 46.7 L102 46.7 L101 48.4Z M102 46.75 L104 46.4 L103 48.2Z M104 46.5 L106 46 L105 47.8Z','#fffefa')+
  line('M94 47 Q99 52 109 49.8','#faffff',1.05,.85)+
  line('M31 42 Q45 39 53 33 C74 22 94 25 107 33 Q118 39 119 41','#a3ecfc',1.1,.86)+
  line('M49 38 Q63 31 79 30 M89 30 Q104 31 114 39','#70c7f3',1.9,.55)+
  line('M68 30 Q73 30 75 32 Q83 28 91 33 Q101 32 106 36 M77 32 Q75 33 74 36 M91 33 Q92 31 94 30','#ccfaff',.7,.66)+
  line('M29 44 Q44 43 55 40 Q68 37 78 39','#122f48',.85,.72)+
  times(10,r=>times(26,i=>dot(48+i*1.83+Math.cos(r*86+i*1.8),39+.9*r-Math.sin(i*.116)*6+Math.sin(47*r+i*.7),.33+.22*Math.sin(89*r+76*i),.31,i%2?'#d3f5fc':'#112b34',.21+.2*Math.sin(i*1.7+r*.25))))+
  times(5,i=>spin(79.8+2.92*i,36-Math.sin(.82*i)*.95,-3*i,
    path('M0 0 Q-1 5 1 '+(10.8-i*.52)+' Q-2.99 6 0 0Z','#0a2339')+
    line('M.45 1 Q-.4 5.5 1.3 '+(10.3-i*.52),'#d2e8e9',.58,.76)))+
  path('M96 38 Q98 35 105 37 L108 41 Q104 39 96 38','#1c4863')+
  dot(101.7,38.2,2.79,2.51,'#78a5aa')+dot(101.8,37.9,2.42,2.21,'#06131b')+
  dot(102.55,37,.91,.66,'#ebffff')+dot(100.5,39.3,.65,.29,'#4678ad')+
  dot(112.8,41.35,1.53,.57,'#233b4d')+
  path('M67 48 Q75 44 79 47 Q78 54 72 56 L61 53Z','#102b4d','none',1,.4),64);
layer('sharkFin','46 22 56 56',56,56,sharkFins+
  path('M79 46 Q74 45 64 50 Q62 52 60 58 Q57 64 48 70 Q67 69 77 53Z','url(#fins)')+
  path('M48 70 Q62 66 73 55 L77 48 Q80 47 78 52 Q68 69 48 70Z','#101e35')+
  path('M48 70 Q56 66 60 58 Q62 48 76 46 C63 52 62 65 48 70','#bfedfb','none',1,.73)+
  line('M53 68 Q68 56 69 53','#69acd4',.85,.6),16);
layer('wake','0 0 80 64',48,38,
  times(2,i=>spin(4,32,i?12:-13,
    path('M0 0 Q44 -5 73 0 Q48 -2 0 0','#c7fbff','none',1,.56)))+
  times(14,i=>dot(5+i*4.7,30+Math.sin(i*1.8)*(14+i*.5),1+(i%4)*.46,.67+i%3*.41,i%3?'#a7edff':'#e4ffff',.25+(i%5)*.16)));

// The signed distance to the capsule gives the normal of its rounded bevel.
// Bake the studio reflections, dark inner rim and floor caustic once at build time.
function optical(name,w,h,scale,pal,light){
 const width=Math.round(w*scale),height=Math.round(h*scale);
 const buf=Buffer.alloc(width*height*4);
 for(let y=0;y<height;y++) for(let x=0;x<width;x++){
   const color=light((x+.5)/scale,(y+.5)/scale);
   for(let i=0;i<4;i++)buf[4*(y*width+x)+i]=Math.round(255*Math.min(1,Math.max(0,color[i])));
 }
 A.push([name,{buf,width,height},pal]);
}
const G=(x,w=1)=>Math.exp(-((x/w)**2)),sin=Math.sin,pi=Math.PI;
optical('glass',62,22,3,64,(x,y)=>{
 const a=x-31,b=y-11,dx=a-Math.min(20,Math.max(-20,a)),r=Math.hypot(dx,b),d=11-r;
 if(d<0)return [0,0,0,0];
 const nx=dx/Math.max(.01,r),ny=b/Math.max(.01,r);
 const L=Math.max(0,-.66*nx-.75*ny), R=Math.max(0,.38*nx+.92*ny);
 const fresnel=.055+.94*Math.exp(-d*3.9);
 const cut=(.6+.4*sin(x*.21+y*.46));
 const rim=G(d-.22,.24)*(.4+.51*L+.17*R)+G(d-.95,.23)*(.15+.61*L**3+.52*R**5)*cut;
 const band=G(d-1.72,.41)*(.66*L**6+.58*R**5)*(.32+.68*G(a+20,10)+.62*G(a-15,6));
 const caustic=G(d-1.1,.71)*R**2*(.27+.32*G(a-9,16))+.08*R*G(d-1.3,2.1);
 const dark=G(d-.63,.33)*.82+G(d-1.6,.71)*(.16+.29*(1-cut))+.12*G(d-3.2,2);
 const spec=fresnel*.58+rim+band+.09*G(d-2.15,2.6)*L;
 const al=Math.min(1,spec+caustic+dark);
 return [(spec*.98+caustic*.35+dark*.015)/al,(spec+caustic*.92+dark*.05)/al,(spec+caustic+dark*.11)/al,al];
});
layer('gleam','0 0 62 22',135,48,
  gradient('roof',[[0,'#fff',.27],[.7,'#d6faff',.056],[1,'#fff',.008]])+
  path('M3 9 Q5 1 13 1.4 L49 1.4 Q57 1.6 59 7 Q45 4 29 7 Q13 10 3 9','url(#roof)')+
  path('M6 4.2 Q8.1 1.4 13 1.58 L29 1.6 C24.3 3.2 10 1.65 6 4.2','white','none',1,.81)+
  path('M38 2 Q49 1.3 53 2.35 Q48 2.7 38 2','white','none',1,.48)+
  path('M58 16.1 Q56 21 47 20.1 L34 20 Q54 19.6 58 16.1','white','none',1,.74)+
  dot(12,2.14,1.65,.55,'#fff')+dot(55.5,18,.97,.46,'#fff'),24);
layer('shade','0 0 62 22',62,22,
 '<defs><linearGradient id="s"><stop stop-color="white" stop-opacity=".15"/><stop offset=".2" stop-color="white" stop-opacity=".44"/><stop offset=".374" stop-color="white" stop-opacity="0"/><stop offset=".62" stop-color="white" stop-opacity="0"/><stop offset=".786" stop-color="white" stop-opacity=".47"/><stop offset="1" stop-color="white" stop-opacity=".2"/></linearGradient></defs><rect width="62" height="22" fill="url(#s)"/>');
// A seamless 36 pt swell with a refracted double crest and light shafts below.
const crest=x=>2.5+.65*sin(x*2*pi/36)+.36*sin(x*4*pi/36-.55)+.21*sin(x*8*pi/36+.33);
optical('surf',108,32,2,16,(x,y)=>{
 x%=36;
 const dy=y-crest(x),t=x*2*pi/36;
 const body=.13+.38*Math.exp(-dy*.095)+.055*sin(2*t+y*.37)+.03*sin(5*t-y*.3);
 const ridge=.62*G(dy,.28)+.29*G(dy-.93-.29*sin(3*t),.23);
 return [1,1,1,ridge+(dy>=0?body:0)];
});
const E='M0 2.5'+times(3,()=> ' c6 -1.8 12 .58 18 .36 s12 -1.22 18 -.36');
layer('far','0 0 108 32',216,64,gradient('blue',[[0,'white',.65],[.19,'white',.29],[1,'white',0]])+
 path(E+' L108 32 H0Z','url(#blue)')+line(E,'white',.49,.91));
layer('foam','0 0 108 11',270,28,times(3,i=>spin(i*36,0,0,
  times(9,j=>{
    const x=.6+j*4;
    return line('M'+x+' '+(crest(x)+1.45)+'q1.4 -.45 2.6 -.07',j%2?'#ecfeff':'#9eeaff',.18+.14*(j%3),[1,.34,.24][j%3])+
      dot(x+1,crest(x+1)+2.61+3.8*(1+sin(j*8))*.5,.18+j%2*.08,.15+j%2*.08,'white',.43);
  })+
  line('M0 5 Q6 4.4 9 6 T24 6.1 M4 6 Q11 7 18 5 M28 6 Q33 5 36 5','#cdffff',.28,.24)
)),16);
// Both banks start outside the aperture. A tilt brings the high-side spray in.
layer('spray','0 0 94 10',282,30,
 times(2,i=>'<g transform="'+(i?'translate(94 0) scale(-1 1)':'')+'">'+
    gradient('lip'+i,[[0,'#fff',.94],[.27,'#cbfaff',.74],[1,'#65cfff',.01]])+
    path('M0 8 Q3 5 5 2 Q8 6 14 6.4 L16 9 H0Z','url(#lip'+i+')')+
    line('M3 5.7 Q5.8 2 6.6 4 T14 6.2','white',.35)+
    times(17,j=>dot(4+j*.57,1+(j*13%17)/4+(j*.14),.13+(j%3)*.105,.22+(j%3)*.095,'white',.88))+'</g>'),16);
layer('bubbles','0 0 20 44',28,62,
  times(5,i=>spin([5,14,4,11,16][i],[39,28,14,4,20][i],0,
    '<circle r="'+[3.3,2.2,2.9,1.6,1.4][i]+'" fill="none" stroke="#c9ffff" stroke-width=".93"/>'+
    dot(-.9,-1,1,1,paper))));
(async()=>{
 const data={};
 for(const [key,svg,pal] of A){
   const png=await (svg.buf?sharp(svg.buf,{raw:{width:svg.width,height:svg.height,channels:4}}):sharp(Buffer.from(svg))).png({colours:pal,palette:true,dither:0,effort:10,compressionLevel:9}).toBuffer();
   fs.writeFileSync(out+'/'+key+'.png',png);
   data[key]=png.toString('base64');
   console.log(key,data[key].length);
 }
 fs.writeFileSync(out+'/sprites.json',JSON.stringify(data));
 console.log('All sprites',JSON.stringify(data).length);
})();
