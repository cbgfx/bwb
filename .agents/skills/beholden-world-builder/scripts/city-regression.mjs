// city.mjs: the plan of a city becomes a map that stands right, reads as a city, can be played, and is never written over once somebody changed it.
//   node city-regression.mjs plan    the plans alone, without a browser
//   node city-regression.mjs play    builds the sample and plays it. Without a word: both
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
import {planCity,writeCity,raise,houseState,planOf,KINDS} from './city.mjs';import {findLayout} from './check-layout.mjs';import {readAdventure} from './adventure.mjs';import {bake} from './bake.mjs';import {launch} from './browser.mjs';import {buildRuntime} from './runtime.mjs';import {testArtifacts} from './test-artifacts.mjs';
const part=process.argv[2]||'';if(!['','plan','play'].includes(part)){console.error('Say plan, play or nothing');process.exit(2)}
const out=testArtifacts('city');let n=0;const ok=(name,v,info='')=>{n++;assert.ok(v,name+(info?': '+(typeof info==='string'?info:JSON.stringify(info)):''));console.log('PASS  '+name)};
const sample=JSON.parse(fs.readFileSync(fileURLToPath(new URL('./fixtures/walled-city/city.json',import.meta.url)),'utf8')),make=(id,plan)=>{const d=path.join(out,id);fs.mkdirSync(d,{recursive:true});fs.writeFileSync(path.join(d,'city.json'),JSON.stringify(plan));return d};
const stands=d=>{const r=writeCity(d);return[...r.problems,...findLayout(d)]};
/* ---- the sample, and the same plan with other seeds */
const dir=make('walled-city',sample);{const l=stands(dir);ok('the sample stands right',!l.length,l);readAdventure(dir)}
if(part!=='play'){
for(const seed of[5,9]){const l=stands(make('seed'+seed,{...sample,seed}));ok(`so does another town on the same streets (seed ${seed})`,!l.length,l)}
/* ---- it reads as a city: houses close together, no block left empty */
{const{sites}=planCity(sample,'t'),homes=sites.filter(s=>!s.yard),near=homes.map(s=>Math.min(...homes.filter(o=>o!==s).map(o=>Math.hypot(o.x-s.x,o.y-s.y)))).sort((a,b)=>a-b);ok('most houses stand wall to wall with the next one',near[near.length*.6|0]<460&&homes.length>=18,{houses:homes.length,middle:Math.round(near[near.length>>1])})}
/* ---- a quarter changes hands, the city stays */
{const at=state=>planCity({...sample,quarters:sample.quarters.map(({share,...q})=>({...q,state}))},'t'),sites=r=>JSON.stringify(r.sites.map(({x,y,w,h,rot,tone,yard})=>[x,y,w,h,rot,tone,!!yard])),lost=r=>r.sites.filter(s=>!s.yard&&houseState(s)).map(houseState),all=Object.fromEntries(['intact','ruined','burned','occupied'].map(s=>[s,at(s)]));
 ok('intact, ruined, burned and occupied keep every street and every house',new Set(Object.values(all).map(sites)).size===1);
 ok('an intact or occupied quarter has lost no house',!lost(all.intact).length&&!lost(all.occupied).length);ok('a ruined one has, and a burned one mostly to fire',lost(all.ruined).length>3&&lost(all.burned).filter(s=>s==='burnt').length>lost(all.burned).length/2,{ruined:lost(all.ruined),burned:lost(all.burned)});
 const streets=r=>JSON.parse(r.files['rooms/streets/room.json']);ok('only an occupied quarter has barricades, tents and banners',/bannerPole/.test(JSON.stringify(streets(all.occupied)))&&!/bannerPole/.test(JSON.stringify(streets(all.intact)))&&/spikedBarricade/.test(JSON.stringify(streets(all.occupied)))&&/militaryTent/.test(JSON.stringify(streets(all.occupied)))&&!/spikedBarricade|militaryTent/.test(JSON.stringify(streets(all.intact))));
 for(const[s,r]of Object.entries(all)){const l=stands(make('all-'+s,{...sample,quarters:sample.quarters.map(({share,...q})=>({...q,state:s}))}));ok(`and it stands right when all of it is ${s}`,!l.length&&!r.problems.length,l)}}
/* ---- every building on every side of a street */
{const man=new Map(JSON.parse(fs.readFileSync(fileURLToPath(new URL('../library/manifest.json',import.meta.url)),'utf8')).assets.map(a=>[a.id,a]));
 const every=Object.keys(KINDS).flatMap(kind=>[0,...(KINDS[kind].plans||[]).map((_,i)=>i+1)].map(plan=>({kind,plan})));
 for(const{kind,plan}of every)for(const turn of[0,1,2,3]){const b=raise(kind,'b',600,600,turn,man,{plan}),K=planOf(kind,plan),[w,h]=K.size.map(v=>v*60);
  if(b.box[2]!==(turn%2?h:w)||!b.frontDoor||b.doors.length!==K.rooms.length||[b.front[1]===b.box[1]+b.box[3],b.front[0]===b.box[0],b.front[1]===b.box[1],b.front[0]===b.box[0]+b.box[2]][turn]!==true)ok(`${kind} turned ${turn} has its door in front`,false,b.front)}
 ok('every building can stand on all four sides of a street, its door in front',true);
 // as long as all of them need, however many there are
 const long=1200*Math.ceil(every.length/2)+600,wide={title:'T',size:[long,2400],streets:[{pts:[[-60,1200],[long+60,1200]],w:120}],buildings:every.map((b,i)=>({...b,near:[900+(i>>1)*1200,i%2?700:1700]}))},l=stands(make('kinds',wide));ok('one of each along one street, all furnished right',!l.length,l);
 const up=stands(make('kinds-turned',{...wide,size:[2400,long],streets:[{pts:[[1200,-60],[1200,long+60]],w:120}],buildings:wide.buildings.map(b=>({...b,near:[b.near[1],b.near[0]]}))}));ok('and along one that runs the other way',!up.length,up)}
/* ---- what cannot be is said, not drawn */
const refuses=(name,plan,re)=>{let m='';try{planCity({...sample,...plan},'t')}catch(e){m=e.message}ok(name,re.test(m),m||'nothing was refused')};
refuses('an unknown building is refused',{buildings:[{kind:'castle',near:[1,1]}]},/no building of the kind castle/);refuses('an unknown state is refused',{quarters:[{id:'a',state:'flooded',area:[[0,0],[9,0],[9,9]]}]},/not flooded/);refuses('lanes without a wall are refused',{wall:undefined},/needs a wall/);refuses('a city without streets is refused',{streets:[]},/no streets/);
refuses('an option a piece does not have is refused',{put:[['pantryShelf',3150,2100,{w:90}]]},/no option w/);
{const r=planCity({...sample,buildings:Array.from({length:9},()=>({kind:'inn',near:[3150,2100]}))},'t');ok('a building without room for it is named',r.problems.some(p=>/there is no room for/.test(p)),r.problems)}
/* ---- work done by hand is safe */
{const d=make('hand',sample);writeCity(d);const f=path.join(d,'rooms/house-living/room.json'),mine=fs.readFileSync(f,'utf8').replace('Living room','My room');fs.writeFileSync(f,mine);fs.writeFileSync(path.join(d,'city.json'),JSON.stringify({...sample,title:'Another'}));const r=writeCity(d);
 ok('a map changed by hand is left alone, all of it',r.touched.join()==='rooms/house-living/room.json'&&fs.readFileSync(f,'utf8')===mine&&!/Another/.test(fs.readFileSync(path.join(d,'adventure.json'),'utf8')),r.touched);writeCity(d,{force:true});ok('--force writes it anew',!fs.readFileSync(f,'utf8').includes('My room'))}
}
/* ---- it plays: its own test goes into every building; the DM jumps to its landmarks */
if(part!=='plan'){const b=await bake(dir,path.join(out,'walled-city.bwb')),d=await launch(buildRuntime(path.join(out,'runtime.html')).out+'?test',{shots:out,pkg:b.out});
 try{d.check=(name,v,info)=>ok(name,v,info);
  ok('the DM screen opens',await d.openDM());await d.sleep(600);const marks=JSON.parse(await d.ev(`JSON.stringify([...DM.document.querySelectorAll('#dm-loc-list [data-loc^="mark:"]')].map(b=>b.textContent))`));
  ok('the DM finds squares, gates, quarters and buildings in the list of locations',['Market square','West Gate','North Gate','The harbour','The held quarter','Inn'].every(m=>marks.includes(m)),marks);
  const seen=await d.ev('JSON.stringify(ALL.seen)');await d.ev(`[...DM.document.querySelectorAll('#dm-loc-list [data-loc^="mark:"]')].find(b=>b.textContent==='West Gate').click();0`);await d.sleep(300);
  const v=JSON.parse(await d.ev('JSON.stringify([view.cx,view.cy,view.z,DM.document.querySelectorAll("#dm-loc-list [data-loc]").length])')),gate=JSON.parse(fs.readFileSync(path.join(dir,'adventure.json'),'utf8')).floors[0].landmarks.find(m=>m.id==='westGate');
  ok('one click takes the view to a gate',Math.abs(v[0]-gate.x)<900&&Math.abs(v[1]-gate.y)<500&&v[2]>1.5,v);ok('and reveals nothing',await d.ev('JSON.stringify(ALL.seen)')===seen);
  await d.ev('fitMap();0');await d.sleep(300);await (await import(pathToFileURL(path.join(dir,'test.mjs')).href)).default(d);ok('no errors',!d.errors.length,d.errors)}finally{await d.close()}}
console.log(`\nALL PASS (${n})`);process.exit(0);
