/* ============================================================================
   SIGHT  (engine/sight.js): fog of war and light occlusion.
   Both are off unless a floor (or a single room) sets fog:true or occlusion:true,
   so dungeons without them look and behave exactly as before.
     Walls painted with walls(), wallPath() or cottageWalls() block light and sight.
     room.doors() returns [{a:[x,y], b:[x,y], open:0..1}] across each doorway: closed
       parts block, an open doorway lets light through. The moment a door opens, the room
       on its far side is revealed whole (if the near side is), so players see in at once.
     Fog: each room starts hidden unless revealed:true; the DM reveals or conceals it.
       room.shape = [[x,y,w,h],...] is what Reveal uncovers (default [area]).
   ========================================================================== */
const SIGHT={rec:false,walls:[],baseSegs:[],segs:[],spellKey:'',ports:[],key:'',ver:0,open:null,doors:[],fogKey:'',fogVersion:0,secret:null,mask:null,drawn:null};
/* walls() and friends call this while a map is painted. The blocking line runs 12 units inside the wall */
function occludeRun(pts,closed){
 if(!SIGHT.rec)return;const n=pts.length,m=closed?n:n-1;
 for(let i=0;i<m;i++){const a=pts[i],b=pts[(i+1)%n],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<1)continue;const dx=(b[0]-a[0])/l,dy=(b[1]-a[1])/l,ox=dy*12,oy=-dx*12,e0=closed||i>0?14:0,e1=closed||i<m-1?14:0;
  SIGHT.walls.push([a[0]-dx*e0+ox,a[1]-dy*e0+oy,b[0]+dx*e1+ox,b[1]+dy*e1+oy])}
}
const fogOn=()=>!!scene?.cfg.fog,occOn=()=>!!scene?.cfg.occlusion;
const lightOcclusionOn=()=>occOn()||spellLightSegments.length>0;
const shapeOf=r=>r.shape||[r.area||[0,0,FW,FH]];
const inRects=(rs,x,y,p=0)=>rs.some(([a,b,w,h])=>x>=a-p&&x<=a+w+p&&y>=b-p&&y<=b+h+p);
/* walls within r of x,y: all that can shape a light which reaches no further */
const wallsNear=(x,y,r,segs)=>segs.filter(s=>Math.max(s[0],s[2])>=x-r&&Math.min(s[0],s[2])<=x+r&&Math.max(s[1],s[3])>=y-r&&Math.min(s[1],s[3])<=y+r);
/* the pixels of a w x h picture, k to the unit, that hold these [left,top,right,bottom] boxes with `pad` units round them */
const pixelBox=(boxes,k,pad,w,h)=>[Math.max(0,Math.floor((Math.min(...boxes.map(b=>b[0]))-pad)*k)),Math.max(0,Math.floor((Math.min(...boxes.map(b=>b[1]))-pad)*k)),Math.min(w,Math.ceil((Math.max(...boxes.map(b=>b[2]))+pad)*k)),Math.min(h,Math.ceil((Math.max(...boxes.map(b=>b[3]))+pad)*k))];
/* points seen from x,y: rays to every wall end, nearest hit on each */
function visPoly(x,y,segs,R=2600){
 const angs=[];for(const s of segs)for(const[px,py]of[[s[0],s[1]],[s[2],s[3]]]){const a=Math.atan2(py-y,px-x);angs.push(a-1e-4,a,a+1e-4)}
 for(let i=0;i<72;i++)angs.push(i/72*TAU-Math.PI);angs.sort((p,q)=>p-q);
 return angs.map(a=>{const dx=Math.cos(a),dy=Math.sin(a);let t=R;for(const s of segs){const ex=s[2]-s[0],ey=s[3]-s[1],den=dx*ey-dy*ex;if(Math.abs(den)<1e-9)continue;const qx=s[0]-x,qy=s[1]-y,u=(qx*ey-qy*ex)/den,v=(qx*dy-qy*dx)/den;if(u>.01&&u<t&&v>=0&&v<=1)t=u}return[x+dx*t,y+dy*t]});
}
/* is the straight line between two points clear of walls and closed doors? */
function clearLine(x0,y0,x1,y1){const dx=x1-x0,dy=y1-y0;return!spellSightBlocked([x0,y0],[x1,y1])&&!SIGHT.baseSegs.some(s=>{const ex=s[2]-s[0],ey=s[3]-s[1],den=dx*ey-dy*ex;if(Math.abs(den)<1e-9)return false;const qx=s[0]-x0,qy=s[1]-y0,u=(qx*ey-qy*ex)/den,v=(qx*dy-qy*dx)/den;return u>0&&u<1&&v>=0&&v<=1})}
/* every frame: walls plus the closed parts of doors; open doorways */
function sightFrame(){
 if(!fogOn()&&!lightOcclusionOn()&&!skyOn()&&!OV&&!SIGHT.spellKey)return;const segs=[],ports=[],doors=SIGHT.doors=[];
 for(const r of scene.rooms)inRoom(r,()=>{
  (r.doors?.()||[]).forEach((d,i)=>{const raw=clamp(+d.open||0),k=raw<.01?0:raw,[a,b]=[d.a,d.b],m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
   if(k<.98){const p=1-k;segs.push([a[0],a[1],lerp(a[0],m[0],p),lerp(a[1],m[1],p)],[b[0],b[1],lerp(b[0],m[0],p),lerp(b[1],m[1],p)])}
   doors.push(d);if(k>.35)ports.push(Object.assign({id:r.id+':'+i},d))});
  for(const kind of['architecture','furniture']){
   for(const item of layerItems(r,kind,'occluding')){
    if(!item.occlude||item.present===false||(typeof item.present==='function'&&!item.present()))continue;
    const occ=typeof item.occlude==='function'?item.occlude():item.occlude;
    if(Array.isArray(occ))for(const s of occ)segs.push(s);
   }
  }
 });
 // Wall runs are fixed for this floor. Only moving doors can change the per-frame key.
 const key=segs.map(s=>s.map(v=>v|0).join()).join('|');if(key!==SIGHT.key||spellLightKey!==SIGHT.spellKey){
  SIGHT.key=key;SIGHT.spellKey=spellLightKey;SIGHT.baseSegs=SIGHT.walls.concat(segs);
  SIGHT.segs=spellLightSegments.length?SIGHT.baseSegs.concat(spellLightSegments):SIGHT.baseSegs;SIGHT.ver++;
 }
 // a door that has just opened reveals the room beyond it; doors already open when the map loads do not
 const was=SIGHT.open;SIGHT.open=new Set(ports.map(d=>d.id));if(!was||!fogOn())return;let changed=false;
 // an opening that reports reveal:false reveals through its owner (e.g. an environmental transaction that undo can reverse)
 for(const d of ports){if(was.has(d.id)||d.reveal===false)continue;const[a,b]=[d.a,d.b],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n=[-(b[1]-a[1])/l,(b[0]-a[0])/l],m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
  const side=s=>scene.rooms.find(r=>inRects(shapeOf(r),m[0]+n[0]*s*34,m[1]+n[1]*s*34)),p=side(1),q=side(-1);
  for(const[x,y]of[[p,q],[q,p]])if(x&&y&&revealed(y)&&!revealed(x)){ALL.seen[x.id]=true;changed=true}}
 if(changed)save();
}
/* ---- roofs ---------------------------------------------------------------------
   floor.roofs = [{id, rooms:[...], x, y, w, h}]: a building nobody has entered shows its roof, not a black hole among the
   houses. effect: {name, ...} plays a shader effect in the shape of the roof (prism). The first of its rooms to be revealed takes the roof off; its other rooms are then dark like any unseen room. */
const roofsOn=()=>(scene?.cfg.roofs||[]).filter(f=>!f.rooms.some(id=>ALL.seen?.[id]));
const underRoof=r=>!!scene?.cfg.roofs?.length&&roofsOn().some(f=>f.rooms.includes(r.id));   // its lamps do not shine through the tiles
const roofRect=f=>[f.x-f.w/2,f.y-f.h/2,f.w,f.h];
/* painted at half the usual detail: a roof is large, plain and many stand in a town. notches: bites out of the eaves over the doors */
function roofSprite(d){
 const k=.5,L=layer((d.w+80)*k,(d.h+80)*k);both(L,c=>{c.translate((d.w+80)*k/2,(d.h+80)*k/2);c.scale(k,k)});
 place(L,d.asset,0,0,{...d.options,unique:true});
 if(d.notches.length)both(L,c=>{c.globalCompositeOperation='destination-out';c.fillStyle='#000';for(const n of d.notches)c.fillRect(...n);c.globalCompositeOperation='source-over'});
 for(const[x,y,w,h]of d.notches)clipTo(L,box(-d.w/2-8,-d.h/2-8,d.w+16,d.h+16),()=>ink(L,box(x,y,w,h),3.2));
 return L;
}
function drawRoofs(){
 for(const f of roofsOn()){const reach=Math.hypot(f.w,f.h)/2+60;if(f.x+reach<VIEWR[0]||f.x-reach>VIEWR[2]||f.y+reach<VIEWR[1]||f.y-reach>VIEWR[3])continue;
  const host=scene.rooms.find(r=>r.id===f.rooms[0]);inRoom(host,()=>{const s=IMG['roof:'+f.id];if(s)draw(s,f.x-f.w/2-40,f.y-f.h/2-40,f.w+80,f.h+80,{sky:1});if(s&&f.effect)effect(f.effect.name,f.x-f.w/2-40,f.y-f.h/2-40,f.w+80,f.h+80,{mask:s,...f.effect})})}
}
/* ---- fog ----------------------------------------------------------------------- */
const revealed=r=>!!ALL.seen?.[r.id]||overlooked(r);
/* does this room of floor sc lie under the open sky? A roof that ends a little short of the walls does not make it open */
const OUTDOORS=new WeakMap();
function outdoors(r,sc){
 let v=OUTDOORS.get(r);if(v!==undefined)return v;
 const sky=sc.cfg.sky,open=!!sky&&!((sc.cfg.level??0)<0);
 v=open&&shapeOf(r).some(([x,y,w,h])=>w>60&&h>60&&uncovered([x+26,y+26,x+w-26,y+h-26],sky.indoors||[]));
 OUTDOORS.set(r,v);return v;
}
/* From an open place high up (a wall walk, a terrace) everything under the sky below is in sight, though nobody has been there.
   It is only seen: nothing is found out by it, and rooms stay dark. A room with overlooks:['cavern'] looks into that one, over the edge of a chasm */
const overlooked=r=>BELOW.on&&!!BELOW.sc&&BELOW.kept.scene.rooms.some(u=>ALL.seen?.[u.id]&&(u.overlooks?.includes(r.id)||outdoors(r,scene)&&outdoors(u,BELOW.kept.scene)));
/* Rooms behind a panel nobody has opened. The wall before them keeps its whole thickness, and the light beyond the walls ends at the
   walls on the whole floor: what lies behind must look like solid ground, or the dark gives the room away */
function secretRooms(){
 const out=new Set(),before=new Set();let reach=0;
 for(const h of typeof ENV==='object'&&ENV?.hiding?ENV.hiding(scene.id):[]){
  const near=h.rooms.filter(revealed),far=h.rooms.filter(r=>!revealed(r));if(!near.length||!far.length)continue;far.forEach(r=>out.add(r));
  for(const r of near)before.add(r),reach=Math.max(reach,Math.min(...shapeOf(r).map(([a,b,w,d])=>Math.max(a-h.at[0],h.at[0]-a-w,b-h.at[1],h.at[1]-b-d,0))));
 }
 return{rooms:out,before,reach:Math.min(reach,42)+23,key:out.size?[...out,'<',...before].map(r=>r.id||r).join():''};
}
function fogMask(){
 const seen=scene.rooms.filter(revealed),secret=secretRooms(),roofs=roofsOn(),key=seen.map(r=>r.id).join()+'|'+secret.key+'|'+roofs.map(f=>f.id).join();if(key===SIGHT.fogKey&&SIGHT.mask)return;
 const shown=SIGHT.fogKey&&SIGHT.fogSeen,plain=!secret.rooms.size;SIGHT.fogKey=key;SIGHT.secret=secret.rooms;
 SIGHT.fogVersion++;
 // half resolution; on a large floor no more than 2048 pixels across, since the edges are feathered anyway
 const k=maskScale(),mw=Math.round(FW*k),mh=Math.round(FH*k);
 if(SIGHT.mask&&(SIGHT.mask.width!==mw||SIGHT.mask.height!==mh)){SIGHT.mask.width=0;SIGHT.mask=null}
 const made=!SIGHT.mask,c=SIGHT.mask||(SIGHT.mask=Object.assign(document.createElement('canvas'),{width:mw,height:mh})),x=c.getContext('2d',{willReadFrequently:true});
 const soft=secret.rooms.size?4:14,pad=secret.rooms.size?secret.reach:26;
 // rooms that have only been added change the mask round themselves; anything else paints it anew
 const lifted=SIGHT.roofCount!==roofs.length;SIGHT.roofCount=roofs.length;
 const fresh=made||lifted||!plain||!shown||[...shown].some(r=>!seen.includes(r))?null:seen.filter(r=>!shown.has(r)).flatMap(shapeOf);SIGHT.fogSeen=plain?new Set(seen):null;
 const reach=pad+soft*3+2,part=fresh?.length?pixelBox(fresh.map(([a,b,w,h])=>[a,b,a+w,b+h]),k,reach,mw,mh):[0,0,mw,mh],[px,py]=part,pw=part[2]-px,ph=part[3]-py,m=Math.ceil(soft*3*k)+1;
 x.save();x.setTransform(1,0,0,1,0,0);x.beginPath();x.rect(px,py,pw,ph);x.clip();x.clearRect(px,py,pw,ph);
 // all rooms are laid down first and softened once: a blur for every rectangle held up a town for most of a second
 const flat=Object.assign(document.createElement('canvas'),{width:pw+2*m,height:ph+2*m}),f=flat.getContext('2d',{willReadFrequently:true});f.setTransform(k,0,0,k,m-px,m-py);f.fillStyle='#fff';
 const rects=[...seen.flatMap(shapeOf),...roofs.map(roofRect)],covered=new Set(roofs.flatMap(f=>f.rooms)),bounds=[FW,FH,0,0];
 for(const[a,b,w,h]of rects){
  f.fillRect(a-pad,b-pad,w+2*pad,h+2*pad);
  // Include the feathered fringe in the material pass's conservative bounds.
  bounds[0]=Math.min(bounds[0],a-80);bounds[1]=Math.min(bounds[1],b-80);
  bounds[2]=Math.max(bounds[2],a+w+80);bounds[3]=Math.max(bounds[3],b+h+80);
 }
 SIGHT.fogBounds=bounds;
 // Keep the soft fringe in unassigned space, but never expose a concealed room's artwork.
 x.filter=`blur(${soft*k}px)`;x.drawImage(flat,px-m,py-m);flat.width=0;x.setTransform(k,0,0,k,0,0);x.fillStyle='#fff';
 x.filter='none';x.globalCompositeOperation='destination-out';
 for(const r of scene.rooms)if(!revealed(r)&&!covered.has(r.id))for(const rect of shapeOf(r))x.fillRect(...rect);
 if(secret.rooms.size){
  // the room before the panel gets its whole wall back; from any other side the hidden room stays as dark as before
  x.globalCompositeOperation='source-over';x.filter=`blur(${3*k}px)`;for(const r of secret.before)for(const[a,b,w,h]of shapeOf(r))x.fillRect(a-pad,b-pad,w+2*pad,h+2*pad);
  x.filter='none';x.globalCompositeOperation='destination-out';for(const r of scene.rooms)if(!revealed(r)&&!secret.rooms.has(r))for(const rect of shapeOf(r))x.fillRect(...rect);
 }
 x.restore();
}
/* can the players see this point? */
const visibleAt=(x,y,owner)=>!fogOn()||(
 // An authored hit may sit just outside its room at a doorway, on the revealed approach.
 ((owner&&revealed(owner)&&inRects(shapeOf(owner),x,y,26))||
  scene.rooms.some(r=>revealed(r)&&inRects(shapeOf(r),x,y)))&&
 !scene.rooms.some(r=>!revealed(r)&&inRects(shapeOf(r),x,y))
);
const maskScale=()=>TILES.on?Math.min(.5,2048/Math.max(FW,FH)):.5;
function drawFog(){
 if(!fogOn()){if(SIGHT.drawn!==null){const c=$('fog').getContext('2d');c.clearRect(0,0,c.canvas.width,c.canvas.height);SIGHT.drawn=null}return}
 const drawn=SIGHT.fogVersion+(closeUp()?'@'+CAM.join():'');if(SIGHT.drawn===drawn)return;SIGHT.drawn=drawn;
 const c=$('fog').getContext('2d'),w=c.canvas.width,h=c.canvas.height;
 c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='source-over';c.globalAlpha=1;c.fillStyle='#060509';c.fillRect(0,0,w,h);
 // the mask covers the whole floor; the fog canvas shows the part of it in view
 const[x0,y0,x1,y1]=VIEWR,kx=w/(x1-x0),ky=h/(y1-y0);
 c.globalCompositeOperation='destination-out';c.drawImage(SIGHT.mask,-x0*kx,-y0*ky,FW*kx,FH*ky);
 if(BELOW.open)c.drawImage(BELOW.open,-x0*kx,-y0*ky,FW*kx,FH*ky);   // over an opening the fog of the floor below decides
 c.globalCompositeOperation='source-over';
}
/* ---- light masks: where each light reaches ---------------------------------------
   One channel of a 4 x 2 atlas for each light. A mask covers the square round its own light, not the view, so scrolling redraws nothing:
   a mask is painted again only when its light moves or outgrows it, or when a wall or door within its own reach changes. */
/* cells[n]: {x,y,r,ver,near,key,turn} = the light painted in channel n: its place, half the side of its square, the walls it was painted with, and when it was last used */
const OCC={tex:null,fb:null,prog:null,buf:null,o:null,cells:[],turn:0,SIDE:512,polys:new Map()};
function releaseOcc(){
 if(!OCC.tex)return;
 gl.deleteFramebuffer(OCC.fb);gl.deleteTexture(OCC.tex);OCC.fb=OCC.tex=null;OCC.cells=[];OCC.polys.clear();
}
function setupOcc(){
 const t=OCC.tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,OCC.SIDE*4,OCC.SIDE*2,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 OCC.fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,OCC.fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.bindFramebuffer(gl.FRAMEBUFFER,FRAME_TO);
 OCC.cells=[];if(OCC.prog)return;
 const p=gl.createProgram();for(const[ty,s]of[[gl.VERTEX_SHADER,'attribute vec2 p;uniform vec4 o;void main(){gl_Position=vec4((p.x-o.x)*o.z-1.,1.-(p.y-o.y)*o.w,0.,1.);}'],[gl.FRAGMENT_SHADER,'precision mediump float;void main(){gl_FragColor=vec4(1.);}']]){const o=gl.createShader(ty);gl.shaderSource(o,s);gl.compileShader(o);gl.attachShader(p,o)}
 gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);OCC.prog=p;OCC.o=gl.getUniformLocation(p,'o');OCC.buf=gl.createBuffer();
}
/* the area lit from x,y within radius r, and a key that changes with it. Only walls within reach count: a door elsewhere changes nothing here */
function lightWalls(x,y,r){
 const near=wallsNear(x,y,r,occOn()?SIGHT.segs:spellLightSegments);
 return{near,key:near.length?`${x},${y},${r},`+near.flat().join():''};
}
/* each result is kept: lights come back as the players walk about, and a floor may have thousands of walls */
function lightPoly(x,y,r,{near,key}=lightWalls(x,y,r)){
 let p=OCC.polys.get(key);if(p)return p;
 if(OCC.polys.size>256)OCC.polys.clear();
 p=visPoly(x,y,near,r+2);OCC.polys.set(key,p);return p;
}
/* brings the masks of these lights up to date. Gives, for the shader, [left, top, 1 / side, channel] of the mask of every light; channel -1: no wall is near, nothing to look up */
function occUpdate(LP,LR){
 if(!OCC.tex)setupOcc();
 const out=new Float32Array(NL*4).fill(-1),turn=++OCC.turn,waiting=[],redo=[];
 const use=(i,n)=>{const c=OCC.cells[n];c.turn=turn;
  if(c.ver!==SIGHT.ver){const w=lightWalls(c.x,c.y,c.r);c.ver=SIGHT.ver;if(w.key!==c.key){c.key=w.key;c.near=w.near;if(w.key)redo.push(n)}}
  if(c.key)out.set([c.x-c.r,c.y-c.r,.5/c.r,n],i*4)};
 for(let i=0;i<NL;i++){if(!(LR[i]>=1))continue;
  // a flickering light keeps its mask: one a little too large serves as well
  const x=LP[i*3]|0,y=LP[i*3+1]|0,n=OCC.cells.findIndex(c=>c.x===x&&c.y===y&&c.r>=LR[i]&&c.r<=LR[i]*1.5+32);if(n<0)waiting.push(i);else use(i,n)}
 // a new light takes a free channel, else the one unused for longest; there are as many as the shader takes lights
 for(const i of waiting){let n=OCC.cells.length;if(n>=NL){n=0;for(let k=1;k<NL;k++)if(OCC.cells[k].turn<OCC.cells[n].turn)n=k}
  OCC.cells[n]={x:LP[i*3]|0,y:LP[i*3+1]|0,r:Math.ceil(LR[i]/32)*32,ver:-1,near:null,key:null,turn};use(i,n)}
 if(!redo.length)return out;
 const S=OCC.SIDE;gl.bindFramebuffer(gl.FRAMEBUFFER,OCC.fb);gl.disable(gl.BLEND);gl.enable(gl.SCISSOR_TEST);gl.useProgram(OCC.prog);gl.bindBuffer(gl.ARRAY_BUFFER,OCC.buf);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.clearColor(0,0,0,0);
 for(const n of redo){const c=OCC.cells[n],ch=n%4,tx=(n>>2)%4*S,ty=(n>>4)*S,p=lightPoly(c.x,c.y,c.r,c),v=new Float32Array([c.x,c.y,...p.flat(),...p[0]]);
  gl.viewport(tx,ty,S,S);gl.scissor(tx,ty,S,S);gl.colorMask(ch===0,ch===1,ch===2,ch===3);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform4f(OCC.o,c.x-c.r,c.y-c.r,1/c.r,1/c.r);gl.bufferData(gl.ARRAY_BUFFER,v,gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLE_FAN,0,v.length/2)}
 gl.colorMask(true,true,true,true);gl.disable(gl.SCISSOR_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,FRAME_TO);gl.enable(gl.BLEND);gl.viewport(0,0,gl.canvas.width,gl.canvas.height);gl.bindBuffer(gl.ARRAY_BUFFER,QB);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 return out;
}
