// A click turns a tile by a quarter. The water runs from the spring as far as the tiles join; only that is stored in S: the turns.
const TILES=['bend','bend','straight','straight','bend','bend','cross','bend'],SOLVED=[2,1,0,0,0,3,0,0],WIDE=4,SPRING=0,DRAIN=3,at=i=>[186+(i%WIDE)*96,672+Math.floor(i/WIDE)*96];
const wet=()=>flow(TILES,S.turns,WIDE,SPRING,3),done=()=>{const w=wet();return w.includes(DRAIN)&&ends(TILES[DRAIN],S.turns[DRAIN]).includes(1)};
return {
 state:()=>({turns:[0,0,1,1,2,1,0,1],solved:false}),
 enter(){Object.assign(anim,{rot:[...S.turns],slab:S.solved?1:0})},
 hits:()=>S.solved?[]:TILES.map((k,i)=>({id:'pipe'+i,label:'Pipe',x:at(i)[0],y:at(i)[1],r:42,click(){S.turns[i]++;if(done()){S.solved=true;dmLog('The water reaches the drain.')}save()}})),
 animating:()=>S.turns.some((v,i)=>Math.abs(anim.rot[i]-v)>.003)||slabMoves(),
 update(t,dt){anim.rot=anim.rot.map((v,i)=>approach(v,S.turns[i],9,dt));slabEases(dt)},
 draw(){slabDraws(400,930);const w=wet();TILES.forEach((k,i)=>put(k+(w.includes(i)&&Math.abs(anim.rot[i]-S.turns[i])<.05?'Wet':''),...at(i),{rot:anim.rot[i]*TAU/4,glow:hoverId==='pipe'+i?.35:.1}))},
 dm:()=>`<h2>Pipes</h2><p>The water reaches ${wet().length} tiles. It enters on the left of the upper row and has to leave on its right.</p>${btn('open','Solve')}`,
 commands:{open(){S.turns=[...SOLVED];S.solved=true;save()}}
};
