import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {takeIdentity} from './identity.mjs';
import {TABLE_DETAIL} from './artwork-codec.mjs';

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const validId = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/;
const boundsOK = box => Array.isArray(box) && box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0;
const fail = message => { throw Error('adventure.json: '+message) };
const read = file => fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
const passes = ['terrain','architecture','furniture'];

function index(items, label) {
 if (!Array.isArray(items)) fail(label+' must be an array');
 const found = new Map();
 for (const item of items) {
  if (typeof item?.id !== 'string' || !validId.test(item.id) || Object.hasOwn(Object.prototype,item.id) || found.has(item.id)) {
   fail('invalid or duplicate '+label+' ID '+item?.id);
  }
  found.set(item.id,item);
 }
 return found;
}
function source(folder, file, extension) {
 if (typeof file !== 'string' || !validId.test(path.basename(file,extension)) || file !== path.basename(file) || !file.endsWith(extension)) {
  fail('expected a local '+extension+' filename in '+folder);
 }
 return read(path.join(folder,file));
}
function providedData(owner,folder){
 if(owner.data!==undefined&&owner.dataFile!==undefined)fail('choose data or dataFile for '+owner.id);
 return owner.dataFile===undefined?owner.data:JSON.parse(source(folder,owner.dataFile,'.json'));
}
function layout([w,h]) {
 const tiled = w*h > 1920*1080 || Math.max(w,h)>1920;
 let q=tiled?2:TABLE_DETAIL;
 if (tiled) while (Math.max(w,h)*q>2048) q/=2;   // the small picture of the whole floor; its close view is made of tiles
 return {w,h,q,tiled};
}
const without = (obj,keys) => Object.fromEntries(Object.entries(obj).filter(([key])=>!keys.includes(key)));

/* ---- rooms declared in JSON: placements, assemblies and objects name canonical assets; their artwork is prepared here ---- */
const skill=name=>read(fileURLToPath(new URL('../'+name,import.meta.url)));
let materials,catalog,rules;
/* the engine's own mechanism rules (engine/mechanisms.js, the part before its runtime), so build and play agree */
export function mechanismRules(){
 rules??={rules:vm.runInNewContext(skill('engine/mechanisms.js').split('/* ---- runtime')[0]+';MECH_RULES'),
  liquids:Object.keys(JSON.parse(skill('library/liquids.json')).presets),atmospheres:Object.keys(JSON.parse(skill('library/atmospheres.json')).presets),tints:Object.keys(JSON.parse(skill('library/atmospheres.json')).tints||{})};
 return rules;
}
function canonical(){
 // the engine's own rules decide which damage states exist, so the compiler and the runtime cannot disagree
 materials??=vm.runInNewContext(`const CANONICAL_MATERIALS=${skill('library/materials.json')};const CANONICAL_ASSET_MATERIALS=${skill('library/asset-materials.json')};${skill('engine/env.js').split('const ENV_ART=')[0]};ENV_MATERIALS`);
 catalog??=new Map(JSON.parse(skill('library/manifest.json')).assets.map(a=>[a.id,a]));
 return {materials,catalog};
}
/* A lamp with a flame, or one the author named, is a fixture the DM can light and put out: it gets an id and the name of what stands there.
   One that stands on an object goes out for good when that object is destroyed. */
// what burns or shines and can be put out carries "light" in library/manifest.json: flame or glass
const burns=(asset,catalog)=>asset==='forge'||!!catalog.get(asset)?.light;
/* ties a fixture to the light that burns on it, a lamp or one light of a mechanism: its coals and glass go dark with it. The fixture is painted cold, the light draws what glows */
function giveHeat(l,near,catalog,heats){
 const art=near&&!near.part&&catalog.get(near.asset);if(!/prop$/.test(art?.type)||near.options?.heat)return;
 const v=near.options?.v??Math.abs(Math.round(near.x+near.y))%(art.type==='prop'?Math.min(2,art.variants.count):2),options={...near.options,v},side=Math.ceil(Math.max(...sizeWith(art,near.options))*1.3+24),sprite=`heat:${near.asset}:${digest(options).slice(0,8)}`;
 near.options={...options,heat:'cold'};heats.set(sprite,{asset:near.asset,options,size:[side,side]});l.heat={x:near.x,y:near.y,rot:near.rot||0,scale:near.scale||1,sprite};
}
const fixtureAt=(l,things,catalog)=>things.filter(o=>burns(o.asset,catalog)&&Math.hypot(o.x-l.x,o.y-l.y)<=60).sort((a,b)=>Math.hypot(a.x-l.x,a.y-l.y)-Math.hypot(b.x-l.x,b.y-l.y))[0];
function nameLamps(lamps,things,catalog,heats){
 const seen=new Set(),own=lamps.filter(l=>l.flame||l.name);
 for(const l of own){
  const near=fixtureAt(l,things,catalog);
  l.id??=`${Math.round(l.x)}-${Math.round(l.y)}`;if(!validId.test(l.id)||seen.has(l.id))fail('invalid or duplicate lamp '+l.id);seen.add(l.id);
  giveHeat(l,near,catalog,heats);
  l.name??=near?.name||(near?catalog.get(near.asset).name:'Torch');if(near?.id)l.object=near.id;
 }
 for(const name of new Set(own.map(l=>l.name))){const same=own.filter(l=>l.name===name);if(same.length>1)same.forEach((l,i)=>{l.name=`${name} ${i+1}`})}
 return lamps;
}
/* a door is its middle, its turn and the way it opens; everything else follows from the 96-unit gap every door frame of the library fits */
function openingOf(o,room){
 if(!['door','secretDoor','wall'].includes(o.kind))return o;
 const door=o.kind==='door',q={asset:door?'swingDoor':'walls',...o};if(q.line&&(!door||q.hinge))return q;
 if(!Number.isFinite(q.x)||!Number.isFinite(q.y))fail(`${o.kind} ${o.id} in room ${room} needs x and y`);
 const c=Math.cos(q.rot||0),s=Math.sin(q.rot||0),at=d=>[q.x+c*d,q.y+s*d].map(v=>Math.round(v*100)/100);
 if(door){q.arm??=30;q.swing??=1;q.hinge??=at(-q.arm)}else q.len??=96;
 const half=(door?q.gap||96:q.len)/2;q.line??=[at(-half),at(half)];return q}
/* how much room an asset takes with these options: its standard size, and more when a measure asks for more than its default.
   A long measure (l) runs along the side it fits; w then runs across it */
export function sizeWith(a,options={}){
 const more=k=>{const v=options?.[k],q=a.parameters?.[k]?.default;return typeof v==='number'&&typeof q==='number'?Math.max(0,v-q):0};
 let [w,h]=a.dimensions,along=null;const p=a.parameters||{},l=p.l?.default;
 if(typeof l==='number')along=w>=l&&h>=l?(p.d||p.h?0:p.w?1:h>w?1:0):h>w?1:0;
 const grow=[more('w'),more('h')+more('d')];if(along===0&&!p.d&&!p.h||along===null&&!p.h&&p.w?.default>w&&p.w.default<=h)grow.reverse();if(along!==null)grow[along]+=more('l');
 const round=2*more('r')+more('size');return [w+grow[0]+round,h+grow[1]+round];
}
let wetAssets;const WET=()=>wetAssets??=JSON.parse(skill('library/liquids.json')).assets;   // artwork with water in it
const DECLARED_SPRITE='return declaredSprite(data);';
/* one object in the form every copy shares: the artwork of thirty chairs is prepared, stored and uploaded once */
export function objectRecipe(o){
 const {catalog}=canonical(),a=catalog.get(o.asset);
 if(!a)fail('unknown asset '+o.asset);
 const kind=o.kind||'furniture',part=o.part||(kind==='door'?'leaf':undefined),size=o.size||a.components.find(c=>c.id===part)?.dimensions||sizeWith(a,o.options);
 return JSON.parse(JSON.stringify({id:'shared',asset:o.asset,kind,part:o.part,options:o.options||{},size,
  materials:o.materials,componentMasks:o.componentMasks,shineKeeps:o.shineKeeps,protection:o.protection==='indestructible'?o.protection:undefined,
  breaks:o.breaks,allowForceBurn:o.allowForceBurn,allowForceBreak:o.allowForceBreak,w:o.w,len:o.len,wall:o.wall,tone:o.tone,breach:o.breach,stub:o.stub,debrisSide:o.debrisSide,variant:o.variant,below:o.below,hole:o.hole,fallDir:o.fallDir}));
}
export function objectStates(recipe){
 const {materials}=canonical(),physical=materials.resolve(recipe);
 return {burns:physical.flammability>=2,states:materials.states(recipe.kind).filter(s=>materials.reachable({...recipe,physical},s)),made:s=>materials.made(recipe.kind,s)};
}
/* "seats" on a table: 8, or {"n":8,"asset":"stool","ends":2,"quality":"royal"}; chairs are of the same quality as their table unless told. Each sits in a square of its own; a table that can grow becomes long enough,
   and the seats stand at its edge with their backs to the room. So nobody measures chairs */
function seated(o,room){
 if(o.seats===undefined)return[o];
 const{seats,...table}=o,made=seats.quality??o.options?.quality,s=typeof seats==='number'?{n:seats}:seats||{},a=canonical().catalog.get(o.asset),seat=s.asset||'chair',look=made&&canonical().catalog.get(seat)?.parameters.quality?{options:{quality:made}}:{},who=`${o.id||o.asset} in room ${room}`,p=a?.parameters||{},k=o.scale||o.options?.scale||1,turn=o.rot||0;
 if(!a||!/table$/i.test(o.asset))fail(`seats belong to a table: ${who}`);if(!canonical().catalog.get(seat))fail(`${who}: unknown seat ${seat}`);
 if(![o.x,o.y].every(Number.isFinite))fail(`${who} needs x and y`);if(!Number.isInteger(s.n)||s.n<1||s.n>40)fail(`${who}: seats is a whole number from 1 to 40`);
 const ends=s.ends??0;if(![0,1,2].includes(ends)||ends>s.n)fail(`${who}: ends is 0, 1 or 2`);
 const opt={...o.options},out=[],put=(x,y,rot)=>{const c=Math.cos(turn),q=Math.sin(turn),r=Math.atan2(Math.sin(turn+rot),Math.cos(turn+rot)),n=v=>Math.round(v*100)/100;out.push({id:`${o.id}-seat${out.length+1}`,asset:seat,...look,x:n(o.x+x*c-y*q),y:n(o.y+x*q+y*c),...(Math.abs(r)>1e-6?{rot:Math.round(r*1e4)/1e4}:{})})};
 const limit=(key,v)=>{if(p[key].max&&v>p[key].max)fail(`${who} would have to be ${Math.round(v)} long for ${s.n} seats; ${o.asset} ends at ${p[key].max}. Use two tables`);return v};
 if(p.r){const r=limit('r',Math.max(opt.r||p.r.default,Math.ceil((s.n*58/(2*Math.PI)-18)/k)));opt.r=r;for(let i=0;i<s.n;i++){const t=i*2*Math.PI/s.n,R=r*k+18;put(Math.sin(t)*R,-Math.cos(t)*R,t)}}
 else{const key=p.w?'w':p.l?'l':null,side=Math.ceil((s.n-ends)/2),base=a.footprint||a.dimensions,deep=(opt.h||opt.d||p.h?.default||p.d?.default||base[1])*k,need=side*60/k;let long=key?opt[key]||p[key].default:base[0];
  if(need>long){if(!key)fail(`${who}: ${o.asset} has one size and takes ${2*Math.floor(long*k/60)+ends} seats at most. longTable, dwarfTable, councilTable and banquetTable grow`);long=limit(key,need)}if(key)opt[key]=long;
  for(const[n,y,rot]of[[side,-deep/2-18,0],[s.n-ends-side,deep/2+18,Math.PI]])for(let i=0;i<n;i++)put((i-(n-1)/2)*Math.max(60,long*k/Math.max(1,n)),y,rot);
  for(let i=0;i<ends;i++)put((i?1:-1)*(long*k/2+18),0,i?Math.PI/2:-Math.PI/2)}
 return[{...table,options:opt},...out];
}
/* "faces":"<id>" turns a piece so that its front looks at another piece of the room: a chair to the fire, a throne to the altar. Nobody works out an angle */
function turnToFace(pieces,targets,room){
 for(const p of pieces)if(p.faces!==undefined){
  const who=`${p.id||p.asset} in room ${room}`,t=targets.find(q=>q.id===p.faces);
  if(!t||t===p)fail(`${who} faces ${p.faces}, which is no other piece of this room with that id`);if(p.rot!==undefined)fail(`${who} has both "faces" and "rot": give one`);
  if(Math.hypot(t.x-p.x,t.y-p.y)<1)fail(`${who} stands on ${p.faces} and cannot face it`);
  p.rot=Math.round(Math.atan2(p.x-t.x,t.y-p.y)*1e4)/1e4;delete p.faces}
}
function declared(r,known,rooms){
 const parts=[],sprites=[],assets=new Set(),{catalog}=canonical(),listed=(key)=>{const v=r[key]??[];if(!Array.isArray(v))fail(`${key} of room ${r.id} must be an array`);return v};
 const point=(o,what)=>{if(!Number.isFinite(o.x)||!Number.isFinite(o.y))fail(`${what} in room ${r.id} needs x and y`)};
 const clone=o=>({...o}),placed=listed('placements').map(clone),stand=listed('objects').flatMap(o=>seated(clone(o),r.id)).map(o=>openingOf(o,r.id)),heats=new Map();
 turnToFace([...stand,...placed],[...stand,...placed,...listed('assemblies').map(a=>({id:'fireplace',...a}))],r.id);
 for(const o of stand)if(o.pair!==undefined){const q=stand.find(p=>p.id===o.pair);if(o.kind!=='door'||q===o||q?.kind!=='door'||q.pair!==o.id)fail(`door ${o.id} in room ${r.id}: pair names the other leaf of a double door in the same room, and that leaf names this one`)}
 const lamps=nameLamps(listed('lamps').map(l=>{point(l,'lamp');return{...l}}),[...stand,...placed],catalog,heats);
 const mechanisms=listed('mechanisms').map(m=>({...m,...(m?.type==='lights'&&!m.asset&&Array.isArray(m.lights)?{lights:m.lights.map(clone)}:{})}));
 for(const m of mechanisms)if(m.type==='lights'&&!m.asset)for(const l of m.lights||[])giveHeat(l,fixtureAt(l,[...stand,...placed],catalog),catalog,heats);
 for(const[id,data]of heats){assets.add(data.asset);sprites.push({id,lazy:false,code:'return heatSprite(data);',data})}
 for(const [i,p] of placed.entries()){
  const a=catalog.get(p.asset);if(!a)fail(`room ${r.id} places an unknown asset ${p.asset}`);point(p,'placement '+p.asset);assets.add(p.asset);
  const part=p.part&&a.components.find(c=>c.id===p.part);if(p.part&&!part)fail(`${p.asset} has no part ${p.part}`);
  const [w,h]=part?.dimensions||a.dimensions,o={...p.options,...(p.rot!==undefined?{rot:p.rot}:{}),...(p.scale!==undefined?{scale:p.scale}:{})};
  const reach=Math.hypot(Math.max(w,o.w||0,2*(o.r||0)),Math.max(h,o.h||0,o.d||0,2*(o.r||0)))/2*(p.scale||1)+60;
  parts.push({id:'placement-'+i,pass:p.pass||'furniture',bounds:[p.x-reach,p.y-reach,2*reach,2*reach],data:{...p,options:o},
   code:'data.part?paintAssetPart(L,data.asset,data.part,data.x,data.y,data.options):place(L,data.asset,data.x,data.y,data.options);'});
 }
 for(const a of listed('assemblies')){
  if(a.type!=='hearth')fail(`room ${r.id} names an unknown assembly ${a.type}`);point(a,'hearth');
  const id=a.id||'fireplace',reach=Math.hypot(a.w||150,a.d||70)+60;
  parts.push({id:'assembly-'+id,pass:'furniture',bounds:[a.x-reach,a.y-reach,2*reach,2*reach],data:a,code:'hearthAssembly(data).paint(L);'});
  for(const name of [id+'_coals',...(a.chimney?[id+'_chimney']:[])])sprites.push({id:name,lazy:false,code:'return hearthAssembly(data.o).sprites()[data.name]();',data:{o:a,name}});
 }
 let burns=false;
 const objects=stand.map(o=>{
  if(typeof o.id!=='string'||!validId.test(o.id)||known.has(o.id))fail('invalid or duplicate object ID '+o.id);
  known.add(o.id);const recipe=objectRecipe(o),s=objectStates(recipe);burns||=s.burns;assets.add(o.asset);
  if(!o.line)point(o,'object '+o.id);
  for(const state of s.states)sprites.push({id:`env:${o.id}:${state}`,lazy:state!=='intact',...(s.made(state)?{made:true}:{}),code:DECLARED_SPRITE,data:{object:recipe,state}});
  const wet=!o.part&&WET()[o.asset];
  if(wet){const sprite='wet:'+digest(recipe).slice(0,12);o={...o,wet:{...wet,sprite}};if(!sprites.some(s=>s.id===sprite))sprites.push({id:sprite,lazy:false,code:'return wetSprite(data);',data:{object:recipe,preset:wet.preset}})}
  return {name:catalog.get(o.asset).name,...o,kind:recipe.kind,size:recipe.size};
 });
 if(burns)for(let v=0;v<4;v++)sprites.push({id:`env:decal:scorch:${v}`,lazy:true,code:DECLARED_SPRITE,data:{decal:`env:decal:scorch:${v}`}});
 // mechanisms: the artwork a transform or a lights fixture names, the links of its chains, and the mask of a liquid or aura region, prepared once like any sprite
 for(const m of mechanisms){
  if(typeof m?.id!=='string'||!validId.test(m.id))fail(`room ${r.id} has a mechanism without a valid id`);
  if((m.type==='transform'||m.type==='lights')&&m.asset&&!m.sprite){
   const a=catalog.get(m.asset);if(!a)fail(`mechanism ${m.id} names an unknown asset ${m.asset}`);
   const part=m.part&&a.components.find(c=>c.id===m.part);if(m.part&&!part)fail(`${m.asset} has no part ${m.part}`);
   if(a.type==='assembly'&&!part)fail(`mechanism ${m.id}: ${m.asset} is an assembly; name its moving part`);
   assets.add(m.asset);
   sprites.push({id:'mech:'+m.id,lazy:false,code:'return mechanismSprite(data);',data:{asset:m.asset,part:m.part,options:m.options||{},size:m.size||part?.dimensions||sizeWith(a,m.options)}});
   if(m.type==='lights'&&m.offOptions)sprites.push({id:'mech:'+m.id+':off',lazy:false,code:'return mechanismSprite(data);',data:{asset:m.asset,part:m.part,options:{...m.options,...m.offOptions},size:m.size||part?.dimensions||sizeWith(a,{...m.options,...m.offOptions})}});
  }
  // chains are laid from the library linkedChain run, one sprite for the room
  if(m.type==='transform'&&m.chains?.length&&!sprites.some(s=>s.id==='mech:chain')){assets.add('linkedChain');sprites.push({id:'mech:chain',lazy:false,code:'return mechanismSprite(data);',data:{asset:'linkedChain',part:'run',options:{},size:catalog.get('linkedChain')?.components.find(c=>c.id==='run')?.dimensions}})}
  if((m.type==='liquid'||m.type==='aura')&&(m.region||m.room)){
   const owner=rooms.get(m.room||r.id);if(!owner)fail(`mechanism ${m.id} names an unknown room ${m.room}`);
   const region=m.region||{rects:owner.shape||[owner.area]};
   sprites.push({id:'mech:'+m.id+':mask',lazy:false,code:'return mechanismMask(data);',data:{region,soft:m.soft??(m.type==='aura'?18:4)}});
  }
 }
 const overlays=listed('overlays');
 for(const o of overlays){
  if(typeof o?.id!=='string'||!validId.test(o.id))fail(`room ${r.id} has an overlay without a valid id`);
  if(typeof o.sprite!=='string'||!(r.sprites||[]).some(sp=>sp.id===o.sprite))fail(`overlay ${o.id} names no sprite of room ${r.id}`);
  point(o,'overlay '+o.id);
 }
 if(objects.length)assets.add('brokenFurniture');   // what destroyed furniture is painted with
 return {parts,sprites,assets,objects,lamps,mechanisms,overlays};
}
export const sharedDecals=()=>[0,1,2,3].map(v=>({id:`env:decal:scorch:${v}`,code:DECLARED_SPRITE,data:{decal:`env:decal:scorch:${v}`}}));

export function readAdventure(dir) {
 const file=path.join(dir,'adventure.json');
 // Earlier projects may already have an unrelated adventure.json alongside their entry point.
 if (!fs.existsSync(file) || fs.existsSync(path.join(dir,'dungeon.js'))) return null;
 const cfg=JSON.parse(read(file));
 index([cfg],'adventure');
 if (typeof cfg.title !== 'string' || !cfg.title.trim()) fail('title is required');
 const at=(kind,id)=>path.join(dir,kind,id);
 const floors=index(cfg.floors,'floor');
 const roomIndex=index(cfg.rooms,'room'),rooms=new Map();
 for(const {id,floor,...extra} of roomIndex.values()){
  if(Object.keys(extra).length)fail('put room '+id+' settings in rooms/'+id+'/room.json');
  const local=JSON.parse(read(path.join(at('rooms',id),'room.json')));
  if(local.id!==undefined||local.floor!==undefined)fail('room IDs and floor membership belong in adventure.json');
  rooms.set(id,{...local,id,floor});
 }
 takeIdentity(cfg,rooms.values(),fail);   // why the place looks so: for the author, never packed
 const connections=index(cfg.connections??[],'connection');
 for(const c of connections.values()){
  c.data=providedData(c,at('connections',c.id));
  delete c.dataFile;
 }
 if (!floors.size || !rooms.size) fail('at least one floor and room are required');
 for(const x of index(cfg.exits??[],'exit').values()){   // ways out, for a .bwa to join to another map
  const size=floors.get(x.floor)?.size;if(!size)fail('exit '+x.id+' names no floor of this map');
  if(![x.x,x.y].every(Number.isFinite)||x.x<0||x.y<0||x.x>size[0]||x.y>size[1])fail('exit '+x.id+' needs x and y on floor '+x.floor);
  if(typeof x.name!=='string'||!x.name.trim())fail('exit '+x.id+' needs a name');
 }
 const work = new Map(), known = new Set(), assets = new Set(), allMechanisms = [], allOverlays = [];
 function artwork(item, folder, owner) {
  const shared=providedData(item,folder);
  return [...index(item.art??[],'artwork').values()].map(part=>{
   if (!boundsOK(part.bounds) || !passes.includes(part.pass)) fail('invalid bounds or pass for '+owner+'/'+part.id);
   const code=source(folder,part.file,'.js');
   const data=providedData(part,folder)??shared??null;
   const id=owner+'/'+part.id;
   const seed=parseInt(digest(id).slice(0,8),16)|0;
   return {id, code, data, seed, bounds:part.bounds, pass:passes.indexOf(part.pass)};
  });
 }
 for (const f of floors.values()) {
  if (!Array.isArray(f.size) || f.size.length!==2 || f.size.some(n=>!Number.isSafeInteger(n)||n<1||n%60!==0)) {
   fail(f.id+' size must be two positive multiples of the 60-unit grid');
  }
  if (f.cacheArtwork===false) fail(f.id+' uses modular artwork and requires baking');
  const folder=at('floors',f.id);
  work.set(f.id,{id:f.id, layout:layout(f.size), reuse:f.reuse??true,
   parts:artwork(f,folder,'floor/'+f.id), sprites:[]});
 }
 // a floor above ground that says nothing about the sky gets no weather, daylight or moonlight: easily missed, so the build says so
 for(const f of floors.values())if((f.level??0)>=0&&f.sky===undefined&&![...rooms.values()].some(r=>r.floor===f.id&&r.sky!==undefined))
  console.warn(`Note: floor "${f.id}" is above ground but does not declare "sky", so weather and day or night change nothing there. Open air: "sky":{}. Fully enclosed: "sky":false.`);
 for (const r of rooms.values()) {
  if (!floors.has(r.floor) || floors.has(r.id) || !boundsOK(r.area) ||
      (r.shape!==undefined&&(!Array.isArray(r.shape)||!r.shape.length||!r.shape.every(boundsOK)))) {
   fail('invalid floor, ID or geometry for room '+r.id);
  }
  const floor=work.get(r.floor),folder=at('rooms',r.id);
  floor.parts.push(...artwork(r,folder,'room/'+r.id));
  const own=declared(r,known,rooms);own.assets.forEach(a=>assets.add(a));if(own.objects.length)r.objects=own.objects;if(own.lamps.length)r.lamps=own.lamps;if(own.mechanisms.length)r.mechanisms=own.mechanisms;
  for(const m of own.mechanisms)allMechanisms.push(m);for(const o of own.overlays)allOverlays.push(o.id);
  floor.parts.push(...own.parts.map(p=>{const id='room/'+r.id+'/'+p.id;return {...p,id,pass:passes.indexOf(p.pass),seed:parseInt(digest(id).slice(0,8),16)|0}}));
  floor.sprites.push(...own.sprites.map(sp=>({room:r.id,...sp})));
  for (const sp of index(r.sprites??[],'sprite').values()) {
   floor.sprites.push({room:r.id,id:sp.id,lazy:sp.lazy===true,code:source(folder,sp.file,'.js'),data:providedData(sp,folder)??null});
  }
 }
 for (const c of connections.values()) {
  if (!Array.isArray(c.rooms) || c.rooms.length!==2 || c.rooms[0]===c.rooms[1] || c.rooms.some(id=>!rooms.has(id))) {
   fail('connection '+c.id+' must join two different room IDs');
  }
  const [a,b]=c.rooms.map(id=>rooms.get(id));
  if (a.floor!==b.floor && c.art?.length) fail('cross-floor connections cannot own floor artwork');
  const folder=at('connections',c.id);
  work.get(a.floor).parts.push(...artwork(c,folder,'connection/'+c.id));
 }
 for(const f of work.values()) {
  if (![...rooms.values()].some(r=>r.floor===f.id)) fail('floor '+f.id+' has no rooms');
  f.parts.sort((a,b)=>a.pass-b.pass);
 }
 // "below":"ground": the floor below, painted first and a little darker, exactly as it is painted there
 const under=new Map(),lower=id=>{
  if(under.has(id))return under.get(id);const f=floors.get(id),own=work.get(id),b=f.below;under.set(id,own.parts);
  if(b===undefined)return own.parts;
  const g=floors.get(b);if(!g||b===id||(g.level??0)>=(f.level??0))fail('floor '+id+' names a floor below that is not below it: '+b);
  if(g.size.join()!==f.size.join())fail('floors '+id+' and '+b+' must have the same size, so that they lie on one grid');
  const things=[...rooms.values()].filter(r=>r.floor===b).flatMap(r=>(r.objects||[]).filter(o=>!['window','wall','secretDoor'].includes(o.kind)&&Number.isFinite(o.x)).map(o=>{
   const part=o.part||(o.kind==='door'?'leaf':undefined),reach=Math.hypot(...o.size)/2*(o.scale||1)+90;assets.add(o.asset);
   return{id:'room/'+r.id+'/object-'+o.id,bounds:[o.x-reach,o.y-reach,2*reach,2*reach],data:{asset:o.asset,part,x:o.x,y:o.y,options:{...o.options,...(o.rot!==undefined?{rot:o.rot}:{}),...(o.scale!==undefined?{scale:o.scale}:{})}},
    code:'data.part?paintAssetPart(L,data.asset,data.part,data.x,data.y,data.options):place(L,data.asset,data.x,data.y,{...data.options,unique:true});'}}));   // unique: objects stand exactly as turned, not as one of the reused, slightly turned pictures
  const seen=[...lower(b),...things.map(p=>({...p,seed:parseInt(digest(p.id).slice(0,8),16)|0}))].map(p=>({...p,id:'below/'+p.id,pass:-1,code:`const __walls=SIGHT.walls.length;try{\n${p.code}\n}finally{SIGHT.walls.length=__walls}`}));   // walls down there block no sight up here
  own.parts=[...seen,{id:'below/shade',pass:-1,seed:1,data:null,bounds:[0,0,...f.size],code:"L.a.fillStyle='rgba(14,12,20,.24)';L.a.fillRect(0,0,FW,FH);"},...own.parts];
  // and its lamps burn up here as they burn down there, unless this floor or a roof down there lies over them
  const inside=[...(f.sky?.indoors||[]),...(g.sky?.indoors||[])].filter(boundsOK),host=[...rooms.values()].find(r=>r.floor===id),burning=f.sky===false||!host?[]:[...rooms.values()].filter(r=>r.floor===b).flatMap(r=>(r.lamps||[]).map(l=>({...l,room:r.id}))).filter(l=>!inside.some(([x,y,w,h])=>l.x>=x&&l.x<=x+w&&l.y>=y&&l.y<=y+h));
  if(burning.length){host.lampsBelow=burning;for(const sprite of new Set(burning.map(l=>l.heat?.sprite).filter(Boolean)))if(!own.sprites.some(s=>s.id===sprite&&s.room===host.id))own.sprites.push({...work.get(b).sprites.find(s=>s.id===sprite),room:host.id})}
  under.set(id,own.parts);return own.parts;
 };
 for(const id of floors.keys())lower(id);
 // roofs over buildings nobody has entered: one picture each, open above the doors in the outer walls
 for(const f of floors.values())for(const u of index(f.roofs??[],'roof').values()){
  const a=canonical().catalog.get(u.asset??='hippedRoof');if(!a)fail('roof '+u.id+' names an unknown asset '+u.asset);assets.add(u.asset);
  if(![u.x,u.y,u.w,u.h].every(Number.isFinite))fail('roof '+u.id+' needs x, y (its middle), w and h');
  if(!Array.isArray(u.rooms)||!u.rooms.length||u.rooms.some(id=>rooms.get(id)?.floor!==f.id))fail('roof '+u.id+' needs the rooms under it, all on floor '+f.id);
  if(u.rooms.some(id=>rooms.get(id).revealed))fail('roof '+u.id+' lies over a room that is revealed from the start');
  const doors=[...rooms.values()].filter(r=>r.floor===f.id).flatMap(r=>(r.objects||[]).filter(o=>o.kind==='door'&&Number.isFinite(o.x))),notches=[];
  for(const o of doors){const dx=o.x-u.x,dy=o.y-u.y,ex=u.w/2-Math.abs(dx),ey=u.h/2-Math.abs(dy);if(ex<-40||ey<-40||Math.min(ex,ey)>64)continue;
   const upright=ex<ey,d=upright?dx:dy,edge=(upright?u.w:u.h)/2+40,from=d<0?-edge:d-26,deep=d<0?d+26+edge:edge-d+26;   // from the eaves to the inner face of the wall
   notches.push(upright?[from,dy-56,deep,112]:[dx-56,from,112,deep])}
  work.get(f.id).sprites.push({room:u.rooms[0],id:'roof:'+u.id,lazy:false,code:'return roofSprite(data);',data:{asset:u.asset,w:u.w,h:u.h,options:{...(a.parameters?.w?{w:u.w}:{}),...(a.parameters?.h?{h:u.h}:{}),...u.options},notches:u.open===false?[]:notches}});
 }
 // liquids in the ground move: the first room of the floor holds the mask of each (liquidSheet in library/liquids.js)
 const {presets,assets:wet}=JSON.parse(skill('library/liquids.json')),shared=fs.existsSync(path.join(dir,'library.js'))?read(path.join(dir,'library.js')):'';
 for(const f of work.values()){
  const text=f.parts.map(p=>p.code+JSON.stringify(p.data?.asset??'')).join('\n')+shared,room=[...rooms.values()].find(r=>r.floor===f.id).id,found=new Set();
  if(/\bliquidGround\(/.test(text)){for(const m of text.matchAll(/\bpreset:\s*['"](\w+)['"]/g))if(presets[m[1]])found.add(m[1]);if(/\bliquidGround\((?:(?!preset)[^;])*(?:;|$)/m.test(text))found.add('water')}
  for(const[asset,{preset}]of Object.entries(wet))if(new RegExp('[\'"]'+asset+'[\'"]').test(text))found.add(preset);
  const wetRooms=[...new Set(f.sprites.filter(s=>s.id.startsWith('wet:')).map(s=>s.room))];if(wetRooms.length)floors.get(f.id).wetRooms=wetRooms;
  if(!found.size)continue;
  floors.get(f.id).liquids=[...found].sort().map(preset=>({preset,room}));
  for(const preset of [...found].sort())f.sprites.push({room,id:'liquid:'+preset,lazy:false,code:'return liquidSheet(data);',data:{preset}});
 }
 // an exit may sit on a door or object of its floor, or on a patch of ground, instead of showing a pin
 for(const x of cfg.exits??[])if(x.on!==undefined){
  if(x.scripted)fail('exit '+x.id+': "on" and "scripted" exclude each other');const [w,h]=floors.get(x.floor).size;
  if(Array.isArray(x.on)){if(!boundsOK(x.on)||x.on[0]<0||x.on[1]<0||x.on[0]+x.on[2]>w||x.on[1]+x.on[3]>h)fail('exit '+x.id+': "on" needs [x,y,w,h] inside its floor')}
  else if(![...rooms.values()].some(r=>r.floor===x.floor&&(r.objects||[]).some(o=>o.id===x.on)))fail('exit '+x.id+': "on" names no object of floor '+x.floor+': '+x.on);
 }
 // every mechanism and scene state of the adventure, checked with the engine's rules: names, stops, references, cycles
 const scripted=[...rooms.keys()].some(id=>fs.existsSync(path.join(at('rooms',id),'logic.js')));
 if(allMechanisms.length||cfg.scenes!==undefined){
  const {rules,liquids,atmospheres,tints}=mechanismRules(),ctx={rooms:[...rooms.keys()],liquids,atmospheres,tints,overlays:allOverlays,scenes:(cfg.scenes||[]).map(s=>s?.id),...(scripted?{}:{objects:[...known]})};
  const checked=rules.validate(allMechanisms,ctx),scenes=cfg.scenes!==undefined?rules.validateScenes(cfg.scenes,{...ctx,mechanisms:allMechanisms}):{errors:[]};
  const errors=[...checked.errors,...scenes.errors];
  if(errors.length)fail('mechanisms and scene states:\n  '+errors.join('\n  '));
  if(checked.warnings.length)console.log('Mechanisms: '+checked.warnings.join('; '));
 }
 const logic=[];
 for (const r of rooms.values()) {
  const folder=at('rooms',r.id), file=path.join(folder,'logic.js'), notes=path.join(folder,'notes.html');
  logic.push({
   room:without(r,['art','sprites','placements']),
   links:Object.fromEntries([...connections.values()].filter(c=>c.rooms.includes(r.id))
    .map(c=>[c.id,{...without(c,['art']),to:c.rooms.find(id=>id!==r.id)}])),
   code:fs.existsSync(file)?read(file):null,
   notes:fs.existsSync(notes)?read(notes):null
  });
 }
 return {cfg,floors:[...work.values()],logic,assets:[...assets]};
}

/* what runtime/compose.mjs turns into a Dungeon() call */
export function adventureContent({cfg,floors,logic}){
 return {config:without(cfg,['floors','rooms','connections']),
  floors:floors.map(f=>({meta:without(cfg.floors.find(({id})=>id===f.id),['art','below']),reuse:f.reuse,layout:f.layout,parts:f.parts})),
  rooms:logic.map(r=>({...r,sprites:floors.find(f=>f.id===r.room.floor).sprites.filter(sp=>sp.room===r.room.id)}))};
}
