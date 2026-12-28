/* ============================================================================
   RANKS  (library/ranks.js): everyday furniture as the poor, the wealthy and a royal house have it
   A chair is a chair: same name, same footprint, same place in a room. quality:'poor' | 'wealthy' | 'royal' changes how it is made;
   without it (or with 'common') the plain painter works as before. Each plain painter asks ranked() first.
     poor     grey, mismatched boards, a mended spot, rope and leather where iron would cost money
     wealthy  polished walnut, matching parts, a fine line of pale wood let in, brass only where a hand touches it
     royal    dark wood or marble, a gilded edge, one crest
   ========================================================================== */
const RANKS={};
function ranked(L,id,o){
 if(!o.quality||o.quality==='common')return false;
 const paint=RANKS[id][o.quality];if(!paint)throw Error(`${id}: quality is poor, common, wealthy or royal, not ${o.quality}`);
 paint(L,o);return true;
}
{const GREY=[136,116,96],PINE=[192,150,102],WALNUT=[128,80,52],PALE=[222,176,112],DARK=[88,54,48],GOLD=[232,182,82],BRASS=[208,160,78],MARBLE=[222,216,206],PAPER=[234,220,184],CRIMSON=[164,44,52],INKPOT=[52,46,62],
 BOOKS=[[138,42,38],[44,72,108],[58,92,54],[156,114,48],[94,54,112],[122,72,42]],RAGS=[[134,106,94],[108,118,110],[150,132,104],[96,104,132]];
const tint=(c,k)=>c.map(v=>Math.max(0,Math.min(255,v*k)));
/* solid pieces: a path, a box round its middle, a disc, a rod along points */
const body=(L,p,c,top=190,o={})=>Inked.body(L,p,c,top,{d:2,ink:1.8,drop:4,...o});
const block=(L,x,y,w,h,c,top=190,o={})=>body(L,box(x-w/2,y-h/2,w,h,o.r??2),c,top,{d:Math.min(2.4,Math.min(w,h)*.12),...o});
const disc=(L,x,y,r,c,top=200,o={})=>body(L,circle(x,y,r),c,top,{d:Math.min(2.2,r*.16),ink:1.4,...o});
const rod=(L,pts,w,c,top=210)=>Inked.rod(L,line(...pts),w,c,top);
/* grain on a path that is already filled: short dark and light strokes along x (or along y) */
const grain=(L,p,x,y,w,h,n,up=false)=>clipTo(L,p,()=>{for(let i=0;i<n;i++){const u=x+R()*w,v=y+R()*h,l=rr(10,34);ink(L,up?line([u,v],[u+rr(-1,1),v+l]):line([u,v],[u+l,v+rr(-1,1)]),.8,R()<.65?'#200e0858':'#ffe2b438')}});
/* polished wood in one piece */
const veneer=(L,p,x,y,w,h,c,top=196,o={})=>{body(L,p,c,top,{shine:130,d:2.6,ink:2.2,drop:12,...o});grain(L,p,x,y,w,h,w*h/170,o.up);ink(L,p,o.ink||2.2)};
/* rough boards side by side, uneven at both ends; one of them is newer than the rest */
const planksOf=(L,x,y,w,h,n,top=184,o={})=>{const s=h/n,odd=o.odd??(R()*n|0);for(let i=0;i<n;i++){const a=rr(-3,2),e=rr(-2,3),q=box(x-w/2+a,y-h/2+i*s,w-a+e,s-.9,1);body(L,q,i===odd?PINE:tint(GREY,rr(.86,1.1)),top+(i===odd?4:0),{drop:o.drop??9,ink:1.7,d:1.6});grain(L,q,x-w/2,y-h/2+i*s,w,s,w/12)}};
const nails=(L,list)=>{for(const[x,y]of list)fill(L,circle(x,y,1.5),'#2a2028',mat(196,120))};
/* a fine line of pale wood let into a top, and a moulding of gold */
const inlay=(L,p,w=1.7)=>{ink(L,p,w+1.2,'#2a120ca0');ink(L,p,w,rgb(PALE),mat(200,120))};
const gilt=(L,p,w=2.4,top=226)=>{ink(L,p,w+1.8,INK,mat(top-30));ink(L,p,w,rgb(GOLD),mat(top,190));L.a.save();L.a.translate(-w*.2,-w*.25);ink(L,p,w*.3,'#fff3c4c0');L.a.restore()};
const boss=(L,x,y,r,c=GOLD)=>{disc(L,x,y,r,c,238,{shine:190,drop:3,ink:1.2});fill(L,circle(x-r*.3,y-r*.3,r*.28),'#fff6d0d0')};
/* white marble with grey veins */
const marbleTop=(L,p,x,y,w,h,top=200)=>{body(L,p,MARBLE,top,{shine:150,d:2.4,ink:2,drop:9});clipTo(L,p,()=>{for(let i=0;i<Math.max(2,w*h/1500);i++){let u=x+R()*w,v=y+R()*h;const q=[[u,v]];for(let k=0;k<5;k++)q.push([u+=rr(3,13),v+=rr(-7,9)]);ink(L,line(...q),rr(.7,1.5),'#8a849080')}});ink(L,p,2)};
const diamond=(x,y,w,h)=>poly([[x,y-h/2],[x+w/2,y],[x,y+h/2],[x-w/2,y]]);
/* a crown, the crest of a royal piece */
const crest=(L,x,y,s,top=236)=>body(L,poly([[-1,.7],[-1.15,-.55],[-.5,.05],[0,-.9],[.5,.05],[1.15,-.55],[1,.7]].map(([u,v])=>[x+u*s,y+v*s])),GOLD,top,{shine:180,d:s*.12,ink:1.3,drop:2});
/* books on edge between x0 and x1, their backs at y; dir 1: read from below, -1: from above */
const shelfOf=(L,x0,x1,y,dir,colours,full,top=198)=>{for(let x=x0;x<x1-5;){const t=rr(6,10.5),d=rr(13,17);if(R()<full){const q=box(x,dir>0?y-d:y,Math.min(t,x1-x)-1,d,1),c=tint(pick(colours),rr(.88,1.1));fill(L,q,rgb(c),mat(top,40));ink(L,q,1.2);if(colours.gold)for(const k of[.25,.72]){const v=dir>0?y-d+d*k:y+d*k;ink(L,line([x+.8,v],[x+Math.min(t,x1-x)-1.8,v]),1.1,'#e8c070')}}x+=t}};
const sheet=(L,x,y,a,w=22,h=28,top=202)=>at(L,x,y,()=>{block(L,0,0,w,h,PAPER,top,{r:1,drop:2,ink:1.2});for(let v=-h/2+6;v<h/2-3;v+=4.4)ink(L,line([-w/2+4,v],[rr(w*.1,w/2-3),v]),1,'#4a3020a0')},a);
const quill=(L,x,y,c=INKPOT,shine=60)=>{disc(L,x,y,5.4,c,212,{shine});fill(L,circle(x,y,2.4),'#120c18',mat(204));const q=smooth([[x+1,y-1],[x+9,y-15],[x+19,y-24],[x+15,y-13],[x+6,y-4]]);body(L,q,[238,232,216],228,{d:1,ink:1.1,drop:3});ink(L,line([x,y],[x+16,y-20]),.8,'#8a7a68')};
const vase=(L,x,y,r,c)=>{disc(L,x,y,r,c,222,{shine:170,drop:5});for(let i=0;i<9;i++){const a=i*2.4,k=r*(.35+i*.09);at(L,x+Math.cos(a)*k,y+Math.sin(a)*k,()=>Inked.leaf(L,r*.85,[78,136,62],.36,228),a)}for(let i=0;i<6;i++){const a=i*2.4+.8,k=i?r*.75:0;disc(L,x+Math.cos(a)*k,y+Math.sin(a)*k,r*.3,pick([[232,120,140],[246,214,120],[244,236,226]]),238,{drop:2,ink:1})}};

/* ---- chair: faces down, its back at the top ---- */
RANKS.chair={
 poor(L){for(const[x,y]of[[-13,14],[13,13]])disc(L,x,y,3,GREY,150);planksOf(L,0,2,30,24,3,176,{drop:8});
  // the back: a crooked rail on two sticks where there were four, one end bound with cord
  for(const x of[-9,5])rod(L,[[x,-9],[x*1.05,-16]],2.4,GREY,196);body(L,poly([[-18,-20],[17,-17.5],[17,-11.5],[-18,-13.5]]),tint(GREY,1.12),222,{drop:7,ink:1.9});for(const e of[0,3,6])ink(L,line([10+e,-19],[10.6+e,-10.4]),1.9,'#d8bc88',mat(228));nails(L,[[-14,-17]])},
 wealthy(L,o){const c=o.color||WALNUT,k=o.cloth||[70,108,84];for(const s of[-1,1])disc(L,s*14.5,14.5,3,c,160,{shine:120});
  veneer(L,smooth([[-15,-13],[15,-13],[18,12],[14,17],[0,18.5],[-14,17],[-18,12]]),-18,-13,36,32,c,176,{drop:9});body(L,smooth([[-12,-10],[12,-10],[14,10],[0,14.5],[-14,10]]),k,190,{drop:0,shine:10,d:2.4,ink:1.4});for(const[x,y]of[[-6,-2],[6,-2],[0,5]]){ink(L,circle(x,y,2.6),1,rgb(tint(k,.66)));fill(L,circle(x,y,1.4),'#1a0e12c0')}
  // a bowed back with an open splat
  const rail=smooth([[-19,-12],[-19,-19],[-9,-24],[0,-26],[9,-24],[19,-19],[19,-12],[9,-16],[0,-17.5],[-9,-16]]);veneer(L,rail,-19,-26,38,14,tint(c,1.14),226,{drop:7,ink:1.9});inlay(L,smooth([[-13,-18.5],[0,-22],[13,-18.5],[0,-21.6]]),1.2)},
 royal(L,o){const c=o.color||DARK,k=o.cloth||CRIMSON;for(const s of[-1,1])disc(L,s*16.5,16,3.6,GOLD,170,{shine:180});
  veneer(L,box(-19,-14,38,33,5),-19,-14,38,33,c,176,{drop:10});gilt(L,box(-17,-12,34,29,4),1.6,196);body(L,smooth([[-13,-10],[13,-10],[14.5,11],[0,15],[-14.5,11]]),k,198,{drop:0,shine:10,d:2.6,ink:1.4});gilt(L,diamond(0,2,13,15),1.2,204);
  for(const s of[-1,1]){rod(L,[[s*19,-12],[s*20,9]],4.6,tint(c,1.2),216);boss(L,s*20,11,3.2)}
  // a tall padded back in a gilded frame, with a crest
  body(L,smooth([[-20,-13],[-21,-21],[-11,-26],[0,-29],[11,-26],[21,-21],[20,-13],[0,-17]]),GOLD,230,{shine:170,drop:8,ink:1.9,d:2.2});body(L,smooth([[-14,-16.5],[-14,-20.5],[0,-24.5],[14,-20.5],[14,-16.5],[0,-19.5]]),k,236,{drop:0,ink:1.2,d:1.4});crest(L,0,-26.5,4.4,244)}};

/* ---- tables: the plates and cups are those of the plain table ---- */
const setTable=(L,o,n,w,h)=>tableware(L,()=>[rr(-w*.42,w*.42),rr(-h*.3,h*.3)],o.n??n);
RANKS.longTable={
 poor(L,o){const w=o.w||180,h=o.h||60;
  // boards laid across two trestles, whose feet show at the sides
  for(const s of[-1,1]){const x=s*w*.33;for(const t of[-1,1])rod(L,[[x-7,t*(h/2+4)],[x+7,t*(h/2-8)]],5.4,tint(GREY,.84),150);block(L,x,0,8,h+3,tint(GREY,.8),158)}
  planksOf(L,0,0,w,h-3,4,186,{drop:14});for(const s of[-1,1])nails(L,[-1.5,-.5,.5,1.5].map(k=>[s*w*.33+rr(-1,1),k*(h-3)/4]));block(L,-w*.1,h*.12,24,h*.3,PINE,192,{r:1,drop:1,ink:1.5});nails(L,[[-w*.1-9,h*.12-5],[-w*.1+9,h*.12+5]]);setTable(L,o,3,w,h)},
 wealthy(L,o){const w=o.w||180,h=o.h||60,c=o.color||WALNUT;veneer(L,box(-w/2,-h/2,w,h,15),-w/2,-h/2,w,h,c,192,{drop:18,ink:2.6});ink(L,box(-w/2+4,-h/2+4,w-8,h-8,12),1.4,'#ffd8a050');inlay(L,box(-w/2+9,-h/2+9,w-18,h-18,8),2);for(const s of[-1,1]){inlay(L,diamond(s*(w/2-23),0,14,20),1.4);disc(L,s*(w/2-23),0,2.2,PALE,200,{drop:0,ink:1})}
  if(o.cloth){const q=box(-w*.32,-h/2-3,w*.64,h+6,2);cloth(L,q,-w*.32,-h/2-3,w*.64,h+6,o.cloth,200);ink(L,q,1.8);ink(L,box(-w*.32+5,-h/2+2,w*.64-10,h-4,1),1.4,'#ead8b0')}setTable(L,o,5,w,h)},
 royal(L,o){const w=o.w||180,h=o.h||60,c=o.color||DARK,k=o.cloth||CRIMSON,e=12,pts=[[-w/2+e,-h/2],[w/2-e,-h/2],[w/2-e+3,-h/2+e-3],[w/2,-h/2+e],[w/2,h/2-e],[w/2-e+3,h/2-e+3],[w/2-e,h/2],[-w/2+e,h/2],[-w/2+e-3,h/2-e+3],[-w/2,h/2-e],[-w/2,-h/2+e],[-w/2+e-3,-h/2+e-3]];
  veneer(L,poly(pts),-w/2,-h/2,w,h,c,192,{drop:18,ink:2.6});gilt(L,poly(pts.map(([x,y])=>[x-Math.sign(x)*4.5,y-Math.sign(y)*4.5])),2.2,206);
  // a runner down the middle with a fringe at both ends, a crest where the table is laid bare
  const l=w-62;for(const s of[-1,1])for(let y=-h*.21;y<=h*.21;y+=3.2)ink(L,line([s*l/2,y],[s*(l/2+7),y+rr(-.6,.6)]),1.7,rgb(GOLD),mat(206,120));block(L,0,0,l,h*.44,k,202,{drop:2,shine:8,r:1});gilt(L,box(-l/2+4,-h*.22+4,l-8,h*.44-8,1),1.3,206);for(const s of[-1,1])crest(L,s*(w/2-17),1,5.4,210);setTable(L,o,5,w,h)}};
const rim=(L,o,n)=>{const r=o.r||52;tableware(L,()=>{const t=R()*TAU,q=r*rr(.42,.68);return[Math.cos(t)*q,Math.sin(t)*q]},o.n??n)};
RANKS.roundTable={
 poor(L,o){const r=o.r||52,p=poly(ngon(9,r*.98,.2).map(([x,y])=>[x*rr(.97,1.03),y*rr(.97,1.03)]));dropShadow(L,p,18);fill(L,p,'#241a18',mat(150));clipTo(L,p,()=>{const n=6,s=r*2/n,odd=1+(R()*4|0);for(let i=0;i<n;i++){const q=box(-r-3,-r+i*s,r*2+6,s-1.4);body(L,q,i===odd?PINE:tint(GREY,rr(.86,1.1)),186,{drop:0,ink:1.6});grain(L,q,-r,-r+i*s,r*2,s,r/5)}});ink(L,p,2.8);
  // two battens hold it together, nailed from above
  for(const x of[-.42,.42]){block(L,r*x,0,8,r*1.5,tint(GREY,.84),192,{r:1,drop:2});nails(L,[-.6,-.2,.2,.6].map(k=>[r*x,r*k]))}rim(L,o,2)},
 wealthy(L,o){const r=o.r||52,c=o.color||WALNUT,p=circle(0,0,r);body(L,p,c,192,{drop:18,shine:130,ink:2.6,d:3});
  // veneer cut like a cake, grain running outward
  clipTo(L,circle(0,0,r*.78),()=>{for(let i=0;i<12;i++){const a=i/12*TAU,e=a+TAU/12,q=poly([[0,0],[Math.cos(a)*r,Math.sin(a)*r],[Math.cos(e)*r,Math.sin(e)*r]]);fill(L,q,rgb(c,i%2?1.2:.98),mat(194,130));for(let k=0;k<6;k++){const t=a+R()*TAU/12,u=rr(.15,.5)*r;ink(L,line([Math.cos(t)*u,Math.sin(t)*u],[Math.cos(t)*(u+r*.22),Math.sin(t)*(u+r*.22)]),.8,'#200e0850')}}});
  inlay(L,circle(0,0,r*.78),2);inlay(L,circle(0,0,r*.9),1.2);const star=poly(ngon(16,r*.24).map(([x,y],i)=>i%2?[x*.45,y*.45]:[x,y]));body(L,star,PALE,197,{drop:0,ink:1.2,d:1});rim(L,o,4)},
 royal(L,o){const r=o.r||52,c=o.color||DARK;body(L,circle(0,0,r),c,186,{drop:18,ink:2.6,shine:120});marbleTop(L,circle(0,0,r*.9),-r,-r,r*2,r*2,198);gilt(L,circle(0,0,r*.92),3,216);
  // coloured stones let into the marble: a ring of leaves about a star
  for(let i=0;i<12;i++){const a=i/12*TAU;at(L,Math.cos(a)*r*.72,Math.sin(a)*r*.72,()=>{const q=diamond(0,0,r*.24,r*.13);fill(L,q,rgb(i%2?[58,104,92]:[148,48,54]),mat(199,150));ink(L,q,1.1,'#3a2a30')},a)}const star=poly(ngon(16,r*.32).map(([x,y],i)=>i%2?[x*.45,y*.45]:[x,y]));fill(L,star,rgb([58,82,128]),mat(199,150));ink(L,star,1.3,'#2a2030');gilt(L,circle(0,0,r*.36),1.2,204);rim(L,o,4)}};
RANKS.sideTable={
 // a slice of a log, bark and all, with a candle end
 poor(L,o){const r=o.r||19,p=smooth(ngon(11,r).map(([x,y])=>[x*rr(.92,1.05),y*rr(.92,1.05)]));body(L,p,[104,78,60],180,{drop:9,ink:2,d:2.4});at(L,0,0,()=>fill(L,p,rgb([196,158,112]),mat(188)),0,.84);for(const k of[.66,.48,.3,.14])ink(L,smooth(ngon(9,r*k).map(([x,y])=>[x*rr(.93,1.07)+r*.06,y*rr(.93,1.07)])),1,'#7a5436c0');rod(L,[[r*.2,-r*.1],[r*.82,-r*.36]],1.2,[70,46,36],188);disc(L,-r*.28,r*.22,r*.25,[232,220,186],200,{drop:2,ink:1.2});fill(L,circle(-r*.28,r*.22,1.2),'#241612')},
 wealthy(L,o){const r=o.r||19,c=o.color||WALNUT,p=o.shape==='square'?box(-r,-r,r*2,r*2,5):smooth(ngon(24,r).map(([x,y],i)=>i%3?[x,y]:[x*.92,y*.92]));veneer(L,p,-r,-r,r*2,r*2,c,192,{drop:10});inlay(L,o.shape==='square'?box(-r*.74,-r*.74,r*1.48,r*1.48,3):circle(0,0,r*.74),1.5);at(L,-r*.2,r*.12,()=>{block(L,0,0,r*.7,r*.9,[70,92,132],200,{r:1,drop:3,ink:1.3});ink(L,line([-r*.24,-r*.4],[-r*.24,r*.4]),1.1,'#ecd08a')},-.25);disc(L,r*.42,-r*.3,r*.2,BRASS,208,{shine:180,drop:3});disc(L,r*.42,-r*.3,r*.1,[240,232,208],220,{drop:0,ink:.9})},
 royal(L,o){const r=o.r||19,p=o.shape==='square'?box(-r*.9,-r*.9,r*1.8,r*1.8,3):circle(0,0,r*.9);body(L,o.shape==='square'?box(-r,-r,r*2,r*2,4):circle(0,0,r),DARK,180,{drop:10,ink:2});marbleTop(L,p,-r,-r,r*2,r*2,196);gilt(L,p,2.2,212);vase(L,-r*.12,-r*.1,r*.42,[58,84,140]);boss(L,r*.5,r*.42,r*.13)}};

/* ---- chest: lock at the bottom ---- */
RANKS.chest={
 poor(L){planksOf(L,0,0,64,42,4,192,{drop:12});
  // a strap of old leather where a hinge broke, cord through the end boards to lift it by
  for(const x of[-19,20]){block(L,x,0,7,43,[116,78,56],202,{r:1,drop:2,ink:1.5});nails(L,[[x,-15],[x,0],[x,15]])}for(const s of[-1,1]){const q=new Path2D();q.moveTo(s*31,-8);q.quadraticCurveTo(s*41,0,s*31,8);ink(L,q,4.6,INK,mat(170));ink(L,q,2.6,'#d2b684',mat(190))}block(L,2,18,13,7,[92,64,50],206,{drop:2,ink:1.4});rod(L,[[-1,19],[6,19]],2.4,PINE,214)},
 wealthy(L,o){const c=o.color||WALNUT;veneer(L,box(-32,-21,64,42,6),-32,-21,64,42,c,198,{drop:13,ink:2.6});L.a.save();L.a.globalAlpha=.5;fill(L,box(-30,-11,60,8,3),'#ffdca830');L.a.restore();inlay(L,box(-17,-13,34,24,2),1.6);inlay(L,diamond(0,-1,20,15),1.3);
  for(const x of[-24,24]){block(L,x,0,5,43,BRASS,214,{r:1,shine:180,drop:2,ink:1.4});nails(L,[[x,-14],[x,0],[x,14]])}for(const s of[-1,1])for(const t of[-1,1])block(L,s*29,t*18,7,7,BRASS,216,{r:2,shine:180,drop:0,ink:1.3});block(L,0,17,11,11,BRASS,226,{r:3,shine:190,drop:3});fill(L,circle(0,17,1.8),'#140c08',mat(150))},
 royal(L,o){const c=o.cloth||CRIMSON;body(L,box(-33,-22,66,44,7),DARK,186,{drop:14,ink:2.6});body(L,box(-28,-17,56,34,5),c,204,{drop:0,shine:14,ink:1.6,d:3});for(let x=-24;x<25;x+=8)for(const y of[-10,0,10])if(Math.abs(x)>9)fill(L,circle(x+(y?0:4),y,1.1),rgb(GOLD),mat(208,190));
  gilt(L,box(-30,-19,60,38,5),2.6,218);for(const x of[-13,13])gilt(L,line([x,-19],[x,19]),2.6,222);for(const s of[-1,1])for(const t of[-1,1])boss(L,s*29,t*18,4.4);crest(L,0,-3,8,226);block(L,0,17,14,11,GOLD,234,{r:4,shine:190,drop:4});disc(L,0,17,2.6,[90,30,60],238,{drop:0,ink:1,shine:220})}};

/* ---- what stands against a wall: its back at the top, its front at the bottom ---- */
RANKS.wardrobe={
 // no wardrobe at all: a shelf on brackets, and what they own hung on a pole under it
 poor(L,o){const w=o.w||112,n=Math.round(w/17);planksOf(L,0,-13,w,16,2,214,{drop:9});for(const s of[-1,1])block(L,s*(w/2-5),2,7,38,tint(GREY,.84),190,{r:1});rod(L,[[-w/2+4,5],[w/2-4,5]],4,tint(GREY,1.1),204);
  for(let i=0;i<n;i++){if(i===(n>>1)+1)continue;const x=-w/2+15+i*(w-30)/(n-1),c=pick(RAGS),d=rr(11,14);at(L,x,5,()=>{body(L,poly([[-3,-d+1],[3,-d+1],[6,-d+6],[5,-3],[6.6,d-5],[2.6,d],[-2.6,d-1],[-6.6,d-5],[-5,-3],[-6,-d+6]]),c,196,{drop:4,shine:6,ink:1.6});for(const e of[-2.4,2])ink(L,line([e,-d+5],[e*.6,0],[e*1.3,d-4]),1.2,rgb(tint(c,.6)));rod(L,[[0,-3],[0,3]],2.2,tint(GREY,.7),208);if(R()<.4)block(L,1,rr(-3,6),6,6,pick(RAGS),198,{drop:0,ink:1,r:0})},rr(-.12,.12))}
  const s=box(-w*.36,-20,w*.22,12,3);body(L,s,RAGS[2],222,{drop:3,shine:6});ink(L,line([-w*.34,-14],[-w*.17,-14]),1,'#5a483ab0');block(L,w*.28,-14,17,10,[116,78,56],222,{drop:3})},
 wealthy(L,o){const w=o.w||112,c=o.color||WALNUT,h=w/2;
  // the front swells a little over each door
  const p=smooth([[-h,-22],[0,-22],[h,-22],[h,10],[h-5,18],[h*.5,22],[4,18],[-4,18],[-h*.5,22],[-h+5,18],[-h,10]]);veneer(L,p,-h,-22,w,44,c,228,{drop:17,ink:2.6});ink(L,box(-h+5,-17,w-10,28,3),4.4,rgb(tint(c,1.2)),mat(240,120));ink(L,box(-h+7.4,-14.6,w-14.8,23.2,2),1.2,'#1c0c08b0');for(const s of[-1,1]){inlay(L,diamond(s*h*.46,-3,h*.5,15),1.4);disc(L,s*7,19,2.7,BRASS,244,{shine:190,drop:2,ink:1.2})}ink(L,line([0,11],[0,18]),1.8,INK,mat(200))},
 royal(L,o){const w=o.w||112,c=o.color||DARK,h=w/2,p=smooth([[-h,-22],[0,-22],[h,-22],[h,14],[h-9,20],[h*.55,17],[h*.2,23],[0,24],[-h*.2,23],[-h*.55,17],[-h+9,20],[-h,14]]);veneer(L,p,-h,-22,w,44,c,228,{drop:18,ink:2.6});
  for(const s of[-1,1]){const q=box(s>0?6:-h+8,-14,h-14,25,4);body(L,q,[222,206,176],238,{drop:0,ink:1.4,shine:60});gilt(L,q,2,244);const x=s*(h/2-.5+.5);for(const a of[-.5,.5,2.64,3.64])at(L,x,-1.5,()=>Inked.leaf(L,h*.27,[92,124,84],.3,242),a);disc(L,x,-1.5,3.6,CRIMSON,244,{drop:0,ink:1.1})}
  gilt(L,line([-h+9,-18.5],[h-9,-18.5]),2.2,242);for(const s of[-1,1]){boss(L,s*(h-5),16,4.2);disc(L,s*6,20,2.5,GOLD,246,{shine:190,drop:2,ink:1.1})}crest(L,0,-15,7.5,250)}};
RANKS.cabinet={
 // a board on bricks: jars, a bowl, a heel of bread
 poor(L,o){const w=o.w||86,h=w/2;for(const s of[-1,1])for(const y of[-12,11])block(L,s*(h-9),y,20,15,tint([168,88,66],rr(.88,1.08)),166,{r:1,drop:5});planksOf(L,0,0,w,30,3,190,{drop:9});const things=[()=>Food.jug(L,6.2,[150,112,84],[40,26,22]),()=>Food.bowl(L,7,'empty',{spoon:true}),()=>{disc(L,0,0,5.6,[126,118,112],206);block(L,0,0,8,4,RAGS[0],212,{drop:0,ink:1})},()=>{body(L,smooth([[-8,-4],[0,-6.5],[8,-3],[8,4],[0,6],[-8,4]]),[196,140,80],206,{drop:3,ink:1.4});for(const x of[-3,1,5])ink(L,line([x,-4],[x-1.6,3]),1.1,'#7a4a28')}],n=Math.max(3,Math.round(w/24));for(let i=0;i<n;i++)at(L,-h+13+(w-26)*i/(n-1),rr(-5,5),things[i%4],rr(-.3,.3))},
 wealthy(L,o){const w=o.w||86,c=o.color||WALNUT,h=w/2,p=smooth([[-h,-19],[0,-19],[h,-19],[h,11],[h-7,16],[0,19.5],[-h+7,16],[-h,11]]);veneer(L,p,-h,-19,w,38,c,204,{drop:14,ink:2.4});inlay(L,smooth([[-h+6,-13],[0,-13],[h-6,-13],[h-6,8],[0,13],[-h+6,8]]),1.6);for(const s of[-1,1])disc(L,s*h*.4,16.5,2.3,BRASS,214,{shine:190,drop:2,ink:1.1});
  // a silver tray with a decanter and two glasses, a pile of plates
  const t=new Path2D();t.ellipse(-w*.13,-1,17,10,0,0,TAU);body(L,t,[186,194,208],208,{shine:210,drop:3,ink:1.5});disc(L,-w*.13-6,-2,5.4,[136,40,52],222,{shine:220,drop:3});disc(L,-w*.13-6,-2,2.2,[220,232,236],232,{shine:230,drop:0,ink:.9});for(const[x,y]of[[4,-4],[8,3]]){disc(L,-w*.13+x,y,2.9,[214,228,232],218,{shine:230,drop:2,ink:1})}for(const k of[1,.86])at(L,w*.28,-1,()=>Food.plate(L,9*k,'none',{color:[232,226,208]}))},
 royal(L,o){const w=o.w||86,h=w/2,e=smooth([[-h,-19],[0,-19],[h,-19],[h,8],[h*.72,14],[h*.4,12],[0,20],[-h*.4,12],[-h*.72,14],[-h,8]]),p=smooth([[-h+3,-17],[0,-17],[h-3,-17],[h-3,6],[h*.7,11],[h*.38,9],[0,16.5],[-h*.38,9],[-h*.7,11],[-h+3,6]]);body(L,e,DARK,190,{drop:14,ink:2.2});marbleTop(L,p,-h,-19,w,38,206);gilt(L,p,2.4,218);
  vase(L,0,-3,9.5,[58,84,140]);for(const s of[-1,1]){disc(L,s*h*.6,-4,6.4,GOLD,216,{shine:190,drop:4});disc(L,s*h*.6,-4,3.7,s<0?[150,40,52]:[196,140,62],208,{drop:0,ink:1})}for(const s of[-1,1])boss(L,s*(h-5),9,3.4)}};
RANKS.bookcase={
 poor(L,o){const w=o.w||164,h=w/2;block(L,0,0,w,44,[44,34,32],140,{r:1,drop:15});for(const s of[-1,1]){shelfOf(L,-h+9,-h*.08,s>0?20:-20,s,BOOKS,.62);shelfOf(L,h*.1,h-10,s>0?20:-20,s,BOOKS,.42)}
  // what is not books: scrolls and a box
  for(const[x,y]of[[h*.52,-13],[h*.62,-11],[h*.57,13]])rod(L,[[x-9,y],[x+9,y+rr(-3,3)]],5,PAPER,196);planksOf(L,0,0,w,17,2,232,{drop:5});for(const x of[-h+5,0,h-5])block(L,x,0,9,45,x?tint(GREY,.88):PINE,238,{r:1,drop:3});nails(L,[-h+5,0,h-5].flatMap(x=>[[x,-5],[x,5]]))},
 wealthy(L,o){const w=o.w||164,c=o.color||WALNUT,h=w/2,sets=[[132,48,42],[46,78,108],[62,98,66]];sets.gold=true;block(L,0,0,w,46,[26,14,12],140,{r:3,drop:18});for(const s of[-1,1])shelfOf(L,-h+9,h-9,s*21,s,sets,1);veneer(L,box(-h,-10,w,20,3),-h,-10,w,20,tint(c,1.14),236,{drop:5});inlay(L,box(-h+13,-5.5,w-26,11,3),1.5);for(let i=0;i<Math.round(w/41);i++){const n=Math.round(w/41);inlay(L,diamond(-h+w*(i+.5)/n,0,16,7),1.1)}for(const x of[-h+5,0,h-5])veneer(L,box(x-5,-24,10,48,3),x-5,-24,10,48,c,242,{drop:4,up:true,ink:1.9})},
 royal(L,o){const w=o.w||164,c=o.color||DARK,h=w/2,sets=[[146,36,46],[40,62,116]];sets.gold=true;block(L,0,0,w,46,[22,12,14],140,{r:3,drop:18});for(const s of[-1,1])shelfOf(L,-h+11,h-11,s*21,s,sets,1);veneer(L,box(-h,-11,w,22,3),-h,-11,w,22,c,236,{drop:5});gilt(L,box(-h+4,-7.6,w-8,15.2,2),2,244);for(const x of[-h+6,h-6]){veneer(L,box(x-6,-24,12,48,3),x-6,-24,12,48,tint(c,1.15),242,{drop:4,up:true});for(const y of[-17,17])boss(L,x,y,3.8)}
  // a bust on the middle of the cornice, a crest to either side
  block(L,0,0,24,30,MARBLE,246,{r:2,shine:90});gilt(L,box(-10,-13,20,26,1),1.4,250);body(L,smooth([[-9,4],[-5,-1],[5,-1],[9,4],[6,8],[-6,8]]),tint(MARBLE,.95),250,{shine:80,ink:1.4});disc(L,0,-1.5,5.2,MARBLE,253,{shine:80,drop:3});for(const s of[-1,1])crest(L,s*h*.48,0,5.4,250)}};
RANKS.writingDesk={
 poor(L,o){const w=o.w||144,h=w/2;for(const s of[-1,1]){block(L,s*(h-20),0,32,56,tint(GREY,.84),160,{drop:10});for(const y of[-14,0,14])ink(L,line([s*(h-20)-15,y],[s*(h-20)+15,y]),1.4,'#241612c0')}planksOf(L,0,0,w,56,4,190,{drop:12});sheet(L,-10,3,-.12,30,36);sheet(L,-40,-4,.3);sheet(L,20,-9,.5,18,22);quill(L,42,-8);block(L,-58,12,16,20,BOOKS[5],204,{r:1});disc(L,56,14,4.4,[232,220,186],208,{drop:2,ink:1.2});fill(L,circle(56,14,1.2),'#241612')},
 wealthy(L,o){const w=o.w||144,c=o.color||WALNUT,h=w/2;veneer(L,box(-h,-32,w,64,9),-h,-32,w,64,c,196,{drop:17,ink:2.6});inlay(L,box(-h+6,-26,w-12,52,6),1.6);body(L,box(-h*.56,-21,h*1.12,44,3),o.blotter||[54,92,70],200,{drop:0,shine:26,ink:1.6});ink(L,box(-h*.56+4,-17,h*1.12-8,36,2),1.3,'#dcb868');sheet(L,-5,2,-.05,27,33);sheet(L,22,-3,.16,20,25);quill(L,h*.72,-10,[70,96,140],170);
  for(const[i,k]of[[0,BOOKS[0]],[1,BOOKS[1]],[2,BOOKS[2]]])at(L,-h*.76,-6,()=>block(L,0,0,24-i*2,30-i*3,k,204+i*8,{r:1,drop:4}),i*.34-.4);for(const s of[-1,1])disc(L,s*h*.4,30.5,2.4,BRASS,212,{shine:190,drop:2,ink:1.1});disc(L,h*.74,15,4.6,BRASS,210,{shine:190,drop:3});disc(L,h*.74,15,2.4,[166,44,50],216,{drop:0,ink:.9})},
 royal(L,o){const w=o.w||144,c=o.color||DARK,h=w/2,f=k=>smooth([[-h,-30],[-h*.5,-33],[0,-33],[h*.5,-33],[h,-30],[h,20],[h*.8,31],[h*.45,27],[0,33],[-h*.45,27],[-h*.8,31],[-h,20]].map(([x,y])=>[x*k,y*(k-.05*(k<1))]));
  veneer(L,f(1),-h,-33,w,66,c,196,{drop:18,ink:2.6});gilt(L,f(.94),2.4,212);body(L,box(-h*.5,-20,h,42,4),CRIMSON,202,{drop:0,shine:20,ink:1.5});gilt(L,box(-h*.5+4,-16,h-8,34,3),1.3,206);sheet(L,-2,2,0,28,32,206);disc(L,6,13,3.4,CRIMSON,212,{drop:1,ink:1});for(const e of[-2,2])ink(L,line([6,14],[6+e,20]),1.6,'#8a2030');
  // a golden inkstand, rolled charters with their seals, a coffer
  block(L,h*.7,-14,30,13,GOLD,212,{r:4,shine:190});disc(L,h*.7-8,-14,4,[70,96,150],220,{shine:210,drop:2,ink:1.1});quill(L,h*.7+7,-13,INKPOT);for(const[y,a]of[[-13,.1],[-3,-.12]])at(L,-h*.74,y,()=>{rod(L,[[-15,0],[15,0]],7.4,PAPER,212);rod(L,[[-2,0],[2,0]],7.8,CRIMSON,216)},a);block(L,-h*.74,13,22,14,DARK,212,{r:3});gilt(L,box(-h*.74-8,8,16,10,2),1.3,220);for(const s of[-1,1])boss(L,s*(h-7),19,4)}};
}
