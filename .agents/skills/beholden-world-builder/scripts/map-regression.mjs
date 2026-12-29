// map.mjs: a map is one file. Opening gives back exactly what was closed, and nothing anybody made can be lost on the way.
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {openMap,closeMap,clearLeftover,readSource,withSource,sourceFiles,markFinished,hasSource} from './map.mjs';import {playedKey,readPlayed,writePlayed,changedFloors} from './played.mjs';import {readZip,writeZip} from '../runtime/package.mjs';import {bake} from './bake.mjs';import {launch} from './browser.mjs';import {buildRuntime} from './runtime.mjs';import {testArtifacts} from './test-artifacts.mjs';import {captureBuild} from './build.mjs';import {spawnSync} from 'node:child_process';
const out=testArtifacts('map');let n=0;const ok=(name,v,info='')=>{n++;assert.ok(v,name+(info?': '+(typeof info==='string'?info:JSON.stringify(info)):''));console.log('PASS  '+name)};
const refuses=async(name,run,re)=>{let m='';try{await run()}catch(e){m=e.message}ok(name,re.test(m),m||'nothing was refused')};
const id='declared-hall',dir=path.join(out,id),file=dir+'.bwb',put=(f,v)=>{fs.mkdirSync(path.dirname(path.join(dir,f)),{recursive:true});fs.writeFileSync(path.join(dir,f),v)};
fs.cpSync(fileURLToPath(new URL('./fixtures/declared-hall',import.meta.url)),dir,{recursive:true,filter:f=>!/\.bwb/.test(f)});const own=JSON.parse(fs.readFileSync(path.join(dir,'adventure.json'),'utf8').replace(/^\uFEFF/,'')).id;assert.equal(own,id);
put('notes/old plan (2).txt','\uFEFFline one\r\nline two\nÜmlaut 🐉\r\n');put('notes/sketch.bin',Buffer.from(Array.from({length:700},(_,i)=>i*37&255)));put('notes/empty.md','');put('looked.json','{"rooms":{}}\n');
const b=await bake(dir,path.join(dir,id+'.bwb'),{quiet:true,cacheAs:'map-regression'}),front=Buffer.from([0xff,0xd8,0xff,0xe0,1,2,3,4,0xff,0xd9]);
{const z=await readZip(new Blob([fs.readFileSync(b.out)]));fs.writeFileSync(b.out,await writeZip(await Promise.all(z.names.map(async k=>[k,await z.bytes(k)])),front))}
const built=fs.readFileSync(b.out),before=sourceFiles(dir),build=b.manifest.adventure.build,same=(a,c)=>a.size===c.size&&[...a].every(([k,v])=>c.get(k)?.equals(v));
await refuses('a map nobody tested is not closed',()=>closeMap(dir),/not passed its test/);ok('and stays where it is',same(before,sourceFiles(dir))&&!fs.existsSync(file));
markFinished(dir,build);put('looked.json','{"rooms":{"x":1}}\n');await refuses('a file changed after the test keeps it open',()=>closeMap(dir),/changed since the last test/);
put('looked.json','{"rooms":{}}\n');markFinished(dir,'another');await refuses('so does an outdated .bwb',()=>closeMap(dir),/not the map that was tested/);
markFinished(dir,build);const r=await closeMap(dir);ok('closed, one file is left',!fs.existsSync(dir)&&fs.readdirSync(out).filter(f=>f.startsWith(id)).join()===id+'.bwb'&&r.files===before.size,r);
const bytes=fs.readFileSync(file),z=await readZip(new Blob([bytes]));ok('the picture for file managers is still in front',bytes.subarray(0,front.length).equals(front));ok('it is the same map',(await z.json('bwb.json')).adventure.build===build);
ok('the sources come back byte for byte, whatever they are',same(before,await readSource(file)));ok('the files cost little',bytes.length-built.length<60000,String(bytes.length-built.length));
{const d=await launch(buildRuntime(path.join(out,'runtime.html')).out+'?test',{shots:out,pkg:file});try{ok('it plays',await d.ev('CFG.id')===id&&!d.errors.length,d.errors)}finally{await d.close()}}
const o=await openMap(file);ok('opened, the folder is as it was',o.dir===dir&&same(before,sourceFiles(dir)));ok('with the built map beside it, the same to the byte',fs.readFileSync(path.join(dir,id+'.bwb')).equals(built));ok('the closed file did not change',fs.readFileSync(file).equals(bytes));
await refuses('an open map is not opened over',()=>openMap(file),/open already/);markFinished(dir,build);await closeMap(dir);ok('closed again without a change, it is the same file',fs.readFileSync(file).equals(bytes));
await openMap(file);put('notes/more.txt','more');await closeMap(dir,{unfinished:true});ok('unfinished work can wait inside the file',(await readSource(file)).get('notes/more.txt').toString()==='more');
/* an edit that lands while the map is being closed */
await openMap(file);{const p=closeMap(dir,{unfinished:true}).then(()=>'closed',e=>e.message);put('notes/late.txt','written meanwhile');const m=await p;
 ok('a file written while the map is closing is not lost',/still working in the folder \(notes\/late\.txt\)|folder stays/.test(m)&&fs.readFileSync(path.join(dir,'notes/late.txt'),'utf8')==='written meanwhile'&&same(new Map([...sourceFiles(dir)].filter(([k])=>k!=='notes/late.txt')),new Map([...await readSource(file)])),m)}
await closeMap(dir,{unfinished:true});ok('and goes along the next time',(await readSource(file)).has('notes/late.txt'));
/* a copy under a name of its own */
{const other=path.join(out,'my copy.bwb'),was=fs.readFileSync(file);fs.copyFileSync(file,other);const o=await openMap(other);fs.writeFileSync(path.join(o.dir,'notes/copy.txt'),'x');const r=await closeMap(o.dir,{unfinished:true});
 ok('a renamed map closes under its own name, and only that',r.out===other&&(await readSource(other)).has('notes/copy.txt')&&fs.readFileSync(file).equals(was)&&!fs.existsSync(o.dir));fs.rmSync(other)}
await openMap(file);const mine=await withSource(b.out.replace(dir,dir),new Map([['a.txt',Buffer.from('theirs')]]));fs.writeFileSync(file,mine);await refuses('a file somebody else changed meanwhile is not overwritten',()=>closeMap(dir,{unfinished:true}),/changed by somebody else/);
fs.rmSync(path.join(dir,'.bwb-open'));await refuses('nor is another map with the same id',()=>closeMap(dir,{unfinished:true}),/another map with the same id/);ok('both are still there',fs.readFileSync(file).equals(Buffer.from(mine))&&same(new Map([...before,['notes/more.txt',Buffer.from('more')],['notes/late.txt',Buffer.from('written meanwhile')]].sort((a,c)=>a[0]<c[0]?-1:1)),sourceFiles(dir)));
fs.rmSync(dir,{recursive:true});
{const plain=path.join(out,'plain.bwb');fs.writeFileSync(plain,built);ok('a package without sources is recognised',!await hasSource(plain));await refuses('and says why it cannot be opened',()=>openMap(plain),/only the playable map/)}
for(const bad of['../evil.txt','C:/evil.txt','a\\b.txt','/evil.txt','a//b']){const f=path.join(out,'evil.bwb');fs.writeFileSync(f,built);fs.writeFileSync(f,await withSource(f,new Map([[bad,Buffer.from('x')]])));await refuses('a file that would land outside the folder is refused: '+bad,()=>openMap(f),/impossible name/)}
ok('nothing was laid out for them',!fs.existsSync(path.join(out,'evil'))&&!fs.existsSync(path.join(out,'evil.txt')));
/* ---- what goes into a map: images by name, and notes out of Beholden */
{const d=path.join(out,'pictures');fs.cpSync(fileURLToPath(new URL('./fixtures/declared-hall',import.meta.url)),d,{recursive:true,filter:f=>!/\.bwb/.test(f)});fs.mkdirSync(path.join(d,'assets'));for(const f of['door.png','door.webp'])fs.writeFileSync(path.join(d,'assets',f),'x');fs.writeFileSync(path.join(d,'assets/CREDITS.md'),'x');
 await refuses('two images of one name are refused, both named',async()=>captureBuild(d),/door\.png and door\.webp/)}
{const f=path.join(out,'x.adventure.json'),to=path.join(out,'import');fs.writeFileSync(f,JSON.stringify({format:'beholden.adventure',adventure:{name:'X',notes:[{title:'One',sort:1,text:'Area 1 - Hall: first\nmore of the first\nArea 2 - Yard: second\nArea 1 - Hall: again\nstill the hall'},{title:'Two',sort:2,text:'A general note'}],encounters:[],treasure:[]}}));
 const run=spawnSync(process.execPath,[fileURLToPath(new URL('./read-adventure.mjs',import.meta.url)),f,'--out',to],{encoding:'utf8'}),a=JSON.parse(fs.readFileSync(path.join(to,'adventure.json'),'utf8')).areas;
 ok('an area with two headings keeps all its text, and no other area gets it',a[1].text==='first\nmore of the first\nagain\nstill the hall'&&a[2].text==='second'&&/Area 1 has more than one heading/.test(run.stdout),a)}
/* ---- a test that was cut off leaves its folder behind: it goes only when nobody runs in it or worked in it */
{const f=path.join(out,'cut.bwb'),d=path.join(out,'cut'),mark=path.join(d,'.bwb-open'),dead=spawnSync(process.execPath,['-e','0']).pid,by=pid=>fs.writeFileSync(mark,JSON.stringify({...JSON.parse(fs.readFileSync(mark,'utf8')),testing:pid}));
 fs.writeFileSync(f,built);fs.writeFileSync(f,await withSource(f,before));
 await openMap(f);ok('a folder somebody opened is never taken for a leftover',!await clearLeftover(f)&&fs.existsSync(d));
 by(process.pid);ok('nor one whose test is still running',!await clearLeftover(f)&&fs.existsSync(d));
 by(dead);fs.writeFileSync(path.join(d,'notes/mine.txt'),'x');ok('nor one with a new file in it',!await clearLeftover(f)&&fs.existsSync(path.join(d,'notes/mine.txt')));
 fs.rmSync(path.join(d,'notes/mine.txt'));ok('an untouched one goes',await clearLeftover(f)&&!fs.existsSync(d)&&fs.existsSync(f));
 await openMap(f);by(dead);await openMap(f);ok('and does not stand in the way of opening the map',!JSON.parse(fs.readFileSync(mark,'utf8')).testing)}
/* ---- the test plays only what changed */
{const d=path.join(out,'played'),w=(f,v)=>{fs.mkdirSync(path.dirname(path.join(d,f)),{recursive:true});fs.writeFileSync(path.join(d,f),typeof v==='string'?v:JSON.stringify(v))};
 const cfg={id:'played',floors:[{id:'low'},{id:'up',below:'low'},{id:'far'}],rooms:[{id:'a',floor:'low'},{id:'b',floor:'up'},{id:'c',floor:'far'}]};
 w('adventure.json',cfg);w('test.mjs','1');w('library.js','1');for(const r of'abc')w(`rooms/${r}/room.json`,{});for(const l of['low','up','far'])w(`floors/${l}/ground.js`,'1');
 const was=playedKey(d),now=()=>{const c=changedFloors(playedKey(d),was);return c?[...c].join():'all'},after=(f,v)=>{const o=fs.readFileSync(path.join(d,f));w(f,v);const r=now();fs.writeFileSync(path.join(d,f),o);return r};
 ok('nothing changed, nothing to play',now()==='');w('looked.json','{}');w('played.bwb','x');w('layout.json','{}');ok('nor after looking at it or building it',now()==='');
 ok('a room plays its floor',after('rooms/c/room.json','{"x":1}')==='far');ok('so does the ground of a floor',after('floors/far/ground.js','2')==='far');
 ok('an upper floor changes with the one below it',after('rooms/a/room.json','{"x":1}')==='low,up');ok('but not the other way round',after('rooms/b/room.json','{"x":1}')==='up');
 ok('a floor\'s own entry counts as that floor',after('adventure.json',{...cfg,floors:[cfg.floors[0],cfg.floors[1],{id:'far',size:[2000,2000]}]})==='far');
 for(const[name,f,v]of[['artwork all floors share','library.js','2'],['the map\'s own test','test.mjs','2'],['a new way out','adventure.json',{...cfg,exits:[{id:'x'}]}],['a new floor','adventure.json',{...cfg,floors:[...cfg.floors,{id:'new'}]}]])ok(name+' plays everything',after(f,v)==='all');
 w('rooms/a/room.json','{"y":1}');const k=playedKey(d);writePlayed(d,k,'b',9);const p=readPlayed(d);ok('the record comes back as it was written, and does not change the map',p.build==='b'&&p.checks===9&&changedFloors(playedKey(d),p).size===0);
 ok('another engine plays everything',changedFloors({...k,engine:'other'},p)===null);w('played.json','{broken');ok('a damaged record counts as none',readPlayed(d)===null&&changedFloors(k,null)===null)}
console.log(`\nALL PASS (${n})`);process.exit(0);
