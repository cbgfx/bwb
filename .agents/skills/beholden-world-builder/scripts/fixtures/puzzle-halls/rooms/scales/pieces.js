// The moving pieces of this room: data is the name of the piece and what it needs (room.json, "sprites")
const [piece,...what]=data;
return {
 slab:slabSprite,
 pan:()=>spriteLayer(130,130,L=>{fill(L,circle(0,0,54),rgb([150,112,62]),mat(190,150));ink(L,circle(0,0,54),4);ink(L,circle(0,0,44),2)}),
 needle:()=>spriteLayer(80,80,L=>{bronze(L,line([0,8],[0,-30]),6,235);fill(L,circle(0,8,7),rgb([190,150,80]),mat(230,200))}),
 // the heavier the larger, with a pip for every pound
 weight:n=>spriteLayer(64,64,L=>{const r=13+n*2.4;stone(L,box(-r,-r,2*r,2*r,4),-r,-r,2*r,2*r,[150,146,150],{ink:2.6,top:200});for(let k=0;k<n;k++)fill(L,circle((k-(n-1)/2)*8,0,2.8),'#2a1c14',mat(150))})
}[piece](...what);
