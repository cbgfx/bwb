// Makes a whole castle from a short plan: curtain walls with a walk on top, towers, a gate with a portcullis, a ward with furnished buildings under
// their roofs, and a keep. The walk is a floor of its own that looks down into the ward.
//   node castle.mjs <dungeon-folder> [--force]
// The plan is <dungeon-folder>/castle.json; copy scripts/fixtures/hill-castle/castle.json and change it. The gate looks down the map, the keep stands at the back.
//   title, subtitle, culture, geography, context, exceptions   as in adventure.json (exceptions: [[asset, why]])
//   seed         other trees and other places for what stands in the ward
//   ward         [w, h] in squares, inside the walls. Leave it out and the castle is as large as its buildings need
//   keep         {name, plan} or false          its kind is "keep" of library/town-buildings.json
//   buildings    [{id, kind, name, side, plan}]  kind: of library/town-buildings.json (barracks, smithy, chapel, guardhouse, warehouse ...).
//                side: "west" or "east"; without it the tool fills both sides evenly
//   towers       how far apart along a wall, in squares (15). There is always one on every corner and one on each side of the gate
//   engines      ballistas on the walls (2)      trees   how wooded the land is, 0 to 1 (.5)
//   start, weather, road     day or night; the weather; the name of where the road leads, a way out of the map
//   put          [[asset, x, y, options]]        anything more in the ward, in map units
// It writes an ordinary map that can be changed by hand. After that it will not write over your changes: change the files, or give --force to lose them.
import fs from 'node:fs';import path from 'node:path';import{fileURLToPath,pathToFileURL}from'node:url';
import{findLayout,sizeOf,turned,depth}from'./check-layout.mjs';import{furnish,n1,n3}from'./furnish.mjs';import{writePlanned}from'./tower.mjs';import{raise,KINDS}from'./city.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url)),LIB=path.join(HERE,'../library'),read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')),q=JSON.stringify,PI=Math.PI,R=Math.round,U=60;
const WIDE=150,H2=WIDE/2,MARGIN=9*U,EARTH={tone:[116,102,86],mottle:[[138,122,100,.22],[88,76,64,.24]],moss:.2};
const box=([x,y,w,h],p=0)=>[[x-p,y-p],[x+w+p,y-p],[x+w+p,y+h+p],[x-p,y+h+p]];
const without=([x,y,w,h],[a,b,c,d])=>{const l=Math.max(x,a),t=Math.max(y,b),r=Math.min(x+w,a+c),u=Math.min(y+h,b+d);return r<=l||u<=t?[[x,y,w,h]]:[[x,y,w,t-y],[x,u,w,y+h-u],[x,t,l-x,u-t],[r,t,x+w-r,u-t]].filter(q=>q[2]>0&&q[3]>0)};

export function planCastle(M,id){
 const bad=s=>{throw Error('castle.json: '+s)},man=new Map(read(path.join(LIB,'manifest.json')).assets.map(a=>[a.id,a])),problems=[];
 if(!M.title)bad('give it a title');let s=((M.seed||1)*7919+13)%2147483647;const rnd=()=>(s=s*48271%2147483647)/2147483647,pick=l=>l[rnd()*l.length|0];
 const ids=new Set();const list=(M.buildings||[]).map(b=>{if(!KINDS[b.kind])bad(`there is no building of the kind ${b.kind}. Known: ${Object.keys(KINDS).join(', ')}`);if(b.side&&!['west','east'].includes(b.side))bad(`${b.id||b.kind}: side is west or east, not ${b.side}`);
  let k=b.id||b.kind;for(let n=2;ids.has(k);n++)k=(b.id||b.kind)+n;ids.add(k);const[w,h]=KINDS[b.kind].size.map(v=>v*U);return{...b,id:k,deep:h,long:w}});
 const keep=M.keep===false?null:{id:'keep',kind:'keep',name:'Keep',...M.keep},[KW,KH]=keep?KINDS[keep.kind].size.map(v=>v*U):[0,0];
 /* ---- how large: a building stands with its back to a side wall, a way of 4 squares is left before every front, and the front wall keeps room for its stairs */
 const GAP=90,BACK=60,side={west:[],east:[]},length=l=>l.reduce((n,b)=>n+b.long+GAP,0);
 for(const b of[...list].sort((a,b)=>b.long-a.long))side[b.side||(length(side.west)<=length(side.east)?'west':'east')].push(b);
 const deep=l=>Math.max(0,...l.map(b=>b.deep+BACK)),door=keep?KINDS[keep.kind].rooms[0].doors[0][2]*U:0,
  // the gate stands before the door of the keep: that much is needed to the left and to the right of it
  halves=[Math.max(780,deep(side.west)+150+door),Math.max(780,deep(side.east)+150+KW-door)],least=[halves[0]+halves[1],Math.max(900,Math.max(length(side.west),length(side.east))+BACK+300,KH+BACK+780)].map(v=>Math.ceil(v/U)*U);
 const ward=M.ward?M.ward.map(v=>v*U):least;if(M.ward&&(ward[0]<least[0]||ward[1]<least[1]))bad(`the ward is too small for its buildings: at least ${least.map(v=>v/U).join(' by ')} squares, or leave "ward" out`);
 // everything outside the ward is centred on whole squares; the wall's middle line lies 75 outside the ward
 const L=MARGIN+WIDE+30,T=MARGIN+WIDE+30,W=Math.ceil((ward[0]+2*L)/U)*U,H=Math.ceil((ward[1]+2*T)/U)*U,x0=L-H2,y0=T-H2,x1=L+ward[0]+H2,y1=T+ward[1]+H2,gx=R((L+halves[0]+(ward[0]-halves[0]-halves[1])/2)/30)*30;
 const built=[],used=new Set(['cityGateDoor','portcullis','windlass']);
 const set=(b,x,y,turn)=>{const o=raise(b.kind,b.id,x,y,turn,man,{name:b.name,plan:b.plan,tone:b.tone});built.push(o);for(const a of o.used)if(a!=='hearth')used.add(a);return o};
 for(const[where,turn]of[['west',3],['east',1]]){let y=T+BACK;const free=Math.max(0,ward[1]-300-BACK-length(side[where]));for(const b of side[where]){set(b,where==='west'?L+BACK:L+ward[0]-BACK-b.deep,R(y/30)*30,turn);y+=b.long+GAP+free/side[where].length}}
 const main=keep&&set(keep,gx-door,T+BACK,0);
 if(main&&built.some(b=>b!==main&&depth(box(b.outer,30),box(main.outer))>0))bad('the keep has no room between the other buildings: leave "ward" out, or make it wider');

 /* ---- the walls and towers: the outside on the left, all the way round */
 const corners=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]],towers=corners.map(p=>[...p,114]),step=(M.towers||15)*U;
 for(const[a,b]of[[0,1],[1,2],[3,0]]){const[p,o]=[corners[a],corners[b]],l=Math.hypot(o[0]-p[0],o[1]-p[1]),n=Math.floor(l/step-.4);for(let k=1;k<=n;k++)towers.push([R(p[0]+(o[0]-p[0])*k/(n+1)),R(p[1]+(o[1]-p[1])*k/(n+1)),102])}
 towers.push([gx-215,y1,105],[gx+215,y1,105]);
 const runs=gap=>[[corners[0],corners[1]],[corners[1],corners[2]],...(gap?[[corners[2],[gx+88,y1]],[[gx-88,y1],corners[3]]]:[[corners[2],corners[3]]]),[corners[3],corners[0]]],stone=gap=>[...runs(gap).map(([a,b])=>`castleWall(L,${q(a)},${q(b)},{w:${WIDE}});`)];
 const tops=towers.map(([x,y,r])=>`castleTower(L,${x},${y},${r});`);
 // two stairs up the inner face of the front wall, away from the gate. Their squares are the same on both floors
 const STEPS=11,RUN=STEPS*24,foot=y1-H2-6,ways=[{id:'west',x:gx-390,turn:-1},{id:'east',x:gx+390,turn:1}];
 const stair=(w,down)=>`at(L,${w.x},${w.turn<0?foot:foot-84},()=>stairRun(L,0,0,84,${STEPS},{style:'stone',tread:24${down?',down:true':''}}),${w.turn<0?'-':''}TAU/4);`;
 const span=w=>w.turn<0?[w.x-RUN,foot-84,RUN,84]:[w.x,foot-84,RUN,84],land=w=>w.turn<0?[w.x-RUN-96,foot-88,96,130]:[w.x+RUN,foot-88,96,130];
 const slab=w=>{const b=land(w);return`stone(L,box(${b},3),${b},[122,116,114],{ink:3,hatch:4,top:206});`};
 if(ways.some(w=>land(w)[0]<L-30||land(w)[0]+96>L+ward[0]+30))problems.push('the front wall is too short for its stairs: make the ward wider');

 /* ---- what stands in the ward, on the walls and before the castle ---- */
 const files={},put=(f,v)=>files[f]=typeof v==='string'?v.trim()+'\n':JSON.stringify(v,null,1)+'\n',strip=r=>{for(const k of['placements','assemblies','objects','lamps','mechanisms'])if(!r[k]?.length)delete r[k];return r};
 const yard={placements:[],objects:[],lamps:[]},walk={placements:[],objects:[],lamps:[]},land0={placements:[],objects:[],lamps:[]},taken=[];
 const roadEnd=main?main.front[1]+60:T+200,roads=[[[gx,y1-H2],[gx,roadEnd]]],below=main?main.front[1]+170:0,
  // a door that is nearly level with that way takes it along, or two ways would run side by side
  level=built.find(b=>b!==main&&Math.abs(b.front[1]-below)<130&&b.front[1]>=below-60),under=level?level.front[1]:below;
 // a way from every door to the road; beside the keep it goes down the lane first, and round its corner
 const lane=[L+deep(side.west)+75,L+ward[0]-deep(side.east)-75],paths=built.filter(b=>b!==main).map(b=>{const[x,y]=b.front,l=lane[x<gx?0:1];return y<under?[[x,y],[l,y],[l,under],[gx,under]]:[[x,y],[gx,y]]});
 for(const p of[...roads,...paths])for(let i=1;i<p.length;i++)taken.push(turned((p[i-1][0]+p[i][0])/2,(p[i-1][1]+p[i][1])/2,Math.abs(p[i-1][0]-p[i][0])+110,Math.abs(p[i-1][1]-p[i][1])+110,0));
 for(const b of built)taken.push(box(b.outer,26));for(const w of ways)taken.push(box(span(w),70),box(land(w),20));for(const[x,y,r]of towers)taken.push(turned(x,y,2*r+30,2*r+30,0));
 const place=(where,asset,x,y,rot=0,o={})=>{const A=man.get(asset);if(!A)bad(`there is no asset ${asset}. Ask find-asset.mjs`);const f=furnish(A,x,y,rot,o,()=>`${where===yard?'ward':where===walk?'walk':'land'}-${where.objects.length+1}`);used.add(asset);(where[f.list]).push(f.item);if(f.lamp)where.lamps.push(f.lamp)};
 // each piece where it has room: near the walls, the training yard in the open
 const find=(asset,o={},open=false,rot)=>{const A=man.get(asset),[w,h]=sizeOf(A,o);let best=null;for(let n=0;n<240;n++){const x=L+40+rnd()*(ward[0]-80),y=T+40+rnd()*(ward[1]-80),t=rot??(rnd()*4|0)*PI/2,p=turned(x,y,w+40,h+40,t);if(taken.some(k=>depth(k,p)>0)||p.some(v=>v[0]<L+8||v[0]>L+ward[0]-8||v[1]<T+8||v[1]>T+ward[1]-8))continue;
   const edge=Math.min(x-L,L+ward[0]-x,y-T,T+ward[1]-y),c=(open?-edge:edge)+rnd()*60;if(!best||c<best.c)best={c,x:R(x),y:R(y),t}}if(best){place(yard,asset,best.x,best.y,best.t,o);taken.push(turned(best.x,best.y,w+20,h+20,best.t))}return best};
 const well=(()=>{for(let n=0;n<200;n++){const x=R(gx+(rnd()<.5?-1:1)*(170+rnd()*160)),y=R(T+ward[1]*(.45+rnd()*.3)),p=turned(x,y,170,170,0);if(taken.some(k=>depth(k,p)>0))continue;taken.push(p);used.add('drawWell');return[`paintAssetPart(L,'drawWell','ring',${x},${y},{});`]}return[]})();
 for(const e of[-1,1])place(yard,'brazier',gx+e*150,y1-H2-70,0),taken.push(turned(gx+e*150,y1-H2-70,70,70,0));
 if(main)for(const e of[-1,1])place(yard,'brazier',main.front[0]+e*110,main.front[1]+62,0),taken.push(turned(main.front[0]+e*110,main.front[1]+62,90,90,0));
 for(let i=0;i<3;i++)find('trainingDummy',{},true,0);for(const[a,n,o]of[['woodpile',2],['hayBale',3],['waterTrough',1],['handcart',1],['crate',4],['uprightBarrel',4],['spearRack',1]])for(let i=0;i<n;i++)find(a,o||{});
 for(const[asset,x,y,o={}]of M.put||[]){const{rot=0,...opt}=o;place(yard,asset,x,y,rot,opt)}
 // fire bowls on the towers, engines on the front and back walls
 for(const[x,y]of towers)place(walk,'brazier',x,y,0);
 // each engine takes the longest stretch of wall that is still free: first in front, then at the back, in turn
 const stretch=y=>{const l=towers.filter(t=>t[1]===y).sort((a,b)=>a[0]-b[0]),o=[];for(let i=1;i<l.length;i++){const a=l[i-1][0]+l[i-1][2],b=l[i][0]-l[i][2],mid=(a+b)/2;if(b-a>240&&Math.abs(mid-gx)>90)o.push([b-a,R(mid),y])}return o.sort((a,b)=>b[0]-a[0])},front=stretch(y1),back=stretch(y0);
 for(let i=0;i<(M.engines??2);i++){const s=(i%2?back:front).shift()||front.shift()||back.shift();if(!s)break;place(walk,'fieldBallista',s[1],s[2],s[2]===y1?PI/2:-PI/2,{scale:.72})}
 // the wood keeps clear of the walls and the road
 if(M.trees!==0){const kind=/arctic|mountain/.test(M.geography||'')?'pine':'oak',trees=[];for(let i=0;i<W*H/9000*(M.trees??.5);i++){const x=R(rnd()*W),y=R(rnd()*H),k=pick([.8,.9,1,1.15,1.3]),r=70*k;if(x>x0-H2-r-150&&x<x1+H2+r+150&&y>y0-H2-r-150&&y<y1+H2+r+150||Math.abs(x-gx)<100+r||trees.some(t=>Math.hypot(t[0]-x,t[1]-y)<(t[2]+r)*.8))continue;trees.push([x,y,r]);used.add('tree');land0.placements.push({asset:'tree',x,y,options:{kind,r:70,scale:k}})}}

 /* ---- the gate: two leaves outside, the portcullis behind them, its winch on the walk above ---- */
 const leaves=[[-1,'left'],[1,'right']].map(([e,name])=>({id:'gate-'+name,name:'Castle gate',kind:'door',asset:'cityGateDoor',options:{variant:'iron-bound oak'},x:gx+e*30,y:y1+30,hinge:[gx+e*60,y1+30],rot:e>0?3.1416:0,arm:30,gap:60,swing:-e,pair:'gate-'+(e<0?'right':'left')})),py=y1-34;
 const portcullis={id:'portcullis',name:'Portcullis',type:'transform',asset:'portcullis',part:'lattice',x:gx,y:py,motion:{kind:'slide',by:[136,0]},clip:[gx-60,py-40,gx+60,py+40],stops:[{id:'lowered',label:'Down',verb:'Lower'},{id:'raised',label:'Up',verb:'Raise'}],speed:.6,easing:'heavy',shadow:false,hit:{r:44},passage:{line:[[gx-60,py],[gx+60,py]]}};
 const winch={id:'winch',name:'Gate winch',type:'transform',asset:'windlass',part:'crank',x:gx,y:y1,motion:{kind:'rotate',angle:2.4},stops:[{id:'let-down',label:'Portcullis down',verb:'Let down'},{id:'wound',label:'Portcullis up',verb:'Wind up'}],hit:{r:46},shadow:false,on:{'reach:wound':{mech:'portcullis',stop:'raised'},'reach:let-down':{mech:'portcullis',stop:'lowered'}}};
 // the way it lies when the map opens: down, and the winch says so. The two follow each other
 portcullis.on={'reach:raised':{mech:'winch',stop:'wound'},'reach:lowered':{mech:'winch',stop:'let-down'}};

 /* ---- the files ---- */
 const inside=[x0+H2,y0+H2,x1-x0-WIDE,y1-y0-WIDE],ring=[x0-H2,y0-H2,x1-x0+WIDE,y1-y0+WIDE];
 put('floors/ground/ground.js',['meadow(L,box(0,0,FW,FH),{x:0,y:0,w:FW,h:FH});',`caveGround(L,box(${ring.map((v,i)=>v+(i<2?20:-40))}),${q({x:ring[0],y:ring[1],w:ring[2],h:ring[3],...EARTH})});`,
  `dirtPath(L,[[${gx},${y1+H2-10}],[${gx},${R((H+y1)/2)}],[${gx},${H+40}]],{w:150});`,`cobbles(L,box(${gx-90},${y1-H2-10},180,${WIDE+20}));`,
  `dirtRoads(L,${q([...roads.map(p=>[p,130]),...paths.map(p=>[p,84])].map(([p,w])=>({pts:p.map(v=>v.map(R)),w})))});`,...built.flatMap(b=>b.ground)].join('\n'));
 put('floors/ground/walls.js',[...stone(true),...tops,...[-1,1].map(e=>`at(L,${gx+e*106},${y1},()=>castlePier(L,0,0,36,${WIDE+34}),0);`),`paintAssetPart(L,'portcullis','guides',${gx},${py},{});`,`paintAssetPart(L,'cityGateDoor','jamb',${gx},${y1+30},{variant:'iron-bound oak'});`,
  ...ways.flatMap(w=>[stair(w,false),slab(w)]),...well,`greatWalls(L,[\n ${built.flatMap(b=>b.runs).map(r=>q(r)).join(',\n ')}\n]);`,...built.flatMap(b=>b.jambs),
  // the walls shut out sight and light, all but the gate
  ...runs(true).map(([a,b])=>`occludeRun(${q([a,b])},false);`)].join('\n'));
 put('floors/walk/ground.js',[...stone(false),...tops,...ways.flatMap(w=>[slab(w),stair(w,true)]),`paintAssetPart(L,'windlass','bed',${gx},${y1},{});`,`paintAssetPart(L,'windlass','drum',${gx},${y1},{});`].join('\n'));
 const cut=(l,b)=>l.flatMap(r=>without(r,b));
 put('rooms/land/room.json',strip({name:'Before the castle',area:[0,0,W,H],shape:without([0,0,W,H],inside.map((v,i)=>v+(i<2?-20:40))),revealed:true,...land0,objects:[...land0.objects,...leaves],mechanisms:[portcullis]}));
 put('rooms/ward/room.json',strip({name:'Ward',area:inside,shape:built.reduce((l,b)=>cut(l,b.outer),[inside]),revealed:false,placements:yard.placements,objects:[...yard.objects,...built.map(b=>b.frontDoor)],lamps:yard.lamps}));
 const up=[[ring[0],ring[1],ring[2],WIDE],[ring[0],y1-H2,ring[2],WIDE],[ring[0],ring[1],WIDE,ring[3]],[x1-H2,ring[1],WIDE,ring[3]],...towers.map(([x,y,r])=>[x-r,y-r,2*r,2*r]),...ways.flatMap(w=>[span(w),land(w)])];
 const X=Math.min(...up.map(r=>r[0])),Y=Math.min(...up.map(r=>r[1]));
 put('rooms/ramparts/room.json',strip({name:'Wall walk',area:[X,Y,Math.max(...up.map(r=>r[0]+r[2]))-X,Math.max(...up.map(r=>r[1]+r[3]))-Y],shape:up,revealed:false,...walk,mechanisms:[winch]}));
 const hits=(to,word,mark)=>`const spots=[${ways.map(w=>{const b=span(w);return`{id:'${mark}-${w.id}',label:'${word}',x:${b[0]+b[2]/2},y:${b[1]+42},w:${b[2]},h:80,click:()=>{ALL.seen['${to}']=true;goTo('${to}')}}`}).join(',\n ')}];\nreturn {hits:()=>spots};`;
 put('rooms/ward/logic.js',hits('ramparts','Stairs to the wall','up'));put('rooms/ramparts/logic.js',hits('ward','Stairs to the ward','down'));
 for(const b of built)for(const[rid,r]of b.rooms)put(`rooms/${rid}/room.json`,strip(r));
 const ofCourse=[['smallTable','a small table in a small room'],['fieldBallista','a castle is held with engines'],['trainingDummy','soldiers train in the ward']],art=(f,file,pass)=>({id:f,file,pass,bounds:[0,0,W,H]});
 put('adventure.json',{id,title:M.title,subtitle:M.subtitle||'',stateVersion:1,identity:{culture:M.culture||['human'],geography:M.geography||'temperate',context:M.context||['common'],exceptions:[...(M.exceptions||[]),...ofCourse.filter(([a])=>used.has(a)&&!(M.exceptions||[]).some(e=>e[0]===a))].map(([asset,why])=>({asset,why}))},
  ...(built.length?{buildings:Object.fromEntries(built.map(b=>[b.id,{place:KINDS[b.kind].place}]))}:{}),
  floors:[{id:'ground',name:M.title,level:0,size:[W,H],landmarks:[{id:'gate',name:'Gate',x:gx,y:y1,w:900,h:540},...built.map(b=>({id:b.id,name:b.name,x:R(b.box[0]+b.box[2]/2),y:R(b.box[1]+b.box[3]/2),w:R(b.box[2]+200),h:R(b.box[3]+200)}))],roofs:built.map(b=>b.roof),ambient:[.6,.57,.55],fog:true,occlusion:true,sky:{indoors:built.flatMap(b=>b.indoors),windows:built.flatMap(b=>b.panes),start:M.start||'day',...(M.weather?{weather:M.weather}:{})},art:[art('ground','ground.js','terrain'),art('walls','walls.js','architecture')]},
   {id:'walk',name:'Wall walk',level:1,size:[W,H],below:'ground',ambient:[.6,.57,.55],fog:true,occlusion:false,sky:{indoors:[],windows:[],start:M.start||'day',...(M.weather?{weather:M.weather}:{})},art:[art('ground','ground.js','terrain')]}],
  rooms:[{id:'land',floor:'ground'},{id:'ward',floor:'ground'},...built.flatMap(b=>b.rooms.map(([rid])=>({id:rid,floor:'ground'}))),{id:'ramparts',floor:'walk'}],connections:[{id:'stairs',rooms:['ward','ramparts']}],
  exits:[{id:'road',name:M.road||'The road',floor:'ground',x:gx,y:H-80,on:[gx-120,H-200,240,200]}]});
 put('artwork.json',[...used].filter(a=>man.has(a)).sort());
 put('test.mjs',`// the gate, every building, and the walk with the ward below it
export default async d=>{
 const seen=id=>d.ev("!!ALL.seen['"+id+"']"),roofs=()=>d.ev('roofsOn().length'),mech=(room,id)=>d.ev("ALL.rooms['"+room+"'].mech['"+id+"'].at");
 d.check('the ward is not known yet',!await seen('ward'));await d.shot('closed');
 await d.tap('gate-left');await d.rest(1500);d.check('both leaves of the gate open',await d.ev("ENV.object('gate-left').state().o===1&&ENV.object('gate-right').state().o===1"));
 await d.tap('mech-portcullis');await d.rest(2600);d.check('the portcullis goes up',await mech('land','portcullis')==='raised');d.check('its winch has turned with it',await mech('ramparts','winch')==='wound');
 await d.ev("ALL.seen.ward=true;save();0");await d.rest(600);d.check('${built.length} buildings stand under their roofs',await roofs()===${built.length});await d.shot('ward');
 let left=${built.length};
 for(const[name,doors]of ${q(built.map(b=>[b.name,b.doors]))}){
  for(const[door,room]of doors){await d.tap(door);await d.rest(1100);d.check(name+': '+door+' opens',await seen(room))}
  d.check(name+': its roof is off, the others are on',await roofs()===--left)}
 await d.tap('up-west');await d.rest(2600);d.check('the stairs lead to the walk',await d.ev('ALL.room')==='ramparts');await d.shot('walk');
 await d.tap('mech-winch');await d.rest(2600);d.check('the winch lets the portcullis down',await mech('land','portcullis')==='lowered');
 await d.tap('down-east');await d.rest(2600);d.check('and down again',await d.ev('ALL.room')==='ward');
};`);
 return{files,problems,built,ward:ward.map(v=>v/U),size:[W,H]};
}
/* writes the map; returns what was changed by hand and so left alone, in which case nothing at all is written */
export function writeCastle(dir,{force=false}={}){
 const plan=path.join(dir,'castle.json');if(!fs.existsSync(plan))throw Error(`There is no ${plan}. Copy scripts/fixtures/hill-castle/castle.json there and change it`);
 const{files,...rest}=planCastle(read(plan),path.basename(path.resolve(dir)));return{...writePlanned(dir,files,'.castle',force),...rest}}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=process.argv[2];if(!dir||dir.startsWith('-')){console.log('node castle.mjs <dungeon-folder> [--force]   the plan is <dungeon-folder>/castle.json\nBuildings: '+Object.keys(KINDS).join(', '));process.exit(1)}
 try{const r=writeCastle(dir,{force:process.argv.includes('--force')});
  if(r.touched.length){console.log(`Nothing written. Changed by hand since the last time:\n  ${r.touched.join('\n  ')}\nGo on by hand, or give --force to lose those changes.`);process.exit(1)}
  if(r.kept.length)console.log('Your own test.mjs stays as it is.');const wrong=[...r.problems,...findLayout(dir)];for(const l of wrong)console.log('WRONG  '+l);
  console.log(`${r.built.length} buildings, a ward of ${r.ward.join(' x ')} squares. `+(wrong.length?`${wrong.length} to put right in castle.json`:'Everything stands where it should. Next: build.mjs, then test.mjs'));process.exit(wrong.length?1:0)
 }catch(e){console.log(process.env.DEBUG?e.stack:e.message);process.exit(1)}}
