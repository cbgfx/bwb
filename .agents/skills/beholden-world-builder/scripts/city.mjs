// Makes a whole city from a short plan: streets, blocks packed with houses, a town wall with gates, squares, a waterfront, quarters that are whole, ruined,
// burned or occupied, and furnished buildings with roofs that lift when somebody goes in.
//   node city.mjs <dungeon-folder> [--force]
// The plan is <dungeon-folder>/city.json; copy scripts/fixtures/walled-city/city.json and change it. All points are map units, 60 to a square.
//   title, subtitle, culture, geography, context, exceptions   as in adventure.json (exceptions: [[asset, why]])
//   size, seed, start, weather     another seed gives other houses on the same streets
//   streets    [{pts, w, to}]      to: the name of what lies at its end, off the map. That end becomes a way out
//   lanes      the tool draws the side streets itself: a lane along the wall and winding lanes between your streets, this far apart (true: 700, two rows of
//              houses back to back). Give only the great roads by hand
//   wall       {line, open, w}     the town wall as a closed outline. open: numbers of its sides that are not built, along water or a cliff
//   gates      [{id, name, at}]    a gate stands wherever a street goes through the wall; this gives the one nearest to "at" its name
//   water      [[x, y], ...]       a river, sea or moat. Streets cross it on bridges        quay: outline of the paved waterfront
//   jetties    [{at, l, turn}]     at: the landward end; turn: 0 runs down the map, 1 left, 2 up, 3 right
//   squares    [{id, name, at, r, middle, stalls}]      middle: an asset, townFountain by itself; stalls: how many
//   banner     crimson, blue, green or violet: the colour of who holds an occupied quarter
//   quarters   [{id, name, area, state, share}]         state: intact, ruined, burned or occupied. share: how many of its houses are lost
//   buildings  [{id, kind, name, near, turn, tone, exit}]   kind: of library/town-buildings.json. It finds its own place on a street close to "near".
//              exit: the name of what lies behind it (an upper floor, a cellar): a .bwa joins it to another map. turn: which way the front looks, 0 down, 1 left, 2 up, 3 right
//   yards      share of the plots left open (.1)        plots: sizes of the houses        put: [[asset, x, y, options]] anything more
// Changing the state of a quarter changes no street and no plot: the same city before the siege, during it and after.
// It writes an ordinary map that can be changed by hand. After that it will not write over your changes: change the files, or give --force to lose them.
import fs from 'node:fs';import path from 'node:path';import{fileURLToPath,pathToFileURL}from'node:url';
import{findLayout,sizeOf,turned,inside,depth}from'./check-layout.mjs';import{furnish,n1,n3}from'./furnish.mjs';import{writePlanned}from'./tower.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url)),LIB=path.join(HERE,'../library'),read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')),q=JSON.stringify,PI=Math.PI;
export const KINDS=Object.fromEntries(Object.entries(read(path.join(LIB,'town-buildings.json'))).filter(([,v])=>v.rooms));
const TONE={planks:[[134,92,58],[124,84,52],[142,98,64]],walnut:[[104,72,50],[96,66,46],[112,80,56]],flagstones:[[118,112,108],[106,102,98],[126,120,116]],dark:[[104,100,98],[94,90,88],[112,108,106]],pale:[[132,128,122],[122,118,114],[140,136,130]]};
const EARTH={tone:[116,102,86],mottle:[[138,122,100,.22],[88,76,64,.24]],moss:.2};
/* the town planning of library/countryside.js, the very code the map paints with. What it asks for while loading, colours and brushes, is not needed here:
   every name it misses gets a stand-in */
const TOWN=(()=>{const any=()=>new Proxy(function(){},{get:(o,k)=>k===Symbol.toPrimitive?()=>1:any(),set:()=>true,apply:()=>any()}),code=fs.readFileSync(path.join(LIB,'countryside.js'),'utf8'),names=['TAU'],values=[PI*2];
 for(;;)try{return new Function(...names,code+'\n;return{houseSites,houseState,chaikin,along,waterEdge,inWater,segGap}')(...values)}
 catch(e){const name=/^(\w+) is not defined$/.exec(e.message)?.[1];if(!name||names.includes(name))throw e;names.push(name);values.push(any())}})();
export const{houseSites,houseState}=TOWN;
const{chaikin,along,waterEdge,inWater,segGap}=TOWN;

const R=Math.round,middle=c=>[c.reduce((n,p)=>n+p[0],0)/c.length,c.reduce((n,p)=>n+p[1],0)/c.length],rect=([x,y,w,h],p=0)=>[[x-p,y-p],[x+w+p,y-p],[x+w+p,y+h+p],[x-p,y+h+p]];
const without=([x,y,w,h],[a,b,c,d])=>{const l=Math.max(x,a),t=Math.max(y,b),r=Math.min(x+w,a+c),u=Math.min(y+h,b+d);return r<=l||u<=t?[[x,y,w,h]]:[[x,y,w,t-y],[x,u,w,y+h-u],[x,t,l-x,u-t],[r,t,x+w-r,u-t]].filter(q=>q[2]>0&&q[3]>0)};
/* how far a point is from a line of points. The line remembers its box and its points as plain numbers: this is asked millions of times */
const lineGap=(p,x,y)=>{
 const f=p.numbers??=Float64Array.from(p.flatMap(q=>[q[0],q[1]])),b=p.box??=[0,1].flatMap(k=>[Math.min(...p.map(q=>q[k])),Math.max(...p.map(q=>q[k]))]),far=Math.max(b[0]-x,x-b[1],b[2]-y,y-b[3]);if(far>400)return far;   // a long way off: no need to know exactly
 let least=Infinity;for(let i=2;i<f.length;i+=2){const ax=f[i-2],ay=f[i-1],u=f[i]-ax,v=f[i+1]-ay,t=Math.max(0,Math.min(1,((x-ax)*u+(y-ay)*v)/(u*u+v*v||1))),X=ax+u*t-x,Y=ay+v*t-y,d=X*X+Y*Y;if(d<least)least=d}
 return Math.sqrt(least)};
const cross=([a,b],[c,d])=>{const x=b[0]-a[0],y=b[1]-a[1],u=d[0]-c[0],v=d[1]-c[1],k=x*v-y*u;if(Math.abs(k)<1e-6)return null;const s=((c[0]-a[0])*v-(c[1]-a[1])*u)/k,t=((c[0]-a[0])*y-(c[1]-a[1])*x)/k;return s>=0&&s<=1&&t>=0&&t<=1?[a[0]+x*s,a[1]+y*s]:null};
const round=(at,r,n=16,wob=.05,s=1)=>Array.from({length:n},(_,i)=>{const a=i/n*PI*2,d=r*(1+wob*Math.sin(i*2.7+s));return[R(at[0]+Math.cos(a)*d),R(at[1]+Math.sin(a)*d)]});

/* A kind may have several plans, so that two houses in a town are no twins: the first building of a kind gets the first, the next one the next */
export const planOf=(kind,n=0)=>{const K=KINDS[kind],l=K?.plans?.length?[K,...K.plans]:[K];return K&&{...K,...l[n%l.length]}};
/* One building with its top left wall corner at x, y, its front turned: rooms as room.json holds them, wall runs, floors, door frames, windows */
export function raise(kind,id,x,y,turn,man,opt={}){
 const K=planOf(kind,opt.plan);if(!K)throw Error(`city.json: there is no building of the kind ${kind}. Known: ${Object.keys(KINDS).join(', ')}`);
 const[w,h]=K.size.map(v=>v*60),odd=turn%2,[W,H]=odd?[h,w]:[w,h];
 // from the plan of the building, front at the bottom, to the map
 const spin=([a,b])=>{const p=a-w/2,s=b-h/2,[u,v]=[[p,s],[-s,p],[-p,-s],[s,-p]][turn];return[x+W/2+u,y+H/2+v]},box=([a,b,c,d])=>{const p=spin([a,b]),r=spin([a+c,b+d]);return[Math.min(p[0],r[0]),Math.min(p[1],r[1]),Math.abs(p[0]-r[0]),Math.abs(p[1]-r[1])]};
 const out={id,kind,name:opt.name||K.name,box:[x,y,W,H],outer:[x-21,y-21,W+42,H+42],rooms:[],ground:[],runs:[],jambs:[],indoors:[],panes:[],used:new Set(),doors:[],front:null,frontDoor:null},edges=[],gaps=[],late={};
 for(const r of K.rooms){const c=r.cells.map(v=>v*60),[a,b,cw,ch]=c,b0=box(c),kindOf=r.tone||r.floor;
  out.ground.push(`${r.floor}(L,box(${b0}),{x:${b0[0]},y:${b0[1]},w:${b0[2]},h:${b0[3]},tone:${q(TONE[kindOf])}${r.floor==='planks'&&odd?",dir:'v'":''}});`);out.indoors.push([b0[0]-21,b0[1]-21,b0[2]+42,b0[3]+42]);
  edges.push(['h',b,a,a+cw],['h',b+ch,a,a+cw],['v',a,b,b+ch],['v',a+cw,b,b+ch]);
  const room={name:r.name,area:[b0[0]+1,b0[1]+1,b0[2]-2,b0[3]-2],revealed:false,...(r.place?{identity:{place:r.place}}:{}),building:id,placements:[],assemblies:[],objects:[],lamps:[]},rid=`${id}-${r.id}`,tops=[],ix=a+21,iy=b+21,iw=cw-42,ih=ch-42;
  const put=(asset,px,py,t=0,o0={})=>{const{stools,lit,...o}=o0,A=man.get(asset);if(!A)throw Error(`town-buildings.json: there is no asset ${asset}`);
   // said here at once, not after minutes of painting
   const unknown=Object.keys(o).find(k=>k!=='scale'&&!(k in(A.parameters||{})));if(unknown&&A.type!=='assembly')throw Error(`town-buildings.json: ${asset} has no option ${unknown}`);
   const X0=ix+(px<0?iw+px:px),Y0=iy+(py<0?ih+py:py),[X,Y]=spin([X0,Y0]),rot=((t+turn)%4)*PI/2;out.used.add(asset);
   if(asset==='hearth'){room.assemblies.push({type:'hearth',id:rid+'-fire',x:n1(X),y:n1(Y),...(rot?{rot:n3(rot)}:{})});return}
   const f=furnish(A,X,Y,rot,o,()=>`${rid}-${room.objects.length+1}`);
   // what stands on a table is an object, too: placements are painted on the floor below it
   if(f.list==='placements'&&tops.some(b=>inside([X,Y],b)))f.list='objects',f.item={id:`${rid}-${room.objects.length+1}`,name:A.name,...f.item};
   if(f.list==='objects')tops.push(turned(X,Y,...sizeOf(A,o),rot));if(stools){f.item.seats={n:stools,asset:'stool'};out.used.add('stool')}room[f.list].push(f.item);if(f.lamp)room.lamps.push(f.lamp);
   if(lit||/^(cookingHearth|stoneOven)$/.test(asset))room.lamps.push({x:n1(X),y:n1(Y),flame:true,radius:320,color:[1,.56,.24],name:A.name+' fire'})};
  for(const p of r.put)put(...p);
  const mid=middle(rect(b0));
  for(const[name,way,dx,dy,variant='braced oak']of r.doors){const at=[dx*60,dy*60],[X,Y]=spin(at),v=(way==='v')!==!!odd,along=way==='v'?at[1]:at[0];gaps.push([way,way==='v'?at[0]:at[1],along-48,along+48]);
   // a door belongs to the room one comes from
   const past=way==='v'?[at[0]+(at[0]<a+cw/2?-30:30),at[1]]:[at[0],at[1]+(at[1]<b+ch/2?-30:30)],from=K.rooms.find(o=>{const[p,s,m,n]=o.cells.map(v=>v*60);return past[0]>p&&past[0]<p+m&&past[1]>s&&past[1]<s+n});
   const did=`${rid}-door`,side=v?(X<mid[0]?1:-1):(Y>mid[1]?1:-1),busy=o=>K.rooms.reduce((n,e)=>n+e.doors.filter(d=>e===o||(d[1]==='v'?[d[2]*60-30,d[2]*60+30].some(p=>p>o.cells[0]*60&&p<(o.cells[0]+o.cells[2])*60)&&d[3]>o.cells[1]&&d[3]<o.cells[1]+o.cells[3]:[d[3]*60-30,d[3]*60+30].some(p=>p>o.cells[1]*60&&p<(o.cells[1]+o.cells[3])*60)&&d[2]>o.cells[0]&&d[2]<o.cells[0]+o.cells[2])).length,0),
    // doors open towards the side with more doors, a corridor or a hall
    way0=from&&busy(r)>busy(from)?-1:1,door={id:did,name,kind:'door',asset:'swingDoor',x:X,y:Y,rot:v?1.5708:0,swing:side*way0,options:{variant}};
   out.jambs.push(`paintAssetPart(L,'swingDoor','jamb',${X},${Y},{variant:'${variant}'${v?',rot:TAU/4':''}});`);
   if(from){(late[`${id}-${from.id}`]??=[]).push(door);out.doors.push([did,rid])}else{out.frontDoor=door;out.front=[X,Y];out.doors.unshift([did,rid])}}
  for(const[side,at]of r.windows||[]){const p={n:[ix+at,b],s:[ix+at,b+ch],w:[a,iy+at],e:[a+cw,iy+at]}[side],face=({n:0,e:1,s:2,w:3}[side]+turn)%4,rot=n3(face*PI/2),[X,Y]=spin(p),into=[[0,21],[-21,0],[0,-21],[21,0]][face],flat=face%2===0;
   room.placements.push({asset:'window',options:{w:60},x:X+into[0],y:Y+into[1],...(rot?{rot}:{}),pass:'architecture'});room.objects.push({id:`${rid}-win${room.objects.length}`,name:'Window',kind:'window',asset:'windowGlass',w:60,size:[60,20],x:X,y:Y,...(rot?{rot}:{})});
   out.panes.push(flat?[[X-28,Y],[X+28,Y]]:[[X,Y-28],[X,Y+28]]);out.used.add('window').add('windowGlass')}
  out.rooms.push([rid,room])}
 for(const[rid,room]of out.rooms)room.objects.push(...(late[rid]||[]));out.used.add('swingDoor');
 // walls two rooms share are one wall, open at the doors
 const lines=new Map();for(const[k,at,a,b]of edges){const e=k+at;(lines.get(e)||lines.set(e,{k,at,list:[]}).get(e)).list.push([a,b])}
 for(const{k,at,list}of lines.values()){list.sort((a,b)=>a[0]-b[0]);let runs=[];for(const[a,b]of list){const l=runs.at(-1);if(l&&a<=l[1])l[1]=Math.max(l[1],b);else runs.push([a,b])}
  for(const[g,ga,a,b]of gaps)if(g===k&&ga===at)runs=runs.flatMap(([u,v])=>b<=u||a>=v?[[u,v]]:[[u,a],[b,v]].filter(s=>s[1]-s[0]>1));
  for(const[u,v]of runs){const e=(k==='h'?[[u,at],[v,at]]:[[at,u],[at,v]]).map(spin).sort((p,s)=>p[0]-s[0]||p[1]-s[1]);out.runs.push(e)}}
 out.roof={id,rooms:out.rooms.map(r=>r[0]),x:x+W/2,y:y+H/2,w:W+42,h:H+42,options:{tone:opt.tone||K.tone}};
 return out;
}

export function planCity(M,id){
 const bad=s=>{throw Error('city.json: '+s)},man=new Map(read(path.join(LIB,'manifest.json')).assets.map(a=>[a.id,a]));
 if(!M.title)bad('give it a title');if(!M.streets?.length)bad('it has no streets');if(!Array.isArray(M.size))bad('it has no size, [w,h] in units');
 const[W,H]=M.size.map(v=>Math.ceil(v/60)*60),problems=[],used=new Set(['hippedRoof','ruinedHouse','castleWall','castleTower','castlePier']),snow=/snow/.test(M.weather||'');
 for(const x of M.quarters||[]){if(!['intact','ruined','burned','occupied'].includes(x.state||'intact'))bad(`the quarter ${x.name||x.id} is intact, ruined, burned or occupied, not ${x.state}`);if(!(x.area?.length>2))bad(`the quarter ${x.name||x.id} needs an area, the points of its outline`)}
 let seed=(M.seed||1)*7919%2147483647;for(let i=0;i<5;i++)seed=seed*48271%2147483647;const rnd=()=>(seed=seed*48271%2147483647)/2147483647,pick=l=>l[rnd()*l.length|0];
 // a street ends at the edge of a square and goes on behind it: people walk round what stands in the middle
 const streets=M.streets.flatMap(({to,name,...s})=>{const p=along(chaikin(s.pts,4),20).map(([x,y])=>[R(x),R(y)]).concat([s.pts.at(-1)]),parts=[[]];for(const v of p)(M.squares||[]).some(k=>Math.hypot(k.at[0]-v[0],k.at[1]-v[1])<(k.r||300)*.86)?parts.at(-1).length&&parts.push([]):parts.at(-1).push(v);
  const kept=parts.filter(l=>l.length>5);return kept.length===1&&kept[0].length===p.length?[{w:104,...s}]:kept.map(l=>({w:104,...s,pts:l.filter((_,i)=>i%10===0||i===l.length-1)}))}),ways=streets.map(s=>({w:s.w,through:s.pts.some(([x,y])=>x<0||y<0||x>W||y>H),p:chaikin(s.pts,4)})),line=M.wall?.line,open=new Set(M.wall?.open||[]),wide=M.wall?.w||150,shore=M.water&&waterEdge(M.water),banks=shore&&[...shore,shore[0]];
 const great=ways.length,squares=(M.squares||[]).map((s,i)=>({id:s.id||'square'+(i+1),name:s.name||'Square',r:300,middle:'townFountain',stalls:0,...s,pts:round(s.at,s.r||300,16,.05,i+1)}));
 const quarterAt=(x,y)=>(M.quarters||[]).find(k=>inWater(k.area,x,y)),stateAt=(x,y)=>quarterAt(x,y)?.state||'intact';

 /* ---- the wall, and a gate wherever a street goes through it */
 const gates=[],masonry=[],towers=[],piers=[];
 if(line){
  const sides=line.map((a,i)=>({i,a,b:line[(i+1)%line.length]})).filter(s=>!open.has(s.i));
  for(const s of sides){const l=Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1]),u=[(s.b[0]-s.a[0])/l,(s.b[1]-s.a[1])/l],cuts=[];
   for(const w of ways)for(let i=1;i<w.p.length;i++){const p=cross([w.p[i-1],w.p[i]],[s.a,s.b]);if(p&&!cuts.some(c=>Math.hypot(c.at[0]-p[0],c.at[1]-p[1])<200))cuts.push({at:p,d:Math.hypot(p[0]-s.a[0],p[1]-s.a[1])})}
   for(const c of cuts.sort((a,b)=>a.d-b.d)){if(c.d<330||l-c.d<330)problems.push(`the street goes through the wall at (${c.at.map(R)}), too close to its corner. A gate needs 330 units on both sides`);
    const named=(M.gates||[]).filter(g=>Math.hypot(g.at[0]-c.at[0],g.at[1]-c.at[1])<600).sort((a,b)=>Math.hypot(a.at[0]-c.at[0],a.at[1]-c.at[1])-Math.hypot(b.at[0]-c.at[0],b.at[1]-c.at[1]))[0];
    gates.push({id:named?.id||'gate'+(gates.length+1),name:named?.name||'Gate',at:c.at.map(n1),rot:n3(Math.atan2(u[1],u[0])),u})}
   let d=0;for(const c of[...cuts,{d:l+88}]){if(c.d-88>d)masonry.push([d,c.d-88].map(v=>[n1(s.a[0]+u[0]*v),n1(s.a[1]+u[1]*v)]));
    // long stretches get a tower in between, away from the gates
    const free=c.d-88-d,n=Math.floor(free/900);for(let k=1;k<=n;k++){const v=d+free*k/(n+1);if(cuts.every(g=>Math.abs(g.d-v)>330))towers.push([R(s.a[0]+u[0]*v),R(s.a[1]+u[1]*v),wide*.68])}
    d=c.d+88}
   for(const c of cuts)for(const e of[-1,1]){piers.push([c.at[0]+u[0]*e*106,c.at[1]+u[1]*e*106,36,wide+34,Math.atan2(u[1],u[0])].map(n1));towers.push([R(s.a[0]+u[0]*(c.d+e*215)),R(s.a[1]+u[1]*(c.d+e*215)),wide*.7])}}
  for(const p of new Map(sides.flatMap(s=>[s.a,s.b]).map(p=>[p.join(),p])).values())towers.push([...p,wide*.76]);
  used.add('cityGateDoor');
 }
 const rampart=line&&[...line,line[0]],offWall=(x,y)=>line?lineGap(rampart,x,y):Infinity,inTown=(x,y)=>!line||inWater(line,x,y);
 // how far the masonry itself is: along water the outline is open, and people work right up to the edge
 const offStone=(x,y)=>line?Math.min(...line.map((p,i)=>open.has(i)?Infinity:segGap(p,line[(i+1)%line.length],x,y))):Infinity;

 /* ---- side streets: one along the wall with a row of houses behind it, and winding ones across the town. They run into the great streets, not beside them */
 function lanes(){
  if(!line)bad('"lanes" needs a wall, the outline of the town');const gap=M.lanes===true?700:M.lanes,out=[],area=line.reduce((n,a,i)=>{const b=line[(i+1)%line.length];return n+a[0]*b[1]-b[0]*a[1]},0),turn=Math.sign(area),D=wide/2+345;
  // the wall moved inwards: where two moved sides meet lies the new corner
  const sides=line.map((a,i)=>{const b=line[(i+1)%line.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/l,(b[1]-a[1])/l],n=[-u[1]*turn*D,u[0]*turn*D];return{p:[a[0]+n[0],a[1]+n[1]],u}});
  const ring=sides.map((s,i)=>{const r=sides[(i+sides.length-1)%sides.length],k=r.u[0]*s.u[1]-r.u[1]*s.u[0];if(Math.abs(k)<.05)return s.p;const t=((s.p[0]-r.p[0])*s.u[1]-(s.p[1]-r.p[1])*s.u[0])/k;return[r.p[0]+r.u[0]*t,r.p[1]+r.u[1]*t]});
  const X=ring.map(p=>p[0]),Y=ring.map(p=>p[1]),x0=Math.min(...X),x1=Math.max(...X),y0=Math.min(...Y),y1=Math.max(...Y),f=[rnd()*6,rnd()*6,rnd()*6],bend=(x,y)=>[x+70*Math.sin(y/640+f[0]),y+80*Math.sin(x/820+f[1])+34*Math.sin(x/330+f[2])];
  const loop=waterEdge(ring);loop.push(loop[0]);
  // keeps of a lane what lies in the town, away from buildings and squares and not side by side with a street already there; its ends are led into that street
  const lay=(pts,w,free)=>{const dense=along(pts,40),ok=dense.map(([x,y,d])=>(free||inWater(ring,x,y))&&!(shore&&inWater(shore,x,y))&&!taken.some(([a,b,c,e])=>x>a-w/2-24&&x<a+c+w/2+24&&y>b-w/2-24&&y<b+e+w/2+24)&&
    ![...ways,...out.map(o=>({w:o.w,p:o.p}))].some(s=>{let near=gap*.62,at=0;const box=lineGap(s.p,x,y);if(box>=near)return false;for(let i=1;i<s.p.length;i++){const g=segGap(s.p[i-1],s.p[i],x,y);if(g<near){near=g;at=Math.atan2(s.p[i][1]-s.p[i-1][1],s.p[i][0]-s.p[i-1][0])}}return near<gap*.62&&Math.abs(Math.cos(at-d))>.72}));
   for(let i=0;i<dense.length;){if(!ok[i]){i++;continue}let j=i;while(j+1<dense.length&&ok[j+1])j++;
    let piece=dense.slice(i,j+1).map(p=>[p[0],p[1]]);const from=i;i=j+1;if(piece.length<9)continue;
    const join=e=>{let best=gap*.75,hit=null;for(const s of[...ways,...out])for(const p of s.p){const g=Math.hypot(p[0]-e[0],p[1]-e[1]);if(g<best){best=g;hit=p}}
     return hit&&along([e,hit],30).some(([x,y])=>taken.some(([a,b,c,h])=>x>a-w/2-10&&x<a+c+w/2+10&&y>b-w/2-10&&y<b+h+w/2+10))?null:hit};
    const a=join(piece[0]),b=join(piece.at(-1)),thin=piece.filter((_,k)=>k%5===2);piece=[...(a?[a]:[piece[0]]),...thin,...(b?[b]:[piece.at(-1)])].map(p=>p.map(R));out.push({pts:piece,w,p:chaikin(piece,4)})}};
  lay(loop,90,true);const rows=[];for(let y=y0+gap;y<y1-gap*.6;y+=gap)rows.push(y);
  for(const y of rows){const pts=[];for(let x=x0;x<=x1;x+=120)pts.push(bend(x,y));lay(pts,76)}
  // short lanes from one of these to the next, staggered like bricks
  for(let i=0;i<=rows.length;i++){const a=rows[i-1]??y0-60,b=rows[i]??y1+60;for(let x=x0+gap*(.7+rnd()*.7);x<x1;x+=gap*(1.45+rnd()*.7)){const s=(rnd()-.5)*160;lay([bend(x,a),bend(x+s,(a+b)/2),bend(x+s*.3,b)],64)}}
  return out.map(({p,...l})=>l)}
 /* ---- the buildings somebody can enter: on the grid, front to the nearest street, as close as possible to where the plan wants them */
 const taken=[...squares.map(s=>[s.at[0]-s.r-30,s.at[1]-s.r-30,s.r*2+60,s.r*2+60]),...(M.keep||[])],built=[],paths=[],ids=new Set();
 // where nothing can be built: a map of small cells, summed up, so that any box is judged by its four corners
 const C=20,cw=Math.ceil(W/C),ch=Math.ceil(H/C),sum=new Int32Array((cw+1)*(ch+1)),survey=()=>{for(let j=0;j<ch;j++)for(let i=0;i<cw;i++){const X=i*C+10,Y=j*C+10,no=ways.some(s=>lineGap(s.p,X,Y)<s.w/2+16)||line&&(!inTown(X,Y)||offWall(X,Y)<wide/2+50)||shore&&inWater(shore,X,Y);sum[(j+1)*(cw+1)+i+1]=(no?1:0)+sum[j*(cw+1)+i+1]+sum[(j+1)*(cw+1)+i]-sum[j*(cw+1)+i]}};
 const freeBox=([x,y,w,h])=>{const a=Math.max(0,Math.floor(x/C)),b=Math.max(0,Math.floor(y/C)),c=Math.min(cw,Math.ceil((x+w)/C)),d=Math.min(ch,Math.ceil((y+h)/C)),at=(i,j)=>sum[j*(cw+1)+i];return at(c,d)-at(a,d)-at(c,b)+at(a,b)===0};
 const settle=b=>{
  const K=planOf(b.kind,b.plan);if(!K)bad(`there is no building of the kind ${b.kind}. Known: ${Object.keys(KINDS).join(', ')}`);if(!Array.isArray(b.near))bad(`the ${b.kind} ${b.name||''} needs "near", the point it stands close to`);
  let n=2,own=b.id||b.kind;while(ids.has(own)){if(b.id)bad('two buildings are called '+own);own=b.kind+n++}
  const door=K.rooms.flatMap(r=>r.doors).find(d=>d[1]==='h'&&d[3]===K.size[1]);let best=null;
  for(const turn of b.turn===undefined?[0,1,2,3]:[b.turn]){const[w,h]=(turn%2?[K.size[1],K.size[0]]:K.size).map(v=>v*60),p=door[2]*60-K.size[0]*30,s=K.size[1]*30,[u,v]=[[p,s],[-s,p],[-p,-s],[s,-p]][turn],out=[[0,1],[-1,0],[0,-1],[1,0]][turn];
   for(let y=R((b.near[1]-h/2)/60)*60-900,y1=y+1800;y<=y1;y+=60)for(let x=R((b.near[0]-w/2)/60)*60-900,x1=x+1800;x<=x1;x+=60){
    const far=Math.hypot(x+w/2-b.near[0],y+h/2-b.near[1]);if(best&&far>=best.cost)continue;if(x<90||y<90||x+w>W-90||y+h>H-90)continue;
    const box=[x-21,y-21,w+42,h+42],D=[x+w/2+u,y+h/2+v];
    if(!freeBox(box)||taken.some(t=>x-21<t[0]+t[2]+14&&x+w+21>t[0]-14&&y-21<t[1]+t[3]+14&&y+h+21>t[1]-14))continue;
    let front=Infinity;for(const s of ways)front=Math.min(front,lineGap(s.p,D[0]+out[0]*21,D[1]+out[1]*21)-s.w/2);if(front>170||front<14)continue;
    // the street lies before the door, not beside the house
    const ahead=ways.some(s=>lineGap(s.p,D[0]+out[0]*(front+61),D[1]+out[1]*(front+61))<s.w/2);if(!ahead)continue;
    const cost=far+front*1.2;if(best&&cost>=best.cost)continue;
    best={cost,x,y,turn,D,out,front}}}
  if(!best)return false;ids.add(own);
  const made=raise(b.kind,own,best.x,best.y,best.turn,man,b);built.push({...made,exit:b.exit});taken.push(made.outer);
  paths.push({w:52,pts:[[R(best.D[0]+best.out[0]*14),R(best.D[1]+best.out[1]*14)],[R(best.D[0]+best.out[0]*(best.front+70)),R(best.D[1]+best.out[1]*(best.front+70))]]});return true};

 // large buildings stand on the great streets and the lanes go round them; the others stand wherever a street passes
 const nth={};survey();const later=(M.buildings||[]).map(b=>({...b,plan:b.plan??(nth[b.kind]=(nth[b.kind]??-1)+1)})).filter(b=>{const K=planOf(b.kind,b.plan);return!(M.lanes&&K&&K.size[0]*K.size[1]>44&&settle(b))});
 if(M.lanes){for(const l of lanes())streets.push(l),ways.push({w:l.w,p:chaikin(l.pts,4)});survey()}
 for(const b of later)if(!settle(b))problems.push(`there is no room for ${b.name||b.kind} on a street near (${b.near})`);

 /* ---- the houses */
 const T={seed:M.seed||1,dense:true,yards:M.yards??.1,...(M.plots?{plots:M.plots}:{plots:[[330,240],[360,255],[400,270]]}   // few sizes: every other size of a roof is a picture of its own
  ),...(M.fronts?{fronts:M.fronts}:{}),...(M.water?{water:M.water}:{}),...(line?{wall:{line,w:wide}}:{}),...(squares[0]?{square:squares[0].pts}:{}),...(snow?{trodden:true}:{}),
  quarters:(M.quarters||[]).filter(k=>(k.state||'intact')!=='intact').map(({area,state,share})=>({area,state,...(share===undefined?{}:{share})})),keep:[...taken,...(M.quay?[[...[0,1].map(k=>Math.min(...M.quay.map(p=>p[k]))-10),...[0,1].map(k=>Math.max(...M.quay.map(p=>p[k]))-Math.min(...M.quay.map(p=>p[k]))+20)]]:[]),...paths.map(({pts:[a,b]})=>[Math.min(a[0],b[0])-40,Math.min(a[1],b[1])-40,Math.abs(a[0]-b[0])+80,Math.abs(a[1]-b[1])+80])],paths};
 const sites=houseSites(streets,T).map(s=>({...s,...(s.door?{door:s.door.map(n1),step:s.step.map(n1)}:{})})),homes=sites.filter(s=>!s.yard);if(M.fronts)used.add('houseFront');

 /* ---- what stands in the streets, squares and yards */
 const objects=[],placements=[],lamps=[],bodies=[],count={};
 for(const s of homes)bodies.push(turned(s.x,s.y,s.w+16,s.h+16,s.rot));for(const b of built)bodies.push(rect(b.outer));
 const wet=(x,y)=>shore&&inWater(shore,x,y),piece=(asset,x,y,rot=0,o={},{gap=6,road=false,name,bare}={})=>{
  const A=man.get(asset);if(!A)bad(`there is no asset ${asset}. Ask find-asset.mjs`);const strange=Object.keys(o).find(k=>k!=='scale'&&!(k in(A.parameters||{})));if(strange&&A.type!=='assembly')bad(`${asset} has no option ${strange}`);const[w,h]=sizeOf(A,o),k=o.scale||1,p=turned(x,y,w*k+gap*2,h*k+gap*2,rot);
  if(p.some(([X,Y])=>X<0||Y<0||X>W||Y>H||wet(X,Y)||!road&&(offStone(X,Y)<wide/2+16||towers.some(t=>Math.hypot(t[0]-X,t[1]-Y)<t[2]+16)))||bodies.some(b=>depth(p,b)>0))return false;
  if(!road&&ways.some(s=>lineGap(s.p,x,y)<s.w/2||p.some(([X,Y])=>lineGap(s.p,X,Y)<s.w/2+2||along([...p,p[0]],24).some(([X,Y])=>lineGap(s.p,X,Y)<s.w/2+2))))return false;if(!road&&paths.some(s=>p.some(([X,Y])=>lineGap(s.pts,X,Y)<34)||lineGap(s.pts,x,y)<34))return false;
  // round a tent the ground stays free, and most of all before its entry, on its right
  bodies.push(asset==='militaryTent'?turned(x+Math.cos(rot)*40,y+Math.sin(rot)*40,w*k+180,h*k+90,rot):turned(x,y,w*k,h*k,rot));used.add(asset);const n=count[asset]=(count[asset]||0)+1;
  if(A.type==='assembly'){for(const c of A.components)placements.push({asset,part:c.id,x:R(x),y:R(y)});return true}
  const f=furnish(A,x,y,rot,o,()=>`${asset}-${n}`);if(bare&&f.list==='objects'){delete f.item.id;delete f.item.name;f.list='placements'}if(name)f.item.name=name;(f.list==='objects'?objects:placements).push(f.item);if(f.lamp)lamps.push(f.lamp);
  if(/^(campfirePit|fireBowl)$/.test(asset)&&!f.lamp)lamps.push({x:R(x),y:R(y),flame:true,radius:320,color:[1,.56,.24],name:A.name});return true};
 // the sides of the quay that lie on the water, each with the water on its left
 const kerbs=[];if(M.quay&&shore)for(let i=0;i<M.quay.length;i++){let a=M.quay[i],b=M.quay[(i+1)%M.quay.length];const l=Math.hypot(b[0]-a[0],b[1]-a[1]),m=[(a[0]+b[0])/2,(a[1]+b[1])/2],n=[(b[1]-a[1])/l,(a[0]-b[0])/l];if(inWater(shore,m[0]+n[0]*60,m[1]+n[1]*60))kerbs.push([a,b]);else if(inWater(shore,m[0]-n[0]*60,m[1]-n[1]*60))kerbs.push([b,a])}
 for(const s of squares){const held=stateAt(...s.at)==='occupied';if(s.middle)piece(s.middle,s.at[0],s.at[1],0,{},{road:true});
  const ring=(n,r,f,turn=0)=>{for(let i=0;i<n;i++){const a=(i+turn)/n*PI*2-PI/2,x=s.at[0]+Math.cos(a)*r,y=s.at[1]+Math.sin(a)*r;f(x,y,a,i)}};
  const clear=(x,y,d)=>!ways.some(w=>lineGap(w.p,x,y)<w.w/2+d);
  if(held)ring(6,s.r*.68,(x,y,a,i)=>clear(x,y,60)&&(i%2?piece('campRack',x,y,a+PI/2):piece('militaryTent',x,y,a+PI,{style:pick(['crimson','olive','undyed'])},{gap:44})),.5);
  else ring(s.stalls||0,s.r*.7,(x,y,a,i)=>clear(x,y,50)&&piece('marketStall',x,y,a+PI/2+PI,{w:150,goods:['produce','bread','cloth','pottery','fish','mixed'][i%6],canopy:['ochre','crimson','cobalt','emerald'][i%4]}),.5);
  ring(5,s.r*.93,(x,y)=>clear(x,y,20)&&piece(held?'brazier':'streetLamp',x,y),.2)}
 // the gates: watched when the quarter behind them is held
 for(const g of gates){const n=[-g.u[1],g.u[0]],k=inTown(g.at[0]+n[0]*200,g.at[1]+n[1]*200)?1:-1,at=(a,d)=>[g.at[0]+g.u[0]*a+n[0]*k*d,g.at[1]+g.u[1]*a+n[1]*k*d];g.inside=at(0,260);
  if(stateAt(...at(0,320))==='occupied'){for(const e of[-1,1])piece('fireBowl',...at(e*125,wide/2+70),0,{},{gap:0});piece('guardBooth',...at(190,wide/2+150),g.rot);piece('spikedBarricade',...at(-34,wide/2+230),g.rot,{scale:.6},{road:true});piece('spikedBarricade',...at(34,wide/2+330),g.rot,{scale:.6},{road:true})}
  else for(const e of[-1,1])piece('streetLamp',...at(e*125,wide/2+70),0,{},{gap:0})}
 // the yards between the houses
 for(const s of sites)if(s.yard&&s.x>0&&s.y>0&&s.x<W&&s.y<H){const state=s.quarter||'intact',c=Math.cos(s.rot),n=Math.sin(s.rot),at=(a,b,asset,t=0,o={},x={})=>piece(asset,s.x+c*a-n*b,s.y+n*a+c*b,s.rot+t,o,x);
  if(state==='occupied'){if(!at(0,0,'militaryTent',0,{style:pick(['olive','undyed','patched','crimson'])},{gap:48})){at(-40,0,'campfirePit');at(-40,-84,'log');at(90,10,'campRack',PI/2);at(-40,84,'crate')}}
  else if(state==='ruined'||state==='burned'){at(-80,-30,'rubble',0,{},{bare:true});at(70,40,state==='burned'?'burntTree':'lootPile',.4,{},{bare:true,gap:state==='burned'?30:6});at(90,-70,'rubble',2,{},{bare:true})}
  else[()=>{at(-70,0,'drawWell');at(90,-40,'woodpile');at(80,50,'uprightBarrel')},()=>{at(-60,0,'tree',0,{r:62},{gap:-20});at(90,40,'parkBench')},()=>{at(-30,10,'handcart',.1,{load:pick(['hay','barrels','sacks'])},{bare:true});at(120,-60,'crate');at(120,60,'waterButt')},()=>{at(-90,-40,'crate');at(-90,20,'crate');at(40,0,'woodpile');at(120,50,'uprightBarrel')}][rnd()*4|0]()}
 // along the streets: lamps where people live, barricades and fires where they are held, stones and wreckage where they fell
 for(const w of ways){let was=null;for(const[i,[x,y,d]]of along(w.p,60).entries()){if(x<40||y<40||x>W-40||y>H-40||!inTown(x,y)||offWall(x,y)<wide/2+60)continue;const state=stateAt(x,y),n=[-Math.sin(d),Math.cos(d)],e=i%2?1:-1,edge=k=>[x+n[0]*e*k,y+n[1]*e*k],square=squares.some(s=>Math.hypot(s.at[0]-x,s.at[1]-y)<s.r+40);
   // two barricades one behind the other, from either side: nobody runs through, everybody walks through
   if(state==='occupied'&&was&&was!=='occupied'&&!square&&w.w>86)for(const[k,s]of[[0,-1],[130,1]]){const off=w.w*(w.through?.5:.27),X=x+Math.cos(d)*k+n[0]*s*off,Y=y+Math.sin(d)*k+n[1]*s*off;piece('spikedBarricade',X,Y,d+PI/2,{scale:n1(Math.min(1,w.w*.42/140)*100)/100},{road:true})}
   was=state;if(square)continue;
   if(state==='intact'&&i%7===3)piece('streetLamp',...edge(w.w/2+22),0,{},{gap:-4});else if(state==='occupied'&&i%5===3)piece('standingTorch',...edge(w.w/2+26),0,{},{gap:-4});else if(state==='occupied'&&i%4===1)piece('bannerPole',...edge(w.w/2+82),d+PI/2*e,{color:M.banner||'crimson'},{gap:4});
   else if(/ruined|burned/.test(state)&&i%5===2)piece('rubble',...edge(w.w/2+18),rnd()*6,{n:pick([4,7]),scale:.7},{gap:-14,bare:true})}}
 // what the houses leave over is somebody's back yard
 if(line)for(let i=0,l=line.map(p=>p[0]),t=line.map(p=>p[1]),x0=Math.min(...l),y0=Math.min(...t),w=Math.max(...l)-x0,h=Math.max(...t)-y0;i<w*h/3500;i++){const x=x0+rnd()*w,y=y0+rnd()*h;if(!inTown(x,y)||offWall(x,y)<wide/2+60||squares.some(s=>Math.hypot(s.at[0]-x,s.at[1]-y)<s.r+60)||M.quay&&inWater(M.quay,x,y))continue;
  let near=1e9,d=0;for(const s of ways)if(lineGap(s.p,x,y)<near)for(let k=1;k<s.p.length;k++){const g=segGap(s.p[k-1],s.p[k],x,y);if(g<near){near=g;d=Math.atan2(s.p[k][1]-s.p[k-1][1],s.p[k][0]-s.p[k-1][0])}}
  const state=stateAt(x,y);if(i>=w*h/7000&&state!=='occupied')continue;const u=rnd(),t2=d+(rnd()<.5?0:PI);
  if(state==='ruined'||state==='burned'){if(u<.35)piece('rubble',x,y,rnd()*6,{n:pick([4,7,10])},{bare:true});else if(u<.5)piece(state==='burned'?'burntTree':'deadTree',x,y,0,state==='burned'?{scale:.7}:{r:60},{bare:true,gap:26})}
  // who holds a quarter camps in its yards
  else if(state==='occupied'&&u<.72){if(u<.36)piece('militaryTent',x,y,t2,{style:pick(['olive','undyed','patched','crimson'])},{gap:40})||piece(pick(['campRack','campfirePit','spikedBarricade','woodpile']),x,y,d,{},{gap:20});else if(u<.44)piece('campfirePit',x,y,0,{},{gap:30});else if(u<.54)piece('campRack',x,y,d);else if(u<.62)piece('spikedBarricade',x,y,d+PI/2*(rnd()<.5?1:-1),{scale:.8});else piece(pick(['crate','uprightBarrel','woodpile']),x,y,d,{},{bare:true})}
  else if(u<.24&&near<480)piece('shedRoof',x,y,t2,{w:pick([150,170,200]),h:pick([120,140])},{gap:10,bare:true});else if(u<.42)piece('tree',x,y,0,{kind:/arctic|mountain|taiga/.test(M.geography||'')?'pine':'oak',r:pick([50,58,66])},{gap:2});
  else if(u<.5)piece('outhouse',x,y,t2,{},{bare:true});else if(u<.62)piece('woodpile',x,y,d,{},{bare:true});else if(u<.7)piece('handcart',x,y,d+.2,{load:pick(['none','hay','barrels'])},{bare:true});else if(u<.85)piece(pick(['crate','uprightBarrel','waterButt']),x,y,0,{},{bare:true});else piece('bush',x,y,0,{r:pick([22,30])})}
 // the waterfront: posts to tie a ship to, and what was just unloaded
 for(const[a,b]of kerbs){const l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/l,(b[1]-a[1])/l],at=(d,k)=>[a[0]+u[0]*d-u[1]*k,a[1]+u[1]*d+u[0]*k];
  for(let d=120,i=0;d<l-60;d+=240,i++){if(!(M.jetties||[]).some(j=>Math.hypot(j.at[0]-at(d,0)[0],j.at[1]-at(d,0)[1])<110))piece('bollard',...at(d,42),0,{},{gap:0,bare:true});if(i%3===1)piece(pick(['cratesInNet','crate','uprightBarrel']),...at(d+120,90),0,{},{bare:true})}}
 for(const[asset,x,y,{rot=0,...o}={}]of M.put||[])if(!piece(asset,x,y,rot,o,{road:true,gap:0}))problems.push(`${asset} (${x}, ${y}) does not fit there: something stands in the way, or it lies in the water`);
 // trees on the land outside the wall
 if(line&&M.trees!==0){const kind=/arctic|mountain|taiga/.test(M.geography||'')?'pine':'oak',trees=[];for(let i=0;i<W*H/9000*(M.trees??.5);i++){const x=R(rnd()*W),y=R(rnd()*H),s=pick([.8,.9,1,1.15,1.3]),r=70*s;
   if(inTown(x,y)||offWall(x,y)<wide/2+r+150||towers.some(t=>Math.hypot(t[0]-x,t[1]-y)<t[2]+r+30)||wet(x,y)||shore&&lineGap(banks,x,y)<r+30||ways.some(w=>lineGap(w.p,x,y)<w.w/2+r+10)||trees.some(t=>Math.hypot(t[0]-x,t[1]-y)<(t[2]+r)*.8)||bodies.some(b=>inside([x,y],b)))continue;
   trees.push([x,y,r]);used.add('tree');placements.push({asset:'tree',x,y,options:{kind,r:70,scale:s}})}}

 /* ---- the files */
 // what befell a quarter shows in the streets; the houses people still live in are whole
 const fallen=(M.context||[]).filter(c=>/^(occupied|ruined)$/.test(c)),around=(M.context||[]).filter(c=>!fallen.includes(c));
 // pieces that would look foreign to the land or the people, and why a city has them
 const ofCourse=[['spikedBarricade','whoever holds a quarter blocks its streets'],['burntTree','it stood in the fire'],['bollard','ships tie up at the quay'],['cratesInNet','unloaded from a ship'],['smallTable','a small table in a small room']];
 const files={},put=(f,v)=>files[f]=typeof v==='string'?v.trim()+'\n':JSON.stringify(v,null,1)+'\n',strip=r=>{for(const k of['placements','assemblies','objects','lamps'])if(!r[k]?.length)delete r[k];return r};
 for(const g of gates)for(const[s,e]of[[-1,'left'],[1,'right']]){const pt=v=>[n1(g.at[0]+g.u[0]*v),n1(g.at[1]+g.u[1]*v)],[x,y]=pt(s*30);objects.push({id:`${g.id}-${e}`,name:g.name,kind:'door',asset:'cityGateDoor',options:{variant:'iron-bound oak'},x,y,hinge:pt(s*60),rot:n3(g.rot+(s>0?PI:0)),arm:30,gap:60,swing:-s,pair:`${g.id}-${s<0?'right':'left'}`})}
 for(const b of built)objects.push(b.frontDoor);
 put('library.js',`/* The plan of the city, made by scripts/city.mjs from city.json. 60 units are 5 ft. */\nconst STREETS=${q(streets)};\nconst TOWN=${q({...T,sites})};${M.water?`\nconst WATER=TOWN.water;`:''}`);
 put('floors/city/ground.js',['meadow(L,box(0,0,FW,FH),{x:0,y:0,w:FW,h:FH});',
  ...(line?[`caveGround(L,poly(TOWN.wall.line),${q({x:Math.min(...line.map(p=>p[0])),y:Math.min(...line.map(p=>p[1])),w:Math.max(...line.map(p=>p[0]))-Math.min(...line.map(p=>p[0])),h:Math.max(...line.map(p=>p[1]))-Math.min(...line.map(p=>p[1])),...EARTH,...(M.ground||{})})});`]:[]),
  ...(M.water?[`liquidGround(L,WATER,{preset:'${M.waterKind||'river'}'});`]:[]),'street(L,STREETS,TOWN);',...squares.slice(1).map(s=>`squarePaving(L,${q(s.pts)},{});${snow?`troddenSnow(L,[],${q(s.pts)});`:''}`),
  ...(M.quay?[`flagstones(L,poly(${q(M.quay)}),${q({x:Math.min(...M.quay.map(p=>p[0])),y:Math.min(...M.quay.map(p=>p[1])),w:Math.max(...M.quay.map(p=>p[0]))-Math.min(...M.quay.map(p=>p[0])),h:Math.max(...M.quay.map(p=>p[1]))-Math.min(...M.quay.map(p=>p[1])),tone:[[122,116,114],[112,106,106],[132,126,122]]})});`]:[]),
  ...kerbs.map(([a,b])=>`quayEdge(L,${q(a)},${q(b)});`),...(M.water?['streetBridges(L,STREETS,TOWN);']:[]),
  ...(M.jetties||[]).flatMap(j=>{used.add('pierDeck').add('pierEnd');const n=Math.max(1,R((j.l||360)/120)),a=((j.turn||0)+1)*PI/2,c=Math.cos(a),s=Math.sin(a);return Array.from({length:n},(_,i)=>`paintAssetPart(L,'pierDeck','span',${n1(j.at[0]+c*(60+i*120))},${n1(j.at[1]+s*(60+i*120))},{rot:${n3(a)}});`).concat(`paintAssetPart(L,'pierEnd','${man.get('pierEnd').components[0].id}',${n1(j.at[0]+c*(n*120))},${n1(j.at[1]+s*(n*120))},{rot:${n3(a)}});`)}),
  ...built.flatMap(b=>b.ground)].join('\n'));
 put('floors/city/walls.js',[...masonry.map(([a,b])=>`castleWall(L,${q(a)},${q(b)},{w:${wide}});`),...towers.map(([x,y,r])=>`castleTower(L,${x},${y},${R(r)});`),...piers.map(([x,y,w,h,r])=>`at(L,${x},${y},()=>castlePier(L,0,0,${w},${h}),${n3(r)});`),
  ...gates.map(g=>`paintAssetPart(L,'cityGateDoor','jamb',${g.at[0]},${g.at[1]},{variant:'iron-bound oak',rot:${g.rot}});`),'streetHouses(L,STREETS,TOWN);',
  ...(built.length?[`greatWalls(L,[\n ${built.flatMap(b=>b.runs).map(r=>q(r)).join(',\n ')}\n]);`,...built.flatMap(b=>b.jambs)]:[])].join('\n'));
 put('rooms/streets/room.json',strip({name:M.streetsName||'The streets',area:[0,0,W,H],...(fallen.length?{identity:{context:fallen}}:{}),shape:built.reduce((l,b)=>l.flatMap(r=>without(r,b.outer)),[[0,0,W,H]]),revealed:true,placements,objects,lamps}));
 for(const b of built){for(const[rid,r]of b.rooms)put(`rooms/${rid}/room.json`,strip(r));for(const a of b.used)if(a!=='hearth')used.add(a)}
 const ends=M.streets.flatMap((s,i)=>s.to?[[s.pts[0],s.pts[1]],[s.pts.at(-1),s.pts.at(-2)]].filter(([p])=>p[0]<=20||p[1]<=20||p[0]>=W-20||p[1]>=H-20).slice(-1).map(([p])=>({id:'way'+(i+1),name:s.to,floor:'city',x:Math.max(60,Math.min(W-60,p[0])),y:Math.max(60,Math.min(H-60,p[1]))})):[]);
 for(const e of ends)e.on=[Math.max(0,Math.min(W-200,e.x-100)),Math.max(0,Math.min(H-200,e.y-100)),200,200];
 const exits=[...ends,...built.filter(b=>b.exit).map(b=>({id:b.id+'Way',name:b.exit,floor:'city',x:b.front[0],y:b.front[1],on:b.frontDoor.id}))];
 // places the DM jumps to: what the city is known by, then its quarters, then its buildings
 const spot=(k,name,x,y,w,h=w*.6)=>({id:k,name,x:R(x),y:R(y),w:R(w),h:R(h)}),span=p=>{const x=p.map(v=>v[0]),y=p.map(v=>v[1]),l=Math.max(0,Math.min(...x)),t=Math.max(0,Math.min(...y)),r=Math.min(W,Math.max(...x)),b=Math.min(H,Math.max(...y));return[(l+r)/2,(t+b)/2,r-l,b-t]};
 const landmarks=[...squares.map(s=>spot(s.id,s.name,...s.at,s.r*2.4)),...gates.map(g=>spot(g.id,g.name,...g.at,900)),...(M.quay?[spot('quay',M.quayName||'The waterfront',...span(M.quay))]:[]),...(M.quarters||[]).map((k,i)=>spot(k.id||'quarter'+(i+1),k.name||'Quarter',...span(k.area))),...built.map(b=>spot(b.id,b.name,b.box[0]+b.box[2]/2,b.box[1]+b.box[3]/2,b.box[2]+200,b.box[3]+200))];
 put('adventure.json',{id,title:M.title,subtitle:M.subtitle||'',stateVersion:1,identity:{culture:M.culture||['human'],geography:M.geography||'temperate',context:around.length?around:['common'],exceptions:[...(M.exceptions||[]),...ofCourse.filter(([a])=>used.has(a)&&!(M.exceptions||[]).some(e=>e[0]===a))].map(([asset,why])=>({asset,why}))},
  ...(built.length?{buildings:Object.fromEntries(built.map(b=>[b.id,{place:KINDS[b.kind].place}]))}:{}),
  floors:[{id:'city',name:M.title,level:0,size:[W,H],landmarks,roofs:built.map(b=>b.roof),ambient:[.6,.57,.55],fog:true,occlusion:true,sky:{indoors:built.flatMap(b=>b.indoors),windows:built.flatMap(b=>b.panes),start:M.start||'day',...(M.weather?{weather:M.weather}:{})},art:[{id:'ground',file:'ground.js',pass:'terrain',bounds:[0,0,W,H]},{id:'walls',file:'walls.js',pass:'architecture',bounds:[0,0,W,H]}]}],
  rooms:[{id:'streets',floor:'city'},...built.flatMap(b=>b.rooms.map(([rid])=>({id:rid,floor:'city'})))],...(exits.length?{exits}:{})});
 put('artwork.json',[...used].filter(a=>man.has(a)).sort());
 put('test.mjs',`// every building: its roof is on, each door opens the room behind it, and the roof is off
export default async d=>{
 const seen=id=>d.ev("!!ALL.seen['"+id+"']"),roofs=()=>d.ev('roofsOn().length');
 d.check('${built.length} buildings stand under their roofs',await roofs()===${built.length});await d.shot('city');
 let left=${built.length};
 for(const[name,doors]of ${q(built.map(b=>[b.name,b.doors]))}){
  for(const[door,room]of doors){await d.tap(door);await d.rest(1100);d.check(name+': '+door+' opens',await seen(room))}
  d.check(name+': its roof is off, the others are on',await roofs()===--left)}
${gates.length?` await d.tap('${gates[0].id}-left');await d.rest(1500);d.check('the gate opens, both leaves',await d.ev("ENV.object('${gates[0].id}-left').state().o===1&&ENV.object('${gates[0].id}-right').state().o===1"));\n`:''}};`);
 return{files,problems,sites,gates,built};
}
/* writes the map; returns what was changed by hand and so left alone, in which case nothing at all is written */
export function writeCity(dir,{force=false}={}){
 const plan=path.join(dir,'city.json');if(!fs.existsSync(plan))throw Error(`There is no ${plan}. Copy scripts/fixtures/walled-city/city.json there and change it`);
 const{files,problems,sites,gates,built}=planCity(read(plan),path.basename(path.resolve(dir)));return{...writePlanned(dir,files,'.city',force),problems,sites,gates,built};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=process.argv[2];if(!dir||dir.startsWith('-')){console.log('node city.mjs <dungeon-folder> [--force]   the plan is <dungeon-folder>/city.json\nBuildings: '+Object.keys(KINDS).join(', '));process.exit(1)}
 try{const r=writeCity(dir,{force:process.argv.includes('--force')});
  if(r.touched.length){console.log(`Nothing written. Changed by hand since the last time:\n  ${r.touched.join('\n  ')}\nGo on by hand, or give --force to lose those changes.`);process.exit(1)}
  if(r.kept.length)console.log('Your own test.mjs stays as it is.');console.log(`${r.sites.filter(s=>!s.yard).length} houses, ${r.built.length} buildings to enter, ${r.gates.length} gates`);
  const wrong=[...r.problems,...findLayout(dir)];for(const l of wrong)console.log('WRONG  '+l);
  console.log(wrong.length?`\n${wrong.length} to put right in city.json`:'Everything stands where it should. Next: build.mjs, then test.mjs');process.exit(wrong.length?1:0)
 }catch(e){console.log(e.message);process.exit(1)}}
