// Builds a dungeon, plays it in a real browser, saves screenshots.
//   node test.mjs <dungeon-folder>            the compiled .bwb package, played in the BWB Runtime: what the table gets
// Standalone pages, kept for older adventures and quick looks at unfinished artwork:
//   --html        writes an unbaked page into the folder, and the proof release.mjs asks for
//   --isolated    the same page, in a directory of its own
//   --baked       a compiled page, in a directory of its own
//   --all         plays the whole map even when only a part of it changed since its last passing test (see played.mjs)
// Runs the standard checks below, then <folder>/test.mjs:  export default async d => {...}
// `d` is documented in references/testing.md. Each run gets its own screenshot directory.
import path from'node:path';import fs from'node:fs';import{pathToFileURL}from'node:url';import{build,testDigest}from'./build.mjs';import{bake}from'./bake.mjs';import{launch}from'./browser.mjs';import{buildRuntime}from'./runtime.mjs';
import{testArtifacts}from'./test-artifacts.mjs';import{readZip}from'../runtime/package.mjs';import{checkLayout}from'./check-layout.mjs';import{checkIdentity}from'./identity.mjs';import{checkPlan}from'./plan.mjs';import{mustLook,checkLooked,lookSheets,lookPrints,stillSeen,keepLooks,hasPrints,offer,adopt,ASK}from'./look.mjs';import{FINISHED,markFinished}from'./map.mjs';import{playedKey,readPlayed,writePlayed,changedFloors}from'./played.mjs';
const dir=path.resolve(process.argv.slice(2).find(a=>!a.startsWith('--'))||'.'),proof=path.join(dir,'.bwb-tested'),rte=!['--html','--isolated','--baked'].some(f=>process.argv.includes(f)),baked=rte||process.argv.includes('--baked'),isolated=baked||process.argv.includes('--isolated');
const shots=testArtifacts('dungeon-'+path.basename(dir)+(rte?'-rte':baked?'-baked':''));
if(!isolated)fs.rmSync(proof,{force:true});if(rte)fs.rmSync(path.join(dir,FINISHED),{force:true});
const layout=checkLayout(dir);   // before the build: it takes a second and names every fault at once
for(const s of layout.notes)console.log('NOTE  '+s);for(const s of layout.wrong)console.log('WRONG '+s);for(const a of layout.accepted)console.log(`ACCEPTED ${a.finding}   because: ${a.why}`);
if(layout.wrong.length)console.log('Move or turn what is named. Only what is truly meant goes into layout.json with its reason: see the top of scripts/check-layout.mjs');
// only what changed since the last passing test is played again: "changed" holds those floors, null means everything.
// The suites of all.mjs, a closed map, and the maps of the skill itself are always played whole
const buildIn=file=>readZip(new Blob([fs.readFileSync(file)])).then(z=>z.json('bwb.json')).then(m=>m.adventure);
const partly=rte&&mustLook(dir)&&!process.env.BWB_SUITE&&!process.env.BWB_CLOSED&&!process.argv.includes('--all'),key=rte&&mustLook(dir)?playedKey(dir):null,was=partly?readPlayed(dir):null;
let changed=was?changedFloors(key,was):null,same=null;
if(changed&&!changed.size){   // nothing changed: when the .bwb in the folder is the one that was played, there is nothing to play
 const file=path.join(dir,JSON.parse(fs.readFileSync(path.join(dir,'adventure.json'),'utf8').replace(/^\uFEFF/,'')).id+'.bwb'),adventure=fs.existsSync(file)?await buildIn(file):null;
 if(adventure?.build===was.build&&!layout.wrong.length)same={out:file,bytes:fs.statSync(file).size,manifest:{adventure}};else changed=null;
}
if(same){
 console.log(`Nothing changed since the last passing test (${was.checks} checks), so it is not played again. --all plays it all the same`);
 if(!checkLooked(dir).length&&hasPrints(dir)){markFinished(dir,was.build);console.log(`\nALL PASS (${was.checks})`);process.exit(0)}
}else if(changed)console.log('Changed since the last passing test: '+[...changed].join(', ')+'. Only that is played again. --all plays everything');
const b=same||baked?same||await bake(dir,path.join(shots,rte?'dungeon.bwb':'dungeon.html')):build(dir,isolated?path.join(shots,'dungeon.html'):undefined);
const digest=!same&&fs.existsSync(path.join(dir,'test.mjs'))?testDigest(dir,b.hash):null;
if(!same)console.log(`Built ${b.out} (${(b.bytes/1024).toFixed(0)} KB), screenshots in ${shots}`);
const d=rte?await launch(buildRuntime(path.join(shots,'runtime.html')).out+'?test',{shots,pkg:b.out}):await launch(b.out,{shots});let crash;
if(!same)for(const s of [...checkIdentity(dir),...checkPlan(dir)])console.log('LOOK  '+s);
const secrets=async()=>{const s=await d.ev('CFG.rooms.flatMap(r=>r.secrets||[])'),t=(await d.playerText()).toLowerCase();return s.filter(x=>t.includes(x.toLowerCase()))};
// a part of the map's own test that belongs to one or more floors: played when one of them changed, always from a fresh start on the first of them
const unchanged=[];
d.on=async(floors,part)=>{
 const l=[floors].flat(),all=await d.ev('SCENES.map(s=>s.id)'),odd=l.filter(f=>!all.includes(f));if(!l.length||odd.length)throw Error('d.on: no floor '+odd.join(', ')+'. This map has '+all.join(', '));
 if(changed&&!l.some(f=>changed.has(f))){unchanged.push(l.join(' + '));return}
 await d.ev("command('resetall:yes');0");await d.ev(`goTo(SCENES.find(s=>s.id===${JSON.stringify(l[0])}).rooms[0].id);0`);
 if(!await d.until(`scene.id===${JSON.stringify(l[0])}&&ready`,60000))throw Error('The floor '+l[0]+' did not open within a minute');
 await d.rest(1500);await part();
};
const toPlay=l=>l.filter(([floor])=>!changed||changed.has(floor)).map(([,room])=>room);   // [floor, first room] pairs
if(same)await d.rest(1200);   // only the pictures are taken
else try{
 d.check('everything stands where it should (WRONG lines above)',!layout.wrong.length,layout.wrong.length+' to put right');
 await d.rest(1200);d.check('opens straight onto the map, nothing to click',await d.ev('started'));await d.shot('01-start');
 const b=await d.ev(`(()=>{const r=$('bDM').getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2,r.left,innerHeight-r.bottom,$('bDM').textContent]})()`);
 d.check('DM button at the bottom left',b[4]==='DM'&&b[2]<40&&b[3]<40,b.join());
 await d.tapScreen(b[0],b[1]);d.check('DM button opens the DM window',await d.until('!!DM&&!DM.closed',3000));await d.sleep(200);await d.ev('DM.close()');await d.sleep(300);
 d.check('nothing loaded from the internet',!d.requests.some(u=>/^(https?|wss?):/.test(u)),d.requests.join());
 const before=await d.ev('gridOn');await d.key('g');d.check('G toggles the grid',before!==await d.ev('gridOn'));await d.key('g');
 // view: wheel zoom at the pointer, left-drag pan, clicks still land on the right thing, 0 fits again
 const T=`$('stage').style.transform`,t0=await d.ev(T),AT=(x,y)=>`(()=>{if(TILES.on)return[innerWidth/2+(${x}-view.cx)*scale,innerHeight/2+(${y}-view.cy)*scale];const b=$('hit').getBoundingClientRect();return[b.left+${x}*b.width/FW,b.top+${y}*b.height/FH]})()`,o=await d.ev(`(()=>{const o=allHits().filter(o=>o.room===room)[0];return o&&[o.id,o.x,o.y]})()`);
 if(o){const at=await d.ev(AT(o[1],o[2]));await d.wheel(at[0],at[1],-400);
  const z=await d.ev('view.z');d.check('mouse wheel zooms in at the pointer',z>1.5&&await d.ev(`(()=>{const p=${AT(o[1],o[2])},a=pt({clientX:0,clientY:0}),z=pt({clientX:innerWidth,clientY:innerHeight}),edge=[a[0]<2||z[0]>FW-2,a[1]<2||z[1]>FH-2];return[${at}].every((v,i)=>Math.abs(p[i]-v)<2||edge[i])})()`),'zoom '+z);
  const hv=await d.ev(`(()=>{const p=${AT(o[1],o[2])};hit.dispatchEvent(new PointerEvent('pointermove',{clientX:p[0],clientY:p[1],bubbles:true}));return String(hoverId)})()`);
  d.check('pointer over an object finds it while zoomed',hv===String(o[0]),hv+' instead of '+o[0]);
  const c0=await d.ev('[view.cx,view.cy]');const from=JSON.parse(await d.ev(`JSON.stringify([[960,540],[760,540],[1160,540],[960,380],[960,700],[620,400]].find(([x,y])=>!find(...pt({clientX:x,clientY:y}))?.drag)||[960,540])`));   // not on something that is itself dragged
  const more=await d.ev('(()=>{const z=pt({clientX:innerWidth,clientY:innerHeight});return[z[0]<FW-2,z[1]<FH-2]})()');   // a tall map can still show its whole width: only an axis with more to show can move
  await d.viewDrag(...from,-300,-200);const c1=await d.ev('[view.cx,view.cy]');d.check('dragging with the left button moves the map',(more[0]||more[1])&&more.every((m,i)=>m?c1[i]>c0[i]:c1[i]===c0[i]),c0+' -> '+c1);
  await d.viewDrag(...from,60,40,'right');d.check('the right button never moves it',(await d.ev('[view.cx,view.cy]')).join()===c1.join());await d.key('Escape');
  await d.shot('01b-zoomed');}
 await d.key('0');d.check('0 fits the whole map again',await d.ev(T)===t0&&await d.ev('view.z')===1);
 d.check('fit-map button present',await d.ev(`!!$('bFit')`));
 d.check('fullscreen button present',await d.ev(`!!$('bFull')&&document.fullscreenEnabled!==undefined`));
 // every picture drawn while the map is played is timed: a door that opens must not hold up the table
 // The engine prepares its effects in the first quiet seconds after a map opens. A test does not wait for that, so they are prepared here first.
 // A test may load the page again: the worst time so far is kept, and the new page is timed as well
 let slowest=0,slowAt='';
 const time=()=>d.ev(`(()=>{for(const k in EFFECTS)if(k!=='liquid'&&!PX[k]&&!PRE[k])PRE[k]=progStart(fxShader(EFFECTS[k]));for(const k in PRE)if(PRE[k])gl.getProgramParameter(PRE[k].p,gl.LINK_STATUS);
  const draw=frame;window.__slowest=0;window.__slowAt='';window.__drawn={};frame=function(...a){const t=performance.now(),r=draw.apply(this,a);const ms=performance.now()-t;if(ms>__slowest){__slowest=ms;__slowAt='in '+ALL.room+', weather '+ALL.weather+', floor pictures drawn before it: '+(__drawn[scene.id]||0)}__drawn[scene.id]=(__drawn[scene.id]||0)+1;return r}})()`);
 const readTime=async()=>{const ms=await d.ev('window.__slowest??-1');if(ms>slowest){slowest=Math.round(ms);slowAt=await d.ev('window.__slowAt')}return ms>=0};
 const again={reload:d.reload,open:d.open,restartBrowser:d.restartBrowser};
 for(const k in again)if(again[k])d[k]=async(...a)=>{await readTime();const r=await again[k].apply(d,a);await time();return r};
 await time();
 const custom=path.join(dir,'test.mjs');
 if(fs.existsSync(custom))await(await import(pathToFileURL(custom).href)).default(d);else d.check('dungeon has its own test.mjs',false,'write one: solution, wrong answers, reset, overrides');
 const timed=await readTime();Object.assign(d,again);   // now: the checks below load the page again
 // standard checks that must hold whatever the dungeon does
 if(!await d.ev('!!DM&&!DM.closed'))d.check('Shift+D opens the DM window',await d.openDM());else d.check('Shift+D opens the DM window',true);
 // the environment controls belong to the framework: every dungeon, every floor, whatever the author wrote
 const env=`(()=>{const q=s=>document.querySelector(s),seen=e=>!!e&&!e.hidden&&e.getClientRects().length>0,head=q('header'),tab=q('#tab-environment');if(!seen(tab))return'Environment tab is hidden';
  if(!seen(head.querySelector('#torch')))return'no flame slider in the header';if(!seen(head.querySelector('[data-c^="daynight:"]')))return'no Day / Night in the header';
  const was=q('.bwb-tab[aria-selected="true"]');tab.click();const w=[...document.querySelectorAll('#panel-environment [data-c^="weather:"]')].filter(seen).map(b=>b.ariaLabel).join();was.click();return w==='Clear,Rain,Snow,Thunderstorm'?'':'weather choices: '+w})()`;
 {const here=await d.ev('room.id'),go=async id=>{const q=JSON.stringify(id);await d.ev(`goTo(${q})`);if(!await d.until(`scene.id===sceneOf(${q}).id`,60000))throw Error('The floor of '+id+' did not open within a minute')};
  for(const id of toPlay(await d.ev('SCENES.map(s=>[s.id,s.rooms[0].id])'))){
   await go(id);await d.ev('drawDM()');
   const miss=await d.dmEv(env);d.check('Flame slider, Day / Night and the four weathers are in the DM window ('+await d.ev('scene.id')+')',!miss,miss)}
  await go(here)}
 // DM controls reach the player screen in the same moment, with no delay or reload
 // the camera: the stage's transform on a standard floor, the view itself on a tiled one
 const now=b=>`(()=>{const c=()=>opener.eval('JSON.stringify([view.z,view.cx,view.cy,$("stage").style.transform])'),a=c();document.querySelector('[data-c="${b}"]').click();return a!==c()})()`;
 {const cut=await d.dmEv(`(()=>{const p=document.querySelector('#panel-interactions');if(!p)return'no Interactions panel';const was=p.hidden,style=p.style.display;p.hidden=false;p.style.display='block';const l=[...p.querySelectorAll('.bwb-obj-row')].filter(r=>r.offsetParent&&(r.scrollWidth>r.clientWidth+1||r.getBoundingClientRect().right>p.getBoundingClientRect().right+1)).map(r=>r.textContent.slice(0,60));p.hidden=was;p.style.display=style;return l.join(' | ')})()`);d.check('no Interactions row runs out of its column',!cut,cut)}
 await d.ev('zoomAt(2)');d.check('DM fit changes the player screen at once',await d.dmEv(now('fit'))&&await d.ev('view.z')===1);
 d.check('DM grid toggles the player grid at once',await d.dmEv(`(()=>{const g=opener.eval('gridOn');document.querySelector('[data-c="grid"]').click();return g!==opener.eval('gridOn')})()`));
 await d.dm('grid');
 d.check('DM window has no zoom, pan or screen-size controls',!await d.dmEv(`!!document.querySelector('[data-c="zoomin"],[data-c^="pan:"],[data-c="inch"],#inch')`));
 const x=await d.dmText();d.check('DM window shows every secret for this room',(await d.ev('room.secrets||[]')).every(s=>x.toLowerCase().includes(s.toLowerCase())),'secrets missing from DM screen: '+await d.ev('room.id')+' '+x.slice(0,300));
 const all0=await d.ev('JSON.stringify(ALL)');await d.dm('resetall');
 d.check('Reset Dungeon asks first, and changes nothing until Yes',!!(await d.dmEv(`document.querySelector('[data-c="resetall:yes"]')`))&&(await d.ev('JSON.stringify(ALL)'))===all0);
 await d.dm('resetall:no');d.check('Cancel keeps everything as it was',!(await d.dmEv(`document.querySelector('[data-c="resetall:yes"]')`))&&(await d.ev('JSON.stringify(ALL)'))===all0);
 if(await d.ev('CFG.rooms.length===1'))d.check('one room: Map overview is available without room or floor navigation',await d.dmEv(`!!document.querySelector('[data-c="overview"]')&&!document.querySelector('[data-c^="floor:"],[data-c^="room:"],[data-c="resetfloor"]')`));
 await d.dm(await d.dmEv(`!!document.querySelector('[data-c="resetfloor"]')`)?'resetfloor':'reset');d.check('reset restores the starting state',await d.ev('JSON.stringify(S)===JSON.stringify(room.state())'));
 const leak=await secrets();d.check('no DM secrets in player text',!leak.length,leak.join(' | '));
 await d.ev('S.__probe=1,save()');await d.reload();d.check('state survives a refresh',(await d.state()).__probe===1);await d.ev('resetRoom()');
 // static-first: once its mechanisms settle, every floor paints at most at the decorative rate and reuses its lit floor
 const floors=toPlay(await d.ev('SCENES.map(s=>[s.id,s.rooms[0].id])')),home=await d.ev('room.id');
 for(const id of floors){
  await d.ev(`goTo(${JSON.stringify(id)})`);
  if(baked)await d.ev(`new Promise(r=>{const want=sceneOf(${JSON.stringify(id)}).id;(function f(){scene.id===want?r():setTimeout(f,25)})()})`);
  const{paints,shading,legacy,moving}=await d.idle();
  const at=floors.length>1?' ('+await d.ev('scene.id')+')':'';
  d.check('every room that moves declares animating()'+at,!legacy.length,'no animating(): '+legacy.join());
  d.timed('settled scene is not rendered continuously'+at,!moving.length&&paints<=36,paints+' paints in 1 s'+(moving.length?', still animating: '+moving.join():''));
  d.timed('settled scene does not shade its whole floor again'+at,shading===0,shading+' full-floor material passes in 1 s');
 }
 await d.ev(`goTo(${JSON.stringify(home)})`);
 if(baked){
  const ps=await d.ev('PREPARED_STATE');
  d.check('baked runtime never invoked static procedural painters',ps.enabled&&ps.hits>0&&ps.paintCalls===0&&ps.spritePaintCalls===0&&ps.tilePaintCalls===0&&!ps.missing?.length&&!ps.errors?.length&&!ps.fallbacks.length&&!d.errors.some(e=>e.includes('BWB prepared artwork fallback for ')),JSON.stringify(ps));
 }
 const fps=await d.ev(`new Promise(r=>{let n=0,t=performance.now();(function f(){n++;performance.now()-t>2000?r(Math.round(n/2)):requestAnimationFrame(f)})()})`),gpu=await d.ev(`(()=>{const e=gl.getExtension('WEBGL_debug_renderer_info');return e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):'?'})()`);
 console.log(`INFO  ${fps} fps on ${gpu}`);if(!/swiftshader|llvmpipe|basic render/i.test(gpu)){d.timed('at least 40 fps',fps>=40,fps+' fps');d.timed('nothing holds the picture up while the map is played',timed&&slowest<=250,timed?'one picture took '+slowest+' ms':'the page loaded again and was not timed: use d.reload()')}
 console.log(`INFO  slowest picture ${slowest} ms ${slowAt}`);
}catch(e){crash=e;console.log('CRASH '+(e.stack||e))}
// what the user opens is the .bwb in the folder; the package just tested says whether it is the same map
const stale=(()=>{if(!rte||!mustLook(dir))return'';const f=path.join(dir,b.manifest.adventure.id+'.bwb'),sum=file=>buildIn(file).then(a=>a.build);return fs.existsSync(f)?sum(f).then(v=>v===b.manifest.adventure.build?'':path.basename(f)+' is an older build than the map just tested'):path.basename(f)+' does not exist yet'})();
{const s=await stale;if(rte&&mustLook(dir))d.check('the .bwb in the folder is this map',!s,s+(process.env.BWB_CLOSED?': run node scripts/map.mjs update '+path.relative(process.cwd(),process.env.BWB_CLOSED).replace(/\\/g,'/'):': run node scripts/build.mjs '+path.relative(process.cwd(),dir).replace(/\\/g,'/')+' and test again'))}
if(unchanged.length)console.log('SAME  not played again: '+unchanged.join(', '));
d.check('no console errors or warnings',!d.errors.length,d.errors.join('\n'));
// the last step is a pair of eyes: see look.mjs. In all.mjs it is only mentioned
let unseen=[],sheets=[],parts=new Map();if(rte&&mustLook(dir)&&!crash&&!d.failed){unseen=checkLooked(dir);
 // rooms that still look the same keep their look; only the others come on the sheets. The pictures are taken in a fresh start, whatever the map's own test left behind
 if(!process.env.BWB_SUITE&&(unseen.length||!process.env.BWB_CLOSED&&!hasPrints(dir)))try{
  const p=await launch(buildRuntime(path.join(shots,'runtime.html')).out+'?test',{shots,pkg:b.out});let now;try{await p.rest(1200);now=await lookPrints(p,process.argv.includes('--all')||!unseen.length?new Set():stillSeen(dir))}finally{await p.close()}
  if(unseen.length){const r=keepLooks(dir,now),kept=r.kept;parts=r.parts;unseen=checkLooked(dir);if(kept)console.log(`${kept} rooms look as they did when they were last looked at`)}else adopt(dir,now);
  if(unseen.length){offer(dir,now);sheets=await lookSheets(d,dir,shots,new Map(unseen.map(s=>s.slice(0,s.indexOf(':'))).map(id=>[id,parts.get(id)||null])))}
 }catch(e){crash=e;console.log('CRASH '+(e.stack||e))}}
await d.close();
if(!isolated&&!d.failed&&!crash&&digest)fs.writeFileSync(proof,digest+'\n');
// before markFinished, which also counts this file. After a partial test the record is whole again: the other floors are those that passed before
if(key&&!process.env.BWB_SUITE&&!process.env.BWB_CLOSED&&!d.failed&&!crash&&!same)writePlayed(dir,key,b.manifest.adventure.build,changed?was.checks:d.results.length);
if(rte&&mustLook(dir)&&!d.failed&&!crash&&!unseen.length&&!await stale)markFinished(dir,b.manifest.adventure.build);   // map.mjs close asks for it
console.log(crash?`\nCRASHED after ${d.results.length} checks (${d.failed} failed); the remaining checks did not run`:d.failed?`\n${d.failed} FAILED`:unseen.length&&!process.env.BWB_SUITE?`\nNOT FINISHED: ${same?was.checks:d.results.length} checks pass, but nobody has looked at the map as it is now\n`+unseen.map(s=>'LOOK  '+s).join('\n')+'\n'+sheets.map(f=>'SHEET '+f).join('\n')+'\n'+ASK:`\nALL PASS (${same?was.checks:d.results.length}${changed&&!same?', only what changed':''})`+(unseen.length?', not looked at since its last change':''));console.log('Screenshots in '+shots+'; judge them against references/visual-quality.md');process.exit(d.failed||crash||unseen.length&&!process.env.BWB_SUITE?1:0);
