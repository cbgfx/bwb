// Finds what is in the wrong place: roofs that overlap, stand on a road or turn their back on it, pieces that stand in each other,
// anything in the way of a door, a stair or a road, torches nobody can put out. It reads room.json and runs the art scripts (site.mjs).
//   node check-layout.mjs <dungeon-folder>
// Every map test runs it, and every finding FAILS the test. Move the piece. Only when the finding is truly meant, write it down with its reason in
// <dungeon-folder>/layout.json:  {"accepted":[{"finding":"<the text, copied exactly>","why":"<what a player sees there and why it is right>"}]}
// The text holds the position, so a piece that moves is judged again.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {readSite} from './site.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url)),read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
// lies flat, hangs on a wall or stands on a table: never in the way
export const FLAT=/rug|carpet|window|door|wallTorch|^torch$|sign|awning|flowers|fern|grass|pelt|glass|bread|platter|cuttingBoard|cheese|candle|candelabra|oilLamp|magicLamp|tankard|bottles|scale|tray|cards|puddle|scatter|inlay|conduit|stain|^skis$|snowshoes|net$|^rubble$|runner|dais|grille|vines|litter|moss|banner|tapestry|hanging|snowdrift|arrowSlit|frame|crack|web|bone|papers|books|chalk|rune|circle|platform|bridge|murderHole|^(greatSeal|spellScar|sparringRing|stakeDitch|wallBreach|courtSun|starFloor|patternBorder|mineRails|slabRoad|courtTiles|sandGarden|cartRuts|goatTrack|cutSteps|ashDrift|tideLine|streetDrain|sewer.*|sludgePool|floorHole|meditationMat|patchedBlanket|chimneyPots|boardwalk|stiltBase|shadeCloth|hammock|laundryLine|dryingLine|openHut|royalPortrait|trophyHead|orcHanging|flowerBox|tallyWall|guildShields|stageCurtain|woodBalcony|tackWall|summonRing|riverFord|mountainStream|waterfall|vegPlot|roseBed|wheatField|wrestlingRing|honourSteps|grandStair|chiefPlace|theatreStage|terraceEdge|ragCurtain|fadedRug|hangingHams|spilledDrawer|chasmEdge|lavaEdge|cliffEdge|shipHatch)$/i;
const PLANT=/tree(?!t)|willow|birch|bush|pine|shrub|brambles|reeds|livingRoots|cypress|mangrove|cactus|bananaPlant|giantFlower|junglePlants|duneGrass|topiary|^hedge$/i,ROOF=/roof$|^(mushroomHouse|smokehouse)$/i;
const TOPLESS=/^(displayTable|tailorTable|vanityTable|poisonTable|tollTable)$/;   // nobody sits round these
const SEAT=/^(chair|stool|elvenChair)$|chair$|stool$/i,TOP=/table|desk|counter|stall|shelf|shelves|cabinet|bench|case$/i,HEAP=/stall|sack|crate|barrel|basket|cask|butt$|coal|firewood|logs|hay|rubble|jars|bales|net$|bloodstain/i;
// too high to stand before a window, and what people sit on
const BED=/^(bed|doubleBed|fourPosterBed|bunkBed|elvenBed|royalBed|dwarfBed|orcBed|patchBed|wornBed|narrowBed|silkCanopy)$/,TALL=/^(bookcase|curvedShelf|wardrobe|cabinet|clothesRack|apothecaryShelf|goodsShelf|scrollRack|weaponRack|spearRack|instrumentRack|archiveShelf|kitShelf|pantryShelf|partsDrawers|trophyCase|longClock)$/,REST=/^(?!.*work|gem|tinker|automaton|potting|carpenter|kneeling).*(chair|stool|bench|couch|sofa|settle)$/i;
// what grows needs open ground under its whole crown. Reeds and willows may lean over water
const CROWN=/tree(?!t)|willow|birch|bush|pine|shrub|bananaPlant/i;
const SIZES=new Set(['w','l','d','h','r','size']);   // sizeOf knows these
const KNOWN=new Set(['heat','rot','scale','v','unique','shadow','cast','size','reuse']);
/* ---- geometry: every piece is a convex outline, so a turned house is measured as it stands ---- */
const at=(m,[x,y])=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
export const turned=(x,y,w,h,rot=0,m=[1,0,0,1,0,0])=>{const c=Math.cos(rot),s=Math.sin(rot);return[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([u,v])=>at(m,[x+u*c-v*s,y+u*s+v*c]))};
export const round=(x,y,r,m)=>Array.from({length:12},(_,i)=>at(m||[1,0,0,1,0,0],[x+Math.cos(i*Math.PI/6)*r,y+Math.sin(i*Math.PI/6)*r]));
/* a shelf bent to a round wall: straight in front, round at the back */
const bent=(o,m)=>{const R=o.wall||330,h=(o.l||210)/R/2,p=(r,a)=>at(m,[Math.sin(a)*r,R-21-Math.cos(a)*r]);return[[R-38,h],[R-38,-h],...[-1,-.6,-.2,.2,.6,1].map(k=>[R-4,k*h])].map(([r,a])=>p(r,a))};
/* how deep two outlines reach into each other: 0 or less when they do not touch */
export function depth(a,b){let least=Infinity;for(const[p,q]of[[a,b],[b,a]])for(let i=0;i<p.length;i++){const[x,y]=p[i],[X,Y]=p[(i+1)%p.length],l=Math.hypot(X-x,Y-y);if(l<.01)continue;const nx=(Y-y)/l,ny=(x-X)/l,s=o=>o.map(v=>v[0]*nx+v[1]*ny),A=s(p),B=s(q);least=Math.min(least,Math.min(Math.max(...A),Math.max(...B))-Math.max(Math.min(...A),Math.min(...B)));if(least<=0)return least}return least}
const middle=p=>[p.reduce((s,v)=>s+v[0],0)/p.length,p.reduce((s,v)=>s+v[1],0)/p.length];
const pieces=(pts,w)=>pts.slice(1).map((b,i)=>{const a=pts[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);return l<1?null:{core:turned((a[0]+b[0])/2,(a[1]+b[1])/2,l,w/2,Math.atan2(b[1]-a[1],b[0]-a[0])),poly:turned((a[0]+b[0])/2,(a[1]+b[1])/2,l,w,Math.atan2(b[1]-a[1],b[0]-a[0])),a,b,angle:Math.atan2(b[1]-a[1],b[0]-a[0])}}).filter(Boolean);
const toLine=([x,y],{a,b})=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t)};
/* the widest way left past a piece on a stretch of road */
function roomBeside(poly,{a,b,poly:strip},w){if(depth(poly,strip)<=0)return Infinity;const l=Math.hypot(b[0]-a[0],b[1]-a[1]),s=poly.map(p=>((p[0]-a[0])*-(b[1]-a[1])+(p[1]-a[1])*(b[0]-a[0]))/l);return Math.max(Math.min(...s)+w/2,w/2-Math.max(...s))}
/* the angle between two directions when a quarter turn makes no difference, in degrees */
const skew=(a,b)=>{const q=Math.PI/2,d=((a-b)%q+q)%q;return Math.min(d,q-d)*180/Math.PI};
/* how far two pieces may share ground before it looks wrong: heaped goods lean on each other, a seat slides under a table, small things stand on it */
const narrow=p=>Math.min(...p.map((a,i)=>{const n=[a,p[(i+1)%p.length]];const l=Math.hypot(n[1][0]-n[0][0],n[1][1]-n[0][1]);return l<1?Infinity:p.length>4?l*3.8:l}));
function clash(a,b){
 if(a.id==='hearth'&&b.id==='hearth')return false;
 const d=depth(a.poly,b.poly);if(d<=8)return false;
 for(const[s,t]of[[a,b],[b,a]]){if(SEAT.test(s.id)&&TOP.test(t.id)&&!inside(s.at,t.poly))return false;if(TOP.test(t.id)&&!SEAT.test(s.id)&&!TALL.test(s.id)&&!BED.test(s.id)&&inside(s.at,t.poly)&&narrow(s.poly)<narrow(t.poly)*.9)return false}
 return d>Math.max(14,Math.min(narrow(a.poly),narrow(b.poly))*(HEAP.test(a.id)||HEAP.test(b.id)?.5:.3))}
const WALL=15,FIRE=/^(brazier|fireBowl|standingTorch)$/,wetIn=(p,[x,y])=>{let s=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const[a,b]=p[i],[c,d]=p[j];if(b>y!==d>y&&x<(c-a)*(y-b)/(d-b)+a)s=!s}return s};
export const inside=([x,y],p)=>{let s=0;for(let i=0;i<p.length;i++){const[a,b]=p[i],[c,d]=p[(i+1)%p.length],k=(c-a)*(y-b)-(d-b)*(x-a);if(k*s<0)return false;if(k)s=k}return true};
/* the older props list their size with the shadow; this is the piece itself. One number: it is round */
const BODY={militaryTent:[210,154],brazier:74,waterButt:52,sack:40,stool:38,lantern:18,crate:[50,50],chest:[64,42],woodpile:[150,44],toolRack:[112,24],dresser:[130,35]};
export function sizeOf(a,o,part){if(a.id==='shipMast')return[34,34];   // its yard and sail hang overhead
 let[w,h]=BODY[a.id]&&!part?[BODY[a.id],BODY[a.id]].flat().slice(0,2):part?a.components?.find(c=>c.id===part)?.dimensions||a.dimensions:a.footprint||a.dimensions.map(v=>v*.9);   // a piece without a footprint has a margin for its shadow round it
 if(o.r)w=h=o.r*2;else if(typeof o.size==='number')w=h=o.size;else{if(o.w)w=o.w;if(o.l&&!o.w)w=o.l;if(o.d||o.h)h=o.d||o.h}if(/^(chair|stool)$/.test(a.id))w=h=40;const k=o.scale||1;return[w*k,h*k]}

/* Where a stream runs under the rock beside it and out again. It may rise from the rock or end in it, and a pool may lie against it.
   p: the outline of the water, caves: the outlines of the rock. It may also run close along the rock: only 12 units
   or more under it count. Returns the deepest place of each such stretch of the bank */
export function underRock(p,caves){
 const bank=p.flatMap((a,i)=>{const b=p[(i+1)%p.length],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/10));return Array.from({length:n},(_,k)=>[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n])});
 const round=bank.length*10,area=Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0)/2);
 if(area/(round/2)>90)return[];   // wider than a stream
 const crossings=([x,y])=>caves.reduce((n,l)=>n+l.reduce((k,a,i)=>{const b=l[(i+1)%l.length];return k+((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])},0),0),dry=bank.map(q=>crossings(q)%2===0),first=dry.indexOf(false),out=[];
 if(first<0)return out;
 for(let i=0;i<bank.length;i++){const at=k=>bank[(first+k)%bank.length];if(!dry[(first+i)%bank.length])continue;let j=i;while(dry[(first+j)%bank.length])j++;
  // along one bank it goes in and comes out the same way; round the end of a stream it turns back
  const u=[at(i)[0]-at(i-1+bank.length)[0],at(i)[1]-at(i-1+bank.length)[1]],v=[at(j)[0]-at(j-1)[0],at(j)[1]-at(j-1)[1]];
  if(u[0]*v[0]+u[1]*v[1]>0){let deep=12,worst=null;for(let k=i;k<j;k++){const d=Math.min(...caves.flatMap(l=>l.map((a,n)=>toLine(at(k),{a,b:l[(n+1)%l.length]}))));if(d>deep){deep=d;worst=at(k)}}if(worst)out.push(worst)}i=j}
 return out;
}
/* Can everybody walk everywhere? The floor in cells of 10; a person needs 40 units. What the walls join, furniture must not part.
   Chairs are pushed aside and plants pushed through. Returns [door, piece in the way] */
function shutIn(f,walls,things,spots){
 const C=10,W=Math.ceil(f.w/C),H=Math.ceil(f.h/C),base=new Uint8Array(W*H);
 const put=(g,p,v)=>{const x=p.map(q=>q[0]),y=p.map(q=>q[1]),i0=Math.max(0,Math.floor((Math.min(...x)-20)/C)),i1=Math.min(W-1,Math.ceil((Math.max(...x)+20)/C)),j0=Math.max(0,Math.floor((Math.min(...y)-20)/C)),j1=Math.min(H-1,Math.ceil((Math.max(...y)+20)/C));
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const q=[i*C+5,j*C+5];if(inside(q,p)||p.some((a,k)=>toLine(q,{a,b:p[(k+1)%p.length]})<19))g[j*W+i]=v}};
 for(const p of walls)put(base,p,1);
 const parts=g=>{const l=new Int32Array(W*H);let n=0;for(let s=0;s<l.length;s++)if(!g[s]&&!l[s]){l[s]=++n;const q=[s];while(q.length){const c=q.pop(),x=c%W;for(const e of[x&&c-1,x<W-1&&c+1,c>=W&&c-W,c<W*(H-1)&&c+W])if(e!==false&&e>=0&&!g[e]&&!l[e]){l[e]=n;q.push(e)}}}return l};
 const near=(l,[x,y])=>{let best=0,far=1e9;for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){const X=Math.floor(x/C)+i,Y=Math.floor(y/C)+j,v=X>=0&&Y>=0&&X<W&&Y<H?l[Y*W+X]:0;if(v&&i*i+j*j<far){far=i*i+j*j;best=v}}return best};
 const full=l=>{const g=base.slice();for(const t of l)put(g,t.poly,1);return parts(g)},free=parts(base),now=full(things),groups=new Map(),out=[];
 for(const s of spots){const k=near(free,s.at);if(k)(groups.get(k)||groups.set(k,[]).get(k)).push({...s,part:near(now,s.at)})}
 for(const g of groups.values()){const c=new Map();for(const s of g)c.set(s.part,(c.get(s.part)||0)+(s.part?1:0));const main=[...c].sort((a,b)=>b[1]-a[1])[0]?.[0];if(!main)continue;
  for(const part of new Set(g.map(s=>s.part))){if(!part||part===main)continue;const lost=g.filter(s=>s.part===part),from=g.find(s=>s.part===main);
   const beside=t=>{const x=t.poly.map(q=>q[0]),y=t.poly.map(q=>q[1]),i0=Math.max(0,Math.floor((Math.min(...x)-50)/C)),i1=Math.min(W-1,Math.ceil((Math.max(...x)+50)/C));let A=0,B=0;for(let j=Math.max(0,Math.floor((Math.min(...y)-50)/C));j<=Math.min(H-1,Math.ceil((Math.max(...y)+50)/C));j++)for(let i=i0;i<=i1;i++){const v=now[j*W+i];if(v===part)A=1;if(v===main)B=1}return A&&B};
   const by=things.filter(beside).find(t=>{const l=full(things.filter(u=>Math.hypot(u.at[0]-t.at[0],u.at[1]-t.at[1])>30));return near(l,lost[0].at)===near(l,from.at)});
   out.push([lost.map(s=>s.name),by?.label])}}
 return out}
// what lies or grows in a wood by itself, or is hung in a tree on purpose, may be under its crown
const WILD=/log|stump|rock|stone|boulder|branch|root|mushroom|cairn|nest|lantern|swing|ladder|grave|fern|ivy|hedge/i;
// what a flame above it would set on fire
const BURNS=/table|desk|bed$|bedroll|couch|sofa|chair|bench|stool|tent|crate|barrel|basket|sack|hay|straw|book|shelf|wardrobe|cabinet|dresser|rack|loom|curtain|canopy|stall|cart|wagon|firewood|woodpile/i;
/* tents, and the way left free between the pegs of two of them */
const TENT=/^(militaryTent|hideTent|hideLongTent)$/,TENT_WALK=40;
/* notes: what may be meant, but is worth a second look. They are printed and fail nothing */
export function findLayout(dir,notes=[]){
 const site=fs.existsSync(path.join(dir,'adventure.json'))?readSite(dir):null;if(!site)return[];
 const man=new Map(read(path.join(HERE,'../library/manifest.json')).assets.map(a=>[a.id,a])),out=[...site.problems],R=Math.round;
 for(const f of site.floors){
  const F=site.floors.length>1?f.id+': ':'',rooms=site.rooms.filter(r=>r.floor===f.id),things=[],roofs=[],doors=[],stairs=[],roads=[],walls=[],masses=[],lights=[];let paved=0;const laid=[],water=[],banks=[],caves=[],bridges=[],bodies=[],laidWalls=[],flat=[],torches=[],boards=[],small=[],panes=[],seats=[];
  const add=(id,name,x,y,rot,o,m,where,part)=>{
   const a=man.get(id);if(!a)return;const q=at(m,[x,y]),turn=(rot||0)+Math.atan2(m[1],m[0]),label=`${name} (${R(q[0])}, ${R(q[1])})`;
   if(a.type==='prop'&&Object.keys(a.parameters||{}).length)for(const k of Object.keys(o))if(!KNOWN.has(k)&&!Object.hasOwn(a.parameters,k))out.push(`${F}${label}: ${id} has no option "${k}", so it does nothing. It knows ${Object.keys(a.parameters).join(', ')}`);
   if(a.type==='prop')for(const[k,v]of Object.entries(o)){const p=Object.hasOwn(a.parameters||{},k)?a.parameters[k]:null;if(p&&v!==undefined&&(p.kind==='bounded'?!(Number.isFinite(v)&&v>=p.min&&v<=p.max&&(!p.integer||Number.isInteger(v))):p.kind==='enum'&&!p.values.some(q=>JSON.stringify(q)===JSON.stringify(v))))out.push(`${F}${label}: ${id} cannot take ${k}: ${JSON.stringify(v)}, so it is drawn as ${JSON.stringify(p.default)}. It takes ${p.kind==='bounded'?`${p.integer?'a whole number':'a number'} from ${p.min} to ${p.max}`:p.values.map(q=>JSON.stringify(q)).join(', ')}`)}
   const own=!/\//.test(where)||/\/placement-/.test(where);if(a.light&&!part)lights.push({id,label,at:q,script:!own,reach:Math.max(90,...(a.footprint||[]).map(v=>v/2))});
   // sizeOf knows a size in units. A size with a name (a large cage) is asked of the artwork itself
   const units=q=>SIZES.has(q)&&typeof o[q]==='number';
   const more=part||a.type!=='prop'||!Object.keys(o).some(q=>q==='size'?!units(q):!KNOWN.has(q)&&!units(q))?[0,0]:site.grow(id,{...Object.fromEntries(Object.entries(o).filter(([q])=>!units(q))),__plain:Object.fromEntries(Object.entries(a.parameters||{}).map(([q,p])=>[q,p.default]))});
   const[w,h]=sizeOf(a,o).map((v,i)=>v+more[i]*(o.scale||1)),k=Math.hypot(m[0],m[1]);if(id==='noticeBoard')boards.push({label,front:turned(q[0]-Math.sin(turn)*(h/2+34)*k,q[1]+Math.cos(turn)*(h/2+34)*k,w*k*.8,60*k,turn),at:q});
   if(/^(window|elvenWindow|roundWindow|brassWindow)$/.test(id)&&!part&&!panes.some(p=>Math.hypot(p.at[0]-q[0],p.at[1]-q[1])<40))panes.push({at:q,elven:id==='elvenWindow',poly:turned(q[0],q[1],w*k*.8,130*k,turn)});
   if(REST.test(id)&&!part)seats.push({label,at:q,near:turned(q[0],q[1],w*k+150,h*k+150,turn)});
   if(/bridge/i.test(id))bridges.push(turned(q[0],q[1],w*k,h*k,turn));
   if(/\//.test(where)&&!part&&!/rug|carpet|runner|stain|puddle|dais|platform|bridge/i.test(id))flat.push({label,poly:turned(q[0],q[1],w*k*.8,h*k*.8,turn),at:q});
   if(id==='snowdrift'&&f.open)out.push(`${F}${label} is painted snow. Leave it out: the Snow weather covers the ground by itself, and it goes when the weather clears`);
   if(id==='wallTorch')torches.push({label,at:q,rot:turn});
   if(part||FLAT.test(id))return;
   if(ROOF.test(id)){if(id==='hippedRoof'&&(Math.max(w,h)*k<330||Math.min(w,h)*k<240))small.push(`${F}${label} is ${(w*k/60).toFixed(1)} x ${(h*k/60).toFixed(1)} squares: too small to live in beside the buildings the players enter. A house is at least 5.5 x 4 squares; streetHouses makes them so`);
    roofs.push({label,poly:o.r?round(q[0],q[1],o.r):turned(q[0],q[1],(w+16)*k,(h+16)*k,turn),turn,round:!!o.r||id==='conicalRoof',at:q});return}
   things.push({id,label,poly:id==='curvedShelf'?bent(o,[Math.cos(turn)*k,Math.sin(turn)*k,-Math.sin(turn)*k,Math.cos(turn)*k,...q]):(o.r||typeof BODY[id]==='number')&&!PLANT.test(id)?round(q[0],q[1],(o.r?o.r*(o.scale||1):w/2)*k):turned(q[0],q[1],w*k,h*k,turn),plant:PLANT.test(id),span:[w*k,h*k],hollow:!!o.corner,where,at:q,rot:turn,object:!/\//.test(where)})};
  for(const r of rooms){
   const zone=r.shape||(r.area?[r.area]:[]),raw=r;
   // two kinds of artwork cannot simply stand in a room, and the build stops at them: ground and wall painters, and things made of parts
   for(const o of[...raw.objects||[],...raw.placements||[]]){const a=man.get(o.asset),at=`${F}${r.id}: ${o.name||o.asset} (${o.x}, ${o.y})`;if(!a||o.part||/^(door|window|wall|secretDoor|gate)$/.test(o.kind||''))continue;
    if(a.type==='legacy-painter'&&a.id!=='cobbles')out.push(`${at} cannot stand in room.json: call ${a.id}(L,...) in an art file. find-asset.mjs ${a.id} shows how`);
    else if(a.type==='assembly')out.push(`${at} is made of parts: give one entry with "part":"${a.components[0].id}"${a.components.length>1?' and one for each of '+a.components.slice(1).map(c=>c.id).join(', '):''}`)}
   for(const o of raw.objects||[]){if(o.kind==='door'||/^(secretDoor|gate)$/.test(o.kind||'')){doors.push({name:o.name||o.id,x:o.x,y:o.y,rot:o.rot||0,room:r.id,secret:o.kind==='secretDoor',stone:o.wall!=='timber',len:o.len||96,leaf:o.kind==='door'&&!o.pair,swing:o.swing||1});continue}if(o.kind==='window'||o.kind==='wall'||!Number.isFinite(o.x))continue;
    add(o.asset,o.name||o.asset,o.x,o.y,o.rot,o.options||{},[1,0,0,1,0,0],r.id,o.part)}
   for(const l of r.lamps||[])lights.push({lamp:!!(l.flame||l.name),steady:!(l.flame||l.name),at:[l.x,l.y]});
   for(const a of r.assemblies||[])things.push({id:'hearth',label:`${a.name||'Hearth'} (${a.x}, ${a.y})`,poly:turned(a.x-13*Math.sin(a.rot||0),a.y+13*Math.cos(a.rot||0),a.w||150,a.d||104,a.rot),at:[a.x,a.y],where:r.id});
   for(const m of r.mechanisms||[])if(m.type==='lights'){for(const l of m.lights||[])lights.push({lamp:true,at:[l.x,l.y]});const n=(m.lights||[]).filter(l=>l.flame).length;if(n>1)out.push(`${F}${r.id}: "${m.name||m.id}" switches ${n} flames with one click. Give the room lamps:[{x,y,flame:true}] instead: each can then be put out by itself`)}
   if(zone.length)for(const o of raw.objects||[])if(o.kind!=='door'&&o.kind!=='secretDoor'&&o.kind!=='window'&&o.kind!=='wall'&&Number.isFinite(o.x)&&!zone.some(q=>o.x>=q[0]-1&&o.x<=q[0]+q[2]+1&&o.y>=q[1]-1&&o.y<=q[1]+q[3]+1))out.push(`${F}${r.id}: ${o.name||o.asset} (${o.x}, ${o.y}) lies outside its room`);
  }
  for(const n of f.notes){
   if(n.kind==='prop')add(n.name,n.name,n.x,n.y,n.o.rot,n.o,n.m,n.source);
   else if(n.kind==='part')add(n.name,n.name,n.x,n.y,n.o.rot,n.o,n.m,n.source,n.part);
   else if(n.kind==='stair'){const q=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(p=>at(n.m,p)),top=n.y-n.h,body=n.name==='stairs'?q(n.x,top+24,n.w,n.h):q(n.x-9,top,n.w+18,n.h);
    const low=n.name==='stairs'?n.y+24:n.y;stairs.push({label:`${n.name} (${R(middle(body)[0])}, ${R(middle(body)[1])})`,poly:body,foot:n.down?q(n.x+6,top-60,n.w-12,58):q(n.x+6,low+2,n.w-12,58),end:n.down?'top':'foot'})}
   else if(n.kind==='road'&&n.pts.length>1){const pts=n.pts.map(p=>at(n.m,p)),out=([x,y])=>x<30||y<30||x>f.w-30||y>f.h-30;roads.push({label:n.name,w:n.w,through:out(pts[0])||out(pts.at(-1)),parts:pieces(pts,n.w)})}
   else if(n.kind==='house'){const q=at(n.m,[n.x,n.y]),k=Math.hypot(n.m[0],n.m[1]),turn=Math.atan2(n.m[1],n.m[0]);roofs.push({label:`${n.name} (${R(q[0])}, ${R(q[1])})`,poly:turned(q[0],q[1],n.w*k,n.h*k,turn),turn,round:false,at:q})}
   else if(n.kind==='mass'){const poly=n.name==='castleWall'?pieces([n.a,n.b].map(p=>at(n.m,p)),n.w)[0]?.poly:n.r?round(n.x,n.y,n.r,n.m):turned(n.x,n.y,n.w,n.h,0,n.m);if(poly)masses.push({label:n.name,poly})}   // a wall without length is no wall
   else if(n.kind==='wall')walls.push(...pieces(n.closed?[...n.pts,n.pts[0]]:n.pts,24));
   else if(n.kind==='cave')caves.push(...n.loops.map(l=>l.map(p=>at(n.m,p))));
   else if(n.kind==='water'){const p=n.pts.map(p=>at(n.m,p));if(![[1,1],[f.w-1,1],[f.w-1,f.h-1],[1,f.h-1]].every(q=>wetIn(p,q))){water.push(p);if(n.bank)banks.push(p)}}   // a sea or void under the whole map has its land painted over it
   else if(n.kind==='bridge')bridges.push(turned(n.x,n.y,n.l+20,n.w+20,n.rot,n.m));
   else if(n.kind==='body'){const[a,b]=[at(n.m,n.a),at(n.m,n.b)],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l>1){if(n.v0===0)laidWalls.push({a,b,u:[(b[0]-a[0])/l,(b[1]-a[1])/l]});const x=(b[1]-a[1])/l,y=(a[0]-b[0])/l,g=v=>[a,b].map(p=>[p[0]+x*v,p[1]+y*v]),[p,q]=g(n.v0),[r,s]=g(n.v1);bodies.push([p,q,s,r])}}
   else if(n.kind==='paving'){laid.push(turned(n.x+n.w/2,n.y+n.h/2,n.w,n.h,0,n.m));paved+=Math.max(0,Math.min(f.w,n.x+n.w)-Math.max(0,n.x))*Math.max(0,Math.min(f.h,n.y+n.h)-Math.max(0,n.y))}
  }
  // engine/light.js, snowOn(): earth shows through lying snow by its red. Under a difference of 8 to green it is buried like a meadow, from 23 on it stays open
  for(const n of f.notes)if(n.kind==='road'){const red=n.tone&&Math.min(...n.tone.map(c=>c[0]-c[1]));if(f.open&&/^snow/.test(f.weather)&&red<15)out.push(`${F}the ${n.name} at (${R(at(n.m,n.pts[0])[0])}, ${R(at(n.m,n.pts[0])[1])}) disappears under the snow this map starts with: its colour is too grey. Leave out "tone", or make its red at least 20 higher than its green`);}
  // upstairs the floor below stays in sight
  const down=site.floors.find(g=>g.level===f.level-1&&g.level>=0&&g.open&&g.w===f.w&&g.h===f.h);
  if(down&&f.open&&!f.below)out.push(`${F}the floor below disappears. Add "below":"${down.id}" to this floor in adventure.json: it then shows live wherever this floor paints nothing. Paint only what is solid up here`);
  if(f.below&&f.level>0){for(const n of new Set(f.notes.filter(n=>n.kind==='ground'||n.kind==='road').map(n=>n.name)))out.push(`${F}${n} is painted over the floor below. "below" already shows it; remove it from this floor`);
   if(paved>f.w*f.h*.7)out.push(`${F}paving hides the floor below`);
   for(const n of f.notes)if(n.kind==='prop'&&ROOF.test(n.name)&&down?.notes.some(q=>q.name===n.name&&Math.hypot(q.x-n.x,q.y-n.y)<60))out.push(`${F}${n.name} (${R(n.x)}, ${R(n.y)}) is painted again. "below" already shows it; remove it from this floor`)}
  // roofs
  roofs.forEach((a,i)=>{for(const b of roofs.slice(i+1))if(depth(a.poly,b.poly)>3)out.push(`${F}${a.label} and ${b.label} overlap: two houses cannot share the same ground`);
   for(const b of things)if(!b.plant&&depth(a.poly,b.poly)>6)out.push(`${F}${b.label} stands under ${a.label}`);
   for(const b of masses)if(depth(a.poly,b.poly)>3)out.push(`${F}${a.label} stands in the ${b.label}`);
   if(walls.some(w=>depth(a.poly,w.poly)>10&&!inside(middle(w.poly),a.poly)))out.push(`${F}${a.label} cuts through a wall`);
   for(const r of roads)if(r.parts.some(p=>depth(a.poly,p.poly)>4))out.push(`${F}${a.label} stands on the ${r.label} that passes it`)});
  // a settlement: houses stand along streets, and are as big as houses
  if(roofs.length>=3)out.push(...small);
  if(roofs.length>=4){
   const lines=roads.flatMap(r=>r.parts.map(p=>({...p,w:r.w})));
   if(!lines.length)out.push(`${F}${roofs.length} houses and no street. Give the streets once and use street(L,STREETS) and streetHouses(L,STREETS): the houses line up by themselves`);
   else for(const a of roofs)if(!a.round&&a.at[0]>0&&a.at[1]>0&&a.at[0]<f.w&&a.at[1]<f.h){const near=lines.map(l=>({l,d:toLine(a.at,l)})).sort((x,y)=>x.d-y.d)[0],off=skew(a.turn,near.l.angle),beside=roofs.some(b=>b!==a&&!b.round&&Math.hypot(b.at[0]-a.at[0],b.at[1]-a.at[1])<420&&lines.some(l=>toLine(b.at,l)<toLine(a.at,l)&&skew(b.turn,l.angle)<=12)&&skew(a.turn,b.turn)<=12);
    if(off>12&&!beside)out.push(`${F}${a.label} is turned ${R(off)} degrees away from its street. Houses line up with the street, give or take 10 degrees`);
    if(near.d-near.l.w/2>560&&Math.min(...a.poly.map((p,i)=>toLine(middle([p,a.poly[(i+1)%a.poly.length]]),near.l)))-near.l.w/2>440)out.push(`${F}${a.label} stands ${R((near.d-near.l.w/2)/60)} squares from the nearest street: nobody could reach it`)}
   if(paved>f.w*f.h*.45)out.push(`${F}paving covers ${R(100*paved/f.w/f.h)}% of the floor. A town stands on trodden earth and grass; pave what someone would have paid for`);
  }
  // furniture
  things.forEach((a,i)=>things.slice(i+1).forEach(b=>{const green=t=>t.plant&&t.id!=='hedge';if(a.hollow||b.hollow||green(a)||green(b)||a.plant&&b.plant||a.id==='balustrade'&&b.id==='balustrade')return;if(clash(a,b))out.push(`${F}${a.label} and ${b.label} stand in each other`)}));
  const solid=things.filter(t=>!t.hollow);
  /* every door of a floor opens out of its room, or every door opens into it. Out is outdoors (a porch counts as outdoors), else the side with more doors: a corridor or hall.
     A door between two rooms with equally many doors has no out; double doors and secret doors are not judged */
  {const leaves=doors.filter(d=>d.leaf&&Number.isFinite(d.x)&&Number.isFinite(d.y)),on=(d,s)=>[d.x-Math.sin(d.rot)*45*s,d.y+Math.cos(d.rot)*45*s],within=(q,[x,y,w,h])=>q[0]>=x&&q[0]<=x+w&&q[1]>=y&&q[1]<=y+h;
   const roomAt=q=>f.open&&f.indoors.length&&!f.indoors.some(z=>within(q,z))?null:rooms.find(r=>(r.shape||(r.area?[r.area]:[])).some(z=>within(q,z)))||null,porch=r=>!r||r.id==='outside'||/porch|vestibule/i.test(r.id+' '+(r.name||''));
   const count=new Map();for(const d of doors)for(const s of[-1,1]){const r=roomAt(on(d,s));if(r)count.set(r,(count.get(r)||0)+1)}
   const ways=[];for(const d of leaves){const a=roomAt(on(d,-1)),b=roomAt(on(d,1)),A=porch(a)?a?98:99:count.get(a),B=porch(b)?b?98:99:count.get(b);if(a!==b&&A!==B)ways.push({d,out:Math.sign(d.swing)===(B>A?1:-1)})}
   const outward=ways.filter(w=>w.out),inward=ways.filter(w=>!w.out),odd=inward.length>outward.length?outward:inward,most=odd===inward?'out of':'into';
   for(const{d}of odd)out.push(`${F}${d.name} (${R(d.x)}, ${R(d.y)}) opens ${most==='into'?'out of':'into'} its room, and most doors here open ${most} theirs. All doors open the same way: give it "swing":${-Math.sign(d.swing)}`)}
  // a torch hangs on masonry: in a doorway it floats in the air
  for(const o of[...rooms.flatMap(r=>(r.objects||[]).filter(o=>o.asset==='wallTorch')),...f.notes.filter(n=>n.kind==='prop'&&n.name==='wallTorch')]){
   const d=doors.find(d=>{const u=o.x-d.x,v=o.y-d.y,c=Math.cos(d.rot),s=Math.sin(d.rot);return Math.abs(Math.sin((o.rot||0)-d.rot))<.5&&Math.abs(u*c+v*s)<d.len/2+6&&Math.abs(v*c-u*s)<54});
   if(d)out.push(`${F}Wall torch (${R(o.x)}, ${R(o.y)}) hangs in the doorway of ${d.name}. Move it along the wall`)}
  for(const d of doors){const zone=turned(d.x,d.y,52,154,d.rot);
   // the stones of a wall lie one way: small ones to its line, big ones away from it. The panel has to lie as its wall does on both sides
   if(d.secret&&d.stone){const c=Math.cos(d.rot),n=Math.sin(d.rot),own=p=>{const x=p[0]-d.x,y=p[1]-d.y;return[x*c+y*n,y*c-x*n]},through=laidWalls.map(w=>[own(w.a),own(w.b)]).filter(([p,q])=>Math.abs(p[0]-q[0])<30&&Math.min(p[1],q[1])<-60&&Math.max(p[1],q[1])>60).map(([p])=>p[0]),   // a wall that crosses this one hides what changes beyond it
     ends=laidWalls.filter(w=>[w.a,w.b].some(p=>{const x=p[0]-d.x,y=p[1]-d.y,u=x*c+y*n;return Math.abs(u)<d.len/2+130&&!through.some(t=>t*u>0&&Math.abs(t)<Math.abs(u)+25)&&Math.abs(Math.abs(x*n-y*c)-21)<8})&&Math.abs(w.u[0]*c+w.u[1]*n)>.99);
    const wrong=ends.filter(w=>w.u[0]*c+w.u[1]*n<0);if(wrong.length)out.push(`${F}${d.name} shows: ${wrong.length<ends.length?'the stones of the wall change sides close to it. Paint that whole wall as one run with a gap':`its stones lie the other way round than its wall. Turn it to rot ${(Math.atan2(-n,-c)).toFixed(4)}`}`)}
   if(d.secret&&[...bodies,...walls.map(w=>w.core||w.poly)].some(b=>depth(turned(d.x,d.y,d.len-16,12,d.rot),b)>8))out.push(`${F}${d.name} does not lie in its gap: the wall runs on behind it. Its middle is the middle of the gap, and the gap is ${d.len} wide`);
   for(const a of[...solid,...roofs])if(depth(a.poly,zone)>12)out.push(`${F}${a.label} is in the way of ${d.name}`);
   for(const s of stairs)if(depth(s.poly,turned(d.x,d.y,60,158,d.rot))>4)out.push(`${F}${s.label} begin right at ${d.name}. Leave 5 ft of floor between a door and a stair`)}
  {const spots=[...doors.flatMap(d=>[-1,1].map(s=>({name:d.name,at:[d.x-Math.sin(d.rot)*52*s,d.y+Math.cos(d.rot)*52*s]}))),...stairs.map(s=>({name:s.label,at:middle(s.foot)}))];
   const way=solid.filter(t=>!SEAT.test(t.id)&&(!t.plant||t.id==='hedge'));
   if(spots.length>2)for(const[names,by]of shutIn(f,[...bodies,...walls.map(w=>w.core),...masses.map(m=>m.poly)],way,spots))out.push(`${F}nobody can walk to ${[...new Set(names)].slice(0,4).join(', ')}${names.length>4?' and more':''}: ${by?by+' fills the way':'furniture fills the way'}. Leave a square to pass`)}
  if(f.open&&roads.some(r=>r.label==='snowPath'))out.push(`${F}snowPath paints snow that stays when the weather clears. Use dirtPath: under the Snow weather it becomes a trodden path by itself`);
  // a chair that faces a table stands at it
  {const far=new Map();for(const c of things)if(/^(chair|elvenChair)$/.test(c.id)){const front=[c.at[0]-Math.sin(c.rot)*18,c.at[1]+Math.cos(c.rot)*18];let best=null;
    for(const t of things)if(/(table|desk)$/i.test(t.id)&&!TOPLESS.test(t.id)){const gap=inside(front,t.poly)?0:Math.min(...t.poly.map((a,i)=>toLine(front,{a,b:t.poly[(i+1)%t.poly.length]})));if(gap<110&&(t.at[1]-c.at[1])*Math.cos(c.rot)-(t.at[0]-c.at[0])*Math.sin(c.rot)>0&&(!best||gap<best.gap))best={gap,t}}
    if(best&&best.gap>24)far.set(best.t,(far.get(best.t)||0)+1)}
   for(const[t,n]of far)out.push(`${F}${n>1?n+' chairs do':'a chair does'} not reach ${t.label}. Give the table "seats":8 (as many as you need) in room.json and leave its chairs out: it grows to fit them and they stand at its edge`)}
  // whoever sits at a table has to get up again: the chair needs 1.5 ft behind it
  {const tight=new Map();for(const c of things)if(/^(chair|elvenChair)$/.test(c.id)){const[w,h]=c.span,s=Math.sin(c.rot),k=Math.cos(c.rot),off=v=>[c.at[0]-s*v,c.at[1]+k*v],back=turned(...off(-h/2-9),w*.6,18,c.rot);
    const t=things.filter(t=>/table$/i.test(t.id)&&!TOPLESS.test(t.id)&&depth(turned(...off(h/2+6),w*.5,24,c.rot),t.poly)>0)[0];
    if(t&&[...bodies,...masses.map(m=>m.poly)].some(b=>depth(back,b)>1))tight.set(t,(tight.get(t)||0)+1)}
   for(const[t,n]of tight)out.push(`${F}${n>1?n+' chairs':'a chair'} at ${t.label} cannot be pulled out: the wall is right behind. Move the table to the middle of its space, or seat nobody on that side`)}
  // an easy chair beside a fire looks into it
  for(const c of things)if(/armchair|^(sofa|couch|settle)$/i.test(c.id)){const fire=things.filter(t=>/hearth|fireplace/i.test(t.id)).map(t=>({t,d:Math.hypot(t.at[0]-c.at[0],t.at[1]-c.at[1])})).filter(x=>x.d<210).sort((a,b)=>a.d-b.d)[0];if(!fire)continue;
   const[dx,dy]=[fire.t.at[0]-c.at[0],fire.t.at[1]-c.at[1]],off=Math.acos(Math.max(-1,Math.min(1,(-Math.sin(c.rot)*dx+Math.cos(c.rot)*dy)/fire.d)))*180/Math.PI;
   if(off>45)out.push(`${F}${c.label} is turned ${R(off)} degrees away from ${fire.t.label}. Seats by a fire face it: "faces":"<id of the fire>" instead of "rot" turns it`)}
  for(const s of stairs){for(const a of solid)if(depth(a.poly,s.poly)>8||depth(a.poly,s.foot)>8)out.push(`${F}${a.label} blocks the ${s.end} of the ${s.label}`);
   if(walls.some(w=>depth(w.poly,s.foot)>14))out.push(`${F}the ${s.end} of the ${s.label} runs into a wall`)}
  // a road that leaves the map keeps its middle half empty; a lane or yard inside the map keeps at least one square to walk
  for(const r of roads)for(const a of solid)if(!a.plant&&!/bridge|boat|cart|wagon|sled|(garden|graveyard)Gate/i.test(a.id)&&r.parts.some(p=>r.through?depth(a.poly,p.core)>4:roomBeside(a.poly,p,r.w)<48))out.push(`${F}${a.label} blocks the ${r.label}${r.through?': keep the middle half of every road empty':''}`);
  // a piece stuck in a wall
  for(const a of solid)if(!a.plant&&!/^(hearth|leverBase|hippedRoof)$/.test(a.id)&&walls.some(w=>depth(a.poly,w.poly)>18))out.push(`${F}${a.label} is stuck in a wall`);
  // the thickness of a wall counts, too, not only its middle line
  for(const a of solid)if(!a.plant&&!/^(hearth|leverBase|hippedRoof|noticeBoard)$/.test(a.id)&&!walls.some(w=>depth(a.poly,w.poly)>18)){const d=Math.max(0,...bodies.map(b=>depth(a.poly,b)));if(FIRE.test(a.id)?d>0:d>WALL)out.push(`${F}${a.label} reaches ${R(d)} units into a wall. Walls are 42 thick, and more with their footing: move it out${FIRE.test(a.id)?'. An open fire stands clear of every wall':''}`)}
  const wet=q=>water.some(p=>wetIn(p,q));
  // light has to come in. A bed may stand with its head under a window, but from above an elven window looks like a door
  for(const a of solid)if(panes.some(p=>(TALL.test(a.id)||p.elven&&BED.test(a.id))&&depth(a.poly,p.poly)>12))out.push(`${F}${a.label} stands across a window${BED.test(a.id)?', which looks like a door from above':''}. Move it along the wall or to a wall without one`);
  // out of doors people sit at something, never alone in the grass
  if(f.open)for(const s of seats)if(!f.indoors.some(([x,y,w,h])=>s.at[0]>=x&&s.at[0]<=x+w&&s.at[1]>=y&&s.at[1]<=y+h)){
   const by=[...walls.map(w=>w.poly),...bodies,...masses.map(m=>m.poly),...roofs.map(r=>r.poly),...roads.flatMap(r=>r.parts.map(p=>p.poly)),...water,...laid,...things.filter(t=>TOP.test(t.id)&&!REST.test(t.id)||FIRE.test(t.id)||/hearth|fire|cookingStones|well|fountain|statue|forge|woodpile|tree|willow|birch|pine/i.test(t.id)).map(t=>t.poly)];
   if(!by.some(p=>depth(s.near,p)>0||wetIn(p,s.at)))out.push(`${F}${s.label} stands alone in the open. Outdoors a seat belongs at a wall, a path, a table, a fire or a tree`)}
  // a board is there to be read
  for(const b of boards)for(const a of solid)if(!a.plant&&a.id!=='noticeBoard'&&!SEAT.test(a.id)&&!/bench/i.test(a.id)&&depth(a.poly,b.front)>10)out.push(`${F}${a.label} stands before ${b.label}: nobody can read it. Keep one square free in front`);
  // painted flat on the floor, an object lies over it
  for(const p of flat)for(const o of things)if(o.object&&!o.hollow&&inside(p.at,o.poly)&&p.poly.every(q=>inside(q,o.poly)))out.push(`${F}${p.label} is hidden under ${o.label}. Placements are painted on the floor; make it an object too, listed after the piece it stands on`);
  // a tree is wider than its trunk: its crown keeps clear of roofs, walls and water
  for(const a of things)if(a.plant&&CROWN.test(a.id)){const[w,h]=a.span,q=round(a.at[0],a.at[1],(w+h)/4),over=(l,far)=>l.some(p=>depth(q,p)>far);
   const what=over(roofs.map(r=>r.poly),6)?'a roof':over([...bodies,...walls.map(w=>w.core)],6)||over(masses.map(m=>m.poly),6)?'a wall':!/reed|willow/i.test(a.id)&&q.some(p=>wet([a.at[0]+(p[0]-a.at[0])*.85,a.at[1]+(p[1]-a.at[1])*.85]))?'water':'';
   if(what)out.push(`${F}${a.label} grows into ${what}. Its crown is ${((w+h)/120).toFixed(1)} squares wide: move it to open ground, or make it smaller`)}
  // nobody leaves a sack in the top of a pine
  for(const a of things)if(a.plant&&CROWN.test(a.id)&&!/bush|shrub/i.test(a.id)){const r=(a.span[0]+a.span[1])/4;for(const b of things)if(!b.plant&&!WILD.test(b.id)&&Math.hypot(a.at[0]-b.at[0],a.at[1]-b.at[1])<r*.85)out.push(`${F}${b.label} lies in the crown of ${a.label}. Move it out from under the tree`)}
  // a torch burns 20 units in front of its wall
  for(const t of torches)for(const b of things)if(BURNS.test(b.id)&&inside([t.at[0]-Math.sin(t.rot)*20,t.at[1]+Math.cos(t.rot)*20],b.poly))out.push(`${F}${t.label} burns right over ${b.label}. Move it along the wall`);
  // a tent takes its pitch, ropes and pegs included; people walk round it on every side, and nothing stands before its flap
  const tents=things.filter(t=>TENT.test(t.id)).map(t=>{const[w,h]=t.span,c=Math.cos(t.rot),s=Math.sin(t.rot),k=t.id==='hideTent'?0:1;   // the flap: right of a long tent, at the bottom of a round one
   return{...t,pitch:v=>k?turned(t.at[0],t.at[1],w+2*v,h+2*v,t.rot):round(t.at[0],t.at[1],w/2*1.08+v),door:k?turned(t.at[0]+c*(w/2+25),t.at[1]+s*(w/2+25),50,60,t.rot):turned(t.at[0]-s*(h/2+30),t.at[1]+c*(h/2+30),60,50,t.rot)}});
  tents.forEach((a,i)=>{const p=a.pitch(0);
   for(const b of tents.slice(i+1))if(depth(a.pitch(TENT_WALK/2),b.pitch(TENT_WALK/2))>1)out.push(`${F}${a.label} and ${b.label} are pitched too close. Leave ${TENT_WALK} units free between their pegs on every side, so that people can walk round each`);
   for(const b of things)if(!TENT.test(b.id)&&!b.hollow&&!(b.plant&&/grass|flower|fern/i.test(b.id))){if(depth(p,b.poly)>4)out.push(`${F}${b.label} stands in the ropes of ${a.label}. A tent needs its whole pitch, pegs included`);else if(depth(a.door,b.poly)>4)out.push(`${F}${b.label} blocks the way into ${a.label}`)}
   for(const[what,l]of[['a wall',[...bodies,...walls.map(w=>w.poly)]],['a wall',masses.map(m=>m.poly)],['a house',roofs.map(r=>r.poly)],['water',water]])if(l.some(q=>q&&(what==='water'?p.some(v=>wetIn(q,v)):depth(a.pitch(TENT_WALK),q)>1))){out.push(`${F}${a.label} is pitched into ${what}${what==='water'?'':' or right beside it. Leave '+TENT_WALK+' units between it and the pegs'}. Its ropes and pegs need open ground`);break}
  });
  // a wood is full to its edges, and a town is more than a few roofs
  // the broken face of a cliff: nothing stands on it and no road runs over it. The face falls to the right of the line, h wide, less where it fades out
  for(const n of f.notes)if(n.kind==='cliff'){
   const p=n.pts.map(q=>at(n.m,q)),run=[0];p.slice(1).forEach((b,i)=>run.push(run[i]+Math.hypot(b[0]-p[i][0],b[1]-p[i][1])));
   const onFace=([x,y])=>p.some((b,i)=>{if(!i)return false;const a=p[i-1],l=run[i]-run[i-1];if(l<.01)return false;const u=((x-a[0])*(b[0]-a[0])+(y-a[1])*(b[1]-a[1]))/l;if(u<0||u>l)return false;
    const down=((y-a[1])*(b[0]-a[0])-(x-a[0])*(b[1]-a[1]))/l,d=run[i-1]+u,[s,e]=n.fade,k=Math.min(1,s?d/s:1,e?(run.at(-1)-d)/e:1);return k>.4&&down>8&&down<n.h*k*.95});
   for(const b of things)if(!WILD.test(b.id)&&!/scree|step|track|bridge|fall|ramp|rail|fence|vine/i.test(b.id)&&[[0,0],[-.25,-.25],[.25,-.25],[.25,.25],[-.25,.25]].some(([k,l])=>onFace([b.at[0]+k*(b.span?.[0]||0),b.at[1]+l*(b.span?.[1]||0)])))out.push(`${F}${b.label} stands on the face of a cliff. Move it to the high or the low ground`);
   for(const a of tents){const p=a.pitch(0),at=(i,u)=>[p[i][0]+(p[(i+1)%p.length][0]-p[i][0])*u,p[i][1]+(p[(i+1)%p.length][1]-p[i][1])*u];if(p.some((_,i)=>[0,.25,.5,.75].some(u=>onFace(at(i,u)))))out.push(`${F}${a.label} has its ropes over the edge of a cliff. Move it to open ground`)}
   const ramps=f.notes.filter(m=>m.name==='cliffRamp'||/cutSteps|goatTrack/.test(m.name));
   for(const m of f.notes)if(m.kind==='road'){const way=m.pts.map(q=>at(m.m,q)).flatMap((q,i,l)=>{const z=l[i+1];if(!z)return[q];const k=Math.ceil(Math.hypot(z[0]-q[0],z[1]-q[1])/30)||1;return Array.from({length:k},(_,j)=>[q[0]+(z[0]-q[0])*j/k,q[1]+(z[1]-q[1])*j/k])}),hit=way.find(q=>q[0]>0&&q[1]>0&&q[0]<f.w&&q[1]<f.h&&onFace(q)&&!ramps.some(z=>{const c=at(z.m,[z.x||0,z.y||0]);return Math.hypot(c[0]-q[0],c[1]-q[1])<500}));
    if(hit)out.push(`${F}the ${m.name} runs over the face of a cliff at (${R(hit[0])}, ${R(hit[1])}). Leave a gap in the cliff, or lay a cliffRamp`)}
  }
  if(f.open&&!f.below&&!bodies.length&&!roofs.length&&!masses.length&&!f.notes.some(n=>n.kind==='rock')){const trees=things.filter(t=>t.plant&&CROWN.test(t.id));let free=0;
   for(let y=30;y<f.h;y+=60)for(let x=30;x<f.w;x+=60)if(!roads.some(r=>r.parts.some(p=>toLine([x,y],p)<r.w/2+60))&&!water.some(p=>wetIn(p,[x,y])))free+=3600;
   const share=trees.reduce((s,t)=>s+Math.PI*(t.span[0]+t.span[1])**2/16,0)/free;   // of the ground away from roads and water, what lies under crowns
   if(trees.length>5&&free>1e6&&share<.25)notes.push(`${F}${trees.length} trees, and only ${R(100*share)}% of the open ground lies under them. If this is a wood, fill it to the edges: node scripts/woods.mjs <dungeon-folder> <room>`)}
  if(f.open&&f.w*f.h>4e6&&roads.filter(r=>r.label==='street').length>1&&roofs.length<6)notes.push(`${F}${roofs.length} houses along ${roads.filter(r=>r.label==='street').length} streets. If this is a town, give it more streets and smaller "keep" boxes`);
  if(caves.length)for(const p of water)for(const q of underRock(p,caves).filter(([x,y])=>x>0&&y>0&&x<f.w&&y<f.h))out.push(`${F}the stream runs under the rock at (${R(q[0])}, ${R(q[1])}) and out again. Move its bank away from the wall of the cave`);
  // two waters that meet, each with a bank of its own: one bank runs across the other water
  banks.forEach((p,i)=>{for(const q of banks.slice(0,i)){const x=p.find(v=>v[0]>0&&v[1]>0&&v[0]<f.w&&v[1]<f.h&&wetIn(q,v)&&Math.min(...q.map((a,k)=>toLine(v,{a,b:q[(k+1)%q.length]})))>12);
   if(x){out.push(`${F}the bank of one water runs through another at (${R(x[0])}, ${R(x[1])}). Give both outlines to one call: liquidGround(L,[[[x,y],...],[[x,y],...]],{preset})`);break}}});
  // a road needs a bridge
  for(const r of roads){const first=r.parts.flatMap(p=>[.25,.75].map(u=>[p.a[0]+(p.b[0]-p.a[0])*u,p.a[1]+(p.b[1]-p.a[1])*u])).find(q=>q[0]>0&&q[1]>0&&q[0]<f.w&&q[1]<f.h&&wet(q)&&!bridges.some(b=>inside(q,b)));
   if(first)out.push(`${F}the ${r.label} runs through water at (${R(first[0])}, ${R(first[1])}) without a bridge. Give street() the outline as water:[[x,y],...] and add streetBridges(L,STREETS,{water}) after it`)}
  // every fixture works
  for(const l of lights)if(!l.lamp&&!l.steady){const q=lights.filter(q=>q.lamp).map(q=>[Math.hypot(q.at[0]-l.at[0],q.at[1]-l.at[1]),q]).sort((a,b)=>a[0]-b[0])[0];if(q&&q[0]<l.reach&&l.script)out.push(`${F}${l.label} keeps glowing when its light is put out, because an art script paints it. List it in room.json, in placements or objects, with an entry in lamps at the same place`)}
  const lamps=lights.filter(l=>l.lamp);for(const l of lights)if(!l.lamp&&!l.steady&&!lamps.some(q=>Math.hypot(q.at[0]-l.at[0],q.at[1]-l.at[1])<=l.reach))out.push(`${F}${l.label} gives light nobody can put out. Add it to the room's lamps: {"x":${R(l.at[0])},"y":${R(l.at[1])},"flame":true}; a lamp of glass takes "name":"..." instead of the flame`);
 }
 return[...new Set(out)];
}
/* what still has to be moved, what was accepted, and what is wrong with layout.json itself */
export function checkLayout(dir){
 const notes=[],found=findLayout(dir,notes),file=path.join(dir,'layout.json');let accepted=[];const bad=[];
 if(fs.existsSync(file)){accepted=read(file).accepted;if(!Array.isArray(accepted)){bad.push('layout.json needs {"accepted":[...]}');accepted=[]}}
 for(const a of accepted){if(typeof a?.finding!=='string'||typeof a.why!=='string'||a.why.trim().length<12)bad.push('layout.json: every accepted finding needs its exact text and a real reason');else if(!found.includes(a.finding))bad.push(`layout.json accepts something that is no longer there; delete it: ${a.finding}`)}
 const meant=accepted.filter(a=>typeof a?.why==='string'&&a.why.trim().length>=12);
 return{wrong:[...found.filter(s=>!meant.some(a=>a.finding===s)),...bad],accepted:meant.filter(a=>found.includes(a.finding)),notes};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const{wrong,accepted,notes}=checkLayout(path.resolve(process.argv[2]||'.'));for(const n of notes)console.log('NOTE  '+n);for(const a of accepted)console.log(`ACCEPTED  ${a.finding}   because: ${a.why}`);console.log(wrong.length?wrong.map(s=>'WRONG  '+s).join('\n')+`\n\n${wrong.length} to put right`:'Everything stands where it should');process.exit(wrong.length?1:0)}
