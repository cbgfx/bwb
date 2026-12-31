/* ============================================================================
   SKY  (engine/sky.js): day and night under an open sky.
   The controls belong to the framework and are in every DM window: Day / Night in the header,
   the weather in the Environment tab. Both are states of the whole dungeon, kept in ALL.
   They change what a floor shows where the floor (or a single room) sets sky:{...} and is not
   underground. Every other floor is enclosed: it keeps its own lighting and does no sky work.
     sky:{indoors:[[x,y,w,h],...], windows:[[[ax,ay],[bx,by]],...], start:'day'|'night'}
     Outdoors gets skylight and direct sun (or moon) through the material shader.
     Indoors keeps the floor's own ambient (its lamps and fittings)
     at any hour; daylight or moonlight falls in only through windows and open doors, clipped by
     walls: a patch of sun or moon where it shines straight in, a soft pool at every opening.
     indoors is where the roof is, physically. Lifting a roof to show a room changes nothing here.
     The DM switches day and night for the whole dungeon; ALL.night keeps it.
     lampLit(x,y) is 0..1: ordinary lamps out of doors go out by day.
   Weather, for the same places: clear, rain, snow or storm (ALL.weather). Snow lies; with Rain on as well
     it also falls (snowfall), and nothing gets wet.
     Clouds dim the sun and moon; rain wets what is out of doors (darker, shinier under lamps);
     snow is a stationary cover on exposed upward faces. Rain falls only where the sky is open
     (sky.cover() says how much roof is drawn over the indoors); storms flash lightning,
     a light from the sky that also comes in at the windows.
   ========================================================================== */
const SKY={tex:null,c:null,key:'',d:1,rain:0,falling:0,cloud:0,wet:0,cover:0,storm:0,flash:0,flashT:9,next:1.2,prog:null,
 WEATHERS:{clear:'Clear',rain:'Rain',snow:'Snow',storm:'Thunderstorm'},
 DAY:{to:[-.62,-.47],elev:.92,col:[1.02,.96,.84],sky:[.36,.42,.52]},      // sun from the north-west, matching painted shadows
 NIGHT:{to:[-.55,.62],elev:.7,col:[.38,.48,.72],sky:[.16,.22,.34]}};     // cool, legible moonlit night from the south-west
const skyOn=()=>!!scene?.cfg.sky&&!((scene.cfg.level??0)<0);
function releaseSkyMask(){
 if(!SKY.tex)return;
 gl.deleteTexture(SKY.tex);SKY.tex=null;
 SKY.c.width=SKY.t.width=0;SKY.c=SKY.t=SKY.lights=null;
}
const startWeather=()=>SCENES.find(s=>s.cfg.sky?.weather)?.cfg.sky.weather||'clear';
const anySky=()=>SCENES.some(s=>s.cfg.sky&&!((s.cfg.level??0)<0));
/* how much roof is drawn over the indoors now, 0..1 */
const roofDrawn=()=>clamp(+(inRoom(scene.rooms[0],()=>scene.cfg.sky.cover?.())??0));
/* is any part of rect r outside every rect of ins? */
function uncovered(r,ins){
 let left=[r];
 for(const[a,b,w,h]of ins)left=left.flatMap(q=>{const[x,y,X,Y]=q,A=a+w,B=b+h;
  if(a>=X||A<=x||b>=Y||B<=y)return[q];
  const t=Math.max(y,b),u=Math.min(Y,B);
  return[[x,y,X,b],[x,B,X,Y],[x,t,a,u],[A,t,X,u]].filter(([p,s,P,Q])=>P-p>1&&Q-s>1)});
 return left.length>0;
}
/* can the players see open sky (or a drawn roof) now? Rain is drawn, and keeps the page moving, only then */
function skyExposed(){
 if(!skyOn())return false;
 const dx=innerWidth/2/scale,dy=innerHeight/2/scale,v=[Math.max(0,view.cx-dx),Math.max(0,view.cy-dy),Math.min(FW,view.cx+dx),Math.min(FH,view.cy+dy)];
 const ins=roofDrawn()>.02?[]:scene.cfg.sky.indoors||[],seen=fogOn()?scene.rooms.filter(revealed).flatMap(shapeOf):[[0,0,FW,FH]];
 return seen.some(([x,y,w,h])=>{const r=[Math.max(x,v[0]),Math.max(y,v[1]),Math.min(x+w,v[2]),Math.min(y+h,v[3])];return r[2]-r[0]>1&&r[3]-r[1]>1&&uncovered(r,ins)});
}
const indoorAt=(x,y)=>skyOn()&&inRects(scene.cfg.sky.indoors||[],x,y);
/* 1 = burning. Lamps indoors, underground or at night burn; lamps out of doors go out by day */
const lampLit=(x,y)=>!skyOn()||indoorAt(x,y)?1:1-SKY.d;
const skyDir=s=>{const c=Math.cos(s.elev),l=Math.hypot(...s.to)||1;return[s.to[0]/l*c,s.to[1]/l*c,Math.sin(s.elev)]};
/* windows and the open part of each door: [a, b, isDoor] */
function skyOpenings(){
 const o=(scene.cfg.sky.windows||[]).map(([a,b])=>[a,b,false]);
 for(const d of SIGHT.doors){const k=clamp(+d.open||0);if(k<.02)continue;const m=[(d.a[0]+d.b[0])/2,(d.a[1]+d.b[1])/2];o.push([[lerp(m[0],d.a[0],k),lerp(m[1],d.a[1],k)],[lerp(m[0],d.b[0],k),lerp(m[1],d.b[1],k)],true])}
 return o;
}
/* The openings that let the sky in, each with the walls near enough to shape its light. An opening whose walls have not moved keeps what it saw last time */
function skyLights(ins,before){
 const out=[];
 for(const[a,b,door]of skyOpenings()){
  const l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<2)continue;let n=[-(b[1]-a[1])/l,(b[0]-a[0])/l];const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
  // 48 units either way is clear of a 42-thick wall: roofed on both sides means a door between two rooms, and no sky
  const far=k=>inRects(ins,m[0]+n[0]*k*48,m[1]+n[1]*k*48),f1=far(1),f2=far(-1);if(f1&&f2)continue;if(f2)n=[-n[0],-n[1]];
  if(!inRects(ins,m[0]+n[0]*16,m[1]+n[1]*16)){n=[-n[0],-n[1]];if(!inRects(ins,m[0]+n[0]*16,m[1]+n[1]*16))continue}
  const pool=l*.85+190,R=pool+32,x=m[0]+n[0]*16,y=m[1]+n[1]*16,segs=wallsNear(x,y,R,SIGHT.segs),key=[...a,...b,+door,...segs.flat()].map(v=>v|0).join();   // nothing it lights lies further than its pool
  out.push(before?.get(key)||{a,b,door,l,n,m,pool,key,seen:visPoly(x,y,segs,R),box:[m[0]-pool,m[1]-pool,m[0]+pool,m[1]+pool]});
 }
 return new Map(out.map(o=>[o.key,o]));
}
/* the sky mask: red = open sky (0 indoors), green = sunlight, blue = moonlight (half resolution, softened).
   A door that moves changes a small part of it, and only that part is painted and sent to the graphics card again */
function skyMask(){
 if(scene.cfg.sky.inside&&!scene.cfg.sky.indoors){console.warn('sky.inside is ignored; use sky.indoors');scene.cfg.sky.indoors=scene.cfg.sky.inside}
 const ins=scene.cfg.sky.indoors||[],asked=SIGHT.ver+'#'+(scene.cfg.sky.windows||[]).length+'#'+SIGHT.doors.map(d=>+d.open||0).join();if(asked===SKY.asked&&SKY.key&&SKY.tex)return;SKY.asked=asked;
 const k=maskScale(),mw=Math.round(FW*k),mh=Math.round(FH*k);if(SKY.c&&(SKY.c.width!==mw||SKY.c.height!==mh))releaseSkyMask();   // half resolution, as the fog
 const old=SKY.key&&SKY.tex?SKY.lights:null,now=SKY.lights=skyLights(ins,old);
 let part=[0,0,mw,mh];   // in pixels of the mask
 if(old){const moved=[...[...old.values()].filter(o=>!now.has(o.key)),...[...now.values()].filter(o=>!old.has(o.key))].map(o=>o.box);if(!moved.length)return;
  part=pixelBox(moved,k,2,mw,mh)}
 SKY.key='sky'+(SKY.count=(SKY.count||0)+1);
 const c=SKY.c||(SKY.c=Object.assign(document.createElement('canvas'),{width:mw,height:mh})),x=c.getContext('2d',{willReadFrequently:true});   // both on the processor: fetching a piece back from the graphics card takes longer than painting it
 const t=SKY.t||(SKY.t=Object.assign(document.createElement('canvas'),{width:mw,height:mh})),y=t.getContext('2d',{willReadFrequently:true});
 y.save();y.setTransform(1,0,0,1,0,0);y.beginPath();y.rect(part[0],part[1],part[2]-part[0],part[3]-part[1]);y.clip();
 y.globalCompositeOperation='source-over';y.fillStyle='#fff';y.fillRect(0,0,mw,mh);y.setTransform(k,0,0,k,0,0);y.fillStyle='#000';for(const r of ins)y.fillRect(...r);
 y.globalCompositeOperation='lighter';
 for(const{a,b,door,l,n,m,pool,seen,box}of now.values()){
  if(box[0]*k>part[2]||box[2]*k<part[0]||box[1]*k>part[3]||box[3]*k<part[1])continue;
  y.save();y.beginPath();for(const r of ins)y.rect(...r);y.clip();y.beginPath();seen.forEach((q,i)=>i?y.lineTo(...q):y.moveTo(...q));y.clip();
  // soft light from the sky itself at any opening, whichever way it faces
  const g=y.createRadialGradient(...m,l*.22,...m,pool);g.addColorStop(0,'rgba(0,255,255,.42)');g.addColorStop(.5,'rgba(0,255,255,.2)');g.addColorStop(1,'rgba(0,255,255,0)');y.fillStyle=g;y.fillRect(m[0]-pool,m[1]-pool,pool*2,pool*2);
  // a patch of sun or moon on the floor, where its direction passes the opening
  for(const[s,col]of[[SKY.DAY,'#00ff00'],[SKY.NIGHT,'#0000ff']]){const L=Math.hypot(...s.to),d=[-s.to[0]/L,-s.to[1]/L],into=d[0]*n[0]+d[1]*n[1];if(into<.08)continue;
   const near=door?0:18,far=(door?190:130)*Math.min(1,into*1.6),p=k=>[a,b].map(e=>[e[0]+d[0]*k,e[1]+d[1]*k]),[p0,p1]=p(near),[p3,p2]=p(far);
   y.globalAlpha=Math.min(1,into*1.8);y.fillStyle=col;y.beginPath();for(const[i,q]of[p0,p1,p2,p3].entries())i?y.lineTo(...q):y.moveTo(...q);y.fill();y.globalAlpha=1}
  y.restore()}
 y.restore();
 // soften: the blur reaches 26 units beyond what was painted, and reads as far again
 const reach=Math.ceil(26*k),grow=(b,g)=>[Math.max(0,b[0]-g),Math.max(0,b[1]-g),Math.min(mw,b[2]+g),Math.min(mh,b[3]+g)];
 // a whole mask is open sky but for the roofs: a large town is cleared at once on the graphics card, and only its houses are blurred and sent
 const pieces=(old?[part]:apartBoxes(ins.map(([a,b,w,h])=>pixelBox([[a,b,a+w,b+h]],k,2,mw,mh)),reach*2)).map(b=>grow(b,reach)).filter(o=>o[2]>o[0]&&o[3]>o[1]);
 if(!SKY.tex){SKY.tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,SKY.tex);for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,mw,mh,0,gl.RGBA,gl.UNSIGNED_BYTE,null)}
 if(!old)whiteTexture(SKY.tex);
 gl.bindTexture(gl.TEXTURE_2D,SKY.tex);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
 for(const o of pieces){const s=grow(o,reach),w=o[2]-o[0],h=o[3]-o[1];
  x.save();x.setTransform(1,0,0,1,0,0);x.beginPath();x.rect(o[0],o[1],w,h);x.clip();x.clearRect(o[0],o[1],w,h);x.filter=`blur(${8*k}px)`;x.drawImage(t,s[0],s[1],s[2]-s[0],s[3]-s[1],s[0],s[1],s[2]-s[0],s[3]-s[1]);x.restore();
  gl.texSubImage2D(gl.TEXTURE_2D,0,o[0],o[1],gl.RGBA,gl.UNSIGNED_BYTE,x.getImageData(o[0],o[1],w,h))}
}
/* boxes nearer to each other than gap become one */
function apartBoxes(list,gap){
 const out=[];for(let b of list){for(let i=0;i<out.length;){const o=out[i];if(o[0]-gap<b[2]&&o[2]+gap>b[0]&&o[1]-gap<b[3]&&o[3]+gap>b[1]){b=[Math.min(o[0],b[0]),Math.min(o[1],b[1]),Math.max(o[2],b[2]),Math.max(o[3],b[3])];out.splice(i,1);i=0}else i++}out.push(b)}
 return out;
}
function whiteTexture(t){
 const was=gl.getParameter(gl.FRAMEBUFFER_BINDING),colour=gl.getParameter(gl.COLOR_CLEAR_VALUE),cut=gl.isEnabled(gl.SCISSOR_TEST),f=gl.createFramebuffer();
 gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);if(cut)gl.disable(gl.SCISSOR_TEST);gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT);
 if(cut)gl.enable(gl.SCISSOR_TEST);gl.clearColor(...colour);gl.bindFramebuffer(gl.FRAMEBUFFER,was);gl.deleteFramebuffer(f);
}
const weatherMoving=()=>['rain','snowfall','storm'].includes(ALL.weather)&&skyExposed();
const snowLies=w=>w==='snow'||w==='snowfall';
/* the weather after a press on the button v. Rain and Snow switch on and off and go together: both make falling snow. The other two replace everything */
function nextWeather(w,v){
 if(v!=='rain'&&v!=='snow')return v;
 const rain=w==='rain'||w==='snowfall',snow=snowLies(w),r=v==='rain'?!rain:rain,s=v==='snow'?!snow:snow;
 return r?s?'snowfall':'rain':s?'snow':'clear';
}
/* is this weather button lit? */
const weatherOn=k=>ALL.weather===k||ALL.weather==='snowfall'&&(k==='rain'||k==='snow');
const skyTransitioning=()=>skyOn()&&(Math.abs(SKY.d-(ALL.night?0:1))>.001||ALL.weather==='storm'&&SKY.flashT<.7);
/* Clear skies and snow render once after the day/night transition finishes. */
function skyFrame(dt){if(!skyOn())return;
 const goal=ALL.night?0:1,reach=skyExposed()||skyOpenings().length>0;   // a floor with neither open sky nor openings in it has nothing to ease or flash
 SKY.d=reach?approach(SKY.d,goal,1.4,dt):goal;if(Math.abs(SKY.d-goal)<=.001)SKY.d=goal;
 skyMask();
 const w=ALL.weather;
 SKY.rain=w==='storm'?1:w==='rain'?.7:0;SKY.falling=w==='snowfall'?1:0;SKY.storm=w==='storm'?1:0;
 SKY.cloud={clear:0,rain:.55,snow:.45,snowfall:.6,storm:.8}[w]??0;
 SKY.wet=SKY.rain>0?1:0;SKY.cover=snowLies(w)?1:0;
 // lightning: a bright double flash every few seconds in a storm
 SKY.flashT+=dt;if(w==='storm'&&reach&&(SKY.next-=dt)<=0){SKY.flashT=0;SKY.next=3+Math.random()*7}if(w!=='storm')SKY.next=1.2;
 const f=SKY.flashT;SKY.flash=w==='storm'&&f<.7?Math.exp(-f*10)+(f>.17?.75*Math.exp(-(f-.17)*13):0):0}
/* sun, moon and sky light after clouds and lightning */
function skyLight(){
 const d=SKY.d,k=d*d*(3-2*d),c=SKY.cloud,fl=SKY.flash*SKY.storm,grey=[.3,.32,.36];
 const kc=SKY.DAY.sky.map((v,i)=>lerp(SKY.NIGHT.sky[i],v,k)).map((v,i)=>(lerp(v,(v+grey[i]*k*.9)/2,c)*(1-.35*c)+[.75,.8,1][i]*fl*1.5));
 return[SKY.DAY.col.map(v=>v*k*(1-.85*c)+.7*fl),SKY.NIGHT.col.map((v,i)=>v*(1-k)*(1-.8*c)+[.6,.65,.8][i]*fl),kc]}
/* how bright the open air makes a thing that lies flat and takes no other light: rain, ripples */
function skyLit(){const[sc,mc,kc]=skyLight();return kc.map((v,i)=>Math.min(1.6,v*1.4+sc[i]*.75+mc[i]*.9+.04))}
/* called by beginLit with the lit program in use */
function skyBind(u){
 const on=skyOn();gl.uniform1f(u.sky,on?1:0);bind(3,on&&SKY.tex?SKY.tex:WHITE);gl.uniform1i(u.SK,3);if(!on)return;
 const[sc,mc,kc]=skyLight();gl.uniform3f(u.SD,...skyDir(SKY.DAY));gl.uniform3f(u.MD,...skyDir(SKY.NIGHT));
 gl.uniform3f(u.SC,...sc);gl.uniform3f(u.MC,...mc);gl.uniform3f(u.KC,...kc);gl.uniform1f(u.wet,SKY.wet);gl.uniform1f(u.snw,SKY.cover);
}
const CORE_SKY={daynight(v){ALL.night=v==='night';save()},weather(v){if(v in SKY.WEATHERS){ALL.weather=nextWeather(ALL.weather,v);if(v==='storm')SKY.next=.6;save()}}};
/* Rain and falling snow are drawn after the rooms, only where the sky is open or over a roof. */
const WFS=`precision highp float;varying vec2 uv,w;uniform sampler2D SK;uniform float t,rain,snow,cover;uniform vec2 wind,fsz;uniform vec3 lit;
float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){float o=max(texture2D(SK,clamp(w*fsz,.001,.999)).r,cover);if(o<.02)discard;
vec3 c=vec3(0.);float a=0.;vec2 wd=normalize(wind),pd=vec2(-wd.y,wd.x);
if(rain>.01){for(int i=0;i<3;i++){float fi=float(i),sc=24.+fi*14.;vec2 q=(w-wind*(380.+fi*170.)*t)/sc+fi*17.3;vec2 id=floor(q),f=fract(q)-.5;float h=hh(id+fi*5.1);
  if(h<rain*(.5+fi*.12)){vec2 d=f-(vec2(hh(id+3.1),hh(id+7.7))-.5)*.6;float al=dot(d,wd),pe=dot(d,pd),L=.17+.08*fi;
   float s=smoothstep(.045,.0,abs(pe))*smoothstep(L,0.,abs(al))*(.35+.65*smoothstep(-L,L,al));c+=lit*s*(.5-fi*.1);a+=s*(.22-fi*.04);}}
 vec2 q=w/30.+vec2(7.,3.);vec2 id=floor(q);float h=hh(id),ph=fract(t*1.4+h*7.);
 if(h<rain*.75){vec2 f=(fract(q)-.5-(vec2(hh(id+1.7),hh(id+5.3))-.5)*.5)*30.;float r=1.+ph*7.;float ring=smoothstep(1.1,0.,abs(length(f*vec2(1.,1.3))-r))*(1.-ph);c+=lit*ring*.4;a+=ring*.12;}}
// flakes seen from above: three sizes that drift and sway. Each has a cool shade round it, so that it shows over lying snow as well
if(snow>.01){for(int i=0;i<3;i++){float fi=float(i),sc=30.+fi*13.;vec2 q=w/sc-vec2(.42,.8)*t*(.75+fi*.3)+fi*11.7;q.x+=sin(t*.7+q.y*.8+fi*2.)*.22;vec2 id=floor(q),f=fract(q)-.5;float h=hh(id+fi*3.7);
  if(h<snow*.62){float r=length(f-(vec2(hh(id+2.3),hh(id+6.1))-.5)*.5)*sc,R=1.3+fi*.75+h*.9,s=smoothstep(R+.7,R-.7,r),e=smoothstep(R*2.4,R*.7,r)*.42*(1.-s);
   c=c*(1.-s)*(1.-e)+min(lit*1.25,vec3(1.))*s*.96+lit*vec3(.2,.27,.42)*e;a=max(a,max(s*.96,e));}}}
gl_FragColor=vec4(c*o,min(a,.9)*o);}`;
function drawWeather(t){
 if(!weatherMoving())return;const P=SKY.prog||(SKY.prog=prog(PRE.WFS||WFS)),u=P.u;
 SKY.coverRoof=roofDrawn();
 const lit=skyLit();
 gl.useProgram(P.p);bind(3,SKY.tex||WHITE);gl.uniform1i(u.SK,3);gl.uniform4f(u.r,0,0,FW,FH);gl.uniform4f(u.cam,...CAM);gl.uniform2f(u.fsz,1/FW,1/FH);gl.uniform2f(u.rot,1,0);gl.uniform1f(u.t,t);
 gl.uniform1f(u.rain,SKY.rain);gl.uniform1f(u.snow,SKY.falling);gl.uniform1f(u.cover,SKY.coverRoof);gl.uniform2f(u.wind,...(SKY.storm>.5?[.78,.62]:[.4,.9]));gl.uniform3f(u.lit,...lit);
 gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
}
/* ---- the colour filter ------------------------------------------------------
   The DM's Filter in the Environment tab: the whole picture of the map takes on one colour, on every floor, open sky or not.
   ALL.filter={name,colour:'#rrggbb',strength:.1..1}, or null. name 'own' is a colour the DM picked.
   The finished picture is copied and painted again: each pixel moves towards the colour and keeps its brightness, so a
   corrupted map stays as readable as before. Flames and sparks lie on the canvas above and keep their own colour.
   Without a filter nothing is copied or drawn. */
const FILTERS={Violet:'#9a3dff',Red:'#e0283c',Green:'#7fc41e',Blue:'#4fb4ff',Orange:'#ff8a2a',Grey:'#a8a4a0'};
const FILTER={k:0,colour:[1,1,1],prog:null,tex:null,w:0,h:0};
const filterColour=f=>/^#[0-9a-f]{6}$/i.test(f?.colour)?[1,3,5].map(i=>parseInt(f.colour.slice(i,i+2),16)/255):null;
const filterGoal=()=>filterColour(ALL.filter)?clamp(+ALL.filter.strength||.6,.1,1):0;
const filterMoving=()=>FILTER.k!==filterGoal()||FILTER.k>0&&(filterColour(ALL.filter)||[]).some((v,i)=>v!==FILTER.colour[i]);
/* it fades in, out, and from one colour to the next. A map that opens already has it */
function filterFrame(dt,at){
 const c=filterColour(ALL.filter),goal=filterGoal(),ease=(v,to)=>Math.abs(to-v)<.004?to:approach(v,to,4,dt);
 if(c)FILTER.colour=at||!FILTER.k?c:FILTER.colour.map((v,i)=>ease(v,c[i]));
 FILTER.k=at?goal:ease(FILTER.k,goal);
 if(!FILTER.k&&FILTER.tex){gl.deleteTexture(FILTER.tex);FILTER.tex=null}
}
const FILTER_FS=`precision highp float;uniform sampler2D A;uniform vec2 size;uniform vec3 colour;uniform float k;
void main(){vec3 c=texture2D(A,gl_FragCoord.xy/size).rgb;const vec3 L=vec3(.3,.59,.11);float l=dot(c,L);
 vec3 g=colour*l/max(dot(colour,L),.08);float top=max(g.r,max(g.g,g.b));   // a strong colour cannot be that bright: what is over goes to white
 if(top>1.)g=mix(vec3(l),g,(1.-l)/max(top-l,.001));
 gl_FragColor=vec4(mix(c,g,k*.8),1.);}`;
/* w, h: the size of what is painted on, the screen or the picture for the DM */
function drawFilter(w=gl.canvas.width,h=gl.canvas.height){
 if(!FILTER.k)return;const P=FILTER.prog||(FILTER.prog=prog(FILTER_FS)),u=P.u;
 if(!FILTER.tex||FILTER.w!==w||FILTER.h!==h){
  if(FILTER.tex)gl.deleteTexture(FILTER.tex);FILTER.tex=gl.createTexture();FILTER.w=w;FILTER.h=h;bind(0,FILTER.tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,w,h,0,gl.RGB,gl.UNSIGNED_BYTE,null);
  for(const[p,v]of[[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);
 }
 bind(0,FILTER.tex);gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,w,h);
 gl.useProgram(P.p);gl.uniform1i(u.A,0);gl.uniform2f(u.size,w,h);gl.uniform3f(u.colour,...FILTER.colour);gl.uniform1f(u.k,FILTER.k);
 gl.uniform4f(u.r,0,0,FW,FH);gl.uniform4f(u.cam,0,0,2/FW,2/FH);gl.uniform2f(u.rot,1,0);
 gl.colorMask(true,true,true,false);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.colorMask(true,true,true,true);
}
/* the row in the Environment tab. The two sliders get their values afterwards, so that dragging one does not build the row anew */
function filterHtml(){
 const f=filterColour(ALL.filter)?ALL.filter.colour:null,own=f&&!Object.values(FILTERS).includes(f);
 return '<div class="bwb-env-row"><span class="bwb-env-label">Filter</span>'+btn('filter:none','None',!f)+Object.entries(FILTERS).map(([name,c])=>btn('filter:'+c,'<span style="background:'+c+'"></span>',f===c,'bwb-filter-dot',name)).join('')+
  '<label class="bwb-filter-dot bwb-filter-own'+(own?' on':'')+'" title="Any colour"><span></span><input id="filter-colour" type="color" aria-label="Any colour"></label></div>'+
  (f?'<div class="bwb-env-row"><label class="bwb-env-label" for="filter-strength">Strength</label><input id="filter-strength" type="range" min=".1" max="1" step=".05"></div>':'');
}
function filterFields(d){
 const f=ALL.filter,c=d.getElementById('filter-colour'),s=d.getElementById('filter-strength');
 if(c&&d.activeElement!==c)c.value=filterColour(f)?f.colour:'#9a3dff';if(s&&d.activeElement!==s)s.value=filterGoal()||.6;
}
/* while one of the two is dragged: the map follows at once, the row when it is let go */
function filterInput(e){
 const{id,value}=e.target;if(id!=='filter-colour'&&id!=='filter-strength')return false;
 if(id==='filter-colour')ALL.filter={colour:value,strength:filterGoal()||.6};else if(ALL.filter)ALL.filter={...ALL.filter,strength:+value};
 if(e.type==='change')save();else{storeSoon();OVT=-1;requestFrame()}
 return true;
}
CORE_SKY.filter=c=>{ALL.filter=filterColour({colour:c})?{colour:c,strength:filterGoal()||.6}:null;save()};
