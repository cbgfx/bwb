// castle.mjs: the plan of a castle becomes a map that stands right whatever is built in it, can be played through, and is never written over once somebody changed it.
//   node castle-regression.mjs plan|play   one half of it, so that both can run at once
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
import {planCastle,writeCastle} from './castle.mjs';import {findLayout} from './check-layout.mjs';import {readAdventure} from './adventure.mjs';import {bake} from './bake.mjs';import {launch} from './browser.mjs';import {buildRuntime} from './runtime.mjs';import {testArtifacts} from './test-artifacts.mjs';
import {KINDS} from './city.mjs';
const part=process.argv[2],out=testArtifacts('castle'+(part?'-'+part:''));let n=0;const ok=(name,v,info='')=>{n++;assert.ok(v,name+(info?': '+(typeof info==='string'?info:JSON.stringify(info)):''));console.log('PASS  '+name)};
const sample=JSON.parse(fs.readFileSync(fileURLToPath(new URL('./fixtures/hill-castle/castle.json',import.meta.url)),'utf8')),make=(id,plan)=>{const d=path.join(out,id);fs.mkdirSync(d,{recursive:true});fs.writeFileSync(path.join(d,'castle.json'),JSON.stringify(plan));return d};
const stands=d=>{const r=writeCastle(d);return[...r.problems,...findLayout(d)]};
const dir=make('hill-castle',sample);{const l=stands(dir);ok('the sample stands right',!l.length,l)}readAdventure(dir);
if(part!=='play'){
 /* ---- every kind of building, few and many, with and without a keep */
 const kinds=Object.keys(KINDS).filter(k=>k!=='about'&&k!=='keep');
 for(let i=0;i<12;i++){const some=Array.from({length:i%7},(_,k)=>({kind:kinds[(i*3+k*(1+i%3))%kinds.length]})),d=make('c'+i,{title:'T',seed:i+1,keep:i%4===3?false:{},buildings:some,...(i===5?{ward:[60,48]}:{}),trees:i%2?.2:0,engines:i%5}),l=stands(d);readAdventure(d);
  ok(`${some.map(b=>b.kind).join(', ')||'nothing'} in the ward${i%4===3?', no keep':''}`,!l.length,l)}
 /* ---- what a player could see tells nothing */
 const file=f=>fs.readFileSync(path.join(dir,f),'utf8'),known=JSON.parse(file('adventure.json')).rooms.filter(r=>JSON.parse(file(`rooms/${r.id}/room.json`)).revealed).map(r=>r.id);ok('only the land outside is known at the start',known.join()==='land',known);
 /* ---- what cannot be is said, not drawn */
 const refuses=(name,plan,re)=>{let m='';try{planCastle({title:'T',...plan},'t')}catch(e){m=e.message}ok(name,re.test(m),m||'nothing was refused')};
 refuses('an unknown building is refused',{buildings:[{kind:'spaceport'}]},/no building of the kind spaceport/);refuses('a side that does not exist is refused',{buildings:[{kind:'house',side:'north'}]},/west or east/);
 refuses('a ward too small is refused',{ward:[12,12]},/too small for its buildings: at least/);refuses('an unknown asset is refused',{put:[['dragonEgg9',900,900]]},/no asset dragonEgg9/);
 /* ---- work done by hand is safe */
 {const d=make('hand',sample);writeCastle(d);const f=path.join(d,'rooms/ward/room.json'),was=fs.readFileSync(f,'utf8');ok('the same plan gives the same map',!writeCastle(d).touched.length&&fs.readFileSync(f,'utf8')===was);
  fs.writeFileSync(f,was.replace('"Ward"','"My yard"'));fs.writeFileSync(path.join(d,'castle.json'),JSON.stringify({...sample,title:'Another name'}));const r=writeCastle(d);ok('a map changed by hand is left alone, all of it',r.touched.length===1&&fs.readFileSync(f,'utf8').includes('My yard')&&!fs.readFileSync(path.join(d,'adventure.json'),'utf8').includes('Another name'),r.touched);
  writeCastle(d,{force:true});ok('--force writes it anew',!fs.readFileSync(f,'utf8').includes('My yard'))}
}
/* ---- it plays: its own test opens the gate and every door, climbs the wall and lets the portcullis down */
if(part!=='plan'){const b=await bake(dir,path.join(out,'hill-castle.bwb')),d=await launch(buildRuntime(path.join(out,'runtime.html')).out+'?test',{shots:out,pkg:b.out});
 try{d.check=(name,v,info)=>ok(name,v,info);await (await import(pathToFileURL(path.join(dir,'test.mjs')).href)).default(d);
  // from the open walk one looks down on the open ward, as one would. Nothing is found out by it, and the buildings keep their roofs
  const light=async()=>{await d.ev("ALL.seen.ramparts=true;goTo('ramparts');save();0");await d.until('scene.id==="walk"&&ready',15000);await d.sleep(1500);const pic=await d.picture(),[x,y]=JSON.parse(await d.ev("(()=>{const r=CFG.rooms.find(r=>r.id==='ward').area;return JSON.stringify([(r[0]+r[2]*.3)/FW,(r[1]+r[3]*.72)/FH,FW/FH])})()"));
   return JSON.parse(await d.ev(`(async()=>{const m=new Image();m.src='data:image/jpeg;base64,${pic}';await m.decode();const c=document.createElement('canvas');c.width=m.width;c.height=m.height;const g=c.getContext('2d');g.drawImage(m,0,0);const h=Math.min(m.height,m.width*FH/FW),w=h*FW/FH,p=g.getImageData((m.width-w)/2+w*${x}-8,(m.height-h)/2+h*${y}-8,16,16).data;let s=0;for(let i=0;i<p.length;i+=4)s+=p[i]+p[i+1]+p[i+2];return s/(p.length/4)})()`))};
  await d.ev('resetAll();0');await d.sleep(600);const seen=await light();ok('the walk looks down into the ward',seen>120,[seen]);ok('looking down finds nothing out',await d.ev('!ALL.seen.ward&&!ALL.seen["keep-hall"]'));await d.shot('from-the-walk');
  ok('no errors',!d.errors.length,d.errors)}finally{await d.close()}}
console.log(`\nALL PASS (${n})`);process.exit(0);
