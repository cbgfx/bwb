// What a map looked like when it last passed its test, so that the next test plays only what changed since.
// <map>/played.json holds one checksum for the engine, one for the map's own test, one for what all floors share, and one for every floor.
// A change to any of the first three plays the whole map again; a change to one floor plays that floor.
import fs from'node:fs';import path from'node:path';import{createHash}from'node:crypto';import{fileURLToPath}from'node:url';
const SKILL=path.join(path.dirname(fileURLToPath(import.meta.url)),'..'),text=f=>fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'');
export const PLAYED='played.json';
/* notes beside a map: none of them reaches the page that is played. layout.json only speaks to the layout check, which always runs */
const NOTES=new Set([PLAYED,'looked.json','looked.bin','layout.json']);
/* scripts that read or pack files and never touch the page or the way it is tested. Everything not named here counts as engine */
const BESIDE=/-regression\.mjs$|^(all|map|look|check-layout|identity|plan|release|asset-gallery|find-asset|played|woods)\.mjs$/;
/* every file below a folder, sorted, with forward slashes */
function filesIn(root,at=''){
 const out=[];
 for(const e of fs.readdirSync(path.join(root,at),{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1)){
  if(e.name.startsWith('.'))continue;const name=at+e.name;
  if(e.isDirectory())out.push(...filesIn(root,name+'/'));else out.push(name);
 }
 return out;
}
const sum=(root,names,extra='')=>{const h=createHash('sha256').update(extra);for(const n of names)h.update('\0'+n+'\0').update(fs.readFileSync(path.join(root,n)));return h.digest('hex')};
/* the checksums of a map folder as it is now */
export function playedKey(dir){
 const engine=[...['engine','library','runtime'].flatMap(d=>filesIn(SKILL,d+'/')).filter(n=>n!=='library/gallery.html'),
  ...fs.readdirSync(path.join(SKILL,'scripts')).filter(n=>n.endsWith('.mjs')&&!BESIDE.test(n)).sort().map(n=>'scripts/'+n)];
 const cfg=JSON.parse(text(path.join(dir,'adventure.json'))),floors=cfg.floors||[],rooms=cfg.rooms||[];
 const files=filesIn(dir).filter(n=>!NOTES.has(n)&&!/^[^/]+\.(bwb|html|md)$/.test(n)&&n!=='test.mjs');
 const floorOf=n=>{const m=n.match(/^(rooms|floors)\/([^/]+)\//),id=m&&(m[1]==='floors'?m[2]:rooms.find(r=>r.id===m[2])?.floor);return floors.some(f=>f.id===id)?id:null};
 const own={};
 for(const f of floors)own[f.id]=sum(dir,files.filter(n=>floorOf(n)===f.id),JSON.stringify([f,rooms.filter(r=>r.floor===f.id)]));
 // an upper floor shows the one below it, so it changes with it
 const whole=(f,seen=[])=>own[f.id]+(f.below&&!seen.includes(f.below)&&floors.some(g=>g.id===f.below)?whole(floors.find(g=>g.id===f.below),[...seen,f.id]):'');
 const shared={...cfg,floors:floors.map(f=>f.id),rooms:rooms.map(r=>[r.id,r.floor])};
 return{engine:sum(SKILL,engine),test:fs.existsSync(path.join(dir,'test.mjs'))?sum(dir,['test.mjs']):'',shared:sum(dir,files.filter(n=>n!=='adventure.json'&&!floorOf(n)),JSON.stringify(shared)),
  floors:Object.fromEntries(floors.map(f=>[f.id,createHash('sha256').update(whole(f)).digest('hex')]))};
}
/* the record of the last passing test; null when there is none or it cannot be read */
export function readPlayed(dir){try{const p=JSON.parse(text(path.join(dir,PLAYED)));return p.format===1&&p.floors?p:null}catch{return null}}
export const writePlayed=(dir,key,build,checks)=>fs.writeFileSync(path.join(dir,PLAYED),JSON.stringify({format:1,build,checks,...key},null,1)+'\n');
/* the floors that changed since; null: play everything */
export function changedFloors(key,was){
 if(!was||['engine','test','shared'].some(k=>key[k]!==was[k]))return null;
 return new Set(Object.keys(key.floors).filter(id=>key.floors[id]!==was.floors[id]));
}
