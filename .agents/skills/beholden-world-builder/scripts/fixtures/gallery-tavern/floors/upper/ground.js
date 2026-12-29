// boards only where people walk: between the railings the common room lies open
const boards={x:180,y:180,w:1080,h:660,tone:[[124,86,56],[114,78,50],[132,92,60]]};
for(const b of[[180,180,1080,380],[180,560,120,280],[1080,560,180,280]])planks(L,box(...b),boards);
for(const[x,y,w,r]of[[495,560,400,0],[885,560,400,0],[300,700,280,TAU/4],[1080,700,280,TAU/4]])place(L,'balustrade',x,y,{w,rot:r,tone:'oak'});
