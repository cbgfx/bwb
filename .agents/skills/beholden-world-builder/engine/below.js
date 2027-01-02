/* ============================================================================
   BELOW  (engine/below.js): the floor beneath the one on the table.
   A floor that names the one it stands on (below:'ground') paints only what is new up there. Wherever its own artwork is open, over an
   edge, from a balcony or through a hole, the lower floor shows: the real one, with its doors, fires, liquids, snow, light and fog as
   they are now, and its objects can be clicked there.
     - Both floors have the same size and lie on one grid.
     - The engine works on one floor at a time. What belongs to a floor (sight, sky mask, light masks, tiles, sprites, particles) is
       exchanged while onBelow() runs, so every function works for the lower floor without knowing that it is one.
     - The lower floor is painted into a picture of its own, painted again only when something on it, or the view, changed. Its flames
       and motes move every frame, drawn over the picture.
     - Where the upper floor is solid it covers everything: light, particles and clicks. Its own fog lies only there; over an opening
       the fog of the lower floor decides.
   ========================================================================== */
const BELOW={sc:null,on:false,kept:null,wanted:null,stale:true,moved:false,seen:'',fb:null,tex:null,sb:null,w:0,h:0,prog:null,
 solid:null,open:null,shade:null,cells:null,mw:0,mh:0,k:1,fog:null,fogVer:-1,after:[],redraw:false,painted:0};
let FRAME_TO=null;                                 // the framebuffer a floor is painted into: null is the screen

/* ---- two floors, one engine ------------------------------------------------ */
/* what is exchanged in the shared objects: the named entries, or all but the named ones */
const floorOwn=()=>BELOW.own||(BELOW.own=[
 [SIGHT,{not:['rec']}],[OCC,{not:['prog','buf','o','SIDE']}],[FLOOR_CACHE,{not:['program','pulseProgram']}],[IMGS,{not:[]}],
 [SKY,{only:['tex','c','t','key','asked','lights','count','coverRoof']}],
 [TILES,{only:['on','sc','base','plan','qb','map','bytes','budget','ver','timer','baseMs','lastView','movedAt','centre','speed','loadedIn','loading','paint','paintFrame']}]
]);
function exchange(o,kept,{only,not}){
 for(const k of only||new Set([...Object.keys(o),...Object.keys(kept)])){
  if(not?.includes(k))continue;
  const had=k in o,has=k in kept,v=o[k];
  if(has)o[k]=kept[k];else delete o[k];
  if(had)kept[k]=v;else delete kept[k];
 }
}
function exchangeFloors(){
 const k=BELOW.kept;
 floorOwn().forEach(([o,which],i)=>exchange(o,k.objects[i],which));
 [scene,k.scene]=[k.scene,scene];[torch,k.torch]=[k.torch,torch];[parts,k.parts]=[k.parts,parts];
 [animated,k.animated]=[k.animated,animated];[sampledFloor,k.sampledFloor]=[k.sampledFloor,sampledFloor];[environmentalSample,k.sample]=[k.sample,environmentalSample];
 [activeSpells,k.spells]=[k.spells,activeSpells];[spellLightSegments,k.spellSegs]=[k.spellSegs,spellLightSegments];[spellLightKey,k.spellKey]=[k.spellKey,spellLightKey];
 const r=rings.splice(0);rings.push(...k.rings);k.rings=r;
}
/* run fn with the lower floor in place of the one on the table */
function onBelow(fn){
 if(!BELOW.sc)return;if(BELOW.on)return fn();
 const was=room;exchangeFloors();BELOW.on=true;
 try{setRoom(scene.rooms[0]);return fn()}
 finally{
  exchangeFloors();BELOW.on=false;setRoom(was);
  if(BELOW.redraw){BELOW.redraw=false;drawDM()}
  for(const go of BELOW.after.splice(0))go();   // a way to another floor, taken from up here
 }
}
/* run fn on the floor that room r belongs to */
const atFloorOf=(r,fn)=>BELOW.sc&&!BELOW.on&&BELOW.sc.rooms.includes(r)?onBelow(fn):fn();
/* a function that will run later, on the floor it was made on */
const onThisFloor=fn=>{const sc=scene;return(...a)=>sc!==scene&&!BELOW.on&&BELOW.sc===sc?onBelow(()=>fn(...a)):fn(...a)};

/* ---- opening and closing the view ------------------------------------------ */
/* the floor that shows beneath floor sc, or undefined */
const floorUnder=sc=>{const id=sc?.cfg.below;return id===undefined?undefined:SCENES.find(s=>s.id===id&&s!==sc)};
/* called when a floor has been loaded. The lower floor appears as soon as its artwork is there: at once when the players come from it */
function openBelow(){
 const sc=floorUnder(scene);BELOW.wanted=null;if(!sc)return;
 findOpenings();
 if(SCENE_ART.entries.has(sc.id)){showBelow(sc);return}
 const here=BELOW.wanted=scene,wanted=()=>BELOW.wanted===here&&scene===here;
 const ready=async()=>{const cached=await warmArtworkRead(sc);if(wanted()&&await buildSceneInSteps(sc,cached,wanted)&&wanted())showBelow(sc)};
 ready().catch(e=>console.warn('The floor below could not be shown:',e));
}
function showBelow(sc){
 const entry=takeSceneArtwork(sc),own=SCENE_ART.entries.get(scene.id);
 if(own){SCENE_ART.entries.delete(scene.id);SCENE_ART.entries.set(scene.id,own)}   // the floor on the table stays the one used last
 const c=sc.cfg;
 BELOW.kept={scene:sc,torch:LIGHT[sc.id]??c.light??1,parts:[],rings:[],animated:false,sampledFloor:false,sample:null,spells:[],spellSegs:[],spellKey:'',
  objects:[
   {walls:entry.walls,baseSegs:entry.walls,segs:entry.walls,spellKey:'',ports:[],key:null,ver:0,open:null,doors:[],fogKey:null,fogVersion:0,secret:null,mask:null,drawn:null},
   {tex:null,fb:null,cells:[],turn:0,polys:new Map()},
   {map:null,w:0,h:0,fb:null,tex:null,bright:null,previous:null,key:null},
   {...entry.images},
   {tex:null,c:null,t:null,key:'',asked:null,lights:null,count:0,coverRoof:0},
   {on:false,sc:null,base:null,plan:null,qb:1,map:new Map(),bytes:0,budget:0,ver:0,timer:0,baseMs:0,lastView:'',movedAt:0,centre:null,speed:[0,0],loadedIn:-1,loading:null,paint:null,paintFrame:0}]};
 BELOW.sc=sc;BELOW.stale=true;BELOW.fogVer=-1;
 onBelow(()=>{
  if(entry.plan)startTiles(sc,entry.map,entry.plan,entry.q,entry.baseMs);
  for(const r of sc.rooms){ANIMS[r.id]={};inRoom(r,()=>r.enter?.())}
 });
 SIGHT.drawn=null;requestFrame();
}
function closeBelow(){
 const B=BELOW;B.wanted=null;
 if(B.sc){onBelow(()=>{releaseFloorCache();releaseTiles();releaseOcc();releaseSkyMask()});B.sc=B.kept=null}
 for(const t of['tex','shade','fog'])if(B[t]){gl.deleteTexture(B[t]);B[t]=null}
 if(B.fb){gl.deleteFramebuffer(B.fb);gl.deleteRenderbuffer(B.sb);B.fb=B.sb=null}
 for(const c of['solid','open'])if(B[c]){B[c].width=0;B[c]=null}
 B.cells=null;B.after.length=0;
}

/* ---- where the upper floor is open ----------------------------------------- */
const COVER_FS=`precision mediump float;varying vec2 uv;uniform sampler2D A;void main(){gl_FragColor=vec4(texture2D(A,uv).a);}`;   // how much a picture covers
const OPEN_CELL=60;
/* reads the cover of the upper floor's artwork once: a mask for its fog and particles, one softened for the shadow it throws, and the squares that are open at all.
   A painted shadow is not a floor: it lies on what is beneath */
function findOpenings(){
 const B=BELOW,k=B.k=maskScale(),w=B.mw=Math.round(FW*k),h=B.mh=Math.round(FH*k),map=TILES.base||IMGS[scene.rooms[0].id]._map;
 const fb=gl.createFramebuffer(),t=floorTexture(w,h),px=new Uint8Array(w*h*4),p=B.cover||(B.cover=prog(COVER_FS));
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.viewport(0,0,w,h);gl.disable(gl.BLEND);
 gl.useProgram(p.p);bind(0,map.a);gl.uniform1i(p.u.A,0);gl.uniform4f(p.u.r,0,0,FW,FH);gl.uniform4f(p.u.cam,0,0,2/FW,2/FH);gl.uniform2f(p.u.rot,1,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,px);
 gl.enable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,gl.canvas.width,gl.canvas.height);gl.deleteFramebuffer(fb);gl.deleteTexture(t);
 const canvas=()=>Object.assign(document.createElement('canvas'),{width:w,height:h}),solid=B.solid=canvas(),open=B.open=canvas(),sx=solid.getContext('2d'),ox=open.getContext('2d'),si=sx.createImageData(w,h),oi=ox.createImageData(w,h);
 const cols=B.cols=Math.ceil(FW/OPEN_CELL),rows=Math.ceil(FH/OPEN_CELL);B.cells=new Uint8Array(cols*rows);B.cover8=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const a=clamp((px[((h-1-y)*w+x)*4]/255-.55)/.35),i=y*w+x,v=Math.round(a*255);   // the framebuffer has its first row at the bottom
  B.cover8[i]=v;si.data[i*4+3]=v;oi.data[i*4+3]=255-v;if(v<200)B.cells[Math.min(rows-1,y/k/OPEN_CELL|0)*cols+Math.min(cols-1,x/k/OPEN_CELL|0)]=1;
 }
 sx.putImageData(si,0,0);ox.putImageData(oi,0,0);
 const s=Object.assign(document.createElement('canvas'),{width:Math.ceil(w/2),height:Math.ceil(h/2)}),c=s.getContext('2d');c.filter=`blur(${11*k/2}px)`;c.drawImage(solid,0,0,s.width,s.height);B.shade=tex(s);s.width=0;
}
/* is the upper floor open at this point? */
const openAt=(x,y)=>{const B=BELOW,i=Math.floor(x*B.k),j=Math.floor(y*B.k);return!!B.cells&&i>=0&&j>=0&&i<B.mw&&j<B.mh&&B.cover8[j*B.mw+i]<128};
/* is any of this rectangle open? */
function openIn(x0,y0,x1,y1){
 const B=BELOW,rows=B.cells.length/B.cols,c=v=>Math.floor(v/OPEN_CELL);
 for(let j=Math.max(0,c(y0));j<=Math.min(rows-1,c(y1));j++)for(let i=Math.max(0,c(x0));i<=Math.min(B.cols-1,c(x1));i++)if(B.cells[j*B.cols+i])return true;
 return false;
}
/* fn on the lower floor, when the point is seen through an opening */
const throughOpening=(x,y,fn)=>BELOW.sc&&!BELOW.on&&openAt(x,y)?onBelow(fn):null;

/* ---- painting it ------------------------------------------------------------ */
const belowMoving=()=>!!BELOW.sc&&onBelow(()=>inMotion());
const belowAmbient=()=>!!BELOW.sc&&onBelow(()=>floorLiquidsInView()||spellAmbient()||parts.length>0||rings.length>0||scene.rooms.some(atmospheric));
/* the lower floor's own pass, into the framebuffer FRAME_TO. v: [x,y,w,h] for a picture of that part of the floor, else the view on the table */
function paintBelow(t,dt,w,h,v=null){
 const c=scene.cfg,rs=scene.rooms,each=f=>{for(const r of rs)inRoom(r,()=>f(r))},skyAbove=!!BELOW.kept.scene.cfg.sky&&!((BELOW.kept.scene.cfg.level??0)<0);
 if(v){CAM=[v[0],v[1],2/v[2],2/v[3]];VIEWR=[v[0],v[1],v[0]+v[2],v[1]+v[3]];LIGHTCULL=TILES.on?VIEWR:null}else camera();
 activeSpells=orderedSpells().filter(e=>e.record.floor===scene.id);spellLightSegments=activeSpells.filter(e=>e.record.blocks.light&&!e.record.covered).flatMap(e=>e.segments);spellLightKey=spellLightSegments.length?JSON.stringify(spellLightSegments):'';
 torch=LIGHT[scene.id]??c.light??1;
 // its lamps shine without their flicker, so that the picture can rest
 steadyLights=true;try{each(r=>{if(!r.animating||r.animating())r.update?.(t,dt);if(!underRoof(r)){r.environmentLights?.(t);r.lights?.(t)}})}finally{steadyLights=false}
 spellLights();sightFrame();
 if(!skyAbove)skyFrame(dt);else if(skyOn())skyMask();   // hour and weather are the same for both floors, and the upper one keeps them
 if(fogOn())fogMask();
 const flash=Math.max(...rs.map(r=>ANIMS[r.id]?.flash||0)),ambient=1+flash*1.2,wasGlow=FRAMEGLOW,colour=typeof c.ambient==='function'?inRoom(rs[0],()=>c.ambient(t)):c.ambient||[.43,.4,.52],glow=FRAMEGLOW=(c.mapGlow??1.1)*Math.max(.25,torch);
 const key=floorLightKey(ambient,colour,glow)+'|'+CAM.join()+'|'+TILES.ver,base=()=>draw(TILES.base||IMG._map,0,0,FW,FH,{glow,ground:true});
 beginLit(ambient,colour,lightOcclusionOn());
 gl.bindFramebuffer(gl.FRAMEBUFFER,FRAME_TO);gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT);
 const whole=TILES.on&&!v?()=>drawTiles(glow):base,lower=()=>drawFloor(TILES.on?TILES:IMG._map,glow,key,false,null,whole,[VIEWR[0],VIEWR[1],VIEWR[2]-VIEWR[0],VIEWR[3]-VIEWR[1]]);
 if(v)base();else lower();
 paintLayers(t,dt,!!v,()=>v||!FLOOR_CACHE.tex||FLOOR_CACHE.key!==key?whole():lower());FRAMEGLOW=wasGlow;
}
/* a framebuffer with a texture of w x h, and the stencil that marks on the ground need */
function belowTarget(w,h){
 const fb=gl.createFramebuffer(),t=floorTexture(w,h),sb=gl.createRenderbuffer();
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
 gl.bindRenderbuffer(gl.RENDERBUFFER,sb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.STENCIL_INDEX8,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.STENCIL_ATTACHMENT,gl.RENDERBUFFER,sb);
 gl.bindFramebuffer(gl.FRAMEBUFFER,FRAME_TO);return{fb,t,sb};
}
/* before a frame of the upper floor: bring the picture of the lower one up to date */
function belowFrame(t,dt){
 const B=BELOW;if(!B.sc)return;
 const w=gl.canvas.width,h=gl.canvas.height;
 if(B.w!==w||B.h!==h||!B.fb){
  if(B.fb){gl.deleteFramebuffer(B.fb);gl.deleteRenderbuffer(B.sb);gl.deleteTexture(B.tex)}
  const n=belowTarget(w,h);Object.assign(B,{fb:n.fb,tex:n.t,sb:n.sb,w,h,stale:true});onBelow(()=>{if(TILES.on)tileBudget()});
 }
 camera();const seen=CAM.join();if(!openIn(...VIEWR)){B.stale=true;return}   // nothing of it is in view
 const moving=onBelow(()=>inMotion()||floorLiquidsInView()||spellAmbient());
 if(!moving&&!B.moved&&!B.stale&&B.seen===seen)return;
 Object.assign(B,{moved:moving,stale:false,seen});B.painted++;
 const target=FRAME_TO;FRAME_TO=B.fb;
 try{onBelow(()=>paintBelow(t,dt,w,h))}finally{FRAME_TO=target;gl.bindFramebuffer(gl.FRAMEBUFFER,FRAME_TO)}
}
/* how it looks from above: a little darker, cooler and softer, in the shadow of the floor over it, and black where its own fog lies */
const BELOW_FS=`precision highp float;varying vec2 uv,w;uniform sampler2D A,F,D;uniform vec2 fsz,px;uniform float fog;
void main(){vec2 p=vec2(uv.x,1.-uv.y);vec3 c=texture2D(A,p).rgb*.4+(texture2D(A,p+px).rgb+texture2D(A,p-px).rgb+texture2D(A,p+vec2(px.x,-px.y)).rgb+texture2D(A,p+vec2(-px.x,px.y)).rgb)*.15;
c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.88)*vec3(.72,.75,.82);
c*=1.-.62*texture2D(D,(w-vec2(16.,26.))*fsz).a;
gl_FragColor=vec4(mix(vec3(.0235,.0196,.0353),c,fog>.5?texture2D(F,w*fsz).a:1.),1.);}`;
/* under the upper floor's own artwork. t: the picture, of the part of the floor [x,y,w,h] */
function drawBelow(t,[x,y,w,h],pw,ph,fogged=true){
 const B=BELOW,p=B.prog||(B.prog=prog(BELOW_FS)),fog=onBelow(()=>{
  if(!fogOn())return false;if(B.fogVer!==SIGHT.fogVersion){if(B.fog)gl.deleteTexture(B.fog);B.fog=tex(SIGHT.mask);B.fogVer=SIGHT.fogVersion}return true});
 gl.useProgram(p.p);bind(0,t);gl.uniform1i(p.u.A,0);bind(5,fog?B.fog:WHITE);gl.uniform1i(p.u.F,5);bind(6,B.shade);gl.uniform1i(p.u.D,6);
 const soft=.7*pw/w;gl.uniform2f(p.u.px,soft/pw,soft/ph);gl.uniform2f(p.u.fsz,1/FW,1/FH);gl.uniform1f(p.u.fog,fog?1:0);
 gl.uniform4f(p.u.r,x,y,w,h);gl.uniform4f(p.u.cam,...CAM);gl.uniform2f(p.u.rot,1,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.useProgram(P1.p);
}
/* its flames, motes and sparks on the fx canvas, cut away where the fog below or the floor above covers them */
function belowFx(t,dt){
 if(!BELOW.sc||!openIn(...VIEWR))return;
 onBelow(()=>{
  drawSpellFx(t,dt);fx.globalCompositeOperation='lighter';
  for(const r of scene.rooms)inRoom(r,()=>{r.fx?.(t,dt);if(atmospheric(r)){ambientFx=true;try{r.atmosphere(t,dt)}finally{ambientFx=false}}});
  drawParts(dt);
  if(fogOn()&&SIGHT.mask){fx.globalAlpha=1;fx.globalCompositeOperation='destination-in';fx.drawImage(SIGHT.mask,0,0,FW,FH)}
 });
 fx.globalAlpha=1;fx.globalCompositeOperation='destination-out';fx.drawImage(BELOW.solid,0,0,FW,FH);fx.globalCompositeOperation='source-over';
}
/* the same for a still picture of part [x,y,w,h] of the floor (the DM's Entire Map): the lower floor painted for it alone, into a texture of cw x ch */
function belowPicture(t,v,cw,ch){
 if(!BELOW.sc||!openIn(v[0],v[1],v[0]+v[2],v[1]+v[3]))return null;
 const keep=[CAM,VIEWR,LIGHTCULL],target=FRAME_TO,n=belowTarget(cw,ch);
 try{FRAME_TO=n.fb;onBelow(()=>paintBelow(t,0,cw,ch,v))}
 finally{FRAME_TO=target;[CAM,VIEWR,LIGHTCULL]=keep;gl.deleteFramebuffer(n.fb);gl.deleteRenderbuffer(n.sb);gl.bindFramebuffer(gl.FRAMEBUFFER,FRAME_TO);BELOW.stale=true}
 return n.t;
}

/* ---- going up and down ------------------------------------------------------- */
/* floors that stand on each other lie on one grid: the view stays where it is */
function sameGrid(a,b){
 const down=sc=>{const out=[];for(let s=sc;s&&!out.includes(s);s=floorUnder(s))out.push(s);return out};
 return!!a&&!!b&&a!==b&&(down(a).includes(b)||down(b).includes(a));
}
/* the floor being left stays as a picture over the new one and fades */
function fadeFloor(){
 if(document.hidden||!ready||!scene)return;
 const c=$('fade'),x=c.getContext('2d'),[w,h,k]=backingSize();c.width=w;c.height=h;
 frame(performance.now());   // the graphics card keeps a picture only until the end of the task that painted it
 for(const id of['gl','grid','fx','fog']){const s=$(id);if(closeUp())x.drawImage(s,0,0,w,h);else x.drawImage(s,(innerWidth/2-view.cx*scale)*k,(innerHeight/2-view.cy*scale)*k,FW*scale*k,FH*scale*k)}
 c.getAnimations().forEach(a=>a.cancel());c.style.display='block';
 c.animate([{opacity:1},{opacity:0}],{duration:420,delay:40,easing:'ease-in-out',fill:'both'}).onfinish=()=>{c.style.display='none';c.width=c.height=0};
}
