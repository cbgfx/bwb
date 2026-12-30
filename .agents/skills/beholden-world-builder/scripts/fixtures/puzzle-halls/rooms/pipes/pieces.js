// The moving pieces of this room: data is the name of the piece and what it needs (room.json, "sprites")
const [piece,...what]=data;
return {
 slab:slabSprite,
 // a stone tile with a groove to each of its openings, dry or with water in it
 tile:(kind,on)=>spriteLayer(100,100,L=>{stone(L,box(-44,-44,88,88,4),-44,-44,88,88,[132,126,120],{ink:3});for(const d of OPEN[kind]){const p=line([0,0],[[0,-44],[44,0],[0,44],[-44,0]][d]);ink(L,p,26,INK);ink(L,p,19,on?'#2f7fb0':'#2c2830',mat(on?120:60,on?220:20));if(on)ink(L,p,5,'#8fd4ee90',mat(130,220))}})
}[piece](...what);
