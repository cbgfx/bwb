// Weights are dragged onto the pans. When all of them lie there and the pans hang level, the slab slides away.
const WEIGHTS=[1,2,3,4],HOME=[[150,430],[270,430],[390,430],[510,430]],PAN={l:[200,300],r:[460,300]};
// where a weight lies: at home, or in the ring of places on its pan
const placeOf=i=>{const side=S.on[i];if(!side)return HOME[i];const a=i*TAU/4+.6;return[PAN[side][0]+Math.cos(a)*27,PAN[side][1]+Math.sin(a)*27+anim.tip*(side==='r'?9:-9)]};
return {
 state:()=>({on:[null,null,null,null],solved:false}),
 enter(){Object.assign(anim,{tip:tilt(S.on,WEIGHTS,4),slab:S.solved?1:0,held:null})},
 hits:()=>S.solved?[]:WEIGHTS.map((n,i)=>{const [x,y]=placeOf(i);let at;return{id:'weight'+i,label:'Weight '+n,x,y,r:28,drag:{
  start(){at=[x,y];anim.held={i,x,y}},move(dx,dy){anim.held={i,x:at[0]+dx,y:at[1]+dy}},cancel(){anim.held=null},
  // on the nearest pan within a square and a half, otherwise back where it came from
  end(){const h=anim.held;anim.held=null;const near=Object.entries(PAN).map(([k,p])=>[k,Math.hypot(p[0]-h.x,p[1]-h.y)]).sort((a,b)=>a[1]-b[1])[0];S.on[i]=near[1]<90?near[0]:null;S.solved=balanced(S.on,WEIGHTS);if(S.solved)dmLog('The scale hangs level.');save()}}}}),
 animating:()=>!!anim.held||Math.abs(anim.tip-tilt(S.on,WEIGHTS,4))>.003||slabMoves(),
 update(t,dt){anim.tip=approach(anim.tip,tilt(S.on,WEIGHTS,4),4,dt);slabEases(dt)},
 draw(){slabDraws(330,130);
  // the heavier pan sinks: lower on the table, and darker
  put('pan',...[PAN.l[0],PAN.l[1]-anim.tip*9],{shadow:true,glow:.1-anim.tip*.1});put('pan',PAN.r[0],PAN.r[1]+anim.tip*9,{shadow:true,glow:.1+anim.tip*-.1});put('needle',330,300,{rot:anim.tip*.8});
  WEIGHTS.forEach((n,i)=>{const h=anim.held?.i===i?anim.held:null,[x,y]=h?[h.x,h.y]:placeOf(i);put('weight'+i,x,y,{shadow:true,glow:hoverId==='weight'+i||h?.5:.1})})},
 dm:()=>`<h2>Scales</h2><p>Left ${loadOf(S.on,WEIGHTS,'l')}, right ${loadOf(S.on,WEIGHTS,'r')}. Level with all four: 1 and 4 against 2 and 3.</p>${btn('level','Solve')}`,
 commands:{level(){S.on=['l','r','r','l'];S.solved=true;save()}}
};
