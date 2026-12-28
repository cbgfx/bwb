// The rooms of a bastion, ready made: every facility of the 2024 Dungeon Master's Guide at the sizes the book gives it (library/bastion-rooms.json).
//   node bastion.mjs                                                   lists the rooms and their sizes
//   node bastion.mjs add <map-folder> <room> <size> <x> <y> [options]  furnishes one room of a map. x, y: top left corner of its clear floor, walls not counted
//        --floor <id>     the floor of the map (the first)             --turn 1|2|3   quarter turns clockwise: 1 brings a south door to the west
//        --w <n> --h <n>  a larger floor, in units                     --id <id>      room id, when the map already has one of this kind
//   node bastion.mjs show <new-folder>                                 makes a map of all of them, for a look
// add writes room.json with its door, enters the room in adventure.json and artwork.json, and prints the lines for the floor and the walls:
// those stay yours, because walls are shared with the rooms beside them. It never touches a room that is there already.
import fs from 'node:fs';import path from 'node:path';import{fileURLToPath,pathToFileURL}from'node:url';
import{findLayout,sizeOf,turned,inside,FLAT}from'./check-layout.mjs';import{furnish,n1}from'./furnish.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url)),read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')),q=JSON.stringify,write=(f,v)=>{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,typeof v==='string'?v.trim()+'\n':JSON.stringify(v,null,1)+'\n')};
const MAN=new Map(read(path.join(HERE,'../library/manifest.json')).assets.map(a=>[a.id,a]));
export const ROOMS=read(path.join(HERE,'../library/bastion-rooms.json')).rooms,SQUARES={cramped:[2,2],roomy:[4,4],vast:[6,6]};
const TONE={dark:[[104,100,98],[94,90,88],[112,108,106]],pale:[[132,128,122],[122,118,114],[140,136,130]],flagstones:[[118,112,108],[106,102,98],[126,120,116]],planks:[[134,92,58],[124,84,52],[142,98,64]],grass:[[104,124,76],[112,132,82],[96,116,70]],earth:[[122,100,74],[112,92,68],[130,108,80]]};
// painters draw on the floor and cannot stand in room.json: they become lines of the ground file
const PAINT={gardenBed:(x,y,o,t)=>{const[w,h]=t%2?[o.h,o.w]:[o.w,o.h];return`gardenBed(L,${n1(x-w/2)},${n1(y-h/2)},${w},${h},{crop:'${o.crop}'});`},ritualCircle:(x,y,o)=>`ritualCircle(L,${n1(x)},${n1(y)},${o.r});`};
const floorLine=(kind,x,y,w,h)=>{const b=`{x:${x},y:${y},w:${w},h:${h},tone:${q(TONE[kind])}}`,p=`box(${x},${y},${w},${h})`;return/^(grass|earth)$/.test(kind)?`meadow(L,${p},${b.slice(0,-1)}${kind==='earth'?',density:.08':''}});`:`${kind==='planks'?'planks':'flagstones'}(L,${p},${b});`};

/* One room at x, y. thick: of the wall the door stands in. Returns what room.json holds, the lines for the ground, and where its door is */
export function furnishRoom(key,size,x,y,{turn=0,id,thick=16,w:W,h:H}={}){
 const r=ROOMS.find(r=>r.key===key);if(!r)throw Error(`There is no room called ${key}. bastion.mjs lists them`);const s=r.sizes[size];if(!s)throw Error(`The book has the ${r.name} as ${Object.keys(r.sizes).join(' or ')}, not ${size}`);
 if(![0,1,2,3].includes(turn))throw Error('--turn is 0, 1, 2 or 3');id??=key;
 const[w0,h0]=(s.size||SQUARES[size]).map(v=>v*60),odd=turn%2,[w,h]=odd?[H??h0,W??w0]:[W??w0,H??h0];   // w, h: the floor before it is turned
 if(w<w0||h<h0)throw Error(`A ${size} ${r.name} needs ${odd?h0:w0} x ${odd?w0:h0} units of clear floor`);
 // in a larger room the pieces keep to the wall they stand at, and what is in the middle stays in the middle
 const grow=(v,full,more)=>v<full/3?v:v>full*2/3?v+more:v+more/2;
 // a seat goes with its table and a lamp with what it stands on
 const boxes=s.put.filter(p=>!PAINT[p[0]]&&p[0]!=='hearth'&&!FLAT.test(p[0])).map(p=>({p,box:turned(p[1],p[2],...sizeOf(MAN.get(p[0]),p[4]||{}),(p[3]||0)*Math.PI/2)}));
 const holds=p=>/^(chair|stool|barStool)$/.test(p[0])?boxes.filter(b=>/(table|desk|counter)$/i.test(b.p[0])).sort((a,b)=>Math.hypot(a.p[1]-p[1],a.p[2]-p[2])-Math.hypot(b.p[1]-p[1],b.p[2]-p[2]))[0]?.p:FLAT.test(p[0])?boxes.find(b=>b.p!==p&&inside([p[1],p[2]],b.box))?.p:null;
 const place=p=>{const[,a,b]=holds(p)||p;return[p[1]+grow(a,w0,w-w0)-a,p[2]+grow(b,h0,h-h0)-b]};
 const spin=(a,b)=>{const[p,s]=[a-w/2,b-h/2],[u,v]=[[p,s],[-s,p],[-p,-s],[s,-p]][turn];return[x+(odd?h:w)/2+u,y+(odd?w:h)/2+v]};
 const room={name:r.name,...(r.place?{identity:{place:r.place}}:{}),area:odd?[x,y,h,w]:[x,y,w,h],revealed:false,placements:[],assemblies:[],objects:[],lamps:[]},ground=[floorLine(r.floor,...room.area)],used=new Set(),tops=[];
 for(const p of s.put){const[asset,,,t=0,o={}]=p,[X,Y]=spin(...place(p)),q=(t+turn)%4,rot=q*Math.PI/2;
  if(PAINT[asset]){ground.push(PAINT[asset](X,Y,o,q));if(asset==='ritualCircle')room.lamps.push({x:n1(X),y:n1(Y),radius:240,power:1.1,color:[.72,.48,1],name:'Circle'});continue}   // a working circle glows
  if(asset==='hearth'){room.assemblies.push({type:'hearth',x:n1(X),y:n1(Y),...(rot?{rot:Math.round(rot*1e4)/1e4}:{})});used.add('hearth');continue}
  const f=furnish(MAN.get(asset),X,Y,rot,o,()=>`${id}-${asset}-${room.objects.length+1}`);used.add(asset);
  // what stands on a table has to be an object, too: placements are painted on the floor below it
  if(f.list==='placements'&&tops.some(t=>inside([X,Y],t)))f.list='objects',f.item={id:`${id}-${asset}-${room.objects.length+1}`,name:MAN.get(asset).name,...f.item};
  if(f.list==='objects')tops.push(turned(X,Y,...sizeOf(MAN.get(asset),o),rot));
  room[f.list].push(f.item);if(f.lamp)room.lamps.push(f.lamp);
  // these burn, too, and their fire is part of the piece
  if(/^(forge|cookingHearth|stoneOven)$/.test(asset))room.lamps.push({x:n1(X),y:n1(Y),flame:true,radius:320,color:[1,.56,.24],name:MAN.get(asset).name+' fire'})}
 const[side,along]=s.door||['s',w0/2],m=thick/2,at={s:[grow(along,w0,w-w0),h+m],n:[grow(along,w0,w-w0),-m],e:[w+m,grow(along,h0,h-h0)],w:[-m,grow(along,h0,h-h0)]}[side],[dx,dy]=spin(...at),upright=/[ew]/.test(side)!==!!odd;
 const door={id:id+'-door',name:r.name+' door',asset:'roomDoor',kind:'door',x:n1(dx),y:n1(dy),rot:upright?1.5708:0};
 const cx=room.area[0]+room.area[2]/2,cy=room.area[1]+room.area[3]/2;door.swing=upright?(dx<cx?1:-1):(dy>cy?1:-1);   // out of the room, like the other doors of a house
 room.objects.unshift(door);used.add('roomDoor');for(const k of['placements','assemblies','lamps'])if(!room[k].length)delete room[k];
 return{id,def:r,room,ground,door,used};
}
/* the four walls round a clear floor, thick across, with a gap of 96 for the door; for a map of its own */
export function wallsRound([x,y,w,h],door,thick){
 const m=thick/2,[l,t,r,b]=[x-m,y-m,x+w+m,y+h+m],g=48,[a,c]=[door.x,door.y];
 if(door.rot)return Math.abs(a-l)<2?[[[l,c-g],[l,t],[r,t],[r,b],[l,b],[l,c+g]]]:[[[r,c+g],[r,b],[l,b],[l,t],[r,t],[r,c-g]]];
 return Math.abs(c-b)<2?[[[a+g,b],[r,b],[r,t],[l,t],[l,b],[a-g,b]]]:[[[a-g,t],[l,t],[l,b],[r,b],[r,t],[a+g,t]]];
}
/* a rectangle without the part that another one covers */
const without=([x,y,w,h],[a,b,c,d])=>{const l=Math.max(x,a),t=Math.max(y,b),r=Math.min(x+w,a+c),u=Math.min(y+h,b+d);return r<=l||u<=t?[[x,y,w,h]]:[[x,y,w,t-y],[x,u,w,y+h-u],[x,t,l-x,u-t],[r,t,x+w-r,u-t]].filter(q=>q[2]>0&&q[3]>0)};
const jamb=d=>`paintAssetPart(L,'roomDoor','jamb',${d.x},${d.y},{variant:'oak',rot:${d.rot?'TAU/4':0}});`;

export function addRoom(dir,key,size,x,y,o={}){
 const file=path.join(dir,'adventure.json');if(!fs.existsSync(file))throw Error(`There is no map in ${dir}. map.mjs open lays one out`);
 if(![x,y].every(Number.isFinite))throw Error('Say where: x and y of the top left corner of the clear floor');
 const cfg=read(file),floor=o.floor??cfg.floors?.[0]?.id;if(!cfg.floors?.some(f=>f.id===floor))throw Error(`The map has no floor ${floor}`);
 const made=furnishRoom(key,size,x,y,o),to=path.join(dir,'rooms',made.id);if(cfg.rooms.some(r=>r.id===made.id)||fs.existsSync(to))throw Error(`The map already has a room ${made.id}. Give this one another name with --id`);
 // a yard that reaches under the new room would keep it hidden behind its open door: what is left of such rooms
 const own=made.room.area.map((v,i)=>v+[-8,-8,16,16][i]);made.reaches=cfg.rooms.filter(r=>r.floor===floor).flatMap(r=>{const f=path.join(dir,'rooms',r.id,'room.json'),j=fs.existsSync(f)?read(f):{},z=j.shape||(j.area?[j.area]:[]),left=z.flatMap(q=>without(q,own));return q(left)===q(z)?[]:[{id:r.id,shape:left}]});
 write(path.join(to,'room.json'),made.room);cfg.rooms.push({id:made.id,floor});write(file,cfg);
 const art=path.join(dir,'artwork.json'),list=fs.existsSync(art)?read(art):null;if(Array.isArray(list))write(art,[...new Set([...list,...made.used])].sort());
 return made;
}
/* A map with every room in it, one floor for each level at which the rooms come */
export function showRooms(dir,{turn=0,more=0}={}){   // turn and more: every room turned or enlarged, for the test
 if(fs.existsSync(dir)&&fs.readdirSync(dir).length)throw Error(dir+' is not empty');
 const floors=[],rooms=[],used=new Set(),T=42,GAP=78,WIDE=2340,put=(f,v)=>write(path.join(dir,f),v);
 for(const level of[...new Set(ROOMS.map(r=>r.level))]){
  const fid=level?'level-'+level:'basic',ground=[],walls={greatWalls:[],glass:[]},jambs=[],indoors=[],cells=[];
  const list=ROOMS.filter(r=>r.level===level).flatMap(r=>Object.keys(r.sizes).map(size=>{const wh=(r.sizes[size].size||SQUARES[size]).map(v=>v*60+more);return{r,size,wh:turn%2?wh.reverse():wh}})).sort((a,b)=>b.wh[1]-a.wh[1]);   // rows of equal height leave no holes
  let x=120,y=120,tall=0;for(const c of list){if(x+c.wh[0]+T+60>WIDE){x=120;y+=tall+2*T+GAP;tall=0}c.at=[x,y];x+=c.wh[0]+2*T-24+GAP;tall=Math.max(tall,c.wh[1])}
  const W=WIDE,H=Math.ceil((y+tall+120)/60)*60,hall='way-'+fid;
  for(const{r,size,at,wh}of list){const id=r.key+(Object.keys(r.sizes).length>1?'-'+size:''),m=furnishRoom(r.key,size,...at,{id,thick:r.walls?16:T,turn,w:wh[0],h:wh[1]}),a=m.room.area;m.room.revealed=true;if(Object.keys(r.sizes).length>1){m.room.name=`${r.name}, ${size}`}
   put(`rooms/${id}/room.json`,m.room);rooms.push({id,floor:fid});m.used.forEach(u=>used.add(u));cells.push(a);
   ground.push(floorLine(r.floor,...(r.walls?a:[a[0]-20,a[1]-20,a[2]+40,a[3]+40])),...m.ground.slice(1));walls[r.walls?'glass':'greatWalls'].push(...wallsRound(a,m.door,r.walls?16:T));jambs.push(jamb(m.door));
   if(!r.open)indoors.push([a[0]-T,a[1]-T,a[2]+2*T,a[3]+2*T])}
  // what is left between the rooms, in strips: the paved way
  const xs=[...new Set([0,W,...cells.flatMap(c=>[c[0],c[0]+c[2]])])].sort((a,b)=>a-b),ys=[...new Set([0,H,...cells.flatMap(c=>[c[1],c[1]+c[3]])])].sort((a,b)=>a-b),shape=[];
  for(let j=0;j<ys.length-1;j++){let run=null;for(let i=0;i<xs.length-1;i++){const mx=(xs[i]+xs[i+1])/2,my=(ys[j]+ys[j+1])/2,free=!cells.some(c=>mx>c[0]&&mx<c[0]+c[2]&&my>c[1]&&my<c[1]+c[3]);if(free){if(run)run[2]=xs[i+1]-run[0];else shape.push(run=[xs[i],ys[j],xs[i+1]-xs[i],ys[j+1]-ys[j]])}else run=null}}
  put(`rooms/${hall}/room.json`,{name:'Way between the rooms',area:[0,0,W,H],shape,revealed:true});rooms.push({id:hall,floor:fid});
  put(`floors/${fid}/ground.js`,[`flagstones(L,box(0,0,FW,FH),{x:0,y:0,w:FW,h:FH,tone:[[96,94,92],[88,86,84],[102,100,98]],cracks:.1});`,...ground].join('\n'));
  put(`floors/${fid}/walls.js`,[`greatWalls(L,${q(walls.greatWalls)});`,walls.glass.length?`folkWalls(L,${q(walls.glass)},{style:'glass'});`:'',...jambs].join('\n'));
  floors.push({id:fid,name:level?'Level '+level:'Basic rooms',level:floors.length,size:[W,H],ambient:[.62,.59,.57],fog:false,occlusion:true,sky:{indoors,windows:[]},art:[{id:'ground',file:'ground.js',pass:'terrain',bounds:[0,0,W,H]},{id:'walls',file:'walls.js',pass:'architecture',bounds:[0,0,W,H]}]});
 }
 put('adventure.json',{id:path.basename(path.resolve(dir)),title:'Bastion Rooms',subtitle:'Every room of the book',stateVersion:1,identity:{place:'bastion',culture:['human'],geography:'temperate',context:['common']},floors,rooms});
 put('artwork.json',[...used,'folkWalls'].sort());
 put('test.mjs',`export default async d=>{\n for(const f of ${q(floors.map(f=>f.id))}){await d.ev("goTo('way-"+f+"')");d.check(f+' opens',await d.until("scene.id==='"+f+"'",20000));await d.rest(1500);await d.shot(f)}\n};`);
 return{floors,rooms};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2),opt={},pos=[];for(let i=0;i<args.length;i++)if(args[i].startsWith('--'))opt[args[i].slice(2)]=args[++i];else pos.push(args[i]);
 try{
  if(pos[0]==='add'){for(const k of['turn','w','h'])if(opt[k]!==undefined)opt[k]=Number(opt[k]);
   const m=addRoom(pos[1],pos[2],pos[3],Number(pos[4]),Number(pos[5]),opt),d=m.door;
   console.log(`rooms/${m.id}/room.json is written. Still yours:\n\nground file:\n  ${m.ground.join('\n  ')}\nwalls file, the door in a gap of 96 at ${d.x}, ${d.y}:\n  ${jamb(d)}\n  its walls: ${q(wallsRound(m.room.area,d,16))}${m.def.walls?`\n  of glass: folkWalls(L,[...],{style:'glass'})`:''}\nadventure.json: ${m.def.open&&!m.def.walls?'it lies under the open sky: keep it out of "indoors"':m.def.walls?'glass lets the sky in: keep it out of "indoors"':'add it, walls included, to "indoors" of a floor with a sky'}\nThe door stands in a wall 16 thick (partitions). In another wall, or a wall that runs elsewhere, move the door to its middle line.\n`);
   for(const r of m.reaches)console.log(`rooms/${r.id}/room.json reaches under the new room, which would stay dark behind its open door. Give it\n  "shape": ${q(r.shape)}\n`);
   for(const l of findLayout(pos[1]))console.log('WRONG  '+l)}
  else if(pos[0]==='show'&&pos[1]){showRooms(pos[1]);const l=findLayout(pos[1]);for(const x of l)console.log('WRONG  '+x);console.log(l.length?`\n${l.length} to put right in library/bastion-rooms.json`:'Everything stands where it should');process.exit(l.length?1:0)}
  else{let was;for(const r of ROOMS){if(r.level!==was)console.log(r.level?`\nfrom level ${r.level}`:'basic rooms');was=r.level;console.log(`  ${r.key.padEnd(22)}${Object.keys(r.sizes).join(', ')}`)}}
 }catch(e){console.log(e.message);process.exit(1)}
}
