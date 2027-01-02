// SPDX-License-Identifier: GPL-3.0-only
// Build only Volt Capsule in the existing repo.json, preserving every other package.
// Run with Node 24 and acorn 8, or use the parser bundled with Node 24 via
// node --expose-internals tools/volt/build.cjs --check
// Remove --check to write a changed script. Update package metadata in repo.json.
// Test the distributed script with node --test test/voltcapsule.test.mjs
// The packer verifies that the parsed program and identifier bindings match.
const fs=require('fs'),assert=require('assert').strict;
let acorn;
try { acorn=require('acorn'); }
catch (_) { acorn=require('internal/deps/acorn/acorn/dist/acorn'); }
const chars='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ$_';
function short(n){return n<54?chars[n]:short(Math.floor(n/54)-1)+chars[n%54];}
const reserved=new Set('do if in of as for let new try var this class typeof function while null true false await async break continue yield super static return import export delete catch throw case void debugger arguments eval art'.split(' '));
function compile(src,pack=true){
 const tokens=[],semi=new Set();
 const ast=acorn.parse(src,{ecmaVersion:'latest',onToken:tokens,onInsertedSemicolon:p=>semi.add(p)});
 const scopes=[],refs=[],unbound=new Set(reserved),nodes=new WeakMap(),changes=new Map();
 let id=0;
 const child=parent=>{const d={parent,locals:new Map(),used:new Set()};scopes.push(d);return d;};
 const global=child();
 function name(n,s,decl,sh=false){
   if(n.type!=='Identifier')throw Error(n.type+' as identifier');
   if(decl&&!s.locals.has(n.name))s.locals.set(n.name,{id:id++,scope:s,uses:[],name:n.name});
   refs.push({n,s,sh});
 }
 function visit(n,s,decl=false,sh=false){
   if(!n)return;
   if(Array.isArray(n)){for(const a of n)visit(a,s,decl);return;}
   if(typeof n!=='object')return;
   switch(n.type){
     case 'FunctionDeclaration':
     case 'FunctionExpression':
     case 'ArrowFunctionExpression':
       if(n.id&&n.type==='FunctionDeclaration')name(n.id,s,true);
       s=child(s);
       if(n.id&&n.type==='FunctionExpression')name(n.id,s,true);
       visit(n.params,s,true);visit(n.body,s);return;
     case 'ForStatement': case 'ForOfStatement': case 'ForInStatement': case 'BlockStatement': s=child(s);break;
     case 'CatchClause':s=child(s);visit(n.param,s,true);visit(n.body,s);return;
     case 'VariableDeclaration':assert.notEqual(n.kind,'var');break;
     case 'VariableDeclarator':visit(n.id,s,true);visit(n.init,s);return;
     case 'AssignmentPattern':visit(n.left,s,decl,sh);visit(n.right,s);return;
     case 'ArrayPattern':visit(n.elements,s,decl);return;
     case 'ObjectPattern':visit(n.properties,s,decl);return;
     case 'RestElement':visit(n.argument,s,decl);return;
     case 'Identifier':name(n,s,decl,sh);return;
     case 'Property':
       if(n.computed)visit(n.key,s);

       assert(!n.method);
       visit(n.value,s,decl,n.shorthand);return;
     case 'MemberExpression':
       if(n.computed)visit(n.property,s);

       visit(n.object,s);return;
     case 'Literal':case 'ThisExpression': return;
     case 'LabeledStatement':case 'WithStatement':case 'ClassDeclaration':throw Error('Unsupported '+n.type);
   }
   for(const [k,v]of Object.entries(n))if(v&&typeof v==='object')visit(v,s);
 }
 visit(ast,global);
 for(const r of refs){
   let s=r.s;while(s&&!s.locals.has(r.n.name))s=s.parent;
   if(!s){unbound.add(r.n.name);continue;}
   const local=s.locals.get(r.n.name);local.uses.push(r);
   nodes.set(r.n,local.id);
 }
 for(const s of scopes){
   const list=[...s.locals.values()].sort((a,b)=>b.uses.length-a.uses.length);
   const used=s.used;
   let pos=0;
   for(const local of list){
     while(used.has(short(pos))||unbound.has(short(pos)))pos++;
     const alias=local.name==='art'?'art':short(pos++);
     used.add(alias);
     for(const ref of local.uses){
       for(let c=ref.s;c!==s;c=c.parent)c.used.add(alias);
       const key=local.name;
       const text=ref.sh&&key!==alias?key+':'+alias:alias;
       changes.set(ref.n.start,text);
     }
   }
 }
 const omit=new Set(['start','end','shorthand']);
 const normalized=JSON.stringify(ast,(k,v)=>{
   if(omit.has(k))return undefined;
   if(v?.type==='Identifier'){
     if(nodes.has(v))return ['binding',nodes.get(v)];
     return ['name',v.name];
   }
   return v;
 });
 if(!pack)return normalized;
 let prev='',out=src.slice(0,tokens[0].start),end=-1;
 for(const t of tokens){
   const lex=changes.get(t.start)||src.slice(t.start,t.end);
   if(!lex)continue;
   if(semi.has(end)&&lex!=='}')out+=';';
   else if(/[\w$]$/.test(prev)&&/^[\w$]/.test(lex)||/[+-]$/.test(prev)&&lex.startsWith(prev.at(-1))||prev==='/'&&lex.startsWith('/'))out+=' ';
   out+=lex;prev=lex;end=t.end;
 }
 assert(compile(out,false)===normalized,'Binding or parse changed during compaction');
 return out;
}
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const feed=JSON.parse(read('../../repo.json'));
const volt=feed.packages.find(p=>p.id==='io.github.strezzy.voltcapsule');
assert(volt && volt.licenseText.length>34000);
const source=read('VoltCapsule.js');
assert(source.includes('Volt Capsule '+volt.version+' '),'Version mismatch');
const script=compile(source)+'\n// Full license in licenseText and https://github.com/Strezzy/jinsb-tweaks/blob/main/LICENSE\n';
const bytes=Buffer.byteLength(script);
assert(bytes<196608,'JinSB script size limit exceeded');
if(process.argv.includes('--check')) {
  assert(volt.script===script,'Volt script is stale');
} else {
  volt.script=script;
  fs.writeFileSync(path.join(__dirname,'../../repo.json'),JSON.stringify(feed,null,1));
}
console.log('Volt Capsule '+volt.version+' • '+bytes+' script bytes');
