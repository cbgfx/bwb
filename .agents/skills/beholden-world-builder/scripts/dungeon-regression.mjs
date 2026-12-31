// dungeon.mjs: the plan of a dungeon becomes a map that stands right, can be played through, and is never written over once somebody changed it.
//   node dungeon-regression.mjs plan|play|mine   one part of it, so that all can run at once
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
import {copied,planDungeon,writeDungeon,rockOutline} from './dungeon.mjs';import {findLayout} from './check-layout.mjs';import {readAdventure} from './adventure.mjs';import {bake} from './bake.mjs';import {launch} from './browser.mjs';import {buildRuntime} from './runtime.mjs';import {testArtifacts} from './test-artifacts.mjs';
const part=process.argv[2],out=testArtifacts('dungeon'+(part?'-'+part:''));let n=0;const ok=(name,v,info='')=>{n++;assert.ok(v,name+(info?': '+(typeof info==='string'?info:JSON.stringify(info)):''));console.log('PASS  '+name)};
const sample=JSON.parse(fs.readFileSync(fileURLToPath(new URL('./fixtures/old-crypt/dungeon.json',import.meta.url)),'utf8')),make=(id,plan)=>{const d=path.join(out,id);fs.mkdirSync(d,{recursive:true});fs.writeFileSync(path.join(d,'dungeon.json'),JSON.stringify(plan));return d};
const stands=d=>{const r=writeDungeon(d);return[...r.problems,...findLayout(d)]};
/* only for this test, and no sample to copy: a mine has to be designed from its brief */
const MINE={title:'Test mine',seed:5,entrance:'lodge',culture:['dwarf'],geography:'mountain',outside:{weather:'snow',door:'iron'},levels:[
 {id:'top',name:'Top',kind:'mine',lit:true,ore:'copper',rooms:[{id:'lodge',is:'guardroom',cut:true},{id:'yard',is:'minestore'},{id:'face',is:'dig'},{id:'cook',is:'kitchen',cut:true},{id:'walk',is:'empty',cut:true,gallery:'court'}],ways:[['yard','lodge'],['yard','face'],['lodge','cook','door beside'],['yard','walk','stone'],['face','walk','door']]},
 {id:'low',name:'Low',kind:'mine',tone:'ochre',lit:true,ore:'silver',rooms:[{id:'court',is:'hall',cut:true,size:[12,10]},{id:'seam',is:'dig'},{id:'wet',is:'pool'},{id:'end',is:'dig'},{id:'hoard',is:'treasury',cut:true}],ways:[['court','seam'],['seam','wet'],['wet','end'],['end','seam'],['court','hoard','secret']]},
 {id:'graves',name:'Graves',kind:'halls',rooms:[{id:'foot',is:'entry',size:[8,7]},{id:'tomb',is:'tomb',size:[8,7]}],ways:[['foot','tomb','stone']]}],stairs:[['walk','court'],['court','foot']]};
/* a mine under a snowy hillside: dressed rooms in the rock, a walk round the hall below, headings with their track */
if(!part||part==='mine'){
 const plan=MINE,d=make('mine',plan),l=stands(d);ok('the mine stands right',!l.length,l);readAdventure(d);
 const text=(...f)=>fs.readFileSync(path.join(d,...f),'utf8'),room=id=>JSON.parse(text('rooms',id,'room.json')),area=id=>room(id).area.join();
 ok('the walk lies on the walls of the hall below',area('walk')===area('court')&&room('walk').overlooks.join()==='court',[area('walk'),area('court')]);ok('headings run on from the diggings, with ore at the end',['face','seam','end'].every(r=>room(r).objects.some(o=>o.asset==='mineCart')&&room(r).placements.some(p=>p.asset==='orePile')));
 // one line: every piece of track touches another at an end, and all of them hang together
 const track=dir=>f=>{const rails=[...fs.readFileSync(path.join(dir,'floors',f,'ground.js'),'utf8').matchAll(/railTrack\(L,(\[\[.*?\]\]),/g)].map(m=>JSON.parse(m[1])),near=(p,l)=>l.some((a,i)=>{const b=l[i+1];if(!b)return false;const u=[b[0]-a[0],b[1]-a[1]],k=Math.max(0,Math.min(1,((p[0]-a[0])*u[0]+(p[1]-a[1])*u[1])/(u[0]**2+u[1]**2||1)));return Math.hypot(a[0]+u[0]*k-p[0],a[1]+u[1]*k-p[1])<30}),got=new Set([0]),go=[0];
  while(go.length){const i=go.pop();rails.forEach((l,j)=>{if(got.has(j))return;if([l[0],l.at(-1)].some(p=>near(p,rails[i]))||[rails[i][0],rails[i].at(-1)].some(p=>near(p,l))){got.add(j);go.push(j)}})}return[rails.length,got.size]};
 {const l=['top','low'].map(track(d));ok('the track of a level is one line',l.every(([n,g])=>n>4&&n===g),l)}
 ok('no track runs into a dressed room',['lodge','cook','walk','court','hoard'].every(id=>!room(id).objects.some(o=>o.asset==='mineCart')));ok('metal shows in the rock, the kind the level names',/oreVein\(L,.*ore:'copper'/.test(text('floors','top','walls.js'))&&/oreVein\(L,.*ore:'silver'/.test(text('floors','low','walls.js'))&&room('seam').placements.concat(room('seam').objects).filter(o=>o.asset==='orePile').every(o=>o.options.ore==='silver'));
 {const a=room("wet").area,p=JSON.parse(text('floors','low','ground.js').match(/liquidGround\(L,(\[\[.*?\]\]),/)[1]),v=[0,1].map(i=>p.map(q=>q[i]));ok('the water stands up against the rock',Math.max(...v[0])-Math.min(...v[0])>500&&(Math.min(...v[0])<a[0]||Math.max(...v[0])>a[0]+a[2]||Math.min(...v[1])<a[1]||Math.max(...v[1])>a[1]+a[3]),[a,p])}
 {const found=[];for(let seed=20;seed<32;seed++){const e=make('seed-'+seed,{...plan,seed}),l=stands(e);if(l.length)found.push([seed,l]);for(const f of['top','low']){const[n,g]=track(e)(f);if(n!==g)found.push([seed,f,n,g])}}ok('twelve other layouts stand right too, each with one track',!found.length,found)}
 ok('a sample under another title is found out',/sample old-crypt/.test(copied({...sample,title:'My crypt'}))&&!copied(plan));ok('what belongs to another land is left out',!Object.values(plan.levels).flatMap(l=>l.rooms).some(r=>room(r.id).objects.some(o=>o.asset==='clayOven')));
 for(const side of['north','east','south','west'])for(const door of['iron',undefined]){const e=make(`hill-${side}-${door||'open'}`,{...plan,seed:door?3:4,outside:{side,door,weather:door?'snow':undefined}}),l=stands(e);ok(`the hillside lies ${side}, ${door?'behind a door':'open'}`,!l.length,l)}
 const b=await bake(d,path.join(out,'mine.bwb')),p=await launch(buildRuntime(path.join(out,'runtime.html')).out+'?test',{shots:out,pkg:b.out});
 try{p.check=(name,v,info)=>ok(name,v,info);await(await import(pathToFileURL(path.join(d,'test.mjs')).href)).default(p);
  // the doorways of a dressed room in the rock: no hidden line may shut out the light behind an open door
  const side=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]),shut=[];let found=0;
  for(const f of plan.levels){await p.ev(`goTo('${f.rooms[0].id}');0`);await p.until(`scene.id==='${f.id}'&&ready`,20000);const lines=JSON.parse(await p.ev('JSON.stringify(SIGHT.walls)'));
   for(const r of ['outside',...f.rooms.map(r=>r.id)])if(r!=='outside'||f===plan.levels[0])for(const o of room(r).objects.filter(o=>o.kind==='door')){found++;const c=Math.cos(o.rot||0),t=Math.sin(o.rot||0);
    for(const off of[-22,0,22]){const a=[o.x-t*70+c*off,o.y+c*70+t*off],b=[o.x+t*70+c*off,o.y-c*70+t*off];if(lines.some(w=>{const u=[w[0],w[1]],v=[w[2],w[3]];return side(a,b,u)*side(a,b,v)<0&&side(u,v,a)*side(u,v,b)<0}))shut.push(o.id)}}}
  ok('nothing unseen lies across a doorway',found>=5&&!shut.length,shut);ok('no errors',!p.errors.length,p.errors)}finally{await p.close()}
 if(part){console.log(`\nALL PASS (${n})`);process.exit(0)}}
const dir=make('old-crypt',sample);{const l=stands(dir);ok('the sample stands right',!l.length,l)}readAdventure(dir);
if(part!=='play'){
 /* ---- every kind of room on every kind of level, in mixed company */
 const kinds=Object.keys(JSON.parse(fs.readFileSync(new URL('../library/dungeon-rooms.json',import.meta.url),'utf8'))).filter(k=>k!=='about'),wild=['cavern','lair','quarters','webs','pool','crystals','fungus','camp','dig','minestore'],built=kinds.filter(k=>!wild.includes(k));
 for(const[kind,list,tones]of[['halls',built,['grey','sand']],['sewer',built,['green','dark']],['cave',wild,['grey','dark']],['mine',wild,['ochre','grey']]])for(let i=0;i<list.length;i+=5){
  const rooms=[...list.slice(i,i+5),...list].slice(0,5).map((is,k)=>({id:'r'+k,is})),rock=kind==='cave'||kind==='mine',how=rock?['','rubble','','']:['door','secret','iron','open'];
  const d=make(`${kind}-${i}`,{title:'T',seed:i+2,entrance:'r0',levels:[{id:'a',name:'A',kind,tone:tones[i/5%2],rooms,ways:[['r0','r1',how[0]],['r1','r2',how[1],'darts'],['r0','r3',how[2],'pit'],['r3','r4',how[3]],['r2','r4',how[0],'rune']]}]}),l=stands(d);
  readAdventure(d);ok(`${kind}: ${rooms.map(r=>r.is).join(', ')}`,!l.length,l)}
 {const d=make('deep',{title:'T',seed:4,entrance:'a1',levels:[{id:'a',kind:'halls',rooms:[{id:'a1'},{id:'a2',shape:'cross',size:[11,11]},{id:'a3',shape:'L',size:[9,8]}],ways:[['a1','a2','door'],['a2','a3','door beside'],['a1','a3','secret']]},{id:'b',kind:'mine',tone:'ochre',rooms:[{id:'b1',is:'dig'},{id:'b2',is:'camp'}],ways:[['b1','b2']]},{id:'c',kind:'cave',tone:'dark',rooms:[{id:'c1',is:'lair'},{id:'c2',is:'pool'}],ways:[['c1','c2']]}],stairs:[['a2','b1'],['b2','c1'],['a3','b2']]}),l=stands(d);ok('three levels with three stairs stand right',!l.length,l);
  const steps=['a','b','c'].map(f=>[...fs.readFileSync(path.join(d,'floors',f,'ground.js'),'utf8').matchAll(/stairRun\(L,(\d+),(\d+)/g)].map(m=>m[1]+','+m[2]));ok('a stair stands at the same place on both of its levels',steps[0].every(p=>steps[1].includes(p))&&steps[2].every(p=>steps[1].includes(p)),steps)}
 /* ---- the rock is drawn in closed lines, whatever its shape */
 for(let salt=1,open=0;salt<=60;salt++){const has=(x,y)=>x>0&&y>0&&x<14&&y<10&&(x*7+y*13+salt)%11>1;for(const l of rockOutline(has,[0,0,14,10],salt))l.pts.forEach((p,i)=>{const b=l.pts[(i+1)%l.pts.length];if(Math.hypot(p[0]-b[0],p[1]-b[1])>90)open++});if(salt===60)ok('every outline of rock is closed',!open,open)}
 /* ---- what a player could see tells nothing */
 {const room=id=>fs.readFileSync(path.join(dir,'rooms',id,'room.json'),'utf8'),m=JSON.parse(room('nave')).mechanisms.find(m=>m.id==='nave-trap');ok('a trap starts unseen and cannot be clicked',!m.hit&&m.stops[0].alpha===0&&m.stops[1].alpha===0);
  ok('only the way in is known at the start',sample.levels.flatMap(l=>l.rooms).filter(r=>JSON.parse(room(r.id)).revealed).map(r=>r.id).join()==='entry')}
 /* ---- what cannot be is said, not drawn */
 const rooms=[{id:'a'},{id:'b'}],refuses=(name,plan,re)=>{let m='';try{planDungeon({title:'T',entrance:'a',levels:[{id:'l',kind:'halls',rooms,ways:[['a','b','door']]}],...plan},'t')}catch(e){m=e.message}ok(name,re.test(m),m||'nothing was refused')},level=o=>({levels:[{id:'l',kind:'halls',rooms,ways:[['a','b','door']],...o}]});
 refuses('an unknown kind of room is refused',level({rooms:[{id:'a',is:'kitchenette'},{id:'b'}]}),/no kind of room called kitchenette/);refuses('a door in natural rock is refused',level({kind:'cave'}),/natural rock holds no doors/);
 refuses('a gallery round a cave is refused',{levels:[{id:'l',kind:'halls',rooms:[{id:'a',gallery:'c'}]},{id:'m',kind:'cave',rooms:[{id:'c'}]}],stairs:[['a','c']]},/dressed stone/);refuses('a secret door in bare rock is refused',level({kind:'cave',rooms:[{id:'a'},{id:'b',cut:true}],ways:[['a','b','secret']]}),/dressed stone/);refuses('a hillside before built halls is refused',{outside:{}},/cave or mine/);
 refuses('a room nobody can reach is refused',level({ways:[]}),/nobody can reach b/);refuses('an unknown trap is refused',level({ways:[['a','b','door','lava']]}),/a trap is/);refuses('two ways between the same rooms are refused',level({ways:[['a','b','door'],['b','a','iron']]}),/already joined/);
 refuses('a stair that skips a level is refused',{stairs:[['a','b']]},/next level down/);refuses('a room too small for its stairs is refused',level({rooms:[{id:'a',size:[4,4]},{id:'b'}]}),/too small for its stairs/);refuses('an unknown asset is refused',level({rooms:[{id:'a',add:{wall:[['fireplaice',1]]}},{id:'b'}]}),/no asset fireplaice/);
 {const string=n=>({title:'T',entrance:'r0',levels:[{id:'l',kind:'halls',rooms:Array.from({length:n},(_,i)=>({id:'r'+i})),ways:Array.from({length:n-1},(_,i)=>['r'+i,'r'+(i+1),'door'])}]});ok('a dungeon that is one long line is remarked on',planDungeon(string(7),'t').notes.length===1&&!planDungeon(string(4),'t').notes.length)}
 /* ---- work done by hand is safe */
 {const d=make('hand',sample);writeDungeon(d);const f=path.join(d,'rooms/guard/room.json'),was=fs.readFileSync(f,'utf8');ok('the same plan gives the same map',!writeDungeon(d).touched.length&&fs.readFileSync(f,'utf8')===was);
  const mine=was.replace('Guardroom','My room');fs.writeFileSync(f,mine);fs.writeFileSync(path.join(d,'dungeon.json'),JSON.stringify({...sample,title:'Another name'}));const r=writeDungeon(d);ok('a map changed by hand is left alone, all of it',r.touched.join()==='rooms/guard/room.json'&&fs.readFileSync(f,'utf8')===mine&&!/Another name/.test(fs.readFileSync(path.join(d,'adventure.json'),'utf8')),r.touched);
  writeDungeon(d,{force:true});ok('--force writes it anew',!fs.readFileSync(f,'utf8').includes('My room'))}
}
/* ---- it plays: its own test opens every door, finds the vault, springs the traps and goes down to the caves */
if(part!=='plan'){const b=await bake(dir,path.join(out,'old-crypt.bwb')),d=await launch(buildRuntime(path.join(out,'runtime.html')).out+'?test',{shots:out,pkg:b.out});
 try{d.check=(name,v,info)=>ok(name,v,info);await (await import(pathToFileURL(path.join(dir,'test.mjs')).href)).default(d);
  // the chasm: what lies below shows as soon as the broken hall is known, and nothing is found out by it
  await d.ev("resetAll();ALL.seen.broken=true;goTo('broken');save();0");await d.until('scene.id==="tombs"&&ready',15000);await d.sleep(1500);
  // the colour of the picture at a point of the map
  const patch=async(x,y)=>{const pic=await d.picture();return JSON.parse(await d.ev(`(async()=>{const m=new Image();m.src='data:image/jpeg;base64,${pic}';await m.decode();const c=document.createElement('canvas');c.width=m.width;c.height=m.height;const g=c.getContext('2d');g.drawImage(m,0,0);const u=(${x}-VIEWR[0])/(VIEWR[2]-VIEWR[0])*m.width,v=(${y}-VIEWR[1])/(VIEWR[3]-VIEWR[1])*m.height,d=g.getImageData(u-6,v-6,12,12).data,s=[0,0,0];for(let i=0;i<d.length;i++)if(i%4<3)s[i%4]+=d[i]/144;return JSON.stringify(s)})()`))};
  const [x,y]=JSON.parse(await d.ev("(()=>{const r=CFG.rooms.find(r=>r.id==='broken').area;return JSON.stringify([r[0]+r[2]/2,r[1]+r[3]/2])})()")),look=async on=>{await d.ev(`CFG.rooms.find(r=>r.id==='broken').overlooks=${on?"['glitter']":'[]'};BELOW.stale=true;save();0`);await d.sleep(900);return patch(x,y)};
  const [dark,open]=[await look(false),await look(true)];ok('one looks down the chasm into the cave below',open.reduce((a,b)=>a+b)>dark.reduce((a,b)=>a+b)+6,[dark,open]);
  await d.shot('chasm');ok('looking down the chasm finds nothing out',await d.ev('!ALL.seen.glitter'));
  ok('no errors',!d.errors.length,d.errors)}finally{await d.close()}}
console.log(`\nALL PASS (${n})`);process.exit(0);
