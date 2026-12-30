// Bowls struck in the right order. A wrong one hurts, costs the order so far, and the next mistake hurts twice as much.
const ORDER=[2,0,3,1],BOWLS=[[760,330],[873,290],[987,290],[1100,330]],COLOURS=[[1,.5,.4],[.5,.9,.6],[.5,.7,1],[1,.85,.4]];
return {
 state:()=>({played:[],fails:0,solved:false}),
 enter(){Object.assign(anim,{ring:[0,0,0,0],flash:0,slab:S.solved?1:0})},
 hits:()=>S.solved?[]:BOWLS.map(([x,y],i)=>({id:'bowl'+i,label:'Bowl '+(i+1),x,y,r:44,click(){
  S.played.push(i);anim.ring[i]=1;const now=heard(S.played,ORDER);
  if(now==='wrong'){dmLog(`Wrong note: ${dice(S.fails)}d6 thunder to everyone in the room. The next mistake: ${dice(S.fails+1)}d6.`);S.fails++;S.played=[];anim.flash=1;shake()}
  if(now==='done'){S.solved=true;dmLog('The chimes ring together.')}save()}})),
 animating:()=>anim.flash>.003||anim.ring.some(v=>v>.003)||slabMoves(),
 update(t,dt){anim.flash=approach(anim.flash,0,3,dt);anim.ring=anim.ring.map(v=>approach(v,0,2,dt));slabEases(dt)},
 // every right note stays lit, so that the table sees how far it got
 lights(){BOWLS.forEach(([x,y],i)=>{const on=Math.max(anim.ring[i],S.solved||S.played.includes(i)?.7:0);if(on>.003)light(x,y,60,190,COLOURS[i],1.5*on)});if(anim.flash>.003)light(930,300,120,520,[1,.3,.25],2.4*anim.flash)},
 draw(){slabDraws(930,130);BOWLS.forEach(([x,y],i)=>put('bowl',x,y,{shadow:true,glow:hoverId==='bowl'+i?.5:.1+anim.ring[i]*.6}))},
 dm:()=>`<h2>Chimes</h2><p>Order: third, first, fourth, second. So far ${S.played.length} right, ${S.fails} mistakes. The next mistake deals ${dice(S.fails)}d6 thunder.</p>${btn('ring','Solve')}${btn('calm','Forget the mistakes')}`,
 commands:{ring(){S.played=[];S.solved=true;save()},calm(){S.fails=0;save()}}
};
