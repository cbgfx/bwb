/* ============================================================================
   LIQUIDS  (library/liquids.js): painted water, lava, acid and the rest, as ground.
     liquidGround(L, [[x,y],...], {preset, look, shore, x,y,w,h})   a river, lake or coast: points give it a natural bank
     liquidGround(L, path, {...})                                   a basin, moat or canal: a path is filled as it is, with a clean edge
   preset: a name in library/liquids.json, the same as for animated liquids. look: {deep, shallow, highlight} (0..1) instead
   of the preset's colours. shore: width of the light band inside the edge (46; 0 = none). The open surface repeats
   (GROUND_REPEAT in engine/reuse.js) and is stored once, so a sea costs little more than its coast.
   Give x,y,w,h around a pond or river on a large floor: map tiles it misses then skip it.
   It moves by itself: the build finds where each liquid shows on the finished floor, with piers, boats and rocks left out
   (liquidSheet below), and the runtime lays the moving surface there. still:true keeps it a picture, for a room that draws its own.
   Artwork that contains a liquid of its own marks it with liquidMark(L, path, preset): a pool, a stream, a crack of lava.
   ========================================================================== */
const liquidLook=o=>{
 const P=CANONICAL_LIQUIDS.presets[o.preset||'water'];if(!P)throw Error('Unknown liquid: '+o.preset);
 const {deep,shallow,highlight}={...P,...o.look};
 return{deep,shallow,highlight,ripples:P.ripples,emission:P.emission,crust:P.crust,...(P.surface?{surface:P.surface}:{})};
};
const liquidInk=(c,al)=>tint(c.map(v=>v*255),al);
/* While liquidSheet looks for one liquid, that liquid is painted in one flat colour. The same floor painted in two colours differs
   exactly where the liquid shows, and by how much: shadows, clear edges and whatever stands on it are all accounted for */
let LIQUID_FIND=null;
function liquidMark(L,path,preset='water'){
 if(!LIQUID_FIND)return false;
 if(LIQUID_FIND.preset===preset)fill(L,path,LIQUID_FIND.colour);
 return true;
}
/* where the liquid of one object shows on its own sprite: the same comparison, on the sprite. Drawn over the object while it stands whole */
function wetSprite({object,preset}){
 const own=LIQUID_FIND,was=seed,paint=colour=>{LIQUID_FIND={preset,colour};seed=was;const g=declaredSprite({object,state:'intact'}).a;return g.getImageData(0,0,g.canvas.width,g.canvas.height)};
 try{return liquidShown(paint('#000'),paint('#fff'))}finally{LIQUID_FIND=own}
}
function liquidShown(A,B,strong=1){
 const {width:w,height:h,data:a}=A,b=B.data,c=document.createElement('canvas'),g=c.getContext('2d'),out=g.createImageData(w,h);let shown=0;
 for(let i=0;i<a.length;i+=4){const k=b[i+1]-a[i+1];if(k>12){out.data[i+3]=Math.min(255,k*strong);shown++}}
 if(shown<40){c.width=c.height=1;return{a:c.getContext('2d')}}
 c.width=w;c.height=h;g.putImageData(out,0,0);return{a:g};
}
/* where a liquid shows on a floor, as a mask over the whole floor; one transparent pixel if it shows nowhere. Runs in the build */
function liquidSheet({preset}){
 const P=CANONICAL_LIQUIDS.presets[preset],q=Math.min(1,1280/FW),was=TILES.plan,own=LIQUID_FIND;
 const paint=colour=>{LIQUID_FIND={preset,colour};TILES.plan={i:0,seeds:[],next:[],record:false};return paintArea(0,0,FW,FH,q).a};
 try{
  // what glows shows no shadow, and covers its own still picture to the edge
  TILES.sc=scene;return liquidShown(paint('#000'),paint('#fff'),P.surface||P.emission>=.99?1.8:1);
 }finally{LIQUID_FIND=own;TILES.plan=was}
}
/* the bank nature leaves: small bays and points along the smoothed outline. Returns the edge and, inside it, the lines of the shallows */
function naturalBank(pts){
 const was=seed,e=waterEdge(pts),q=along([...e,e[0]],6),n=q.length;let area=0;e.forEach((a,i)=>{const b=e[(i+1)%e.length];area+=a[0]*b[1]-b[0]*a[1]});
 const out=area>0?1:-1,off=[];reseed(7919);
 let from=rr(-3,3);while(off.length<n){const to=rr(-4,3),m=rr(4,11)|0,bay=R()<.24?-rr(1,4):rr(4,11);for(let j=0;j<m;j++){const u=j/m;off.push(from+(to-from)*u+bay*Math.sin(Math.PI*u)**.75)}from=to}
 off.length=n;seed=was;
 // d units inside the edge; the further in, the calmer the line
 const inside=d=>{const r=Math.round(d/7);return q.map(([x,y,t],i)=>{let o=0;for(let k=-r;k<=r;k++)o+=off[(i+k+n)%n];o=o/(2*r+1)-d;return[x+Math.sin(t)*o*out,y-Math.cos(t)*o*out]})},closed=l=>{const p=line(...l);p.closePath();return p};
 return{edge:closed(inside(0)),lines:[7,13.5,20.5,28,36].map(d=>closed(inside(d)))};
}
GROUNDS.liquid=(L,look)=>{const v=viewOf(L);openLiquid(L,look,[v[0]-9,v[1]-9,v[2]-v[0]+18,v[3]-v[1]+18])};
function liquidGround(L,path,o={}){
 const bank=Array.isArray(path)?naturalBank(path):null;if(bank)path=bank.edge;
 const look={...liquidLook(o),...(o.still||o.look?.strokes?{}:{moves:true})},area=[o.x??0,o.y??0,o.w??FW,o.h??FH],shore=o.shore??46,was=seed;
 if(!inView(viewOf(L),...area,60))return;
 if(!o.still&&liquidMark(L,path,o.preset||'water')){if(bank)ink(L,path,6,'#000');return}   // the water ends at the line of the bank
 repeats('liquid',look);
 clipTo(L,path,()=>{
  openLiquid(L,look,area);
  if(shore){L.a.save();L.a.filter=`blur(${shore*.26*Q}px)`;ink(L,path,shore,liquidInk(look.crust?look.deep:look.shallow,look.crust?.7:.55));L.a.restore()}
  const flat={a:L.a,m:{stroke(){}}};bank?.lines.forEach((l,i)=>ink(flat,l,1.1,liquidInk(look.deep,.5-i*.085)));
 });
 if(bank){ink({a:L.a,m:{stroke(){}}},path,13,'rgba(74,54,30,.32)');ink(L,path,5.4,'#3b2715',mat(74,12));seed=was;return}
 if(look.crust)ink(L,path,4,liquidInk(look.deep,.9),mat(170,20));else ink(L,path,2.4,liquidInk(look.highlight,.45),mat(120,200,look.emission*120|0));
 seed=was;
}
/* the surface away from any shore: broad patches of depth, then one seamless square of detail */
function openLiquid(L,look,[X,Y,w,h]){
 if(look.surface==='nebula'){openNebula(L,look,[X,Y,w,h]);return}
 const all=box(X,Y,w,h),v=viewOf(L)||[X,Y,X+w,Y+h],P=GROUND_REPEAT,was=seed,shine=look.crust?60:235,glow=look.emission*200|0;
 fill(L,all,liquidInk(look.crust?look.shallow:look.deep,1),mat(46,shine,glow));
 reseed(512);
 for(let i=0;i<90;i++){
  const px=R()*P,py=R()*P,r=rr(90,260),c=i%2?look.shallow:look.deep,al=(i%2?.07:.13)*(look.crust?1.6:1);
  for(const[x,y]of repeated(v,px,py,r)){const g=L.a.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,liquidInk(c,al));g.addColorStop(1,liquidInk(c,0));L.a.fillStyle=g;L.a.fillRect(x-r,y-r,2*r,2*r)}
 }
 fillTexture(L,all,groundTexture('liquid'+JSON.stringify(look),512,(T,S)=>(look.crust?crustDetail:rippleDetail)(T,S,look)));
 seed=was;
}
/* the Astral Sea: violet and blue gas in long drifts, silver veils, and stars that shine by themselves */
function openNebula(L,look,[X,Y,w,h]){
 const all=box(X,Y,w,h),v=viewOf(L)||[X,Y,X+w,Y+h],P=GROUND_REPEAT,was=seed,blue=[look.shallow[0]*.34,look.shallow[1]*1.55,look.shallow[2]*1.04];
 fill(L,all,liquidInk(look.deep,1),mat(40,60,40));reseed(733);
 for(let i=0;i<110;i++){
  const px=R()*P,py=R()*P,r=rr(110,300),a=-.45+rr(-.35,.35),k=rr(.3,.55),veil=i>=92,c=veil?look.highlight:i%3===2?look.deep:i%3?blue:look.shallow,al=veil?.1:i%3===2?.3:.24;
  for(const[x,y]of repeated(v,px,py,r)){L.a.save();L.a.translate(x,y);L.a.rotate(a);L.a.scale(1,veil?k*.3:k);const g=L.a.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,liquidInk(c,al));g.addColorStop(1,liquidInk(c,0));L.a.fillStyle=g;L.a.fillRect(-r,-r,2*r,2*r);L.a.restore()}
 }
 fillTexture(L,all,groundTexture('nebula'+JSON.stringify(look),512,(T,S)=>{for(let i=0;i<120;i++)fill(T,circle(R()*S,R()*S,R()<.1?rr(1.4,2.1):rr(.5,1.1)),liquidInk(look.highlight,rr(.3,.9)),mat(44,60,220))}));
 seed=was;
}
/* short strokes of light on faint patches */
function rippleDetail(T,S,look){
 for(let i=0;i<134;i++)fill(T,circle(R()*S,R()*S,rr(30,90)),i%2?liquidInk(look.shallow,.045):liquidInk(look.deep,.08));
 if(!look.moves)for(let i=0,n=120+430*look.ripples;i<n;i++){   // what moves gets its light from the moving surface: strokes that stand still would give it away
 
  const x=R()*S,y=R()*S,l=rr(6,22),a=rr(-.25,.25);
  ink(T,line([x,y],[x+l*.5,y+Math.sin(a)*4],[x+l,y+Math.sin(a)*2]),rr(.6,1.3),liquidInk(look.highlight,pick([.12,.15,.19])),mat(70,240,look.emission*200|0));
 }
}
/* cooling plates of crust, each the ground nearest its own centre, with the melt glowing in the seams */
function crustDetail(T,S,look){
 const n=7,c=S/n,sites=[],melt=look.shallow.map((v,i)=>v*.45+look.highlight[i]*.55);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++)sites.push([(i+.5)*c+rr(-26,26),(j+.5)*c+rr(-26,26)]);
 for(const[x,y]of sites){
  const gap=R()<.18?rr(7,13):rr(2,5),k=rr(.75,1.7);
  let cell=[[-c*1.6,-c*1.6],[c*1.6,-c*1.6],[c*1.6,c*1.6],[-c*1.6,c*1.6]];
  for(const[sx,sy]of sites)for(const ox of[-S,0,S])for(const oy of[-S,0,S]){
   const dx=sx+ox-x,dy=sy+oy-y,d=Math.hypot(dx,dy);if(d<1||d>c*3.2)continue;
   const far=q=>(q[0]*dx+q[1]*dy)/d-(d/2-gap),next=[];   // keep the side nearer this centre
   cell.forEach((q,i)=>{const b=cell[(i+1)%cell.length],u=far(q),v=far(b);if(u<=0)next.push(q);if(u*v<0){const t=u/(u-v);next.push([q[0]+(b[0]-q[0])*t,q[1]+(b[1]-q[1])*t])}});
   cell=next;
  }
  // rough edges: corners kept, sides bent a little
  const edge=cell.flatMap((q,i)=>{const b=cell[(i+1)%cell.length],l=Math.hypot(b[0]-q[0],b[1]-q[1]),o=[[x+q[0]*.985,y+q[1]*.985]];if(l>14)o.push([x+(q[0]+b[0])/2*rr(.93,1.01),y+(q[1]+b[1])/2*rr(.93,1.01)]);return o});
  if(edge.length<3)continue;
  const p=line(...edge);p.closePath();
  ink(T,p,7,rgb(melt.map(v=>v*255),.95),mat(56,60,235));ink(T,p,3.4,liquidInk(look.highlight,.75));
  fill(T,p,rgb(look.deep.map((v,i)=>v*255*k+[16,12,12][i])),mat(150,24,14));
  const g=T.a.createRadialGradient(x,y,2,x,y,c*.72);g.addColorStop(0,liquidInk([0,0,0],.28));g.addColorStop(.7,liquidInk([0,0,0],0));g.addColorStop(1,liquidInk(look.shallow,.55));T.a.fillStyle=g;T.a.fill(p);
  clipTo(T,p,()=>{for(let q=0,m=1+R()*3|0;q<m;q++){const a=R()*TAU,l=c*rr(.3,.6);ink(T,line([x+rr(-8,8),y+rr(-8,8)],[x+Math.cos(a)*l*.5+rr(-5,5),y+Math.sin(a)*l*.5+rr(-5,5)],[x+Math.cos(a)*l,y+Math.sin(a)*l]),rr(.8,1.8),liquidInk(look.shallow,.75),mat(100,30,130))}});
 }
}
