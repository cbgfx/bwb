// Makes a whole dungeon from a short plan: it lays out the rooms, digs the passages between them, hangs doors, hides secret panels and traps, joins the levels
// with stairs and chasms, and furnishes every room by what it is for.
//   node dungeon.mjs <dungeon-folder> [--force]
// The plan is <dungeon-folder>/dungeon.json; write it from the brief. scripts/fixtures/old-crypt/dungeon.json shows the form; never keep its rooms. Sizes are squares of 5 ft.
//   title, subtitle, culture, geography, context, exceptions   as in adventure.json (exceptions: [[asset, why]])
//   seed        another seed lays the same rooms out differently
//   entrance    the room where the party comes in, down a stair from outside
//   outside     {name, side, door, weather, start, trees}: the way in is a hole in a hillside instead, with open land, trees and a road before it. For a first level of
//               cave or mine. side: north, east, south or west. weather: "snow" lays snow. door: "door", "stone" or "iron", when the entrance is a "cut" room
//   levels      from the top down: {id, name, kind, tone, rooms, ways}
//     kind      "halls" of dressed stone, "sewer" with a channel in its passages, "cave" of natural rock, "mine": a cave with timbers and rails
//     tone      halls: grey, sand, green or dark. cave: grey, ochre or dark. stone: the tone of the "cut" rooms in a cave or mine, as for halls
//     lit       caves and mines: lanterns burn along the passages
//     ore       mines: silver, gold, copper, iron or mithral. It shows in the rock, in heaps and at the end of every heading
//     rooms     {id, name, is, size: [w, h], at: [column, row], shape, cut, add, without, trap, over, gallery}
//               cut: true, in a cave or mine: a room of dressed stone with straight walls, torches and doors, dug into the rock (a dwarven hall, a guard post, a tomb)
//               is: a kind of library/dungeon-rooms.json. at: only to pin a room. shape: "cross" or "L", in halls and sewers. Without a size a room grows with its ways and stairs
//               In a cave a "lair" is a den of beasts; people sleep in "quarters" (a chieftain, say) or a "camp"
//               add: more furniture, as that file writes it: {"wall": [...], "middle": [...], "scatter": [...]}. without: assets to leave out
//               trap: "pit", "spikes", "darts", "rune" or "rockfall" somewhere in the room
//               over: the id of a room on the next level. The floor is open there, and one looks down into it
//               gallery: the id of a room on the next level. This room is a walk with a railing round the upper part of that one, in halls or "cut", and takes its size
//     ways      [from, to, how, trap]   how: "door", "stone", "iron", "secret" or "open" in halls and sewers, with "beside" the rooms lie wall to wall.
//               Caves and mines: nothing, or "rubble" (blocked until it is cleared). A "cut" room there takes doors as well; a "secret" way starts at one. trap: one in the passage.
//               In a mine one track runs through all bare caves, and headings wander on into the rock from every "dig", with ore at the end. No track enters a "cut" room
//               Several words may stand together: "secret beside". The passage belongs to the first room: it is seen as soon as that room is
//   stairs      [[room, room]]        from a room to one on the next level
// It writes an ordinary map that can be changed by hand. After that it will not write over your changes: change the files, or give --force to lose them.
import fs from 'node:fs';import path from 'node:path';import{fileURLToPath,pathToFileURL}from'node:url';
import{findLayout,sizeOf,depth,turned,round,FLAT}from'./check-layout.mjs';import{furnish,n1,n3}from'./furnish.mjs';import{writePlanned}from'./tower.mjs';import{misfit,resolveIdentity}from'./identity.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url)),LIB=path.join(HERE,'../library'),read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')),q=JSON.stringify,R=Math.round,PI=Math.PI;
const U=60,G=170,HOLLOW={halls:false,sewer:false,cave:true,mine:true},SIDE=[[0,-1],[1,0],[0,1],[-1,0]];   // north, east, south, west
const TONES={halls:{grey:[[118,112,108],[106,102,98],[126,120,116]],sand:[[150,132,104],[138,120,94],[160,142,114]],green:[[98,110,98],[88,100,90],[108,118,104]],dark:[[92,88,98],[82,78,90],[100,96,106]]},
 walls:{grey:[[118,120,130],[106,108,120],[130,130,138],[98,102,114]],sand:[[156,140,114],[144,128,104],[166,150,124]],green:[[104,118,108],[94,108,100],[116,128,116]],dark:[[96,94,108],[86,84,98],[106,104,118]]},
 cave:{grey:[[98,94,92],null],ochre:[[122,98,70],null],dark:[[74,72,82],null]}};
const MOTTLE={grey:[[122,118,112,.2],[70,68,70,.26],[110,112,100,.18],[84,86,88,.2]],ochre:[[146,118,82,.22],[88,68,50,.26],[130,112,80,.18],[104,88,58,.2]],dark:[[98,94,108,.2],[50,48,58,.28],[84,86,92,.18],[64,68,76,.2]]};
/* a plan that is a sample under another title. The sample shows how a plan is written; the place itself comes from the brief */
export function copied(M){const names=m=>new Set((m.levels||[]).flatMap(l=>l.rooms||[]).map(r=>(r.is||'empty')+' '+String(r.name||r.id).toLowerCase())),mine=names(M),dir=path.join(HERE,'fixtures');
 for(const f of fs.readdirSync(dir)){const p=path.join(dir,f,'dungeon.json');if(!fs.existsSync(p))continue;const n=[...names(read(p))].filter(v=>mine.has(v)).length;if(n>3&&n>=mine.size*.5)return`${n} of ${mine.size} rooms are those of the sample ${f}. Make the plan from what was asked for: its rooms, their names and sizes, and what joins them`}return null}
/* pieces the library gives to one people, and that any dungeon may hold */
const COMMON=[['stoneDoor','a slab before a tomb or a vault is anybody\'s work'],['pressureTank','whoever built the drains needed pumps'],['orePile','every mine has its ore'],['mineCart','every mine has its carts']];
/* bare rock, or stone somebody cut */
const wildIn=(kind,r)=>HOLLOW[kind]&&!r.cut;
const ORES=['silver','gold','copper','iron','mithral'];
const LEAF=/door|stone|iron|secret/,SIDES=['north','east','south','west'];
const LOOP_HINT='A dungeon with one way through leaves the players no choice: add a way between two rooms that are not joined yet';

/* ---- the plan, checked before anything is laid out ---- */
export function checkPlan(M,kinds){
 const bad=s=>{throw Error('dungeon.json: '+s)},all=new Map(),notes=[];
 if(!M.title)bad('give it a title');if(!M.levels?.length)bad('it has no levels');
 M.levels.forEach((l,z)=>{
  if(!/^[a-z][\w-]*$/i.test(l.id||''))bad('every level needs an id of letters');if(!(l.kind in HOLLOW))bad(`${l.id}: kind is halls, sewer, cave or mine, not ${l.kind}`);
  const tones=HOLLOW[l.kind]?TONES.cave:TONES.halls;if(l.tone&&!tones[l.tone])bad(`${l.id}: tone is ${Object.keys(tones).join(', ')}, not ${l.tone}`);
  if(l.ore&&!ORES.includes(l.ore))bad(`${l.id}: ore is ${ORES.join(', ')}, not ${l.ore}`);
  if(!l.rooms?.length)bad(l.id+' has no rooms');
  for(const r of l.rooms){if(!/^[a-z][\w-]*$/i.test(r.id||''))bad(`${l.id}: every room needs an id of letters`);if(all.has(r.id))bad('two rooms are called '+r.id);const k=kinds[r.is||'empty'];
   if(!k||typeof k==='string')bad(`${r.id}: there is no kind of room called ${r.is}. There are ${Object.keys(kinds).filter(k=>k!=='about').join(', ')}`);
   const size=(r.size||k.size).map(Number);if(size.some(v=>!(v>=3&&v<=30)))bad(`${r.id}: a side is 3 to 30 squares`);if(r.shape&&!['cross','L'].includes(r.shape))bad(`${r.id}: shape is cross or L`);all.set(r.id,{...r,kind:k,z,w:size[0],h:size[1]})}
  if(l.stone&&!TONES.halls[l.stone])bad(`${l.id}: stone is ${Object.keys(TONES.halls).join(', ')}, not ${l.stone}`);
  for(const r of l.rooms)if(r.cut&&(!HOLLOW[l.kind]||r.shape))bad(`${r.id}: "cut" is for a plain square room in a cave or mine`);
  const pairs=new Set();for(const w of l.ways||[]){const[a,b,how='']=w,pair=[a,b].sort().join();if(pairs.has(pair))bad(`${l.id}: ${a} and ${b} are already joined; one way is enough`);pairs.add(pair);for(const v of[a,b])if(all.get(v)?.z!==z)bad(`${l.id}: the way ${a} to ${b} names ${v}, which is no room of this level`);if(a===b)bad(`${l.id}: ${a} leads to itself`);
   for(const h of how.split(' ').filter(Boolean))if(!['door','open','stone','iron','secret','beside','rubble'].includes(h))bad(`${l.id}: a way is door, open, stone, iron, secret, beside or rubble, not ${h}`);
   if(HOLLOW[l.kind]){const A=all.get(a).cut,B=all.get(b).cut;
    if(LEAF.test(how)&&!A&&!B||/beside/.test(how)&&!(A&&B))bad(`${l.id}: ${a} to ${b}: natural rock holds no doors. Use "open", or "rubble" for a way that has to be cleared or found; or make a room of dressed stone with "cut": true`);
    if(/secret/.test(how)&&!A)bad(`${l.id}: ${a} to ${b}: a secret door hides in a wall of dressed stone. Name the "cut" room it starts from first`)}
   if(!HOLLOW[l.kind]&&/rubble/.test(how))bad(`${l.id}: ${a} to ${b}: "rubble" is for caves; use "secret"`)}
 });
 for(const[a,b]of M.stairs||[]){if(!all.has(a)||!all.has(b))bad(`the stairs ${a} to ${b} name a room that is not there`);if(all.get(b).z!==all.get(a).z+1)bad(`the stairs ${a} to ${b} have to lead to the next level down`)}
 for(const r of all.values())if(r.gallery){const u=all.get(r.gallery);if(r.over)bad(`${r.id}: over or gallery, not both`);if(!u||u.z!==r.z+1)bad(`${r.id}: gallery names a room on the next level down, not ${r.gallery}`);
  for(const v of[r,u])if(wildIn(M.levels[v.z].kind,v)||v.shape)bad(`${v.id}: a gallery goes round a square room of dressed stone. Say "cut": true in a cave or mine, and no shape`);
  // the walk lies on the walls of the room below: both are the same size
  r.w=u.w=Math.max(r.w,u.w,10);r.h=u.h=Math.max(r.h,u.h,9);r.size=u.size=[r.w,r.h];r.over=r.gallery}
 for(const r of all.values())if(r.over){const u=all.get(r.over);if(!u||u.z!==r.z+1)bad(`${r.id}: over names a room on the next level down, not ${r.over}`)}
 if(!all.has(M.entrance))bad('entrance names the room where the party comes in');
 if(M.outside){const o=M.outside,e=all.get(M.entrance);if(!HOLLOW[M.levels[0].kind]||e.z)bad('outside is the hillside before a first level of cave or mine, with the entrance on it. Rooms of dressed stone in there are "cut": true');
  if(all.has('outside'))bad('"outside" is the name of the land before the entrance; call the room something else');if(o.side&&!SIDES.includes(o.side))bad(`outside: side is ${SIDES.join(', ')}, not ${o.side}`);
  if(o.door&&(!['door','stone','iron'].includes(o.door)||!e.cut))bad('outside: door is door, stone or iron, and needs an entrance that is "cut"')}
 // a room where many ways meet needs the walls for them
 for(const r of all.values())if(!r.size){const n=M.levels[r.z].ways?.filter(w=>w[0]===r.id||w[1]===r.id).length||0;const wide=M.levels[r.z].kind==='sewer',more=n-(wide?2:3);if(wide){r.w=Math.max(r.w,7);r.h=Math.max(r.h,6)}if(more>0){r.w+=more*2;r.h+=more}}
 // a large room gets its centrepiece, and only a ruin lies in pieces
 for(const r of all.values()){const{large,ruined,...k}=r.kind;r.kind={...k,...(large&&r.w*r.h>=96?large:{})};if(ruined&&[M.context].flat().includes('ruined'))r.kind.scatter=[...r.kind.scatter||[],...ruined]}
 // everything has to be reachable, and not on one string
 const near=new Map([...all.keys()].map(k=>[k,new Set()])),join=(a,b)=>{near.get(a).add(b);near.get(b).add(a)};let open=0;
 for(const l of M.levels)for(const[a,b]of l.ways||[]){join(a,b);open++}for(const[a,b]of M.stairs||[]){join(a,b);open++}
 const got=new Set([M.entrance]),go=[M.entrance];while(go.length)for(const n of near.get(go.pop()))if(!got.has(n)){got.add(n);go.push(n)}
 const lost=[...all.keys()].filter(k=>!got.has(k));if(lost.length)bad(`nobody can reach ${lost.join(', ')}: give a way or stairs`);
 if(all.size>5&&open<all.size)notes.push(LOOP_HINT);
 return{all,notes};
}

/* ---- laying out one level on a grid of squares ----
   A room holds whole squares. The square between two spaces is wall: its masonry stands in the middle of it. */
function maskOf(r,rough,rnd){
 // a corner that holds a stair stays
 // a cave is an uneven bay in the rock, no rounded box; a large one keeps a pillar of rock standing beside its middle
 const wave=[rnd(),rnd(),rnd()].map(v=>v*2*PI),edge=a=>.98+.13*Math.sin(2*a+wave[0])+.11*Math.sin(3*a+wave[1])+.07*Math.sin(5*a+wave[2]),large=rough&&r.w>=9&&r.h>=7;
 const{w,h}=r,c=new Set(),stair=(west,north)=>(r.keep||[]).some(([a,b])=>a<w/3===west&&b<h/3===north),put=(x,y)=>c.add(x+','+y);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(rough){const u=(x+.5-w/2)/(w/2),v=(y+.5-h/2)/(h/2);const held=(r.keep||[]).some(([a,b,m,n])=>x>=a-1&&x<=a+m&&y>=b-1&&y<=b+n||
    // from a stair in the corner the floor runs on to the middle
    Math.abs((x+.5-a-m/2)*(h/2-b-n/2)-(y+.5-b-n/2)*(w/2-a-m/2))/Math.hypot(w/2-a-m/2,h/2-b-n/2)<1.3&&(x+.5-w/2)*(a+m/2-w/2)>=0&&(y+.5-h/2)*(b+n/2-h/2)>=0);
   if((large?Math.hypot(u,v)>edge(Math.atan2(v,u)):Math.abs(u)**2.6+Math.abs(v)**2.6>1.04+(rnd()-.5)*.34)&&!held)continue}
  else if(r.shape==='cross'&&w>=7&&h>=7){const a=Math.floor(w/4),b=Math.floor(h/4);if((x<a||x>=w-a)&&(y<b||y>=h-b)&&!stair(x<a,y<b))continue}
  else if(r.shape==='L'&&w>=6&&h>=6&&x>=w-Math.floor(w/2.4)&&y<Math.floor(h/2.4)&&!stair(false,true))continue;
  put(x,y)}
 if(large&&w>=10&&!r.kind?.pool&&!r.kind?.middle&&!r.over&&!r.gallery&&!r.add?.middle){const left=rnd()<.5,x=R(w*(left?.27:.65)),y=R(h*(rnd()<.5?.3:.58)),ring=[];for(let j=-2;j<4;j++)for(let i=-2;i<4;i++)ring.push([x+i,y+j]);
  if(ring.every(([i,j])=>c.has(i+','+j))&&!(r.keep||[]).some(([a,b,m,n])=>x+4>a&&x-2<a+m&&y+4>b&&y-2<b+n))for(const[i,j]of[[0,0],[1,0],[0,1],[1,1]])c.delete((x+i)+','+(y+j))}
 if(rough){   // no crumbs: only what hangs together with the middle
  const s=[[w>>1,h>>1]],ok=new Set();while(s.length){const[x,y]=s.pop(),k=x+','+y;if(ok.has(k)||!c.has(k))continue;ok.add(k);for(const[i,j]of SIDE)s.push([x+i,y+j])}return ok}
 return c}

function layLevel(L,pins,rnd,why,loose=0){
 const rough=HOLLOW[L.kind],rooms=new Map(),cell=new Int16Array(G*G),near=new Uint8Array(G*G),ways=[],I=(x,y)=>y*G+x,pick=l=>l[rnd()*l.length|0];
 const seal=(x,y)=>{for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)near[I(x+i,y+j)]=1};
 const wild=r=>rough&&!r.cut,place=(r,x,y)=>{r.mask??=maskOf(r,wild(r),rnd);r.x=x;r.y=y;r.n=rooms.size+1;rooms.set(r.id,r);for(const k of r.mask){const[i,j]=k.split(',').map(Number);cell[I(x+i,y+j)]=r.n;seal(x+i,y+j)}};
 const free=(r,x,y,gap)=>{if(x<4||y<4||x+r.w>G-4||y+r.h>G-4)return false;for(const o of rooms.values())if(x<o.x+o.w+gap&&x+r.w+gap>o.x&&y<o.y+o.h+gap&&y+r.h+gap>o.y)return false;return true};
 const list=L.rooms.map(r=>({...r,mask:null})),byId=new Map(list.map(r=>[r.id,r])),links=(L.ways||[]).map(([a,b,how='',trap])=>({a,b,how:how.split(' ').filter(Boolean),trap}));
 // a door hangs in dressed stone: the way starts at the bare rock
 if(rough)for(const l of links)if(byId.get(l.a).cut&&!byId.get(l.b).cut&&!l.how.includes('secret'))[l.a,l.b]=[l.b,l.a];
 for(const r of list){const p=pins.get(r.id)||r.at&&r.at.map(v=>v+20);if(p){if(!free(r,...p,2)){why.push(`${r.id} has no room at the place it is pinned to`);return null}place(r,...p)}}
 if(!rooms.size)place(list[0],G/2-(list[0].w>>1),G/2-(list[0].h>>1));
 for(let left=list.filter(r=>!rooms.has(r.id));left.length;left=left.filter(r=>!rooms.has(r.id))){
  const r=left.find(r=>links.some(l=>l.a===r.id&&rooms.has(l.b)||l.b===r.id&&rooms.has(l.a)))||left[0],to=links.filter(l=>l.a===r.id&&rooms.has(l.b)||l.b===r.id&&rooms.has(l.a)).map(l=>({l,o:rooms.get(l.a===r.id?l.b:l.a)})),beside=to.find(t=>t.l.how.includes('beside'));
  let best=null;for(let k=0;k<90;k++){
   const o=(beside||pick(to.length?to:[...rooms.values()].map(o=>({o})))).o,s=rnd()*4|0,gap=beside?1:(L.kind==='mine'?5:4)+(rnd()*(rnd()*5+loose+(L.kind==='mine'?2:0))|0),slide=(a,b)=>beside?R((a-b)/2+(rnd()-.5)*Math.max(0,Math.min(a,b)-4)):R((a-b)/2+(rnd()-.5)*(a+b)*.8);
   const[x,y]=s===0?[o.x+slide(o.w,r.w),o.y-r.h-gap]:s===2?[o.x+slide(o.w,r.w),o.y+o.h+gap]:s===1?[o.x+o.w+gap,o.y+slide(o.h,r.h)]:[o.x-r.w-gap,o.y+slide(o.h,r.h)];
   const others=[...rooms.values()].filter(v=>v!==o);if(!free(r,x,y,beside?1:4)||beside&&others.some(v=>x<v.x+v.w+4&&x+r.w+4>v.x&&y<v.y+v.h+4&&y+r.h+4>v.y))continue;
   const xs=[...rooms.values(),{x,y,w:r.w,h:r.h}],W=Math.max(...xs.map(v=>v.x+v.w))-Math.min(...xs.map(v=>v.x)),H=Math.max(...xs.map(v=>v.y+v.h))-Math.min(...xs.map(v=>v.y));
   const far=to.reduce((n,{o})=>n+Math.max(0,Math.max(o.x-x-r.w,x-o.x-o.w))+Math.max(0,Math.max(o.y-y-r.h,y-o.y-o.h)),0),cost=far*3+W+H+Math.abs(W-H*1.5)*.6+rnd()*9;if(!best||cost<best.cost)best={cost,x,y}}
  if(!best){why.push('no room for '+r.id);return null}place(r,best.x,best.y)}
 /* passages. An opening is a strip of squares along the side of a room, away from its corners and from its stairs */
 // rock is softer here and harder there: a tunnel follows it, and does not run by the ruler
 const soft=[0,1,2,3].map(()=>rnd()*2*PI),hard=(x,y)=>rough?R(2.2+1.6*Math.sin(x*.55+soft[0])*Math.cos(y*.47+soft[1])+1.4*Math.sin(x*.23-y*.31+soft[2])):0;
 const width=l=>L.kind==='sewer'?3:l.how.includes('secret')&&!rough?1:2;
 const openings=(r,w)=>{const out=[],own=(x,y)=>x>=0&&y>=0&&x<G&&y<G&&cell[I(x,y)]===r.n,kept=(x,y)=>(r.keep||[]).some(([a,b,m,n])=>x>=r.x+a-0&&x<r.x+a+m&&y>=r.y+b&&y<r.y+b+n);
  SIDE.forEach(([dx,dy],s)=>{const flat=dx===0,n=flat?r.w:r.h,m=flat?r.h:r.w;for(let k=0;k+w<=n;k++)for(let d=0;d<m;d++){
   // the outermost squares of the room on this line, and rock before them
   const at=(i,e)=>flat?[r.x+k+i,s===0?r.y+d-e:r.y+r.h-1-d+e]:[s===3?r.x+d-e:r.x+r.w-1-d+e,r.y+k+i],span=[],bare=wild(r);for(let i=bare?0:-1;i<(bare?w:w+1);i++)span.push(i);
   if(!span.every(i=>own(...at(i,0)))){continue}
   const strip=Array.from({length:w},(_,i)=>at(i,1));if(strip.every(([x,y])=>!cell[I(x,y)])&&!strip.some((_,i)=>[0,1,2].some(e=>kept(...at(i,-e)))))out.push({s,strip,inner:at(0,0),dir:[dx,dy]});break}});return out};
 const body=(o,w)=>{const[dx,dy]=o.dir,[x,y]=o.strip[0];return[dx<0?x-w:dx>0?x+1:x,dy<0?y-w:dy>0?y+1:y]};   // the upper left square of the first piece of passage behind an opening
 const order=[...links.keys()].sort((i,j)=>links[j].how.includes('beside')-links[i].how.includes('beside'));
 for(const i of order){const l=links[i],a=rooms.get(l.a),b=rooms.get(l.b),w=width(l),clear=(x,y)=>x>2&&y>2&&x+w<G-2&&y+w<G-2&&(()=>{for(let j=0;j<w;j++)for(let k=0;k<w;k++)if(near[I(x+k,y+j)])return false;return true})();
  // no two openings in the same place, and none that touch
  const usable=(o,r)=>o.strip.every(([x,y])=>{for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){const v=cell[I(x+k,y+j)];if(v&&v!==r.n&&!(l.how.includes('beside')&&(v===a.n||v===b.n)))return false;if(v===r.n&&ways.some(g=>g.used.has(I(x+k,y+j))))return false}return true});
  if(l.how.includes('beside')){const w2=2,A=openings(a,w2).filter(o=>usable(o,a)),B=openings(b,w2),hit=A.filter(o=>B.some(p=>p.strip.map(String).sort().join()===o.strip.map(String).sort().join()));
   if(!hit.length){why.push(`${l.a} and ${l.b} do not lie wall to wall`);return null}const o=hit[hit.length>>1];ways.push({...l,i,w:w2,cells:[],doors:[{strip:o.strip,dir:o.dir,end:'b'}],line:[],used:new Set(o.strip.map(([x,y])=>I(x,y)))});for(const[x,y]of o.strip){cell[I(x,y)]=-1;seal(x,y)}continue}
  const start=new Map(),goal=new Map();for(const o of openings(a,w))if(usable(o,a)){const p=body(o,w);if(clear(...p))start.set(I(...p),o)}for(const o of openings(b,w))if(usable(o,b)){const p=body(o,w);if(clear(...p))goal.set(I(...p),o)}
  if(!start.size||!goal.size){why.push(`no side of ${start.size?l.b:l.a} is free for the way ${l.a} to ${l.b}`);return null}
  // the shortest way with few corners. state: square and direction
  const cost=new Map(),from=new Map(),heap=[[]],push=(c,s,p)=>{if(c>=(cost.get(s)??1e9))return;cost.set(s,c);from.set(s,p);(heap[c]??=[]).push(s)};
  for(const[p,o]of start)push((Math.abs(o.strip[0][0]-(a.x+a.w/2))+Math.abs(o.strip[0][1]-(a.y+a.h/2)))/3|0,p*4+o.s,null);
  let end=null;for(let c=0;c<heap.length&&end===null;c++)for(const s of heap[c]||[]){if(cost.get(s)!==c)continue;const p=s>>2,d=s&3,x=p%G,y=(p/G)|0;if(goal.has(p)&&(goal.get(p).s+2)%4===d||goal.has(p)&&c>400){end=s;break}
   for(let e=0;e<4;e++){if((e+2)%4===d)continue;const X=x+SIDE[e][0],Y=y+SIDE[e][1];if(clear(X,Y))push(c+1+hard(X,Y)+(e!==d?rough?1:4:0),I(X,Y)*4+e,s)}}
  if(end===null){why.push(`no way through from ${l.a} to ${l.b}`);return null}
  const line=[];for(let s=end;s!==null;s=from.get(s))line.unshift([(s>>2)%G,((s>>2)/G)|0]);
  const A=start.get(I(...line[0])),B=goal.get(I(...line.at(-1))),set=new Set();for(const[x,y]of line)for(let j=0;j<w;j++)for(let k=0;k<w;k++)set.add(I(x+k,y+j));
  const secret=l.how.includes('secret'),owner=secret?b.n:a.n,g={...l,i,w,doors:[],line:line.map(([x,y])=>[x+w/2,y+w/2]),used:new Set([...A.strip,...B.strip].map(([x,y])=>I(x,y)))};
  // the passage and its open end belong to the room it is seen from; the other end is the door
  const wide=rough?!LEAF.test(l.how.join(' ')):l.how.includes('open');for(const[x,y]of(secret?B:A).strip)set.add(I(x,y));const door=secret?A:B;if(wide)for(const[x,y]of door.strip)set.add(I(x,y));
  g.doors.push({strip:door.strip,dir:door.dir,end:secret?'a':'b'});g.ends=[A,B];g.cells=[...set].map(p=>[p%G,(p/G)|0]);for(const[x,y]of g.cells){cell[I(x,y)]=owner;seal(x,y)}for(const[x,y]of door.strip){if(!wide)cell[I(x,y)]=-1;seal(x,y)}g.owner=owner;g.wide=wide;ways.push(g)}
 /* the open land before the way in: a straight passage from the entrance to beyond everything else */
 let land=null;if(L.outside){const r=rooms.get(L.entrance),o=L.outside,b=[G,G,0,0];for(let p=0;p<G*G;p++)if(cell[p]){const x=p%G,y=(p/G)|0;b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x+1);b[3]=Math.max(b[3],y+1)}
  for(const s of o.side?[SIDES.indexOf(o.side)]:[3,1,2,0]){let best=null;for(const m of openings(r,2)){if(m.s!==s)continue;const[dx,dy]=m.dir,line=[];let[x,y]=body(m,2),ok=true;
    const beyond=()=>s===3?x<b[0]-3:s===1?x>b[2]+1:s===0?y<b[1]-3:y>b[3]+1;for(;;x+=dx,y+=dy){if(beyond()&&line.length>2)break;if(x<14||y<14||x>G-16||y>G-16||[0,1].some(j=>[0,1].some(k=>near[I(x+k,y+j)]))){ok=false;break}line.push([x,y])}
    const off=Math.abs((s%2?m.strip[0][1]+1-(r.y+r.h/2):m.strip[0][0]+1-(r.x+r.w/2)));if(ok&&(!best||off<best.off))best={off,m,line}}
   if(best){land={side:s,...best};break}}
  if(!land){why.push(`the way from ${L.entrance} out to the hillside is built over`);return null}
  const{m,line}=land,n=rooms.size+1,set=new Set();for(const[x,y]of line)for(const[i,j]of[[0,0],[1,0],[0,1],[1,1]])set.add(I(x+i,y+j));const leafed=!!o.door;if(!leafed)for(const[x,y]of m.strip)set.add(I(x,y));
  rooms.set('outside',{...o.room,x:0,y:0,w:1,h:1,n,mask:new Set()});for(const p of set)cell[p]=n;if(leafed)for(const[x,y]of m.strip)cell[I(x,y)]=-1;for(const p of set)seal(p%G,(p/G)|0);
  // the last square of the passage lies on the edge of the open land
  const[ex,ey]=line.at(-1),mouth={strip:s2(ex,ey,land.side),dir:m.dir.map(v=>-v)};land.edge=land.side===3?ex:land.side===1?ex+2:land.side===0?ey:ey+2;
  ways.push({a:'outside',b:L.entrance,how:o.door?[o.door]:[],i:-1,w:2,cells:[...set].map(p=>[p%G,(p/G)|0]),doors:[{strip:m.strip,dir:m.dir,end:'b'}],line:line.map(([x,y])=>[x+1,y+1]).reverse(),ends:[mouth,m],used:new Set(),owner:n,wide:!leafed})}
 /* a mine is mostly tunnels: from every digging two or three headings wander on into the rock, from the other caves one, but none from a drowned one */
 const heads=[];if(L.kind==='mine')for(const r of[...rooms.values()].filter(r=>r.id!=='outside'&&!r.cut&&!r.kind.pool).sort((a,b)=>(b.is==='dig')-(a.is==='dig'))){let made=0;const list=openings(r,2).map(o=>({o,k:rnd()})).sort((a,b)=>a.k-b.k),most=r.is==='dig'?3:1;for(const{o}of list){if(made>=most)break;const sq=o.strip.map(([x,y])=>I(x,y));
   if(o.strip.some(([x,y])=>{for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){const v=cell[I(x+k,y+j)];if(v&&v!==r.n||v===r.n&&(ways.some(g=>g.used.has(I(x+k,y+j)))||heads.some(h=>h.used.has(I(x+k,y+j)))))return true}return false}))continue;
   let[x,y]=body(o,2),dir=o.dir,run=0;const line=[],want=7+(rnd()*8|0),fits=(x,y)=>(!land||(land.side===3?x>land.edge+3:land.side===1?x<land.edge-5:land.side===0?y>land.edge+3:y<land.edge-5))&&x>3&&y>3&&x<G-6&&y<G-6&&![0,1].some(j=>[0,1].some(k=>near[I(x+k,y+j)]));
   // it bends to one side and back again, never round upon itself
   while(line.length<want&&fits(x,y)){line.push([x,y]);run++;if(run>2&&rnd()<.4&&line.length<want-2){const aside=dir===o.dir?(rnd()<.5?[dir[1],dir[0]]:[-dir[1],-dir[0]]):o.dir;if([1,2,3].every(k=>fits(x+aside[0]*k,y+aside[1]*k))){dir=aside;run=0}}x+=dir[0];y+=dir[1]}
   if(line.length<4)continue;const[p,v]=line.slice(-2),end=[v[0]-p[0],v[1]-p[1]],set=new Set(sq);for(const[i,j]of line)for(const[k,l]of[[0,0],[1,0],[0,1],[1,1]])set.add(I(i+k,j+l));for(const p of set){cell[p]=r.n;seal(p%G,(p/G)|0)}made++;heads.push({room:r.id,from:o.dir,dir:end,strip:o.strip,line:line.map(([x,y])=>[x+1,y+1]),cells:[...set].map(p=>[p%G,(p/G)|0]),used:new Set(sq)})}}
 return{rooms,ways,cell,rough,land,heads}}
/* the two squares at the far end of a passage, square to its way */
const s2=(x,y,side)=>side===3?[[x,y],[x,y+1]]:side===1?[[x+1,y],[x+1,y+1]]:side===0?[[x,y],[x+1,y]]:[[x,y+1],[x+1,y+1]];

/* ---- outlines ---- */
/* the middle lines of the masonry round every space, with gaps for the doors */
function wallRuns(cell,doors){
 const I=(x,y)=>y*G+x,fl=(x,y)=>cell[I(x,y)]>0,rock=(x,y)=>cell[I(x,y)]<=0,h=new Map(),v=new Map(),add=(m,k,a,b)=>{const l=m.get(k)||m.set(k,[]).get(k),t=l.at(-1);if(t&&t[1]===a)t[1]=b;else l.push([a,b])};
 for(let y=1;y<G-1;y++)for(let x=1;x<G-2;x++)if(rock(x,y)&&rock(x+1,y)&&(fl(x,y-1)||fl(x+1,y-1)||fl(x,y+1)||fl(x+1,y+1)))add(h,y,x,x+1);
 for(let x=1;x<G-1;x++)for(let y=1;y<G-2;y++)if(rock(x,y)&&rock(x,y+1)&&(fl(x-1,y)||fl(x-1,y+1)||fl(x+1,y)||fl(x+1,y+1)))add(v,x,y,y+1);
 const out=[];for(const[m,flat]of[[h,true],[v,false]])for(const[k,l]of m)for(const[a,b]of l){let runs=[[a*U+30,b*U+30]];const line=k*U+30;
  for(const d of doors)if((d.rot===0)===flat&&Math.abs((flat?d.y:d.x)-line)<2){const c=flat?d.x:d.y;runs=runs.flatMap(([s,e])=>c+48<=s||c-48>=e?[[s,e]]:[[s,c-48],[c+48,e]].filter(t=>t[1]-t[0]>1))}
  for(const[s,e]of runs)out.push(flat?[[s,line],[e,line]]:[[line,s],[line,e]])}
 return out}
/* the outline of natural rock round these squares: softened, uneven, clockwise. n: how rough */
export function rockOutline(has,box,salt,grow=.44){
 const K=4,[x0,y0,x1,y1]=box,W=(x1-x0+4)*K,H=(y1-y0+4)*K,f=new Float32Array(W*H),X=x0-2,Y=y0-2;for(let j=0;j<H;j++)for(let i=0;i<W;i++)f[j*W+i]=has(X+(i/K|0),Y+(j/K|0))?1:0;
 const blur=()=>{for(const[dx,dy]of[[1,0],[0,1]]){const g=f.slice();for(let j=2;j<H-2;j++)for(let i=2;i<W-2;i++){let s=0;for(let k=-2;k<=2;k++)s+=g[(j+k*dy)*W+i+k*dx];f[j*W+i]=s/5}}};blur();blur();
 const hash=(a,b)=>{let n=Math.imul(a*374761393+b*668265263+salt*69069,1274126177);n^=n>>>13;n=Math.imul(n,1103515245);return((n^n>>>16)>>>0)/4294967296},soft=t=>t*t*(3-2*t);
 const noise=(x,y)=>{const a=Math.floor(x),b=Math.floor(y),u=soft(x-a),v=soft(y-b);return(hash(a,b)*(1-u)+hash(a+1,b)*u)*(1-v)+(hash(a,b+1)*(1-u)+hash(a+1,b+1)*u)*v-.5};
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){const v=f[j*W+i];if(v>0&&v<1){const x=(X*K+i)/K,y=(Y*K+j)/K;f[j*W+i]=v+noise(x*.8,y*.8)*.26+noise(x*2.1+9,y*2.1)*.2}}
 // marching squares (mid measures an edge from the same end for both squares that share it): every crossing is joined to the next one with the floor on the right
 const P=(i,j)=>[(X+(i+.5)/K)*U,(Y+(j+.5)/K)*U],mid=(a,b,va,vb)=>{if(a[0]>b[0]||a[1]>b[1])[a,b,va,vb]=[b,a,vb,va];const t=Math.max(.02,Math.min(.98,(grow-va)/(vb-va)));return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]},next=new Map(),key=p=>p.map(v=>v.toFixed(2)).join();
 for(let j=0;j<H-1;j++)for(let i=0;i<W-1;i++){const v=[f[j*W+i],f[j*W+i+1],f[(j+1)*W+i+1],f[(j+1)*W+i]],p=[P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1)],on=v.map(a=>a>grow),enter=[],leave=[];
  for(let k=0;k<4;k++){const m=(k+1)%4;if(on[k]!==on[m])(on[k]?enter:leave).push(mid(p[k],p[m],v[k],v[m]))}
  // on -> off on the way round clockwise is where the outline comes in
  const D=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),cross=leave.length>1&&D(enter[0],leave[0])+D(enter[1],leave[1])>D(enter[0],leave[1])+D(enter[1],leave[0]);
  for(let k=0;k<enter.length;k++){const b=leave[cross?1-k:k];next.set(key(b),[b,enter[k]])}}
 const loops=[];while(next.size){let[k]=next.keys(),l=[];while(next.has(k)){const[a,b]=next.get(k);next.delete(k);l.push(a);k=key(b)}
  if(l.length>14){const thin=l.filter((_,i)=>i%2===0).map(p=>p.map(R));let area=0;thin.forEach((a,i)=>{const b=thin[(i+1)%thin.length];area+=a[0]*b[1]-b[0]*a[1]});loops.push({pts:thin,area:area/2})}}
 // pebbles left standing in the floor are not worth a wall
 return loops.filter(l=>Math.abs(l.area)>2600).sort((a,b)=>Math.abs(b.area)-Math.abs(a.area))}
/* squares as few rectangles, in units */
const rects=(cells,grow=9)=>{const has=new Set(cells.map(String)),out=[];for(const[x,y]of[...cells].sort((a,b)=>a[1]-b[1]||a[0]-b[0])){if(!has.has(x+','+y))continue;let w=1,h=1;while(has.has((x+w)+','+y))w++;for(;;h++){let ok=true;for(let i=0;i<w;i++)if(!has.has((x+i)+','+(y+h)))ok=false;if(!ok)break}for(let j=0;j<h;j++)for(let i=0;i<w;i++)has.delete((x+i)+','+(y+j));out.push([x*U-grow,y*U-grow,w*U+2*grow,h*U+2*grow])}return out};

/* a band round a line of right angles, w to either side and w past its ends */
const ribbon=(p,w)=>{const dir=i=>[Math.sign(p[i+1][0]-p[i][0]),Math.sign(p[i+1][1]-p[i][1])],n=p.length-1,side=s=>p.map(([x,y],i)=>{const a=dir(Math.max(0,i-1)),b=dir(Math.min(n-1,i));if(i===0)return[x-b[0]*w-b[1]*w*s,y-b[1]*w+b[0]*w*s];if(i===n)return[x+a[0]*w-a[1]*w*s,y+a[1]*w+a[0]*w*s];return[x-(a[1]+b[1])*w*s,y+(a[0]+b[0])*w*s]});return[...side(1),...side(-1).reverse()].map(v=>v.map(R))};

/* ---- furniture ----
   Every piece is tried where it could stand and kept clear of doors, stairs, holes and the other pieces; what does not fit is left out. */
/* how far two pieces stand apart; below 0 they stand in each other */
const apart=(a,b)=>{let most=-1e9;for(const p of[a,b])for(let i=0;i<p.length;i++){const[x,y]=p[i],[X,Y]=p[(i+1)%p.length],l=Math.hypot(X-x,Y-y)||1,s=o=>o.map(v=>(v[0]*(Y-y)-v[1]*(X-x))/l),A=s(a),B=s(b);most=Math.max(most,Math.min(...A)-Math.max(...B),Math.min(...B)-Math.max(...A))}return most};
const HEAP=/crate|barrel|sack|supplyCrate/i,FACE=[0,PI/2,PI,-PI/2];
function dress(r,{rock=[],own,zones,man,rnd,rough,used,problems}){
 const objects=[],placements=[],lamps=[],paint=[],taken=[],spec=r.kind,add=r.add||{},skip=new Set(r.without||[]),holds=(x,y)=>own.has(Math.floor(x/U)+','+Math.floor(y/U)),mid=[(r.x+r.w/2)*U,(r.y+r.h/2)*U];
 const inRoom=(p,pad)=>p.every((a,i)=>{const b=p[(i+1)%p.length];for(const t of[0,.25,.5,.75]){const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t;for(const[i,j]of pad?[[pad,0],[-pad,0],[0,pad],[0,-pad]]:[[0,0]])if(!holds(x+i,y+j))return false}return true});
 // in a cave: clear of the rock as it is really drawn, not only of its squares
 const stone=rock.flatMap(l=>l.map((a,i)=>[a,l[(i+1)%l.length]])).filter(([[x,y]])=>x>r.x*U-90&&x<(r.x+r.w)*U+90&&y>r.y*U-90&&y<(r.y+r.h)*U+90);
 const clear=(p,pad=4,cls='')=>!stone.some(s=>apart(p,s)<14)&&!zones.some(z=>apart(p,z)<-2)&&!taken.some(t=>apart(p,t.p)<((t.cls==='flat')!==(cls==='flat')?0:cls&&t.cls===cls?2:Math.max(pad,t.pad)));
 const size=(a,o)=>{const plain=Object.fromEntries(Object.entries(o).filter(([k])=>!/^(stools|lit)$/.test(k)));return sizeOf(a,plain)};
 const get=id=>{const a=man.get(id);if(!a)throw Error(`dungeon.json: ${r.id}: there is no asset ${id}. Ask find-asset.mjs`);if(!/prop$/.test(a.type)&&id!=='pillar')throw Error(`dungeon.json: ${r.id}: ${id} is no piece of furniture`);return a};
 const put=(id,x,y,rot,o={},pad=4)=>{const a=get(id),{stools,lit,...opt}=o,f=id==='pillar'?{list:'paint',item:`paintAssetPart(L,'pillar','body',${n1(x)},${n1(y)},${q(opt)});`}:furnish(a,x,y,rot,opt,()=>`${r.id}-${objects.length+1}`);used.add(id);
  if(stools){f.item.seats={n:stools,asset:'stool'};used.add('stool')}({objects,paint}[f.list]||placements).push(f.item);if(f.lamp)lamps.push(f.lamp);
  if(lit)lamps.push({x:n1(x),y:n1(y),flame:true,radius:340,color:[1,.56,.24],name:a.name+' fire'});if(o.glow&&/crystalCluster/.test(id))lamps.push({x:n1(x),y:n1(y),radius:250,power:.8,color:o.color==='amethyst'?[.7,.45,1]:[.4,.7,1]});if(id==='glowcaps')lamps.push({x:n1(x),y:n1(y),radius:220,power:.7,color:[.4,.95,.85]});
  const[w,h]=size(a,o),g=stools?64:0;taken.push({p:turned(x,y,w+g,h+g,rot),pad,cls:FLAT.test(id)&&!stools?'flat':HEAP.test(id)?'heap':'',id,at:[x,y]})};
 // where the walls of this room are: [side, first corner, length], leaving out the mouths of passages
 const spans=[];if(!rough)SIDE.forEach(([dx,dy],s)=>{const flat=dx===0,lines=new Map();for(const k of r.mask){const[i,j]=k.split(',').map(Number),x=r.x+i,y=r.y+j;if(own.has((x+dx)+','+(y+dy)))continue;const line=flat?y+(dy>0?1:0):x+(dx>0?1:0),at=flat?x:y;(lines.get(line)||lines.set(line,[]).get(line)).push(at)}
  for(const[line,l]of lines){l.sort((a,b)=>a-b);let from=l[0],to=l[0];for(const v of[...l.slice(1),1e9])if(v===to+1)to=v;else{spans.push({s,line:line*U,a:from*U,b:(to+1)*U});from=to=v}}});
 const onWall=(sp,t,d)=>{const[dx,dy]=SIDE[sp.s],flat=dx===0;return flat?[t,sp.line-dy*d]:[sp.line-dx*d,t]};
 // torches first: they are the light, and nothing that burns may stand under them
 if(!rough&&spec.torches!==false&&!skip.has('wallTorch')){const want=Math.max(2,Math.min(8,R((r.w+r.h)/4.5))),marks=[];
  for(let n=0;n<want;n++){let best=null;for(const sp of spans)for(let t=sp.a+30;t<=sp.b-30;t+=30){const[x,y]=onWall(sp,t,-6),foot=turned(...onWall(sp,t,14),56,40,FACE[sp.s]);if(!clear(foot,2))continue;const d=Math.min(900,...marks.map(m=>Math.hypot(m[0]-x,m[1]-y))),c=d-Math.abs(t-(sp.a+sp.b)/2)*.05-(sp.s===2?40:0);if(!best||c>best.c)best={c,x,y,s:sp.s,foot}}
   if(!best||marks.length&&best.c<150)break;marks.push([best.x,best.y]);const f=furnish(man.get('wallTorch'),best.x,best.y,FACE[best.s],{},()=>'');placements.push(f.item);lamps.push(f.lamp);used.add('wallTorch');taken.push({p:best.foot,pad:0,cls:'torch',id:'wallTorch',at:[best.x,best.y]})}}
 for(const[id,dx,dy,t=0,o={}]of[...spec.middle||[],...add.middle||[]]){if(skip.has(id))continue;const a=get(id),[w,h]=size(a,o),g=o.stools?64:0;let best=null;
  for(let j=-6;j<=6;j++)for(let i=-6;i<=6;i++){const x=mid[0]+dx+i*20,y=mid[1]+dy+j*20,p=turned(x,y,w+g,h+g,t*PI/2);if(inRoom(p,rough?20:0)&&clear(p,30)&&(!best||i*i+j*j<best.c))best={c:i*i+j*j,x,y}}
  if(best)put(id,best.x,best.y,t*PI/2,o,30);else if((add.middle||[]).some(m=>m[0]===id))problems.push(`${r.id}: no room in the middle for ${id}. Make the room larger, or leave something out with "without"`)}
 // pillars stand in pairs: where one cannot stand, the one opposite is left out too
 const rows=add.rows||spec.rows;if(rows&&!skip.has(rows[0])){const[id,sx,sy,o={}]=rows,a=get(id),[w,h]=size(a,o),nx=Math.max(1,Math.floor((r.w*U-w-110)/sx)+1),ny=Math.max(1,Math.floor((r.h*U-h-110)/sy)+1),spots=[];
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const x=mid[0]+(i-(nx-1)/2)*sx,y=mid[1]+(j-(ny-1)/2)*sy,p=turned(x,y,w,h);if(inRoom(p,24)&&clear(p,24))spots.push([i,j,x,y])}
  const pairs=spots.filter(([i,j])=>spots.some(s=>s[0]===nx-1-i&&s[1]===j&&(nx===1||s[0]!==i))||nx%2&&i===(nx-1)/2&&spots.filter(s=>s[1]===j).length===nx);if(pairs.length>1)for(const[,,x,y]of pairs)put(id,x,y,0,o,24)}
 for(const[id,n,o={}]of[...spec.wall||[],...add.wall||[]]){if(skip.has(id))continue;const a=get(id),[w,h]=size(a,o),heap=HEAP.test(id);
  for(let k=0;k<n;k++){let best=null;for(const sp of spans)for(let t=sp.a+w/2+2;t<=sp.b-w/2-2;t+=heap?6:15){const[x,y]=onWall(sp,t,h/2-(FLAT.test(id)?8:4)),p=turned(x,y,w,h,FACE[sp.s]);if(!inRoom(p.map(([a,b])=>[a+(mid[0]-a)*.06,b+(mid[1]-b)*.06]),0)||!clear(p,heap?3:8,heap?'heap':''))continue;
    const same=taken.filter(u=>heap?u.cls==='heap':u.id===id).map(u=>Math.hypot(u.at[0]-x,u.at[1]-y)),c=heap?-(same.length?Math.min(...same):Math.min(t-sp.a,sp.b-t)):(same.length?Math.min(400,...same):0)-Math.abs(t-(sp.a+sp.b)/2)*(n===1?.8:.12)+(sp.s===0?24:0)+(sp.b-sp.a)*.05;if(!best||c>best.c)best={c,x,y,s:sp.s}}
   if(!best){if((add.wall||[]).some(m=>m[0]===id)){problems.push(`${r.id}: no free wall for ${id}`)}break}put(id,best.x,best.y,FACE[best.s],o,heap?3:8)}}
 if(!rough&&spec.corners)for(const[i,[x,y]]of[[0,0],[1,0],[1,1],[0,1]].entries()){const id=spec.corners[i%spec.corners.length];if(skip.has(id)||i%2&&r.n%2)continue;const[w,h]=size(get(id),{}),X=(r.x+x*r.w)*U+(x?-1:1)*(w/2-3),Y=(r.y+y*r.h)*U+(y?-1:1)*(h/2-3),p=turned(X,Y,w,h);if(inRoom(turned(X,Y,w-12,h-12),0)&&clear(p,6,FLAT.test(id)?'flat':''))put(id,X,Y,i*PI/2,{},6)}
 for(const[id,n,o={}]of[...spec.scatter||[],...add.scatter||[]]){if(skip.has(id))continue;const a=get(id),[w,h]=size(a,o),box=/crate|barrel|rack|camp/i.test(id),flat=FLAT.test(id);
  for(let k=0;k<n;k++){let best=null;for(let e=0;e<70;e++){const x=(r.x+rnd()*r.w)*U,y=(r.y+rnd()*r.h)*U,rot=box?(rnd()*4|0)*PI/2:rnd()*2*PI,p=turned(x,y,w,h,rot);if(!inRoom(p,rough?16:4)||!clear(p,flat?4:34,flat?'flat':''))continue;
    // loose things gather towards the edges and leave the middle to the fight
    const c=Math.hypot((x-mid[0])/r.w,(y-mid[1])/r.h)+Math.min(300,...taken.map(t=>Math.hypot(t.at[0]-x,t.at[1]-y)))*.04+rnd()*6;if(!best||c>best.c)best={c,x,y,rot}}
   if(best)put(id,best.x,best.y,best.rot,o,flat?4:34)}}
 return{objects,placements,lamps,paint}}

/* ---- traps: nothing shows and nothing can be clicked until the DM finds or springs them ---- */
const TRAPS={
 pit:(id,x,y,v)=>[{name:'Pit trap',asset:'concealedPit',part:'openPit',x,y,options:{variant:v},found:['seams',{alpha:.9}]}],
 spikes:(id,x,y,v)=>[{name:'Spiked pit',asset:'spikePit',part:'openPit',x,y,options:{variant:v},found:['seams',{alpha:.9},'concealedPit']}],
 rune:(id,x,y)=>[{name:'Glyph',asset:'floorRune',part:'active',x,y,options:{variant:'eldritch violet'},found:['dormant',{alpha:.85}],light:{colour:[.7,.4,1],radius:240,strength:1}}],
 darts:(id,x,y,v)=>[{name:'Pressure plate with darts',asset:'trapPlate',part:'plate',x,y,options:{variant:v},found:['plate',{alpha:.9}]}],
 rockfall:(id,x,y,v)=>[{name:'Falling stones',asset:'fallingHazard',part:'debris',x,y,options:{variant:v},found:null}]};
function trap(kind,id,x,y,variant){
 const make=TRAPS[kind];if(!make)throw Error(`dungeon.json: a trap is ${Object.keys(TRAPS).join(', ')}, not ${kind}`);
 return make(id,x,y,variant).flatMap(({found,name,light,...t})=>{const see=found&&{id:id+'-seen',name:name+' (its outline)',type:'transform',...t,asset:found[2]||t.asset,part:found[0],options:found[2]?{variant}:t.options,shadow:false,easing:'snap',stops:[{id:'unseen',alpha:0},{id:'seen',alpha:found[1].alpha}],dm:false};
  return[{id,name,type:'transform',...t,shadow:false,easing:'snap',stops:[{id:'hidden',label:'Hidden',verb:'Hide',alpha:0},{id:'found',label:'Found',verb:'Find',alpha:0},{id:'sprung',label:'Sprung',verb:'Spring',alpha:1}],...(light?{light:{dx:0,dy:0,...light,stops:{hidden:0,found:0,sprung:1}}}:{}),
   on:{...(see?{'reach:found':{mech:see.id,stop:'seen'},'reach:hidden':{mech:see.id,stop:'unseen'}}:{}),'reach:sprung':[...(see?[{mech:see.id,stop:'unseen'}]:[]),{shake:true},{log:name+' sprung.'}]}},...(see?[see]:[])]})}

/* ---- the track of a mine is one line ----
   Through every cave it runs from way to way, and what comes in from the side joins it. Corners of squares are its stations: all four squares round one are floor. */
const soften=(p,n=3)=>{for(;n--;)p=p.map((v,i)=>!i||i===p.length-1?v:[0,1].map(k=>(p[i-1][k]+2*v[k]+p[i+1][k])/4));return p};
function layTracks({l,tracks,rails,frames,sunk,shift,out,into,zones,extra,used,wild}){
 const mean=s=>[0,1].map(i=>s.reduce((n,c)=>n+c[i]+.5,0)/s.length),units=p=>{const q=p.map(v=>v.slice()),far=(a,b)=>{const d=Math.hypot(a[0]-b[0],a[1]-b[1])||1;return a.map((v,i)=>v+(v-b[i])/d*.13)};q[0]=far(p[0],p[1]);q[q.length-1]=far(p.at(-1),p.at(-2));return q.map(v=>v.map(c=>R(c*U)))},calls=new Map();
 // nothing may stand on the way
 const free=(r,s,w=74)=>{for(let i=2;i<s.length+1;i+=2){const a=s[i-2],b=s[Math.min(i,s.length-1)];if(a!==b)into(zones,r.id,turned((a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])+20,w,Math.atan2(b[1]-a[1],b[0]-a[0])))}};
 for(const r of l.rooms.values())if(r!==out&&wild(r))calls.set(r,[]);
 for(const w of l.ways)if(w.ends)for(const id of[w.a,w.b]){const r=l.rooms.get(id),[p,v]=w.ends.map(e=>mean(e.strip).map((c,i)=>c-e.dir[i]*2));if(r!==out)free(r,units([p,...w.line,v]),112)}
 for(const t of tracks){const first=t.ends[0],p=t.line.slice();const a=mean(first[1].strip),head=t.ends[1]?null:true;
  // out on the hillside the track runs on to where the carts were tipped
  const lead=([r,e],b)=>r===out?[b[0]-e.dir[0]*3,b[1]-e.dir[1]*3]:mean(e.strip),line=[lead(first,p[0]),...p,...(t.ends[1]?[lead(t.ends[1],p.at(-1))]:[])];
  // props stand where the tunnel runs straight
  let last=-9;for(let i=1;i<p.length-1;i++)if(i-last>=4&&[0,1].some(k=>p[i-1][k]===p[i+1][k]&&(p[i-2]?.[k]??p[i][k])===(p[i+2]?.[k]??p[i][k])&&p[i-1][k]===(p[i+2]?.[k]??p[i][k]))&&!(head&&i>p.length-3)){last=i;frames.push([R(p[i][0]*U),R(p[i][1]*U),p[i-1][1]===p[i+1][1]?n3(PI/2):0])}
  const s=units(soften(line));rails.push(s);for(const[r,e]of t.ends)if(r!==out){free(r,s);calls.get(r).push({at:mean(e.strip),dir:e.dir,way:!head})}}
 for(const[r,ends]of calls){const wet=(x,y)=>sunk.some(([o,cx,cy,w,h,round])=>o===r&&(round?Math.hypot((x*U-cx)/(w/2+4),(y*U-cy)/(h/2+4))<1:Math.abs(x*U-cx)<w/2+12&&Math.abs(y*U-cy)<h/2+12))||r.keep.some(([a,b,m,n])=>x>r.x+a-.6&&x<r.x+a+m+.6&&y>r.y+b-.6&&y<r.y+b+n+.6);
  const ok=(x,y)=>[[0,0],[-1,0],[0,-1],[-1,-1]].every(([i,j])=>shift[(y+j)*G+x+i]===r.n)&&!wet(x,y),key=(x,y)=>y*G+x;
  // the shortest way over the floor from a point to any of the others
  const walk=(s,goals)=>{const cost=new Map([[key(...s),0]]),from=new Map(),open=[[0,...s]];while(open.length){open.sort((a,b)=>b[0]-a[0]);const[c,x,y]=open.pop();if(c>cost.get(key(x,y)))continue;if(goals.has(key(x,y))){const p=[[x,y]];while(from.has(key(...p[0])))p.unshift(from.get(key(...p[0])));return p}
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){if(!i&&!j)continue;const X=x+i,Y=y+j;if(X<=r.x||Y<=r.y||X>=r.x+r.w||Y>=r.y+r.h||!ok(X,Y))continue;const n=c+Math.hypot(i,j)+([[2,0],[-2,0],[0,2],[0,-2]].every(([a,b])=>ok(X+a,Y+b))?0:.5);if(n<(cost.get(key(X,Y))??1e9)-1e-6){cost.set(key(X,Y),n);from.set(key(X,Y),[x,y]);open.push([n,X,Y])}}}return null};
  // from every stair and every way in one can walk to every other
  {const near=(x,y)=>{let best=null;for(let j=r.y+1;j<r.y+r.h;j++)for(let i=r.x+1;i<r.x+r.w;i++)if(ok(i,j)){const d=Math.hypot(i-x,j-y);if(!best||d<best.d)best={d,p:[i,j]}}return best?.p},spots=[...r.keep.map(([a,b,m,n])=>near(r.x+a+m/2,r.y+b+n/2)),...r.keep.map(([a,b,m,n])=>near(r.x+a+m/2,r.y+b+n+.5)),...l.ways.filter(w=>w.ends).flatMap(w=>[[w.a,w.ends[0]],[w.b,w.ends[1]]]).filter(e=>e[0]===r.id).map(([,e])=>near(...mean(e.strip).map((v,i)=>v-e.dir[i]*1.5)))].filter(Boolean);
   for(const s of spots.slice(1)){const p=walk(s,new Set([key(...spots[0])]));if(p?.length>1)free(r,units(p),84)}}
  for(const e of ends)e.in=[1.5,2.5].map(d=>e.dir.map((v,i)=>R(e.at[i]-v*d)));
  const use=ends.filter(e=>ok(...e.in[0]));use.sort((a,b)=>b.way-a.way);let main=null;const lay=p=>{const s=units(p);rails.push(s);free(r,s);return s};
  if(use.length>1){let best=null;for(const a of use)for(const b of use)if(a!==b){const d=Math.hypot(a.at[0]-b.at[0],a.at[1]-b.at[1])*(a.dir[0]===-b.dir[0]&&a.dir[1]===-b.dir[1]?1.5:1)*(a.way&&b.way?1.4:1);if(!best||d>best.d)best={d,a,b}}
   const p=walk(best.a.in[0],new Set([key(...best.b.in[0])]));if(p){main=[best.a.at,...p,best.b.at];lay(soften(main,4));use.splice(use.indexOf(best.a),1);use.splice(use.indexOf(best.b),1)}}
  const joins=[];if(use.length===1&&!main){// a line that ends here ends at a loaded cart in the middle of the floor
   const e=use[0],goal=[];for(let y=r.y+1;y<r.y+r.h;y++)for(let x=r.x+1;x<r.x+r.w;x++)if(ok(x,y)&&Math.hypot(x-e.at[0],y-e.at[1])>4)goal.push([Math.hypot(x-r.x-r.w/2,y-r.y-r.h/2),x,y]);goal.sort((a,b)=>a[0]-b[0]);const p=goal.length&&walk(e.in[0],new Set([key(goal[0][1],goal[0][2])]));if(p){main=[e.at,...p];lay(soften(main,4));use.length=0}}
  if(!main)continue;
  // what comes in from the side curves into the line
  for(const e of use){const stops=main.slice(2,-2).filter(p=>p.every(Number.isInteger));if(!stops.length)continue;const p=walk(e.in[0],new Set(stops.map(p=>key(...p))));if(!p)continue;const i=main.findIndex(m=>key(...m)===key(...p.at(-1))),d=[0,1].map(k=>p.at(-1)[k]-(p.at(-2)||e.at)[k]),bent=soften(main,4),on=[bent[i+2],bent[i-2]].sort((a,b)=>[0,1].reduce((s,k)=>s+(b[k]-a[k])*d[k],0))[0];joins.push(bent[i],on);lay(soften([e.at,...p.slice(0,-1),[0,1].map(k=>(bent[i][k]*2+on[k])/3),on],2))}
  // a cart stands on the line
  const s=soften(main,4),apart=k=>Math.min(9,...joins.map(j=>Math.hypot(j[0]-s[k][0],j[1]-s[k][1])))-Math.abs(k-s.length/2)*.1,i=ends.length>1?[...s.keys()].slice(2,-2).sort((a,b)=>apart(b)-apart(a))[0]??s.length>>1:s.length-2,[a,b]=[s[i-1],s[i+1]||s[i]],turn=n3(Math.atan2(b[1]-a[1],b[0]-a[0]));used.add('mineCart');into(extra,r.id,{id:'cart-line-'+r.id,name:'Ore cart',asset:'mineCart',x:n1(s[i][0]*U),y:n1(s[i][1]*U),...(turn?{rot:turn}:{}),options:{load:r.is==='dig'?'ore':'none'}})}
}
/* where metal shows in the rock: along the walls of a digging, away from its ways, and round the end of a heading */
function veinsOf(l,loops,rnd){
 const out=[],D=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),mouths=[...l.ways.flatMap(w=>(w.ends||[]).map(e=>e.strip)),...l.heads.map(h=>h.strip)].map(s=>[0,1].map(i=>s.reduce((n,c)=>n+c[i]+.5,0)/s.length*U)),taken=[];
 const run=(near,n)=>{let best=null;for(const o of loops)o.forEach((p,i)=>{if(!near(p)||taken.some(t=>D(t,p)<230)||mouths.some(m=>D(m,p)<130))return;const k=rnd();if(!best||k<best.k)best={k,o,i}});if(!best)return;const{o,i}=best,p=[];for(let k=-n;k<=n;k++){const a=o[(i+k+o.length)%o.length],b=o[(i+k+1+o.length)%o.length],t=Math.hypot(b[0]-a[0],b[1]-a[1])||1,up=13+(rnd()-.5)*15;if(!mouths.some(m=>D(m,a)<95))p.push([R(a[0]+(b[1]-a[1])/t*up),R(a[1]-(b[0]-a[0])/t*up)])}if(p.length>3){taken.push(o[i]);out.push(p)}};
 for(const h of l.heads){const e=h.line.at(-1).map(v=>v*U);run(p=>D(p,e)<130,3)}
 for(const r of l.rooms.values())if(r.is==='dig')for(let k=0;k<4;k++)run(p=>p[0]>r.x*U-20&&p[0]<(r.x+r.w)*U+20&&p[1]>r.y*U-20&&p[1]<(r.y+r.h)*U+20,4);
 return out}

/* ---- the whole map ---- */
const random=(seed,n)=>{let s=(seed*7919+n*104729+17)%2147483647||1;for(let i=0;i<5;i++)s=s*48271%2147483647;return()=>(s=s*48271%2147483647)/2147483647};
/* the squares of a stair in the corner of a room. Rock rounds its corners off, so there it stands a square further in */
const CORNER={nw:(r,i)=>[0,0,2+i,5+i],ne:(r,i)=>[r.w-2-i,0,2+i,5+i],sw:(r,i)=>[0,r.h-5-i,2+i,5+i],se:(r,i)=>[r.w-2-i,r.h-5-i,2+i,5+i]};
export function planDungeon(M,id){
 const kinds=read(path.join(LIB,'dungeon-rooms.json')),man=new Map(read(path.join(LIB,'manifest.json')).assets.map(a=>[a.id,a])),{all,notes}=checkPlan(M,kinds),problems=[],bad=s=>{throw Error('dungeon.json: '+s)};
 // every stair has one corner, the same in both rooms, so that it stands over itself
 const keep=new Map([...all.keys()].map(k=>[k,{}])),stairs=(M.stairs||[]).map(([a,b],i)=>{const c=Object.keys(CORNER).find(c=>!keep.get(a)[c]&&!keep.get(b)[c]&&!(!M.outside&&a===M.entrance&&c==='ne'));if(!c)bad(`${a} and ${b} have no corner left for another stair`);const inn=[a,b].some(v=>wildIn(M.levels[all.get(v).z].kind,all.get(v)))?1:0;keep.get(a)[c]=keep.get(b)[c]=[inn];return{a,b,c,i,inn}});if(!M.outside)keep.get(M.entrance).ne=[wildIn(M.levels[all.get(M.entrance).z].kind,all.get(M.entrance))?1:0];
 if(M.outside)all.set('outside',{id:'outside',z:0,kind:kinds.hillside,name:M.outside.name||'Hillside',w:1,h:1});const start=M.outside?'outside':M.entrance;
 // beside its stairs a room needs three free squares, or nobody can come in from the side
 for(const[k,c]of keep){const r=all.get(k),cols=Object.values(c).reduce((n,[i])=>n+2+i,0);if(!cols)continue;if(!r.size){r.w=Math.max(r.w,cols+4);r.h=Math.max(r.h,7)}if(r.w<cols+3||r.h<6)bad(`${k} is too small for its stairs: at least ${cols+3} by 6 squares`)}
 const plan=M.levels.map((l,z)=>({...l,...(M.outside&&!z?{entrance:M.entrance,outside:{...M.outside,room:all.get('outside')}}:{}),rooms:l.rooms.map(r=>{const a=all.get(r.id);return{...a,keep:[...Object.entries(keep.get(r.id)).map(([c,[i]])=>CORNER[c](a,i))]}})})),over=[...all.values()].filter(r=>r.over);
 let best=null;const why=[];for(let n=0,good=0;n<260&&good<5;n++){const rnd=random(M.seed||1,n),laid=[];
  for(const[z,l]of plan.entries()){const pins=new Map(),up=laid[z-1];if(up){for(const s of stairs)if(all.get(s.b).z===z&&!pins.has(s.b)){const a=up.rooms.get(s.a),b=all.get(s.b);pins.set(s.b,[s.c[1]==='w'?a.x:a.x+a.w-b.w,s.c[0]==='n'?a.y:a.y+a.h-b.h])}
    for(const r of over)if(r.z===z-1&&!pins.has(r.over)){const a=up.rooms.get(r.id),b=all.get(r.over);pins.set(r.over,[a.x+((a.w-b.w)>>1),a.y+((a.h-b.h)>>1)])}}
   const got=layLevel(l,pins,rnd,why,Math.min(6,n/25));if(!got)break;laid.push(got)}
  if(laid.length<plan.length)continue;good++;let x0=1e9,y0=1e9,x1=0,y1=0,length=0;for(const l of laid){for(let p=0;p<G*G;p++)if(l.cell[p]){const x=p%G,y=(p/G)|0;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+1);y1=Math.max(y1,y+1)}for(const w of l.ways)length+=w.line.length}
  // ten squares of open land and more
  const f=laid[0].land;if(f){if(f.side===3)x0=Math.min(x0,f.edge-8);if(f.side===1)x1=Math.max(x1,f.edge+8);if(f.side===0)y0=Math.min(y0,f.edge-8);if(f.side===2)y1=Math.max(y1,f.edge+8)}
  const c=(x1-x0)*(y1-y0)*.12+length;if(!best||c<best.c)best={c,laid,box:[x0,y0,x1,y1]}}
 if(!best){const most=[...why.reduce((m,w)=>m.set(w,(m.get(w)||0)+1),new Map())].sort((a,b)=>b[1]-a[1]).slice(0,3).map(w=>w[0]);bad(`no layout fits. What stood in the way most often: ${most.join('; ')}. Try another seed, fewer ways at one room, or a larger room`)}
 // everything moves so that the dungeon lies in the middle of the map, three squares from its edge
 const[x0,y0,x1,y1]=best.box,cols=Math.max(32,x1-x0+6),lines=Math.max(18,y1-y0+6),sx=((cols-(x1-x0))>>1)-x0,sy=((lines-(y1-y0))>>1)-y0,W=cols*U,H=lines*U,used=new Set(['swingDoor','boulder'].slice(0,1)),files={},floors=[],rooms=[],put=(f,v)=>files[f]=typeof v==='string'?v.trim()+'\n':JSON.stringify(v,null,1)+'\n',ways=[];
 put('library.js',`/* Squares of 60 units: a room holds whole squares, and its walls stand in the squares around it. */\nconst area=list=>{const p=new Path2D();for(const r of list)p.rect(...r);return p};\n/* everything but the hole in the floor */\nconst around=hole=>{const p=box(0,0,FW,FH);p.addPath(poly(hole));return p};`);
 let exit=null;
 best.laid.forEach((l,z)=>{
  const L=plan[z],rnd=random((M.seed||1)+31,z),rough=l.rough,fid=L.id,tone=L.tone||'grey',masonry=rough?L.stone||'grey':tone,trapStone=masonry==='sand'?'sandstone':'limestone',shift=new Int16Array(G*G);for(let p=0;p<G*G;p++)if(l.cell[p]){const x=p%G+sx,y=((p/G)|0)+sy;shift[y*G+x]=l.cell[p]}
  for(const r of l.rooms.values()){r.x+=sx;r.y+=sy}for(const w of l.ways){w.line=w.line.map(([x,y])=>[x+sx,y+sy]);w.cells=w.cells.map(([x,y])=>[x+sx,y+sy]);for(const d of w.doors)d.strip=d.strip.map(([x,y])=>[x+sx,y+sy]);for(const e of w.ends||[])e.strip=e.strip.map(([x,y])=>[x+sx,y+sy])}
  for(const h of l.heads){h.line=h.line.map(([x,y])=>[x+sx,y+sy]);h.cells=h.cells.map(([x,y])=>[x+sx,y+sy]);h.strip=h.strip.map(([x,y])=>[x+sx,y+sy])}
  // the open land runs from the mouth of the passage to the edge of the map
  const land=l.land,out=l.rooms.get('outside');let open=null;if(land){const e=land.edge+(land.side%2?sx:sy);open=land.side===3?[0,0,e,lines]:land.side===1?[e,0,cols-e,lines]:land.side===0?[0,0,cols,e]:[0,e,cols,lines-e];[out.x,out.y,out.w,out.h]=open;
   // the mountain comes forward here and there, but not at the mouth of the passage
   const mouth=l.ways.find(w=>w.a==='outside').line[0][land.side%2?1:0],bay=[...Array(land.side%2?lines:cols)].map((_,i)=>Math.abs(i+.5-mouth)<4?0:Math.max(0,R(1.5+1.3*Math.sin(i*.55+(M.seed||1))+1.1*Math.sin(i*.23+2*(M.seed||1)))));
   land.has=(x,y)=>{const n=land.side%2?y:x,b=bay[Math.max(0,Math.min(bay.length-1,n))];return land.side===3?x<e-b:land.side===1?x>=e+b:land.side===0?y<e-b:y>=e+b};
   for(let y=open[1];y<open[1]+open[3];y++)for(let x=open[0];x<open[0]+open[2];x++)if(land.has(x,y)){shift[y*G+x]=out.n;out.mask.add((x-out.x)+','+(y-out.y))}}
  const cutRooms=[...l.rooms.values()].filter(r=>rough&&r.cut),bare=r=>rough&&!r.cut;
  const cellsOf=new Map([...l.rooms.values()].map(r=>[r.n,[]]));for(let p=0;p<G*G;p++)if(shift[p]>0)cellsOf.get(shift[p])?.push([p%G,(p/G)|0]);
  const doors=[],hits=new Map(),mechs=new Map(),extra=new Map(),zones=new Map(),into=(m,k,v)=>(m.get(k)||m.set(k,[]).get(k)).push(v),lampsOf=new Map(),channels=[],tracks=[],rails=[],frames=[],bits=new Map();
  const mean=s=>[0,1].map(i=>s.reduce((n,c)=>n+c[i]+.5,0)/s.length);
  // a door opens towards the side with more doors: out of a chamber, into the hall
  const inn=new Map(),count=(r,n=1)=>inn.set(r,(inn.get(r)||0)+n),sides=(x,y,rot)=>[-1,1].map(s=>shift[Math.floor((y+Math.cos(rot)*45*s)/U)*G+Math.floor((x-Math.sin(rot)*45*s)/U)]);
  const centre=d=>[n1(d.strip.reduce((s,c)=>s+c[0]+.5,0)/d.strip.length*U),n1(d.strip.reduce((s,c)=>s+c[1]+.5,0)/d.strip.length*U),d.dir[0]===0?0:n3(PI/2)];
  for(const w of l.ways)if(!w.wide)sides(...centre(w.doors[0])).forEach(r=>count(r));
  for(const r of l.rooms.values())if(r===out||/porch|vestibule/i.test(r.id+' '+(r.name||'')))count(r.n,98);   // a porch counts as outdoors
  const leaf=(x,y,rot)=>{const[a,b]=sides(x,y,rot);return(inn.get(b)||0)>=(inn.get(a)||0)?1:-1};
  for(const w of l.ways){const d=w.doors[0],cx=n1(d.strip.reduce((s,c)=>s+c[0]+.5,0)/d.strip.length*U),cy=n1(d.strip.reduce((s,c)=>s+c[1]+.5,0)/d.strip.length*U),rot=d.dir[0]===0?0:n3(PI/2),did=`${w.a}-${w.b}`,from=l.rooms.get(w.a),to=l.rooms.get(w.b),name=w.how.includes('secret')?'Secret door':w.how.includes('stone')?'Stone door':w.how.includes('iron')?'Iron door':'Door';
   w.at=[cx,cy];w.id=did;ways.push({...w,level:fid,z});
   // nothing may stand before an opening
   for(const[r,e]of w.ends?[[from,w.ends[0]],[to,w.ends[1]]]:[[from,d],[to,{strip:d.strip,dir:d.dir.map(v=>-v)}]]){const a=e.strip.reduce((s,c)=>s+c[0]+.5,0)/e.strip.length*U,b=e.strip.reduce((s,c)=>s+c[1]+.5,0)/e.strip.length*U,wide=e.strip.length*U-(e.strip.length>1?14:0);zones.has(r.id)||zones.set(r.id,[]);zones.get(r.id).push(turned(a-e.dir[0]*80,b-e.dir[1]*80,e.dir[0]?104:wide,e.dir[0]?wide:104))}
   if(w.how.includes('rubble')){used.add('caveIn');into(mechs,w.a,{id:did,name:'Fallen rock',type:'transform',asset:'caveIn',options:{tone:tone==='ochre'?'ochre':tone==='grey'?'limestone':'dark'},x:cx,y:cy,size:[200,200],shadow:false,stops:[{id:'blocked',label:'Blocked',verb:'Block',alpha:1},{id:'cleared',label:'Cleared',verb:'Clear',alpha:0}],hit:{r:56},passage:{line:rot?[[cx,cy-70],[cx,cy+70]]:[[cx-70,cy],[cx+70,cy]]},on:{'reach:cleared':{reveal:w.b}}})}
   // an open passage lies in the shape of its first room, so from the other end it is found at a spot inside the second
   else if(w.wide)for(const[me,to,x,y]of[[w.a,w.b,cx,cy],[w.b,w.a,n1(cx-d.dir[0]*66),n1(cy-d.dir[1]*66)]])into(hits,me,`{id:'${did}',label:'Passage',x:${x},y:${y},r:44,on:()=>!!ALL.seen['${me}']&&!ALL.seen['${to}'],click:()=>command('${to}>fog')}`);
   else if(w.how.includes('secret'))into(extra,w.a,{id:did,name,kind:'secretDoor',asset:'walls',wall:'great',tone:TONES.walls[masonry],x:cx,y:cy,...(rot?{rot}:{})}),doors.push({x:cx,y:cy,rot});
   else{const asset=w.how.includes('stone')?'stoneDoor':'swingDoor',options=asset==='stoneDoor'?{variant:'granite and iron'}:{variant:w.how.includes('iron')?'riveted iron':'braced oak'},back=leaf(cx,cy,rot);used.add(asset);
    into(extra,w.a,{id:did,name,kind:'door',asset,x:cx,y:cy,...(rot?{rot}:{}),swing:back,options});doors.push({x:cx,y:cy,rot,asset,options})}
   if(w.trap&&w.line.length){const list=w.line,at=list[Math.floor(list.length/2)];for(const m of trap(w.trap,did+'-trap',n1(at[0]*U),n1(at[1]*U),trapStone))into(mechs,w.a,m)}
   if(w.line.length>3){const list=w.line.filter((_,i)=>i%7===3);
    if(!rough)for(const[x,y]of list){const c=[Math.floor(x),Math.floor(y)],own=(i,j)=>shift[j*G+i]>0;for(const[s,[dx,dy]]of[[0,SIDE[0]],[3,SIDE[3]],[1,SIDE[1]]]){let[i,j]=c,n=0;while(own(i+dx,j+dy)&&n++<4){i+=dx;j+=dy}if(shift[(j+dy)*G+i+dx]!==0||n>3)continue;const X=dx?(dx>0?i+1:i)*U+dx*6:i*U+30,Y=dy?j*U-6:j*U+30;if(Math.hypot(X-cx,Y-cy)<110||w.trap&&Math.hypot(X-w.line[w.line.length>>1][0]*U,Y-w.line[w.line.length>>1][1]*U)<130)continue;const f=furnish(man.get('wallTorch'),X,Y,FACE[s],{},()=>'');into(lampsOf,w.a,f);used.add('wallTorch');break}}
    if(L.kind==='sewer'&&!w.trap)channels.push(w.line)}   // a trap needs a floor
   // track runs from one bare room into the next and out to the hillside. It never ends at the door of a dressed room
   if(L.kind==='mine'&&w.ends&&w.line.length&&(!w.trap||w.trap==='rockfall')&&[from,to].every(r=>r===out||bare(r)))tracks.push({line:w.line,ends:[[from,w.ends[0]],[to,w.ends[1]]]});
   if(L.lit&&rough&&w.line.length>2)for(const[i,p]of w.line.entries())if(i%7===Math.min(3,w.line.length>>1)){const q=w.line[i+1]||w.line[i-1],side=q[0]===p[0]?[.72,0]:[0,.72],s=i%2?1:-1,f=furnish(man.get('lantern'),(p[0]+side[0]*s)*U,(p[1]+side[1]*s)*U,0,{post:false},()=>'');if(w.trap&&Math.abs(i-(w.line.length>>1))<3)continue;f.lamp.radius=300;into(bits,w.owner===to.n?w.b:w.a,f);used.add('lantern')}}
  // headings: track, a loaded cart and the ore they were after
  for(const h of l.heads){const[x,y]=h.line.at(-1),[dx,dy]=h.dir,r=l.rooms.get(h.room),cart=[x-dx*1.7,y-dy*1.7],turn=dx?0:n3(PI/2),[a,b]=mean(h.strip);
   tracks.push({line:h.line.slice(0,-1),ends:[[r,{strip:h.strip,dir:h.from}]]});into(zones,h.room,turned((a-h.from[0]*1.2)*U,(b-h.from[1]*1.2)*U,h.from[0]?120:90,h.from[0]?90:120));
   into(bits,h.room,{item:{asset:'orePile',x:n1(x*U),y:n1(y*U),options:{r:38,ore:L.ore||'gold'}}});into(extra,h.room,{id:`cart-${extra.get(h.room)?.length||0}-${h.room}`,name:'Ore cart',asset:'mineCart',x:n1(cart[0]*U),y:n1(cart[1]*U),...(turn?{rot:turn}:{}),options:{load:'ore'}});used.add('orePile');used.add('mineCart');
   if(L.lit){const f=furnish(man.get('lantern'),(x-dx*.2+(dy?.72:0))*U,(y-dy*.2+(dx?.72:0))*U,0,{post:false},()=>'');f.lamp.radius=300;into(bits,h.room,f);used.add('lantern')}}
  // stairs
  const steps=[],spot=(r,c,i)=>{const[a,b]=CORNER[c](r,i);return[(r.x+a)*U+(c[1]==='w'?14+i*U:34),(r.y+b+(c[0]==='n'?i:0))*U]};
  for(const s of stairs)for(const[me,other,down]of[[s.a,s.b,true],[s.b,s.a,false]]){const r=l.rooms.get(me);if(!r)continue;const[x,y]=spot(r,s.c,s.inn);steps.push(`stairRun(L,${x},${y+U*4},72,8,{style:'stone',tread:22${down?',down:true':''}});`);
   into(zones,me,turned(x+36,y+155,100,310));into(hits,me,`{id:'${down?'down':'up'}-${me}-${other}',label:'Stairs ${down?'down':'up'}',x:${x+36},y:${y+150},r:54,click:()=>{ALL.seen['${other}']=true;goTo('${other}')}}`)}
  // the road out over the open land, clear of trees, and where it leaves the map
  if(out){const w=l.ways.find(w=>w.a==='outside'),[x,y]=w.line[0],s=land.side,end=s===3?[0,y]:s===1?[cols,y]:s===0?[x,0]:[x,lines],mid=[(x+end[0])/2*U,(y+end[1])/2*U],len=(Math.abs(x-end[0])+Math.abs(y-end[1]))*U;
   out.road=[[x,y],end].map(p=>p.map(v=>R(v*U)));into(zones,'outside',s%2?turned(...mid,len+240,210):turned(...mid,210,len+240));exit={x:R(Math.max(.8,Math.min(cols-.8,end[0]))*U),y:R(Math.max(.8,Math.min(lines-.8,end[1]))*U),floor:fid};
   const kind=/arctic|mountain/.test(M.geography||'')||M.outside.weather==='snow'?'pine':'oak',n=R(open[2]*open[3]/14*(M.outside.trees??1));out.kind={...out.kind,scatter:[...out.kind.scatter||[],...[1.1,.9,.75].map(k=>['tree',R(n/3),{kind,r:R(74*k)}])]}}
  else if(l.rooms.has(M.entrance)){const r=l.rooms.get(M.entrance),[x,y]=spot(r,'ne',bare(r)?1:0);steps.push(bare(r)?`stairRun(L,${x},${y+U*4},72,8,{style:'stone',tread:22});`:`stairs(L,${x-8},${y+84},84,4);`);into(zones,r.id,turned(x+34,y+155,100,310));exit={x:R(x+34),y:R(y+60),floor:fid}}
  // holes, pools and the art
  const holes=[],pools=[],sunk=[];for(const r of l.rooms.values()){
   // a gallery: two squares of walk along the walls, a railing, and the room below in the middle
   if(r.gallery){const[a,b,w,h]=[(r.x+2)*U,(r.y+2)*U,(r.w-4)*U,(r.h-4)*U];holes.push({pts:[[a,b],[a,b+h],[a+w,b+h],[a+w,b]],rail:[a,b,w,h]});into(zones,r.id,turned(a+w/2,b+h/2,w+40,h+40));used.add('balustrade')}
   else if(r.over){const m=Math.max(3,Math.min(r.w-4,R(r.w*.6))),n=Math.max(2,Math.min(r.h-4,R(r.h*.5)));if(r.w<7||r.h<7)bad(`${r.id} is too small for a chasm: at least 7 by 7 squares`);const cx=(r.x+r.w/2)*U,cy=(r.y+r.h/2)*U,o=rockOutline((x,y)=>x>=0&&y>=0&&x<m&&y<n,[0,0,m,n],z*7+r.n,.4)[0].pts.map(([x,y])=>[R(x+cx-m*U/2),R(y+cy-n*U/2)]);holes.push({pts:o});into(zones,r.id,turned(cx,cy,m*U+70,n*U+70));sunk.push([r,cx,cy,m*U+70,n*U+70])}
   if(r.kind.pool){const a=r.w*U*.27,b=r.h*U*.25,cx=(r.x+r.w/2)*U,cy=(r.y+r.h/2)*U;if(bare(r)){
     // water stands in the low side of the cave, up against the rock, where no way comes in. With a way on every side it is a pond in the middle
     const mouths=[...l.ways.filter(w=>w.ends).flatMap(w=>[[w.a,w.ends[0]],[w.b,w.ends[1]]]).filter(e=>e[0]===r.id).map(e=>e[1].strip),...l.heads.filter(h=>h.room===r.id).map(h=>h.strip),...r.keep.map(([x,y,m,n])=>[[r.x+x,r.y+y],[r.x+x+m-1,r.y+y+n-1]])];let low=null;
     for(let s=0;s<4;s++)for(let deep=.62;deep>=.3;deep-=.04){const[dx,dy]=SIDE[s],n=dx?r.w:r.h,off=v=>v*n-n/2,near=Math.min(9,...mouths.flat().map(([x,y])=>{const d=((x+.5)*U-cx)/U*dx+((y+.5)*U-cy)/U*dy;return n/2-deep*n-d}));if(near>2.6&&(!low||deep>low.deep))low={s,deep,off}}
     if(low){const[dx,dy]=SIDE[low.s],n=dx?r.w:r.h,m=dx?r.h:r.w,from=(n/2-low.deep*n)*U,pt=(d,t)=>[R(cx+dx*d+(dx?0:t)),R(cy+dy*d+(dy?0:t))],far=(n/2+1.3)*U,half=(m/2+1.3)*U,shore=Array.from({length:9},(_,i)=>pt(from+(rnd()-.5)*66+(i&&i<8?0:30),-half+i*half/4));pools.push({preset:r.kind.pool,pts:[...shore,pt(far,half),pt(far,0),pt(far,-half)],room:r});const c=pt((from+far)/2,0);into(zones,r.id,turned(...c,dx?far-from+50:half*2,dx?half*2:far-from+50));sunk.push([r,...c,dx?far-from+50:half*2,dx?half*2:far-from+50]);continue}
     pools.push({preset:r.kind.pool,room:r,pts:Array.from({length:13},(_,i)=>{const t=i/13*2*PI,k=.8+rnd()*.22;return[R(cx+Math.cos(t)*a*k),R(cy+Math.sin(t)*b*k)]})})}else pools.push({preset:r.kind.pool,box:[R(cx-a),R(cy-b),R(2*a),R(2*b)]});into(zones,r.id,turned(cx,cy,2*a+76,2*b+76));sunk.push([r,cx,cy,2*a+76,2*b+76,bare(r)])}
   if(r.trap){const y=[...Array(80)].map(()=>[r.x+2+(rnd()*(r.w-3)|0),r.y+2+(rnd()*(r.h-3)|0)]).find(([x,y])=>!(zones.get(r.id)||[]).some(z=>depth(turned(x*U,y*U,130,130),z)>0)&&[[-1,-1],[0,-1],[-1,0],[0,0]].every(([i,j])=>shift[(y+j)*G+x+i]===r.n));if(!y)problems.push(`${r.id}: no free place for a trap of 2 by 2 squares`);else{for(const m of trap(r.trap,r.id+'-trap',y[0]*U,y[1]*U,trapStone))into(mechs,r.id,m);into(zones,r.id,turned(y[0]*U,y[1]*U,124,124));sunk.push([r,y[0]*U,y[1]*U,124,124])}}}
  layTracks({l,tracks,rails,frames,sunk,shift,out,into,zones,extra,used,wild:bare})
  let rock=[];const every=[...cellsOf.values()].flat(),strips=l.ways.flatMap(w=>w.doors.flatMap(d=>d.strip)),ground=[],walls=[];
  if(rough){// the rock keeps to the bare rooms and the passages; it ends inside the walls of the dressed ones
   const dug=new Set([...cutRooms.flatMap(r=>[...r.mask].map(k=>{const[i,j]=k.split(',').map(Number);return(r.x+i)+','+(r.y+j)}))]),every=[...[...cellsOf.values()].flat().filter(c=>!dug.has(c+'')),...l.ways.filter(w=>!w.how.includes('beside')).flatMap(w=>w.doors.flatMap(d=>d.strip))];
   // beyond the edge of the map the open land goes on
   if(open){const[a,b,w,h]=open;for(let y=b-4;y<b+h+4;y++)for(let x=a-4;x<a+w+4;x++)if((x<0||y<0||x>=cols||y>=lines)&&land.has(x,y))every.push([x,y])}
   const set=new Set(every.map(String)),b=[Math.min(...every.map(c=>c[0])),Math.min(...every.map(c=>c[1])),Math.max(...every.map(c=>c[0]))+1,Math.max(...every.map(c=>c[1]))+1],loops=rockOutline((x,y)=>set.has(x+','+y),b,(M.seed||1)+z*13),turn=loops[0].area<0,list=loops.map(o=>turn?[...o.pts].reverse():o.pts);rock=list;
   ground.push(`boulders(L${tone==='dark'?",{wash:'rgba(12,10,20,.35)'}":''});`,`const floor=new Path2D();for(const l of CAVE_${z})floor.addPath(poly(l));`,`caveGround(L,floor,{x:0,y:0,w:FW,h:FH,tone:${q(TONES.cave[tone][0])},mottle:${q(MOTTLE[tone])},moss:${L.kind==='mine'?0:.25}});`);
   if(open){const[a,b,w,h]=open.map(v=>v*U),s=land.side;ground.push(`clipTo(L,floor,()=>{const land=area(${q(rects(cellsOf.get(out.n).filter(([x,y])=>land.has(x,y)),24))});meadow(L,land,{x:0,y:0,w:FW,h:FH});clipTo(L,land,()=>dirtPath(L,${q([out.road[0].map((v,i)=>v-[[0,-1],[1,0],[0,1],[-1,0]][s][i]*110),out.road[1].map((v,i)=>v+[[0,-1],[1,0],[0,1],[-1,0]][s][i]*60)])},{w:130}))});`)}
   files['library.js']+=`\n/* the outline of the rock, ${L.name||fid} */\nconst CAVE_${z}=${q(list)};\n`;const dressed=[...cutRooms.map(r=>[r.x*U-51,r.y*U-51,r.w*U+102,r.h*U+102])];
   if(dressed.length||open){// what stops sight is broken off at the masonry, or it would lie across the doorways, and at the edge of the map
    const at=([x,y])=>x<30||y<30||x>W-30||y>H-30||dressed.some(([a,b,w,h])=>x>a+20&&y>b+20&&x<a+w-20&&y<b+h-20),runs=[];for(const o of list){const i0=o.findIndex(at);if(i0<0){runs.push([o,true]);continue}let run=[];for(let k=1;k<=o.length;k++){const p=o[(i0+k)%o.length];if(!at(p))run.push(p);else{if(run.length>1)runs.push([run,false]);run=[]}}}
    walls.push(`{const p=box(0,0,FW,FH);p.addPath(area(${q(dressed)}));L.a.save();L.m.save();L.a.clip(p,'evenodd');L.m.clip(p,'evenodd');caveWalls(L,CAVE_${z},{occlude:false});L.a.restore();L.m.restore()}`,`for(const[p,whole]of ${q(runs)})occludeRun(p,whole);`);
    const gaps=[...doors];for(const w of l.ways)for(const[k,e]of(w.ends||[]).entries()){const r=l.rooms.get(k?w.b:w.a);if(!r?.cut||!w.wide&&w.doors[0].strip===e.strip)continue;gaps.push({x:e.strip.reduce((s,c)=>s+c[0]+.5,0)/e.strip.length*U,y:e.strip.reduce((s,c)=>s+c[1]+.5,0)/e.strip.length*U,rot:e.dir[0]===0?0:n3(PI/2)})}
    const only=new Int16Array(G*G);for(const k of dug){const[x,y]=k.split(',').map(Number);only[y*G+x]=1}
    if(dressed.length){ground.push(`flagstones(L,area(${q([...rects([...dug].map(k=>k.split(',').map(Number)),22),...rects(gaps.map(g=>[g.x/U-.5,g.y/U-.5]),0).map(([x,y])=>[x-20,y-20,100,100])])}),{x:0,y:0,w:FW,h:FH,tone:${q(TONES.halls[masonry])}});`);
    walls.push(`greatWalls(L,${q(wallRuns(only,gaps))},{tone:${q(TONES.walls[masonry])}});`,...doors.filter(d=>d.asset).map(d=>`paintAssetPart(L,'${d.asset}','jamb',${d.x},${d.y},${q({...d.options,...(d.rot?{rot:d.rot}:{})})});`))}}
   else walls.push(`caveWalls(L,CAVE_${z});`);
   for(const p of rails)ground.push(`railTrack(L,${q(p)},{r:40});`);
   // props hold up the roof of the tunnels
   for(const[x,y,rot]of frames){used.add('mineFrame');walls.push(`place(L,'mineFrame',${x},${y},{w:148${rot?`,rot:${rot}`:''}});`)}
   // the metal shows in the rock round every digging and at the end of every heading
   if(L.kind==='mine')for(const v of veinsOf(l,list,rnd))walls.push(`oreVein(L,${q(v)},{ore:'${L.ore||'gold'}'});`)}
  else{const t=TONES.halls[tone];ground.push('boulders(L);',`flagstones(L,area(${q(rects([...every,...strips],22))}),{x:0,y:0,w:FW,h:FH,tone:${q(t)}});`);
   for(const line of channels){const p=line.filter((v,i)=>!i||i===line.length-1||(line[i-1][0]!==line[i+1][0]&&line[i-1][1]!==line[i+1][1])).map(p=>p.map(v=>v*U));ground.push(`fill(L,poly(${q(ribbon(p,44))}),'${tone==='dark'?'#3c3946':'#4a4844'}',mat(150));liquidGround(L,poly(${q(ribbon(p,34))}),{preset:'darkWater'});`)}
   walls.push(`greatWalls(L,${q(wallRuns(shift,doors))},{tone:${q(TONES.walls[tone])}});`,...doors.filter(d=>d.asset).map(d=>`paintAssetPart(L,'${d.asset}','jamb',${d.x},${d.y},${q({...d.options,...(d.rot?{rot:d.rot}:{})})});`))}
  for(const p of pools)ground.push(p.pts?`clipTo(L,area(${q(rects(cellsOf.get(p.room.n),40))}),()=>clipTo(L,floor,()=>liquidGround(L,${q(p.pts)},{preset:'${p.preset}'})));`:`stone(L,box(${p.box.map((v,i)=>v+(i<2?-16:32)).join()}),${p.box.map((v,i)=>v+(i<2?-16:32)).join()},${q(TONES.walls[tone][2])},{top:170,ink:3,hatch:40});liquidGround(L,box(${p.box.join()}),{preset:'${p.preset}'});`);
  ground.push(...steps);
  const art=holes.length?`clipTo(L,around(${q(holes[0].pts)}),()=>{\n${ground.join('\n')}\n});\n${holes[0].rail?railing(holes[0].rail):`caveWalls(L,${q([holes[0].pts])},{hole:true});`}`:ground.join('\n');if(holes.length>1)bad(`${fid}: only one chasm on a level`);
  put(`floors/${fid}/ground.js`,art);
  floors.push({id:fid,name:L.name||fid,level:M.outside?-z:-(z+1),size:[W,H],...(rough&&!open?{identity:{geography:'underdark'}}:{}),ambient:rough?[.76,.73,.78]:[.56,.54,.58],fog:true,occlusion:true,sky:open?{indoors:rects([...Array(cols*lines)].map((_,i)=>[i%cols,i/cols|0]).filter(([x,y])=>![-1,0,1].some(i=>[-1,0,1].some(j=>land.has(x+i,y+j)))),0),windows:[],start:M.outside.start||'day',...(M.outside.weather?{weather:M.outside.weather}:{})}:false,art:[{id:'ground',file:'ground.js',bounds:[0,0,W,H],pass:'terrain'},{id:'walls',file:'walls.js',bounds:[0,0,W,H],pass:'architecture'}],...(holes.length?{below:plan[z+1].id}:{})});
  for(const r of l.rooms.values()){const own=new Set(cellsOf.get(r.n).map(String)),shape=rects(cellsOf.get(r.n)),ore=k=>(k||[]).map(([a,n,o])=>a==='orePile'?[a,n,{ore:L.ore||'gold',...o}]:[a,n,...(o?[o]:[])]),who=resolveIdentity({map:{culture:M.culture||['human'],geography:rough&&!open?'underdark':M.geography||'temperate',context:M.context||['abandoned'],exceptions:[...COMMON,...(M.exceptions||[])].map(([asset,why])=>({asset,why}))}}),
    // what belongs to another people or another land is left out, unless the plan adds it
    suits=k=>(k||[]).filter(e=>!misfit(e[0],who,(Array.isArray(e[3])||typeof e[3]!=='object'?e[4]:e[3])||e[2]||{}));r.kind={...r.kind,wall:suits(r.kind.wall),middle:suits(r.kind.middle),scatter:ore(suits(r.kind.scatter))};const d=dress(r,{rock:bare(r)?rock:[],own,zones:zones.get(r.id)||[],man,rnd,rough:bare(r),used,problems});walls.push(...d.paint);
   const xs=shape.map(s=>s[0]),ys=shape.map(s=>s[1]),X=Math.min(...xs),Y=Math.min(...ys),set=[...lampsOf.get(r.id)||[],...bits.get(r.id)||[]];
   rooms.push({id:r.id,floor:fid});put(`rooms/${r.id}/room.json`,{name:r.name||r.kind.name,area:[X,Y,Math.max(...shape.map(s=>s[0]+s[2]))-X,Math.max(...shape.map(s=>s[1]+s[3]))-Y],shape,revealed:r.id===start,...(r.kind.place?{identity:{place:r.kind.place}}:{}),...(r.over?{overlooks:[r.over]}:{}),placements:[...d.placements,...set.map(b=>b.item)],objects:[...d.objects,...(extra.get(r.id)||[])],lamps:[...d.lamps,...set.map(b=>b.lamp).filter(Boolean)],...(mechs.get(r.id)?.length?{mechanisms:mechs.get(r.id)}:{})});
   for(const m of mechs.get(r.id)||[])used.add(m.asset);
   const h=hits.get(r.id);if(h)put(`rooms/${r.id}/logic.js`,`const spots=[\n ${h.join(',\n ')}\n];\nreturn {hits:()=>spots.filter(s=>!s.on||s.on())};`)}
  put(`floors/${fid}/walls.js`,walls.join('\n')||'// no walls')});
 const first=rooms.findIndex(r=>r.id===start);rooms.unshift(...rooms.splice(first,1));
 put('adventure.json',{id,title:M.title,subtitle:M.subtitle||'',stateVersion:1,identity:{...(M.place?{place:M.place}:{}),culture:M.culture||['human'],geography:M.geography||'temperate',context:M.context||['abandoned'],exceptions:[...COMMON.filter(([a])=>used.has(a)&&!M.exceptions?.some(e=>e[0]===a)),...(M.exceptions||[])].map(([asset,why])=>({asset,why}))},floors,rooms,connections:stairs.map(s=>({id:'stairs'+(s.i+1),rooms:[s.a,s.b]})),exits:[{id:'way-out',name:'Way out',...exit}]});
 put('artwork.json',[...used].filter(a=>a!=='walls').sort());put('test.mjs',play(M,ways,stairs,all));
 return{files,problems,notes,size:[W,H]};
}
/* pieces of railing round a hole, pier to pier */
const railing=([a,b,w,h])=>[[w,0,a+w/2,b],[w,0,a+w/2,b+h],[h,1,a,b+h/2],[h,1,a+w,b+h/2]].flatMap(([l,up,x,y])=>{const n=Math.ceil(l/240),s=l/n;return Array.from({length:n},(_,i)=>{const d=(i+.5)*s-l/2;return`place(L,'balustrade',${n1(up?x:x+d)},${n1(up?y+d:y)},{w:${R(s)+18},tone:'stone'${up?',rot:TAU/4':''}});`})}).join('\n');
/* a test that walks the whole dungeon: every door, secret, passage, stair and trap */
function play(M,ways,stairs,all){
 const out=[],seen=new Set([M.outside?'outside':M.entrance]),done=new Set(),used=new Set(),name=z=>M.levels[z].id;let z=all.get(M.entrance).z;
 const shot=new Set();for(;;){
  const w=ways.find(w=>w.z===z&&!done.has(w)&&(seen.has(w.a)||w.how.includes('secret')===false&&seen.has(w.b)&&!w.how.includes('rubble')));
  if(w){done.add(w);const fresh=[w.a,w.b].filter(k=>!seen.has(k));if(w.how.includes('secret'))out.push(`await d.ev("ENV.apply({action:'discover',ids:['${w.id}']});0");await d.rest(300);`);
   if(w.wide&&!fresh.length)continue;out.push(`await d.tap('${w.how.includes('rubble')?'mech-':''}${w.id}');await d.rest(1000);d.check('${w.id} ${fresh.length?'shows '+fresh[0]:'opens'}',${fresh.length?`await seen('${fresh[0]}')`:`await d.ev("ENV.object('${w.id}').state().o===1")`});`);fresh.forEach(k=>seen.add(k));continue}
  if(!shot.has(z)){shot.add(z);for(const r of all.values())if(r.z===z&&r.trap&&seen.has(r.id))out.push(`await spring('${r.id}-trap');`);for(const w of ways)if(w.z===z&&w.trap&&w.line.length)out.push(`await spring('${w.id}-trap');`);out.push(`await d.shot('${name(z)}');`)}
  const go=s=>{const down=all.get(s.a).z===z,[me,to]=down?[s.a,s.b]:[s.b,s.a];used.add(s);out.push(`await d.tap('${down?'down':'up'}-${me}-${to}');await d.rest(2600);d.check('the stairs lead to ${to}',await d.ev('ALL.room')==='${to}');`);seen.add(to);z=all.get(to).z};
  const here=stairs.filter(s=>seen.has(s.a)&&all.get(s.a).z===z||seen.has(s.b)&&all.get(s.b).z===z),fresh=here.find(s=>!used.has(s));if(fresh){go(fresh);continue}
  // back to a level where something is still shut
  const rest=[...ways.filter(w=>!done.has(w)&&(seen.has(w.a)||seen.has(w.b))).map(w=>w.z),...stairs.filter(s=>!used.has(s)&&(seen.has(s.a)||seen.has(s.b))).map(s=>all.get(seen.has(s.a)?s.a:s.b).z)].filter(t=>t!==z);if(!rest.length)break;
  const way=here.find(s=>Math.sign(rest[0]-z)===(all.get(s.a).z===z?1:-1));if(!way)break;go(way)}
 const lost=[...all.keys()].filter(k=>!seen.has(k));
 return`export default async d=>{\n const seen=id=>d.ev("!!ALL.seen['"+id+"']"),spring=async id=>{d.check(id+' shows nothing',await d.ev("Object.values(ALL.rooms).some(r=>r.mech?.['"+id+"']?.at==='hidden')&&!allHits().some(h=>h.id==='mech-"+id+"')"));await d.ev("BWB_MECH.act('"+id+"','set','sprung');0");await d.rest(500)};\n d.check('only the way in is known',await d.ev("Object.values(ALL.seen).filter(Boolean).length===1"));\n ${out.join('\n ')}\n d.check('every room was found',await d.ev("Object.values(ALL.seen).every(Boolean)")${lost.length?` /* not walked: ${lost.join(', ')} */`:''});\n};`}

export function writeDungeon(dir,{force=false}={}){
 const plan=path.join(dir,'dungeon.json');if(!fs.existsSync(plan))throw Error(`There is no ${plan}. Write it from the brief; scripts/fixtures/old-crypt/dungeon.json shows the form`);
 const{files,problems,notes,size}=planDungeon(read(plan),path.basename(path.resolve(dir)));return{...writePlanned(dir,files,'.dungeon',force),problems,notes,size}}
export{U,G,HOLLOW,TONES,MOTTLE,layLevel,wallRuns,rects};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=process.argv[2];if(!dir||dir.startsWith('-')){console.log('node dungeon.mjs <dungeon-folder> [--force]   the plan is <dungeon-folder>/dungeon.json');process.exit(1)}
 try{const r=writeDungeon(dir,{force:process.argv.includes('--force')});
  if(r.touched.length){console.log(`Nothing written. Changed by hand since the last time:\n  ${r.touched.join('\n  ')}\nGo on by hand, or give --force to lose those changes.`);process.exit(1)}
  if(r.kept.length)console.log('Your own test.mjs stays as it is.');for(const n of r.notes)console.log('LOOK  '+n);const same=copied(read(path.join(dir,'dungeon.json'))),wrong=[...(same?[same]:[]),...r.problems,...findLayout(dir)];for(const l of wrong)console.log('WRONG  '+l);
  console.log(`${r.size.map(v=>v/60).join(' x ')} squares. `+(wrong.length?`${wrong.length} to put right in dungeon.json`:'Everything stands where it should. Next: build.mjs, then test.mjs'));process.exit(wrong.length?1:0)
 }catch(e){console.log(process.env.DEBUG?e.stack:e.message);process.exit(1)}}
