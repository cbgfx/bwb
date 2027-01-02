/* ============================================================================
   TILES  (engine/tiles.js): large floors, painted and kept in pieces.
   A floor up to the standard 1920 x 1080 is painted whole, as always. A larger one (size:[w,h]) would need
   more texture memory than one map should take, and can exceed the largest texture the GPU accepts, so:
     - It is painted once at low resolution, no more than 2048 pixels across. That is the fitted map and the
       DM's Entire Map, and the pass that records the walls.
     - Closer in, it is shown in square tiles (tileSide) at the resolution the zoom needs (2, 1, 0.5 ... pixels
       per unit; 1.5 in a finished map), each with a 16-pixel margin so relief and blur match where tiles meet. Each is painted
       with 128 units of ground around it, then cut down, so shadows blurred across its edge come out complete.
       Tiles paint on the processor (willReadFrequently): the GPU canvas blurs shadows differently with canvas size.
     - Tiles in view come first, nearest the centre first, one per task so the page stays responsive;
       until then the low-resolution map stands in. In spare moments the ring around the view is made ready too.
     - While the view moves nothing is painted, but tiles that are stored (a finished map, or kept as below) are
       loaded all the same, one a frame, those ahead in the direction of travel before they are seen.
     - Tiles are freed, least recently seen first, once their texture memory passes the budget: one and a half
       times what the window can show at once. Tiles on screen are never freed.
     - A finished tile is also kept in system memory as lossless images (WebP, else PNG), up to TILES.keptBudget.
       Returning to it decodes and uploads it in a few milliseconds instead of painting it again.
   A tile is painted from the same code and the same random numbers every time (region() in paint.js), so a
   tile painted again looks exactly as before. Rooms, fog, doors and puzzles never depend on which tiles exist.
   ========================================================================== */
const TILES={on:false,sc:null,base:null,plan:null,qb:1,map:new Map(),bytes:0,budget:0,ver:0,timer:0,frame:0,A:16,M:128,painted:0,baseMs:0,tileMs:[],settle:120,lastView:'',movedAt:0,centre:null,speed:[0,0],loadedIn:-1,kept:new Map(),keptBytes:0,keptBudget:128*1048576,codec:undefined,loading:null,reused:0,reuseMs:[]};
let maxTex=0;
/* whole: no larger than the standard floor, and within the GPU's texture limit */
const tiledFloor=(w,h)=>{maxTex=maxTex||gl.getParameter(gl.MAX_TEXTURE_SIZE);return w*h>W*H||Math.max(w,h)*Q>maxTex};
/* a tile's side in pixels. At 1.5 pixels a unit, the level finished maps are stored at, 576 keeps it a whole number of units (384), four to a repeat of the ground.
   scripts/artwork-codec.mjs has the same rule */
const tileSide=q=>q===1.5?576:512;
const tileBytes=q=>(tileSide(q)+2*TILES.A)**2*8;   // colour and material textures, RGBA
const tileKey=(floor,q,x,y)=>JSON.stringify([floor,q,x,y]);
/* the canvases of a tiled floor: the window, scaled down to at most the pixels of 1920 x 1080, as whole floors are */
function backingSize(){const k=Math.min(1,Math.sqrt(W*H/(innerWidth*innerHeight)));return[Math.round(innerWidth*k),Math.round(innerHeight*k),k]}
function tileBudget(){const q=preparedArtworkActive()&&PREPARED_ART.tileLevels?.[TILES.sc?.id]?.at(-1)||Q,T=tileSide(q),k=Math.SQRT2,[bw,bh]=backingSize(),n=(Math.ceil(bw*k/T)+1)*(Math.ceil(bh*k/T)+1);TILES.budget=Math.ceil(n*1.5)*tileBytes(q)}
/* paint part of the floor at q pixels per unit, with m units more ground around it that is then cut away.
   record: the one full pass that notes where every region() leaves the random numbers.
   With m, returns the pixels of the part itself, {a,m} as ImageData; the relief blur covers only that part and its reach */
function paintArea(x,y,w,h,q,record=false,m=TILES.M){
 const steps=paintAreaSteps(x,y,w,h,q,TILES.plan,record,m);
 let step;while(!(step=steps.next()).done){}
 return step.value;
}
/* a part of a repeating ground alone (GROUNDS in engine/reuse.js), for the compiler */
function paintGround({kind,options},x,y,w,h,q){
 const {sc,plan}=TILES;
 TILES.sc={cfg:{reuse:true,paint:L=>GROUNDS[kind](L,options)},rooms:[]};TILES.plan={i:0,seeds:[],next:[],record:false};
 try{return paintArea(x,y,w,h,q)}finally{TILES.sc=sc;TILES.plan=plan}
}
/* where the crowns of painted trees show in one square of the floor, as a mask of one pixel a unit, for the compiler: the square painted twice,
   with every crown flat black and flat white (drawVariant in engine/reuse.js). What a roof covers of a tree is left out by itself */
function crownSheet({area,names}){
 const was=TILES.plan,own=CROWN_FIND,paint=colour=>{CROWN_FIND={names:new Set(names),colour};TILES.plan={i:0,seeds:[],next:[],record:false};return paintArea(...area,1).a};
 try{TILES.sc=scene;return liquidShown(paint('#000'),paint('#fff'),1.15)}finally{CROWN_FIND=own;TILES.plan=was}
}
const stagedTilePaint=sc=>sc.cfg.paint?.constructor.name==='GeneratorFunction';
function* paintAreaSteps(x,y,w,h,q,P,record,m){
 let L,steps,handedOff=false;
 const pw=Math.round(w*q),ph=Math.round(h*q),o=Math.round(m*q),r=Math.ceil(3*.8*q)+2;
 const atResolution=fn=>{
  const was=Q;Q=q;P.record=record;
  try{return fn()}finally{Q=was;P.record=false}
 };
 try{
  L=atResolution(()=>layer(w+2*m,h+2*m,{willReadFrequently:true}));
  const [ox,oy]=[(m-x)*q,(m-y)*q].map(tidy);   // a whole number of pixels, whatever the tile's place in units rounds to
  for(const c of[L.a,L.m])c.setTransform(q,0,0,q,ox,oy);
  Object.assign(L,{view:[x-m,y-m,x+w+m,y+h+m],plan:P,ox,oy});
  if(TILES.sc.cfg.artLayout&&m){
   const halo=r/q;
   L.artBounds=[x-halo,y-halo,x+w+halo,y+h+halo];
  }
  P.i=0;steps=paintFloorSteps(TILES.sc,L);
  while(!atResolution(()=>steps.next()).done)yield;
  atResolution(()=>finishMap(L,m?[Math.max(0,o-r),Math.max(0,o-r),Math.min(L.m.canvas.width,pw+2*r),Math.min(L.m.canvas.height,ph+2*r)]:null));
  if(!m){handedOff=true;return L}
  yield;
  const a=L.a.getImageData(o,o,pw,ph);
  yield;
  return {a,m:L.m.getImageData(o,o,pw,ph)};
 }finally{
  steps?.return();
  if(L&&!handedOff)L.a.canvas.width=L.m.canvas.width=0;
 }
}
/* a tile's textures from its pixels (ImageData or ImageBitmap) */
const tileSprite=px=>({a:tex(px.a),m:tex(px.m),w:px.a.width,h:px.a.height,mw:px.m.width,mh:px.m.height});
const tileSpriteBytes=t=>t.w*t.h*4+(t.mw??t.w)*(t.mh??t.h)*4;
function tileBaseLevel(w,h){
 const B=Math.min(2048,maxTex);let q=Q;while(Math.max(w,h)*q>B)q/=2;return q;
}
function startTiles(sc,base,plan,q,baseMs){
 Object.assign(TILES,{on:true,sc,base,qb:q,plan,baseMs,lastView:'',centre:null,speed:[0,0],ver:TILES.ver+1});tileBudget();
 if(TILES.codec===undefined){TILES.codec=null;tileCodec().then(c=>TILES.codec=c)}
}
function releaseTiles(){
 clearTimeout(TILES.timer);TILES.timer=0;TILES.loading=null;cancelTilePaint();   // kept tiles stay: changing floors and back reuses them
 for(const t of TILES.map.values())freeSprite(t);TILES.map.clear(); // the scene cache owns the base
 Object.assign(TILES,{on:false,sc:null,base:null,plan:null,bytes:0});
}
/* tile resolution for the zoom: use detail tiles whenever the screen needs more pixels than the low-res overview provides */
function tileLevel(){
 const screenQ=scale*backingSize()[2];
 if(screenQ<=TILES.qb*1.05)return 0;
 const q=Math.min(Q,2**Math.ceil(Math.log2(screenQ)));
 if(q<=TILES.qb)return 0;
 const baked=preparedArtworkActive()&&PREPARED_ART.tileLevels?.[TILES.sc?.id];
 if(Array.isArray(baked)&&baked.length){
  for(const lvl of baked)if(lvl>=q)return lvl;
  return baked[baked.length-1];
 }
 return q;
}
function tilesIn(q,[x0,y0,x1,y1],ring){const U=tileSide(q)/q,o=[],nx=Math.ceil(FW/U)-1,ny=Math.ceil(FH/U)-1;
 const shown=(ix,iy)=>!BELOW.on||openIn(ix*U,iy*U,(ix+1)*U,(iy+1)*U);   // of a floor below only what shows through the one above
 for(let iy=Math.max(0,Math.floor(y0/U)-ring);iy<=Math.min(ny,Math.floor((y1-1e-6)/U)+ring);iy++)for(let ix=Math.max(0,Math.floor(x0/U)-ring);ix<=Math.min(nx,Math.floor((x1-1e-6)/U)+ring);ix++)if(shown(ix,iy))o.push([ix,iy]);return o}
/* neighbours share a hair of ground: a pixel exactly on the edge would otherwise be left out by both, a dark line across the map */
const tileClip=(x,y,U)=>[x-.03,y-.03,x+U+.03,y+U+.03];
/* called for the floor pass of a frame; a tile not painted yet shows the low-resolution map in its place */
function drawTiles(glow){
 const q=tileLevel();if(!q){draw(TILES.base,0,0,FW,FH,{glow,ground:true});return}
 const U=tileSide(q)/q,a=TILES.A/q;if(noteView())wantTiles();
 for(const[ix,iy]of tilesIn(q,VIEWR,0)){const x=ix*U,y=iy*U,clip=tileClip(x,y,U),t=TILES.map.get(tileKey(TILES.sc.id,q,ix,iy));lightsNear(x-1,y-1,x+U+1,y+U+1);
  if(t){t.seen=TILES.frame;draw(t,x-a,y-a,U+2*a,U+2*a,{glow,clip,ground:true})}else{draw(TILES.base,0,0,FW,FH,{glow,clip,ground:true});wantTiles()}}
 lightsNear();
}
TILES.paint=null;TILES.paintFrame=0;
function cancelTilePaint(){
 if(TILES.paintFrame)cancelAnimationFrame(TILES.paintFrame);
 TILES.paintFrame=0;TILES.paint?.steps.return();TILES.paint=null;
}
const wantTiles=()=>{if(TILES.on&&!TILES.timer&&!TILES.paintFrame&&!document.hidden)TILES.timer=setTimeout(onThisFloor(pumpTiles),0)};   // a hidden player page paints nothing; its next frame asks again
/* has the view changed since the last look? Measures how fast it travels, in units a second. A jump to another place or another zoom is not travel */
function noteView(now=performance.now()){
 const v=VIEWR.join();if(v===TILES.lastView)return false;
 const [x0,y0,x1,y1]=VIEWR,at=[(x0+x1)/2,(y0+y1)/2,x1-x0],was=TILES.centre,dt=(now-TILES.movedAt)/1000;
 if(was&&dt<.25&&Math.abs(was[2]-at[2])<1&&Math.hypot(at[0]-was[0],at[1]-was[1])<at[2]/4){
  if(dt>0)TILES.speed=TILES.speed.map((s,i)=>lerp(s,(at[i]-was[i])/dt,.4));
 }else TILES.speed=[0,0];
 TILES.centre=at;TILES.lastView=v;TILES.movedAt=now;return true;
}
/* The tiles worth holding at level q, most urgent first, no more than the budget allows: those in view, nearest the middle first; then those the
   view reaches within `ahead` seconds, in the order of arrival; then the rest of the ring around it. Gives [the list, how many of them are in view] */
function tilesWanted(q,moving,ahead=1.5){
 const U=tileSide(q)/q,[x0,y0,x1,y1]=VIEWR,cx=(x0+x1)/2,cy=(y0+y1)/2,key=([ix,iy])=>ix+','+iy,far=([ix,iy])=>Math.hypot((ix+.5)*U-cx,(iy+.5)*U-cy);
 const vis=tilesIn(q,VIEWR,0).sort((a,b)=>far(a)-far(b)),seen=new Set(vis.map(key)),[vx,vy]=moving?TILES.speed:[0,0],soon=[];
 const gap=(lo,hi,a)=>a>=hi?a-hi:a+U<=lo?a+U-lo:0,time=(g,v)=>g===0?0:g*v>0?g/v:Infinity;
 const wide=[x0+Math.min(0,vx*ahead),y0+Math.min(0,vy*ahead),x1+Math.max(0,vx*ahead),y1+Math.max(0,vy*ahead)],ring=new Set(tilesIn(q,VIEWR,1).map(key));
 for(const t of tilesIn(q,wide,1)){
  if(seen.has(key(t)))continue;
  const at=Math.max(time(gap(x0,x1,t[0]*U),vx),time(gap(y0,y1,t[1]*U),vy));
  if(at<=ahead)soon.push([at,t]);else if(ring.has(key(t)))soon.push([ahead+far(t),t]);
 }
 soon.sort((a,b)=>a[0]-b[0]);
 return[[...vis,...soon.map(s=>s[1]).slice(0,Math.max(0,Math.floor(TILES.budget/tileBytes(q))-vis.length))],vis.length];
}
/* Get one tile, then free what the budget no longer allows. Painting waits until the view stands still, as one tile can take half a second on a slow
   machine. Loading a stored one is short, and its decoding is not done here: it goes on while the players pan, no more than one tile a frame */
function pumpTiles(){
 TILES.timer=0;const q=tileLevel();if(!TILES.on||!q||document.hidden){cancelTilePaint();return}
 const now=performance.now();noteView(now);
 const moving=now-TILES.movedAt<TILES.settle,later=ms=>{TILES.timer=setTimeout(onThisFloor(pumpTiles),ms)};
 if(moving)cancelTilePaint();
 if(TILES.loading)return;   // a stored tile is being decoded; it asks again when done
 if(moving&&TILES.loadedIn===TILES.frame){later(4);return}
 const key=([ix,iy])=>tileKey(TILES.sc.id,q,ix,iy),cache=TILES.sc.cfg.cacheArtwork!==false,[wanted,inView]=tilesWanted(q,moving);
 const stored=k=>cache&&(TILES.kept.has(k)||hasPreparedArtwork(artworkKey('tile',...JSON.parse(k)))&&!TILES.diskMiss.has(k));
 const at=wanted.findIndex(t=>{const k=key(t);return!TILES.map.has(k)&&(!moving||stored(k))}),next=wanted[at],visible=at<inView;
 if(!next){if(moving)later(TILES.settle/2);return}
 if(!visible&&!moving&&(SCENE_ART.pending||SCENE_ART.queued||dragging||panning)){cancelTilePaint();return}
 const k=key(next),keep=new Set(wanted.map(key));
 if(TILES.paint&&TILES.paint.key!==k)cancelTilePaint();
 if(cache&&TILES.kept.has(k)){reuseTile(k,q);return}
 const diskKey=artworkKey('tile',TILES.sc.id,q,...next);
 if((hasPreparedArtwork(diskKey)||artworkStorageReady)&&cache&&!TILES.diskMiss.has(k)){
  loadDiskTile(k,diskKey,q);return;
 }
 if(cache&&preparedArtworkActive()&&PREPARED_ART.tilesBaked){
  reportPreparedFallback(diskKey);
 }
 PREPARED_STATE.tilePaintCalls++;
 const[ix,iy]=next,U=tileSide(q)/q,a=TILES.A/q,area=[ix*U-a,iy*U-a,U+2*a,U+2*a,q],start=performance.now();
 let px,elapsed;
 if(stagedTilePaint(TILES.sc)){
  const job=TILES.paint??={key:k,visible,seed,ms:0,steps:paintAreaSteps(...area,{...TILES.plan},false,TILES.M)};
  const before=seed;let step;
  try{
   seed=job.seed;
   do{step=job.steps.next()}while(!step.done&&performance.now()-start<4&&!navigator.scheduling?.isInputPending?.());
  }catch(error){cancelTilePaint();throw error}
  finally{job.seed=seed;seed=before}
  job.ms+=performance.now()-start;
  if(!step.done){
   TILES.paintFrame=requestAnimationFrame(onThisFloor(()=>{TILES.paintFrame=0;wantTiles()}));
   return;
  }
  TILES.paint=null;px=step.value;elapsed=job.ms;
 }else{
  px=paintArea(...area);elapsed=performance.now()-start;
 }
 const t=Object.assign(tileSprite(px),{q,floor:true,seen:TILES.frame});
 TILES.tileMs.push(elapsed);if(TILES.tileMs.length>200)TILES.tileMs.shift();
 TILES.painted++;addTile(k,t,keep,visible);
 if(cache)keepTile(k,px);
 if(artworkStorageReady&&cache)keepArtwork(diskKey,px.a.width,px.a.height,null,()=>px);
 wantTiles();
}
TILES.diskMiss=new Set();
/* A stored tile has arrived. The view may have moved on since it was asked for: what to keep, and whether it shows, is judged now */
function tileArrived(k,q,px,t0){
 const[wanted,inView]=tilesWanted(q,performance.now()-TILES.movedAt<TILES.settle),at=new Map(wanted.map(([ix,iy],i)=>[tileKey(TILES.sc.id,q,ix,iy),i]));
 addTile(k,Object.assign(tileSprite(px),{q,floor:true,seen:TILES.frame}),at,at.get(k)<inView);TILES.loadedIn=TILES.frame;
 TILES.reused++;TILES.reuseMs.push(performance.now()-t0);if(TILES.reuseMs.length>200)TILES.reuseMs.shift();
}
function loadDiskTile(k,diskKey,q){
 const job={};TILES.loading=job;const t0=performance.now();
 readArtwork(diskKey).then(onThisFloor(px=>{
  if(TILES.loading!==job||document.hidden){
   if(px?.prepared){releaseDecodedImage(px.a);releaseDecodedImage(px.m)}
   return;
  }
  const side=tileSide(q)+2*TILES.A;
  if(!px?.m||px.a.width!==side||px.a.height!==side){
   if(px?.prepared){
    reportPreparedIssue('metadata',diskKey,'Tile dimensions disagree with layout');
    releaseDecodedImage(px.a);releaseDecodedImage(px.m);
   }
   if(TILES.diskMiss.size>=1024)TILES.diskMiss.delete(TILES.diskMiss.values().next().value);
   TILES.diskMiss.add(k);return;
  }
  tileArrived(k,q,px,t0);
  if(px.prepared){releaseDecodedImage(px.a);releaseDecodedImage(px.m)}else keepTile(k,px);
 })).finally(onThisFloor(()=>{if(TILES.loading===job){TILES.loading=null;wantTiles()}}));
}
/* hold a tile's textures, then free what the budget no longer allows, never anything in keep */
function addTile(k,t,keep,visible){
 t.q=JSON.parse(k)[1];   // its pixels per unit, for the relief
 t.bytes=tileSpriteBytes(t);TILES.map.set(k,t);TILES.bytes+=t.bytes;
 while(TILES.bytes>TILES.budget){let old=null;for(const[k2,v]of TILES.map)if(!keep.has(k2)&&(!old||v.seen<old[1].seen))old=[k2,v];if(!old)break;freeSprite(old[1]);TILES.map.delete(old[0]);TILES.bytes-=old[1].bytes}
 if(visible){TILES.ver++;requestFrame()}
}
/* keep a finished tile as lossless images; the browser encodes them off the main thread */
const KEEPC=document.createElement('canvas');
const tileEncodes=new Set();
function keepTile(kk,px){
 if(!TILES.codec||TILES.kept.has(kk)||tileEncodes.has(kk)||tileEncodes.size>=6)return;
 tileEncodes.add(kk);const c=KEEPC,x=c.getContext('2d',{willReadFrequently:true});c.width=px.a.width;c.height=px.a.height;
 const enc=d=>{x.putImageData(d,0,0);return new Promise(r=>c.toBlob(r,TILES.codec,1))};   // the canvas is copied when toBlob is called
 const pa=enc(px.a),pm=enc(px.m);
 Promise.all([pa,pm]).then(([a,m])=>{if(!a||!m||TILES.kept.has(kk))return;const e={a,m,bytes:a.size+m.size,used:performance.now()};TILES.kept.set(kk,e);TILES.keptBytes+=e.bytes;
  while(TILES.keptBytes>TILES.keptBudget){let old=null;for(const[k2,v]of TILES.kept)if(!old||v.used<old[1].used)old=[k2,v];TILES.kept.delete(old[0]);TILES.keptBytes-=old[1].bytes}
 }).finally(()=>tileEncodes.delete(kk));
}
/* bring a kept tile back: decode off the main thread, upload, and carry on */
function reuseTile(k,q){
 const e=TILES.kept.get(k),job={},t0=performance.now();e.used=t0;TILES.loading=job;
 const dec=b=>createImageBitmap(b,{premultiplyAlpha:'none',colorSpaceConversion:'none'});
 Promise.allSettled([dec(e.a),dec(e.m)]).then(onThisFloor(([colour,material])=>{
  try{
   if(colour.status==='rejected'||material.status==='rejected')throw Error('Could not decode tile');
   if(TILES.loading!==job||document.hidden)return;
   tileArrived(k,q,{a:colour.value,m:material.value},t0);
  }finally{colour.value?.close();material.value?.close()}
 })).catch(()=>{if(TILES.kept.get(k)===e){TILES.kept.delete(k);TILES.keptBytes-=e.bytes}}).finally(onThisFloor(()=>{if(TILES.loading===job){TILES.loading=null;wantTiles()}}));
}
/* which lossless format this browser encodes exactly (canvas pixels in, the same pixels out of a texture's source): WebP, else PNG, else none */
async function tileCodec(){
 const n=64,c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d',{willReadFrequently:true});
 for(let i=0;i<400;i++){x.fillStyle=`rgba(${i*37%256},${i*91%256},${i*53%256},${(i%9+1)/9})`;x.fillRect(i*7%n,i*13%n,5,4)}
 const ref=x.getImageData(0,0,n,n).data,y=document.createElement('canvas').getContext('2d',{willReadFrequently:true});y.canvas.width=y.canvas.height=n;
 for(const type of['image/webp','image/png'])try{
  const b=await new Promise(r=>c.toBlob(r,type,1));if(!b||b.type!==type)continue;
  const bm=await createImageBitmap(b,{premultiplyAlpha:'none',colorSpaceConversion:'none'});y.clearRect(0,0,n,n);y.drawImage(bm,0,0);bm.close();
  const got=y.getImageData(0,0,n,n).data;let same=true;for(let i=0;i<ref.length;i++)if(Math.abs(got[i]-ref[i])>(ref[i|3]<255?2:0)){same=false;break}
  if(same)return type}catch{}
 return null;
}
/* the Entire Map of a large floor, or of one the player has zoomed in on: the low-resolution map, lit, with every room's moving pieces, read back once */
const OVI=document.createElement('canvas');
/* the detail tiles already painted for the player that lie in view v; none for the whole floor */
function overviewTiles(v){
 if(!TILES.on||v[2]>=FW&&v[3]>=FH)return[];
 const at=q=>tilesIn(q,[v[0],v[1],v[0]+v[2],v[1]+v[3]],0).map(([ix,iy])=>[q,ix,iy,TILES.map.get(tileKey(TILES.sc.id,q,ix,iy))]).filter(t=>t[3]);
 const a=at(1),b=at(2);return b.length>=a.length?b:a;
}
function overviewPixels(cw,ch,t,v){
 const low=belowPicture(t,v,cw,ch);if(low)relight();
 const fb=gl.createFramebuffer(),tx=floorTexture(cw,ch),was=CAM,scissor=gl.isEnabled(gl.SCISSOR_TEST);
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tx,0);
 const sb=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,sb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.STENCIL_INDEX8,cw,ch);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.STENCIL_ATTACHMENT,gl.RENDERBUFFER,sb);
 gl.disable(gl.SCISSOR_TEST);gl.viewport(0,0,cw,ch);gl.clear(gl.COLOR_BUFFER_BIT);
 const px=new Uint8Array(cw*ch*4);
 try{CAM=[v[0],v[1],2/v[2],2/v[3]];gl.useProgram(P1.p);
  if(low)drawBelow(low,v,cw,ch,false);
  const floor=()=>{draw(TILES.base||IMG._map,0,0,FW,FH,{glow:FRAMEGLOW,ground:true});
  for(const[q,ix,iy,tile]of overviewTiles(v)){const U=tileSide(q)/q,a=TILES.A/q,x=ix*U,y=iy*U;draw(tile,x-a,y-a,U+2*a,U+2*a,{glow:FRAMEGLOW,clip:tileClip(x,y,U),ground:true})}};
  floor();paintLayers(t,0,true,floor);drawFilter(cw,ch);
  gl.readPixels(0,0,cw,ch,gl.RGBA,gl.UNSIGNED_BYTE,px)}
 finally{CAM=was;gl.useProgram(P1.p);if(low)gl.deleteTexture(low);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,gl.canvas.width,gl.canvas.height);if(scissor)gl.enable(gl.SCISSOR_TEST);gl.deleteFramebuffer(fb);gl.deleteRenderbuffer(sb);gl.deleteTexture(tx)}
 if(OVI.width!==cw||OVI.height!==ch){OVI.width=cw;OVI.height=ch}
 const x=OVI.getContext('2d'),img=x.createImageData(cw,ch),row=cw*4;
 for(let y=0;y<ch;y++){img.data.set(px.subarray((ch-1-y)*row,(ch-y)*row),y*row)}for(let i=3;i<img.data.length;i+=4)img.data[i]=255;
 x.putImageData(img,0,0);return OVI;
}
