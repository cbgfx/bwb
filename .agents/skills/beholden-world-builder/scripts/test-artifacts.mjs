import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const evidenceRoot=path.join(os.tmpdir(),'bwb-shots','managed');
const marker='.bwb-test-complete.json';
/* a new folder for the pictures and logs of one run. The finished runs of the same test go, but for the newest: they add up to gigabytes */
export function testArtifacts(label){
 fs.mkdirSync(evidenceRoot,{recursive:true});
 for(const dir of expiredArtifacts(evidenceRoot,label))try{fs.rmSync(dir,{recursive:true})}catch{}   // open in a viewer: the next run tries again
 const dir=fs.mkdtempSync(path.join(evidenceRoot,label.replace(/[^\w-]/g,'-')+'-'));
 process.on('exit',()=>{
  try{fs.writeFileSync(path.join(dir,marker),JSON.stringify({version:1,label,run:path.basename(dir),completed:Date.now()}),{flag:'wx'})}
  catch{} // An incomplete or unmarked run is protected from cleanup.
 });
 return dir;
}
/* every finished run but the newest of its test; of one test only, with a label */
export function expiredArtifacts(root=evidenceRoot,label=null){
 if(!fs.existsSync(root)||!fs.lstatSync(root).isDirectory())return [];
 const entries=[];
 for(const item of fs.readdirSync(root,{withFileTypes:true})){
  if(!item.isDirectory()||label!==null&&!item.name.startsWith(label.replace(/[^\w-]/g,'-')+'-'))continue;
  const dir=path.resolve(root,item.name),file=path.join(dir,marker);
  try{
   if(!fs.lstatSync(file).isFile())continue;
   const m=JSON.parse(fs.readFileSync(file,'utf8'));
   if(m.version!==1||m.run!==item.name||typeof m.label!=='string'||!Number.isFinite(m.completed)||m.completed<=0||label!==null&&m.label!==label)continue;
   entries.push({dir,...m});
  }catch{} // Foreign, incomplete or unreadable directories are never candidates.
 }
 const kept=new Set();
 return entries.sort((a,b)=>b.completed-a.completed).filter(e=>{
  const keep=!kept.has(e.label);kept.add(e.label);
  return !keep;
 }).map(e=>e.dir);
}

