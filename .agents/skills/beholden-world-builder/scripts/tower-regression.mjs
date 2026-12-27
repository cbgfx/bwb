// tower.mjs: the plan of a tower becomes a map that stands right, can be played, and is never written over once somebody changed it.
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
import {planTower,writeTower} from './tower.mjs';import {findLayout} from './check-layout.mjs';import {readAdventure} from './adventure.mjs';import {bake} from './bake.mjs';import {launch} from './browser.mjs';import {buildRuntime} from './runtime.mjs';import {testArtifacts} from './test-artifacts.mjs';
const out=testArtifacts('tower');let n=0;const ok=(name,v,info='')=>{n++;assert.ok(v,name+(info?': '+(typeof info==='string'?info:JSON.stringify(info)):''));console.log('PASS  '+name)};
const sample=JSON.parse(fs.readFileSync(fileURLToPath(new URL('./fixtures/watchtower/tower.json',import.meta.url)),'utf8')),make=(id,plan)=>{const d=path.join(out,id);fs.mkdirSync(d,{recursive:true});fs.writeFileSync(path.join(d,'tower.json'),JSON.stringify(plan));return d};
const stands=d=>{const r=writeTower(d);return[...r.problems,...findLayout(d)]};
/* ---- towers of every size and arrangement stand right */
const dir=make('watchtower',sample);{const l=stands(dir);ok('the sample stands right',!l.length,l)}
for(const radius of[180,215,340,420])for(const angle of[0,90,180,270]){
 const d=make(`r${radius}-${angle}`,{title:'T',radius,door:{angle},way:{angle:angle+180,...(angle%180?{angle:angle+200,disc:'azure'}:{})},floors:[{id:'a',name:'A',windows:[angle+70],wall:[['wallTorch',angle+30],['chest',angle+100]]},{id:'b',name:'B',doors:[{id:'side',name:'Side door',angle:angle+90}],wall:[['wallTorch',angle+20],['bookcase',angle+320]]},{id:'c',name:'C',open:true}]}),l=stands(d);
 readAdventure(d);if(l.length||angle===270)ok(`a tower of radius ${radius} stands right with its door on every side`,!l.length,l)}
/* ---- what cannot be is said, not drawn */
const F=[{id:'a',name:'A'}],refuses=(name,plan,re)=>{let m='';try{planTower({title:'T',floors:F,...plan},'t')}catch(e){m=e.message}ok(name,re.test(m),m||'nothing was refused')};
refuses('an unknown asset is refused',{floors:[{id:'a',name:'A',wall:[['fireplaice',90]]}]},/no asset fireplaice/);refuses('a door is not furniture',{floors:[{id:'a',name:'A',middle:[['swingDoor',0,0]]}]},/not a piece of furniture/);
refuses('a tower too wide for its map is refused',{radius:400,size:[900,900]},/does not fit/);refuses('a window in a cellar is refused',{floors:[{id:'u',name:'U',cellar:true,windows:[10]},F[0]]},/cannot have windows/);refuses('a roof in the middle is refused',{floors:[F[0],{id:'b',name:'B',open:true},{id:'c',name:'C'}]},/only the last floor/);
{const l=planTower({title:'T',way:{angle:0},floors:[{id:'a',name:'A',wall:[['chest',2]]},{id:'b',name:'B'}]},'t').problems;ok('a chest on the stair is named',l.some(s=>/chest .* stands on the stair/.test(s)),l)}
{const l=planTower({title:'T',way:{angle:90},floors:[F[0],{id:'b',name:'B'}]},'t').problems;ok('a door that opens onto the stair is named',l.some(s=>/opens onto the stair/.test(s)),l)}
/* ---- work done by hand is safe */
{const d=make('hand',sample);writeTower(d);const f=path.join(d,'rooms/guard/room.json'),read=()=>fs.readFileSync(f,'utf8'),was=read();ok('the same plan gives the same map',!writeTower(d).touched.length&&read()===was);
 fs.writeFileSync(f,was.replace(/\n/g,'\r\n'));ok('other line endings are no change',!writeTower(d).touched.length);
 fs.writeFileSync(path.join(d,'tower.json'),JSON.stringify({...sample,title:'Another name'}));const mine=was.replace('Guardroom','My room');fs.writeFileSync(f,mine);const r=writeTower(d);
 ok('a map changed by hand is left alone, all of it',r.touched.join()==='rooms/guard/room.json'&&read()===mine&&!/Another name/.test(fs.readFileSync(path.join(d,'adventure.json'),'utf8')),r.touched);
 writeTower(d,{force:true});ok('--force writes it anew',!read().includes('My room')&&/Another name/.test(fs.readFileSync(path.join(d,'adventure.json'),'utf8')));
 fs.writeFileSync(path.join(d,'test.mjs'),'// mine\n');fs.writeFileSync(path.join(d,'tower.json'),JSON.stringify({...sample,floors:sample.floors.filter(x=>x.id!=='quarters')}));ok('an own test stays while the map changes',writeTower(d).kept.join()==='test.mjs'&&fs.readFileSync(path.join(d,'test.mjs'),'utf8')==='// mine\n');
 ok('a floor taken out of the plan leaves nothing behind',!fs.existsSync(path.join(d,'rooms/quarters'))&&!fs.existsSync(path.join(d,'floors/quarters-floor'))&&!findLayout(d).length);
 fs.rmSync(path.join(d,'.tower'));fs.writeFileSync(f,mine);ok('a map made without the tool is left alone',writeTower(d).touched.includes('rooms/guard/room.json'))}
/* ---- the map plays: its own test opens the door and climbs from the cellar to the roof and back */
{const b=await bake(dir,path.join(out,'watchtower.bwb')),d=await launch(buildRuntime(path.join(out,'runtime.html')).out+'?test',{shots:out,pkg:b.out});
 try{d.check=(name,v,info)=>ok(name,v,info);await (await import(pathToFileURL(path.join(dir,'test.mjs')).href)).default(d);ok('no errors',!d.errors.length,d.errors)}finally{await d.close()}}
console.log(`\nALL PASS (${n})`);process.exit(0);
