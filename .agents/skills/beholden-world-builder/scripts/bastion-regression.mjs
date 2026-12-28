// bastion.mjs: the book's rooms at the book's sizes, right way up in every direction, and a room put into an existing map can be played.
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {ROOMS,SQUARES,addRoom,furnishRoom,showRooms,wallsRound} from './bastion.mjs';import {findLayout} from './check-layout.mjs';import {bake} from './bake.mjs';import {launch} from './browser.mjs';import {buildRuntime} from './runtime.mjs';import {testArtifacts} from './test-artifacts.mjs';
const out=testArtifacts('bastion');let n=0;const ok=(name,v,info='')=>{n++;assert.ok(v,name+(info?': '+(typeof info==='string'?info:JSON.stringify(info)):''));console.log('PASS  '+name)};
/* ---- the book. facility: [level, sizes]; the first six come in every size, the others in one, and some can be enlarged */
const ALL='cramped roomy vast',BOOK={bedroom:[0,ALL],courtyard:[0,ALL],'dining-room':[0,ALL],kitchen:[0,ALL],parlor:[0,ALL],storage:[0,ALL],
 'arcane-study':[5,'roomy'],armory:[5,'roomy'],barrack:[5,'roomy vast'],garden:[5,'roomy vast'],library:[5,'roomy'],sanctuary:[5,'roomy'],smithy:[5,'roomy'],storehouse:[5,'roomy'],workshop:[5,'roomy vast'],
 'gaming-hall':[9,'vast'],greenhouse:[9,'roomy'],laboratory:[9,'roomy'],sacristy:[9,'roomy'],scriptorium:[9,'roomy'],stable:[9,'roomy vast'],'teleportation-circle':[9,'roomy'],theater:[9,'vast'],'training-area':[9,'vast'],'trophy-room':[9,'roomy'],
 archive:[13,'roomy vast'],'meditation-chamber':[13,'cramped'],menagerie:[13,'vast'],observatory:[13,'roomy'],pub:[13,'roomy vast'],reliquary:[13,'cramped'],demiplane:[17,'vast'],guildhall:[17,'vast'],sanctum:[17,'roomy'],'war-room':[17,'vast']};
const of=r=>r.facility||r.key,wrong=[...Object.entries(BOOK).filter(([k])=>!ROOMS.some(r=>of(r)===k)).map(([k])=>k+' is missing'),...ROOMS.filter(r=>BOOK[of(r)]?.join()!==[r.level,Object.keys(r.sizes).join(' ')].join()).map(r=>r.key)];
ok('every room of the book is there, at its level and in its sizes',!wrong.length,wrong);
ok('a garden comes in its four kinds',ROOMS.filter(r=>r.facility==='garden').length===4);
{const small=ROOMS.flatMap(r=>Object.entries(r.sizes).filter(([k,s])=>{const[w,h]=s.size||SQUARES[k],[a,b]=SQUARES[k];return w*h<a*b||w*h>a*b*1.2}).map(([k])=>r.key+' '+k));ok('no room is smaller than the book says, nor much larger',!small.length,small)}
{const beds=k=>2*ROOMS.find(r=>r.key==='barrack').sizes[k].put.filter(p=>p[0]==='bunkBed').length,stalls=k=>ROOMS.find(r=>r.key==='stable').sizes[k].put.filter(p=>p[0]==='horseStall').length;
 ok('a barrack sleeps 12, enlarged 25; a stable takes 3 animals, enlarged 6',beds('roomy')>=12&&beds('vast')>=25&&stalls('roomy')===3&&stalls('vast')===6)}
/* ---- every room, turned and enlarged, passes the layout check */
for(const[name,o]of[['as drawn',{}],['a quarter turned',{turn:1}],['half turned',{turn:2}],['three quarters turned',{turn:3}],['half a square larger',{more:30}],['a square larger and turned',{more:60,turn:1}]]){const d=path.join(out,name.replace(/ /g,'-'));showRooms(d,o);const l=findLayout(d);ok('all rooms stand right '+name,!l.length,l.slice(0,5))}
{const d=path.join(out,'as-drawn/rooms/menagerie/room.json'),was=fs.readFileSync(d,'utf8');fs.writeFileSync(d,was.replaceAll('"medium"','"large"'));ok('a piece whose size is a word is measured, too',findLayout(path.join(out,'as-drawn')).some(l=>/cage/i.test(l)))}
/* ---- what cannot be is said */
const refuses=(name,f,re)=>{let m='';try{f()}catch(e){m=e.message}ok(name,re.test(m),m||'nothing was refused')};
refuses('an unknown room is refused',()=>furnishRoom('cinema','roomy',0,0),/no room called cinema/);refuses('a size the book does not have is refused',()=>furnishRoom('library','vast',0,0),/as roomy, not vast/);refuses('too small a floor is refused',()=>furnishRoom('library','roomy',0,0,{w:200}),/needs 240 x 240/);
/* ---- into a map that is there already */
const map=path.join(out,'hall');fs.cpSync(fileURLToPath(new URL('./fixtures/declared-hall',import.meta.url)),map,{recursive:true});
const files=()=>Object.fromEntries(fs.readdirSync(path.join(map,'rooms'),{recursive:true}).filter(f=>f.endsWith('.json')).map(f=>[f,fs.readFileSync(path.join(map,'rooms',f),'utf8')])),before=files();
const made=addRoom(map,'library','roomy',900,420,{turn:2}),after=files();
ok('the yard that reaches under it is named, with what is left of it',made.reaches.map(r=>r.id).join()==='yard'&&made.reaches[0].shape.length===4,made.reaches);
ok('a new room leaves the others as they were',Object.entries(before).every(([f,s])=>after[f]===s)&&Object.keys(after).length===Object.keys(before).length+1);
refuses('the same room twice is refused',()=>addRoom(map,'library','roomy',900,40),/already has a room library.*--id/);
refuses('a place without numbers is refused',()=>addRoom(map,'pub','roomy',NaN,40),/Say where/);
{const all=fs.readdirSync(map,{recursive:true}).map(f=>path.join(map,f)),file=name=>all.find(f=>path.basename(f)===name),cfg=JSON.parse(fs.readFileSync(path.join(map,'adventure.json'),'utf8'));
 for(const r of made.reaches){const f=path.join(map,'rooms',r.id,'room.json');fs.writeFileSync(f,JSON.stringify({...JSON.parse(fs.readFileSync(f,'utf8')),shape:r.shape}))}
 fs.appendFileSync(file('ground.js'),'\n'+made.ground.join('\n'));fs.appendFileSync(file('walls.js'),`\npartitions(L,${JSON.stringify(wallsRound(made.room.area,made.door,16))});`);
 const f=cfg.floors[0];f.fog=true;f.art.find(a=>a.id==='walls').bounds=[0,0,1200,720];f.sky.indoors.push([884,404,272,272]);fs.writeFileSync(path.join(map,'adventure.json'),JSON.stringify(cfg));
 const l=findLayout(map).filter(l=>/library/i.test(l));ok('it stands right in that map',!l.length,l);
 const b=await bake(map,path.join(out,'hall.bwb')),d=await launch(buildRuntime(path.join(out,'runtime.html')).out+'?test',{shots:out,pkg:b.out});
 try{const seen=()=>d.ev("!!ALL.seen['library']");ok('and is hidden at first',!await seen());await d.tap('library-door');await d.rest(1200);ok('until its door is opened',await seen());await d.shot('library');ok('no errors',!d.errors.length,d.errors)}finally{await d.close()}}
console.log(`\nALL PASS (${n})`);process.exit(0);
