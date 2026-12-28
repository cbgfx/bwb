// How a building is laid out, and whether that agrees with who lives there: wealth, ruin and new owners change the plan, not only the furniture.
//   node plan.mjs <map-folder>      one line for every building, then what to look at
// The map test prints the same questions as LOOK. It reads room.json only: the rooms that name a "building" (references/identity.md), their
// furniture and the doors between them. The numbers for each circumstance are "plan" in library/identity.json.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {identityLibrary,resolveIdentity} from './identity.mjs';import {FLAT,sizeOf} from './check-layout.mjs';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')),SQUARE=3600,OUTSIDE=' outside';   // no room can have this id
// what a room is used for, told by what stands in it
const SLEEP=/^(?!garden|rose).*(bed|Bed|bedroll|Pallet|fieldCot|hammock|silkCanopy)$/,COOK=/^(cookingHearth|stoneOven|kitchenCounter|kettleHearth|clayOven|cookingStones|makeshiftStove|fieldKitchen)$/,
 TRADE=/^(forge|anvil|shopCounter|tavernCounter|bankCounter|tollTable|copyDesk|printingPress|floorLoom|tanningVats|dyeVats)$/,SEATOFPOWER=/throne$/i,
 DAMAGE=/^(rubble|brokenMasonry|collapsedStonework|damagedFloor|exposedFoundation|fallenBeam|toppledColumn|brokenStatue|burntWall|floorHole|wallBreach|brokenTomb|caveIn|wreckedCounter)$/,SHUT=/^(boardedDoor|barricadedDoor)$/;
export const SIDES={north:[0,-1],northeast:[.7,-.7],east:[1,0],southeast:[.7,.7],south:[0,1],southwest:[-.7,.7],west:[-1,0],northwest:[-.7,-.7]};
const rects=r=>r.shape??[r.area],holds=(r,x,y)=>rects(r).some(([a,b,w,h])=>x>=a&&x<=a+w&&y>=b&&y<=b+h);
/* the rooms of every building, what they are for, how full they are, and how far each lies from the street */
export function plans(dir){
 const file=path.join(dir,'adventure.json');if(!fs.existsSync(file))return[];
 const cfg=read(file);if(!cfg.buildings)return[];
 const L=identityLibrary(),rooms=(cfg.rooms??[]).map(r=>{const f=path.join(dir,'rooms',r.id,'room.json');return{...(fs.existsSync(f)?read(f):{}),id:r.id,floor:r.floor}}).filter(r=>r.area||r.shape);
 const pieces=r=>[...(r.objects??[]),...(r.placements??[]),...(r.assemblies??[]).map(a=>({...a,asset:a.type}))].filter(p=>p.asset);
 // a door joins the rooms on its two sides, or a room and the open where the map has no room outside; stairs join floors through "connections"
 const links=[];for(const r of rooms)for(const d of r.objects??[])if(/door/i.test(d.kind??'')&&!SHUT.test(d.asset??'')){
  const a=(d.rot??0)+Math.PI/2,side=s=>rooms.find(q=>q.floor===r.floor&&[34,48,62].some(k=>holds(q,d.x+Math.cos(a)*k*s,d.y+Math.sin(a)*k*s))),u=side(1),v=side(-1);if((u||v)&&u!==v)links.push([u?.id??OUTSIDE,v?.id??OUTSIDE])}
 for(const c of cfg.connections??[])if(c.rooms?.length===2)links.push(c.rooms);
 return Object.entries(cfg.buildings).map(([id,b])=>{
  const own=rooms.filter(r=>r.building===id),ids=new Set(own.map(r=>r.id)),who=resolveIdentity({map:cfg.identity,building:b}),next=q=>links.filter(l=>l.includes(q)).map(l=>l[0]===q?l[1]:l[0]);
  const list=own.map(r=>{const p=pieces(r),has=re=>p.some(x=>re.test(x.asset)),squares=rects(r).reduce((s,q)=>s+q[2]*q[3],0)/SQUARE;
   const full=p.filter(x=>!FLAT.test(x.asset)).reduce((s,x)=>{const a=L.manifest.get(x.asset);if(!a)return s;const[w,h]=sizeOf(a,{...x.options,scale:x.scale??x.options?.scale},x.part);return s+w*h},0)/SQUARE;
   return{id:r.id,name:r.name??r.id,squares,cover:full/squares,sleep:has(SLEEP),cook:has(COOK),trade:has(TRADE),power:has(SEATOFPOWER),lit:(r.lamps??[]).some(l=>l.flame&&l.lit!==false)}});
  // walk in from outside. Without the bedrooms as a way through, some rooms may no longer be reached
  const walk=through=>{const at={};let edge=own.filter(r=>next(r.id).some(q=>!ids.has(q))).map(r=>r.id);for(let n=1;edge.length;n++){for(const q of edge)at[q]=n;edge=[...new Set(edge.filter(through).flatMap(next))].filter(q=>ids.has(q)&&!at[q])}return at};
  const room=q=>list.find(r=>r.id===q),depth=walk(()=>true),polite=walk(q=>!room(q).sleep);
  const spots=own.flatMap(r=>pieces(r).filter(p=>DAMAGE.test(p.asset)).map(p=>[p.x,p.y])),all=own.flatMap(rects),x0=Math.min(...all.map(r=>r[0])),y0=Math.min(...all.map(r=>r[1])),x1=Math.max(...all.map(r=>r[0]+r[2])),y1=Math.max(...all.map(r=>r[1]+r[3]));
  return{id,name:b.name??id,place:b.place,past:b.past,who,rooms:list,depth,polite,squares:list.reduce((s,r)=>s+r.squares,0),ways:links.filter(l=>ids.has(l[0])!==ids.has(l[1])).length,spots,box:[x0,y0,x1,y1],home:list.some(r=>r.sleep)};
 }).filter(p=>p.rooms.length);
}
/* questions for the author. Like those of identity.mjs they never fail a test */
export function checkPlan(dir){
 const L=identityLibrary(),out=[],all=plans(dir),rank=p=>Math.max(-1,...p.who.context.map(c=>L.contexts[c].kind==='rank'?L.contexts[c].order:-1));
 for(const p of all){
  const say=t=>out.push(`plan of ${p.id}: ${t}`),is=c=>p.who.context.includes(c),rule=Object.assign({},...p.who.context.map(c=>L.contexts[c].plan??{})),broken=is('ruined')||is('occupied')||is('abandoned');
  if(p.home&&!broken){
   if(rule.maxRooms&&p.rooms.length>rule.maxRooms)say(`${p.rooms.length} rooms for a poor household; it has one, two at most, and does everything there`);
   if(rule.minRooms&&p.rooms.length<rule.minRooms)say(`${p.rooms.length} rooms; people of such means have a room for each use (at least ${rule.minRooms})`);
   if(rule.apart)for(const r of p.rooms)if(r.sleep&&(r.cook||r.trade))say(`${r.id} is bedroom and ${r.cook?'kitchen':'workplace'} in one; such people keep them apart`);
   if(rule.apart)for(const r of p.rooms)if(r.sleep&&p.depth[r.id]===1)say(`the door from outside opens into the bedroom ${r.id}`);
  }
  if(rule.maxCover)for(const r of p.rooms)if(r.squares>=6&&r.cover>rule.maxCover)say(`${r.id} is ${Math.round(r.cover*100)} % furniture; wealth is more floor, not more things`);
  if(rule.threshold)for(const r of p.rooms)if(r.power&&p.depth[r.id]<rule.threshold)say(`${r.id} is entered straight from outside; a throne has a waiting room before it`);
  // one room for all has no other way round. Everyone else walks to bed without waking the neighbour
  if(!is('impoverished'))for(const r of p.rooms)if(p.depth[r.id]&&!p.polite[r.id]&&(r.sleep||r.cook||r.trade))say(`${r.id} is reached only through a bedroom`);
  if(is('military')&&p.ways>2)say(`${p.ways} ways in; a post that has to be held has one, and perhaps a back door`);
  if(is('abandoned')&&!is('occupied'))for(const r of p.rooms)if(r.lit)say(`a flame burns in ${r.id}, and nobody has been here for years. "lit":false on the lamp`);
  if(is('ruined')){const from=p.past?.broke;
   if(!from)say('ruined, but not by what. Give the building "past":{"broke":{"from":"northeast","how":"the roof fell in"}} and break it from that side');
   else if(p.spots.length>2){const[x0,y0,x1,y1]=p.box,[a,b]=SIDES[from.from],n=p.spots.filter(([x,y])=>(x-(x0+x1)/2)*a+(y-(y0+y1)/2)*b>0).length;if(n/p.spots.length<.6)say(`it broke from the ${from.from}, but only ${n} of ${p.spots.length} pieces of damage lie on that side`)}}
  if(is('occupied')){if(!p.past?.was)say('occupied, but what was it before? Give the building "past":{"was":"temple"}');if(p.who.culture.length<2)say('occupied by whom? The holders are the second culture');
   if(!p.home&&!p.rooms.some(r=>r.cook))say('nobody sleeps or cooks here; show how the new people use rooms that were not made for them')}
 }
 const homes=all.filter(p=>p.home&&rank(p)>=0&&!p.who.context.some(c=>L.contexts[c].kind==='decay'));
 for(const a of homes)for(const b of homes)if(rank(a)>=2&&rank(b)===0&&a.squares<b.squares)out.push(`plan of ${a.id}: ${Math.round(a.squares)} squares, less than the poor house ${b.id} (${Math.round(b.squares)})`);
 for(const[i,a]of homes.entries())for(const b of homes.slice(i+1))if(a.rooms.length>1&&a.rooms.length===b.rooms.length&&a.rooms.every((r,k)=>Math.abs(r.squares-b.rooms[k].squares)<.5))out.push(`plan of ${a.id}: the same rooms as ${b.id}. Two households are never twins`);
 return out;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const dir=path.resolve(process.argv[2]||'.'),l=plans(dir);if(!l.length)console.log('No buildings are declared in adventure.json (references/identity.md)');
 for(const p of l){console.log(`${p.name}: ${p.who.culture.join(' with ')}${p.who.context.length?', '+p.who.context.join(' + '):''}. ${p.rooms.length} rooms, ${Math.round(p.squares)} squares, ${p.ways} ways in`);
  for(const r of p.rooms)console.log(`  ${r.id}  ${Math.round(r.squares)} squares, ${Math.round(r.cover*100)} % furniture, ${p.depth[r.id]?p.depth[r.id]+' doors in':'no door found'}${['sleep','cook','trade','power'].filter(k=>r[k]).map(k=>', '+k).join('')}`)}
 const q=checkPlan(dir);console.log(q.length?q.map(s=>'LOOK  '+s).join('\n'):'Nothing to look at');
}
