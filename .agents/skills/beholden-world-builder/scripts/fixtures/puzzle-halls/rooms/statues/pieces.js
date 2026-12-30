// The moving pieces of this room: data is the name of the piece and what it needs (room.json, "sprites")
const [piece,...what]=data;
return {
 slab:slabSprite,
 statue:()=>spriteLayer(150,150,L=>place(L,'statue',0,0,{figure:'warrior'})),
 plate:()=>spriteLayer(100,100,L=>{stone(L,box(-40,-40,80,80,3),-40,-40,80,80,[128,122,116],{ink:3});ink(L,box(-28,-28,56,56,2),2)})
}[piece](...what);
