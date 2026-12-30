// Whoever makes a map must look at it. After a passing test the map's own rooms are put, close up, on a few sheets of pictures.
// Every picture carries a code of three characters. The map counts as finished when <dungeon-folder>/looked.json holds, for every room,
// the code read from its picture and what is to be seen there:
//   {"rooms":{"taproom":{"code":"K7Q","saw":"Four round tables, all chairs tucked in; the bar runs along the kitchen wall; nothing in front of either door"}}}
// A change to the map changes the codes of every room, but only a room that looks different, or whose own files changed, is looked at again:
// looked.bin keeps a small picture of every floor as it was last looked at (see "what was seen" below).
//   node look.mjs <dungeon-folder> --seen "hall=3HK:hearth on the wall, table clear" yard=UFT
//                                       writes looked.json: room=code, and once a few words on what is there. After a change the codes alone are enough
//   node look.mjs <dungeon-folder>      makes only the sheets (from the .bwb in the folder) and says what looked.json still needs
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import zlib from 'node:zlib';import {fileURLToPath,pathToFileURL} from 'node:url';import {playedKey} from './played.mjs';
const SKILL=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
export const PRINTS='looked.bin',FRESH='.bwb-seen';
const SKIP=new Set(['looked.json','played.json',PRINTS,FRESH,'layout.json','test.mjs','.bwb-tested','.bwb-cache','.tower','.city','.dungeon','.bwb-open','.bwb-finished']);
function digest(dir){const h=crypto.createHash('sha256'),walk=d=>{for(const f of fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1)){if(SKIP.has(f.name)||/\.(bwb|html|md)$/.test(f.name))continue;const p=path.join(d,f.name);if(f.isDirectory())walk(p);else h.update(path.relative(dir,p).replace(/\\/g,'/')+'\0').update(fs.readFileSync(p))}};walk(dir);return h.digest('hex')}
const codeOf=(sum,room)=>{const b=crypto.createHash('sha256').update(sum+room).digest(),A='ACDEFHJKLMNPRTUVWXY347';return[0,1,2].map(i=>A[b[i]%A.length]).join('')};
/* maps of the skill itself are judged by its own tests */
export const mustLook=dir=>path.relative(SKILL,path.resolve(dir)).startsWith('..')&&fs.existsSync(path.join(dir,'adventure.json'));
export function checkLooked(dir){
 const cfg=JSON.parse(fs.readFileSync(path.join(dir,'adventure.json'),'utf8').replace(/^\uFEFF/,'')),sum=digest(dir),file=path.join(dir,'looked.json'),out=[];let rooms={};
 if(fs.existsSync(file))try{rooms=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')).rooms||{}}catch{return['looked.json is not valid JSON']}
 const said=new Map();
 for(const{id}of cfg.rooms){const r=rooms[id],saw=typeof r?.saw==='string'?r.saw.trim():'';
  if(!r)out.push(id+': not looked at yet');else if(String(r.code).toUpperCase()!==codeOf(sum,id))out.push(id+': the code is not the one in its picture; the map changed or the picture was not opened');
  else if(saw.length<12)out.push(id+': say in a few words what is to be seen there');else if(said.has(saw.toLowerCase()))out.push(id+': the same words as '+said.get(saw.toLowerCase()));said.set(saw.toLowerCase(),id)}
 return out;
}
/* the sheets: four pictures each, every room at about 25 by 14 squares or closer; a larger room takes several.
   only: a Map of the rooms to show, each with the points that changed, so that a large room shows just those parts; null shows the whole room */
export async function lookSheets(d,dir,shots,only=null){
 const sum=digest(dir),views=[],rooms=JSON.parse(await d.ev('JSON.stringify(CFG.rooms.map(r=>({id:r.id,name:r.name||r.id,floor:sceneOf(r.id).id,box:(l=>[Math.min(...l.map(a=>a[0])),Math.min(...l.map(a=>a[1])),Math.max(...l.map(a=>a[0]+a[2])),Math.max(...l.map(a=>a[1]+a[3]))])(shapeOf(r)),shape:shapeOf(r),size:sceneOf(r.id).cfg.size||[1920,1080]})))')).filter(r=>!only||only.has(r.id));
 for(const r of rooms){const all=[],x0=Math.max(0,r.box[0]),y0=Math.max(0,r.box[1]),w=Math.min(r.size[0],r.box[2])-x0,h=Math.min(r.size[1],r.box[3])-y0,nx=Math.max(1,Math.ceil(w/1500)),ny=Math.max(1,Math.ceil(h/850));
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const c=[x0+w*i/nx,y0+h*j/ny,w/nx,h/ny];const seen=r.shape.reduce((n,a)=>n+Math.max(0,Math.min(a[0]+a[2],c[0]+c[2])-Math.max(a[0],c[0]))*Math.max(0,Math.min(a[1]+a[3],c[1]+c[3])-Math.max(a[1],c[1])),0);
   all.push({seen,...r,cell:c,part:nx*ny>1?` ${j*nx+i+1}/${nx*ny}`:''})}
  // a part that shows less than a square of the room is left out, but never the whole room
  const good=all.filter(v=>v.seen>=3600),show=all.length===1||!good.length?all:good,at=only?.get(r.id),part=at?show.filter(({cell:[x,y,w,h]})=>at.some(p=>p[0]>=x-20&&p[0]<=x+w+20&&p[1]>=y-20&&p[1]<=y+h+20)):[];views.push(...(part.length?part:show))}
 await d.ev(`(()=>{document.head.append(Object.assign(document.createElement('style'),{id:'lookCss',textContent:'#bDM,#bFit,#bFull,#ctl,.ctl,button{visibility:hidden!important}'}));for(const r of CFG.rooms)ALL.seen[r.id]=true;gridOn=false;})()`);
 const files=[];
 for(let i=0;i<views.length;i+=4){
  const four=[];
  for(const v of views.slice(i,i+4)){
   await d.ev(`goTo(${JSON.stringify(v.id)})`);await d.until(`scene.id===${JSON.stringify(v.floor)}&&ready`,15000);
   await d.ev(`(()=>{const[x,y,w,h]=${JSON.stringify(v.cell)},fit=Math.min(innerWidth/FW,innerHeight/FH);view.z=Math.max(1,Math.min(innerWidth/(w+150),innerHeight/(h+150))/fit);view.cx=x+w/2;view.cy=y+h/2;viewChanged()})()`);
   await d.idle();four.push({pic:await d.picture(),label:`${v.name}${v.part}  [${v.id}]`,code:codeOf(sum,v.id)});
  }
  const png=await d.ev(`(async()=>{const l=${JSON.stringify(four)},c=document.createElement('canvas');c.width=1920;c.height=${four.length>2?1160:580};const x=c.getContext('2d');x.fillStyle='#14101a';x.fillRect(0,0,c.width,c.height);for(let i=0;i<l.length;i++){const m=new Image();m.src='data:image/jpeg;base64,'+l[i].pic;await m.decode();const X=i%2*960,Y=(i>>1)*580;x.drawImage(m,X+2,Y+36,956,538);x.font='600 22px sans-serif';x.fillStyle='#f4ead8';x.fillText(l[i].label,X+10,Y+26);x.textAlign='right';x.fillStyle='#ffc861';x.fillText('code '+l[i].code,X+950,Y+26);x.textAlign='left'}return c.toDataURL('image/png').split(',')[1]})()`);
  const f=path.join(shots,`look-${files.length+1}.png`);fs.writeFileSync(f,Buffer.from(png,'base64'));files.push(f);
 }
 return files;
}
/* ---- what was seen. A look stays good while the room still looks the same. Each floor is photographed whole, by day, in its starting state, and kept as
   one average colour per CELL units. Several pictures in a row tell what only flickers. The same map differs by 3 of 255 at most, and floors repainted with a change elsewhere by 6,
   so more than LIMIT in a single cell of a room, or within EDGE units of it, means: look again */
const CELL=12,LIMIT=8,EDGE=15,json=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
export async function lookPrints(d,skip=new Set()){   // skip: floors that need no new picture, see stillSeen
 const floors={},rooms={},list=JSON.parse(await d.ev('JSON.stringify(CFG.rooms.map(r=>({id:r.id,floor:sceneOf(r.id).id,shape:shapeOf(r)})))'));
 await d.ev(`(()=>{document.head.append(Object.assign(document.createElement('style'),{textContent:'#bDM,#bFit,#bFull,#ctl,.ctl,button{visibility:hidden!important}'}));for(const r of CFG.rooms)ALL.seen[r.id]=true;gridOn=false;command('daynight:day')})()`);
 for(const r of list){rooms[r.id]={floor:r.floor,shape:r.shape};if(floors[r.floor]||skip.has(r.floor))continue;
  await d.ev(`goTo(${JSON.stringify(r.id)})`);if(!await d.until(`scene.id===${JSON.stringify(r.floor)}&&ready`,15000))throw Error('floor '+r.floor+' did not open');
  await d.ev('view.z=1;view.cx=FW/2;view.cy=FH/2;viewChanged()');await d.idle();const pics=[];for(let i=0;i<5;i++){pics.push(await d.picture());await d.sleep(230)}
  const{w,h,shots}=JSON.parse(await d.ev(`(async()=>{const w=Math.ceil(FW/${CELL}),h=Math.ceil(FH/${CELL}),shots=[];for(const s of ${JSON.stringify(pics)}){const m=new Image();m.src='data:image/jpeg;base64,'+s;await m.decode();
   const k=m.width/(VIEWR[2]-VIEWR[0]),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(m,-VIEWR[0]*k,-VIEWR[1]*k,w*${CELL}*k,h*${CELL}*k,0,0,w,h);shots.push([...g.getImageData(0,0,w,h).data])}return JSON.stringify({w,h,shots})})()`));
  const px=Buffer.alloc(w*h*3),wild=Buffer.alloc(w*h);   // the middle value of the pictures, and how far they lie apart
  for(let i=0;i<w*h;i++)for(let c=0;c<3;c++){const v=shots.map(s=>s[i*4+c]).sort((a,b)=>a-b);px[i*3+c]=v[v.length>>1];wild[i]=Math.max(wild[i],v.at(-1)-v[0])}
  floors[r.floor]={w,h,px,wild}}
 return{floors,rooms}}
const pack=v=>zlib.gzipSync(JSON.stringify(v,(k,x)=>x?.type==='Buffer'?{b64:Buffer.from(x.data).toString('base64')}:x),{level:9}),
 unpack=f=>{try{return JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString(),(k,x)=>typeof x?.b64==='string'?Buffer.from(x.b64,'base64'):x)}catch{return null}};   // missing or damaged: everything is looked at again
/* the files of one room; and those that belong to none and are not drawn on the floor, which count for every room */
const filesOf=(dir,room,ids)=>{const h=crypto.createHash('sha256'),walk=(d,at)=>{for(const f of fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1)){const n=at+f.name;if(!at&&SKIP.has(f.name)||/\.(bwb|html|md)$/.test(f.name))continue;
  if(f.isDirectory()){walk(path.join(d,f.name),n+'/');continue}const own=n.match(/^rooms\/([^/]+)\//)?.[1],mine=ids.has(own)?own===room:!room&&!/^floors\//.test(n)&&!['adventure.json','artwork.json'].includes(n);
  if(mine)h.update(n+'\0').update(fs.readFileSync(path.join(d,f.name)))}};walk(dir,'');return h.digest('hex')};
const idsOf=dir=>new Set(json(path.join(dir,'adventure.json')).rooms.map(r=>r.id)),stamp=(dir,id,ids)=>filesOf(dir,id,ids)+filesOf(dir,'',ids);
const cellsOf=(room,f)=>{const s=new Set();for(const[x,y,w,h]of room.shape)for(let j=Math.max(0,Math.floor((y-EDGE)/CELL));j<Math.min(f.h,Math.ceil((y+h+EDGE)/CELL));j++)for(let i=Math.max(0,Math.floor((x-EDGE)/CELL));i<Math.min(f.w,Math.ceil((x+w+EDGE)/CELL));i++)s.add(j*f.w+i);return s};
/* one checksum per floor of everything that can change its picture: engine, shared files and its own. "" for a floor that is not listed in adventure.json */
const floorKeys=dir=>{const k=playedKey(dir);return id=>k.floors[id]?k.engine+k.shared+k.floors[id]:''};
/* the floors whose rooms were all looked at exactly as they are now: they are not photographed again */
export function stillSeen(dir){
 const was=unpack(path.join(dir,PRINTS)),key=floorKeys(dir),out=new Set();let looked;try{looked=json(path.join(dir,'looked.json')).rooms}catch{}if(!was||!looked)return out;
 for(const id of idsOf(dir)){const f=was.rooms[id]?.floor;if(f&&was.floors[f])out.add(f)}
 for(const{id,floor}of json(path.join(dir,'adventure.json')).rooms){const r=was.rooms[id];if(!r||r.floor!==floor||!key(floor)||r.key!==key(floor)||looked[id]?.code!==r.code){out.delete(floor);if(r)out.delete(r.floor)}}
 return out;
}
/* the middles of the cells of a room that look different */
const changed=(room,a,b)=>{const out=[];for(const i of cellsOf(room,b)){const x=i%b.w,y=(i/b.w)|0,o=y*a.w+x,free=x<a.w&&y<a.h?LIMIT+Math.max(a.wild[o],b.wild[i]):-1;if([0,1,2].some(c=>free<0||Math.abs(a.px[o*3+c]-b.px[i*3+c])>free))out.push([(x+.5)*CELL,(y+.5)*CELL])}return out};
/* these rooms were looked at as they are in "now": keep that picture of them */
function remember(dir,now,list){
 const file=path.join(dir,PRINTS),old=unpack(file)||{floors:{},rooms:{}},ids=idsOf(dir),looked=json(path.join(dir,'looked.json')).rooms,next={floors:{},rooms:{}},key=floorKeys(dir);
 for(const r of Object.values(now.rooms))if(!now.floors[r.floor]&&old.floors[r.floor])next.floors[r.floor]=old.floors[r.floor];   // not photographed again
 for(const[id,f]of Object.entries(now.floors)){const was=old.floors[id],g={w:f.w,h:f.h,px:Buffer.from(f.px),wild:Buffer.from(f.wild)};next.floors[id]=g;
  if(was)for(let y=0;y<Math.min(f.h,was.h);y++)for(let x=0;x<Math.min(f.w,was.w);x++){const i=y*f.w+x,o=y*was.w+x;was.px.copy(g.px,i*3,o*3,o*3+3);g.wild[i]=was.wild[o]}}
 for(const id of ids)if(old.rooms[id])next.rooms[id]=old.rooms[id];
 for(const id of list){const r=now.rooms[id],f=now.floors[r.floor],g=next.floors[r.floor];if(!f){if(next.rooms[id])next.rooms[id].code=looked[id].code;continue}for(const i of cellsOf(r,f)){f.px.copy(g.px,i*3,i*3,i*3+3);g.wild[i]=f.wild[i]}
  next.rooms[id]={...r,files:stamp(dir,id,ids),key:key(r.floor),code:looked[id].code}}
 fs.writeFileSync(file,pack(next))}
/* after a change: rooms that look as they did when somebody looked keep that look. Returns how many, and the changed points of the others for lookSheets */
export function keepLooks(dir,now){
 const file=path.join(dir,'looked.json'),was=unpack(path.join(dir,PRINTS)),sum=digest(dir),ids=idsOf(dir),key=floorKeys(dir);let looked=null;try{looked=json(file).rooms}catch{}const parts=new Map();if(!was||!looked)return{kept:0,parts};
 const kept=[];for(const id of ids){const a=was.rooms[id],b=now.rooms[id],l=looked[id];if(!a||!b||!l||l.code!==a.code||l.code===codeOf(sum,id)||a.floor!==b.floor||!was.floors[a.floor])continue;
  const points=now.floors[b.floor]?changed(b,was.floors[a.floor],now.floors[b.floor]):[],same=JSON.stringify(a.shape)===JSON.stringify(b.shape)&&a.files===stamp(dir,id,ids);if(points.length)parts.set(id,points);
  if(!points.length&&same){l.code=a.code=codeOf(sum,id);a.key=key(a.floor);kept.push(id)}}
 if(kept.length){fs.writeFileSync(file,JSON.stringify({rooms:looked},null,1)+'\n');fs.writeFileSync(path.join(dir,PRINTS),pack(was))}   // the picture stays the one somebody saw, so small changes cannot add up unseen
 return{kept:kept.length,parts}}
/* the pictures that belong to the sheets just made: --seen keeps them for the rooms it is told about */
export const offer=(dir,now)=>fs.writeFileSync(path.join(dir,FRESH),pack({...now,sum:digest(dir)}));
export const hasPrints=dir=>{const p=unpack(path.join(dir,PRINTS));return!!p&&[...idsOf(dir)].every(id=>p.rooms[id])};
/* every room has been looked at, but by an older version of this tool */
export const adopt=(dir,now)=>remember(dir,now,idsOf(dir));
export const ASK=`Open every sheet and look at each room as a player would. Is a door, stair or road blocked? Does anything float, overlap, face the wrong way, or stand where nobody would put it? Do houses follow their street? Does it look like the place it is meant to be? Repair what is wrong and test again. When nothing is left to repair, give the code from each picture, and the first time a few words on what is there:
  node look.mjs <dungeon-folder> --seen "hall=3HK:hearth on the wall, table clear" "yard=UFT:..."`;
/* room=code or room=code:words; the words of an earlier look stay. A code that is not the one in the picture is not written */
export function writeLooked(dir,list){
 const file=path.join(dir,'looked.json'),ids=new Set(JSON.parse(fs.readFileSync(path.join(dir,'adventure.json'),'utf8').replace(/^\uFEFF/,'')).rooms.map(r=>r.id)),sum=digest(dir),wrong=[],now=unpack(path.join(dir,FRESH));let rooms={};
 // the pictures are older than the map: no code of theirs counts any more
 if(now&&now.sum!==sum)return['the map has changed since these pictures were made, so all their codes are old. Run test.mjs again and give the codes of its new pictures'];
 if(fs.existsSync(file))try{rooms=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')).rooms||{}}catch{}
 for(const s of list){const m=s.match(/^([\w-]+)=(\w{3})(?::([\s\S]*))?$/);
  if(!m||!ids.has(m[1]))wrong.push(s+': write room=code or room=code:"words"');else if(m[2].toUpperCase()!==codeOf(sum,m[1]))wrong.push(m[1]+': '+m[2]+' is not the code in its picture');
  else rooms[m[1]]={code:m[2].toUpperCase(),saw:m[3]?.trim()||rooms[m[1]]?.saw||''}}
 fs.writeFileSync(file,JSON.stringify({rooms},null,1)+'\n');
 if(now?.sum===sum){const l=[...ids].filter(id=>rooms[id]?.code===codeOf(sum,id)&&list.some(s=>s.startsWith(id+'=')));if(l.length)remember(dir,now,l)}
 return wrong;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv[3]==='--seen'){const at=path.resolve(process.argv[2]),l=[...writeLooked(at,process.argv.slice(4)),...checkLooked(at)];console.log(l.length?l.map(s=>'LOOK  '+s).join('\n'):'Every room has been looked at');process.exit(l.length?1:0)}
 const dir=path.resolve(process.argv[2]||'.'),[{launch},{buildRuntime},{testArtifacts}]=await Promise.all(['browser','runtime','test-artifacts'].map(f=>import('./'+f+'.mjs'))),shots=testArtifacts('look-'+path.basename(dir)),pkg=path.join(dir,JSON.parse(fs.readFileSync(path.join(dir,'adventure.json'),'utf8').replace(/^\uFEFF/,'')).id+'.bwb');
 const d=await launch(buildRuntime(path.join(shots,'runtime.html')).out+'?test',{shots,pkg});await d.rest(1200);for(const f of await lookSheets(d,dir,shots))console.log('SHEET '+f);await d.close();
 const l=checkLooked(dir);console.log(l.length?l.map(s=>'LOOK  '+s).join('\n')+'\n'+ASK:'Every room has been looked at');process.exit(0);
}
