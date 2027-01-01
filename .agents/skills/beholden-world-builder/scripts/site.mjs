// What stands where on every floor of a map, read from its own files: room.json AND the art scripts.
// The art scripts run here on a canvas that draws nothing, so this takes a second and sees every house, stair, road and wall a script paints.
//   node site.mjs <dungeon-folder>      prints it
// check-layout.mjs judges it.
import path from 'node:path';import vm from 'node:vm';import {fileURLToPath,pathToFileURL} from 'node:url';
import {captureBuild} from './build.mjs';

/* a 2D context that only keeps its transform */
class Matrix{
 constructor(m=[1,0,0,1,0,0]){[this.a,this.b,this.c,this.d,this.e,this.f]=m}
 multiply(o){return new Matrix([this.a*o.a+this.c*o.b,this.b*o.a+this.d*o.b,this.a*o.c+this.c*o.d,this.b*o.c+this.d*o.d,this.a*o.e+this.c*o.f+this.e,this.b*o.e+this.d*o.f+this.f])}
 translate(x,y=0){return this.multiply(new Matrix([1,0,0,1,x,y]))}
 scale(x,y=x){return this.multiply(new Matrix([x,0,0,y,0,0]))}
 rotate(deg){const r=deg*Math.PI/180;return this.multiply(new Matrix([Math.cos(r),Math.sin(r),-Math.sin(r),Math.cos(r),0,0]))}
 inverse(){const k=this.a*this.d-this.b*this.c||1;return new Matrix([this.d/k,-this.b/k,-this.c/k,this.a/k,(this.c*this.f-this.d*this.e)/k,(this.b*this.e-this.a*this.f)/k])}
 transformPoint({x=0,y=0}){return{x:this.a*x+this.c*y+this.e,y:this.b*x+this.d*y+this.f}}
}
const nothing=()=>undefined;
function context(canvas){
 let m=new Matrix();const stack=[],own={canvas,save(){stack.push(m)},restore(){m=stack.pop()||m},getTransform:()=>m,setTransform(...a){m=a.length>1?new Matrix(a):new Matrix(a[0]?[a[0].a,a[0].b,a[0].c,a[0].d,a[0].e,a[0].f]:undefined)},resetTransform(){m=new Matrix()},
  translate(x,y){m=m.translate(x,y)},scale(x,y){m=m.scale(x,y)},rotate(r){m=m.rotate(r*180/Math.PI)},transform(...a){m=m.multiply(new Matrix(a))},
  measureText:t=>({width:String(t).length*7,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2}),getImageData:(x,y,w,h)=>({width:w,height:h,data:new Uint8ClampedArray(4*Math.max(1,w*h))}),createImageData:(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(4*w*h)}),
  createLinearGradient:()=>({addColorStop:nothing}),createRadialGradient:()=>({addColorStop:nothing}),createConicGradient:()=>({addColorStop:nothing}),createPattern:()=>({setTransform:nothing}),isPointInPath:()=>false,isPointInStroke:()=>false,getLineDash:()=>[]};
 return new Proxy(own,{get:(o,k)=>k in o?o[k]:nothing,set:(o,k,v)=>{o[k]=v;return true}});
}
const canvas=(w=1,h=1)=>{const c={width:w,height:h,style:{},getContext:()=>c.ctx??=context(c),addEventListener:nothing};return c};
/* a path that only keeps its outline, roughly */
class Path{constructor(){this.pts=[];return new Proxy(this,{get:(o,k)=>k in o?o[k]:nothing})}
 moveTo(x,y){this.pts.push([x,y])}lineTo(x,y){this.pts.push([x,y])}
 quadraticCurveTo(a,b,x,y){const[p,q]=this.pts.at(-1)||[a,b];this.pts.push([(p+2*a+x)/4,(q+2*b+y)/4],[x,y])}
 bezierCurveTo(a,b,c,d,x,y){const[p,q]=this.pts.at(-1)||[a,b];this.pts.push([(p+3*a+3*c+x)/8,(q+3*b+3*d+y)/8],[x,y])}
 rect(x,y,w,h){this.pts.push([x,y],[x+w,y],[x+w,y+h],[x,y+h])}roundRect(x,y,w,h){this.rect(x,y,w,h)}
 arc(x,y,r){for(let i=0;i<16;i++)this.pts.push([x+Math.cos(i*Math.PI/8)*r,y+Math.sin(i*Math.PI/8)*r])}}

/* runs inside the map's own scope, after the engine, the library and the map's library.js. Painters that place something
   note it instead of painting; ground is only noted; everything else runs as written */
const RECORD=`
;const __notes=[];let __quiet=0;
const __m=L=>{const t=L.a.getTransform();return[t.a,t.b,t.c,t.d,t.e,t.f]};
const __note=(L,kind,name,data)=>{if(!__quiet)__notes.push({kind,name,m:__m(L),...data})};
const __straight=v=>JSON.parse(JSON.stringify(v??{},(k,x)=>typeof x==='function'?undefined:x));
Q=1;
const __wrong=[];{const real=place;place=(L,name,x,y,o={},...more)=>{if(!PROPS[name])return real(L,name,x,y,o);if(more.length||typeof o!=='object'||o===null){try{real(L,name,x,y,o,...more)}catch(e){__wrong.push(e.message)}o={...(typeof o==='object'?o:{}),rot:typeof o==='number'?o:more.find(v=>typeof v==='number')}}__note(L,'prop',name,{x,y,o:__straight(o)})}}
stamp=(L,name,x,y,o={})=>__note(L,'prop',name,{x,y,o:__straight(o)});
if(typeof paintAssetPart==='function')paintAssetPart=(L,id,part,x,y,o={})=>__note(L,'part',id,{part,x,y,o:__straight(o)});
stairs=(L,x,y,w=116,n=5)=>__note(L,'stair','stairs',{x,y,w,h:n*24,foot:1});
stairRun=(L,x,y,w=80,n=8,o={})=>__note(L,'stair','stairRun',{x,y,w,h:n*(o.tread||24),down:!!o.down});
dirtPath=(L,pts,o={})=>__note(L,'road','dirtPath',{pts:chaikin(pts,4),w:o.w||84,tone:__straight(o.tone||TONE.earth)});dirtRoads=(L,list)=>{for(const r of list)dirtPath(L,r.pts,r)};
squarePaving=(L,pts)=>{const x=pts.map(p=>p[0]),y=pts.map(p=>p[1]);__note(L,'paving','cobbles',{x:Math.min(...x),y:Math.min(...y),w:Math.max(...x)-Math.min(...x),h:Math.max(...y)-Math.min(...y)})};
if(typeof snowPath==='function')snowPath=(L,pts,o={})=>__note(L,'road','snowPath',{pts:chaikin(pts,4),w:o.w||84});
{const real=castleWall;castleWall=(L,a,b,o={})=>__note(L,'mass','castleWall',{a,b,w:o.w||110})}
castleTower=(L,x,y,r=90)=>__note(L,'mass','castleTower',{x,y,r});
castlePier=(L,x,y,w=60,h=60)=>__note(L,'mass','castlePier',{x,y,w,h});
buildingRoof=(L,x,y,w,h)=>__note(L,'house','buildingRoof',{x:x+w/2,y:y+h/2,w,h});
thatchRoof=(L,...a)=>__note(L,'roof','thatchRoof',{args:__straight(a)});
flagstones=(L,p,o={})=>__note(L,'paving','flagstones',{x:o.x??0,y:o.y??0,w:o.w??FW,h:o.h??FH});
cobbles=(L,p,o={})=>__note(L,'paving','cobbles',{x:o.x??0,y:o.y??0,w:o.w??FW,h:o.h??FH});
{const g=name=>(L,p,o={})=>__note(L,'ground',name,{});meadow=g('meadow');leafLitter=g('leafLitter');caveGround=g('caveGround')}
for(const n of['sandGround','mudGround','jungleFloor','basaltGround','planarGround','wombGround'])if(typeof globalThis[n]==='function')globalThis[n]=L=>__note(L,'ground',n,{});
if(typeof cliffLine==='function')cliffLine=(L,pts,o={})=>__note(L,'cliff','cliffLine',{pts:chaikin(pts,3),h:o.h||(o.columns?190:90),fade:__straight(o.fade||[0,0])});
planks=ringTiles=nothing;boulders=(L,p,o={})=>__note(L,'rock','boulders',{});
liquidGround=(L,p,o)=>{if(Array.isArray(p?.[0]?.[0])){for(const q of joinWaters(p))liquidGround(L,q,o);return}const pts=Array.isArray(p)?waterEdge(p):p.pts;if(pts.length>2)__note(L,'water','water',{pts,bank:Array.isArray(p)})};
{const real=caveWalls;caveWalls=(L,loops,o={})=>{if(!o.hole)__note(L,'cave','caveWalls',{loops});return real(L,loops,o)}}
streetBridges=(L,roads,o)=>{for(const s of bridgeSites(roads,o))__note(L,'bridge','bridge',s)};
{const body=(L,runs,v0,v1,closed)=>{for(const r of runs){const p=closed?[...r,r[0]]:r;for(let i=1;i<p.length;i++)__note(L,'body','wall',{a:p[i-1],b:p[i],v0,v1})}};
 for(const[f,list,v0,v1]of[[walls,1,0,42],[wallPath,0,0,42],[cottageWalls,0,0,48]]){const g=(L,r,o={})=>{body(L,list?r:[r],v0,o.thick||v1,o.closed);return f(L,r,o)};if(f===walls)walls=g;else if(f===wallPath)wallPath=g;else cottageWalls=g}
 if(typeof folkWalls==='function'){const fw=folkWalls;folkWalls=(L,runs,o={})=>{body(L,runs,-21,21);return fw(L,runs,o)}}
 if(typeof partitions==='function'){const qw=partitions;partitions=(L,runs,o={})=>{body(L,runs,-8,8);return qw(L,runs,o)}}
 if(typeof palisade==='function'){const pw=palisade;palisade=(L,runs,o={})=>{body(L,runs,-11,11);return pw(L,runs,o)}}
 if(typeof towerWall==='function'){const rw=towerWall;towerWall=(L,cx,cy,r,o={})=>{const D=Math.PI/180,h=Math.asin(48/(r+21))/D,c=(o.doors||[]).map(d=>((d%360)+360)%360).sort((a,b)=>a-b),A=o.arcs||(c.length?c.map((a,i)=>[a+h,(c[i+1]??c[0]+360)-h]):[[0,360]]);
  body(L,A.map(([a,b])=>{const n=Math.max(2,Math.ceil((b-a)/6));return Array.from({length:n+1},(_,i)=>{const t=(a+(b-a)*i/n)*D;return[cx+Math.cos(t)*(r+21),cy+Math.sin(t)*(r+21)]})}),-21,21);return rw(L,cx,cy,r,o)}}
 const tw=timberWalls;timberWalls=(L,runs,o={})=>{body(L,runs,-21,21);body(L,o.outer||[],-21,30);return tw(L,runs,o)}}
occludeRun=(pts,closed)=>{if(!__quiet)__notes.push({kind:'wall',name:'wall',m:[1,0,0,1,0,0],pts:__straight(pts),closed:!!closed})};
street=(L,roads,o)=>{for(const r of roads)__note(L,'road',r.surface==='none'?'square edge':'street',{pts:chaikin(r.pts,4),w:r.w||120,...(r.surface==='none'?{}:{tone:__straight(o?.tone||TONE.earth)})})};
`;
export function readSite(dir,bundle=captureBuild(dir)){
 const {adventure,framework,artworkLib}=bundle;if(!adventure)return null;
 const page={document:{createElement:()=>canvas(),getElementById:()=>canvas(),addEventListener:nothing,querySelector:()=>null,documentElement:{style:{}}},Path2D:Path,DOMMatrix:Matrix,OffscreenCanvas:function(w,h){return canvas(w,h)},
  performance:{now:()=>0},navigator:{},localStorage:{getItem:()=>null,setItem:nothing},console:{log:nothing,warn:nothing,error:nothing,info:nothing},setTimeout:nothing,clearTimeout:nothing,requestAnimationFrame:nothing,cancelAnimationFrame:nothing,addEventListener:nothing,nothing,crypto:{},URL,TextEncoder,TextDecoder,Image:function(){},structuredClone};
 page.window=page.self=page;const scope=vm.createContext(page),problems=[];
 const n=framework.engine,lib=[n[0],n[1],n[2],n[3],...n.filter(s=>artLike(s,n))];
 vm.runInContext(['const $=()=>document.getElementById();let scene=null,SCENES=[],now=0,torch=1,CFG={},DATA={},S={},ALL={},anim={},IMG={},room={};',...lib,...artworkLib,RECORD].join('\n;'),scope,{filename:'map library'});
 const floors=adventure.floors.map(f=>{
  const meta=adventure.cfg.floors.find(x=>x.id===f.id),[w,h]=meta.size;let notes=[];
  scope.__run={w,h};vm.runInContext('FW=__run.w;FH=__run.h;__notes.length=0;SIGHT.rec=true',scope);
  for(const p of f.parts){
   const from=vm.runInContext('__notes.length',scope);scope.__data=structuredClone(p.data);scope.__seed=p.seed;
   try{vm.runInContext(`(()=>{const L=layer(1,1);L.reuse=true;reseed(__seed);const g=(function*(L,data){const CFG=undefined,room=undefined,scene=undefined,S=undefined,ALL=undefined,DATA=undefined,anim=undefined,IMG=undefined;\n${p.code}\n})(L,__data);for(const x of g);})()`,scope,{timeout:20000,filename:p.id})}
   catch(e){problems.push(`${p.id}: the layout check cannot run this art script (${String(e.message).split('\n')[0]})`)}
   for(const w of JSON.parse(vm.runInContext('JSON.stringify(__wrong.splice(0))',scope)))problems.push(`${p.id}: ${w}`);
   vm.runInContext(`for(let i=${from};i<__notes.length;i++)__notes[i].source=${JSON.stringify(p.id)}`,scope);
  }
  notes=JSON.parse(vm.runInContext('JSON.stringify(__notes)',scope));
  return{id:f.id,name:meta.name||f.id,level:meta.level??0,below:meta.below,weather:meta.sky?.weather||'',open:meta.sky!==false&&meta.sky!==undefined,indoors:meta.sky?.indoors||[],w,h,notes};
 });
 /* how much larger a piece is drawn with these options than without: a bench for two, a pew for four */
 const grow=(id,o)=>{scope.__ask={id,o};try{return JSON.parse(vm.runInContext('(()=>{const b=REUSE.kinds[__ask.id]?.box;if(typeof b!=="function")return"[0,0]";const p=__ask.o,d=__ask.o.__plain||{},q=v=>b(v).slice(-2),A=q({...d,...p}),B=q(d);return JSON.stringify([A[0]-B[0],A[1]-B[1]])})()',scope)).map(v=>Number.isFinite(v)?v:0)}catch{return[0,0]}};
 return{grow,floors,rooms:adventure.logic.map(r=>r.room),links:adventure.logic.flatMap(r=>Object.values(r.links)),problems};
}
/* the waterfalls painted into each floor: [x, y, w, h, angle], the middle and size on the floor. The runtime moves their water, and the river follows them */
export function waterfalls(site,size){
 return new Map(site.floors.map(f=>[f.id,f.notes.filter(n=>n.kind==='prop'&&n.name==='waterfall').map(({m,x,y,o})=>{
  const k=Math.hypot(m[0],m[1])*(o.scale||1);return[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5],(o.w||size[0])*k,(o.h||size[1])*k,Math.atan2(m[1],m[0])+(o.rot||0)].map(v=>Math.round(v*1000)/1000)})]));
}
/* the squares of each floor in which a painted tree has its crown: [x, y, w, h, 1 if an object of the map stands under one]. names: the assets that are trees */
export function crownCells(site,names,sizes,objects){
 const S=480;return new Map(site.floors.map(f=>{
  const trees=f.notes.filter(n=>n.kind==='prop'&&names.has(n.name)).map(({name,m,x,y,o})=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5],Math.max(...sizes.get(name),2.2*(o.r||0),o.w||0,o.h||0)*.62*(o.scale||1)*Math.hypot(m[0],m[1])]);
  const near=(objects.get(f.id)||[]).flatMap(([x,y,r])=>trees.filter(t=>Math.hypot(t[0]-x,t[1]-y)<t[2]*.85+r).map(()=>[x,y,r])),cells=[];
  const meets=([x,y,r],X,Y)=>x+r>X&&x-r<X+S&&y+r>Y&&y-r<Y+S;
  for(let y=0;y<f.h;y+=S)for(let x=0;x<f.w;x+=S)if(trees.some(t=>meets(t,x,y)))cells.push([x,y,Math.min(S,f.w-x),Math.min(S,f.h-y),near.some(o=>meets(o,x,y))?1:0]);
  return[f.id,cells];
 }));
}
/* the engine files a painter can need: light, sight and sky for constants, and the library */
const artLike=(s,all)=>{const i=all.indexOf(s);return i>3&&!/^\s*const CANONICAL_SPELLS/.test(s)&&!/function (?:loadRoom|drawSpells|drawDM|sceneLevel|mapNotes|tripTools|exportSave|tileLevel|releaseDecodedImage|hasPreparedArtwork)\b/.test(s)&&!/TRIP_TOOLS\s*=/.test(s)};
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const s=readSite(path.resolve(process.argv[2]||'.'));if(!s){console.log('An old single-file dungeon: nothing to read');process.exit(0)}
 for(const f of s.floors){console.log(`\n${f.id} ${f.w} x ${f.h}`);const c={};for(const n of f.notes)(c[n.kind+' '+n.name]??=[]).push(`(${n.x??''}${n.y!==undefined?', '+n.y:''})`);for(const[k,v]of Object.entries(c))console.log(' ',v.length,k,v.slice(0,6).join(' ').replaceAll('()',''))}
 for(const p of s.problems)console.log('PROBLEM '+p);
}
