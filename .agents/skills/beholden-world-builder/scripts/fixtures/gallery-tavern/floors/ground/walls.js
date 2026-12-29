// each run gives the inner face, walked clockwise round its room
cottageWalls(L,[[672,840],[180,840],[180,180],[1260,180],[1260,840],[768,840]]);
cottageWalls(L,[[900,702],[900,660],[1080,660],[1080,840]]);
cottageWalls(L,[[900,840],[900,798]]);
paintAssetPart(L,'swingDoor','jamb',720,861,{variant:'braced oak'});
paintAssetPart(L,'swingDoor','jamb',879,750,{variant:'braced oak',rot:TAU/4});
stairRun(L,1180,730,72,8,{tread:22});
