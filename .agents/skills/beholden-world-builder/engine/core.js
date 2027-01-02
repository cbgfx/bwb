/* ============================================================================
   CORE  (engine/core.js): state, dice, persistence, input, DM window, loop.
   A dungeon calls Dungeon({...}) once. See references/engine-api.md.
   ========================================================================== */
let CFG,room,S,ALL,IMG={},now=0,torch=1,gridOn=true,hoverId=null,dragging=null,started=false,ready=false;
let anim={};                                    // transient visual values of the room being run, never saved
/* ---- floors and rooms ----------------------------------------------------------
   A floor is one map. Without CFG.floors every room is a floor of its own, exactly as before.
   With floors, every room of the shown floor is painted, lit, drawn and clickable together. Each keeps
   its own S, anim, sprites and hover; the engine switches them before calling the room's code. */
let SCENES=[],scene=null,HOVER=null;const ANIMS={},IMGS={},LIGHT={};
function setRoom(r){room=r;S=ALL.rooms[r.id];anim=ANIMS[r.id]||(ANIMS[r.id]={});IMG=IMGS[r.id]||IMG;hoverId=HOVER&&HOVER.room===r.id?HOVER.id:null}
/* run fn as room r (an object or an id), then return to the room that was running */
function inRoom(r,fn){
 if(typeof r==='string')r=CFG.rooms.find(x=>x.id===r);
 if(!r)throw Error('No room called '+r);
 const was=room,focused=ALL.room,previous=scene;
 setRoom(r);
 try{return fn()}finally{
  if(scene===previous&&was&&scene?.rooms.includes(was)){
   const selected=ALL.room!==focused?scene.rooms.find(candidate=>candidate.id===ALL.room):was;
   setRoom(selected||was);
  }
 }
}
const roomState=id=>ALL.rooms[id];               // another room's saved state; call save() after changing it
const die=n=>{if(!Number.isInteger(n)||n<1||n>2**32)throw Error('Bad dice: a die needs 1 side or more, not '+n);const b=new Uint32Array(1),m=Math.floor(2**32/n)*n;do crypto.getRandomValues(b);while(b[0]>=m);return b[0]%n+1};
/* roll('3d8+2') or roll(3,8) -> {dice, mod, total, text} */
function roll(a,n){let c=a,mod=0;if(typeof a==='string'){const m=a.replace(/\s/g,'').match(/^(\d*)d(\d+)([+-]\d+)?$/i);if(!m)throw Error('Bad dice: '+a);c=+(m[1]||1);n=+m[2];mod=+(m[3]||0)}if(!Number.isInteger(c)||c<0||c>1000)throw Error('Bad dice: 0 to 1000 at once, not '+c);const d=Array.from({length:c},()=>die(n)),total=d.reduce((x,y)=>x+y,0)+mod;return{dice:d,mod,total,text:`${c}d${n}${mod?(mod>0?'+':'')+mod:''} [${d.join(', ')}] = <b>${total}</b>`}}
/* ease towards a goal, independent of frame rate */
const approach=(v,goal,speed,dt)=>v+(goal-v)*(1-Math.exp(-dt*speed));

/* ---- saved state --------------------------------------------------------- */
/* Everything the table would expect back after closing the browser is in ALL, saved under this dungeon's own key
   on every change: rooms' state, current room and floor, fog, the log, day or night, light levels, grid, zoom and position. */
const KEY=()=>(TRIP?TRIP.prefix:HOST?.fresh?'bwb-fresh:':'bwb:')+`${CFG.id}:v${CFG.stateVersion||1}`;   // inside a .bwa adventure every stop has progress of its own
function store(){
 if(storeLocked||HOST?.staging)return;
 const warning=$('save-warning');
 if(TRIP&&(TRIP.state.night!==ALL.night||TRIP.state.weather!==ALL.weather)){TRIP.state.night=ALL.night;TRIP.state.weather=ALL.weather;TRIP.store()}
 try{localStorage.setItem(KEY(),JSON.stringify(ALL));warning.textContent=damagedSave}
 catch{warning.textContent='Could not save progress.'}
}
function save(){
 environmentalSample=null;
 store();
 if(BELOW.on){BELOW.redraw=true;OVT=-1;requestFrame();return}   // something on the floor below: the DM screen belongs to the floor above it
 drawDM();
 if(OV&&DM&&!DM.closed&&overviewState()!==OVState){OVT=-1;paintOverview()}
 requestFrame();
}
/* A save that cannot be read must not vanish without a word: the unreadable text is kept under a key of its own, and both windows say so. */
let damagedSave='';
function reportDamagedSave(text){
 let kept=true;try{localStorage.setItem(KEY()+':damaged',text)}catch{kept=false}
 damagedSave='Saved progress was damaged. The adventure starts from the beginning.';
 $('save-warning').textContent=damagedSave;
 setTimeout(()=>{if($('save-warning').textContent===damagedSave)$('save-warning').textContent='';damagedSave=''},60000);
 importing={error:'The saved progress of this adventure was damaged and could not be read, so it starts from the beginning. '+(kept?'The damaged copy was kept in this browser. ':'')+(hasCheckpoint()?'Restore checkpoint may bring earlier progress back, and so may an exported save.':'If you exported a save, import it here.')};
}
let storeT=0;const storeSoon=()=>{clearTimeout(storeT);storeT=setTimeout(store,200)};   // for zoom, pan and sliders
function load(){
 let saved=null,text=null;
 try{text=localStorage.getItem(KEY());saved=JSON.parse(text)}catch{}
 if(saved?.imported)try{saved=cleanState(saved)}catch{saved=null}   // from a save file of the whole adventure, read map by map
 if(text!==null&&!plainObject(saved?.rooms)){saved=null;reportDamagedSave(text)}

 ALL={room:CFG.rooms[0].id,rooms:{},log:[],seen:{}};
 for(const r of CFG.rooms){
  const initial=r.state(),previous=saved?.rooms?.[r.id];
  ALL.rooms[r.id]=r.modular?mergeModularState(initial,previous):Object.assign(initial,previous);
  ALL.seen[r.id]=saved?.seen?.[r.id]??!!r.revealed;
 }
 ALL.night=saved?.night??SCENES.some(s=>s.cfg.sky?.start==='night');
 ALL.weather=saved?.weather??startWeather();ALL.filter=plainObject(saved?.filter)?saved.filter:null;
 if(TRIP){ALL.night=TRIP.state.night;ALL.weather=TRIP.state.weather}   // time and weather belong to the adventure
 ALL.view=validSavedView(saved?.view)?saved.view:null;
 // PERMANENT USER RULE: Direct DM map interaction (right-click context menus, spell targeting, marker placement)
 // is ALWAYS enabled on the main map. NEVER add a "Player-safe map" or "DM Map Mode" toggle.
 ALL.mapNotes=MAP_TOOLS.load(saved?.mapNotes);
 ALL.grid=gridOn=saved?.grid??true;

 for(const k in LIGHT)delete LIGHT[k];
 Object.assign(LIGHT,saved?.light);
 ALL.light=LIGHT;
 if(saved){
  if(CFG.rooms.some(r=>r.id===saved.room))ALL.room=saved.room;
  ALL.log=saved.log||[];
 }
 spellLoad(saved?.spells);
 // Older saves can recover damage undo from the environment history.
 BWB_UNDO.load(saved?.undo??ENV.undoEntries());spellSyncSeqFromUndo(ALL.undo);   // a new spell never takes the id of one that Undo can bring back
}
/* private note for the DM window: damage, saves, hidden events. Never shown to players. */
function dmLog(html){ALL.log.unshift({room:room.id,html,at:new Date().toTimeString().slice(0,5)});ALL.log.length=Math.min(ALL.log.length,40);save()}

/* ---- timers that a reset or room change always cancels -------------------- */
const timers=new Map();
function later(ms,fn){const r=room,id=setTimeout(()=>{timers.delete(id);atFloorOf(r,()=>inRoom(r,fn))},ms);timers.set(id,r);return id}
const cancel=id=>{clearTimeout(id);timers.delete(id)};
const cancelAll=owner=>{for(const [id,r] of timers)if(!owner||r===owner)cancel(id)};

/* ---- player messages and readable objects --------------------------------- */
let sayT;function say(t){clearTimeout(sayT);$('say').classList.toggle('on',!!t);if(t){$('say').textContent=t;sayT=setTimeout(()=>$('say').classList.remove('on'),6000)}}
/* look: 'stone' | 'parchment' | 'metal' | a class from dungeon.css */
function showClue(lines,look='stone'){const c=$('clue');c.className='on '+look;c.firstElementChild.innerHTML=[].concat(lines).map(t=>`<p>${t}</p>`).join('')+'<small>TOUCH TO CLOSE</small>';drawDM()}
const hideClue=()=>{$('clue').classList.remove('on');drawDM()};
function shake(){const s=$('stage');s.classList.remove('shake');void s.offsetWidth;s.classList.add('shake')}

/* ---- rooms ---------------------------------------------------------------- */
function finishMap(L,r){const x=L.m;x.setTransform(1,0,0,1,0,0);x.filter=`blur(${.8*Q}px)`;
 // a tile is blurred from a finished copy: Chrome blurs a canvas onto itself differently once an image was drawn there, and equal ground must come out equal
 if(L.view){const b=(r||[0,0,x.canvas.width,x.canvas.height]).map(Math.round);x.drawImage(settled(x.canvas,b),b[0],b[1])}
 else if(r)x.drawImage(x.canvas,...r,...r);else x.drawImage(x.canvas,0,0);x.filter='none';return L}   // r: blur only this pixel rectangle
/* copy the left half of a map, flipped, onto the right half */
function mirrorLeft(L){for(const x of[L.a,L.m]){x.save();x.setTransform(1,0,0,1,0,0);const c=document.createElement('canvas');c.width=W*Q/2;c.height=H*Q;c.getContext('2d').drawImage(x.canvas,0,0);x.translate(W*Q,0);x.scale(-1,1);x.drawImage(c,0,0);x.restore()}}
/* shape for effect(...,{mask}): covers the whole map by default. Returns a sprite function. */
const maskOf=(pathFn,w=W,h=H,soft=3)=>()=>{
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const a=c.getContext('2d');a.filter=`blur(${soft}px)`;a.fillStyle='#fff';a.fill(pathFn());
 return{a};
};
function paintShadow(){const L=layer(160,160),g=L.a.createRadialGradient(80,80,34,80,80,78);g.addColorStop(0,'#000d');g.addColorStop(.5,'#0007');g.addColorStop(1,'#0000');L.a.fillStyle=g;L.a.fillRect(0,0,160,160);L.m.fillStyle=mat(120);L.m.fillRect(0,0,160,160);return L}
/* where a room's paint() reaches: bounds:[x,y,w,h], or its shape and two squares around it. Tiles skip rooms that miss them */
const roomBox=r=>{if(r.bounds)return r.bounds;const s=shapeOf(r),x0=Math.min(...s.map(a=>a[0])),y0=Math.min(...s.map(a=>a[1])),x1=Math.max(...s.map(a=>a[0]+a[2])),y1=Math.max(...s.map(a=>a[1]+a[3]));return[x0-120,y0-120,x1-x0+240,y1-y0+240]};
/* a floor's map: the floor's own paint (rock, corridors), then each room in order, each with its own seed */
function* paintFloorSteps(sc,L){
 L.reuse??=sc.cfg.reuse??CFG.reuse??(!sc.solo||!!L.plan);   // reusable artwork (engine/reuse.js): on by default, but for one room without floors
 if(sc.solo){reseed(sc.rooms[0].seed??7);sc.rooms[0].paint(L);return}
 L.repeat??=sc.cfg.repeat??CFG.repeat??true;   // built floors, grass and litter repeat and are stored once
 reseed(sc.cfg.seed??7);
 const floor=sc.cfg.paint?.(L);
 if(floor?.next)for(const unused of floor)yield 'floor';
 if(sc.cfg.paint)yield 'floor';
 if(sc.cfg.artLayout)return;
 for(const [i,r] of sc.rooms.entries()){
  region(L,...roomBox(r),()=>{reseed(r.seed??7+i);inRoom(r,()=>r.paint(L))},0);
  yield r.id;
 }
}
function paintFloor(sc,L){for(const unused of paintFloorSteps(sc,L)){}}
const quiet=owner=>{cancelAll(owner);dragging=null;parts=[];rings.length=0;say('');hideClue();$('nums').innerHTML=''};
const sceneOf=id=>SCENES.find(s=>s.id===id&&!s.solo)||SCENES.find(s=>s.rooms.some(r=>r.id===id));
function loadRoom(id,cached){
 quiet();HOVER=null;const sc=sceneOf(id)||SCENES[0],first=sc.rooms.find(r=>r.id===id)||sc.rooms[0];
 SCENE_ART.queued=null;
 const prepared=takeSceneArtwork(sc,cached);
 const previous=scene;
 closeBelow();releaseFloorCache();releaseTiles();
 for(const k in IMGS)delete IMGS[k];
 scene=sc;[FW,FH]=sc.cfg.size||[W,H];spellActivate(sc.id);if(!lightOcclusionOn())releaseOcc();if(!skyOn())releaseSkyMask();
 ALL.room=first.id;SIGHT.walls=SIGHT.baseSegs=SIGHT.segs=prepared.walls;SIGHT.key=null;SIGHT.fogKey=null;SIGHT.open=null;OCC.cells=[];OCC.polys.clear();SKY.key='';SKY.d=ALL.night?0:1;if(skyOn()){skyFrame(60);SKY.flashT=9;SKY.next=1.2}
 if(prepared.plan)startTiles(sc,prepared.map,prepared.plan,prepared.q,prepared.baseMs);
 Object.assign(IMGS,prepared.images);
 if(previous?.cfg.cacheArtwork===false&&previous!==sc)dropSceneArtwork(previous.id);
 trimSceneArtwork(sc);
 for(const r of sc.rooms){ANIMS[r.id]={};inRoom(r,()=>r.enter?.())}
 setRoom(first);torch=LIGHT[sc.id]??sc.cfg.light??1;
 environmentalSample=null;
 sampledFloor=!skyOn()&&typeof sc.cfg.ambient!=='function'&&sc.rooms.some(r=>r.environmentLights)&&sc.rooms.every(r=>!r.lights||r.animating);
 animated=typeof sc.cfg.ambient==='function'||sc.rooms.some(r=>!r.animating&&(r.update||r.lights||r.draw||r.fx||r.doors));
 resize(true);openBelow();openingBatch();save();queueAdjacentArtwork(previous);
}
/* the room the DM window and the tests treat as current */
function focusRoom(r){setRoom(r);ALL.room=r.id;drawDM();save()}
/* goTo(room or floor id): another floor (or a separate room) appears at once, whole; on the same floor only the current room changes */
let goSeq=0,goReading=0;   // the last floor asked for, and the one whose stored artwork is still being read
function goTo(id,onReady){
 const sc=sceneOf(id),r=CFG.rooms.find(x=>x.id===id);if(!sc)return;
 if(BELOW.on){if(sc!==scene)BELOW.after.push(()=>goTo(id,onReady));return}   // a way taken on the floor below, seen from up here
 goReading=0;
 if(sc===scene){goSeq++;if(r)focusRoom(r);onReady?.();return}   // the last request wins: a floor still loading no longer appears
 MAP_TOOLS.cancel();
 const seq=++goSeq,diagStart=DIAG?performance.now():0,diagFrom=scene?.id||null;
 // floors that stand on each other keep the view; any other is shown whole
 const enter=()=>{const keep=sameGrid(scene,sc);fadeFloor();loadRoom(id);if(!keep)Object.assign(view,{z:1,cx:FW/2,cy:FH/2});viewChanged();onReady?.();finishDiag()};
 const readyEntry=SCENE_ART.entries.has(sc.id)||(SCENE_ART.pending?.sc===sc&&SCENE_ART.pending.steps);
 const finishDiag=()=>{if(DIAG)requestAnimationFrame(()=>{DIAG.transitions.push({from:diagFrom,to:sc.id,prepared:!!readyEntry,ms:Math.round((performance.now()-diagStart)*10)/10});if(DIAG.transitions.length>64)DIAG.transitions.shift()})};
 if(!readyEntry&&sc.cfg.cacheArtwork!==false&&hasPreparedArtwork(sceneMapKey(sc))){
  cancelScenePreparation();goReading=seq;
  warmArtworkRead(sc).then(async cached=>{
   if(seq!==goSeq||!await buildSceneInSteps(sc,cached,()=>seq===goSeq))return;
   goReading=0;enter();
  });
  return;
 }
 enter()}
function roomBounds(r){
 const rects=shapeOf(r);if(!rects?.length)return null;
 let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
 for(const[x,y,w,h]of rects){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+w);y1=Math.max(y1,y+h)}
 return[x0,y0,x1,y1];
}
function frameRoom(r){if(r)frameBox(roomBounds(r))}
/* floor.landmarks = [{id,name,x,y,w,h}]: places the DM jumps to in a large floor, a gate or a quarter. x,y is the middle. Nothing is revealed by it */
const landmarkBox=m=>[m.x-m.w/2,m.y-m.h/2,m.x+m.w/2,m.y+m.h/2];
function frameBox(b){
 if(!b){fitMap();return}
 const[x0,y0,x1,y1]=b;
 const rw=Math.max(120,x1-x0),rh=Math.max(120,y1-y0),pad=1.22;
 view.z=Math.max(1,Math.min(Math.max(4,FW/1800),Math.min(FW/(rw*pad),FH/(rh*pad))));   // on a large floor a house still fills a good part of the screen
 view.cx=(x0+x1)/2;view.cy=(y0+y1)/2;
 viewChanged();
}
function resetRoom(){quiet(room);ALL.rooms[room.id]=S=room.state();ALL.seen[room.id]=!!room.revealed;ALL.log=ALL.log.filter(l=>l.room!==room.id);BWB_UNDO.drop(e=>e.kind==='env'&&e.data.host===room.id||e.kind==='fog'&&e.data.room===room.id);room.reset?.();save()}
const resetFloor=()=>{for(const r of scene.rooms)inRoom(r,resetRoom);spellReset(scene.id);save()};
function resetAll(){if(!checkpoint()){drawDM();return}dmCloseContextMenu(document,false);quiet();spellReset();ALL.mapNotes=[];BWB_UNDO.clear();ALL.filter=null;for(const r of CFG.rooms){ALL.rooms[r.id]=r.state();ALL.seen[r.id]=!!r.revealed}ALL.log=[];if(!TRIP){ALL.night=SCENES.some(s=>s.cfg.sky?.start==='night');ALL.weather=startWeather()}for(const k in LIGHT)delete LIGHT[k];torch=SCENES[0].cfg.light??1;ALL.grid=gridOn=true;Object.assign(view,{z:1,cx:FW/2,cy:FH/2});viewChanged();resize(true);for(const r of scene.rooms)inRoom(r,()=>r.reset?.());const r0=scene===SCENES[0]?scene.rooms[0]:room;setRoom(r0);ALL.room=r0.id;save();queueMicrotask(()=>{if(scene.rooms.includes(r0))focusRoom(r0)});/* after a DM button, which runs as its own room */if(scene!==SCENES[0])goTo(SCENES[0].id);else goSeq++}

/* ---- frame ----------------------------------------------------------------- */
/* Canonical eight-layer logical scene architecture. Immutable static layers may be composited
   at build time, while independently addressable objects keep their own prepared sprites & state. */
const SCENE_LAYERS=Object.freeze(['terrain','architecture','furniture','interactive','overhead','spells','canopy','lighting','fog']);
/* of: which are asked for. [x0,y0,x1,y1] = those in this part of the floor, 'occluding' = those that stop light, nothing = all.
   It only saves work: a room may hand over more than that (engine/env.js is the one that looks) */
function layerItems(r,kind,of){
 const list=r.layers?.[kind];
 return typeof list==='function'?list(of):(list||[]);
}
function drawSceneLayer(rs,kind){
 let marks=false;const shown=[CAM[0],CAM[1],CAM[0]+2/CAM[2],CAM[1]+2/CAM[3]];startBatch();
 try{for(const r of rs)inRoom(r,()=>{
  for(const item of layerItems(r,kind,shown)){
   if(item.present===false||(typeof item.present==='function'&&!item.present()))continue;
   const x=typeof item.x==='function'?item.x():item.x,y=typeof item.y==='function'?item.y():item.y;
   const s=sceneSprite(r,item.sprite||('layer:'+kind+':'+item.id))||(item.fallback?sceneSprite(r,item.fallback):null);if(!s)continue;
   const opt={rot:typeof item.rot==='function'?item.rot():item.rot||0,glow:typeof item.glow==='function'?item.glow():item.glow||0,clip:item.clip,scale:item.scale};
   if(!!item.mark!==marks){flushBatch();groundOnly(marks=!!item.mark)}
   if(item.w&&item.h)draw(s,x-item.w/2,y-item.h/2,item.w,item.h,opt);
   else put(s,x,y,opt);
   if(item.wet){flushBatch();drawWet(r,item,x,y,opt.rot)}
  }
 })}finally{endBatch()}
 if(marks)groundOnly(false);
}
let last=0,frameId=0,frameWindow=null,animated=false,sampledFloor=false,environmentalSample=null;
let dirtyFrame=false,lastPaint=-Infinity,ambientFx=false,fxPainted=false,FRAMEGLOW=1,GRIDKEY='';
/* what the canvas shows: the whole floor, or the part in the window on a tiled floor (see engine/tiles.js) and on any floor once it is zoomed in,
   so that a close view has the full detail of the artwork instead of an enlarged picture of the whole floor */
function camera(){
 if(!closeUp()){CAM=[0,0,2/FW,2/FH];VIEWR=[0,0,FW,FH];LIGHTCULL=null;return}
 const w=innerWidth,h=innerHeight,x0=view.cx-w/2/scale,y0=view.cy-h/2/scale;   // the window, in CSS pixels; the canvases behind it may hold fewer
 CAM=[x0,y0,2*scale/w,2*scale/h];VIEWR=[x0,y0,x0+w/scale,y0+h/scale];LIGHTCULL=TILES.on?VIEWR:null;
}
function playerRoomInView(r,margin){
 if(fogOn()&&!revealed(r))return false;
 const dx=innerWidth/2/scale+margin,dy=innerHeight/2/scale+margin;
 return shapeOf(r).some(([x,y,w,h])=>x<=view.cx+dx&&x+w>=view.cx-dx&&y<=view.cy+dy&&y+h>=view.cy-dy);
}
const atmospheric=r=>!!r.atmosphere&&playerRoomInView(r,160);
const inMotion=()=>skyTransitioning()||filterMoving()||spellAnimating()||rings.some(q=>!q.ambient)||parts.some(p=>!p.ambient)||
 scene.rooms.some(r=>r.animating&&inRoom(r,()=>r.animating()));
/* What moves by itself (water, flames, weather) is painted 30 times a second: on a 60 Hz screen, every second refresh. The time since the
   last picture is read from the refresh itself (at), not from when this code got its turn, and may fall 4 ms short. Any tighter and a
   small delay skips one refresh more, 50 ms instead of 33, which shows as a stutter. 4 ms also keeps 75, 120 and 144 Hz screens even. */
const AMBIENT_GAP=1000/30-4;
function requestFrame(dirty=true){
 dirtyFrame||=dirty;if(dirty)BELOW.stale=true;
 if(!ready||frameId)return;
 const target=!document.hidden?window:OV&&ovOn()&&OVT<0&&DM&&!DM.closed&&!DM.document.hidden?DM:null;
 if(!target)return;
 frameWindow=target;frameId=target.requestAnimationFrame(stamp=>{
  frameId=0;frameWindow=null;
  const ms=performance.now(),at=target===window?stamp:ms,full=animated||inMotion()||belowMoving();
  if(DIAG){if(DIAG.lastMs>0){const gap=ms-DIAG.lastMs;DIAG.gaps.push(gap);if(DIAG.gaps.length>600)DIAG.gaps.shift()}DIAG.lastMs=ms}
  if(dirtyFrame||full||at-lastPaint>=AMBIENT_GAP){dirtyFrame=false;lastPaint=at;frame(ms,true)}
  const ambient=floorLiquidsInView()||weatherMoving()||spellAmbient()||parts.length||rings.length||scene.rooms.some(atmospheric)||belowAmbient()||
   (environmentalSample?.steady.some(steady=>!steady)&&(!fogOn()||scene.rooms.some(r=>playerRoomInView(r,80))))||
   (sampledFloor&&!environmentalSample);   // bake the settled lights once a mechanism stops
  STIRRING=!!(full||ambient);
  if((full||ambient||dirtyFrame)&&!document.hidden||OVT<0&&overviewVisible())requestFrame(false);   // the second part: until the DM's picture is taken
 });
}
function renderingVisibilityChanged(){
 if(frameId){frameWindow.cancelAnimationFrame(frameId);frameId=0;frameWindow=null}
 if(document.hidden)cancelTilePaint();
 else if(SPELL_EFFECTS.size)spellExpire();
 wakeScenePreparation();
 requestFrame();
}
document.addEventListener('visibilitychange',renderingVisibilityChanged);
// back from the DM tab, the keys work at once: in the runtime the map is a frame, which does not get the focus back by itself
document.addEventListener('visibilitychange',()=>{if(!document.hidden)window.focus()});
/* ---- the crowns of trees ---------------------------------------------------
   Nothing but a roof is taller than a tree: its crown lies over tents, carts, moving things and spells.
   A tree painted into the floor is shown again on top: the build kept the outline of every painted crown (crownSheet in
   engine/tiles.js) in squares of the floor, scene.cfg.crowns={room,cells:[[x,y,w,h,busy],...]}, busy = a piece of the map
   reaches under a crown there. Without one, a square costs nothing until a spell touches it.
   A tree that is an object of its own draws itself in the layer canopy, after the spells (see engine/env.js). */
function crownMasks(entire=false){
 const C=scene.cfg.crowns,r=C&&scene.rooms.find(r=>r.id===C.room);if(!r)return[];
 const out=[];C.cells.forEach(([x,y,w,h,busy],i)=>{
  if(!entire&&(x>VIEWR[2]||x+w<VIEWR[0]||y>VIEWR[3]||y+h<VIEWR[1]))return;
  if(!busy&&!activeSpells.some(({record,bounds:b})=>!record.covered&&b[0]<x+w&&b[2]>x&&b[1]<y+h&&b[3]>y))return;
  const s=inRoom(r,()=>sceneSprite(r,'crown:'+i));if(s&&s.w>1)out.push([s,x,y,w,h]);   // else still on its way
 });return out;
}
/* floor paints the lit floor once more */
function drawCrowns(rs,t,dt,entire,floor){
 const masks=floor?crownMasks(entire):[];
 if(masks.length){onlyWhere(()=>{for(const[mask,...at]of masks)effect('groundCover',...at,{mask})},1);floor();gl.disable(gl.STENCIL_TEST)}
 drawSceneLayer(rs,'canopy');for(const r of rs)inRoom(r,()=>r.drawCanopy?.(t,dt));
}
/* the same for the 2D canvas above, on which some spells paint: it is cleared where a crown is. within: only there. A tree on fire keeps its flames */
function clearCrowns(within){
 const cut=()=>{
  for(const[s,...at]of crownMasks())fx.drawImage(maskPicture(s),...at);
  for(const r of scene.rooms)inRoom(r,()=>{for(const o of layerItems(r,'canopy')){const s=!o.burns&&sceneSprite(r,o.sprite);if(!s)continue;fx.save();fx.translate(o.x,o.y);fx.rotate(o.rot||0);fx.drawImage(maskPicture(s),-s.w/Q/2,-s.h/Q/2,s.w/Q,s.h/Q);fx.restore()}});
 };
 fx.save();if(within){within();fx.clip()}fx.globalAlpha=1;fx.globalCompositeOperation='destination-out';cut();fx.restore();
}
/* everything that stands on a painted floor, in order. entire: for the DM's picture, with nothing hidden and no roofs */
function paintLayers(t,dt,entire=false,floor=null){
 const rs=scene.rooms,each=f=>{for(const r of rs)inRoom(r,()=>f(r))};
 // layer 0 above the baked floor: liquids (drawTerrain), then terrain items such as scene overlays and collapsed floors
 drawFloorLiquids();each(r=>r.drawTerrain?.(t,dt));drawSceneLayer(rs,'terrain');shadeSnow(entire);drawSceneLayer(rs,'architecture');
 drawSceneLayer(!entire&&fogOn()&&SIGHT.secret?.size?rs.filter(r=>!SIGHT.secret.has(r)):rs,'furniture');   // nothing of a secret room reaches over its wall
 each(r=>r.draw?.(t,dt));
 drawSceneLayer(rs,'overhead');
 each(r=>r.drawOverhead?.(t,dt));if(!entire)drawRoofs();
 drawSpells(entire);
 drawCrowns(rs,t,dt,entire,floor);
}
function frame(ms,clipToPlayer=false){
 const t=ms/1000,dt=Math.max(0,Math.min(.05,t-last));last=now=t;const rs=scene.rooms,c=scene.cfg,each=f=>{for(const r of rs)inRoom(r,()=>f(r))};
 belowFrame(t,dt);camera();TILES.frame++;const camKey=closeUp()?CAM.join():'';
 // a baked floor's lights() and a changing assembly follow a moving mechanism live, then join the bake, unpulsed, once it settles
 const cue=sampledFloor&&clipToPlayer&&(spellAnimating()||rs.some(r=>r.lights&&inRoom(r,()=>r.animating())||r.assemblies?.some(a=>inRoom(r,()=>a.animating()))));
 each(r=>{if(!r.animating||r.animating())r.update?.(t,dt);if((!sampledFloor||!clipToPlayer)&&!underRoof(r)){r.environmentLights?.(t);r.lights?.(t)}});
 if(!sampledFloor||!clipToPlayer)spellLights();
 sightFrame();skyFrame(dt);filterFrame(dt,!FILTER.ready);FILTER.ready=true;
 let lit=environmentalSample;
 if(sampledFloor&&clipToPlayer){
  if(cue||!lit||lit.geometry!==SIGHT.ver||lit.torch!==torch||lit.view!==camKey){
   each(r=>{if(!underRoof(r))r.environmentLights?.(t)});steadyLights=true;try{each(r=>{if(!underRoof(r))r.lights?.(t)})}finally{steadyLights=false}
   spellLights();
   lit={geometry:SIGHT.ver,torch,view:camKey,positions:LPa.slice(),colours:LCa.slice(),radii:LRa.slice(),steady:steadySlots.slice()};
   environmentalSample=cue?null:lit;
  }else{
   const {positions,colours,radii}=lit;
   LPa=positions.slice();LCa=colours.slice();LRa=radii.slice();
  }
 }
 if(fogOn())fogMask();
 gl.viewport(0,0,gl.canvas.width,gl.canvas.height);if(closeUp()||c.below)gl.clear(gl.COLOR_BUFFER_BIT);
 // the DM's Flames slider (torch) sets fires and lamps; the light of the place itself never follows it
 const flash=Math.max(...rs.map(r=>ANIMS[r.id]?.flash||0));
 const ambient=1+flash*1.2,colour=typeof c.ambient==='function'?inRoom(room,()=>c.ambient(t)):c.ambient||[.43,.4,.52];
 const glow=FRAMEGLOW=(c.mapGlow??1.1)*Math.max(.25,torch);
 let sample=sampledFloor&&clipToPlayer&&lit.colours.length?lit:null;
 // Pulse and occlusion use the same selected light slots when spells add emitters on a crowded floor.
 if(sample&&LRa.length>NL){
  steadySlots=sample.steady;trimLights();
  sample={colours:LCa,steady:steadySlots};
 }
 // A view that has just moved matches no stored picture, so its key is not worth making: '' is never stored
 const moved=camKey!==FLOOR_CACHE.view;FLOOR_CACHE.view=camKey;
 const key=moved?'':floorLightKey(ambient,colour,glow)+(TILES.on?'|'+camKey+'|'+TILES.ver:camKey&&'|'+camKey);
 const pulse=sample ? .5+.3*Math.sin(t*9)+.15*Math.sin(t*18.3)+.05*Math.sin(t*4.1) : null;
 const activeColours=sample?pulseColours(sample,.87+.26*pulse):null;
 if(activeColours)LCa=activeColours;
 beginLit(ambient,colour,lightOcclusionOn());
 const picture=overviewDue(t),clipped=clipToPlayer&&!picture&&clipPlayerPass();
 const bake=sample&&flash===0&&!cue?{sample,pulse,activeColours}:null;
 const paintMap=TILES.on?()=>drawTiles(glow):()=>draw(IMG._map,0,0,FW,FH,{glow,ground:true});
 if(BELOW.sc&&openIn(...VIEWR))drawBelow(BELOW.tex,[VIEWR[0],VIEWR[1],VIEWR[2]-VIEWR[0],VIEWR[3]-VIEWR[1]],gl.canvas.width,gl.canvas.height);
 const floorKey=bake&&key?key+'|'+sample.steady:key,floorPass=()=>drawFloor(TILES.on?TILES:IMG._map,glow,floorKey,clipped,bake,paintMap,[VIEWR[0],VIEWR[1],VIEWR[2]-VIEWR[0],VIEWR[3]-VIEWR[1]]);
 if(sample&&!bake)paintMap();
 else floorPass();
 SCENE_ART.drawSeq++;paintLayers(t,dt,picture,()=>FLOOR_CACHE.tex&&FLOOR_CACHE.key===floorKey&&!(sample&&!bake)?floorPass():paintMap());
 drawWeather(t);drawFilter();
 if(clipped)gl.disable(gl.SCISSOR_TEST);
 const paintFx=parts.length||rings.length||spellFxNeeded()||rs.some(r=>r.fx||atmospheric(r))||belowAmbient();
 if(paintFx||fxPainted){
  const k=fx.canvas.width/(VIEWR[2]-VIEWR[0]);fx.setTransform(k,0,0,k,-VIEWR[0]*k,-VIEWR[1]*k);fx.globalAlpha=1;fx.globalCompositeOperation='source-over';fx.clearRect(VIEWR[0],VIEWR[1],VIEWR[2]-VIEWR[0],VIEWR[3]-VIEWR[1]);
  belowFx(t,dt);if(activeSpells.length||spellBursts.length){drawSpellFx(t,dt);clearCrowns()}
  fx.globalCompositeOperation='lighter';
  each(r=>r.fx?.(t,dt));
  ambientFx=true;try{each(r=>{if(atmospheric(r))r.atmosphere(t,dt)})}finally{ambientFx=false}
  drawParts(dt);
  drawDarknessObscure(t);
  fxPainted=!!paintFx;
 }
 const gridKey=JSON.stringify([camKey||null,scene.id,gridOn,SIGHT.fogVersion,MAP_TOOLS.revision]);
 if(GRIDKEY!==gridKey){GRIDKEY=gridKey;drawGrid()}
 drawFog();if(picture)drawOverview(t);drawSpellAim();
}

function clipPlayerPass(){
 const dx=innerWidth/2/scale,dy=innerHeight/2/scale;
 let left=view.cx-dx,top=view.cy-dy,right=view.cx+dx,bottom=view.cy+dy;
 if(fogOn()&&!BELOW.sc){   // a floor below shows outside the rooms of this one
  const [x0,y0,x1,y1]=SIGHT.fogBounds;
  left=Math.max(left,x0);top=Math.max(top,y0);right=Math.min(right,x1);bottom=Math.min(bottom,y1);
 }
 const w=gl.canvas.width,h=gl.canvas.height,[vx,vy,vx1,vy1]=VIEWR,kx=w/(vx1-vx),ky=h/(vy1-vy);
 const x0=Math.max(0,Math.floor((left-vx)*kx)-2),x1=Math.min(w,Math.ceil((right-vx)*kx)+2);
 const y0=Math.max(0,Math.floor((top-vy)*ky)-2),y1=Math.min(h,Math.ceil((bottom-vy)*ky)+2);
 if(x0===0&&y0===0&&x1===w&&y1===h)return false;
 gl.enable(gl.SCISSOR_TEST);gl.scissor(x0,h-y1,Math.max(0,x1-x0),Math.max(0,y1-y0));
 return true;
}

/* ---- presentation: fit, zoom, pan, physical scale ------------------------------
   view.z multiplies the fitted size (1 = whole map on screen). view.cx/cy = map point at the screen centre.
   One 5-ft square is 60 units in every dungeon. A whole floor is one canvas the size of the floor, moved and scaled
   by the page; a tiled floor's canvases are the size of the window and draw the part of the floor in view. */
let scale=1,fit=1;const view={z:1,cx:W/2,cy:H/2};
const closeUp=()=>TILES.on||view.z>1.001;   // the canvases show the window, not the whole floor
const zoomMax=()=>2*Math.max(1,FW/W,FH/H);   // 16 squares across: floors are stored at 1.5 pixels a unit for a table showing 20, so closer in there is nothing more to see
function resize(force){
 fit=Math.min(innerWidth/FW,innerHeight/FH);view.z=clamp(view.z,1,zoomMax());scale=fit*view.z;
 const half=(n,size)=>n*scale<=size?n/2:null,keep=(v,n,size)=>half(n,size)??clamp(v,size/2/scale,n-size/2/scale);
 view.cx=keep(view.cx,FW,innerWidth);view.cy=keep(view.cy,FH,innerHeight);
 const st=$('stage').style,tiled=closeUp(),[w,h]=tiled?backingSize():[FW,FH];   // canvases never hold more pixels than 1920 x 1080
 st.transform=tiled?'none':`translate(${innerWidth/2-view.cx*scale}px,${innerHeight/2-view.cy*scale}px) scale(${scale})`;st.width=(tiled?innerWidth:FW)+'px';st.height=(tiled?innerHeight:FH)+'px';
 const place=tiled&&!TILES.on?[innerWidth/2-view.cx*scale,innerHeight/2-view.cy*scale,FW*scale,FH*scale].map(v=>v+'px'):['','','',''];   // the pointer surface always covers the floor
 ['left','top','width','height'].forEach((k,i)=>$('hit').style[k]=place[i]);
 document.documentElement.style.setProperty('--fit',Math.min(innerWidth/W,innerHeight/H));
 const n=$('gl').width!==w||$('gl').height!==h;if(n){for(const id of['gl','fx','grid']){$(id).width=w;$(id).height=h}const f=$('fog');f.width=tiled?w:FW/2;f.height=tiled?h:FH/2;SIGHT.drawn=null;if(TILES.on)tileBudget()}
 GRIDKEY='';if(room&&!tiled&&(n||force===true))drawGrid();if(n||force===true)requestFrame()}
const viewChanged=()=>{if(dmCtx?.doc===document)dmCloseContextMenu(document,false);resize();ALL.view={z:view.z,cx:view.cx,cy:view.cy};storeSoon();requestFrame()};
/* zoom by factor f around a point of the window (default: its centre) */
function zoomAt(f,px=innerWidth/2,py=innerHeight/2){const x=view.cx+(px-innerWidth/2)/scale,y=view.cy+(py-innerHeight/2)/scale;view.z=clamp(view.z*f,1,zoomMax());const s=fit*view.z;view.cx=x-(px-innerWidth/2)/s;view.cy=y-(py-innerHeight/2)/s;viewChanged()}
const pan=(dx,dy)=>{view.cx+=dx/scale;view.cy+=dy/scale;viewChanged()};          // in window pixels
function fitMap(){Object.assign(view,{z:1,cx:FW/2,cy:FH/2});viewChanged()}
function drawGrid(){const c=$('grid').getContext('2d'),[vx,vy,vx1,vy1]=closeUp()?VIEWR:[0,0,FW,FH],k=c.canvas.width/(vx1-vx);c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,c.canvas.width,c.canvas.height);c.setTransform(k,0,0,k,-vx*k,-vy*k);
 /* a floor's grid: the floor's own; else, once any room authors one, each room's grid (or its area); else the whole floor */
 const grids=BELOW.solid?[scene.cfg.grid||{}]:scene.solo?[room.grid||{}]:scene.cfg.grid?[scene.cfg.grid]:scene.rooms.some(r=>r.grid)?scene.rooms.map(r=>r.grid||(r.area?{area:()=>box(...r.area)}:{})):[{size:60}];
 if(gridOn)for(const g of grids){const s=g.size||60,ox=(g.x||0)%s,oy=(g.y||0)%s;for(const path of[].concat(g.area?g.area():box(0,0,FW,FH))){c.save();c.clip(path);c.beginPath();const y0=Math.max(0,vy),y1=Math.min(FH,vy1),x0=Math.max(0,vx),x1=Math.min(FW,vx1);for(let x=ox+Math.max(0,Math.floor((vx-ox)/s))*s;x<=x1;x+=s){c.moveTo(x,y0);c.lineTo(x,y1)}for(let y=oy+Math.max(0,Math.floor((vy-oy)/s))*s;y<=y1;y+=s){c.moveTo(x0,y);c.lineTo(x1,y)}c.strokeStyle=g.color||'#0000007a';c.lineWidth=1.6;c.stroke();c.restore()}}
 if(!scene.solo){c.save();scene.cfg.labels?.(c);c.restore()}for(const r of scene.rooms)inRoom(r,()=>{c.save();r.labels?.(c);c.restore()});MAP_TOOLS.draw(c,false,scale);TRIP_TOOLS.draw(c,false,scale)}
/* engraved map lettering, for room.labels(c) */
function mapLabel(c,s,x,y,o={}){c.font=`bold ${o.size||25}px "Palatino Linotype",Georgia,serif`;c.textAlign='center';c.lineWidth=7;c.lineJoin='miter';c.strokeStyle='#09060cd9';c.fillStyle=o.color||'#d9bd88';c.letterSpacing=(o.spacing??7)+'px';c.strokeText(s,x,y);c.fillText(s,x,y)}
function setGrid(v){ALL.grid=gridOn=v;$('bGrid')?.classList.toggle('active',!!v);resize(true);save()}
const full=()=>SCREEN.fullscreenElement?SCREEN.exitFullscreen():SCREEN.documentElement.requestFullscreen?.();
function begin(){if(started||!ready)return;started=true;$('title').classList.add('off');room.begin?.()}

/* ---- input ---------------------------------------------------------------------
   room.hits() returns objects, later ones on top:
     {id, x, y, r}  or  {id, x, y, w, h}   (x,y = centre)
     click(x,y)   drag:{start(), move(dx,dy,x,y), end(dx,dy,x,y), cancel()}   cursor
   With both click and drag, a movement under 14 units counts as a click. */
const pt=e=>{if(TILES.on)return[view.cx+(e.clientX-innerWidth/2)/scale,view.cy+(e.clientY-innerHeight/2)/scale];const b=$('hit').getBoundingClientRect();return[(e.clientX-b.left)/b.width*FW,(e.clientY-b.top)/b.height*FH]};
/* every room of the floor, later rooms on top. Each object remembers its room, and its code runs as that room. */
// a door works from whichever side the players have seen, whatever room it is listed in
const hitSide=o=>!fogOn()||revealed(o.room)?o.room:o.door&&scene.rooms.find(r=>revealed(r)&&inRects(shapeOf(r),o.x,o.y,26));
// a spell never stands in the way, however dark: only the DM clicks, and knows what is under it
const hitVisible=o=>{const side=hitSide(o);return!!side&&visibleAt(o.x,o.y,side)};
const allHits=()=>scene.rooms.flatMap(r=>inRoom(r,()=>(r.hits?.()||[]).filter(Boolean).map(o=>(o.room=r,o)).filter(hitVisible))).concat(TRIP&&!BELOW.on?TRIP_TOOLS.hits():[]);
function find(x,y){return findHere(x,y)||throughOpening(x,y,()=>findHere(x,y))}
function findHere(x,y){
 const hits=allHits();
 for(let i=hits.length-1;i>=0;i--){
  const o=hits[i];
  const inside=o.r?Math.hypot(x-o.x,y-o.y)<=o.r:Math.abs(x-o.x)<=o.w/2&&Math.abs(y-o.y)<=o.h/2;
  if(inside&&visibleAt(x,y,hitSide(o)))return o;
 }
 return null;
}
const runHit=(o,f,...a)=>{if(f){requestFrame();return atFloorOf(o.room,()=>inRoom(o.room,()=>f.apply(o.drag&&f!==o.click?o.drag:o,a)))}};
const hit=$('hit'),cur=o=>hit.style.cursor=!o?'default':o.cursor||(o.drag?'grab':o.click?'pointer':'default');
/* The left button drags the view, unless it took hold of something that is itself dragged; a press that moves is never a click. The middle button drags it too.
   The right button only opens the DM's object menu, when it is released and never on the contextmenu event of that press: Firefox on Linux
   and macOS sends contextmenu on the press, Windows after the release.
   Mouse events: while the browser believes another button is held, a press gives no pointerdown at all. */
let panning=null,rightPress=false,rightDown=false;
hit.onmousedown=e=>{
 if(e.button>2)return;
 if(e.button===1)e.preventDefault();   // no autoscroll
 dmCloseContextMenu(document,false);rightPress=e.button===2;if(!ready)return;
 if(rightPress){rightDown=!dragging&&!panning;return}
 if(dragging&&(e.button||dragging.o.drag))return;   // the dungeon's own drag
 panning={x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,moved:false,button:e.button};if(e.button===1)hit.style.cursor='move';
};
addEventListener('mousemove',e=>{
 const p=panning;if(!p)return;
 if(!p.moved&&Math.hypot(e.clientX-p.x0,e.clientY-p.y0)>7){p.moved=true;if(!p.button)dragging=null;hit.style.cursor='move'}
 if(p.moved){pan(p.x-e.clientX,p.y-e.clientY);p.x=e.clientX;p.y=e.clientY}
});
addEventListener('mouseup',e=>{
 if(e.button===0&&dragging)release(e);   // a release gives no pointerup either while another button seems held
 if(e.button===2&&rightDown){rightDown=false;mapMenu(e);return}
 const p=panning;if(!p||e.button!==p.button)return;
 panning=null;if(p.moved||p.button)cur(null);
});
function mapMenu(e){
 if(!ready)return;
 if(spellTarget){spellCancelTargeting();return}
 if(MAP_TOOLS.cancel())return;
 const[x,y]=pt(e);dmOpenWorldContextMenu(document,x,y,e.clientX,e.clientY);
}
hit.onpointerdown=e=>{if(dmCtx?.doc===document)dmCloseContextMenu(document,false);if(!ready||dragging||e.button)return;rightPress=false;const[x,y]=pt(e);if(MAP_TOOLS.commit(x,y,document))return;if(spellTarget){spellCommitTargetClick(x,y);return}const o=find(x,y);if(!o)return;if(o.drag)enterHit(o);dragging={id:o.id,o,x,y,moved:false,ptr:e.pointerId};hit.setPointerCapture(e.pointerId);if(o.drag)hit.style.cursor='grabbing'};
hit.onpointermove=e=>{if(panning||!ready)return;const[x,y]=pt(e),d=dragging;if(spellTarget&&!d){spellUpdateTargetPreview(x,y);hit.style.cursor='crosshair';return}if(!d){const o=find(x,y);if(HOVER?.id!==o?.id||HOVER?.room!==o?.room.id){environmentalSample=null;requestFrame()}HOVER=o?{room:o.room.id,id:o.id}:null;hoverId=HOVER&&HOVER.room===room.id?HOVER.id:null;cur(o);return}if(e.pointerId!==d.ptr)return;if(!atFloorOf(d.o.room,()=>hitVisible(d.o))){hit.onpointercancel();cur(null);return}const dx=x-d.x,dy=y-d.y;if(!d.moved&&Math.hypot(dx,dy)>14){d.moved=true;runHit(d.o,d.o.drag?.start)}if(d.moved)runHit(d.o,d.o.drag?.move,dx,dy,x,y)};
const enterHit=o=>{if(o.room!==room&&!scene.solo&&scene.rooms.includes(o.room)){setRoom(o.room);ALL.room=o.room.id;drawDM()}};
hit.onpointerup=e=>{if(dragging&&e.pointerId===dragging.ptr)release(e)};
function release(e){const d=dragging;dragging=null;const[x,y]=pt(e),o=find(x,y);if(d.moved&&d.o.drag){const end=atFloorOf(d.o.room,()=>hitVisible(d.o)&&visibleAt(x,y,d.o.room));runHit(d.o,end?d.o.drag.end:d.o.drag.cancel,x-d.x,y-d.y,x,y)}else if(o?.id===d.id&&o.room===d.o.room){enterHit(d.o);runHit(d.o,d.o.click,x,y)}cur(find(x,y))};
hit.oncontextmenu=e=>{e.preventDefault();if(rightPress)rightPress=false;else mapMenu(e)};   // without a right press: a long touch
document.addEventListener('pointerdown',e=>{if(dmCtx?.doc===document&&!e.target.closest?.('#dm-ctx-menu'))dmCloseContextMenu(document,false)});
addEventListener('wheel',e=>{if(!started)return;if(dmCtx?.doc===document)dmCloseContextMenu(document,false);e.preventDefault();zoomAt(Math.exp(-e.deltaY*.0015),e.clientX,e.clientY)},{passive:false});
hit.onpointercancel=()=>{const d=dragging;dragging=null;if(d?.moved)runHit(d.o,d.o.drag?.cancel)};
$('clue').onclick=hideClue;$('bFull').onclick=full;$('bGrid').onclick=()=>setGrid(!gridOn);$('bFit').onclick=fitMap;$('bDM').onclick=openDM;
if(HOST){const b=document.createElement('button');b.id='bAdventures';b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>';b.title='Back to Adventures — save, close this adventure and choose another';b.setAttribute('aria-label','Back to Adventures');b.onclick=()=>HOST.leave();($('backtool')||$('tools')).append(b)}
let idle;addEventListener('pointermove',()=>{for(const t of['tools','dmtool','backtool'])$(t)?.classList.add('on');clearTimeout(idle);idle=setTimeout(()=>{for(const t of['tools','dmtool','backtool'])$(t)?.classList.remove('on')},2200)});
document.addEventListener('keydown',e=>{if(dmCtx?.doc===document){const menu=document.getElementById('dm-ctx-menu');if(menu&&!menu.hidden){const items=[...menu.querySelectorAll('.bwb-ctx-item:not(:disabled)')],i=items.indexOf(document.activeElement);if(e.key==='Escape'){e.preventDefault();dmCloseContextMenu(document,false);return}if(e.key==='ArrowDown'){e.preventDefault();items[(i+1+items.length)%items.length]?.focus();return}if(e.key==='ArrowUp'){e.preventDefault();items[(i-1+items.length)%items.length]?.focus();return}if(e.key==='Home'){e.preventDefault();items[0]?.focus();return}if(e.key==='End'){e.preventDefault();items[items.length-1]?.focus();return}if(e.key==='Enter'||e.key===' '){if(i>=0){e.preventDefault();items[i].click()}return}}}});
addEventListener('keydown',e=>{if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented||document.querySelector('dialog[open]'))return;const k=e.key.toLowerCase();if(k==='escape'&&MAP_TOOLS.cancel())return;if(k==='escape'&&spellTarget){e.preventDefault();spellCancelTargeting();return}if((k==='r'||k==='e')&&spellTarget){e.preventDefault();spellRotateTarget(Math.PI/4);return}if(k==='q'&&spellTarget){e.preventDefault();spellRotateTarget(-Math.PI/4);return}if(k==='d'&&e.shiftKey)openDM();else if(k==='i'&&e.shiftKey&&DIAG){const r=BWB_DIAG.report();console.log('BWB_DIAG',JSON.stringify(r,null,2));say('Diagnostics logged to console')}else if(k==='f')full();else if(k==='g'&&ready)setGrid(!gridOn);else if(k==='escape')hideClue();else if(k==='0')fitMap();else if(k==='+'||k==='=')zoomAt(1.25);else if(k==='-')zoomAt(.8);else if(k.startsWith('arrow')&&started){const s=innerWidth*.15,d={arrowleft:[-s,0],arrowright:[s,0],arrowup:[0,-s],arrowdown:[0,s]}[k];pan(...d)}else if(k==='enter'||k===' ')begin()});
addEventListener('resize',()=>{if(dmCtx?.doc===document)dmCloseContextMenu(document,false);resize();requestFrame()});

/* ---- DM window --------------------------------------------------------------------
   Operational tabbed Beholden DM presentation layer:
   Map | Environment | Adventure | Interactions | Spells (reserved) | Session.
   Unified searchable Location selector (grouped by floor + Entire Floor) sets shared
   room context across all tabs and frames the room on the player map without changing fog.
   Structured room authoring: dmObjects, dmStatus, dmNotes, dmHandouts, dmEnvironment,
   dmSpells, dmDiagnostics. */
let DM=null,DMROOM=null,CONFIRM=false,dmRowsKey='',dmRows,dmFogQuery='',dmLocQuery='',dmLocOpen=false,dmLocRoom=null,dmIntQuery='',dmIntModOnly=false,dmInspect=null,dmActiveTab='map',dmPrefs={},dmTabScroll={},dmObjIndex=new Map(),dmCtx=null;
const DM_LAYER_CATS=[
 {id:'interactive',label:'Interactive & Doors',defaultOpen:true},
 {id:'spells',label:'Spell Effects',defaultOpen:true},
 {id:'architecture',label:'Architecture & Openings',defaultOpen:false},
 {id:'furniture',label:'Furniture & Props',defaultOpen:false},
 {id:'terrain',label:'Terrain & Vegetation',defaultOpen:false},
 {id:'overhead',label:'Overhead & Roofs',defaultOpen:false},
 {id:'lighting',label:'Lighting & Effects',defaultOpen:false}
];
const DM_LAYER_LABEL=Object.fromEntries(DM_LAYER_CATS.map(c=>[c.id,c.label]));
function dmLayerOf(item){
 if(item?.layer&&DM_LAYER_LABEL[item.layer])return item.layer;
 const k=((item?.kind||'')+' '+(item?.name||'')+' '+(item?.id||'')).toLowerCase();
 if(/\b(roof|canopy|chandelier|overhead|ceiling)\b/.test(k))return 'overhead';
 if(/\b(spell|ward|aura|zone)\b/.test(k))return 'spells';
 if(/\b(torch|brazier|candle|lantern|lamp|light)\b/.test(k))return 'lighting';
 if(/\b(grass|bush|tree|shrub|vine|terrain|water|fountain|vegetation|hawthorn)\b/.test(k))return 'terrain';
 if(/\b(window|wall|arch|pillar|column|masonry|partition)\b/.test(k)&&!/secret/.test(k))return 'architecture';
 if(/\b(table|chair|bench|stool|bed|desk|shelf|bookcase|chest|strongbox|crate|barrel|keg|cask|anvil|rug|carpet|painting|tapestry|banner|notice|rack|cauldron)\b/.test(k))return 'furniture';
 return 'interactive';
}
function dmIsModified(item){
 if(!item)return false;
 if(item.modified!=null)return !!item.modified;
 if(Array.isArray(item.effects)&&item.effects.length)return true;
 if(item.tone==='danger'||item.tone==='warn')return true;
 const st=String(item.status||'').trim().toLowerCase();
 return !!st&&st!=='intact'&&st!=='closed'&&st!=='undiscovered';
}
function dmResolveRoomFor(declRoom,item){
 if(item?.roomId){const found=scene?.rooms?.find(x=>x.id===item.roomId);if(found)return found}
 if(typeof item?.x==='number'&&typeof item?.y==='number'&&scene?.rooms?.length>1){
  const hit=scene.rooms.find(x=>inRects(shapeOf(x),item.x,item.y));
  if(hit)return hit;
 }
 return declRoom;
}
const DM_ACTIONS={
 providers:[],
 register(fn){
  if(typeof fn!=='function')return()=>{};
  this.providers.push(fn);
  return()=>{const i=this.providers.indexOf(fn);if(i>=0)this.providers.splice(i,1)};
 },
 resolve(target){
  const out=[];
  for(const fn of this.providers){
   try{
    const list=fn(target);
    if(Array.isArray(list))for(const it of list)if(it&&it.label)out.push(it);
   }catch(err){console.warn('DM_ACTIONS provider error:',err)}
  }
  return out;
 }
};
if(typeof registerSpellDmActions==='function')registerSpellDmActions();
MAP_TOOLS.register();
/* label: what an icon button says when pointed at, and to a screen reader */
const btn=(c,t,on=false,k='',label='')=>'<button type="button" data-c="'+(DMROOM?DMROOM+'>':'')+c+'" class="bwb-button bwb-ghost '+(on?'on ':'')+k+'"'+(label?' title="'+dmEscape(label)+'" aria-label="'+dmEscape(label)+'"':'')+'>'+t+'</button>';
const dmEscape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dmPrefsKey=()=>'bwb-dm:ui:'+(TRIP?'bwa:'+TRIP.plan.id:CFG.id);
const dmWhere=f=>(f.name||CFG.title)+(f.where===undefined?(f.level<0?' (underground)':''):(f.where?' ('+f.where+')':''));
const dmIcon=(d,s=14)=>'<svg width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
/* the picture on one of the table screen's own buttons, so both windows show the same icon */
const toolIcon=id=>dmIcon($(id).querySelector('svg').innerHTML,18);
/* filled icons from game-icons.net, CC BY 3.0: cast and reset by Delapouite, the weather by Lorc */
const dmGlyph=(d,s=18)=>'<svg class="bwb-glyph" width="'+s+'" height="'+s+'" viewBox="0 0 512 512" fill="currentColor" aria-hidden="true">'+d+'</svg>';
const dmGlyphs={
 cast:dmGlyph('<path d="m485.846 30-172.967 74.424 64.283 20.32-129.627 65.186 83.637 19.414-96.996 62.219 219.133-69.7-95.29-28.326L471.192 112.8l-72.115-15.024L485.846 30zm-280.46 45.766c-28.066-.117-49.926 56.532-57.726 90.607-11.26 49.19-14.529 83.515-.828 133.059l-17.348 4.798c-15.463-55.917-8.245-94.75 2.301-142.341 10.547-47.592 14.52-70.403-4.459-74.182C85.244 79.328 82.04 178.17 79.57 222.604c-1.396 25.808.71 57.017 6.54 77.552l-16.901 6.196c-14.43-53.35-6.657-97.957-1.693-150.77 2.493-15.582-1.787-25.677-19.102-25.166-15.833.467-27.015 143.362-13.275 179.041 8.713 53.061 31.247 130.572 10.955 152.766L18 494h205.973l19.986-28.592c23.08-5.008 28.42-19.86 37.023-33.787 25.291-40.946 82.384-83.166 129.114-99.226 21.142-7.51-21.912-48.546-53.836-32.782-55.005 27.162-81.646 56.298-117.772 38.295-55.855-27.834-47.245-100.648-35.861-162.83 6.141-33.544 40.41-89.602 7.156-98.824a21.158 21.158 0 0 0-4.396-.488z"/>',22),
 reset:dmGlyph('<path d="M263.09 50a205.803 205.803 0 0 0-35.857 3.13C142.026 68.156 75.156 135.026 60.13 220.233 45.108 305.44 85.075 391.15 160.005 434.41c32.782 18.927 69.254 27.996 105.463 27.553 46.555-.57 92.675-16.865 129.957-48.15l-30.855-36.768a157.846 157.846 0 0 1-180.566 15.797 157.846 157.846 0 0 1-76.603-164.274A157.848 157.848 0 0 1 235.571 100.4a157.84 157.84 0 0 1 139.17 43.862L327 192h128V64l-46.34 46.342C370.242 71.962 317.83 50.03 263.09 50z"/>',14),
 clear:dmGlyph('<path d="M320.063 19.72c-72.258 14.575-19.248 71.693-74.344 108.81 4.846-.49 9.746-.702 14.655-.624 16.288.26 32.785 3.72 48.594 10.72a126.431 126.431 0 0 1 14.25 7.405c12.107-47.476-37.103-96.38-3.158-126.31zM136.75 44.47c-40.76 61.357 36.984 64.33 24.406 129.405 17.407-21.255 41.17-35.9 67.156-42.313-25.006-42.138-94.4-41.924-91.562-87.093zm297.313 75.405c-32.547.872-45.475 46.314-96.594 36.22 21.35 17.42 36.034 41.25 42.467 67.31 42.306-24.92 42.053-94.466 87.282-91.624-13.43-8.92-24.06-12.15-33.158-11.905zm-177.97 26.656c-23.656.46-46.53 8.82-64.906 23.626l18.657 36.156L170 193.156a107.628 107.628 0 0 0-9.406 16.938c-8.726 19.708-11.002 40.59-7.78 60.344l44.78 2.125-34 30.312c10.798 20.622 28.414 37.852 51.406 48.03a107.842 107.842 0 0 0 9.313 3.626l24.53-38.25 9.095 43.814c27.3.075 53.737-10.387 73.593-29.188l-19.186-37.125 38.406 12.658a108.49 108.49 0 0 0 5.03-9.938c9.746-22.01 11.457-45.498 6.44-67.22l-37.626-1.75 27.687-24.718c-10.83-20.194-28.236-37.07-50.874-47.093a107.405 107.405 0 0 0-4.125-1.72l-25.874 40.313-9.906-47.75c-.5-.016-1-.023-1.5-.032-1.3-.02-2.61-.024-3.906 0zM133.407 186.5c-41.652.725-82.483 34.847-108.72 5.094 14.573 72.234 71.664 19.3 108.783 74.312-2.154-20.972.934-42.758 10.06-63.375a126.36 126.36 0 0 1 7.345-14.093c-5.822-1.47-11.642-2.038-17.47-1.937zm249.5 53.97a124.649 124.649 0 0 1-10.03 63.624l-.188.375a126.38 126.38 0 0 1-7.22 13.78c47.524 12.244 96.507-37.137 126.47-3.156-14.603-72.388-71.92-19.04-109.032-74.625zM136.53 283.405c-42.123 25.014-41.928 94.37-87.093 91.53 61.422 40.803 64.322-37.123 129.594-24.342-21.344-17.385-36.03-41.167-42.5-67.188zm219.064 48.906c-17.406 21.46-41.236 36.24-67.344 42.72 24.944 42.263 94.497 42.004 91.656 87.218 40.867-61.52-37.402-64.358-24.312-129.938zM193.406 360.72c-12.047 47.456 37.087 96.33 3.156 126.25 72.305-14.587 19.195-71.79 74.47-108.908-21.04 2.204-42.898-.9-63.594-10.062a126.43 126.43 0 0 1-14.032-7.28z"/>'),
 rain:dmGlyph('<path d="M305 19.438c-46.49 0-85.118 32.184-95.844 75.374l-4.656 18.75-11.813-15.28C179.864 81.69 160.21 70.75 137.844 70.75c-38.486 0-69.97 31.515-69.97 70.063 0 6.083 1.424 12.16 3.314 18.812l2.937 10.406-10.688 1.44c-24.95 3.297-44.374 24.6-44.374 50.56 0 28.264 22.848 51.126 51.062 51.126 18.228 0 34.287-9.818 43.313-24.28l6.968-11.157 8.22 10.218c15.42 19.07 38.945 31.343 65.343 31.343 30.613 0 56.55-16.175 71.31-40.686l7.94-13.188 8.03 13.156c8.978 14.675 24.76 24.22 43.28 24.22 14.95 0 28.317-6.327 37.626-16.5l6.47-7.063 6.905 6.624c12.575 12.055 29.132 19.375 47.845 19.375 38.486 0 69.938-31.485 69.938-70.033 0-38.547-31.365-69.468-69.938-69.468-2.974 0-5.754.17-8.625.53l-10.375 1.313-.125-10.47c-.61-54.307-44.804-97.656-99.25-97.656zm42.47 258.125a69.546 69.546 0 0 1-18.345 3.75l7.594 26.625 17.874-5.375-7.125-25zm-213.158 1.125 10.063 35.25 17.875-5.344-4.97-17.438c-8.218-3.173-15.918-7.404-22.968-12.47zm263 1.25 14.125 49.5 17.875-5.344-11.5-40.375c-7.104-.45-13.97-1.733-20.5-3.783zm-309.125 9.468a68.062 68.062 0 0 1-18.062 2.438c-.22 0-.436-.03-.656-.03l11.81 41.467 17.876-5.374-10.97-38.5zm131.97 5.125a100.72 100.72 0 0 1-18.532 3.126l8.97 31.438 17.874-5.375-8.314-29.19zm70.624 7.064-17.905 5.375 16.313 57.217 17.906-5.375-16.313-57.218zM366.72 345l-17.908 5.375 10.063 35.313 17.906-5.375L366.72 345zm-192.345 6.03-17.906 5.376 9 31.53 17.874-5.373-8.97-31.532zm66.22 15.126-17.907 5.375 16.937 59.44 17.906-5.376-16.936-59.438zm200.843.375-17.907 5.376 12.19 42.656 17.874-5.375-12.156-42.656zm-330.157 3.814-17.905 5.375 14.47 50.75 17.905-5.376-14.47-50.75zm207.907 30.937-17.875 5.345 15.875 55.688 17.875-5.375-15.875-55.657zm69.688 21.47-17.906 5.375 8.592 30.188 17.938-5.375-8.625-30.188zM195.47 425l-17.907 5.375 9.03 31.688 17.907-5.375L195.47 425zm270.25 26.625L447.81 457l10.5 36.844h19.438l-12.03-42.22zM137.843 463.53l-17.875 5.376 7.093 24.938H146.5l-8.656-30.313zm131.78 4.5-17.874 5.376 5.813 20.438H277l-7.375-25.813z"/>'),
 snow:dmGlyph('<path d="M208.406 21.47c-54.52 0-98.764 43.37-99.375 97.75l-.124 10.5-10.375-1.314c-2.84-.36-5.616-.53-8.624-.53-38.627 0-70.062 30.928-70.062 69.53 0 38.602 31.522 70.156 70.062 70.156 18.738 0 35.314-7.333 47.906-19.406l6.907-6.625 6.468 7.064c9.322 10.188 22.718 16.53 37.687 16.53 18.546 0 34.354-9.584 43.344-24.28l8.03-13.125 7.938 13.186c14.78 24.543 40.75 40.72 71.406 40.72 26.433 0 49.963-12.282 65.406-31.376l8.25-10.22 6.938 11.157c9.035 14.48 25.154 24.313 43.406 24.313 28.253 0 51.125-22.884 51.125-51.188 0-26-19.45-47.35-44.44-50.656l-10.686-1.406 2.937-10.406c1.892-6.66 3.314-12.756 3.314-18.844 0-38.602-31.523-70.156-70.063-70.156-22.396 0-42.064 10.95-54.905 27.562l-11.813 15.25-4.656-18.72c-10.74-43.247-49.448-75.467-96-75.467zM381.28 297.343l-18.03 4.844 7.03 26.218-26.217-7.03-4.844 18.062 26.217 7.03-19.187 19.188 13.188 13.188 19.187-19.188 7.03 26.22 18.064-4.845-7.033-26.217 26.22 7.03 4.843-18.03-26.22-7.032 19.19-19.186-13.22-13.22-19.188 19.188-7.03-26.218zm-272.06 17.062-7.032 26.22L83 321.437l-13.22 13.218 19.19 19.188-26.22 7 4.844 18.062 26.22-7.03-7.033 26.218 18.064 4.844 7.03-26.22 19.19 19.188 13.217-13.22-19.186-19.186 26.187-7.03-4.81-18.033-26.22 7 7.03-26.187-18.06-4.844zm135.936 47.625-3.844 35.69-28.968-21.158-11.03 15.094 28.967 21.156-32.81 14.532 7.56 17.062 32.845-14.53-3.844 35.718 18.564 2 3.844-35.688 29 21.156 11-15.093-29-21.158 32.843-14.53-7.56-17.094-32.814 14.53 3.844-35.687-18.594-2zm202.063 48.314-8.19 21.125-14.186-17.626-14.563 11.72 14.22 17.623-22.375 3.5 2.875 18.47 22.375-3.5-8.156 21.124 17.405 6.72 8.156-21.094L459 486.03l14.563-11.717-14.22-17.625 22.376-3.5-2.876-18.47-22.375 3.5 8.186-21.124-17.437-6.75z"/>'),
 storm:dmGlyph('<path d="M386.97 17.688c-.678 24.347-8.144 49.282-22.19 71.843-37.465 60.192-112.748 86.84-181.874 69.907 5.208-2.31 10.233-4.83 15.03-7.593 39.057-22.5 57.284-55.454 54.314-91.688-7.388 21.814-24.62 41.314-50.22 56.063-48.047 27.68-118.01 31.687-187.468 16.936v37.375c41.04 8.176 82.086 9.6 118.563 3.47.365.25.726.503 1.094.75l.093-.03 3.28 2.124c32.687 21.385 79.955 25.336 123.75 16.28 43.797-9.054 83.514-31.274 101.126-57.343l4-5.905 6.75 2.28c39.1 13.354 75.938 17.096 119.06 14.94.718-.056 1.442-.098 2.158-.157v-39.125c-36.865 3.595-75.212.762-111.407-9.032 9.5-26.66 10.5-54.67 3.94-81.093zM323.75 191.28c-17.796 9.052-37.843 15.86-58.625 20.157-31.336 6.48-64.594 7.087-94.688-.53L251.28 305l-93.06 20.375L457.874 495.97 348.53 319.936l58.064-14.968-82.844-113.69z"/>')
};
const dmIcons={
 map:dmIcon('<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/>'),
 environment:dmIcon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/>'),
 adventure:dmIcon('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>'),
 interactions:dmIcon('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>'),
 spells:dmIcon('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>'),
 dmnotes:dmIcon('<path d="M5 3h14v12l-6 6H5z"/><path d="M19 15h-6v6M9 8h6M9 12h4"/>'),
 full:dmIcon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',13),
 session:dmIcon('<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/>'),
 loc:dmIcon('<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',13),
 night:dmIcon('<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/>',13),
 light:dmIcon('<circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M5.6 5.6l1.4 1.4m10 10 1.4 1.4M3 12h2m14 0h2M5.6 18.4l1.4-1.4m10-10 1.4-1.4"/>',13),
 flame:dmIcon('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',14),
 plus:dmIcon('<path d="M12 5v14M5 12h14"/>',13)
};
const dmTabs=[
 ['map','Map'],
 ['environment','Environment'],
 ['adventure','Adventure'],
 ['interactions','Interactions'],
 ['spells','Spells'],
 ['dmnotes','Notes'],
 ['session','Session']
];
const dmSubHtml=(id,title,body,open,meta='')=>'<details class="bwb-sub" id="section-'+id+'"'+(open?' open':'')+'><summary><span>'+title+'</span>'+(meta?'<span class="bwb-sub-meta" id="'+id+'-meta">'+meta+'</span>':'')+'<span class="bwb-caret" aria-hidden="true"></span></summary><div class="bwb-sub-body" id="'+id+'">'+body+'</div></details>';
function dmSavePrefs(){try{localStorage.setItem(dmPrefsKey(),JSON.stringify(dmPrefs))}catch{}}
/* From DM_WIDE up there are no tabs: a small map on the left and every section beside it, in columns that scroll on their own.
   A narrower window shows one tab at a time. */
const dmColumns=[['adventure','dmnotes'],['interactions'],['spells','environment','session']];
const DM_WIDE=960;let dmWide=false;
const dmScroller=(d,id)=>d.getElementById(id==='map'?'panel-map':'dm-main');
/* fold a section of the wide window to its heading, or open it; kept with the DM's other preferences */
function dmFold(d,id,fold){
 const p=d.getElementById('panel-'+id);if(!p)return;
 p.classList.toggle('bwb-folded',fold);
 for(const b of p.querySelectorAll('[data-fold]'))b.setAttribute('aria-expanded',String(!fold));
 dmPrefs['fold:'+id]=fold;dmSavePrefs();
}
function dmSelectTab(d,id){
 const from=dmScroller(d,dmActiveTab),usable=t=>{const b=d.getElementById('tab-'+t);return b&&!b.hidden};
 if(from&&dmActiveTab)dmTabScroll[dmActiveTab]=from.scrollTop;
 if(!usable(id))id=dmWide?[dmActiveTab,'interactions','environment'].find(t=>t!=='map'&&usable(t))||'session':'map';
 dmActiveTab=id;dmPrefs.tab=id;dmSavePrefs();dmShowPanels(d);
 const to=dmScroller(d,id);if(to)to.scrollTop=dmTabScroll[id]||0;
 if(dmWide&&id!=='map')dmFold(d,id,false);
 if(dmWide&&id!=='map')d.getElementById('panel-'+id).scrollIntoView({block:'nearest'});
 if(id==='map'&&OV){OVT=-1;requestFrame()}
}
function dmShowPanels(d){
 for(const [tid] of dmTabs){
  const on=tid===dmActiveTab,b=d.getElementById('tab-'+tid),p=d.getElementById('panel-'+tid),off=tid==='map'?!on&&!dmWide:dmWide?b.hidden:!on;
  if(b&&b.getAttribute('aria-selected')!==String(on))b.setAttribute('aria-selected',String(on));
  if(p&&p.hidden!==off)p.hidden=off;
 }
 for(const col of d.querySelectorAll('.bwb-col'))col.hidden=[...col.children].every(p=>p.hidden);
 for(const pair of d.querySelectorAll('.bwb-col-pair'))pair.hidden=[...pair.children].every(c=>c.hidden);
 d.getElementById('dm-main').hidden=dmActiveTab==='map'&&!dmWide;
}
function dmLayout(d){
 dmMapSplit(d,dmPrefs.mapSplit??29);
 const wide=DM.innerWidth>=DM_WIDE;
 if(wide!==dmWide||d.body.classList.contains('bwb-wide')!==wide){
  dmWide=wide;d.body.classList.toggle('bwb-wide',wide);d.getElementById('tab-map').hidden=wide;
  OV=wide||ovOn();
  if(wide&&dmActiveTab==='map')dmSelectTab(d,'map');else dmShowPanels(d);
 }
 OVT=-1;
}
function dmMapSplit(d,percent,save=false){
 const width=d.getElementById('dm-work').clientWidth||DM.innerWidth;
 const min=Math.ceil(235/width*100),max=Math.max(min,Math.min(48,Math.floor((width-580)/width*100)));
 const at=clamp(Number.isFinite(percent)?percent:29,min,max);
 const split=d.getElementById('dm-map-split');
 split.setAttribute('aria-valuemin',min);split.setAttribute('aria-valuemax',max);split.setAttribute('aria-valuenow',at);
 d.body.style.setProperty('--bwb-map-width',at+'%');
 if(save){dmPrefs.mapSplit=at;dmSavePrefs()}
 OVT=-1;requestFrame();
}
function dmApplyFogFilter(d){
 const fq=dmFogQuery.trim().toLowerCase();
 for(const row of d.querySelectorAll('#room-visibility [data-room-label]'))row.hidden=!!fq&&!row.dataset.roomLabel.includes(fq);
}
function dmApplyLocFilter(d){
 const q=dmLocQuery.trim().toLowerCase();
 for(const grp of d.querySelectorAll('#dm-loc-list .bwb-loc-group')){
  let any=false;
  for(const it of grp.querySelectorAll('.bwb-loc-item')){
   const match=!q||it.dataset.locSearch.includes(q);
   it.hidden=!match;if(match)any=true;
  }
  grp.hidden=!any;
 }
}
function dmSetLocOpen(d,open){
 dmLocOpen=open;
 const menu=d.getElementById('dm-loc-menu'),trig=d.getElementById('dm-loc-trigger');
 if(menu)menu.hidden=!open;
 if(trig)trig.setAttribute('aria-expanded',open?'true':'false');
 if(open){
  dmLocQuery='';
  const inp=d.getElementById('dm-loc-search');
  if(inp){inp.value='';dmApplyLocFilter(d);inp.focus()}
 }
}
function dmEnsureMenuHost(d){
 let menu=d.getElementById('dm-ctx-menu');
 if(menu)return menu;
 if(d===document){
  // the look of this menu is written once, in dm.css. Every rule there belongs to .bwb-dm, which on the map holds nothing but the menu
  const css=d.createElement('style'),host=d.createElement('div');css.textContent=$('dmcss').textContent;d.head.appendChild(css);
  host.className='bwb-dm';host.style.display='contents';d.body.appendChild(host);
  menu=d.createElement('div');
  menu.id='dm-ctx-menu';menu.className='bwb-ctx-menu';menu.setAttribute('role','menu');menu.hidden=true;
  menu.addEventListener('contextmenu',e=>e.preventDefault());   // on Windows it follows the release that opened this menu
  menu.addEventListener('click',e=>{
   const btn=e.target.closest('[data-ctx-idx]');
   if(btn&&dmCtx&&dmCtx.doc===d)dmRunMenuItem(d,dmCtx.items[+btn.dataset.ctxIdx],dmCtx.target);
  });
  host.appendChild(menu);
 }
 return menu;
}
function dmCloseContextMenu(d,restoreFocus=false){
 if(!dmCtx)return;
 if(d&&dmCtx.doc!==d)return;
 const targetDoc=d||dmCtx.doc;
 const menu=targetDoc?.getElementById?.('dm-ctx-menu'),opener=dmCtx.opener;
 if(menu){menu.hidden=true;menu.innerHTML=''}
 if(opener?.classList?.contains('bwb-kebab'))opener.setAttribute('aria-expanded','false');
 dmCtx=null;
 if(restoreFocus&&opener?.isConnected)opener.focus({preventScroll:true});
}
function dmRunMenuItem(d,item,target){
 dmCloseContextMenu(d,false);
 if(!item||item.disabled)return;
 if(typeof item.run==='function'){if(target?.room)atFloorOf(target.room,()=>item.run(target));else item.run(target);drawDM();return}
 if(item.hit){
  const r=scene.rooms.find(x=>x.id===item.room)||target?.room;
  if(r)atFloorOf(r,()=>{
   const o=inRoom(r,()=>(r.hits?.()||[]).find(x=>x&&String(x.id)===String(item.hit)));
   if(o?.click&&hitVisible({...o,room:r}))runHit({...o,room:r},o.click,o.x,o.y);
  });
  drawDM();return;
 }
 if(item.cmd)command(item.cmd);
}
function dmOpenContextMenu(d,title,status,target,baseItems,x,y,opener=null){
 dmCloseContextMenu(dmCtx?.doc||d,false);
 if(dmLocOpen&&DM&&!DM.closed)dmSetLocOpen(DM.document,false);
 if(target&&typeof target==='object')target.doc=d;
 const extra=target?.room?atFloorOf(target.room,()=>DM_ACTIONS.resolve(target)):DM_ACTIONS.resolve(target);
 const seenLabels=new Set();
 const items=[...baseItems,...extra].filter(it=>{if(!it)return false;const k=(it.label||'').toLowerCase();if(k&&seenLabels.has(k))return false;if(k)seenLabels.add(k);return true});
 if(!items.length)return;
 const menu=dmEnsureMenuHost(d);if(!menu)return;
 dmCtx={doc:d,items,target,opener};
 if(opener?.classList?.contains('bwb-kebab'))opener.setAttribute('aria-expanded','true');
 let html='<div class="bwb-ctx-head"><span class="bwb-ctx-title">'+dmEscape(title)+'</span>'+(status?'<span class="bwb-obj-status">'+dmEscape(status)+'</span>':'')+'</div>';
 let lastGroup='';
 items.forEach((it,idx)=>{
  const grp=it.group||'';
  if(grp&&grp!==lastGroup){
   if(idx>0)html+='<div class="bwb-ctx-sep" role="separator"></div>';
   html+='<div class="bwb-ctx-group">'+dmEscape(grp)+'</div>';
   lastGroup=grp;
  }else if(it.separator&&idx>0)html+='<div class="bwb-ctx-sep" role="separator"></div>';
  const cls='bwb-ctx-item'+(it.active?' active':'')+(it.danger?' danger':'');
  html+='<button type="button" role="menuitem" class="'+cls+'" data-ctx-idx="'+idx+'"'+(it.cmd?' data-c="'+dmEscape(it.cmd)+'"':'')+(it.disabled?' disabled':'')+'><span>'+dmEscape(it.label)+'</span>'+(it.active?'<span class="bwb-ctx-check" aria-hidden="true">\u2713</span>':'')+'</button>';
 });
 menu.innerHTML=html;
 menu.hidden=false;
 const win=d.defaultView||window;
 const w=menu.offsetWidth,h=menu.offsetHeight,vw=win.innerWidth,vh=win.innerHeight;
 const left=Math.max(8,Math.min(x,vw-w-8)),top=Math.max(8,Math.min(y,vh-h-8));
 menu.style.left=left+'px';menu.style.top=top+'px';
 const first=menu.querySelector('.bwb-ctx-item:not(:disabled)');
 first?.focus({preventScroll:true});
}
/* dmObjIndex holds the objects on this floor, made new for each question, and the rows on the Interactions tab (row:true), whose menus must keep working. */
function dmRefreshFloorObjIndex(){
 if(!scene)return;
 for(const [key,v] of dmObjIndex)if(!v.row)dmObjIndex.delete(key);
 for(const r of scene.rooms)inRoom(r,()=>{
  const list=typeof r.dmObjects==='function'?r.dmObjects():(Array.isArray(r.dmObjects)?r.dmObjects:[]);
  list.forEach((item,idx)=>{
   if(!item)return;
   const tr=dmResolveRoomFor(r,item);
   dmObjIndex.set(tr.id+':'+String(item.id||('obj'+idx)),{r:tr,item:{...item,cmdRoom:item.cmdRoom||r.id}});
  });
 });
}
function dmHitBoxScore(wx,wy,x,y,w,h,rot=0,r=null){
 if(typeof x!=='number'||typeof y!=='number')return null;
 if(typeof r==='number'&&r>0){
  const rad=Math.max(r,26),d=Math.hypot(wx-x,wy-y);
  return d<=rad?{area:Math.PI*rad*rad,dist:d}:null;
 }
 const hw=Math.max((w||0)/2,26),hh=Math.max((h||0)/2,26);
 const dx=wx-x,dy=wy-y,c=Math.cos(-(rot||0)),s=Math.sin(-(rot||0));
 const lx=dx*c-dy*s,ly=dx*s+dy*c;
 if(Math.abs(lx)<=hw&&Math.abs(ly)<=hh)return{area:4*hw*hh,dist:Math.hypot(dx,dy)};
 return null;
}
function dmFindObjectAt(wx,wy){
 dmRefreshFloorObjIndex();
 let best=null;
 const consider=(score,cand)=>{
  if(!score)return;
  if(!best||score.area<best.score.area-1||(Math.abs(score.area-best.score.area)<=1&&score.dist<best.score.dist))best={score,cand};
 };
 for(const [key,{r,item,row}] of dmObjIndex){
  if(row||!scene.rooms.includes(r))continue;
  const w=Array.isArray(item.size)?item.size[0]:item.w,h=Array.isArray(item.size)?item.size[1]:item.h;
  consider(dmHitBoxScore(wx,wy,item.x,item.y,w,h,item.rot||0,item.r),{kind:'dm',r,id:key.slice(r.id.length+1)});
 }
 for(const r of scene.rooms){
  const hits=inRoom(r,()=>(r.hits?.()||[]).filter(Boolean));
  for(const o of hits){
   consider(dmHitBoxScore(wx,wy,o.x,o.y,o.w,o.h,o.rot||0,o.r),{kind:'hit',r,o});
  }
 }
 return best?.cand||null;
}
function dmOpenWorldContextMenu(d,wx,wy,cx,cy){
 const trip=TRIP_TOOLS.at(d,wx,wy);if(trip)return TRIP_TOOLS.menu(d,trip,cx,cy);
 const point=[wx,wy],mark=MAP_TOOLS.at(d,wx,wy);
 if(mark){dmOpenContextMenu(d,mark.kind==='note'?'DM note':mark.text||'Marker','',{kind:'map-item'},[...MAP_TOOLS.itemActions(mark,d),...MAP_TOOLS.worldActions(d,wx,wy)],cx,cy);return true}
 const found=dmFindObjectAt(wx,wy)||throughOpening(wx,wy,()=>{const o=dmFindObjectAt(wx,wy);return o&&hitVisible({room:o.r,x:wx,y:wy,door:o.o?.door})?o:null});   // what the fog down there hides stays hidden
 if(found){
  if(found.kind==='dm'){dmOpenObjectMenu(d,found.r.id,found.id,cx,cy,null,point);return true}
  const rec=dmObjIndex.get(found.r.id+':'+found.o.id)||[...dmObjIndex.values()].find(v=>v.item.envId&&v.item.hitId===found.o.id);   // or the destructible object this is a click on
  if(rec&&!rec.row){dmOpenObjectMenu(d,rec.r.id,String(rec.item.id??found.o.id),cx,cy,null,point);return true}
  const item=dmHitToObject(found.r,found.o);
  const target={kind:'object',id:String(found.o.id),room:found.r,scene:sceneOf(found.r.id),point,object:item,state:ALL.rooms[found.r.id]};
  dmOpenContextMenu(d,item.name,item.status||'',target,dmObjectActions(found.r,item),cx,cy);
  return true;
 }
 if(typeof BWB_SPELLS==='object'){
  const sp=BWB_SPELLS.at(scene.id,wx,wy).at(-1);
  if(sp){
   const meta=[spellRoomName(sp),spellSummaryMeta(sp)].filter(Boolean).join(' \u00b7 ');
   dmOpenContextMenu(d,sp.label||sp.id,meta,{kind:'spell',id:sp.id,room,scene,point,spell:sp},[],cx,cy);
   return true;
  }
 }
 const r=scene.rooms.find(x=>inRects(shapeOf(x),wx,wy));
 if(r){dmOpenRoomMenu(d,r,cx,cy,null,point);return true}
 dmOpenContextMenu(d,'Map','',{kind:'map',point},[],cx,cy);return true;
}
function dmObjectActions(r,item){
 const cmdRoomId=item?.cmdRoom||r.id;
 const prefix=scene.rooms.length>1||!scene.rooms.includes(r)?cmdRoomId+'>':'';
 return (item.actions||[]).filter(Boolean).map(a=>({
  ...a,
  room:cmdRoomId,
  cmd:a.cmd?(a.cmd.includes('>')?a.cmd:prefix+a.cmd):undefined
 }));
}
function dmEnsureInspectHost(d){
 let host=d.getElementById('dm-inspect-card');
 if(host)return host;
 if(d===document){
  if(!d.getElementById('bwb-map-inspect-css')){
   const st=d.createElement('style');st.id='bwb-map-inspect-css';
   st.textContent=
    '#dm-inspect-card.bwb-map-inspect{position:fixed;right:14px;bottom:56px;z-index:21;width:min(340px,calc(100vw - 28px));padding:10px 12px;border-radius:10px;background:#141a24f2;border:1px solid #2b3545;box-shadow:0 12px 32px rgba(0,0,0,.62);font:12.5px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;color:#e6eaf2}'+
    '#dm-inspect-card .bwb-inspect-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:6px;border-bottom:1px solid #232c3a;margin-bottom:6px}'+
    '#dm-inspect-card .bwb-inspect-title{font-weight:700;color:#f3f6fb;font-size:13px}'+
    '#dm-inspect-card .bwb-kebab{border:1px solid #2e3b50;background:transparent;color:#b8c3d6;border-radius:6px;padding:1px 7px;cursor:pointer;font-size:14px}'+
    '#dm-inspect-card .bwb-inspect-summary{margin:0 0 6px;color:#b8c3d6;font-size:12px}'+
    '#dm-inspect-card .bwb-inspect-dl{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;font-size:12px}'+
    '#dm-inspect-card .bwb-inspect-dl dt{color:#8090a8;font-weight:600}#dm-inspect-card .bwb-inspect-dl dd{margin:0;color:#e6eaf2}';
   d.head.appendChild(st);
  }
  host=d.createElement('div');host.id='dm-inspect-card';host.className='bwb-map-inspect';host.hidden=true;
  host.addEventListener('click',e=>{if(e.target.closest('#dm-inspect-close'))dmCloseInspect(d)});
  d.body.appendChild(host);
 }
 return host;
}
function dmShowInspect(info,targetDoc){
 if(!info)return;
 const d=targetDoc||(DM&&!DM.closed?DM.document:document);
 dmInspect={info,doc:d};
 const host=dmEnsureInspectHost(d);
 if(!host)return;
 const p=info.physical;
 const rows=Array.isArray(info.rows)?info.rows.slice():[];
 if(!rows.length){
  if(info.room)rows.push(['Room',info.room]);
  if(info.layer)rows.push(['Layer',DM_LAYER_LABEL[info.layer]||info.layer]);
  if(info.status)rows.push(['State',info.status]);
  if(info.protection)rows.push(['Protection',info.protection]);
 }
 if(p){
  const comps=(p.components||[]).map(c=>`${Math.round(c.share*100)}% ${c.id}${c.part?' ('+c.part+')':''}`).join(', ');
  if(comps)rows.push(['Composition',comps]);
  const flam=['Inert','Scorches','Combustible','Highly flammable','Volatile'][p.flammability]??String(p.flammability);
  rows.push(['Flammability',flam]);
  rows.push(['Breakability',p.breakability||'—']);
  if(p.referenceAC!=null)rows.push(['Reference AC',String(p.referenceAC)]);
  if(p.damage?.immune?.length)rows.push(['Immune',p.damage.immune.join(', ')]);
 }else if(info.material)rows.push(['Material',info.material]);
 host.innerHTML=
  '<div class="bwb-inspect-head"><span class="bwb-inspect-title">'+dmEscape(info.name||'Inspect')+'</span>'+
  '<button type="button" class="bwb-kebab" id="dm-inspect-close" aria-label="Close inspect">\u00d7</button></div>'+
  (info.summary?'<p class="bwb-inspect-summary">'+dmEscape(info.summary)+'</p>':'')+
  (rows.length?'<dl class="bwb-inspect-dl">'+rows.map(([k,v])=>'<dt>'+dmEscape(k)+'</dt><dd>'+dmEscape(v)+'</dd>').join('')+'</dl>':'');
 host.hidden=false;
}
function dmCloseInspect(d){
 const target=d||dmInspect?.doc||DM?.document;
 dmInspect=null;
 const host=target?.getElementById?.('dm-inspect-card');
 if(host){host.hidden=true;host.innerHTML=''}
}
function dmOpenObjectMenu(d,roomId,objId,x,y,opener=null,point=null){
 const rec=dmObjIndex.get(roomId+':'+objId)||[...dmObjIndex.values()].find(v=>String(v.item.id||v.item.envId)===String(objId));
 if(!rec)return;
 const{r,item}=rec;
 const actions=dmObjectActions(r,item);
 if((item.inspect||item.material)&&DM&&!DM.closed&&d===DM.document){
  actions.push({label:'Inspect',group:'Details',run:()=>dmShowInspect(item.inspect||{name:item.name,room:r.name||r.id,layer:dmLayerOf(item),status:item.status,protection:item.protection,material:item.material})});
 }
 const target={kind:'object',id:String(item.id||objId),room:r,scene:sceneOf(r.id),point,object:item,state:ALL.rooms[item.cmdRoom||r.id]};
 const statusLabel=item.status&&!/^intact$/i.test(String(item.status).trim())?item.status:'';
 dmOpenContextMenu(d,item.name,statusLabel,target,actions,x,y,opener);
}
function dmOpenRoomMenu(d,r,x,y,opener=null,point=null){
 if(!r)return;
 const many=scene.rooms.length>1,seen=revealed(r);
 const items=[];
 if(fogOn())items.push({label:seen?'Conceal room':'Reveal room',cmd:(many?r.id+'>fog':'fog'),active:seen});
 items.push({label:'Focus & frame on map',run:()=>{dmLocRoom=r.id;goTo(r.id,()=>frameRoom(r))}});
 const rec=DM&&!DM.closed?dmRows?.byRoom?.get(r.id):null;   // these two open a tab of the DM window
 if(rec?.objItems?.length||rec?.puzzles)items.push({label:'Inspect interactions',run:()=>{dmLocRoom=r.id;if(DM&&!DM.closed)dmSelectTab(DM.document,'interactions');drawDM()}});
 if(rec?.notes||rec?.status||rec?.clues)items.push({label:'View adventure notes',run:()=>{dmLocRoom=r.id;if(DM&&!DM.closed)dmSelectTab(DM.document,'adventure');drawDM()}});
 items.push({label:'Reset room',cmd:many?r.id+'>reset':'reset',danger:true,separator:true});
 const target={kind:'room',id:r.id,room:r,scene,point,revealed:seen,state:ALL.rooms[r.id]};
 dmOpenContextMenu(d,r.name||r.id,fogOn()?(seen?'Revealed':'Concealed'):'',target,items,x,y,opener);
}
const DM_PLAIN_DOOR_RE=/^(?:open|close|open\s*\/\s*close)$/i;
function dmShowInInteractions(item){
 const acts=Array.isArray(item?.actions)?item.actions.filter(a=>a&&!a.disabled):[];
 if(!acts.length)return false;
 return acts.some(a=>{
  const cmd=String(a.cmd||'');
  if(/^env:(?:extinguish|restore):/.test(cmd))return false;
  if(DM_PLAIN_DOOR_RE.test(String(a.label||'').trim()))return false;
  return true;
 });
}
function dmRenderObjectRow(r,item,idx,showRoom=false){
 const objId=String(item.id||item.hitId||('row'+idx));
 dmObjIndex.set(r.id+':'+objId,{r,item,row:true});
 const tone=item.tone?' '+item.tone:'';
 const rawStatus=String(item.status||'').trim();
 const showStatus=item.condition||(rawStatus&&!/^intact$/i.test(rawStatus));
 const statusText=showStatus?(item.condition?item.condition+(rawStatus&&rawStatus!==item.condition&&!/^intact$/i.test(rawStatus)?' \u00b7 '+rawStatus:''):rawStatus):'';
 const metaParts=[];
 if(showRoom)metaParts.push(r.name||r.id);
 if(item.protection)metaParts.push(item.protection);
 if(Array.isArray(item.effects)&&item.effects.length)metaParts.push(item.effects.join(', '));
 const actions=dmObjectActions(r,item);
 const primary=actions.find(a=>a.primary)||(actions.length===1?actions[0]:null);
 const hasMenu=actions.length>1||(actions.length===1&&!primary)||DM_ACTIONS.providers.length>0||!!(item.inspect||item.material);
 const primaryBtn=primary?(primary.hit
  ?'<button type="button" class="bwb-button bwb-ghost'+(primary.active?' on':'')+'" data-c="@object" data-room="'+dmEscape(item.cmdRoom||r.id)+'" data-object="'+dmEscape(primary.hit)+'">'+dmEscape(primary.label)+'</button>'
  :'<button type="button" class="bwb-button bwb-ghost'+(primary.active?' on':'')+(primary.danger?' danger':'')+'" data-c="'+dmEscape(primary.cmd)+'">'+dmEscape(primary.label)+'</button>')
  :'';
 const kebabBtn=hasMenu?'<button type="button" class="bwb-kebab" data-kebab-room="'+dmEscape(r.id)+'" data-kebab-obj="'+dmEscape(objId)+'" aria-haspopup="menu" aria-expanded="false" aria-label="More actions for '+dmEscape(item.name)+'" title="More actions">\u22ef</button>':'';
 const allCmds=actions.map(a=>a.cmd).filter(Boolean).join(' ');
 const searchKey=dmEscape((item.name+' '+rawStatus+' '+(item.protection||'')+' '+(r.name||r.id)+' '+(item.material||'')).toLowerCase());
 const modFlag=dmIsModified(item)?'1':'0';
 return '<div class="bwb-obj-row" data-ctx-room="'+dmEscape(r.id)+'" data-ctx-obj="'+dmEscape(objId)+'" data-int-search="'+searchKey+'" data-int-mod="'+modFlag+'"'+(allCmds?' data-ctx-cmds="'+dmEscape(allCmds)+'"':'')+'>'+
  '<div class="bwb-obj-main"><span class="bwb-obj-name">'+dmEscape(item.name)+'</span>'+
  (statusText?'<span class="bwb-obj-status'+tone+'">'+dmEscape(statusText)+'</span>':'')+
  (metaParts.length?'<span class="bwb-obj-meta">'+dmEscape(metaParts.join(' \u00b7 '))+'</span>':'')+
  '</div>'+
  (primaryBtn||kebabBtn?'<div class="bwb-obj-actions">'+primaryBtn+kebabBtn+'</div>':'')+
  '</div>';
}
function dmApplyIntFilter(d){
 const q=dmIntQuery.trim().toLowerCase(),mod=dmIntModOnly,filtering=!!q||mod;
 const inp=d.getElementById('int-filter');if(inp&&inp.value!==dmIntQuery)inp.value=dmIntQuery;
 const modBtn=d.getElementById('int-mod-only');
 if(modBtn){modBtn.classList.toggle('on',mod);modBtn.setAttribute('aria-pressed',mod?'true':'false')}
 let totalVisible=0;
 for(const cat of d.querySelectorAll('#objects .bwb-layer-cat')){
  const rows=[...cat.querySelectorAll('.bwb-obj-row')];
  let vis=0;
  for(const row of rows){
   const ok=(!q||(row.dataset.intSearch||'').includes(q))&&(!mod||row.dataset.intMod==='1');
   row.hidden=!ok;
   if(ok)vis++;
  }
  cat.hidden=vis===0;
  const meta=cat.querySelector('.bwb-sub-meta');
  if(meta)meta.textContent=filtering&&vis!==rows.length?`${vis} / ${rows.length}`:String(rows.length);
  if(filtering){if(vis>0)cat.open=true}
  else{const key=cat.dataset.key,def=cat.dataset.defaultOpen==='1';cat.open=dmPrefs[key]??def}
  totalVisible+=vis;
 }
 const empty=d.getElementById('int-empty');
 if(empty)empty.hidden=totalVisible>0||!d.querySelector('#objects .bwb-obj-row');
}
function dmHitToObject(r,o){
 const rawLabel=o.label||String(o.id).replace(/([a-z])([A-Z0-9])/g,'$1 $2').replace(/[_-]/g,' ').replace(/^./,c=>c.toUpperCase());
 const key=(rawLabel+' '+o.id).toLowerCase(),hitId=String(o.id);
 if(o.status)return{name:rawLabel,hitId,status:o.status,tone:o.tone||'',actions:[]};
 const enabled=o.click&&hitVisible({...o,room:r});
 if(!enabled){
  const st=o.drag?'Drag on map':!o.click?'Inspect':/lock/.test(key)?'Locked':'Hidden';
  return{name:rawLabel,hitId,status:st,tone:st==='Hidden'||st==='Locked'?'warn':'',actions:[]};
 }
 let verb=o.action;
 if(!verb){
  if(/secret|hidden|bookshelf|passage|crypt|hatch/.test(key))verb='Discover';
  else if(/door|gate|portcullis|chest|lid/.test(key))verb=/open/.test(key)?'Close':/clos|shut/.test(key)?'Open':'Open / Close';
  else if(/lever|switch/.test(key))verb='Pull';
  else if(/valve|wheel|dial|pillar/.test(key))verb='Turn';
  else if(/hearth|torch|brazier|candle|lantern|fire|cauldron/.test(key))verb='Toggle';
  else if(/clue|plaque|inscription|note|book|scroll|sign/.test(key))verb='Inspect';
  else verb='Use';
 }
 return{name:rawLabel,hitId,status:o.state||'',tone:o.tone||'',actions:[{hit:hitId,label:verb}]};
}
/* The next map of an adventure takes this window over: it stays where it is, and nothing here listens to it any more */
let dmListening=null;
function releaseDM(){
 if(!DM||DM.closed)return null;
 const w=DM;dmCloseContextMenu(dmCtx?.doc,false);w.document.querySelector('dialog[open]')?.close();dmListening?.abort();DM=null;return w;
}
/* The DM screen is a tab beside the map: Ctrl+Tab reaches it on every system, and Shift+D goes there and back. With two screens the DM drags the tab
   out of the window; it stays connected. A tab behind another one is not drawn by the browser, so either page may be the hidden one: see requestFrame.
   Firefox does not let a page bring another tab to the front. But a new tab always opens in front, and closing it leads back to the map, so that is how
   the two change places. Nothing is lost: everything the DM screen shows is kept here. Only a dialog with half a note in it stays open */
const dmBusy=()=>!!DM.document.querySelector('dialog[open]');
const showPlayers=()=>{if(document.hidden&&!dmBusy())DM.close();else window.top.focus()};
function openDM(given=null){
 if(!ready)return;
 if(DM&&!DM.closed){
  if(!DM.document.hidden){DM.focus();return}
  if(dmBusy()){DM.focus();say('A note is still open on the DM screen. Go to its tab.');return}
  releaseDM().close();
 }
 const adopted=!!given?.document;
 if(adopted)DM=given;
 else DM=window.open('','_blank');
 if(!DM){say('Pop-up blocked. Allow pop-ups for this page.');return}
 dmListening=new AbortController();const signal=dmListening.signal;
 const mark=document.querySelector('link[rel=icon]').href;
 const d=DM.document;d.head.innerHTML='<meta charset="utf-8"><title></title><link rel="icon" type="image/png" href="'+mark+'"><style>'+$('dmcss').textContent+'</style>';d.title='DM Screen: '+(TRIP?TRIP.plan.title:CFG.title);   // after the head is written, or it wipes the title
 d.body.className='bwb-dm';
 dmPrefs={};try{dmPrefs=JSON.parse(localStorage.getItem(dmPrefsKey()))||{}}catch{}
 const isOpen=(id,def)=>dmPrefs[id]??def;
 OVUser=false;dmWide=false;OV=ovOn();OVH=null;dmRowsKey='';dmFogQuery='';dmLocQuery='';dmLocOpen=false;dmLocRoom=null;dmTabScroll={};dmActiveTab=dmPrefs.tab||'map';
 if(!adopted)HOST?.acceptDrops(DM);
 const multiLoc=CFG.rooms.length>1||TRIP?.plan.places.length>1;
 const locHtml=multiLoc
  ?'<div class="bwb-loc-picker" id="dm-loc-picker">'+
    '<button type="button" class="bwb-loc-trigger" id="dm-loc-trigger" aria-haspopup="listbox" aria-expanded="false">'+dmIcons.loc+'<span class="bwb-loc-trigger-label" id="dm-loc-label"></span><span class="bwb-loc-chev" aria-hidden="true">\u25be</span></button>'+
    '<div class="bwb-loc-menu" id="dm-loc-menu" hidden><input id="dm-loc-search" class="bwb-field bwb-filter" type="search" placeholder="Search floors &amp; rooms\u2026"><div class="bwb-loc-list" id="dm-loc-list" role="listbox"></div></div>'+
   '</div>'
  :'';
 const panels={
  map:
   '<div class="bwb-toolbar"><span id="display-actions" class="bwb-btn-row"></span><span id="ovb" class="bwb-btn-row"></span></div>'+
   '<div id="ov" hidden><canvas id="ovc"></canvas><p id="ovk"></p></div>'+
   '<div id="map-tools"></div>'+
   dmSubHtml('fog','Room visibility','<div id="fog-filter-wrap"></div><div id="room-visibility"></div>',isOpen('fog',true),' '),
  environment:'<div id="environment"></div>',
  adventure:
   '<div id="adv-ctx" class="bwb-ctx-banner" hidden></div>'+
   '<div id="section-status" hidden><div id="status"></div></div>'+
   '<div id="section-notes" hidden><div id="notes"></div></div>'+
   dmSubHtml('clues','Handouts &amp; clues','',isOpen('clues',true)),
  interactions:
   '<div id="int-ctx" class="bwb-ctx-banner" hidden></div>'+
   '<div class="bwb-int-filters" id="int-filters" hidden>'+
    '<input id="int-filter" class="bwb-field bwb-filter" type="search" placeholder="Filter objects\u2026">'+
    '<button type="button" id="int-mod-only" class="bwb-button bwb-ghost" aria-pressed="false">Modified only</button>'+
   '</div>'+
   '<div id="section-objects" hidden><div id="objects"></div><p id="int-empty" class="bwb-int-empty" hidden>No matching objects.</p></div>'+
   '<div id="section-r" hidden><div id="r"></div></div>'+
   '<p id="int-none" class="bwb-int-empty" hidden>Nothing to operate here.</p>',
  spells:
   '<div id="spells"><div id="spells-picker"></div><div id="spells-active"></div></div>',
  dmnotes:'<div id="dm-notes"></div>',
  session:
   '<div id="session"></div>'+
   dmSubHtml('l','Activity log','',isOpen('l',true))+
   dmSubHtml('diag','Diagnostics','',isOpen('diag',true))
 };
 const folded=id=>dmPrefs['fold:'+id]===true;
 const panelActions=id=>id==='dmnotes'?'<button type="button" class="bwb-hdr-btn" data-note-do="new" title="New note" aria-label="New note">'+dmIcons.plus+'</button>':'';
 const panel=id=>'<section class="bwb-tabpanel'+(id==='map'?' bwb-scroll':folded(id)?' bwb-folded':'')+'" role="tabpanel" id="panel-'+id+'" aria-labelledby="tab-'+id+'" hidden>'+
  (id==='map'?'':'<div class="bwb-panel-title"><button type="button" class="bwb-panel-toggle" data-fold="'+id+'" aria-expanded="'+!folded(id)+'">'+dmIcons[id]+'<span class="bwb-panel-label">'+dmTabs.find(t=>t[0]===id)[1]+'</span></button><span class="bwb-panel-rule" aria-hidden="true"></span>'+(panelActions(id)?'<span class="bwb-panel-actions">'+panelActions(id)+'</span>':'')+'<button type="button" class="bwb-panel-chev" data-fold="'+id+'" aria-expanded="'+!folded(id)+'" aria-label="Toggle '+dmTabs.find(t=>t[0]===id)[1]+'"><span class="bwb-caret" aria-hidden="true"></span></button></div>')+panels[id]+'</section>';
 d.body.innerHTML=
  '<header class="bwb-header">'+
   '<div class="bwb-brand"><div class="bwb-brand-tile"><img src="'+mark+'" alt="" width="17" height="17"></div><h1 class="bwb-title">'+dmEscape(TRIP?TRIP.plan.title:CFG.title)+'</h1><span class="bwb-badge">DM</span></div>'+
   '<div class="bwb-header-controls">'+
    '<label class="bwb-light-ctl" for="torch" title="Flame intensity"><span class="bwb-ctl-icon">'+dmIcons.flame+'</span><input id="torch" type="range" min="0" max="1.3" step=".05" aria-label="Flame intensity"><span id="tl-val">100%</span></label>'+
    '<span id="time-ctl" title="Time of day, for the whole dungeon"></span>'+
    '<button type="button" class="bwb-button bwb-ghost" id="dm-players" title="Back to the players\' map (Shift+D)" aria-label="Back to the players\' map">'+dmIcons.map+'</button>'+
    '<button type="button" class="bwb-button bwb-ghost" id="dm-full" title="Full screen" aria-label="Full screen">'+dmIcons.full+'</button>'+
   '</div>'+
   (locHtml?'<div class="bwb-header-loc">'+locHtml+'</div>':'')+
  '</header>'+
  '<div class="bwb-work" id="dm-work"><nav class="bwb-tabs" role="tablist" aria-label="DM sections">'+
   dmTabs.map(([id,title])=>'<button type="button" class="bwb-tab" role="tab" id="tab-'+id+'" data-tab="'+id+'" aria-controls="panel-'+id+'" aria-selected="'+(id===dmActiveTab?'true':'false')+'">'+dmIcons[id]+'<span>'+title+'</span></button>').join('')+
  '</nav>'+
  panel('map')+'<div id="dm-map-split" role="separator" tabindex="0" aria-label="Map overview width" aria-orientation="vertical" aria-controls="panel-map"></div><main class="bwb-scroll" id="dm-main"><div class="bwb-col-pair bwb-scroll">'+dmColumns.slice(0,2).map(ids=>'<div class="bwb-col bwb-scroll">'+ids.map(panel).join('')+'</div>').join('')+'</div><div class="bwb-col bwb-scroll">'+dmColumns[2].map(panel).join('')+'</div></main></div>'+
  '<div id="dm-inspect-card" class="bwb-inspect-card" hidden></div>'+
  '<div id="dm-ctx-menu" class="bwb-ctx-menu" role="menu" hidden></div>'+
  '<img class="bwb-watermark" src="'+mark+'" alt="" width="44" height="44">';
 for(const id of ['fog','clues','l','diag']){
  const el=d.getElementById('section-'+id);if(!el)continue;
  el.addEventListener('toggle',()=>{dmPrefs[id]=el.open;dmSavePrefs()});
 }
 dmLayout(d);
 const split=d.getElementById('dm-map-split'),work=d.getElementById('dm-work');
 const currentSplit=()=>Number(split.getAttribute('aria-valuenow'));
 split.onpointerdown=e=>{if(e.button===0)split.setPointerCapture(e.pointerId)};
 split.onpointermove=e=>{
  if(!split.hasPointerCapture(e.pointerId))return;
  const box=work.getBoundingClientRect();dmMapSplit(d,Math.round((e.clientX-box.left)/box.width*100));
 };
 split.onlostpointercapture=()=>dmMapSplit(d,currentSplit(),true);
 split.onkeydown=e=>{
  const change={ArrowLeft:currentSplit()-2,ArrowRight:currentSplit()+2,Home:0,End:100};
  if(!Object.hasOwn(change,e.key))return;
  e.preventDefault();dmMapSplit(d,change[e.key],true);
 };
 d.getElementById('dm-players').onclick=showPlayers;
 d.getElementById('dm-full').onclick=()=>{const p=d.fullscreenElement?d.exitFullscreen():d.documentElement.requestFullscreen?.();p?.catch?.(()=>{})};
 const oc=d.getElementById('ovc');
 const hoverOverview=id=>{if(OVH!==id){OVH=id;paintOverview()}};
 oc.onmousemove=e=>{
  if(spellTarget){
   spellUpdateTargetPreview(...overviewPoint(e,oc));
   oc.style.cursor='crosshair';
   return;
  }
  const r=ovRoom(e,oc);hoverOverview(r?.id??null);oc.style.cursor=r&&fogOn()?'pointer':'default';
 };
 oc.onmouseleave=()=>hoverOverview(null);
 DM.addEventListener('resize',()=>{dmCloseContextMenu(d);dmLayout(d);drawDM();requestFrame()},{signal});
 DM.addEventListener('blur',()=>dmCloseContextMenu(d),{signal});
 for(const id of ['dm-main','panel-map'])d.getElementById(id).addEventListener('scroll',()=>dmCloseContextMenu(d),{passive:true});
 d.addEventListener('visibilitychange',()=>{dmCloseContextMenu(d);OVT=-1;renderingVisibilityChanged()},{signal});
 oc.onclick=e=>{
  const at=overviewPoint(e,oc);
  if(MAP_TOOLS.commit(...at,d))return;
  if(spellTarget){
   spellCommitTargetClick(...at);
   return;
  }
  if(MAP_TOOLS.openNote(d,...at))return;
  const trip=TRIP_TOOLS.at(d,...at);if(trip){TRIP_TOOLS.menu(d,trip,e.clientX,e.clientY);e.stopPropagation();return}
  const r=ovRoom(e,oc);if(r&&fogOn()){command(r.id+'>fog')};
 };
 let ovRightDown=null;
 oc.onpointerdown=e=>{if(e.button===2)ovRightDown={x:e.clientX,y:e.clientY}};
 oc.oncontextmenu=e=>{
  e.preventDefault();
  if(ovRightDown&&Math.hypot(e.clientX-ovRightDown.x,e.clientY-ovRightDown.y)>6){ovRightDown=null;return}
  ovRightDown=null;
  if(MAP_TOOLS.cancel())return;
  if(spellTarget){spellCancelTargeting();return}
  dmOpenWorldContextMenu(d,...overviewPoint(e,oc),e.clientX,e.clientY);
 };
 d.body.addEventListener('contextmenu',e=>{
  if(e.target.closest('#dm-ctx-menu')){e.preventDefault();return}
  const row=e.target.closest('.bwb-obj-row[data-ctx-room]');
  if(row){e.preventDefault();dmOpenObjectMenu(d,row.dataset.ctxRoom,row.dataset.ctxObj,e.clientX,e.clientY,row.querySelector('.bwb-kebab'));return}
  const spellEl=e.target.closest('[data-spell-id]');
  if(spellEl){
   e.preventDefault();
   const sid=spellEl.dataset.spellId,title=spellEl.dataset.spellName||sid,st=spellEl.dataset.spellStatus||'';
   dmOpenContextMenu(d,title,st,{kind:'spell',id:sid,room,scene,element:spellEl},[],e.clientX,e.clientY,spellEl.querySelector('.bwb-kebab'));
  }
 },{signal});

 d.addEventListener('keydown',e=>{
  if(e.target.closest?.('dialog[open]'))return;
  if(e.key==='Escape'&&MAP_TOOLS.cancel())return;
  if(dmCtx){
   const menu=d.getElementById('dm-ctx-menu');
   const items=[...menu.querySelectorAll('.bwb-ctx-item:not(:disabled)')];
   const i=items.indexOf(d.activeElement);
   if(e.key==='Escape'){e.preventDefault();dmCloseContextMenu(d,true);return}
   if(e.key==='ArrowDown'){e.preventDefault();items[(i+1+items.length)%items.length]?.focus();return}
   if(e.key==='ArrowUp'){e.preventDefault();items[(i-1+items.length)%items.length]?.focus();return}
   if(e.key==='Home'){e.preventDefault();items[0]?.focus();return}
   if(e.key==='End'){e.preventDefault();items[items.length-1]?.focus();return}
   if(e.key==='Enter'||e.key===' '){if(i>=0){e.preventDefault();items[i].click()}return}
   if(e.key==='Tab'){dmCloseContextMenu(d,false)}
  }
  if(e.shiftKey&&e.key.toLowerCase()==='d'&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.target.closest?.('input:not([type=range]),textarea,select,[contenteditable]')){e.preventDefault();showPlayers();return}
  if(e.key==='Escape'&&spellTarget){e.preventDefault();spellCancelTargeting();return}
  if((e.key==='r'||e.key==='R'||e.key==='e'||e.key==='E')&&spellTarget&&!d.activeElement?.matches?.('input,select,textarea')){e.preventDefault();spellRotateTarget(Math.PI/4);return}
  if((e.key==='q'||e.key==='Q')&&spellTarget&&!d.activeElement?.matches?.('input,select,textarea')){e.preventDefault();spellRotateTarget(-Math.PI/4);return}
  if(e.key==='Escape'&&dmSpellUi.open){dmSpellUi.open=false;drawDM();return}
  if(e.key==='Escape'&&dmInspect){dmCloseInspect(d);return}
  if(e.key==='Escape'&&dmLocOpen){dmSetLocOpen(d,false);d.getElementById('dm-loc-trigger')?.focus()}
  if(e.key==='Enter'&&d.activeElement?.id==='dm-loc-search'){
   const first=d.querySelector('#dm-loc-list .bwb-loc-item:not([hidden])');
   if(first)first.click();
  }
 },{signal});

 d.body.onclick=e=>{
  const ctxBtn=e.target.closest('[data-ctx-idx]');
  if(ctxBtn&&dmCtx){
   const it=dmCtx.items[+ctxBtn.dataset.ctxIdx];
   dmRunMenuItem(d,it,dmCtx.target);
   return;
  }
  const kebab=e.target.closest('[data-kebab-room]');
  if(kebab){
   const already=dmCtx&&dmCtx.opener===kebab;
   if(already){dmCloseContextMenu(d,true);return}
   const rect=kebab.getBoundingClientRect();
   dmOpenObjectMenu(d,kebab.dataset.kebabRoom,kebab.dataset.kebabObj,rect.right,rect.bottom+4,kebab);
   return;
  }
  const spellKebab=e.target.closest('[data-spell-kebab]');
  if(spellKebab){
   const already=dmCtx&&dmCtx.opener===spellKebab;
   if(already){dmCloseContextMenu(d,true);return}
   const sid=spellKebab.dataset.spellKebab,row=spellKebab.closest('[data-spell-id]');
   const rect=spellKebab.getBoundingClientRect();
   dmOpenContextMenu(d,row?.dataset.spellName||sid,row?.dataset.spellStatus||'',{kind:'spell',id:sid,room,scene,element:row},[],rect.right,rect.bottom+4,spellKebab);
   return;
  }
  const spellRem=e.target.closest('[data-spell-remove]');
  if(spellRem){BWB_SPELLS.remove(spellRem.dataset.spellRemove);return}
  if(e.target.closest('#dm-spell-trigger')){dmSpellUi.open=!dmSpellUi.open;if(dmSpellUi.open)dmSpellUi.query='';drawDM();if(dmSpellUi.open)d.getElementById('dm-spell-search')?.focus();return}
  const spellChoice=e.target.closest('[data-spell-pick]');
  if(spellChoice){dmSpellSelect(spellChoice.dataset.spellPick);drawDM();return}
  if(dmSpellUi.open&&!e.target.closest('#dm-spell-picker')){dmSpellUi.open=false;drawDM()}
  if(e.target.closest('#dm-spell-target')){
   if(spellTarget)spellCancelTargeting();
   else dmSpellStartTarget();
   return;
  }
  if(e.target.closest('#dm-spell-rot-l')){dmSpellStepAngle(-45);return}
  if(e.target.closest('#dm-spell-rot-r')){dmSpellStepAngle(45);return}
  if(dmCtx&&!e.target.closest('#dm-ctx-menu'))dmCloseContextMenu(d,false);
  if(e.target.closest('#dm-inspect-close')){dmCloseInspect(d);return}
  if(TRIP&&TRIP_TOOLS.click(e)){if(dmLocOpen)dmSetLocOpen(d,false);return}
  if(e.target.closest('#int-mod-only')){dmIntModOnly=!dmIntModOnly;dmApplyIntFilter(d);return}
  if(e.target.closest('#dm-loc-trigger')){dmSetLocOpen(d,!dmLocOpen);return}
  const locItem=e.target.closest('[data-loc]');
  if(locItem){
   const val=locItem.dataset.loc;
   dmSetLocOpen(d,false);
   if(val.startsWith('floor:')){
    const idx=+val.slice(6);
    dmLocRoom=null;
    if(SCENES[idx]&&SCENES[idx]!==scene)goTo(SCENES[idx].id,()=>fitMap());
    else fitMap();
    drawDM();
   }else if(val.startsWith('mark:')){
    const[,si,mi]=val.split(':'),sc=SCENES[si],m=sc?.cfg.landmarks?.[mi];
    if(m){dmLocRoom=null;const show=()=>frameBox(landmarkBox(m));if(sc!==scene)goTo(sc.id,show);else show();drawDM()}
   }else if(val.startsWith('room:')){
    const rid=val.slice(5),target=CFG.rooms.find(r=>r.id===rid);
    if(target){
     dmLocRoom=rid;
     goTo(rid,()=>frameRoom(target));
     drawDM();
    }
   }
   return;
  }
  if(dmLocOpen&&!e.target.closest('#dm-loc-picker'))dmSetLocOpen(d,false);
  const tab=e.target.closest('[data-tab]');
  if(tab){dmSelectTab(d,tab.dataset.tab);return}
  if(e.target.closest('.bwb-panel-actions [data-note-do="new"]')){if(dmWide)dmFold(d,'dmnotes',false);MAP_TOOLS.newNote(d);return}
  const fold=e.target.closest('[data-fold]');
  if(fold){dmFold(d,fold.dataset.fold,fold.getAttribute('aria-expanded')==='true');return}
  const b=e.target.closest('[data-c]');if(!b)return;
  if(b.dataset.c==='@object'){
   const r=scene.rooms.find(r=>r.id===b.dataset.room);
   if(r){const o=inRoom(r,()=>(r.hits?.()||[]).find(o=>o&&String(o.id)===b.dataset.object));
    if(o?.click&&hitVisible({...o,room:r}))runHit({...o,room:r},o.click,o.x,o.y)}
   drawDM();
  }else command(b.dataset.c);
 };
 d.body.oninput=e=>{
  if(filterInput(e))return;
  if(e.target.id==='torch'){
   LIGHT[scene.id]=torch=+e.target.value;
   const v=d.getElementById('tl-val');if(v)v.textContent=Math.round(torch*100)+'%';
   storeSoon();OVT=-1;requestFrame();
  }else if(e.target.id==='fog-filter'){dmFogQuery=e.target.value;dmApplyFogFilter(d)}
  else if(e.target.id==='dm-loc-search'){dmLocQuery=e.target.value;dmApplyLocFilter(d)}
  else if(e.target.id==='int-filter'){dmIntQuery=e.target.value;dmApplyIntFilter(d)}
  else if(e.target.id==='dm-spell-search'){dmSpellUi.query=e.target.value;dmApplySpellFilter(d)}
  else if(e.target.dataset?.spellOpt){dmSpellSetOpt(e.target.dataset.spellOpt,e.target.type==='checkbox'?e.target.checked:e.target.value)}
 };
 d.body.onchange=e=>{
  if(filterInput(e))return;
  if(e.target.dataset?.spellOpt){dmSpellSetOpt(e.target.dataset.spellOpt,e.target.type==='checkbox'?e.target.checked:e.target.value)}
 };
 d.getElementById('objects')?.addEventListener('toggle',e=>{
  const det=e.target;
  if(!det?.classList?.contains('bwb-layer-cat')||dmIntQuery.trim()||dmIntModOnly)return;
  const key=det.dataset.key;if(key){dmPrefs[key]=det.open;dmSavePrefs()}
 },true);
 drawDM();
}
/* One chronological undo list for spells, environmental destruction and room visibility. It is part of the saved progress, so an
   entry is plain data: {kind,id,label,at,data}. handle(kind,{live,undo,keep}) teaches it a kind:
     live(data): can this still be undone?   undo(data): do it   keep(data): may it be saved? (default yes)
   An entry that is no longer live is dropped, so Undo always means the newest change that still stands.
   push({kind,label,undo:fn}) also works, but a function cannot be saved and such an entry ends with the page. */
const BWB_UNDO=window.BWB_UNDO=(()=>{
 const LIMIT=64,kinds=new Map();let stack=[],running=false,grouped=null,queued=false;
 const live=e=>{try{return e.items?e.items.some(live):!!e.undo||!!kinds.get(e.kind)?.live(e.data)}catch{return false}};
 const run=e=>e.items?e.items.filter(live).reverse().map(run):e.undo?e.undo():kinds.get(e.kind).undo(e.data);
 const saved=e=>{
  const {kind,id,label,at}=e;
  if(e.items){const items=e.items.map(saved);return items.every(Boolean)?{kind,id,label,at,items}:null}
  return e.undo||kinds.get(kind)?.keep?.(e.data)===false?null:{kind,id,label,at,data:e.data};
 };
 const changed=()=>{
  if(stack.length>LIMIT)stack=stack.slice(-LIMIT);
  ALL.undo=stack.map(saved).filter(Boolean);
  if(ready&&!queued){queued=true;queueMicrotask(()=>{queued=false;if(ready)store()})}
 };
 const prune=()=>{const n=stack.length;while(stack.length&&!live(stack[stack.length-1]))stack.pop();if(stack.length!==n)changed()};
 const take=i=>{
  const [e]=stack.splice(i,1);running=true;
  try{const result=run(e);return{ok:true,kind:e.kind,id:e.id,label:e.label,result}}
  finally{running=false;changed();drawDM()}
 };
 const sound=e=>!!e&&typeof e==='object'&&typeof e.kind==='string'&&typeof e.label==='string'&&(e.items?Array.isArray(e.items)&&e.items.every(sound):kinds.has(e.kind)&&!!e.data&&typeof e.data==='object');
 return Object.freeze({
  handle(kind,h){kinds.set(kind,h)},
  push(entry){
   if(running||!entry||!(entry.data?kinds.has(entry.kind):typeof entry.undo==='function'))return;
   const item={kind:entry.kind||'action',id:entry.id??null,label:String(entry.label||'Action'),at:Date.now(),...(entry.data?{data:entry.data}:{undo:entry.undo})};
   if(grouped){grouped.push(item);return}
   stack.push(item);changed();
  },
  group(label,fn){
   if(running||grouped)return fn();
   const bucket=[];grouped=bucket;
   try{return fn()}
   finally{
    grouped=null;
    if(bucket.length===1)stack.push({...bucket[0],label:String(label||bucket[0].label)});
    else if(bucket.length)stack.push({kind:'group',id:null,label:String(label||'Action'),at:Date.now(),items:bucket});
    if(bucket.length)changed();
   }
  },
  /* run fn without recording undo: for changes that are meant to stay, such as flames a spell puts out */
  untracked(fn){const was=running;running=true;try{return fn()}finally{running=was}},
  /* forget entries, for example those of a room that has been reset. A group goes as a whole */
  drop(match){const hit=e=>e.items?e.items.some(hit):match(e),n=stack.length;stack=stack.filter(e=>!hit(e));if(stack.length!==n)changed()},
  remove(kind,id){this.drop(e=>e.kind===kind&&e.id===id)},
  peek(){prune();return stack.length?stack[stack.length-1]:null},
  list(){return stack.map(({kind,id,label,at})=>({kind,id,label,at}))},
  clear(){stack=[];changed()},
  undo(){prune();return stack.length?take(stack.length-1):null},
  /* the newest change of one kind, for callers that own that kind */
  undoLast(kind){for(let i=stack.length-1;i>=0;i--)if(stack[i].kind===kind){if(live(stack[i]))return take(i);stack.splice(i,1)}changed();return null},
  load(list){stack=(Array.isArray(list)?list:[]).filter(sound).slice(-LIMIT);changed()}
 });
})();
BWB_UNDO.handle('fog',{live:d=>Object.hasOwn(ALL.seen,d.room)&&!!ALL.seen[d.room]!==d.was,undo(d){ALL.seen[d.room]=d.was;OVT=-1;save();return{room:d.room,revealed:d.was}}});
BWB_UNDO.handle('spell',SPELL_UNDO);
BWB_UNDO.handle('map-tools',MAP_TOOLS.undo);
const CORE={...CORE_SKY,overview(){OV=!(OV&&ovOn());OVUser=OV&&scene.rooms.length===1;OVT=-1;if(OV&&DM&&!DM.closed)dmSelectTab(DM.document,'map');requestFrame()},fog(){const rid=room.id,was=!!ALL.seen[rid],name=room.name||rid;ALL.seen[rid]=!was;BWB_UNDO.push({kind:'fog',id:rid,label:(was?'Conceal ':'Reveal ')+name,data:{room:rid,was}});save()},undo(){BWB_UNDO.undo()},floor:i=>{dmLocRoom=null;goTo(SCENES[i].id)},resetfloor:resetFloor,fit:fitMap,grid:()=>setGrid(!gridOn),hideclue:hideClue,reset:resetRoom,resetall(a){CONFIRM=a===undefined;if(a==='yes')resetAll()},resettrip(a){CONFIRM=a===undefined&&'trip';if(a==='yes'&&TRIP){if(checkpoint())applyTripSave(TRIP.emptySave());else drawDM()}},checkpoint(){chooseCheckpoint()},exportsave(){exportSave(DM&&!DM.closed?DM.document:document)},importsave(a){if(a===undefined)chooseSave(DM&&!DM.closed?DM.document:document);else{const save=importing?.save;importing=null;if(a==='yes'&&save)applySave(save)}},adventures(){HOST?.leave()},room:i=>{const r=CFG.rooms[i];if(r){dmLocRoom=r.id;goTo(r.id,()=>frameRoom(r))}}};
function command(s){const i=s.indexOf('>'),r=i<0?room:CFG.rooms.find(x=>x.id===s.slice(0,i)),[c,...a]=s.slice(i+1).split(':');atFloorOf(r,()=>inRoom(r,()=>{const f=Object.hasOwn(CORE_SKY,c)?CORE_SKY[c]:r.commands?.[c]||CORE[c];if(!f)throw Error('Unknown DM command: '+c);f(...a.map(v=>/^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(v)?+v:v))}));drawDM()}
const dmRendered=new WeakMap();
function dmUpdate(node,html){
 if(!node||dmRendered.get(node)===html)return;
 const d=node.ownerDocument,active=d.activeElement,focused=node.contains(active);
 const controls=()=>[...node.querySelectorAll('button,input,select,textarea,a[href],summary')];
 const identity=e=>JSON.stringify([e.id,e.dataset.c,e.dataset.room,e.dataset.object,e.getAttribute('name'),e.tagName,e.matches('summary')?e.textContent:null]);
 const focusIndex=focused?controls().indexOf(active):-1;
 const opened=new Map([...node.querySelectorAll('details')].map(e=>[e.dataset.key||e.querySelector('summary')?.textContent,e.open]));
 node.innerHTML=html;dmRendered.set(node,html);
 for(const e of node.querySelectorAll('details')){const key=e.dataset.key||e.querySelector('summary')?.textContent;if(opened.has(key))e.open=opened.get(key)}
 if(focusIndex>=0){
  const next=controls(),match=next.find(e=>identity(e)===identity(active)&&!e.disabled);
  (match||next[focusIndex]||node.closest('details')?.querySelector('summary'))?.focus({preventScroll:true});
 }
}
const dmPlainText=value=>String(value??'').replace(/\s+/g,' ').trim();
function dmAuthored(d,r){
 const result={status:'',env:'',puzzles:'',notes:'',clues:'',spells:'',diag:''};
 const content=(field,key)=>{const value=typeof r[field]==='function'?r[field]():r[field];if(value)result[key]+=value};
 content('dmStatus','status');content('dmEnvironment','env');content('dmNotes','notes');content('dmHandouts','clues');content('dmSpells','spells');content('dmDiagnostics','diag');
 const legacy=r.dm?.();
 if(legacy){
  const t=d.createElement('template');t.innerHTML=legacy;
  let group='puzzles',leading=true,pendingHeading='',envFollow=false;
  const flushHeading=()=>{if(pendingHeading){result[group]+=pendingHeading;pendingHeading=''}};
  for(const node of t.content.childNodes){
   if(!node.textContent.trim()&&!node.querySelector?.('img'))continue;
   const tag=node.nodeName;
   const text=dmPlainText(node.textContent);
   const title=/^H[1-6]$/.test(tag);
   if(title){group=/clue|handout|inscription/i.test(text)?'clues':'puzzles';leading=false;envFollow=false;pendingHeading=node.outerHTML;continue}
   const clue=node.matches?.('[data-c]')&&/(?:^|>)(?:clue|handout)(?::|$)/i.test(node.dataset.c);
   const envBtn=node.matches?.('[data-c]')&&/(?:^|>)(?:roof|roofs|canopy|canopies)(?::|$)/i.test(node.dataset.c);
   const status=leading&&tag==='DIV'&&!node.querySelector('[data-c]')&&
    (node.querySelector('b,.ok,.no')||/^[^:]{1,32}: .{1,80}$/.test(text));
   if(envBtn){pendingHeading='';envFollow=true;result.env+=node.outerHTML;leading=false;continue}
   if(envFollow&&tag==='DIV'&&!node.querySelector('[data-c]')){result.env+=node.outerHTML;envFollow=false;leading=false;continue}
   envFollow=false;
   if(clue){flushHeading();result.clues+=node.outerHTML}
   else if(status){result.status+=node.outerHTML}
   else{flushHeading();result[group]+=node.outerHTML??dmEscape(text)}
   leading=false;
  }
 }
 for(const k of Object.keys(result))if(result[k]){
  const t=d.createElement('template');t.innerHTML=result[k];
  for(const el of t.content.querySelectorAll('style,link,script'))el.remove();
  for(const el of t.content.querySelectorAll('[style]'))el.removeAttribute('style');
  for(const button of t.content.querySelectorAll('button'))button.classList.add('bwb-button','bwb-ghost');
  result[k]=t.innerHTML.trim();
 }
 return result;
}
const dmSpellUi={open:false,query:'',selectedId:null,opts:{}};
function dmSpellDefaults(def){
 return {
  segments:def.segments??4,
  variant:def.defaultVariant||null,
  colorName:def.defaultColor||null,
  castLevel:def.level??0,
  angleDeg:0
 };
}
function dmSpellOptsFor(def){
 if(!def)return {};
 if(!dmSpellUi.opts[def.id])dmSpellUi.opts[def.id]=dmSpellDefaults(def);
 return dmSpellUi.opts[def.id];
}
function dmSpellSelect(id){
 const def=BWB_SPELLS.get(id);if(!def)return;
 dmSpellUi.selectedId=def.id;dmSpellUi.open=false;dmSpellUi.query='';
 if(spellTarget)dmSpellStartTarget();
}
function dmSpellSetOpt(key,val){
 const def=BWB_SPELLS.get(dmSpellUi.selectedId);if(!def)return;
 const o=dmSpellOptsFor(def);
 if(['segments','castLevel','angleDeg'].includes(key)){
  const n=Number(val);if(Number.isFinite(n))o[key]=n;
 }else o[key]=val;
 if(spellTarget&&spellTarget.spellId===def.id){
  spellTarget.cfg={...spellTarget.cfg,...o,angle:(o.angleDeg||0)*Math.PI/180};
  spellTarget.angle=(o.angleDeg||0)*Math.PI/180;
  if(spellTarget.point)spellUpdateTargetPreview(spellTarget.point[0],spellTarget.point[1]);
 }
 drawDM();
}
function dmSpellStepAngle(deltaDeg){
 const def=BWB_SPELLS.get(dmSpellUi.selectedId);if(!def)return;
 const o=dmSpellOptsFor(def);
 o.angleDeg=((o.angleDeg||0)+deltaDeg+360)%360;
 if(spellTarget)spellRotateTarget(deltaDeg*Math.PI/180);
 else drawDM();
}
function dmSpellStartTarget(){
 const def=BWB_SPELLS.get(dmSpellUi.selectedId);if(!def)return;
 const o=dmSpellOptsFor(def);
 BWB_SPELLS.startTargeting({
  spellId:def.id,
  segments:o.segments,variant:o.variant,colorName:o.colorName,
  castLevel:o.castLevel,angle:(o.angleDeg||0)*Math.PI/180
 });
}
function dmApplySpellFilter(d){
 const q=dmSpellUi.query.trim().toLowerCase();
 for(const el of d.querySelectorAll('#dm-spell-list [data-spell-pick]')){
  el.hidden=!!q&&!(el.dataset.spellSearch||'').includes(q);
 }
}
function dmSpellFootprintLabel(def,o){
 const v=o.variant||def.defaultVariant||null;
 if(def.visual==='light'||def.visual==='continualFlame')return '20-ft bright + 20-ft dim';
 if(def.visual==='daylight')return '60-ft bright + 60-ft dim sunlight';
 if(def.visual==='dancingLights')return v==='humanoid'?'Medium humanoid · 10-ft dim':'4 orbs · 10-ft dim each';
 if(def.visual==='forcecage')return v==='box'?'10-ft solid cube':'20-ft barred cube';
 if(v==='sphere'||v==='hemisphere'||v==='ring')return `${def.radiusFt??10}-ft radius ${v}`;
 if(def.shape==='wall')return `${(o.segments??def.segments??4)*10}-ft wall (${o.segments??def.segments??4} \u00d7 10 ft)`;
 if(def.shape==='line')return `${def.lengthFt}\u00d7${def.widthFt}-ft line`;
 if(def.shape==='cube'||def.shape==='square')return `${spellEffectiveSizeFt(def,o)}-ft square`;
 const r=spellEffectiveRadiusFt(def,o);
 return `${r}-ft radius ${def.shape}`;
}
function dmRenderSpellsTab(d,extraHtml){
 const catalog=BWB_SPELLS.catalog().sort((a,b)=>a.level-b.level||a.name.localeCompare(b.name));   // by level, then by name
 if(!catalog.length)return;
 if(!catalog.some(s=>s.id===dmSpellUi.selectedId))dmSpellUi.selectedId=catalog[0].id;
 const def=BWB_SPELLS.get(dmSpellUi.selectedId)||catalog[0];
 const o=dmSpellOptsFor(def);
 const targeting=BWB_SPELLS.targetingState();
 const isTarget=!!targeting;
 const variant=o.variant||def.defaultVariant||null;
 const isWall=def.shape==='wall'&&variant!=='sphere'&&variant!=='hemisphere'&&variant!=='ring';
 const isDir=def.targeting==='line'||def.targeting==='cone'||isWall;

 const listHtml=catalog.map(s=>{
  const meta=s.level===0?'Cantrip':`Lv ${s.level}`;
  const sk=dmEscape((s.name+' '+s.school+' '+(s.category||'')+' '+s.shape+' '+(s.notes||'')).toLowerCase());
  return '<button type="button" class="bwb-loc-item" role="option" data-spell-pick="'+dmEscape(s.id)+'" data-spell-search="'+sk+'" aria-selected="'+(s.id===def.id?'true':'false')+'"><span>'+dmEscape(s.name)+'</span><span class="bwb-loc-tag">'+dmEscape(meta)+'</span></button>';
 }).join('');

 const fields=[];
 if(def.variants?.length){
  const labels={panel:'Flat panels',sphere:'Sphere (10-ft R)',hemisphere:'Hemisphere (10-ft R)',ring:'Ring (20-ft dia)',cage:'Barred cage (20 ft)',box:'Solid box (10 ft)',orbs:'4 Orbs',humanoid:'Humanoid glow',angelic:'Angelic',fey:'Fey',fiendish:'Fiendish'};
  fields.push('<label class="bwb-sp-field"><span>Form</span><select class="bwb-field" data-spell-opt="variant">'+
   def.variants.map(v=>'<option value="'+dmEscape(v)+'"'+(variant===v?' selected':'')+'>'+dmEscape(labels[v]||v)+'</option>').join('')+
   '</select></label>');
 }
 if(isWall&&(def.maxSegments||1)>(def.minSegments||1)){
  const minS=def.minSegments||1,maxS=def.maxSegments||10;
  const opts=[];for(let n=minS;n<=maxS;n++)opts.push('<option value="'+n+'"'+(Number(o.segments)===n?' selected':'')+'>'+n+' \u00d7 10 ft ('+(n*10)+' ft)</option>');
  fields.push('<label class="bwb-sp-field"><span>Length</span><select class="bwb-field" data-spell-opt="segments">'+opts.join('')+'</select></label>');
 }
 if(def.castLevels?.length){
  fields.push('<label class="bwb-sp-field"><span>Cast level</span><select class="bwb-field" data-spell-opt="castLevel">'+
   def.castLevels.map(lv=>{
    const extra=def.radiusPerLevelFt?` (${def.radiusFt+(lv-def.level)*def.radiusPerLevelFt} ft)`:(lv===def.castLevels[def.castLevels.length-1]&&def.id!=='s_fog_cloud'?'+':'');
    return '<option value="'+lv+'"'+(Number(o.castLevel)===lv?' selected':'')+'>Level '+lv+extra+'</option>';
   }).join('')+
   '</select></label>');
 }
 if(def.colors?.length){
  fields.push('<label class="bwb-sp-field"><span>Colour</span><select class="bwb-field" data-spell-opt="colorName">'+
   def.colors.map(c=>'<option value="'+dmEscape(c)+'"'+(o.colorName===c?' selected':'')+'>'+dmEscape(c[0].toUpperCase()+c.slice(1))+'</option>').join('')+
   '</select></label>');
 }
 if(isDir){
  fields.push('<div class="bwb-sp-field"><span>Orientation</span><div class="bwb-sp-angle"><span class="bwb-meta">'+Math.round(o.angleDeg||0)+'\u00b0</span><button type="button" class="bwb-button bwb-ghost" id="dm-spell-rot-l" title="Rotate -45\u00b0">\u21ba 45\u00b0</button><button type="button" class="bwb-button bwb-ghost" id="dm-spell-rot-r" title="Rotate +45\u00b0">\u21bb 45\u00b0</button></div></div>');
 }

 const hintText=isTarget
  ?(targeting.anchored?'Move cursor to orient, click to confirm (Esc cancels)':(isDir?'On the player screen: click the origin, then click to orient (Esc cancels)':'Click the player screen to cast (Esc cancels)'))
  :dmSpellFootprintLabel(def,o);

 const pickerHtml=
  '<div class="bwb-group bwb-spell-card">'+
   '<div class="bwb-loc-picker bwb-spell-picker" id="dm-spell-picker">'+
    '<button type="button" class="bwb-loc-trigger bwb-spell-trigger" id="dm-spell-trigger" aria-haspopup="listbox" aria-expanded="'+(dmSpellUi.open?'true':'false')+'">'+
     dmIcons.spells+'<span class="bwb-loc-trigger-label">'+dmEscape(def.name)+'</span><span class="bwb-loc-tag">'+(def.level===0?'Cantrip':'Lv '+def.level)+'</span><span class="bwb-loc-chev" aria-hidden="true">\u25be</span>'+
    '</button>'+
    '<div class="bwb-loc-menu bwb-spell-menu" id="dm-spell-menu"'+(dmSpellUi.open?'':' hidden')+'>'+
     '<input id="dm-spell-search" class="bwb-field bwb-filter" type="search" placeholder="Search 2024 spells\u2026" value="'+dmEscape(dmSpellUi.query)+'">'+
     '<div class="bwb-loc-list" id="dm-spell-list" role="listbox">'+listHtml+'</div>'+
    '</div>'+
   '</div>'+
   (def.notes?'<p class="bwb-sp-notes">'+dmEscape(def.notes)+'</p>':'')+
   (fields.length?'<div class="bwb-sp-grid">'+fields.join('')+'</div>':'')+
   '<div class="bwb-sp-actions">'+
    '<button type="button" id="dm-spell-target" class="bwb-button '+(isTarget?'bwb-bloody">Cancel targeting (Esc)':'" title="Target on map" aria-label="Target on map">'+dmGlyphs.cast)+'</button>'+
    '<span class="bwb-sp-hint">'+dmEscape(hintText)+'</span>'+
   '</div>'+
  '</div>';
 dmUpdate(d.getElementById('spells-picker'),pickerHtml);
 if(dmSpellUi.open)dmApplySpellFilter(d);

 const floorSpells=BWB_SPELLS.list(scene.id);
 const otherCount=BWB_SPELLS.list().length-floorSpells.length;
 const activeRows=floorSpells.map(sp=>{
  const meta=[spellRoomName(sp),spellSummaryMeta(sp)].filter(Boolean).join(' \u00b7 ');
  return '<div class="bwb-obj-row" data-spell-id="'+dmEscape(sp.id)+'" data-spell-name="'+dmEscape(sp.label)+'" data-spell-status="'+dmEscape(meta)+'">'+
   '<div class="bwb-obj-main"><span class="bwb-obj-name">'+dmEscape(sp.label)+'</span>'+
   (meta?'<span class="bwb-obj-meta">'+dmEscape(meta)+'</span>':'')+
   '</div>'+
   '<div class="bwb-obj-actions">'+
    '<button type="button" class="bwb-button bwb-ghost danger" data-spell-remove="'+dmEscape(sp.id)+'">Remove</button>'+
    '<button type="button" class="bwb-kebab" data-spell-kebab="'+dmEscape(sp.id)+'" aria-haspopup="menu" aria-expanded="false" aria-label="More actions for '+dmEscape(sp.label)+'" title="More actions">\u22ef</button>'+
   '</div></div>';
 }).join('');
 const activeHtml=(activeRows||otherCount?
  '<div class="bwb-group"><div class="bwb-group-title">Active spell effects'+(floorSpells.length?' ('+floorSpells.length+')':'')+'</div>'+
   (activeRows?'<div class="bwb-obj-list">'+activeRows+'</div>':'')+
   (otherCount>0?'<p class="bwb-env-note">'+otherCount+' active spell'+(otherCount>1?'s':'')+' on other floors.</p>':'')+
  '</div>':'')+(extraHtml||'');
 dmUpdate(d.getElementById('spells-active'),activeHtml);
}
function drawDM(){
 if(BELOW.on){BELOW.redraw=true;return}
 if(!DM||DM.closed||!room)return;
 const d=DM.document,g=id=>d.getElementById(id);if(!g('panel-map'))return;
 const main=d.getElementById('dm-main'),scroll=main.scrollTop,pane=dmScroller(d,'map'),paneScroll=pane.scrollTop,visScroll=g('room-visibility')?.scrollTop||0,logScroll=g('l')?.querySelector('ol')?.scrollTop||0;
 const hide=(node,value)=>{if(node&&node.hidden!==value)node.hidden=value};
 const many=scene.rooms.length>1;

 // Validate shared location context against current floor
 if(dmLocRoom&&!scene.rooms.some(r=>r.id===dmLocRoom))dmLocRoom=null;
 const selectedRoom=dmLocRoom?scene.rooms.find(r=>r.id===dmLocRoom):null;

 // Unified Location selector (only when dungeon has >1 room)
 if(g('dm-loc-label')){
  const floorTitle=scene.cfg.name||CFG.title;
  const locText=(TRIP&&SCENES.length>1?TRIP.plan.places.find(p=>p.id===TRIP.place).title+' \u00b7 ':'')+(selectedRoom?(SCENES.length>1?floorTitle+' \u00b7 '+(selectedRoom.name||selectedRoom.id):(selectedRoom.name||selectedRoom.id)):(SCENES.length>1?floorTitle+' \u00b7 Entire Floor':TRIP?TRIP.plan.places.find(p=>p.id===TRIP.place).title:'Entire Floor'));
  if(g('dm-loc-label').textContent!==locText)g('dm-loc-label').textContent=locText;
  const listHtml=TRIP_TOOLS.places()+SCENES.map((sc,si)=>{
   const fName=dmWhere(sc.cfg);
   const isFloorSel=sc===scene&&!selectedRoom;
   const head=SCENES.length>1?'<div class="bwb-loc-head">'+dmEscape(fName)+'</div>':'';
   const allOpt='<button type="button" class="bwb-loc-item floor-all" role="option" data-loc="floor:'+si+'" data-loc-search="'+dmEscape(('entire floor '+fName).toLowerCase())+'" aria-selected="'+(isFloorSel?'true':'false')+'"><span>Entire Floor</span>'+(sc.rooms.length>1?'<span class="bwb-loc-tag">'+sc.rooms.length+' rooms</span>':'')+'</button>';
   const marks=(sc.cfg.landmarks||[]).map((m,mi)=>'<button type="button" class="bwb-loc-item bwb-loc-mark" role="option" data-loc="mark:'+si+':'+mi+'" data-loc-search="'+dmEscape((m.name+' '+fName).toLowerCase())+'" aria-selected="false"><span>'+dmEscape(m.name)+'</span></button>').join('');
   const roomOpts=sc.rooms.map(r=>{
    const rName=r.name||r.id,sel=selectedRoom?.id===r.id,seen=revealed(r);
    return '<button type="button" class="bwb-loc-item" role="option" data-loc="room:'+dmEscape(r.id)+'" data-loc-search="'+dmEscape((rName+' '+fName).toLowerCase())+'" aria-selected="'+(sel?'true':'false')+'"><span class="bwb-loc-dot'+(seen?' seen':'')+'"></span><span>'+dmEscape(rName)+'</span></button>';
   }).join('');
   return '<div class="bwb-loc-group">'+head+allOpt+marks+roomOpts+'</div>';
  }).join('');
  dmUpdate(g('dm-loc-list'),listHtml);
  dmApplyLocFilter(d);
 }

 // Header Light level
 if(d.activeElement!==g('torch')&&+g('torch').value!==torch)g('torch').value=torch;
 const lv=Math.round(torch*100)+'%';if(g('tl-val').textContent!==lv)g('tl-val').textContent=lv;

 // Header Day / Night: in every dungeon, on every floor
 dmUpdate(g('time-ctl'),btn('daynight:'+(ALL.night?'day':'night'),(ALL.night?dmIcons.night:dmIcons.light)+(ALL.night?'Night':'Day'),ALL.night));

 // Map Tab: toolbar + Entire Map + compact Room Visibility rows
 dmUpdate(g('display-actions'),btn('fit',toolIcon('bFit'),false,'','Fit map')+btn('grid',toolIcon('bGrid'),gridOn,'',gridOn?'Hide grid':'Show grid')+(selectedRoom&&many?'<button type="button" class="bwb-button bwb-ghost" data-loc="floor:'+SCENES.indexOf(scene)+'">Entire floor</button>':''));
 dmUpdate(g('ovb'),dmWide?'':btn('overview',OV&&ovOn()?'Hide overview':'Show overview',OV&&ovOn()));
 hide(g('ov'),!(OV&&ovOn()));
 MAP_TOOLS.panel(d,selectedRoom||(scene.rooms.length===1?scene.rooms[0]:null));
 MAP_TOOLS.notesPanel(d);
 const view=overviewView(),ratio=String(view[2]/view[3]);if(g('ovc').dataset.ar!==ratio){g('ovc').dataset.ar=ratio;g('ovc').style.setProperty('--ov-ar',ratio)}
 if(OVFloor!==overviewKey()){OVT=-1;requestFrame()}
 const legend=spellTarget?('Targeting '+(BWB_SPELLS.get(spellTarget.spellId)?.name||spellTarget.spellId)+(spellTarget.anchor?' \u2014 click the player screen to aim & cast':' \u2014 click the player screen to cast')+' (right-click or Esc cancels)'):(fogOn()?'Click to reveal or conceal a room. Right-click for markers and notes.':'Right-click the map for markers and notes.');
 if(g('ovk').textContent!==legend)g('ovk').textContent=legend;
 hide(g('section-fog'),!fogOn());
 const needFogFilter=fogOn()&&scene.rooms.length>6;
 dmUpdate(g('fog-filter-wrap'),needFogFilter?'<input id="fog-filter" class="bwb-field bwb-filter" type="search" placeholder="Filter rooms\u2026">':'');
 if(needFogFilter&&g('fog-filter')&&g('fog-filter').value!==dmFogQuery)g('fog-filter').value=dmFogQuery;
 if(fogOn()){
  const revCount=scene.rooms.filter(r=>revealed(r)).length;
  const fc=revCount+' / '+scene.rooms.length+' revealed';
  if(g('fog-meta').textContent!==fc)g('fog-meta').textContent=fc;
 }
 dmUpdate(g('room-visibility'),fogOn()?scene.rooms.map(r=>{
  const label=dmEscape(r.name||r.id),on=revealed(r);
  return '<div class="bwb-vis-row'+(r===selectedRoom?' on':'')+'" data-room-label="'+label.toLowerCase()+'">'+(many?'<button type="button" class="bwb-vis-name" title="Show '+label+'" data-loc="room:'+dmEscape(r.id)+'">'+label+'</button>':'<span class="bwb-vis-name">'+label+'</span>')+'<button type="button" data-c="'+(many?r.id+'>fog':'fog')+'" class="bwb-vis-btn'+(on?' on':'')+'">'+(on?'Revealed':'Concealed')+'</button></div>';
 }).join(''):'');

 // Collect room-authored content once per state change
 const rowsKey=JSON.stringify([scene.id,room.id,ALL.rooms,ALL.seen,ALL.night,ALL.weather,ALL.filter,torch,!!DIAG]);
 if(rowsKey!==dmRowsKey){
  const byRoom=new Map(),spellParts=[],diagParts=[],objsByRoom=new Map(),seenObjKeys=new Set();
  for(const r of scene.rooms)objsByRoom.set(r.id,[]);
  for(const r of scene.rooms)inRoom(r,()=>{
   DMROOM=many?r.id:null;
   try{
    const a=dmAuthored(d,r);if(TRIP)a.notes='';   // the adventure's notes replace the map's own
    const authoredObjs=typeof r.dmObjects==='function'?r.dmObjects():(Array.isArray(r.dmObjects)?r.dmObjects:[]);
    const claimedHits=new Set();
    for(const item of authoredObjs){
     if(!item)continue;
     if(item.id)claimedHits.add(String(item.id));
     if(item.hitId)claimedHits.add(String(item.hitId));
     if(Array.isArray(item.hitIds))for(const h of item.hitIds)claimedHits.add(String(h));
     const key=String(item.envId||item.id||'');
     if(key&&seenObjKeys.has(key))continue;
     if(key)seenObjKeys.add(key);
     const targetRoom=dmResolveRoomFor(r,item);
     const entry={...item,cmdRoom:item.cmdRoom||r.id};
     (objsByRoom.get(targetRoom.id)||objsByRoom.get(r.id)).push({r:targetRoom,item:entry});
    }
    const extraHits=(r.hits?.()||[]).filter(o=>o&&!claimedHits.has(String(o.id))).map(o=>dmHitToObject(r,o));
    for(const item of extraHits){
     const key=String(item.id||'');
     if(key&&seenObjKeys.has(key))continue;
     if(key)seenObjKeys.add(key);
     const targetRoom=dmResolveRoomFor(r,item);
     (objsByRoom.get(targetRoom.id)||objsByRoom.get(r.id)).push({r:targetRoom,item:{...item,cmdRoom:r.id}});
    }
    byRoom.set(r.id,{r,status:a.status,env:a.env,notes:a.notes,clues:a.clues,puzzles:a.puzzles,objItems:[]});
    if(a.spells)spellParts.push(a.spells);
    if(DIAG&&a.diag)diagParts.push(many?'<div class="bwb-group"><div class="bwb-group-title">'+dmEscape(r.name||r.id)+'</div><div class="bwb-room-pane">'+a.diag+'</div></div>':'<div class="bwb-room-pane">'+a.diag+'</div>');
   }finally{DMROOM=null}
  });
  for(const [rid,list] of objsByRoom){const rec=byRoom.get(rid);if(rec)rec.objItems=list}
  dmRows={byRoom,spells:spellParts.join(''),diag:diagParts.join('')};
  dmRowsKey=rowsKey;
 }
 const ext=CFG.dmExtensions||{};
 const extVal=k=>typeof ext[k]==='function'?ext[k]():(ext[k]||'');

 // Resolve active room context for tabs
 const advRooms=[...dmRows.byRoom.values()].filter(x=>x.status||x.notes||x.clues);
 const intRooms=[...dmRows.byRoom.values()].filter(x=>x.puzzles||x.objItems.length);
 const advSel=selectedRoom?selectedRoom.id:(advRooms.some(x=>x.r.id===room.id)?room.id:(advRooms[0]?.r.id??room.id));

 // Environment Tab: weather for the whole dungeon, then room/floor overhead controls. Never hidden
 const skyHtml='<div class="bwb-group"><div class="bwb-env-row"><span class="bwb-env-label">Weather</span>'+Object.entries(SKY.WEATHERS).map(([k,n])=>btn('weather:'+k,dmGlyphs[k]||n,weatherOn(k),'',n)).join('')+'</div>'+
  (skyOn()?'':'<div class="bwb-env-note">'+(anySky()?'This floor has no open sky. Weather and time of day show on the floors that do.':'No floor here has open sky, so weather and time of day change nothing on the map.')+'</div>')+'</div>';
 const filterRow='<div class="bwb-group">'+filterHtml()+'</div>';
 const envRooms=[...dmRows.byRoom.values()].filter(x=>x.env);
 const envItems=envRooms.map(x=>{
  const hideRoom=!!selectedRoom&&x.r.id!==selectedRoom.id&&envRooms.some(y=>y.r.id===selectedRoom.id);
  return '<div class="bwb-group" data-room-pane="'+dmEscape(x.r.id)+'"'+(hideRoom?' hidden':'')+'><div class="bwb-group-title">'+dmEscape(many?(x.r.name||x.r.id):'Overhead & roof')+'</div><div>'+x.env+'</div></div>';
 }).join('');
 const envHtml=(skyHtml+filterRow+SCENE_STATES.dmHtml()+envItems+extVal('environment')).trim();
 dmUpdate(g('environment'),envHtml);filterFields(d);

 // Adventure Tab: shared room context (status, notes, handouts)
 const clueOn=$('clue').classList.contains('on');
 const hasAdv=!!TRIP||advRooms.length>0||clueOn;
 hide(g('tab-adventure'),!hasAdv);
 const advCur=dmRows.byRoom.get(advSel)||{r:room,status:'',notes:'',clues:''};
 hide(g('adv-ctx'),TRIP?!selectedRoom:!many);
 if(many&&g('adv-ctx'))g('adv-ctx').textContent=advCur.r.name||advCur.r.id;
 const advStatusHtml=advRooms.filter(x=>x.status).map(x=>'<div class="bwb-status-bar" data-room-pane="'+dmEscape(x.r.id)+'"'+(x.r.id!==advSel?' hidden':'')+'>'+x.status+'</div>').join('');
 hide(g('section-status'),!advCur.status);
 dmUpdate(g('status'),advStatusHtml);
 const advNotesHtml=advRooms.filter(x=>x.notes).map(x=>'<div class="bwb-room-pane" data-room-pane="'+dmEscape(x.r.id)+'"'+(x.r.id!==advSel?' hidden':'')+'>'+x.notes+'</div>').join('');
 hide(g('section-notes'),!TRIP&&!advCur.notes);
 dmUpdate(g('notes'),TRIP?TRIP_TOOLS.panel(selectedRoom):advNotesHtml);
 const advCluesHtml=advRooms.filter(x=>x.clues).map(x=>'<div class="bwb-room-pane" data-room-pane="'+dmEscape(x.r.id)+'"'+(x.r.id!==advSel?' hidden':'')+'>'+x.clues+'</div>').join('')+(clueOn?'<div>'+btn('hideclue','Hide displayed clue')+'</div>':'');
 hide(g('section-clues'),!(advCur.clues||clueOn));
 dmUpdate(g('clues'),advCluesHtml);

 // Interactions Tab: meaningful out-of-the-box interactions only (plain doors & burning/generic props stay in map right-click menus)
 const scopedEntries=(selectedRoom?(dmRows.byRoom.get(selectedRoom.id)?.objItems||[]):intRooms.flatMap(x=>x.objItems)).filter(e=>dmShowInInteractions(e.item));
 const hasInt=intRooms.some(x=>x.puzzles||x.objItems.some(e=>dmShowInInteractions(e.item)));
 hide(g('tab-interactions'),!hasInt);
 const scopeLabel=selectedRoom?(selectedRoom.name||selectedRoom.id):(scene.cfg.name||'Entire Floor')+' \u00b7 All Rooms';
 hide(g('int-ctx'),!many);
 if(many&&g('int-ctx'))g('int-ctx').textContent=scopeLabel;
 const showRoomTag=many&&!selectedRoom;
 const byLayer=new Map(DM_LAYER_CATS.map(c=>[c.id,[]]));
 scopedEntries.forEach((entry,idx)=>{
  const lid=dmLayerOf(entry.item);
  (byLayer.get(lid)||byLayer.get('furniture')).push({entry,idx});
 });
 const intObjHtml=DM_LAYER_CATS.map(cat=>{
  const list=byLayer.get(cat.id)||[];
  if(!list.length)return '';
  const key='layer:'+cat.id,open=dmPrefs[key]??cat.defaultOpen;
  return '<details class="bwb-sub bwb-layer-cat" data-layer-cat="'+cat.id+'" data-key="'+key+'" data-default-open="'+(cat.defaultOpen?'1':'0')+'"'+(open?' open':'')+'>'+
   '<summary><span class="bwb-sub-title">'+dmEscape(cat.label)+'</span><span class="bwb-sub-meta">'+list.length+'</span><span class="bwb-caret" aria-hidden="true"></span></summary>'+
   '<div class="bwb-sub-body"><div class="bwb-obj-list">'+list.map(({entry,idx})=>dmRenderObjectRow(entry.r,entry.item,idx,showRoomTag)).join('')+'</div></div>'+
   '</details>';
 }).join('');
 hide(g('int-filters'),!scopedEntries.length);
 hide(g('section-objects'),!scopedEntries.length);
 dmUpdate(g('objects'),intObjHtml);
 dmApplyIntFilter(d);
 const puzRooms=selectedRoom?intRooms.filter(x=>x.r.id===selectedRoom.id&&x.puzzles):intRooms.filter(x=>x.puzzles);
 const intPuzHtml=puzRooms.map(x=>'<div class="bwb-room-pane" data-room-pane="'+dmEscape(x.r.id)+'">'+(showRoomTag?'<h3>'+dmEscape(x.r.name||x.r.id)+'</h3>':'')+x.puzzles+'</div>').join('');
 hide(g('section-r'),!puzRooms.length);
 hide(g('int-none'),!!(scopedEntries.length||puzRooms.length));
 dmUpdate(g('r'),intPuzHtml);

 // Permanent Spells Tab (canonical spell library + active persistent spell effects)
 const hasSpells=typeof BWB_SPELLS==='object'&&BWB_SPELLS.catalog().length>0;
 const extraSpells=(dmRows.spells+extVal('spells')).trim();
 hide(g('tab-spells'),!(hasSpells||extraSpells));
 if(hasSpells)dmRenderSpellsTab(d,extraSpells);
 else if(extraSpells)dmUpdate(g('spells-active'),extraSpells);

 // Session Tab: persistence + unified undo + resets (exclusively here) + activity log + diagnostic-only controls
 const saveRow='<div class="bwb-save-row"><span class="bwb-dot" aria-hidden="true"></span><span>Auto-saved locally</span></div>'+
  '<div class="bwb-btn-row">'+btn('exportsave','Export save')+btn('importsave','Import save')+(hasCheckpoint()?btn('checkpoint','Restore checkpoint'):'')+(HOST?btn('adventures','Change adventure'):'')+'</div>'+
  (importing?.error?'<p class="bwb-env-note">'+dmEscape(importing.error)+'</p>':'')+
  (importing?.save?'<div class="bwb-confirm-box"><p class="confirm">Replace the current progress with the '+(importing.checkpoint?'checkpoint':'save')+' from '+dmEscape(new Date(importing.save.savedAt).toLocaleString())+'?</p><div class="bwb-btn-row">'+btn('importsave:yes','Yes, use this save',false,'bwb-danger')+btn('importsave:no','Cancel')+'</div></div>':'');
 const lastUndo=BWB_UNDO.peek();
 const undoRow=lastUndo?'<div class="bwb-btn-row">'+btn('undo','Undo: '+dmEscape(lastUndo.label))+'</div>':'';
 const again=(c,what)=>btn(c,dmGlyphs.reset+'<span>'+dmEscape(what[0].toUpperCase()+what.slice(1))+'</span>',false,'danger','Reset '+what);
 const resetBar='<div class="bwb-btn-row">'+
  (many&&selectedRoom?again(selectedRoom.id+'>reset',selectedRoom.name||selectedRoom.id):'')+
  (many?again('resetfloor','floor'):again('reset','room'))+
  (CONFIRM?'':again('resetall',TRIP?'map':'dungeon')+(TRIP?again('resettrip','adventure'):''))+
  '</div>';
 const confirmHtml=CONFIRM==='trip'?'<div class="bwb-confirm-box"><p class="confirm">Start the whole adventure again? This resets every map in it, the time and weather, and the encounters.</p><div class="bwb-btn-row">'+btn('resettrip:yes','Yes, reset the adventure',false,'bwb-danger')+btn('resettrip:no','Cancel')+'</div></div>':CONFIRM?'<div class="bwb-confirm-box"><p class="confirm">Reset '+(TRIP?'this map? This resets all its rooms, visibility and player display settings. The other maps of the adventure stay as they are.':'the whole dungeon? This resets all rooms, visibility, environment and player display settings.')+'</p><div class="bwb-btn-row">'+btn('resetall:yes',TRIP?'Yes, reset map':'Yes, reset dungeon',false,'bwb-danger')+btn('resetall:no','Cancel')+'</div></div>':'';
 dmUpdate(g('session'),'<div class="bwb-group">'+saveRow+undoRow+resetBar+confirmHtml+'</div>');
 const failures=[...PREPARED_STATE.missing,...PREPARED_STATE.errors,...PREPARED_STATE.fallbacks];
 const artworkLog=failures.length?'<ul class="bwb-log bwb-scroll">'+failures.map(({kind,key,reason})=>'<li>'+dmEscape(kind+' | '+key+' | '+reason)+'</li>').join('')+'</ul>':'';
 const logHtml=artworkLog+(ALL.log.length?'<ol class="bwb-log bwb-scroll">'+ALL.log.map(l=>'<li><time>'+dmEscape(l.at)+'</time><span>'+l.html+'</span></li>').join('')+'</ol>':'');
 hide(g('section-l'),!logHtml);
 dmUpdate(g('l'),logHtml);
 hide(g('section-diag'),!dmRows.diag);
 dmUpdate(g('diag'),dmRows.diag);

 // Ensure active tab is visible; switch to session if confirmation was triggered
 if(CONFIRM&&dmActiveTab!=='session')dmSelectTab(d,'session');
 else if(g('tab-'+dmActiveTab)?.hidden)dmSelectTab(d,'map');
 else dmShowPanels(d);
 dmApplyFogFilter(d);

 // Restore scroll positions
 if(main.scrollTop!==scroll)main.scrollTop=scroll;
 if(pane.scrollTop!==paneScroll)pane.scrollTop=paneScroll;
 if(g('room-visibility')&&g('room-visibility').scrollTop!==visScroll)g('room-visibility').scrollTop=visScroll;
 if(logScroll)g('l')?.querySelector('ol')?.scrollTo(0,logScroll);
}
addEventListener('pagehide',()=>{clearTimeout(storeT);if(ALL)store();if(DM&&!DM.closed)DM.close()});

/* ---- Entire Map (DM window): the whole current floor with the fog lifted, each room marked revealed or concealed.
   Clicking a room reveals or conceals it. It is a still picture, taken again once a change to the
   floor has settled; it never follows an animation. Shown only when the current floor has more than one room. */
let OV=false,OVUser=false,OVH=null,OVT=-1,OVGeometry=-1,OVSky=-1,OVState='',OVFloor='',OVTiles=0,OVLast=-Infinity,OVSince=null;
const ovOn=()=>!!scene&&(OVUser||dmWide||scene.rooms.length>1||spellTargetFloor===scene.id);
const overviewState=()=>JSON.stringify([scene.id,torch,ALL.night,ALL.weather,ALL.filter,scene.rooms.map(r=>[ALL.seen[r.id],ALL.rooms[r.id]])]);
const ovRoom=(e,c)=>{const[x,y]=overviewPoint(e,c);return scene.rooms.find(r=>inRects(shapeOf(r),x,y))};
const overviewVisible=()=>OV&&!!DM&&!DM.closed&&!DM.document.hidden&&ovOn()&&!DM.document.getElementById('panel-map')?.hidden&&!!DM.document.getElementById('ovc')?.clientWidth;
const overviewKey=()=>scene.id+'|'+overviewView().join();
/* true when the DM's still picture is out of date and may be taken now: the map is at rest, or has been moving for two seconds */
function overviewDue(t){
 if(!OV||!DM||DM.closed)return false;
 if(OVGeometry!==SIGHT.ver||OVSky!==overviewSky()||OVFloor!==overviewKey()||overviewTiles(overviewView()).length>OVTiles)OVT=-1;
 if(OVT>=0||!overviewVisible())return false;
 OVSince??=t;
 return OVFloor!==overviewKey()||Math.abs(t-OVLast)>=.25&&(!inMotion()||Math.abs(t-OVSince)>=2);
}
/* what the DM's map shows, in world units: the room chosen in the Location list with its surroundings, else the whole floor */
function overviewView(){
 const r=dmLocRoom&&scene.rooms.length>1&&scene.rooms.find(r=>r.id===dmLocRoom),b=r&&roomBounds(r);if(!b)return[0,0,FW,FH];
 let w=Math.max(480,(b[2]-b[0])*1.2),h=Math.max(360,(b[3]-b[1])*1.2);const a=clamp(w/h,1,1.8);
 if(w/h<a)w=h*a;else h=w/a;
 w=Math.min(w,FW);h=Math.min(h,FH);
 return[clamp((b[0]+b[2]-w)/2,0,FW-w),clamp((b[1]+b[3]-h)/2,0,FH-h),w,h];
}
const overviewPoint=(e,c)=>{const b=c.getBoundingClientRect(),v=overviewView();return[v[0]+(e.clientX-b.left)/b.width*v[2],v[1]+(e.clientY-b.top)/b.height*v[3]]};
function overviewSize(c,v){
 const dpr=DM.devicePixelRatio||1,cw=Math.min(v[2]<FW||v[3]<FH?W:TILES.on?TILES.base.w:FW,Math.round(c.clientWidth*dpr));   // the whole floor is no sharper than the map it shows
 return[cw,Math.round(cw*v[3]/v[2]),dpr];
}
/* takes the picture; frame() calls it straight after painting the whole floor */
function drawOverview(t){
 const c=DM.document.getElementById('ovc'),v=overviewView(),[cw,ch]=overviewSize(c,v),moving=inMotion();
 OVT=moving?-1:t;OVLast=t;OVSince=moving?t:null;OVGeometry=SIGHT.ver;OVSky=overviewSky();OVState=overviewState();OVFloor=overviewKey();OVTiles=overviewTiles(v).length;
 if(OVB.width!==cw||OVB.height!==ch){OVB.width=cw;OVB.height=ch}
 const b=OVB.getContext('2d'),k=gl.canvas.width/FW,from=v.map(n=>n*k);b.imageSmoothingQuality='high';
 if(closeUp())b.drawImage(overviewPixels(cw,ch,t,v),0,0);else for(const s of[gl.canvas,fx.canvas])b.drawImage(s,...from,0,0,cw,ch);
 paintOverview();
}
/* where a short label sits: the middle of a room, or the part of an odd shape nearest to it */
function roomMiddle(r){
 const sh=shapeOf(r);let n=0,x=0,y=0;for(const[a,b,w,h]of sh){n+=w*h;x+=(a+w/2)*w*h;y+=(b+h/2)*w*h}x/=n;y/=n;
 if(inRects(sh,x,y))return[x,y];
 return sh.map(([a,b,w,h])=>[a+w/2,b+h/2]).sort((p,q)=>Math.hypot(p[0]-x,p[1]-y)-Math.hypot(q[0]-x,q[1]-y))[0];
}
/* the picture with room names, visibility, markers and the spell outline over it: no map frame is needed */
function paintOverview(){
 if(!scene||!overviewVisible()||OVFloor!==overviewKey())return;
 const c=DM.document.getElementById('ovc'),v=overviewView(),[vx,vy,vw,vh]=v,[cw,ch,dpr]=overviewSize(c,v),d=cw/c.clientWidth,strokeScale=d/dpr;
 if(c.width!==cw||c.height!==ch){c.width=cw;c.height=ch}
 const x=c.getContext('2d'),k=cw/vw,fog=fogOn(),o=OVO.width===cw&&OVO.height===ch?OVO:Object.assign(OVO,{width:cw,height:ch}),y=o.getContext('2d');
 const world=g=>g.setTransform(k,0,0,k,-vx*k,-vy*k),picked=vw<FW||vh<FH?dmLocRoom:null;
 x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='source-over';x.drawImage(OVB,0,0,cw,ch);
 const shown=scene.rooms.filter(r=>shapeOf(r).some(([a,b,w,h])=>a<vx+vw&&a+w>vx&&b<vy+vh&&b+h>vy)).sort((a,b)=>(a.id===picked)-(b.id===picked)),hidden=r=>fog&&!revealed(r),colour=r=>r.id===picked?'#fbbf24':!fog?'#e2c48d':hidden(r)?'#f0a080':'#8fe0a0';
 for(const r of shown){const sh=shapeOf(r),hid=hidden(r),hov=OVH===r.id;
  if(hid&&r.id!==picked){x.save();world(x);x.beginPath();for(const s of sh)x.rect(...s);x.clip();x.fillStyle='#07050b8c';x.fillRect(vx,vy,vw,vh);x.strokeStyle='#f0a08038';x.lineWidth=4;x.beginPath();for(let n=vx-vh-(vx-vh)%26;n<vx+vw;n+=26){x.moveTo(n,vy+vh);x.lineTo(n+vh,vy)}x.stroke();x.restore()}
  // the outline of the room's whole shape: stroke every part, then clear the insides, a little over their edges so no seams stay
  const e=.75/k;y.setTransform(1,0,0,1,0,0);y.clearRect(0,0,cw,ch);world(y);y.strokeStyle=colour(r);y.lineWidth=(hov||r.id===picked?9:5)*strokeScale/k/1.6+2*e;y.setLineDash(hid&&r.id!==picked?[14,9]:[]);for(const s of sh)y.strokeRect(...s);
  y.globalCompositeOperation='destination-out';for(const[a,b,w,h]of sh)y.fillRect(a-e,b-e,w+2*e,h+2*e);y.globalCompositeOperation='source-over';x.setTransform(1,0,0,1,0,0);x.drawImage(o,0,0);
 }
 /* one kind of label for the whole map: names with visibility if they all fit, else names, else the rooms' numbers. The room under the pointer always has its full name */
 const fs=Math.round(clamp(c.clientWidth/34,11,15)*d),step=fs*1.15,font=`bold ${fs}px Georgia,serif`;x.setTransform(1,0,0,1,0,0);x.font=font;x.textAlign='center';x.lineJoin='round';x.lineWidth=4*strokeScale;x.strokeStyle='#0a0710';
 const nameOf=r=>String(r.name||r.id),state=r=>hidden(r)?'concealed':'revealed',number=r=>/^(\w{1,4})[.:)]\s/.exec(nameOf(r))?.[1];
 const wrap=(s,max)=>{const l=[];for(const word of s.split(' ')){const next=l.length?l.at(-1)+' '+word:word;if(l.length&&x.measureText(next).width<=max)l[l.length-1]=next;else l.push(word)}return l};
 const place=(r,lines,at,max)=>{const w=Math.max(...lines.map(s=>x.measureText(s).width)),h=lines.length*step,cx=clamp(at[0],w/2+3*d,Math.max(w/2+3*d,cw-w/2-3*d)),top=clamp(at[1],2*d,Math.max(2*d,ch-h-4*d));return{r,lines,cx,top,w,h,fits:w<=max}};
 const clash=(a,b)=>Math.abs(a.cx-b.cx)<(a.w+b.w)/2&&a.top<b.top+b.h&&b.top<a.top+a.h;
 const named=withState=>shown.map(r=>{const[a,b,w]=r.area||shapeOf(r)[0],max=w*k-8*d;return place(r,[...wrap(nameOf(r),max),...(withState?[state(r)]:[])],[(a+w/2-vx)*k,(b-vy)*k+fs*.4],max)});
 // a city is read by its landmarks: they are named instead of every room under every roof, while the whole floor is in view
 const marks=vw>=FW&&vh>=FH&&scene.cfg.landmarks?.length?scene.cfg.landmarks.map(m=>({r:{id:'',name:m.name},at:[(m.x-vx)*k,(m.y-vy)*k-step/2]})):null;
 const clean=l=>l.every((a,i)=>a.fits&&l.every((b,j)=>j<=i||!clash(a,b)));
 let labels=fog?named(true):named(false);
 if(marks){labels=[];for(const{r,at}of marks){const l=place(r,wrap(r.name,fs*9),at,cw);if(!labels.some(b=>clash(l,b)))labels.push(l)}}
 else if(!clean(labels)&&fog)labels=named(false);
 if(!marks&&!clean(labels)){
  labels=[];const kept=picked?shown.filter(r=>r.id!==picked):shown;
  for(const r of[...kept.filter(number),...kept.filter(r=>!number(r))]){
   const[mx,my]=roomMiddle(r),px=(mx-vx)*k,py=(my-vy)*k;if(px<0||py<0||px>cw||py>ch)continue;
   const l=place(r,[number(r)||nameOf(r)],[px,py-step/2],cw);if(!labels.some(b=>clash(l,b)))labels.push(l);
  }
 }
 const write=({r,lines,cx,top})=>lines.forEach((s,i)=>{const py=top+fs*.95+i*step;x.fillStyle=lines.length>1&&i===lines.length-1&&/^(concealed|revealed)$/.test(s)?colour(r):'#f4e6c8';x.strokeText(s,cx,py);x.fillText(s,cx,py)});
 const over=OVH&&shown.find(r=>r.id===OVH);
 for(const l of labels)if(l.r!==over)write(l);
 world(x);MAP_TOOLS.draw(x,true,k/d);TRIP_TOOLS.draw(x,true,k/d);
 if(over){
  const[mx,my]=roomMiddle(over);x.setTransform(1,0,0,1,0,0);x.font=font;x.textAlign='center';x.lineWidth=4*strokeScale;x.strokeStyle='#0a0710';
  const lines=[...wrap(nameOf(over),Math.min(cw*.6,fs*16)),...(fog?[state(over)]:[])],l=place(over,lines,[(mx-vx)*k,(my-vy)*k-lines.length*step/2],cw);
  x.fillStyle='#0a0f1ce6';x.fillRect(l.cx-l.w/2-6*d,l.top-2*d,l.w+12*d,l.h+6*d);write(l);
 }
 drawSpellPreview(x,k,vx,vy);
}
const overviewSky=()=>skyOn()?Math.round(SKY.d*32):0;
const OVO=document.createElement('canvas'),OVB=document.createElement('canvas');

/* ---- optional tabletop diagnostics (?diag=1 or localStorage.bwb_diag==='1') --------- */
let DIAG=null;
function initDiag(){
 let on=false;
 try{on=new URLSearchParams(location.search).get('diag')==='1'||localStorage.getItem('bwb_diag')==='1'||!!HOST?.diag}catch{}
 if(!on)return;
 DIAG={bootAt:performance.now(),startupMs:null,lastMs:0,gaps:[],transitions:[]};
 const pct=(arr,p)=>arr.length?Math.round(arr[Math.min(arr.length-1,Math.floor(arr.length*p))]*10)/10:0;
 window.BWB_DIAG={
  reset(){DIAG.gaps.length=0;DIAG.transitions.length=0;DIAG.lastMs=0},
  report(){
   const s=DIAG.gaps.slice().sort((a,b)=>a-b);
   const ext=gl?.getExtension('WEBGL_debug_renderer_info');
   const renderer=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):(gl?gl.getParameter(gl.RENDERER):null);
   return {
    dungeon:CFG?.id||null,floor:scene?.id||null,room:room?.id||null,
    ua:navigator.userAgent,renderer,startupMs:DIAG.startupMs,
    prepared:{...PREPARED_STATE,decodeMs:Math.round(PREPARED_STATE.decodeMs*10)/10,uploadMs:Math.round(PREPARED_STATE.uploadMs*10)/10},
    residency:{sceneBytes:SCENE_ART.bytes,sceneBudget:SCENE_ART.budget,residentFloors:[...SCENE_ART.entries.keys()],tileBytes:TILES.bytes||0,reuseBytes:REUSE.bytes||0,diskHits:ARTWORK_DISK.hits,diskWrites:ARTWORK_DISK.writes},
    pacing:{samples:s.length,medianMs:pct(s,.5),p95Ms:pct(s,.95),p99Ms:pct(s,.99),maxMs:s.length?Math.round(s[s.length-1]*10)/10:0,over50ms:s.filter(v=>v>50).length},
    transitions:DIAG.transitions.slice()
   };
  }
 };
}

/* ---- start -------------------------------------------------------------------------- */
function registerLayerSprites(){
 for(const sc of SCENES){
  if(!sc.rooms.some(r=>r.layers))continue;
  const [w,h]=sc.cfg.size||[W,H];
  withSceneArt(sc,{w,h,walls:[]},false,()=>{
   for(const r of sc.rooms){
    if(!r.layers)continue;
    setRoom(r);
    // Inventory is evaluated in authored initial state, independently of a saved session.
    S=r.state();
    for(const kind of ['architecture','furniture','overhead','canopy']){
     for(const item of layerItems(r,kind)){
      if(item.make&&!item.sprite){
       if(r.modular)throw Error("Room "+r.id+" must declare layer sprites separately from its logic");
       r.sprites||={};
       r.sprites['layer:'+kind+':'+item.id]??=item.make;
      }
     }
    }
   }
  });
 }
}
/* room.assemblies:[hearthAssembly({...}), ...]: each working fixture brings its own artwork, state, click, animation, light, effects,
   DM row and command. The room's own hooks run first; its own names win. Assemblies are painted over the room's paint().
   A modular room declares the artwork (the assembly's paint and sprites) in its room.json, and gets the rest here. */
function installAssemblies(r){
 const list=r.assemblies;if(!list?.length)return;
 const ids=new Set();for(const a of list){if(ids.has(a.id))throw Error('Room '+r.id+' has two assemblies called '+a.id+'; give each its own id');ids.add(a.id)}
 // a room that moves without declaring animating() stays undeclared, so the check for that still catches it
 const moves=r.animating;if(moves||!(r.update||r.lights||r.draw||r.fx||r.doors))r.animating=()=>!!moves?.call(r)||list.some(a=>a.animating());
 const after=(key,run)=>{const own=r[key];r[key]=function(...args){own?.apply(r,args);for(const a of list)run(a,...args)}};
 const join=(key,run)=>{const own=r[key];r[key]=()=>[...((typeof own==='function'?own.call(r):own)||[]),...list.map(run)]};
 const state=r.state;r.state=()=>Object.assign({},...list.map(a=>a.state()),state?.call(r));
 if(!r.modular)after('paint',(a,L)=>a.paint(L));after('enter',a=>a.enter());after('update',(a,t,dt)=>a.update(t,dt));
 after('environmentLights',(a,t)=>a.lights(t));after('draw',a=>a.draw());after('atmosphere',(a,t,dt)=>a.atmosphere(t,dt));
 const art=Object.assign({},...list.map(a=>a.sprites()));
 if(r.modular){const missing=Object.keys(art).filter(k=>!r.sprites[k]);if(missing.length)throw Error('Room '+r.id+' uses an assembly: declare its sprites in room.json: '+missing.join(', '))}
 else r.sprites={...art,...r.sprites};
 join('hits',a=>a.hit());join('dmObjects',a=>a.dmObject());
 r.commands={...Object.fromEntries(list.map(a=>[a.id,()=>a.toggle()])),...r.commands};
}
function Dungeon(c){
 initDiag();
 CFG=c.rooms?c:{id:c.id,title:c.title,subtitle:c.subtitle,stateVersion:c.stateVersion,rooms:[{...c,id:'main',name:c.name||c.title}]};
 SCENES=CFG.floors?CFG.floors.map(f=>({id:f.id,cfg:f,rooms:CFG.rooms.filter(r=>r.floor===f.id)})):CFG.rooms.map(r=>({id:r.id,cfg:r,rooms:[r],solo:true}));
 for(const r of CFG.rooms)if(CFG.floors&&!SCENES.some(s=>s.rooms.includes(r)))throw Error(`Room ${r.id} names no floor from floors:[...]`);
 for(const r of CFG.rooms)installAssemblies(r);
 for(const s of SCENES)if(!s.rooms.length)throw Error('Floor '+s.id+' has no rooms');
  setTimeout(async()=>{try{
   await loadArt(ASSETS);load();setupGL();registerLayerSprites();
   if(typeof BWB_COMPILER!=='undefined'&&BWB_COMPILER){ready=true;return}
   if(HOST?.pictures){ready=true;started=true;HOST.pictures(await floorPictures());return}
   TRIP_TOOLS.arrive();
   const v=ALL.view,first=sceneOf(ALL.room)||SCENES[0],cached=await warmArtworkRead(first,{startup:true});
   loadRoom(ALL.room,cached);P1=prog(PRE.P1);openingEffects();
   if(v){Object.assign(view,v);viewChanged()}ready=true;if(DIAG)DIAG.startupMs=Math.round((performance.now()-DIAG.bootAt)*10)/10;begin();requestFrame();wakeScenePreparation();HOST?.ready();if(TRIP?.adopt)openDM(TRIP.adopt);warmEffects();
  }catch(e){$('ts').textContent='This dungeon could not start: '+e.message;HOST?.failed(e.message);throw e}});
}
