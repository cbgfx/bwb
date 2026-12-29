cottageWalls(L,[[180,180],[1260,180],[1260,840],[180,840]],{closed:true});
cottageWalls(L,[[180,441],[312,441]]);cottageWalls(L,[[408,441],[672,441]]);cottageWalls(L,[[768,441],[1032,441]]);cottageWalls(L,[[1128,441],[1260,441]]);
cottageWalls(L,[[561,400],[561,180]]);cottageWalls(L,[[921,400],[921,180]]);
for(const x of[360,720,1080])paintAssetPart(L,'swingDoor','jamb',x,420,{variant:'braced oak'});
stairRun(L,1180,730,72,8,{tread:22,down:true});
