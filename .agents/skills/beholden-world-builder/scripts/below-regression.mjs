// A floor with another below it (engine/below.js), played on a tavern with a gallery round its common room.
// Proves that the lower floor shows live where the upper one is open and nowhere else, that fog, clicks and the DM's menu
// follow what can be seen, and that nothing is painted again while nothing changes. Run by all.mjs.
import fs from'node:fs';import os from'node:os';import path from'node:path';import{fileURLToPath}from'node:url';
import{bake}from'./bake.mjs';import{buildRuntime}from'./runtime.mjs';import{launch}from'./browser.mjs';
const D=path.dirname(fileURLToPath(import.meta.url)),out=fs.mkdtempSync(path.join(os.tmpdir(),'bwb-build-below-'));let bad=0;
const ok=(n,v,i='')=>{if(!v)bad++;console.log((v?'PASS  ':'FAIL  ')+n+(v?'':'   '+JSON.stringify(i)))};
const src=path.join(out,'map');fs.cpSync(path.join(D,'fixtures/gallery-tavern'),src,{recursive:true});
const b=await bake(src,path.join(out,'tavern.bwb')),p=await launch(buildRuntime(path.join(out,'runtime.html')).out+'?test',{shots:out,pkg:b.out});
const j=async e=>JSON.parse(await p.ev(`JSON.stringify(${e})??'null'`)),look=(x,y,squares)=>p.ev(`view.z=innerWidth/60/${squares}/Math.min(innerWidth/FW,innerHeight/FH);view.cx=${x};view.cy=${y};viewChanged();0`);
const tap=async(x,y)=>{const q=await j(`[innerWidth/2+(${x}-view.cx)*scale,innerHeight/2+(${y}-view.cy)*scale]`);await p.tapScreen(...q);await p.sleep(300)};
const at=(x,y)=>j(`(()=>{const o=find(${x},${y});return o?o.id:null})()`),below=e=>j(`onBelow(()=>${e})`);
/* the mean colour of a small patch of the player's map */
const patch=async(x,y)=>{const pic=await p.picture();return JSON.parse(await p.ev(`(async()=>{const m=new Image();m.src='data:image/jpeg;base64,${pic}';await m.decode();const c=document.createElement('canvas');c.width=m.width;c.height=m.height;const g=c.getContext('2d');g.drawImage(m,0,0);const u=(${x}-VIEWR[0])/(VIEWR[2]-VIEWR[0])*m.width,v=(${y}-VIEWR[1])/(VIEWR[3]-VIEWR[1])*m.height,d=g.getImageData(u-6,v-6,12,12).data,s=[0,0,0];for(let i=0;i<d.length;i++)if(i%4<3)s[i%4]+=d[i]/144;return JSON.stringify(s)})()`))};
const light=c=>c[0]+c[1]+c[2],shown=()=>p.until('!!BELOW.sc&&!BELOW.stale',15000);
try{
 await p.rest(1200);ok('on the lowest floor nothing lies below',await j('BELOW.sc')===null);
 await look(720,600,20);await p.sleep(200);const view=await j('[view.z,view.cx,view.cy]');
 /* nobody has been in the common room: from the gallery it stays dark */
 await p.ev("goTo('gallery');0");await p.until('scene.id==="upper"&&ready',15000);await p.until('!!BELOW.sc',15000);await p.sleep(1500);
 ok('the view stays where it was on the way up',JSON.stringify(await j('[view.z,view.cx,view.cy]'))===JSON.stringify(view),await j('[view.z,view.cx,view.cy]'));
 ok('the runtime knows where the floor is open',await j('[openAt(720,700),openAt(720,500),openAt(240,700)]').then(v=>v.join()==='true,false,false'));
 const unseen=await patch(590,700);ok('a room nobody has entered stays dark from above',light(unseen)<60,unseen);
 ok('and nothing in it can be clicked',await at(430,640)===null&&await at(720,861)===null,[await at(430,640),await at(720,861)]);
 ok('looking down finds nothing out',await j('!ALL.seen.common&&!ALL.seen.backRoom'));
 /* entered */
 await p.ev('ALL.seen.common=true;save();0');await shown();await p.sleep(1200);await p.shot('entered');
 const seen=await patch(590,700);ok('once entered, its floor shows between the railings',light(seen)>light(unseen)+40,[unseen,seen]);
 ok('the gallery itself hides what is under it',await at(1190,250)===null);
 ok('the closed back room stays dark, and its chest unavailable',light(await patch(990,740))<60&&await at(1030,700)===null,await patch(990,740));
 await tap(879,750);await p.until('ALL.seen.backRoom===true',5000).catch(()=>{});await p.sleep(1200);
 ok('its door opens with a click from above',await j('!!ALL.seen.backRoom'));
 ok('the players stay on the gallery',await j('[scene.id,ALL.room]').then(v=>v.join()==='upper,gallery'));
 ok('and the room behind it shows',light(await patch(990,740))>75,await patch(990,740));await p.shot('door');
 /* the DM's menu on a piece down there */
 await p.openDM();ok('the DM finds a table on the lower floor',await j('(()=>{const f=throughOpening(430,640,()=>dmFindObjectAt(430,640));return!!f})()'));
 ok('a right click on the map from above opens its menu',await p.ev("dmOpenWorldContextMenu(document,430,640,400,400);[...document.querySelectorAll('body *')].some(e=>/Round table/.test(e.textContent)&&e.offsetParent)"));await p.ev("dmCloseContextMenu?.(document);0").catch(()=>{});
 /* fires and the night are those of the lower floor */
 const lamp=await below("LPa.length"),lit=await patch(690,700);await p.ev("command('common>lamp:tableLamp');0");await p.sleep(900);const out_=await patch(690,700);ok('a candle put out down there goes dark up here',light(out_)<light(lit)-8,[lamp,lit,out_]);
 await p.ev("command('common>lamp:tableLamp');0");await p.sleep(900);
 /* nothing is painted again at rest */
 await p.sleep(1500);const n=await j('BELOW.painted');await p.sleep(1500);ok('at rest the lower floor is not painted again',await j('BELOW.painted')===n,[n,await j('BELOW.painted')]);
 await look(760,600,18);await p.sleep(500);ok('a moved view paints it again',await j('BELOW.painted')>n);
 /* the stored picture is open where the art is, in every way it can be packed */
 ok('no floor is drawn into the opening',await j('(()=>{let n=0;for(let y=590;y<830;y+=10)for(let x=330;x<1050;x+=10)if(!openAt(x,y))n++;return n})()')===0);
 await p.ev("ALL.weather='snow';save();0");await p.sleep(800);ok('indoors it does not snow into the opening',light(await patch(590,700))<430);await p.ev("ALL.weather='clear';save();0");
 /* an open walk high up overlooks the open ground below, though nobody has been there; closed rooms stay dark */
 await p.ev("window.kept=SCENES.map(s=>s.cfg.sky.indoors);ALL.seen.common=false;ALL.seen.backRoom=false;save();0");await p.sleep(900);const roofed=await patch(590,700);
 await p.ev("for(const s of SCENES)s.cfg.sky.indoors=s.id==='ground'?s.rooms.filter(r=>r.id==='backRoom').flatMap(shapeOf):[];for(const r of CFG.rooms)OUTDOORS.delete(r);SKY.asked=null;onBelow(()=>{SKY.asked=null});BELOW.stale=true;save();0");await p.sleep(1200);const open=await patch(590,700);await p.shot('overlooked');
 ok('open ground below is in sight from an open walk',light(open)>light(roofed)+40,[roofed,open]);
 ok('and can be used from there',await at(879,750)!==null);
 ok('but is not found out by looking, and rooms stay dark',await j('!ALL.seen.common&&!ALL.seen.backRoom')&&await at(1030,700)===null);
 await p.ev("SCENES.forEach((s,i)=>s.cfg.sky.indoors=kept[i]);for(const r of CFG.rooms)OUTDOORS.delete(r);SKY.asked=null;onBelow(()=>{SKY.asked=null});ALL.seen.common=true;ALL.seen.backRoom=true;save();0");await p.sleep(600);
 /* down again: the same room, as it was left */
 await p.ev("goTo('common');0");await p.until('scene.id==="ground"&&ready',15000);await p.sleep(800);
 ok('downstairs the back room is open, and nothing lies below',await j('!!ALL.seen.backRoom&&BELOW.sc===null&&BELOW.tex===null'));
 /* up and down again: every floor keeps its pictures while another lies below it */
 for(const[room,floor]of[['gallery','upper'],['common','ground'],['gallery','upper']]){await p.ev(`goTo('${room}');0`);await p.until(`scene.id==="${floor}"&&ready`,15000);await p.sleep(700)}
 ok('up and down again, both floors are still held',await j("!!BELOW.sc&&['ground','upper'].every(id=>!!SCENE_ART.entries.get(id)?.map)"));
 ok('the graphics card reports no error',await j('gl.getError()')===0);ok('no errors',!p.errors.length,p.errors);
}finally{await p.close()}
if(process.argv.includes('--keep'))console.log(out);else fs.rmSync(out,{recursive:true,force:true});
console.log(bad?bad+' FAILED':'ALL PASS');process.exit(bad?1:0);
