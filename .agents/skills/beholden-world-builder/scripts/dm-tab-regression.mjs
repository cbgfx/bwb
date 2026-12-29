// The DM screen as people get it: a tab in the same window as the map, so that one of the two is always behind the other and not drawn by the browser.
// Played in Chrome and Firefox at the same time, because the two disagree on which tab a page may bring to the front.
import path from'node:path';import{fileURLToPath}from'node:url';
import{bake}from'./bake.mjs';import{launch}from'./browser.mjs';import{launchFirefox,hasFirefox}from'./firefox.mjs';import{buildRuntime}from'./runtime.mjs';import{testArtifacts}from'./test-artifacts.mjs';
const out=testArtifacts('dm-tab'),{out:pkg}=await bake(fileURLToPath(new URL('./fixtures/lantern-gatehouse',import.meta.url)),path.join(out,'map.bwb'),{quiet:true,cacheAs:'dm-tab'});
let n=0,bad=0;
async function play(who,start,button){
 const ok=(name,v)=>{n++;if(v!==true)bad++;console.log((v===true?'PASS  ':'FAIL  ')+who+': '+name+(v===true?'':'   '+JSON.stringify(v)))},d=await start();
 const until=async(e,max=6000)=>{for(const t=Date.now();;){if(await d.ev(e))return true;if(Date.now()-t>max)return'never: '+e;await d.sleep(60)}};
 const DM_FRONT='document.hidden&&!!DM&&!DM.closed&&!DM.document.hidden',MAP_FRONT='!document.hidden&&(!DM||DM.closed)',key="DM.document.body.dispatchEvent(new DM.KeyboardEvent('keydown',{key:'D',shiftKey:true,bubbles:true}));0";
 try{
  ok('Shift+D opens the DM screen',await d.openDM({tab:true}));ok('as a tab in front of the map',await until(DM_FRONT));
  // the map is behind now: its floor changes, and so does a door, and the overview on the DM tab follows
  const picture="(()=>{const c=DM.document.getElementById('ovc'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let h=0;for(let i=0;i<p.length;i+=4)h=(h*31+p[i]+p[i+1]*3+p[i+2]*7)|0;return h})()";
  await d.sleep(800);const before=await d.ev(picture);await d.dmEv("document.querySelector('[data-c=\"daynight:night\"]').click();0");ok('the overview on it follows while the map is hidden',await until(picture+'!=='+before));
  await d.ev("goTo('cistern');0");ok('the hidden map changes floor',await until("scene.id===sceneOf('cistern').id&&ready",15000));
  await button(d);ok('its button leads back to the map',await until(MAP_FRONT));
  const drawn=await d.ev('SCENE_ART.drawSeq');ok('which is drawn at once',await until('SCENE_ART.drawSeq>'+drawn));ok('and stands on the new floor',await d.ev("scene.id===sceneOf('cistern').id"));
  ok('the keys work straight away: Shift+D opens it again',await d.openDM({tab:true}));ok('in front once more',await until(DM_FRONT));
  await d.ev(key);ok('Shift+D on the DM screen goes back, too',await until(MAP_FRONT));
  await d.openDM({tab:true});await until(DM_FRONT);await d.dmEv("document.querySelector('[data-note-do=\"new\"]').click();0");ok('a note is being written',await until("!!DM.document.querySelector('dialog[open]')"));
  await d.ev('showPlayers();0');await d.sleep(500);ok('an unfinished note is never closed',await d.ev("!DM.closed&&!!DM.document.querySelector('dialog[open]')"));
  await d.dmEv("document.querySelector('dialog[open]').close();0");
  if(d.activate){await d.activate('player');ok('the map picked in the tab bar, the DM screen behind it',await until('!document.hidden&&DM.document.hidden'));await d.openDM({tab:true});ok('Shift+D reaches it there',await until(DM_FRONT));ok('and there is still only one',await d.windows()===2)}
  ok('no errors',!d.errors.length||d.errors);
 }catch(e){ok('played to the end',String(e.stack||e))}finally{await d.close()}
}
const page=name=>buildRuntime(path.join(out,name+'.html')).out+'?test';
await Promise.all([play('Chrome',()=>launch(page('chrome'),{shots:out,pkg}),d=>d.dmTap('#dm-players')),
 hasFirefox()?play('Firefox',()=>launchFirefox(page('firefox'),{width:1280,height:800,pkg}),d=>d.clickOn('#dm-players','dm')):console.log('INFO  Firefox is not installed: only Chrome was played')]);
console.log(bad?`\n${bad} FAILED`:`\nALL PASS (${n})`);process.exit(bad?1:0);
