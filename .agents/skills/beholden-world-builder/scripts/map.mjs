// A finished map is one file, dungeons/<slug>.bwb: what the table plays and everything it was made from. To change it, open it, work, close it.
//   node map.mjs open <map.bwb>        lays the files out in a folder beside it, dungeons/<slug>/. The .bwb stays as it is and can be played
//   node map.mjs close <folder>        puts them back into the one file and removes the folder. Only for a map that is built, tested and looked at
//   node map.mjs close <folder> --unfinished     the same for work that has to wait. The map plays as it was last built
//   node map.mjs test <map.bwb>        tests a closed map and leaves it as it is
//   node map.mjs update <map.bwb>      opens, builds, tests and closes: after a change to the engine or library
//   node map.mjs list <map.bwb>        the files it was made from; with a name after it, that file
// The files are in the entry source.json of the package. The runtime never reads it. Not kept: what a build makes again.
import fs from 'node:fs';import path from 'node:path';import{createHash}from'node:crypto';import{spawnSync}from'node:child_process';import{fileURLToPath,pathToFileURL}from'node:url';
import{readZip,writeZip}from'../runtime/package.mjs';import{writeSafely}from'./build.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex'),json=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
export const SOURCE='source.json',OPENED='.bwb-open',FINISHED='.bwb-finished';
const MADE=new Set([OPENED,FINISHED,'.bwb-tested','.bwb-cache','.bwb-seen']),stop=m=>{throw Object.assign(Error(m),{plain:true})};
const zipOf=file=>readZip(new Blob([fs.readFileSync(file)]));
const idOf=dir=>{const f=path.join(dir,'adventure.json');if(fs.existsSync(f))return json(f).id;const own=fs.readdirSync(dir).filter(n=>n.endsWith('.bwb'));return own.length===1?own[0].slice(0,-4):path.basename(dir)};
/* every file somebody made, by its path in the folder */
export function sourceFiles(dir,id=idOf(dir)){
 const out=new Map(),walk=(d,at)=>{for(const e of fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1)){const name=at+e.name,p=path.join(d,e.name);
  if(!at&&(MADE.has(e.name)||e.name===id+'.bwb'||e.name===id+'.html'))continue;
  if(e.isDirectory())walk(p,name+'/');else if(e.isFile())out.set(name,fs.readFileSync(p));else stop(name+' is a link. Put the file itself in the folder')}};
 walk(dir,'');return out;
}
export const sourceDigest=dir=>{const h=createHash('sha256');for(const[n,b]of sourceFiles(dir))h.update(`${n}\0${b.length}\0`).update(b);return h.digest('hex')};
/* test.mjs calls this when nothing is left to do */
export const markFinished=(dir,build)=>fs.writeFileSync(path.join(dir,FINISHED),JSON.stringify({source:sourceDigest(dir),build})+'\n');
const entries=async zip=>Promise.all(zip.names.filter(n=>n!==SOURCE).map(async n=>[n,await zip.bytes(n)]));
/* the picture in front of the package */
const frontOf=bytes=>{if(bytes[0]!==0xff||bytes[1]!==0xd8)return new Uint8Array(0);const at=bytes.indexOf(Buffer.from([0x50,0x4b,3,4]));return at<0?new Uint8Array(0):bytes.subarray(0,at)};
/* the package with its sources. Text as text, an image that is in the package anyway by its name there, the rest as base64 */
export async function withSource(file,files){
 const bytes=fs.readFileSync(file),zip=await readZip(new Blob([bytes])),list=await entries(zip),known=new Map(list.map(([n,b])=>[sha(b),n])),src={format:1,text:{},same:{},binary:{}};
 for(const[n,b]of files){const s=b.toString('utf8');if(Buffer.from(s,'utf8').equals(b))src.text[n]=s;else if(known.has(sha(b)))src.same[n]=known.get(sha(b));else src.binary[n]=b.toString('base64')}
 return writeZip([...list,[SOURCE,Buffer.from(JSON.stringify(src))]],frontOf(bytes));
}
const good=n=>typeof n==='string'&&n.length>0&&!/[\\:\x00-\x1f]/.test(n)&&n.split('/').every(p=>p&&p!=='.'&&p!=='..');
export async function readSource(file,zip=null){
 zip??=await zipOf(file);if(!zip.has(SOURCE))return null;const src=await zip.json(SOURCE),out=new Map();
 if(src.format!==1)stop(path.basename(file)+' was closed by a newer version of this tool');
 for(const[n,s]of Object.entries(src.text||{}))out.set(n,Buffer.from(s,'utf8'));for(const[n,s]of Object.entries(src.binary||{}))out.set(n,Buffer.from(s,'base64'));for(const[n,at]of Object.entries(src.same||{}))out.set(n,Buffer.from(await zip.bytes(at)));
 for(const n of out.keys())if(!good(n))stop(`${path.basename(file)} holds a file with an impossible name: ${n}`);
 return new Map([...out].sort((a,b)=>a[0]<b[0]?-1:1));
}
export const hasSource=async file=>(await zipOf(file)).has(SOURCE);
/* releases are read-only files, which Windows does not delete */
const remove=dir=>{for(const e of fs.readdirSync(dir,{recursive:true,withFileTypes:true}))if(e.isFile())fs.chmodSync(path.join(e.parentPath,e.name),0o666);fs.rmSync(dir,{recursive:true,force:true,maxRetries:8,retryDelay:150})};
/* takes away exactly the files that are safe in the package, each compared once more; anything else keeps its folder */
function removeOnly(dir,files,id){
 for(const[n,b]of files){const p=path.join(dir,n);if(fs.existsSync(p)&&fs.readFileSync(p).equals(b)){fs.chmodSync(p,0o666);fs.rmSync(p,{maxRetries:8,retryDelay:150})}}
 if(sourceFiles(dir,id).size)return false;remove(dir);return true;
}
const folderOf=file=>path.join(path.dirname(path.resolve(file)),path.basename(file,'.bwb'));
/* a test of a closed map opens it for a while. When such a test was cut off, its folder is left behind: it goes when that test is no longer running and
   every file in it is still the one in the package. Anything else stays, because somebody may have worked there. Says whether a folder was removed */
export async function clearLeftover(file){
 file=path.resolve(file);const dir=folderOf(file),o=path.join(dir,OPENED);if(!fs.existsSync(file)||!fs.existsSync(o))return false;
 const pid=json(o).testing;if(!pid)return false;
 try{process.kill(pid,0);return false}catch(e){if(e.code!=='ESRCH')return false}   // signal 0 only asks whether the process is there
 const kept=await readSource(file),now=sourceFiles(dir);if(!kept||kept.size!==now.size||[...now].some(([n,b])=>!kept.get(n)?.equals(b)))return false;
 remove(dir);return true;
}
export async function openMap(file,{testing=false}={}){
 file=path.resolve(file);if(!fs.existsSync(file))stop('There is no '+file);const dir=folderOf(file);await clearLeftover(file);if(fs.existsSync(dir))stop(`${dir} exists: the map is open already. Go on there, or close it`);
 const bytes=fs.readFileSync(file),zip=await readZip(new Blob([bytes])),files=await readSource(file,zip);if(!files)stop(path.basename(file)+' holds only the playable map, not the files it was made from');
 const id=(await zip.json('bwb.json')).adventure.id;
 for(const[n,b]of files){const p=path.join(dir,n);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,b)}
 fs.writeFileSync(path.join(dir,id+'.bwb'),await writeZip(await entries(zip),frontOf(bytes)));fs.writeFileSync(path.join(dir,OPENED),JSON.stringify({file:path.basename(file),sha:sha(bytes),...(testing?{testing:process.pid}:{})})+'\n');return{dir,files:files.size};
}
const buildOf=async file=>(await (await zipOf(file)).json('bwb.json')).adventure.build;
export async function closeMap(dir,{unfinished=false}={}){
 dir=path.resolve(dir);if(!fs.existsSync(dir)||!fs.statSync(dir).isDirectory())stop('There is no folder '+dir);const id=idOf(dir),built=path.join(dir,id+'.bwb'),o=path.join(dir,OPENED),from=fs.existsSync(o)?json(o):null,out=path.join(path.dirname(dir),from?.file||id+'.bwb');   // back into the file it came from, whatever that is called
 if(!fs.existsSync(built))stop(`${id}.bwb is not in the folder yet: run build.mjs`);
 if(!unfinished){const f=path.join(dir,FINISHED),done=fs.existsSync(f)?json(f):null;
  if(!done)stop('The map has not passed its test yet: run test.mjs until it says ALL PASS');if(done.source!==sourceDigest(dir))stop('Something changed since the last test: run build.mjs and test.mjs again');if(done.build!==await buildOf(built))stop(`${id}.bwb is not the map that was tested: run build.mjs and test.mjs again`)}
 if(fs.existsSync(out)&&from?.sha!==sha(fs.readFileSync(out)))stop(from?`${out} was changed by somebody else since this folder was opened. Put it aside first, and say so to the user`:`${out} is another map with the same id. Change the id, or put that file aside first`);
 // the folder goes only when every file has been read back from the new package and is the same, and nobody has touched one meanwhile
 const files=sourceFiles(dir,id),tmp=out+'.new',moved=()=>{const now=sourceFiles(dir,id);return[...new Set([...files.keys(),...now.keys()])].filter(n=>!files.get(n)?.equals(now.get(n)??Buffer.from('\0gone')))};
 try{
  fs.writeFileSync(tmp,await withSource(built,files));const back=await readSource(tmp);if(back.size!==files.size)stop('The package does not hold every file; nothing was changed');for(const[n,b]of files)if(!back.get(n)?.equals(b))stop(n+' did not come back the same; nothing was changed');
  if(await buildOf(tmp)!==await buildOf(built))stop('The package is not the map in the folder; nothing was changed');
  const busy=moved();if(busy.length)stop(`Somebody is still working in the folder (${busy.join(', ')}); nothing was changed`);writeSafely(out,fs.readFileSync(tmp));
 }finally{fs.rmSync(tmp,{force:true})}
 fs.writeFileSync(o,JSON.stringify({file:path.basename(out),sha:sha(fs.readFileSync(out))})+'\n');   // should the folder stay, it can be closed again
 const late=moved();if(late.length||!removeOnly(dir,files,id))stop(`${out} is written, but the folder stays: something in it changed while it was being closed${late.length?' ('+late.join(', ')+')':''}. Test and close again`);
 return{out,files:files.size,bytes:fs.statSync(out).size};
}
const run=(script,dir,env={})=>spawnSync(process.execPath,[path.join(HERE,script),dir],{stdio:'inherit',env:{...process.env,...env}}).status===0;
export async function testMap(file){
 const dir=folderOf(file);await clearLeftover(file);if(fs.existsSync(dir)){console.log(`${path.basename(dir)} is open: its folder is tested`);return run('test.mjs',dir)}
 await openMap(file,{testing:true});try{return run('test.mjs',dir,{BWB_CLOSED:file})}finally{remove(dir)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const[what,...rest]=process.argv.slice(2),names=rest.filter(a=>!a.startsWith('--')),at=names[0],size=n=>(n/1048576).toFixed(1)+' MB';
 try{
  if(!at||!['open','close','test','update','list'].includes(what)){console.log('node map.mjs open|test|update|list <map.bwb>     node map.mjs close <folder> [--unfinished]');process.exit(2)}
  if(what==='open'){const r=await openMap(at);console.log(`${r.files} files in ${r.dir}\nWork there: build.mjs, test.mjs, then map.mjs close. Until then ${path.basename(at)} stays as it was`)}
  if(what==='close'){const r=await closeMap(at,{unfinished:rest.includes('--unfinished')});console.log(`${r.out}\n${size(r.bytes)}, with the ${r.files} files it was made from. The folder is gone.\nTell the user in five short lines or less: the file, what they must know to run it, what is unfinished. No list of rooms or furniture`)}
  if(what==='test')process.exit(await testMap(at)?0:1);
  if(what==='update'){const{dir}=await openMap(at);if(!run('build.mjs',dir)||!run('test.mjs',dir)){console.log(`\nNot closed: put it right in ${dir}, then map.mjs close`);process.exit(1)}const r=await closeMap(dir);console.log(`${r.out} is up to date, ${size(r.bytes)}`)}
  if(what==='list'){const f=await readSource(at);if(!f)stop('It holds only the playable map');if(names[1]){if(!f.has(names[1]))stop('It has no '+names[1]);process.stdout.write(f.get(names[1]))}else for(const[n,b]of f)console.log(String(b.length).padStart(8)+'  '+n)}
 }catch(e){console.log(e.plain?e.message:e.stack);process.exit(1)}
}
