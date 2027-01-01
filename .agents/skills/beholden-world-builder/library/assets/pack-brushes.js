/* ============================================================================
   PACK BRUSHES  (library/assets/pack-brushes.js)
   Short brushes shared by the packs of 2026-12: solid pieces in ink and flat colour, all built on Inked.
   Every piece is drawn round 0,0, seen from above; furniture faces the bottom of the artwork. 60 units = 5 ft.
   ========================================================================== */
const Pk={
 C:{oak:[158,108,64],walnut:[118,76,50],pine:[190,146,96],dark:[86,60,46],black:[58,52,62],iron:[104,110,126],steel:[176,186,202],brass:[208,160,78],gold:[232,182,82],copper:[194,114,74],bronze:[176,122,62],
  stone:[142,136,138],pale:[200,194,184],marble:[222,216,206],clay:[186,108,72],mud:[202,164,116],bone:[228,216,188],leather:[138,84,54],rope:[204,176,126],straw:[214,182,98],paper:[234,220,184],white:[238,232,216],water:[72,140,164],earth:[112,82,60],leaf:[78,136,62],glass:[164,208,214],
  crimson:[172,48,54],green:[62,122,82],blue:[58,96,160],violet:[116,66,146],gold2:[208,152,62],cream:[232,216,180],teal:[52,132,136],rust:[180,92,52],grey:[124,124,136]},
 /* register one piece of pack cat. x: {params,n,box,shade,turn,gallery} */
 def(cat){return(id,name,desc,place,foot,x,make)=>{const f=typeof foot==='function'?foot:()=>foot;registerScenicProp(id,{cat,name,desc,place,params:x.params||{},n:x.n||2,box:x.box||(o=>{const[w,h]=f(o);return[w+x.pad*1||w+56,h+x.pad*1||h+56]}),shade:x.shade||[4,8],turn:x.turn||0,foot:f({}),gallery:x.gallery||[],flames:x.flames,glows:x.glows,sprites:x.sprites,make})}},
 num:(def,min,max,desc)=>({def,min,max,desc}),one:(values,desc)=>({def:values[0],values,desc}),
 t(c,k){return c.map(v=>Math.max(0,Math.min(255,v*k)))},
 /* solid pieces: a box round its middle, a disc, a closed polygon, a closed curve, a rod along points */
 b(L,x,y,w,h,c,top=190,o={}){Inked.body(L,box(x-w/2,y-h/2,w,h,o.r??2),c,top,{d:Math.min(2.4,Math.min(w,h)*.12),ink:1.7,drop:5,...o})},
 o(L,x,y,r,c,top=200,o={}){Inked.body(L,o.ry?(()=>{const p=new Path2D();p.ellipse(x,y,r,o.ry,o.a||0,0,TAU);return p})():circle(x,y,r),c,top,{d:Math.min(2.4,r*.16),ink:1.6,drop:5,...o})},
 p(L,pts,c,top=190,o={}){Inked.body(L,poly(pts),c,top,{d:1.8,ink:1.7,drop:5,...o})},
 s(L,pts,c,top=190,o={}){Inked.body(L,smooth(pts),c,top,{d:1.8,ink:1.7,drop:5,...o})},
 l(L,pts,w,c,top=210,o={}){Inked.rod(L,o.curve?chaikinLine(pts):line(...pts),w,c,top,o)},
 /* a line of detail, dark or light, with no relief of its own */
 i(L,pts,w=1,c='#1a0e10b0'){ink(L,Array.isArray(pts)?line(...pts):pts,w,c)},
 /* boards laid side by side: n across the short way, dir 'h' they run along x */
 boards(L,x,y,w,h,n,c,top=188,o={}){const v=o.dir==='v',p=box(x-w/2,y-h/2,w,h,o.r??2);Inked.body(L,p,c,top,{d:2,ink:2,drop:o.drop??7});clipTo(L,p,()=>{for(let i=0;i<n;i++){const k=rr(.88,1.1),s=(v?w:h)/n,q=v?[x-w/2+i*s,y-h/2,s,h]:[x-w/2,y-h/2+i*s,w,s];fill(L,box(...q),rgb(c,k));
   for(let j=0;j<Math.max(2,s/4);j++){const u=R(),a=rr(0,.6),b=a+rr(.2,.4);ink(L,v?line([q[0]+s*u,y-h/2+h*a],[q[0]+s*u+rr(-1,1),y-h/2+h*b]):line([x-w/2+w*a,q[1]+s*u],[x-w/2+w*b,q[1]+s*u+rr(-1,1)]),.8,R()<.7?'#2a140c50':'#ffe8c038')}
   if(i)ink(L,v?line([q[0],y-h/2],[q[0],y+h/2]):line([x-w/2,q[1]],[x+w/2,q[1]]),1.3,'#1c0e0ac0',mat(top-26))}
   L.a.save();L.a.translate(1,1.1);ink(L,p,1.6,'#ffe8c050');L.a.restore()});ink(L,p,o.ink||2)},
 pegs(L,list,r=1.5,c=Pk.C.iron){for(const[x,y]of list){fill(L,circle(x,y,r+.8),INK);fill(L,circle(x,y,r),rgb(c,1.1),mat(230,170))}},
 /* cloth over a box: colour, folds from the edge, a border */
 cloth(L,x,y,w,h,c,top=196,o={}){const p=box(x-w/2,y-h/2,w,h,o.r??3);Inked.body(L,p,c,top,{d:2,ink:1.6,drop:o.drop??4,shine:8});clipTo(L,p,()=>{for(let i=0;i<(o.folds??5);i++){const u=x-w/2+w*(i+rr(.25,.75))/(o.folds??5),l=h*rr(.25,.6),q=new Path2D();q.moveTo(u,y+h/2);q.quadraticCurveTo(u+rr(-4,4),y+h/2-l/2,u+rr(-3,3),y+h/2-l);ink(L,q,1.4,rgb(c,.62))}});if(o.trim)ink(L,box(x-w/2+4,y-h/2+4,w-8,h-8,2),2,rgb(o.trim),mat(top+4,90))},
 pillow(L,x,y,w,h,c=Pk.C.white,top=212){const p=smooth([[x-w/2,y-h/2],[x,y-h*.44],[x+w/2,y-h/2],[x+w*.47,y],[x+w/2,y+h/2],[x,y+h*.46],[x-w/2,y+h/2],[x-w*.47,y]]);Inked.body(L,p,c,top,{d:2,ink:1.4,drop:3,shine:8});ink(L,line([x-w*.2,y-h*.1],[x+w*.12,y+h*.06]),1,rgb(c,.72))},
 /* a pelt or a tuft of fur round x,y */
 fur(L,x,y,rx,ry,c,top=190,o={}){const n=Math.max(18,Math.round((rx+ry)*.6)),p=poly(ngon(n*2,1,0).map(([u,v],i)=>{const k=i%2?rr(.86,.93):rr(1,1.08);return[x+u*rx*k,y+v*ry*k]}));Inked.body(L,p,c,top,{d:2.4,ink:1.6,drop:o.drop??4,shine:6});clipTo(L,p,()=>{for(let i=0;i<rx*ry/22;i++){const a=R()*TAU,q=Math.sqrt(R())*.9,u=x+Math.cos(a)*q*rx,v=y+Math.sin(a)*q*ry;ink(L,line([u,v],[u+Math.cos(a)*5,v+Math.sin(a)*5]),1,R()<.6?rgb(c,.66):rgb(c,1.28))}})},
 /* leaves in a mass: a crown seen from above */
 bush(L,x,y,r,c=Pk.C.leaf,top=196){at(L,x,y,()=>{leafCrown(L,r,c)})},
 flower(L,x,y,r,c,top=214){for(let i=0;i<5;i++){const a=i/5*TAU+.3;fill(L,circle(x+Math.cos(a)*r*.6,y+Math.sin(a)*r*.6,r*.52+.7),INK);}for(let i=0;i<5;i++){const a=i/5*TAU+.3;fill(L,circle(x+Math.cos(a)*r*.6,y+Math.sin(a)*r*.6,r*.52),rgb(c,rr(.92,1.12)),mat(top,20))}fill(L,circle(x,y,r*.3),'#f4d878')},
 /* a light that glows in glass or crystal */
 glow(L,p,c,top=236){fill(L,p,rgb(c),mat(top,160,235));L.a.save();L.a.clip(p);L.a.restore();ink(L,p,1.3)},
 /* rows of cut stone inside a path */
 courses(L,p,[x,y,w,h],c,top,o={}){const bw=o.bw||26,bh=o.bh||14;fill(L,p,rgb(c,.45),mat(top-30));clipTo(L,p,()=>{for(let j=0,v=y;v<y+h;v+=bh,j++)for(let u=x-(j%2?bw/2:0);u<x+w;u+=bw){const q=box(u+.9,v+.9,bw-1.8,bh-1.8,1.6);fill(L,q,rgb(c,rr(.86,1.12)),mat(top+rr(-5,5),o.shine||20));L.a.save();L.a.clip(q);L.a.translate(.8,.9);ink(L,q,1.4,'#fff0d238');L.a.restore()}});ink(L,p,o.ink||2)},
 ring(L,x,y,r,w,c,top=200){Inked.rod(L,circle(x,y,r),w,c,top)}
};
const chaikinLine=pts=>line(...chaikin(pts,3));
Object.assign(Pk,{
 /* points every d units along a list of points: [x,y,angle] */
 along(pts,d=6){const o=[];for(let i=0;i<pts.length-1;i++){const[a,e]=[pts[i],pts[i+1]],l=Math.hypot(e[0]-a[0],e[1]-a[1]),t=Math.atan2(e[1]-a[1],e[0]-a[0]),n=Math.max(1,Math.round(l/d));for(let k=0;k<n;k++)o.push([a[0]+(e[0]-a[0])*k/n,a[1]+(e[1]-a[1])*k/n,t])}const z=pts[pts.length-1];o.push([z[0],z[1],o[o.length-1][2]]);return o},
 /* logs and embers; the flame itself is a fixture */
 fire(L,x,y,r){fill(L,circle(x,y,r*1.15),'#1c1010',mat(120));for(let i=0;i<4;i++){const a=i*.8+.3;Lxx(L,x+Math.cos(a)*r,y+Math.sin(a)*r*.8,x-Math.cos(a)*r,y-Math.sin(a)*r*.8,r*.3,[92,58,42])}for(let i=0;i<r*1.4;i++){const a=R()*TAU,u=Math.sqrt(R())*r*.75;fill(L,circle(x+Math.cos(a)*u,y+Math.sin(a)*u,rr(.8,r*.12)),pick(['#ff9a3c','#ffc860','#e0542a']),mat(160,20,230))}},
 stones(L,x,y,r,n,c,top=186,s=.2){for(let i=0;i<n;i++){const a=i/n*TAU,k=r*s*rr(.9,1.2);at(L,x+Math.cos(a)*r,y+Math.sin(a)*r,()=>Inked.body(L,Inked.lump(k,8,.1),Pk.t(c,rr(.84,1.12)),top+rr(-5,5),{d:1.6,ink:1.6,drop:5}),a)}},
 /* a door in a 96 gap: jamb(L,i) between two posts, leaf(L,i) 60 by 18 round 0,0 hinged at its left end */
 door(id,name,desc,finishes,place,jamb,leaf){registerAssembly('doors',id,name,desc,finishes,[['jamb',[120,68],'static',(L,i)=>{fill(L,box(-48,-20,96,40),INK,mat(70));jamb(L,i);Pk.o(L,-30,0,6,Pk.C.iron,212,{drop:0,shine:190})}],
  ['leaf',[78,42],'rotate',(L,i)=>{L.a.save();L.a.shadowColor='#000d';L.a.shadowBlur=7*Q;fill(L,box(-30,-9,60,18,3),'#0a060c',mat(150));L.a.restore();leaf(L,i);Pk.o(L,-30,0,5.6,Pk.C.iron,246,{drop:0,shine:190})},[0,0],[-30,0]]],place);
  ASSET_OCCLUDERS.set(id+'.jamb',[-1,1].flatMap(s=>[[30*s,-9,30*s,9],[30*s,-9,49*s,-9],[30*s,9,49*s,9]]))}
});
const Lxx=(L,a,b2,c,d,w,k)=>Inked.rod(L,line([a,b2],[c,d]),w,k,170);
