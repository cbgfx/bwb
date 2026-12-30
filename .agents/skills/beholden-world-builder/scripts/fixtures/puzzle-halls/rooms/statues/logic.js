// Statues are pushed onto the plates. A plate is down because something stands on it: that is asked, never stored.
const PLATES=[[1380,270],[1530,270],[1680,270]],HOME=[[1350,420],[1530,430],[1710,420]],EDGE=[1308,212,1752,452];
const down=()=>PLATES.map(p=>pressed(p,S.at));
return {
 state:()=>({at:HOME.map(p=>[...p]),solved:false}),
 enter(){Object.assign(anim,{sunk:down().map(Number),slab:S.solved?1:0,held:null})},
 hits:()=>S.solved?[]:S.at.map(([x,y],i)=>({id:'statue'+i,label:'Statue '+(i+1),x,y,r:46,drag:{
  start(){anim.held={i,x,y}},cancel(){anim.held=null},
  // it stays in the room, and no two stand in each other
  move(dx,dy){const X=clamp(x+dx,EDGE[0],EDGE[2]),Y=clamp(y+dy,EDGE[1],EDGE[3]);if(S.at.every((p,k)=>k===i||Math.hypot(p[0]-X,p[1]-Y)>100))anim.held={i,x:X,y:Y}},
  end(){const h=anim.held;anim.held=null;const near=PLATES.find(p=>Math.hypot(p[0]-h.x,p[1]-h.y)<40);S.at[i]=near?[...near]:[Math.round(h.x),Math.round(h.y)];if(down().every(Boolean)){S.solved=true;shake();dmLog('All three plates are down.')}save()}}})),
 animating:()=>!!anim.held||down().some((v,i)=>Math.abs(anim.sunk[i]-v)>.003)||slabMoves(),
 update(t,dt){anim.sunk=anim.sunk.map((v,i)=>approach(v,down()[i]?1:0,6,dt));slabEases(dt)},
 lights(){PLATES.forEach(([x,y],i)=>{if(anim.sunk[i]>.003)light(x,y,50,170,[.5,.85,1],1.3*anim.sunk[i])})},
 draw(){slabDraws(1530,130);PLATES.forEach(([x,y],i)=>put('plate',x,y,{shadow:anim.sunk[i]<.5,glow:.12-anim.sunk[i]*.1}));S.at.forEach((p,i)=>{const h=anim.held?.i===i?anim.held:null;put('statue',h?h.x:p[0],h?h.y:p[1],{shadow:true,glow:hoverId==='statue'+i||h?.4:.1})})},
 dm:()=>`<h2>Statues</h2><p>${down().filter(Boolean).length} of 3 plates are down.</p>${btn('push','Solve')}`,
 commands:{push(){S.at=PLATES.map(p=>[...p]);S.solved=true;save()}}
};
