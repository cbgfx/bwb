/* ============================================================================
   BATCH  (engine/batch.js): many objects in one call to the graphics card.
   draw() in light.js costs some fifteen calls for every picture. That is nothing for a room and too much for a city with hundreds of
   carts, crates and trees in view. Here the small pictures of a floor are copied side by side onto a few large sheets (an atlas), and
   objects that follow each other on the same sheet are sent together. They are still drawn in the same order by the same lighting
   code, so the map looks the same.
   Only drawSceneLayer() in core.js opens a batch. What does not fit in one (a large picture, a clipped one, a picture whose sheet
   is not ready) is drawn by draw() as before, after what is waiting.
   ========================================================================== */
const BATCH={
 open:false,                 // draw() may collect instead of drawing at once
 from:200,                   // objects in view before a map uses batches. Below that they save about 1 ms, which is not worth the memory of the sheets
 seen:0,inView:0,            // objects drawn in this picture so far, and in the one before
 side:512,pad:8,             // the largest picture that goes on a sheet, and the edge round each: the relief reads up to 5 pixels past it
 size:1024,limit:8,          // pixels of a sheet across, and how many at most. Each is 5 MB (colour 4, material 1) and is made when the ones before it are full
 perFrame:24,added:0,        // pictures copied in one picture of the map, so that arriving in a city does not hold it up
 sheets:[],sheet:null,generation:0,resetAt:-Infinity,
 max:512,n:0,data:null,vertices:null,indices:null,program:null,started:null,lit:null,
 calls:0,batched:0           // for tests and measurements
};
const BATCH_FLOATS=14;
/* the lighting code of light.js, with what differs from object to object read from the vertices instead of set before every call */
const BATCH_VS=`attribute vec2 p;attribute vec4 at,turn,look;uniform vec4 cam;varying vec2 uv,uvM,w;varying vec4 vt,vl;
void main(){uv=at.xy;uvM=at.zw;w=p;vt=turn;vl=look;gl_Position=vec4((p.x-cam.x)*cam.z-1.,1.-(p.y-cam.y)*cam.w,0.,1.);}`;
function batchFS(){
 const swap=(s,a,b)=>{if(!s.includes(a))throw Error('batch.js no longer fits the lighting code: '+a);return s.replace(a,b)};
 let s=swap(FS,'varying vec2 uv,w;','varying vec2 uv,uvM,w;varying vec4 vt,vl;');
 s=swap(s,'uniform vec2 px;uniform highp vec2 rot;uniform vec4 clip;','');
 s=swap(s,'uniform float glow,amb,alpha,occ,sky,so,wet,snw,obj;','uniform float amb,occ,sky,wet,snw;\n#define px vt.xy\n#define rot vt.zw\n#define glow vl.x\n#define alpha vl.y\n#define so vl.z\n#define obj vl.w\n');
 s=swap(s,'if(w.x<clip.x||w.x>clip.z||w.y<clip.y||w.y>clip.w)discard;','');
 s=swap(s,'texture2D(M,uv+o*px)','texture2D(M,uvM+o*px)');
 return swap(s,'texture2D(M,uv)','texture2D(M,uvM)');
}
/* A floor with a crowd on it compiles the program before it appears (loadRoom in core.js): later it could show as a stutter */
function openingBatch(){
 if(BATCH.sheets.length){resetSheets();BATCH.resetAt=-Infinity}   // the sheets of the floor they left
 if(BATCH.program)return;const n=scene.rooms.reduce((n,r)=>n+inRoom(r,()=>SCENE_LAYERS.reduce((m,k)=>m+layerItems(r,k).length,0)),0);
 if(n>=BATCH.from){BATCH.started??=progStart(batchFS(),BATCH_VS);batchProgram()}
}
/* Is the program there? It compiles beside the map: until then everything is drawn one by one. A browser that cannot say when it is done gets it at a quiet moment */
function batchReady(){
 const B=BATCH;if(B.program)return true;
 const ext=gl.getExtension('KHR_parallel_shader_compile');
 if(!B.started){if(!ext&&STIRRING)return false;B.started=progStart(batchFS(),BATCH_VS);if(ext)return false}
 if(ext&&!gl.getProgramParameter(B.started.p,ext.COMPLETION_STATUS_KHR)){requestFrame();return false}
 return batchProgram();
}
function batchProgram(){
 const B=BATCH,P=B.program=prog(B.started);
 P.at=['p','at','turn','look'].map(n=>gl.getAttribLocation(P.p,n));
 B.data=new Float32Array(B.max*4*BATCH_FLOATS);B.vertices=gl.createBuffer();B.indices=gl.createBuffer();
 const ix=new Uint16Array(B.max*6);for(let i=0;i<B.max;i++)ix.set([0,1,2,2,1,3].map(k=>i*4+k),i*6);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,B.indices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ix,gl.STATIC_DRAW);
 gl.bindBuffer(gl.ARRAY_BUFFER,B.vertices);gl.bufferData(gl.ARRAY_BUFFER,B.data.byteLength,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,QB);
 return true;
}
/* ---- the sheets ---- */
/* half: the material pictures have half the width and height, as in every finished map. They get sheets of their own */
function newSheet(half){
 const n=BATCH.size,k=half?2:1,make=d=>{
  const t=floorTexture(d,d);for(const f of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,f,gl.LINEAR);return t};
 const s={a:make(n),m:make(n/k),k,rows:[],bottom:0,slots:[]};BATCH.sheets.push(s);return s;
}
/* room for w x h pixels: in a row of about that height, else in a new row below */
function sheetPlace(s,w,h){
 let row=null;for(const r of s.rows)if(r.h>=h&&r.h<=h*1.5+16&&r.x+w<=BATCH.size&&(!row||r.h<row.h))row=r;
 if(!row){if(s.bottom+h>BATCH.size)return null;row={y:s.bottom,h,x:0};s.bottom+=h;s.rows.push(row)}
 const at=[row.x,row.y];row.x+=w;return at;
}
function resetSheets(){
 for(const s of BATCH.sheets){gl.deleteTexture(s.a);gl.deleteTexture(s.m)}
 BATCH.sheets=[];BATCH.sheet=null;BATCH.generation++;BATCH.resetAt=performance.now();
}
/* where picture s lies on a sheet; null when it has no place (yet) */
function batchSlot(s){
 const B=BATCH;
 if(s.slot?.generation===B.generation){s.slot.used=B.frame;return s.slot}
 if(s.floor||s.w>B.side||s.h>B.side||s.w<2||s.h<2)return null;
 const [mw,mh]=s.mat||[0,0],half=s.m===ZERO||mw<s.w;
 if(s.m!==ZERO&&(!mw||half&&(mw>Math.ceil(s.w/2)||mh>Math.ceil(s.h/2))))return null;
 if(B.added>=B.perFrame)return null;
 const even=v=>v+(v&1),w=even(s.w)+2*B.pad,h=even(s.h)+2*B.pad,place=()=>{
  for(const sheet of B.sheets)if(sheet.k===(half?2:1)){const at=sheetPlace(sheet,w,h);if(at)return[sheet,at]}
  if(B.sheets.length<B.limit){const sheet=newSheet(half);return[sheet,sheetPlace(sheet,w,h)]}
  return null;
 };
 let found=place();
 if(!found&&performance.now()-B.resetAt>5000){
  // full: begin again if a good part of it is no longer shown, such as the floor they have left
  const old=B.sheets.flatMap(q=>q.slots).filter(q=>q.used<B.frame-1).reduce((n,q)=>n+q.area,0);
  if(old>B.limit*B.size*B.size*.25){flushBatch();resetSheets();found=place()}else B.resetAt=performance.now();
 }
 if(!found)return null;
 const [sheet,[x,y]]=found,n=B.size,N=n/sheet.k,X=x+B.pad,Y=y+B.pad,p=B.pad/sheet.k,slot={generation:B.generation,sheet,used:B.frame,area:w*h,
  a:[X/n,Y/n,s.w/n,s.h/n],m:s.m===ZERO?[X/sheet.k/N,Y/sheet.k/N,0,0]:[X/sheet.k/N,Y/sheet.k/N,mw/N,mh/N],px:s.m===ZERO?[0,0]:[mw/N/s.w,mh/N/s.h]};
 const copies=[[s.a,sheet.a,n,X,Y,s.w,s.h,B.pad]];if(s.m!==ZERO)copies.push([s.m,sheet.m,N,X/sheet.k,Y/sheet.k,mw,mh,p]);
 copyToSheet(copies);sheet.slots.push(slot);s.slot=slot;B.added++;return slot;
}
const SHEET_COPY=`precision highp float;varying vec2 uv;uniform sampler2D A;uniform vec4 from;void main(){gl_FragColor=texture2D(A,from.xy+uv*from.zw);}`;
/* Copied on the graphics card, pixel for pixel. The box is pad pixels larger all round, and there the picture's own edge repeats, just as it does when it is drawn alone */
function copyToSheet(copies){
 const was=gl.getParameter(gl.FRAMEBUFFER_BINDING),view=gl.getParameter(gl.VIEWPORT),cut=gl.isEnabled(gl.SCISSOR_TEST),stencil=gl.isEnabled(gl.STENCIL_TEST);
 const P=BATCH.copy||(BATCH.copy=prog(SHEET_COPY)),fb=BATCH.fb||(BATCH.fb=gl.createFramebuffer());
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.disable(gl.BLEND);if(cut)gl.disable(gl.SCISSOR_TEST);if(stencil)gl.disable(gl.STENCIL_TEST);
 gl.useProgram(P.p);gl.uniform1i(P.u.A,0);gl.uniform2f(P.u.rot,1,0);
 for(const[from,to,n,x,y,w,h,pad]of copies){
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,to,0);gl.viewport(0,0,n,n);bind(0,from);
  gl.uniform4f(P.u.from,-pad/w,-pad/h,(w+2*pad)/w,(h+2*pad)/h);
  gl.uniform4f(P.u.r,x-pad,y-pad,w+2*pad,h+2*pad);gl.uniform4f(P.u.cam,0,n,2/n,-2/n);   // the first row of the sheet is the first row of the picture
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 }
 gl.bindFramebuffer(gl.FRAMEBUFFER,was);gl.viewport(...view);gl.enable(gl.BLEND);if(cut)gl.enable(gl.SCISSOR_TEST);if(stencil)gl.enable(gl.STENCIL_TEST);
}
/* ---- collecting and drawing ---- */
function startBatch(){
 const B=BATCH;
 if(B.frame!==SCENE_ART.drawSeq){B.inView=B.frame===undefined?0:B.seen;B.frame=SCENE_ART.drawSeq;B.seen=B.added=0}
 B.open=B.inView>=B.from&&batchReady();
}
function endBatch(){if(BATCH.open){flushBatch();BATCH.open=false}}
/* false: draw() has to do it */
function addToBatch(s,x,y,w,h,r,o){
 const B=BATCH,slot=o.clip||o.ground?null:batchSlot(s);
 if(!slot){flushBatch();return false}
 if(B.sheet!==slot.sheet||B.n===B.max){flushBatch();B.sheet=slot.sheet}
 const c=Math.cos(r),q=Math.sin(r),cx=x+w/2,cy=y+h/2,k=(s.q||2)/2,d=B.data,[ax,ay,aw,ah]=slot.a,[mx,my,mw,mh]=slot.m,pw=k*slot.px[0],ph=k*slot.px[1],glow=o.glow??1,alpha=o.alpha??1,sky=o.sky?1:0;
 let i=B.n++*4*BATCH_FLOATS;
 for(let v=0;v<4;v++){
  const u=v&1,t=v>>1,dx=(u-.5)*w,dy=(t-.5)*h;
  d[i++]=cx+dx*c-dy*q;d[i++]=cy+dx*q+dy*c;d[i++]=ax+u*aw;d[i++]=ay+t*ah;d[i++]=mx+u*mw;d[i++]=my+t*mh;
  d[i++]=pw;d[i++]=ph;d[i++]=c;d[i++]=q;d[i++]=glow;d[i++]=alpha;d[i++]=sky;d[i++]=1;
 }
 return true;
}
function flushBatch(){
 const B=BATCH;if(!B.n)return;
 const P=B.program,u=P.u,n=B.n;B.n=0;B.calls++;B.batched+=n;
 gl.useProgram(P.p);if(B.lit!==LIT){B.lit=LIT;litUniforms(u,LIT)}
 gl.uniform1f(u.occ,LIT.occ&&!LIT.noShadows?1:0);gl.uniform4f(u.cam,...CAM);bind(0,B.sheet.a);bind(1,B.sheet.m);
 gl.bindBuffer(gl.ARRAY_BUFFER,B.vertices);gl.bufferSubData(gl.ARRAY_BUFFER,0,B.data.subarray(0,n*4*BATCH_FLOATS));
 const sizes=[2,4,4,4];let at=0;
 P.at.forEach((l,i)=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,sizes[i],gl.FLOAT,false,BATCH_FLOATS*4,at*4);at+=sizes[i]});
 gl.drawElements(gl.TRIANGLES,n*6,gl.UNSIGNED_SHORT,0);
 // everything else in the engine draws from one square on attribute 0
 for(const l of P.at)if(l)gl.disableVertexAttribArray(l);
 gl.bindBuffer(gl.ARRAY_BUFFER,QB);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.useProgram(P1.p);
}
