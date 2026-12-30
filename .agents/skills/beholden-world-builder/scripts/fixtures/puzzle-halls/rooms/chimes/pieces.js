// The moving pieces of this room: data is the name of the piece and what it needs (room.json, "sprites")
const [piece,...what]=data;
return {
 slab:slabSprite,
 bowl:()=>spriteLayer(100,100,L=>place(L,'singingBowl',0,0))
}[piece](...what);
