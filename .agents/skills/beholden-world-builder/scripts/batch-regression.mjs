// Many objects on a floor: what lies outside the picture is skipped, the rest goes to the graphics card in batches (engine/batch.js).
// Neither may be seen. Every view is drawn the plain way and the quick way at the same moment, and the two pictures are compared. Chrome and Firefox.
import path from'node:path';import{fileURLToPath}from'node:url';
import{bake}from'./bake.mjs';import{launch}from'./browser.mjs';import{launchFirefox,hasFirefox}from'./firefox.mjs';import{buildRuntime}from'./runtime.mjs';import{testArtifacts}from'./test-artifacts.mjs';
const out=testArtifacts('batch'),{out:pkg}=await bake(fileURLToPath(new URL('./fixtures/destructible-tavern',import.meta.url)),path.join(out,'map.bwb'),{quiet:true,cacheAs:'batch'});
let n=0,bad=0;
// in the page. compare(): the same moment drawn with everything one by one, and as at the table
const TOOLS=`window.T={off:offPicture,from:BATCH.from,
 wait:ms=>new Promise(r=>setTimeout(r,ms)),
 plain(on){offPicture=on?()=>false:T.off;BATCH.from=on?Infinity:T.from},
 // every list of objects repeated until the floor holds as many as a city, turned and moved a little
 crowd(times){for(const r of scene.rooms)for(const k of['furniture','overhead','canopy']){const list=r.layers?.[k];if(!list)continue;const get=typeof list==='function'?list:()=>list,v=(o,a)=>typeof o[a]==='function'?o[a]():o[a]||0;
  r.layers[k]=()=>{const l=get();return Array.from({length:times},(_,i)=>i?l.map(o=>({...o,x:(v(o,'x')+i*173)%FW,y:(v(o,'y')+i*97)%FH,rot:v(o,'rot')+i*.37})):l).flat()}}},
 pixels(){const w=gl.canvas.width,h=gl.canvas.height,p=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p);return p},
 differ(a,b){let most=0,many=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d>most)most=d;if(d>4)many++}return{most,many}},
 settle(){for(let i=0;i<40;i++)frame(9e6,true)},
 compare(){T.plain(true);frame(9e6,true);frame(9e6,true);const a=T.pixels(),one=BATCH.seen;T.plain(false);T.settle();BATCH.calls=BATCH.batched=0;frame(9e6,true);const b=T.pixels(),r={...T.differ(a,b),one,seen:BATCH.seen,calls:BATCH.calls,batched:BATCH.batched};return r},
 look(z,x,y){Object.assign(view,{z,cx:x,cy:y});viewChanged()}};0`;
async function play(who,start){
 const ok=(name,v,info)=>{n++;if(v!==true)bad++;console.log((v===true?'PASS  ':'FAIL  ')+who+': '+name+(v===true?'':'   '+JSON.stringify(info??v)))},d=await start(),ask=async e=>JSON.parse(await d.ev(`JSON.stringify(${e})`));
 const same=r=>r.most<=8&&r.many<200;   // a pixel on the edge of a turned picture may fall the other way
 try{
  await d.ev(TOOLS);await d.ev(`for(const r of scene.rooms)ALL.seen[r.id]=true;T.look(1,FW/2,FH/2);0`);await d.sleep(800);
  ok('a small map never compiles the program',await d.ev('!BATCH.started||BATCH.inView>=BATCH.from'));
  // an object out of the picture is not even described (among in engine/env.js). One that has changed always is, so that its picture is there in time
  const cut=await ask(`(()=>{T.look(zoomMax(),FW*.3,FH*.4);frame(9e6,true);const all=layerItems,box=[CAM[0],CAM[1],CAM[0]+2/CAM[2],CAM[1]+2/CAM[3]],count=of=>scene.rooms.reduce((n,r)=>n+inRoom(r,()=>all(r,'furniture',of).length),0);
   frame(9e6,true);const a=T.pixels();layerItems=(r,k)=>all(r,k);frame(9e6,true);frame(9e6,true);const b=T.pixels();layerItems=all;
   const list=(r,of)=>inRoom(r,()=>all(r,'furniture',of)),[r,far]=scene.rooms.map(r=>{const shown=new Set(list(r,box).map(o=>o.id));return[r,list(r).find(o=>!shown.has(o.id))]}).find(p=>p[1])||[],env=ALL.rooms[r?.id]?.env.o,id=far?.id.slice(4),has=()=>list(r,box).some(o=>o.id===far.id);
   const before=far&&has();let after=null,refilled=null;if(far){const was=env[id];env[id]={...was,s:'scorched'};after=has();delete env[id];has();refilled=env[id]?.s;env[id]=was}
   return{...T.differ(a,b),some:count(box),every:count(),far:!!far,before,after,refilled}})()`);
  ok('objects out of sight are left out early, and nothing is missing',cut.most===0&&cut.some<cut.every,cut);
  ok('a changed object is never left out, and a missing state is filled in',cut.far&&!cut.before&&cut.after&&cut.refilled==='intact',cut);await d.ev('T.look(1,FW/2,FH/2);0');
  await d.ev('T.crowd(Math.ceil(400/Math.max(1,BATCH.seen)));openingBatch();requestFrame();0');   // as when a floor is entered
  for(const t=Date.now();!await d.ev('!!BATCH.program')&&Date.now()-t<15000;)await d.sleep(200);
  ok('a crowd of objects does',await d.ev('!!BATCH.program'));await d.sleep(1200);
  const whole=await ask('T.compare()');ok('the whole floor looks the same',same(whole),whole);
  ok('most of it in batches',whole.seen>=200&&whole.batched>whole.seen*.5&&whole.calls<whole.batched/3,whole);
  ok('the sheets take no more than they need',await d.ev('BATCH.sheets.length<=BATCH.limit&&BATCH.sheets.every(s=>s.slots.length)'));
  await d.ev('T.from=BATCH.from=20;T.look(zoomMax(),FW*.3,FH*.4);0');await d.sleep(900);
  const close=await ask('T.compare()');ok('a close view looks the same',same(close),close);ok('without what is out of sight',close.seen<close.one*.6,close);
  for(const weather of['rain','snow']){await d.ev(`ALL.weather='${weather}';ALL.night=${weather==='snow'};requestFrame();0`);await d.sleep(900);const r=await ask('T.compare()');ok('in '+weather+' too',same(r),r)}
  // the DM's picture shows the whole floor through a camera of its own, however close the table looks
  const dm=await ask(`(()=>{const v=[0,0,FW,FH],shot=p=>{T.plain(p);SCENE_ART.drawSeq++;const c=overviewPixels(960,Math.round(960*FH/FW),9e3,v);return c.getContext('2d').getImageData(0,0,c.width,c.height).data.slice()};frame(9e6,true);const a=shot(true);shot(false);return T.differ(a,shot(false))})()`);
  ok("nothing is missing in the DM's picture",same(dm),dm);
  // sheets far too small for this floor: they fill up, are begun anew, and what has no place is drawn by itself
  const full=await ask(`(()=>{const was=[BATCH.size,BATCH.limit];resetSheets();BATCH.size=512;BATCH.limit=1;T.look(1,FW/2,FH/2);const a=T.compare();BATCH.resetAt=-1e9;SCENE_ART.drawSeq+=9;const b=T.compare();a.sheets=BATCH.sheets.length;resetSheets();[BATCH.size,BATCH.limit]=was;return[a,b]})()`);
  ok('full sheets change nothing',full.every(same)&&full[0].sheets===1&&full[0].batched<full[0].seen,full);
  ok('entering a floor gives the sheets back',await d.ev('(()=>{const had=BATCH.sheets.length;loadRoom(scene.rooms[0].id);return had>0&&BATCH.sheets.length===0})()'));
  ok('the graphics card reports no error',await d.ev('gl.getError()')===0);ok('no errors',!d.errors.length||d.errors);
 }catch(e){ok('played to the end',String(e.stack||e))}finally{await d.close()}
}
const page=name=>buildRuntime(path.join(out,name+'.html')).out+'?test';
await Promise.all([play('Chrome',()=>launch(page('chrome'),{shots:out,pkg})),hasFirefox()?play('Firefox',()=>launchFirefox(page('firefox'),{pkg})):console.log('INFO  Firefox is not installed: only Chrome was played')]);
console.log(bad?`\n${bad} FAILED`:`\nALL PASS (${n})`);process.exit(bad?1:0);
