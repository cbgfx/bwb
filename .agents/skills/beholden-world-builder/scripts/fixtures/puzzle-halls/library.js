/* The rules of the puzzles, apart from every picture: plain functions from the state to an answer. Copy the one you need.
   Squares are 60 units; the rooms are 9 by 7 squares. */

/* WEIGHTS AND SCALES. on: for every weight 'l', 'r' or null. The scale tips by the difference and never further than its stops */
const loadOf=(on,weights,side)=>on.reduce((sum,at,i)=>sum+(at===side?weights[i]:0),0);
const tilt=(on,weights,most)=>clamp((loadOf(on,weights,'r')-loadOf(on,weights,'l'))/most,-1,1);
const balanced=(on,weights)=>on.every(Boolean)&&loadOf(on,weights,'l')===loadOf(on,weights,'r');

/* SEQUENCE. played: what has been struck so far. 'going', 'wrong' or 'done' */
const heard=(played,order)=>played.some((n,i)=>n!==order[i])?'wrong':played.length===order.length?'done':'going';

/* DOUBLING DAMAGE. 1 die, 2, 4, 8 and no more */
const dice=(fails,most=8)=>Math.min(most,2**fails);

/* PLATES AND STATUES. A plate is down while something stands on it. Always asked for, never stored */
const pressed=(plate,things)=>things.some(t=>Math.hypot(t[0]-plate[0],t[1]-plate[1])<40);

/* PIPES. Tiles in rows; every tile has openings (0 up, 1 right, 2 down, 3 left) and is turned by quarter turns.
   Returns the tiles the water reaches from the source, in the order it reaches them */
const OPEN={straight:[1,3],bend:[0,1],cross:[0,1,2,3]},ends=(kind,turn)=>OPEN[kind].map(d=>(d+turn)%4);
function flow(kinds,turns,wide,source,side){
 const wet=[],go=[[source,side]];
 while(go.length){const[i,from]=go.shift(),out=ends(kinds[i],turns[i]);if(wet.includes(i)||!out.includes(from))continue;wet.push(i);
  for(const d of out){const x=i%wide+[0,1,0,-1][d],y=Math.floor(i/wide)+[-1,0,1,0][d],n=y*wide+x;if(x>=0&&x<wide&&y>=0&&n<kinds.length)go.push([n,(d+2)%4])}}
 return wet;
}

/* ---- the prize every puzzle opens: a niche in the floor, painted into the map, and the slab that slides off it ---- */
function niche(L,x,y){stone(L,box(x-46,y-34,92,68,4),x-46,y-34,92,68,[96,92,96],{ink:3});fill(L,box(x-38,y-26,76,52,2),'#141018',mat(40));place(L,'treasurePile',x,y,{scale:.42})}
const slabSprite=()=>spriteLayer(110,84,L=>{stone(L,box(-48,-35,96,70,4),-48,-35,96,70,[140,134,126],{ink:3});bronze(L,line([-30,0],[30,0]),5,220)});
/* the slab eases open once the puzzle is solved. Use all three in the room */
const slabMoves=()=>Math.abs((anim.slab??0)-(S.solved?1:0))>.003;
const slabEases=dt=>{anim.slab=approach(anim.slab??0,S.solved?1:0,2.4,dt)};
const slabDraws=(x,y)=>put('slab',x+(anim.slab||0)*92,y,{shadow:true});
