flagstones(L,box(20,20,1880,1040),{x:0,y:0,w:FW,h:FH});
niche(L,330,130);niche(L,930,130);niche(L,1530,130);niche(L,400,930);
/* the scale: two wells the pans sink into, and the dial between them */
for(const x of [200,460]){fill(L,circle(x,300,62),'#17131a',mat(40));ink(L,circle(x,300,62),4)}
stone(L,circle(330,300,44),286,256,88,88,[120,116,122],{ink:3});{const dial=new Path2D();dial.arc(330,300,34,-2.4,-.74);ink(L,dial,2)}
/* the bed of the pipes, with the spring on the left and the drain on the right */
stone(L,box(132,612,396,216,6),132,612,396,216,[104,100,104],{ink:3});
for(const x of [111,549])stone(L,box(x-21,660,42,48,4),x-21,660,42,48,[88,84,92],{ink:3});
