// The checks that keep a careless author from delivering a bad map: check-layout.mjs, street(), look.mjs, and lamps the DM switches one by one.
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {findLayout,checkLayout} from './check-layout.mjs';import {readAdventure} from './adventure.mjs';import {captureBuild} from './build.mjs';import {checkLooked,lookSheets,mustLook,writeLooked,lookPrints,keepLooks,offer,hasPrints} from './look.mjs';import {plantWood} from './woods.mjs';import {bake} from './bake.mjs';import {launch} from './browser.mjs';import {buildRuntime} from './runtime.mjs';import {testArtifacts} from './test-artifacts.mjs';
const out=testArtifacts('layout');let n=0;const ok=(name,v,info='')=>{n++;assert.ok(v,name+(info?': '+(typeof info==='string'?info:JSON.stringify(info)):''));console.log('PASS  '+name)};
/* a one-room map from its art and its room.json */
let count=0;const put=(f,v)=>{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,typeof v==='string'?v:JSON.stringify(v,null,1))};
function map({ground='',walls='',room={},library=''},id='m'+ ++count){const d=path.join(out,id);
 put(path.join(d,'adventure.json'),{id,title:'Test '+id,floors:[{id:'ground',name:'Ground',size:[1920,1080],sky:{},art:[{id:'ground',file:'ground.js',pass:'terrain',bounds:[0,0,1920,1080]},{id:'walls',file:'walls.js',pass:'architecture',bounds:[0,0,1920,1080]}]}],rooms:[{id:'yard',floor:'ground'}]});
 put(path.join(d,'artwork.json'),['hippedRoof','marketStall','swingDoor','sack','roundTable','wallTorch','weaponRack','brazier','noticeBoard','oilLamp','window','elvenWindow','doubleBed','bookcase','bench','hedge','townFountain','rock','silkCanopy','towerWall','curvedShelf','stirringCauldron','timberWalls','cauldronBase','longTable','chair','stool','elvenTable','teaTable','privySeat','washstand','snowdrift','snowPath','dirtPath','greatWalls','cliffLine']);put(path.join(d,'library.js'),library||'const NOTHING=0;\n');put(path.join(d,'floors/ground/ground.js'),ground||';');put(path.join(d,'floors/ground/walls.js'),walls||';');
 put(path.join(d,'rooms/yard/room.json'),{name:'Yard',area:[0,0,1920,1080],revealed:true,...room});return d}
const has=(d,re)=>{const l=findLayout(d);return l.some(s=>re.test(s))||l},obj=(id,asset,x,y,o={})=>({id,name:id,asset,x,y,...o}),door=obj('gateDoor','swingDoor',900,500,{kind:'door'});
const roofs=(l,road="dirtPath(L,[[-50,600],[1970,600]],{w:120});")=>({ground:road,walls:l.map(([x,y,o])=>`place(L,'hippedRoof',${x},${y},{w:340,h:250${o||''}});`).join('\n')}),row=[[200,390],[580,390],[960,390],[1340,390]];
/* ---- houses */
ok('a tidy row along a road is accepted',!findLayout(map(roofs(row))).length,findLayout(map(roofs(row))));
ok('a house turned away from its street is named',has(map(roofs([...row.slice(1),[200,300,',rot:.6']])),/turned 34 degrees away from its street/)===true);
ok('two houses on the same ground are named',has(map(roofs([...row,[1440,380]])),/overlap/)===true);
ok('a house on the road is named',has(map(roofs([...row,[1720,560]])),/stands on the dirtPath/)===true);
ok('houses without any street are named',has(map(roofs(row,'')),/4 houses and no street/)===true);
ok('a house nobody could reach is named',has(map(roofs([...row,[1600,950]],'dirtPath(L,[[-50,200],[1970,200]],{w:120});')),/nobody could reach it|nearest street/)===true);
ok('a town paved from edge to edge is named',has(map(roofs(row,"flagstones(L,box(0,0,1920,1080),{x:0,y:0,w:1920,h:1080});dirtPath(L,[[-50,600],[1970,600]],{w:120});")),/paving covers 100%/)===true);
const stray=map({ground:'dirtPath(L,[[-50,600],[1970,600]],{w:120});',walls:"place(L,'hippedRoof',300,400,{w:220,h:150},0.04);"});
ok('an angle outside the options is named with the right form',has(stray,/\{rot:0\.04\}/)===true);
await assert.rejects(bake(stray,path.join(out,'stray.bwb'),{}),/\{rot:0\.04\}/);ok('and it stops the build',true);
const T="const TOWN=[{pts:[[-60,560],[600,520],[1200,580],[1980,520]],w:130},{pts:[[900,560],[930,300],[880,-60]],w:90}],PLAN={seed:5,keep:[[1300,700,300,200]]};\n";
for(const seed of[1,2,3,4,5]){const d=map({library:T.replace('seed:5','seed:'+seed),ground:'street(L,TOWN,PLAN);',walls:'streetHouses(L,TOWN,PLAN);'}),l=findLayout(d);ok(`street() lays out town ${seed} without one fault`,!l.length,l)}
/* ---- woods and snow, and what an agent once got wrong there */
{const pine=(x,y)=>({asset:'tree',x,y,options:{kind:'pine',r:70}}),ROAD="dirtPath(L,[[-60,560],[900,500],[1980,600]],{w:120",snow=d=>{const j=path.join(d,'adventure.json'),a=JSON.parse(fs.readFileSync(j,'utf8'));a.floors[0].sky={weather:'snow'};put(j,a);return d};
 ok('a sack in the top of a pine is named',has(map({room:{placements:[pine(620,760)],objects:[obj('Sack','sack',605,715)]}}),/Sack \(605, 715\) lies in the crown of tree/)===true);
 ok('one beside it is not',!findLayout(map({room:{placements:[pine(620,760)],objects:[obj('Sack','sack',720,760)]}})).length);
 const torch=y=>map({room:{objects:[obj('Table','longTable',400,y)],placements:[{asset:'wallTorch',x:400,y:300}],lamps:[{x:400,y:320,flame:true}]}});
 ok('a torch over a table is named',has(torch(330),/wallTorch \(400, 300\) burns right over Table/)===true);ok('one with room before it is not',!findLayout(torch(420)).length,findLayout(torch(420)));
 const grey=",tone:[[86,82,78],[78,74,70],[96,92,88]]});";ok('a grey road under snow is named',has(snow(map({ground:ROAD+grey})),/dirtPath at \(-60, 560\) disappears under the snow/)===true);
 ok('an earthen one is not, nor a grey one without snow',!findLayout(snow(map({ground:ROAD+'});'}))).length&&!findLayout(map({ground:ROAD+grey})).length);
 const thin=map({ground:ROAD+'});',room:{placements:[[200,200],[900,200],[1700,200],[300,900],[1000,900],[1600,950]].map(p=>pine(...p))}}),notes=d=>checkLayout(d).notes;
 ok('six trees are no wood: a note, not a fault',notes(thin).length===1&&/6 trees, and only \d+% of the open ground/.test(notes(thin)[0])&&!checkLayout(thin).wrong.length,checkLayout(thin));
 const wood=map({ground:ROAD+'});',room:{objects:[obj('Sack','sack',900,800)]}}),k=plantWood(wood,'yard'),r=()=>JSON.parse(fs.readFileSync(path.join(wood,'rooms/yard/room.json'),'utf8')),first=JSON.stringify(r());
 ok('woods.mjs fills the map to its edges without one fault or note',k>35&&!findLayout(wood).length&&!notes(wood).length,[k,checkLayout(wood)]);
 ok('run again it plants the same wood, not a second one',plantWood(wood,'yard')===k&&JSON.stringify(r())===first);
 plantWood(wood,'yard',{clear:[[300,250,250]]});ok('a clearing stays clear',r().placements.length<k&&r().placements.every(p=>Math.hypot(p.x-300,p.y-250)>=250))}
/* ---- the face of a cliff: high ground on the left of the line, 140 of broken rock on its right */
{const cliff=fade=>`cliffLine(L,[[900,0],[900,400],[900,1080]],{h:140,columns:true${fade?',fade:['+fade+']':''}});`,sack=(x,y=500)=>({objects:[obj('Sack','sack',x,y)]}),on=/Sack .* stands on the face of a cliff/;
 ok('a sack on the face of a cliff is named',has(map({walls:cliff(),room:sack(830)}),on)===true);
 ok('a sack above or below the cliff is not',has(map({walls:cliff(),room:sack(960)}),on)!==true&&has(map({walls:cliff(),room:sack(700)}),on)!==true);
 const road="dirtRoads(L,[{pts:[[-60,950],[1980,950]],w:84}]);";ok('a road over a cliff is named',has(map({ground:road,walls:cliff()}),/dirtPath runs over the face of a cliff/)===true);
 ok('a road past the end of a cliff is not',has(map({ground:road,walls:cliff().replace('[900,1080]','[900,700]').replace('}',',fade:[0,190]}')}),/face of a cliff/)!==true)}
/* ---- doors, stairs, roads, walls, furniture */
ok('a piece before a door is named',has(map({room:{objects:[door,obj('Load','sack',905,545)]}}),/Load .* in the way of gateDoor/)===true);
{/* a corridor (y 480 to 600) with rooms above and below it, and one room that opens to the yard */
 const doors=(l,extra={})=>{const d=map({room:{area:[0,480,1920,120],name:'Corridor',objects:l.map(([x,y,rot,swing,more],i)=>obj('door'+i,'swingDoor',x,y,{kind:'door',rot,swing,...more}))}}),j=path.join(d,'adventure.json'),a=JSON.parse(fs.readFileSync(j,'utf8'));
  for(const[id,area]of Object.entries({north1:[0,200,600,270],north2:[620,200,600,270],south1:[0,610,600,270],south2:[620,610,600,270],...extra})){a.rooms.push({id,floor:'ground'});put(path.join(d,'rooms',id,'room.json'),{name:id,area})}a.floors[0].sky={indoors:[[0,200,1920,680]]};put(j,a);return findLayout(d).filter(s=>/All doors open the same way/.test(s))},P=Math.PI;
 const all=[[300,475,0,1],[900,475,0,1],[300,605,0,-1],[900,605,0,-1]],but=(i,v)=>all.map((r,k)=>k===i?v:r);
 ok('rooms on both sides of a corridor all open out',!doors(all).length,doors(all));ok('or all open in',!doors(all.map(([x,y,r,s])=>[x,y,r,-s])).length);
 const odd=doors(but(3,[900,605,0,1]));ok('one door that opens the other way is named, with the cure',odd.length===1&&/door3 \(900, 605\) opens into its room.*"swing":-1$/.test(odd[0]),odd);
 ok('a hinge at the other end changes nothing',!doors(but(3,[900,605,P,1])).length);
 ok('an outer door opens out into the open',!doors([...all,[300,200,0,-1]]).length&&doors([...all,[300,200,0,1]]).length===1);
 ok('double doors are not judged',!doors([...all,[1500,475,0,-1,{pair:'door5'}],[1558,475,P,1,{pair:'door4'}]],{north3:[1240,200,600,270]}).length)}
ok('a size a piece cannot take is named',has(map({room:{placements:[{asset:'townFountain',x:900,y:500,options:{r:9000}}]}}),/townFountain cannot take r: 9000, so it is drawn as/)===true);
ok('a ground painter among the furniture is named',has(map({room:{objects:[obj('bed','gardenBed',900,500)]}}),/bed \(900, 500\) cannot stand in room.json/)===true);
ok('and so is a thing made of parts',has(map({room:{objects:[obj('well','drawWell',900,500)]}}),/made of parts: give one entry with "part":"ring" and one for each of beam/)===true);
ok('a stair at a door is named',has(map({walls:'stairRun(L,860,650,80,5);',room:{objects:[door]}}),/begin right at gateDoor/)===true);
{const tower="towerWall(L,960,540,330,{doors:[90]});",shelf=(a,r=309)=>obj('Shelf'+Math.round(a*100),'curvedShelf',960+Math.cos(a)*r,540+Math.sin(a)*r,{rot:a>Math.PI/2?a-Math.PI*1.5:a+Math.PI/2,options:{wall:330,l:180}});
 const good=findLayout(map({walls:tower,room:{objects:[shelf(-.8),shelf(0),shelf(3)]}}));ok('bent shelves along a round wall are accepted',!good.length,good);
 ok('a piece in a round wall is named',has(map({walls:tower,room:{objects:[obj('Crate','sack',1311,540)]}}),/Crate/)===true);
 const lit=a=>obj('Glass','window',1290,540,{rot:Math.PI/2}),by=a=>findLayout(map({walls:tower,room:{objects:[lit(),shelf(a)]}})).filter(l=>/across a window/.test(l));
 ok('a bent shelf across a window is named, one beside it is not',by(0).length===1&&!by(.6).length,[by(0),by(.6)])}
{const panel=rot=>({id:'panel',name:'Panel',kind:'secretDoor',x:900,y:500,rot}),W="walls(L,[[[500,521],[852,521]],[[948,521],[1300,521]]],{});";
 const good=findLayout(map({walls:W,room:{objects:[panel(0)]}}));ok('a panel laid like its wall is accepted',!good.length,good);
 ok('a panel laid the other way round is named',has(map({walls:W,room:{objects:[panel(Math.PI)]}}),/Panel shows: its stones lie the other way round/)===true);
 ok('a wall whose stones change sides by a panel is named',has(map({walls:"walls(L,[[[500,521],[852,521]],[[1300,479],[948,479]]],{});",room:{objects:[panel(0)]}}),/Panel shows: the stones of the wall change sides/)===true)}
ok('a rack at the foot of a stair is named, also when a script paints the stair',has(map({walls:'stairs(L,600,400,64,5);',room:{objects:[obj('Rack','weaponRack',632,470)]}}),/Rack .* blocks the foot of the stairs/)===true);
ok('a stall that a script paints on a road is named',has(map({ground:"dirtPath(L,[[-50,600],[1970,600]],{w:120});place(L,'marketStall',800,600,{rot:.2});"}),/marketStall .* blocks the dirtPath/)===true);
{const pair=o=>map({room:{objects:[obj('Bench','privySeat',900,500,o?{options:o}:{}),obj('Basin','washstand',853,528,{rot:-Math.PI/2})]}});
 ok('a bench for two is measured as a bench for two',has(pair({seats:2}),/Bench .* and Basin .* stand in each other/)===true&&!findLayout(pair()).some(l=>/stand in each other/.test(l)))}
{const house="greatWalls(L,[[[300,300],[1500,300],[1500,700],[300,700],[300,548]],[[300,452],[300,300]],[[900,300],[900,352]],[[900,448],[900,700]]]);",inner=x=>map({walls:house,room:{objects:[obj('Front','swingDoor',300,500,{kind:'door',rot:Math.PI/2}),obj('Study','swingDoor',900,400,{kind:'door',rot:Math.PI/2}),obj('Case','bookcase',x,420,{rot:Math.PI/2,options:{w:200}}),obj('Rack','bookcase',x,600,{rot:Math.PI/2,options:{w:200}})]}});
 ok('furniture that parts the doors of a house is named',has(inner(600),/nobody can walk to .*: (Case|Rack) .* fills the way/)===true);
 const free=map({walls:house,room:{objects:[obj('Front','swingDoor',300,500,{kind:'door',rot:Math.PI/2}),obj('Study','swingDoor',900,400,{kind:'door',rot:Math.PI/2}),obj('Case','bookcase',600,420,{rot:Math.PI/2,options:{w:200}})]}});ok('a shelf one can walk round is not',!findLayout(free).some(s=>/nobody can walk/.test(s)),findLayout(free))}
{const by=(x,o={})=>map({room:{objects:[obj('Board','longTable',900,500,o),obj('Seat','chair',x,430,{})]}});ok('a chair away from its table is named',has(by(1040),/a chair does not reach Board/)===true);
 const set=o=>readAdventure(map({room:{objects:[obj('Board',o.asset||'longTable',900,500,{rot:1.2,...o})]}})).logic[0].room.objects;
 for(const o of[{seats:2},{seats:8},{seats:7},{seats:{n:12,ends:2,asset:'stool'}},{asset:'roundTable',seats:4},{asset:'roundTable',seats:9},{asset:'elvenTable',seats:8},{asset:'teaTable',seats:2}]){const l=set(o),n=o.seats.n||o.seats,m=map({room:{objects:[obj('Board',o.asset||'longTable',900,500,{rot:1.2,...o})]}});ok(`${o.asset||'longTable'} with ${n} seats has them all at its edge`,l.length===n+1&&!findLayout(m).filter(s=>!/alone in the open/.test(s)).length,findLayout(m))}
 ok('chairs are of the quality of their table, unless told',set({options:{quality:'royal'},seats:2})[1].options.quality==='royal'&&set({options:{quality:'royal'},seats:{n:2,quality:'poor'}})[1].options.quality==='poor'&&!set({seats:2})[1].options&&!set({options:{quality:'poor'},seats:{n:2,asset:'stool'}})[1].options);
 ok('a table grows with its seats',set({seats:8})[0].options.w===240&&set({seats:2})[0].options.w===180&&set({asset:'roundTable',seats:9})[0].options.r>60);
 for(const[o,re]of[[{asset:'teaTable',seats:8},/takes 2 seats at most/],[{asset:'elvenTable',seats:14},/ends at 300/],[{asset:'sack',seats:2},/belong to a table/],[{seats:0},/whole number/]])assert.throws(()=>set(o),re);ok('seats that cannot be are refused',true)}
ok('painted snow is named',has(map({room:{placements:[{asset:'snowdrift',x:500,y:500}]}}),/is painted snow/)===true&&has(map({ground:'snowPath(L,[[-50,600],[1970,600]],{w:120});'}),/Use dirtPath/)===true);
ok('a table stuck in a wall is named',has(map({walls:'walls(L,[[[200,300],[900,300]]]);',room:{objects:[obj('Table','roundTable',500,310)]}}),/Table .* stuck in a wall/)===true);
ok('two pieces in each other are named',has(map({room:{objects:[obj('One','roundTable',500,500),obj('Two','roundTable',530,520)]}}),/One .* and Two .* stand in each other/)===true);
ok('a misspelt option is named',has(map({walls:"place(L,'hippedRoof',500,500,{colour:'red'});"}),/no option "colour"/)===true);
/* ---- doors need only their place */
{const f=readAdventure(map({room:{objects:[{id:'d',name:'Door',kind:'door',x:600,y:400,rot:Math.PI/2},{id:'s',name:'Panel',kind:'secretDoor',wall:'timber',x:300,y:400}]}})),[D,P]=f.logic[0].room.objects;
 ok('a door takes hinge, leaf and opening from its place',JSON.stringify([D.asset,D.hinge,D.arm,D.line])===JSON.stringify(['swingDoor',[600,370],30,[[600,352],[600,448]]]),D);
 ok('and a secret door its opening',JSON.stringify([P.asset,P.len,P.line])===JSON.stringify(['walls',96,[[252,400],[348,400]]]),P)}
{const leaf=(id,pair,x)=>({id,name:id,kind:'door',x,y:400,pair}),why=(...o)=>{try{readAdventure(map({room:{objects:o}}));return''}catch(e){return e.message}};
 ok('two leaves that name each other are accepted',why(leaf('a','b',600),leaf('b','a',660))==='');
 ok('a leaf whose pair does not name it back is refused',/pair names/.test(why(leaf('a','b',600),leaf('b',undefined,660))))}
/* ---- windows and seats */
ok('a bookcase across a window is named',has(map({room:{placements:[{asset:'window',x:500,y:300}],objects:[obj('Books','bookcase',500,345)]}}),/Books .* stands across a window/)===true);
ok('a bed with its head under a window is accepted',!findLayout(map({room:{placements:[{asset:'window',x:500,y:300}],objects:[obj('Bed','doubleBed',500,390)]}})).some(s=>/across a window/.test(s)));
ok('a bed at an elven window is named, which looks like a door',has(map({room:{placements:[{asset:'elvenWindow',x:500,y:300}],objects:[obj('Bed','doubleBed',500,390)]}}),/Bed .* looks like a door/)===true);
ok('a bench alone in the grass is named',has(map({room:{objects:[obj('Bench','bench',900,800)]}}),/Bench .* stands alone in the open/)===true);
ok('a bench along a path is accepted',!findLayout(map({ground:'dirtPath(L,[[-50,600],[1970,600]],{w:120});',room:{objects:[obj('Bench','bench',900,690)]}})).length);
ok('a hidden panel beside its gap in the wall is named',has(map({walls:'walls(L,[[[200,300],[452,300]],[[548,300],[900,300]]]);',room:{objects:[{id:'panel',name:'Panel',kind:'secretDoor',x:560,y:300}]}}),/[Pp]anel/)===true);
ok('a panel in its gap is accepted',!findLayout(map({walls:'walls(L,[[[200,300],[452,300]],[[548,300],[900,300]]]);',room:{objects:[{id:'panel',name:'Panel',kind:'secretDoor',x:500,y:300}]}})).some(s=>/[Pp]anel/.test(s)));
ok('a chair in the fireplace is named',has(map({room:{assemblies:[{type:'hearth',x:500,y:300,w:150}],objects:[obj('Chair','roundTable',500,350)]}}),/Chair/)===true);
ok('a desk in a bookcase is named',has(map({room:{objects:[obj('Desk','writingDesk',500,500),{...obj('Case','bookcase',504,500),rot:1.5708}]}}),/stand in each other/)===true);
ok('a couch on a hung bed is named',has(map({room:{objects:[obj('Canopy','silkCanopy',500,350),obj('Couch','bench',500,350)]}}),/stand in each other/)===true);
{const T=(id,x,y,rot=0,asset='militaryTent',options={})=>({...obj(id,asset,x,y),rot,options}),n=(l,walls='')=>map({walls,room:{objects:l}}),clean=d=>!findLayout(d).some(l=>/Tent/.test(l));
 ok('two tents with their ropes in each other are named',has(n([T('TentA',500,500,1.5708),T('TentB',550,660,1.5708)]),/TentA .* and TentB .* pitched too close/)===true);
 ok('and two without a way between their pegs',has(n([T('TentA',500,500,1.5708),T('TentB',680,500,1.5708)]),/pitched too close/)===true);
 ok('tents that people can walk round are accepted',clean(n([T('TentA',500,500,1.5708),T('TentB',700,500,1.5708),T('TentC',500,760,1.5708)])));
 ok('two round tents side by side are named, too',has(n([T('TentA',500,500,0,'hideTent',{r:80}),T('TentB',690,500,0,'hideTent',{r:80})]),/pitched too close/)===true);
 ok('a fire in the ropes is named',has(n([T('TentA',500,500),obj('Fire','campfirePit',500,585)]),/Fire .* stands in the ropes of TentA/)===true);
 ok('a crate before the flap is named',has(n([T('TentA',500,500),obj('Load','supplyCrate',635,500)]),/Load .* blocks the way into TentA/)===true);
 ok('a tent against a wall is named',has(n([T('TentA',500,500)],'walls(L,[[[200,590],[900,590]]]);'),/TentA .* right beside it/)===true);
 ok('ropes over a cliff are named',has(n([T('TentA',560,500)],'cliffLine(L,[[500,100],[500,900]],{h:120,columns:true});'),/TentA .* over the edge of a cliff/)===true)}
ok('a bench on a hedge is named',has(map({ground:'dirtPath(L,[[-50,600],[1970,600]],{w:120});',room:{objects:[obj('Hedge','hedge',900,700),obj('Bench','bench',900,690)]}}),/stand in each other/)===true);
{const wall="walls(L,[[[600,200],[600,800]]]);",table=x=>map({walls:wall,room:{objects:[{...obj('Table','longTable',x,500),rot:1.5708,seats:4}]}}),fire=rot=>map({room:{objects:[obj('Fire','grandFireplace',500,300),{...obj('Armchair','armchair',420,420),rot}]}});
 ok('chairs with the wall at their backs are named',has(table(525),/2 chairs at Table .* cannot be pulled out/)===true);ok('with room behind them they are accepted',!findLayout(table(480)).some(l=>/pulled out/.test(l)));
 ok('an easy chair turned away from the fire is named',has(fire(2.6),/Armchair .* degrees away from Fire/)===true);{const facing=m=>readAdventure(m).logic[0].room.objects,at=(x,y,more={faces:'Fire'})=>map({room:{objects:[obj('Fire','grandFireplace',500,300),{...obj('Armchair','armchair',x,y),...more}]}});
  for(const[x,y]of[[400,420],[600,420],[620,300],[500,180]]){const m=at(x,y),c=facing(m).find(o=>o.id==='Armchair'),d=Math.hypot(500-x,300-y);ok(`a seat at ${x},${y} is turned to what it faces`,(-Math.sin(c.rot)*(500-x)+Math.cos(c.rot)*(300-y))/d>.999&&!('faces'in c)&&!findLayout(m).some(l=>/degrees away/.test(l)),c)}
  assert.throws(()=>facing(at(400,420,{faces:'Nothing'})),/no other piece/);assert.throws(()=>facing(at(400,420,{faces:'Fire',rot:1})),/give one/);ok('a seat that faces nothing, or is turned as well, is refused',true)}
 ok('and one that faces it is accepted',!findLayout(fire(-2.55)).some(l=>/degrees away/.test(l)))}
/* ---- trees and bushes keep clear */
ok('a tree in a roof is named',has(map({ground:"place(L,'tree',300,300,{r:70});",walls:"place(L,'hippedRoof',500,300,{w:340,h:250});"}),/tree .* grows into a roof/)===true);
ok('a tree in a large roof is named, too',has(map({ground:"place(L,'tree',300,300,{r:70});",walls:'buildingRoof(L,330,170,400,300,{});'}),/tree .* grows into a roof/)===true);
ok('a bush in a wall is named',has(map({walls:'walls(L,[[[200,300],[900,300]]]);',ground:"place(L,'bush',500,300,{r:30});"}),/bush .* grows into a wall/)===true);
ok('a bush in the river is named',has(map({ground:"liquidGround(L,poly([[800,-20],[1100,-20],[1100,1100],[800,1100]]),{type:'water'});place(L,'bush',800,500,{r:30});"}),/bush .* grows into water/)===true);
/* ---- a stream in a cave, and names the engine uses itself */
{const cave=stream=>map({ground:`liquidGround(L,${JSON.stringify(stream)},{preset:'river'});`,walls:'caveWalls(L,[[[100,200],[900,200],[960,330],[1020,200],[1800,200],[1800,900],[100,900]]]);'}),under=/stream runs under the rock/;
 ok('a stream that grazes a nose of the rock is named',has(cave([[300,280],[1500,280],[1500,330],[300,330]]),under)===true);
 ok('one beside it is not, nor one that rises from the rock',!findLayout(cave([[20,400],[1500,400],[1500,450],[20,450]])).some(s=>under.test(s)));
 ok('nor one that runs close along the rock',!findLayout(cave([[300,196],[1500,196],[1500,240],[300,240]])).some(s=>under.test(s)&&!/\(9[0-9]{2}|\(10/.test(s)));
 ok('nor a pool against the wall',!findLayout(cave([[300,150],[1500,150],[1500,600],[300,600]])).some(s=>under.test(s)))}
{const pool="[[800,300],[1200,300],[1200,700],[800,700]]",stream="[[200,460],[1000,460],[1000,540],[200,540]]",bank=/bank of one water runs through another/;
 ok('a stream with a bank of its own in a pool is named',has(map({ground:`liquidGround(L,${pool},{preset:'river'});liquidGround(L,${stream},{preset:'river'});`}),bank)===true);
 ok('given together they are one water',!findLayout(map({ground:`liquidGround(L,[${pool},${stream}],{preset:'river'});`})).some(s=>bank.test(s)))}
{const why=f=>{try{f();return''}catch(e){return e.message}},t0=Date.now(),lib=why(()=>captureBuild(map({library:'const fine=1;\nconst S=60;'})));
 ok('a name of the engine in library.js is refused with its line',/library\.js, line 2: .*'S'.*engine uses that name/.test(lib),lib);
 const typo=why(()=>readAdventure(map({ground:'const a=1;\nconst a=2;'})));ok('a script that does not parse says its file and line',/ground\.js, line 2: .*'a'/.test(typo),typo);
 ok('and all that takes no browser',Date.now()-t0<5000);const own=map({ground:'const S=60,room=2;fill(L,box(0,0,S*room,S),"#444",mat(90));'});
 await bake(own,path.join(out,'own.bwb'),{quiet:true});ok('artwork may use the name S for itself',true)}
ok('plants on open ground are accepted',!findLayout(map({ground:"liquidGround(L,poly([[800,-20],[1100,-20],[1100,1100],[800,1100]]),{type:'water'});place(L,'bush',740,500,{r:30});place(L,'tree',200,300,{r:70});",walls:"place(L,'hippedRoof',500,300,{w:340,h:250});"})).length);
/* ---- lamps */
ok('a torch without a lamp is named',has(map({walls:"place(L,'wallTorch',400,300,{});"}),/nobody can put out/)===true);
ok('one switch for two torches is named',has(map({room:{mechanisms:[{id:'lights',type:'lights',flame:true,lights:[{x:100,y:100,flame:true},{x:300,y:100,flame:true}]}]}}),/switches 2 flames with one click/)===true);
{const m=(room,walls='')=>map({walls,room});
 ok('a torch that an art script paints beside a lamp is named, because it would keep glowing',has(m({lamps:[{x:400,y:320,flame:true}]},"place(L,'wallTorch',400,300,{});"),/keeps glowing when its light is put out, because an art script/)===true);
 {const f=readAdventure(m({placements:[{asset:'brazier',x:400,y:300}],mechanisms:[{id:'fire',type:'lights',lights:[{x:400,y:300,flame:true}]}]})),L=f.logic[0].room.mechanisms[0].lights[0];ok('the light of a mechanism takes the coals of its brazier along',L.heat&&f.floors[0].parts.some(p=>p.data?.options?.heat==='cold'),L)}
 const good=m({placements:[{asset:'wallTorch',x:400,y:300}],lamps:[{x:400,y:320,flame:true}]});ok('one from room.json with its lamp is accepted',!findLayout(good).length,findLayout(good));
 const lamp={placements:[{asset:'oilLamp',x:500,y:500}],lamps:[{x:500,y:500,flame:.6}],objects:[obj('Table','roundTable',500,500)]};ok('a lamp painted under the table it should stand on is named',has(m(lamp),/oilLamp .* is hidden under Table/)===true);
 const wall="timberWalls(L,[],{outer:[[[200,300],[900,300],[900,700],[200,700],[200,300]]]});";
 ok('a brazier in the thickness of a wall is named',has(m({placements:[{asset:'brazier',x:500,y:755}],lamps:[{x:500,y:755,flame:true}]},wall),/brazier .* into a wall.*open fire stands clear/)===true);
 ok('one that stands clear of it is accepted',!findLayout(m({placements:[{asset:'brazier',x:500,y:772}],lamps:[{x:500,y:772,flame:true}]},wall)).length);
 ok('a stall before a notice board is named',has(m({objects:[obj('Board','noticeBoard',500,742),obj('Stall','marketStall',520,820)]},wall),/Stall .* stands before Board .*nobody can read it/)===true)}
/* ---- water and bridges, and houses as big as houses */
{const R="const RIVER=[[600,-60],[760,-60],[740,500],[790,1140],[600,1140],[560,500]],ROAD=[{pts:[[-60,560],[600,520],[1200,580],[1980,520]],w:130}],O={seed:3,water:RIVER};\n",sea="liquidGround(L,smooth(RIVER),{preset:'river',x:500,y:0,w:340,h:1080});street(L,ROAD,O);";
 ok('a road through a river is named',has(map({library:R,ground:sea}),/runs through water at .* without a bridge/)===true);
 for(const kind of['stone','wood']){const d=map({library:R,ground:sea+`streetBridges(L,ROAD,{...O,bridge:'${kind}'});`,walls:'streetHouses(L,ROAD,O);'});ok(`streetBridges() carries it over in ${kind}, and no house stands in the river`,!findLayout(d).length,findLayout(d))}
 ok('houses smaller than a house are named',has(map(roofs(row.map(([x,y])=>[x,y,',w:250,h:170']))),/too small to live in/)===true)}
/* ---- the floor below stays in sight */
{const make=(below,upper)=>{const d=map({ground:'dirtPath(L,[[-50,600],[1970,600]],{w:120});',walls:"walls(L,[[[200,300],[900,300]]]);place(L,'hippedRoof',1200,400,{});place(L,'hippedRoof',1600,380,{w:340,h:250});",room:{objects:[obj('Stand','weaponRack',500,420)]}}),f=path.join(d,'adventure.json'),j=JSON.parse(fs.readFileSync(f,'utf8'));
  j.floors.push({id:'top',name:'Top',level:1,size:[1920,1080],sky:{},...(below?{below}:{}),art:[{id:'deck',file:'deck.js',pass:'architecture',bounds:[0,0,1920,1080]}]});j.rooms.push({id:'deck',floor:'top'});put(f,j);put(path.join(d,'floors/top/deck.js'),upper);put(path.join(d,'rooms/deck/room.json'),{name:'Deck',area:[1300,700,300,200],revealed:true});return d};
 const deck="planks(L,box(1300,700,300,200),{x:1300,y:700,w:300,h:200});";
 ok('an upper floor that forgets the floor below is named',has(make(null,deck),/^top: the floor below disappears/)===true);
 const good=make('ground',deck);ok('with "below" it is accepted',!findLayout(good).length,findLayout(good));
 ok('painting the ground again over it is named',has(make('ground','meadow(L,box(0,0,1920,1080),{x:0,y:0,w:1920,h:1080});'),/meadow is painted over the floor below/)===true);
 {const t=readAdventure(good).floors[1];ok('the build leaves the floor below to the runtime',!t.parts.some(p=>/^below\//.test(p.id)),t.parts.map(p=>p.id))}
 assert.throws(()=>readAdventure(make('top',deck)),/not below it/);ok('a floor cannot lie below itself',true);
 const b=await bake(good,path.join(out,'below.bwb')),p=await launch(buildRuntime(path.join(out,'below.html')).out+'?test',{shots:out,pkg:b.out});
 try{await p.rest(1200);const walls=()=>p.ev('SIGHT.walls.length'),down=await walls();await p.ev('goTo("deck")');await p.until('scene.id==="top"&&ready',15000);await p.idle();await p.shot('below');
  ok('the walls below block no sight up there',down>0&&await walls()===0,[down,await walls()]);ok('no errors with a floor below',!p.errors.length,p.errors)}finally{await p.close()}}
/* ---- a waterfall falls, and its river runs the way it falls */
{const dir=[[Math.PI/2,-1],[-Math.PI/2,1]],maps=dir.map(([rot],i)=>map({ground:"liquidGround(L,[[-60,500],[1980,500],[1980,680],[-60,680]],{preset:'river'});",walls:`L.a.save();L.a.translate(900,0);place(L,'waterfall',60,590,{w:200,h:200,rot:${rot}});L.a.restore();`},'fall'+i));
 await Promise.all(maps.map(async(d,i)=>{const b=await bake(d,path.join(out,`fall${i}.bwb`)),p=await launch(buildRuntime(path.join(out,`fall${i}.html`)).out+'?test',{shots:out,pkg:b.out});
  try{await p.rest(1500);const f=JSON.parse(await p.ev('JSON.stringify(scene.cfg.falls||null)'));ok('the build says where the waterfall is',f?.length===1&&Math.hypot(f[0][0]-960,f[0][1]-590)<1&&f[0][2]===200,f);
   const c=JSON.parse(await p.ev("JSON.stringify(sceneSprite(scene.rooms[0],'liquid:river').course||null)"));ok('its river runs the way it falls',c&&Math.sign(c[0])===dir[i][1]&&Math.abs(c[1])<8,c);
   ok('the falling water is drawn',await p.ev('!!PX.cascade&&gl.getError()===0'));ok('no errors at the waterfall',!p.errors.length,p.errors)}finally{await p.close()}}))}
/* ---- a tree stands above everything beside it: what the map holds, and spells */
{const d=map({ground:'meadow(L,box(0,0,1920,1080),{x:0,y:0,w:1920,h:1080});',walls:"place(L,'tree',1500,300,{kind:'pine',r:70});",room:{placements:[{asset:'tree',x:500,y:300,options:{kind:'pine',r:70}}],objects:[obj('Own','deadTree',500,800),obj('Load','sack',1000,500),obj('Under','sack',545,300)]}},'crowns');
 const b=await bake(d,path.join(out,'crowns.bwb')),p=await launch(buildRuntime(path.join(out,'crowns.html')).out+'?test',{shots:out,pkg:b.out});
 try{
  await p.rest(1500);const C=JSON.parse(await p.ev('JSON.stringify(scene.cfg.crowns)')),busy=C.cells.filter(c=>c[4]);
  ok('the build knows the painted trees, of the room and of an art script',[[500,300],[1500,300]].every(([x,y])=>C.cells.some(c=>x>=c[0]&&x<c[0]+c[2]&&y>=c[1]&&y<c[1]+c[3]))&&C.cells.length<10,C);
  ok('and where a piece of the map reaches under a crown',busy.length>0&&busy.every(c=>c[0]<960),busy);
  const spot=(x,y)=>p.ev(`(()=>{const raf=requestAnimationFrame;window.requestAnimationFrame=()=>0;try{frame(5000)}finally{window.requestAnimationFrame=raf}const k=gl.canvas.width/(VIEWR[2]-VIEWR[0]),b=new Uint8Array(4*36);gl.readPixels(Math.round((${x}-VIEWR[0])*k)-3,gl.canvas.height-Math.round((${y}-VIEWR[1])*k)-3,6,6,gl.RGBA,gl.UNSIGNED_BYTE,b);let g=0;for(let i=0;i<b.length;i+=4)g+=b[i]+b[i+1]+b[i+2];const f=fx.getImageData(Math.round((${x}-VIEWR[0])*k),Math.round((${y}-VIEWR[1])*k),1,1).data[3];return JSON.stringify([g/36,f])})()`).then(JSON.parse);
  const at=[[500,300],[1500,300],[500,800]],before=await Promise.all(at.map(a=>spot(...a))),open=await spot(500,480);
  await p.ev(`for(const[x,y]of ${JSON.stringify(at)})BWB_SPELLS.cast('s_darkness',{origin:[x,y]},{});0`);await p.until("crownMasks().length>=2",8000);await p.sleep(700);
  const after=await Promise.all(at.map(a=>spot(...a))),dark=await spot(500,420);await p.shot('crowns');
  ok('Darkness covers the ground',dark[0]<open[0]*.4,[open,dark]);
  for(const[i,name]of['a tree of the room','a tree of an art script','a tree that is an object'].entries())ok(name+' stands out of it',after[i][0]>before[i][0]*.8&&after[i][1]===0,[before[i],after[i]]);
  await p.ev(`ENV.object('Own').state().s='wrecked';save();0`);await p.sleep(900);ok('felled, it lies under the spell',(await spot(500,800))[0]<before[2][0]*.5||(await spot(500,800))[1]>200,await spot(500,800));
  ok('no errors among the trees',!p.errors.length&&await p.ev('gl.getError()===0'),p.errors)}finally{await p.close()}}
/* ---- exceptions need a reason, and die with the position */
{const d=map({room:{objects:[door,obj('Load','sack',905,545)]}}),f=findLayout(d)[0],w=v=>put(path.join(d,'layout.json'),v);
 w({accepted:[{finding:f,why:'ok'}]});ok('an exception without a reason does not count',checkLayout(d).wrong.length===2);
 w({accepted:[{finding:f,why:'The barricade the guards built against this very door'}]});ok('an exception with a reason does',!checkLayout(d).wrong.length&&checkLayout(d).accepted.length===1);
 put(path.join(d,'rooms/yard/room.json'),{name:'Yard',area:[0,0,1920,1080],objects:[door,obj('Load','sack',900,550)]});ok('a piece that moved is judged again, and the old exception must go',checkLayout(d).wrong.length===2)}
/* ---- in the runtime: every lamp by itself, and the sheets to look at */
{const d=map({library:T,ground:'street(L,TOWN,PLAN);',walls:'streetHouses(L,TOWN,PLAN);',room:{placements:[{asset:'brazier',x:400,y:1000},{asset:'wallTorch',x:700,y:980}],lamps:[{x:400,y:1000,flame:true},{x:700,y:1000,flame:true},{x:1500,y:900,power:.4}],objects:[['left','right',1100,0,1],['right','left',1158,Math.PI,-1]].map(([id,pair,x,rot,swing])=>({id,name:id,kind:'door',x,y:1030,rot,swing,pair,arm:29,gap:58}))}},'lamps');
 const b=await bake(d,path.join(out,'lamps.bwb')),p=await launch(buildRuntime(path.join(out,'runtime.html')).out+'?test',{shots:out,pkg:b.out});
 try{
  await p.rest(1200);const lit=()=>p.ev('JSON.stringify(room.dmObjects().filter(o=>o.kind==="lamp").map(o=>o.status))'),bright=()=>p.ev('environmentalSample=null,LPa.length');
  ok('each flame is a lamp of its own, the steady light of the room is not',await lit()==='["Lit","Lit"]',await lit());
  await p.tapAt(400,1000);await p.sleep(200);ok('a click puts out that one alone',await lit()==='["Out","Lit"]',await lit());
  await p.reload();await p.rest(800);/* how much of the picture round a lamp glows orange */
  let looks=0;const ember=async(x,y)=>{await p.ev(`(()=>{const fit=Math.min(innerWidth/FW,innerHeight/FH);view.z=innerWidth/75/fit;view.cx=${x};view.cy=${y};viewChanged()})()`);await p.idle();const[u,v,side]=JSON.parse(await p.ev(`JSON.stringify([(${x}-VIEWR[0])/(VIEWR[2]-VIEWR[0]),(${y}-VIEWR[1])/(VIEWR[3]-VIEWR[1]),38/(VIEWR[2]-VIEWR[0])])`)),pic=await p.picture();fs.writeFileSync(path.join(out,'ember-'+(++looks)+'.jpg'),Buffer.from(pic,'base64'));return p.ev(`(async()=>{const m=new Image();m.src='data:image/jpeg;base64,${pic}';await m.decode();const c=document.createElement('canvas');c.width=m.width;c.height=m.height;const g=c.getContext('2d');g.drawImage(m,0,0);const k=Math.round(m.width*${side}),d=g.getImageData(m.width*${u}-k/2,m.height*${v}-k/2,k,k).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>190&&d[i+1]>70&&d[i+2]<110)n++;return n/(k*k)})()`)};
  const dark=[await ember(400,1000)];await p.ev('command("yard>lamp:400-1000")');await p.sleep(200);const light=await ember(400,1000);await p.ev('command("yard>lamp:400-1000")');await p.sleep(200);dark.push(await ember(400,1000));
  ok('its coals go dark with it, and glow again when it burns',dark.every(v=>v<.004)&&light>.15,{dark,light});await p.ev('view.z=1;view.cx=FW/2;view.cy=FH/2;viewChanged()');
  ok('it stays out after a restart',await lit()==='["Out","Lit"]',await lit());
  await p.openDM();ok('the DM window names both',/Brazier[\s\S]*Wall torch/.test(await p.dmEv('document.body.textContent')));
  await p.ev('command("yard>lamp:400-1000")');await p.sleep(100);ok('and lights it again',await lit()==='["Lit","Lit"]',await lit());
  const leaves=()=>p.ev('["left","right"].map(id=>ENV.object(id).state().o||0).join()');await p.tapAt(1100,1030);await p.sleep(200);ok('a click on one leaf of a double door opens both',await leaves()==='1,1',await leaves());await p.tapAt(1158,1030);await p.sleep(200);ok('and the other leaf shuts both',await leaves()==='0,0',await leaves());
  await p.ev('resetRoom()');ok('reset lights all',await lit()==='["Lit","Lit"]');
  const sheets=await lookSheets(p,d,out);ok('the rooms come on a sheet',sheets.length===1&&fs.statSync(sheets[0]).size>50000);
  for(const[what,shape]of[['a corridor one square wide',[[0,500,1920,60]]],['a room of thin strips',Array.from({length:8},(_,i)=>[0,400+i*18,1920,18])]]){await p.ev(`CFG.rooms[0].shape0=CFG.rooms[0].shape;CFG.rooms[0].shape=${JSON.stringify(shape)};0`);
   ok(what+' is looked at as well',(await lookSheets(p,d,out)).length===1);await p.ev('CFG.rooms[0].shape=CFG.rooms[0].shape0;0')}
  /* a name made of digits reaches its command as it was written; plain numbers stay numbers */
  await p.ev("room.commands.probe=(...a)=>{window.probed=JSON.stringify(a)};command('yard>probe:007:7:-2.5:1e3:chair:12345678901234567890')");ok('a DM command keeps names and numbers apart',await p.ev('probed')==='["007",7,-2.5,"1e3","chair","12345678901234567890"]',await p.ev('probed'));
  ok('dice that cannot be thrown are refused at once',await p.ev(`['1d0','1d99999999999','9999999d6'].every(t=>{try{roll(t);return false}catch(e){return/Bad dice/.test(e.message)}})&&roll('2d6+3').total>4&&roll(0,6).total===0`));
  ok('no errors',!p.errors.length,p.errors)
 }finally{await p.close()}
 ok('nobody has looked yet',mustLook(d)&&checkLooked(d).length===1);put(path.join(d,'looked.json'),{rooms:{yard:{code:'000',saw:'Two rows of houses along a cobbled street, two torches below'}}});ok('a guessed code is refused',/code is not the one/.test(checkLooked(d)[0]));
 ok('nor does the command take one',writeLooked(d,['yard=000:Two rows of houses','shed=ABC']).length===2&&checkLooked(d).length===1);
 ok('maps of the skill itself are not asked',!mustLook(fileURLToPath(new URL('./fixtures/declared-hall',import.meta.url))));
}
/* ---- after a change only what looks different is looked at again */
{const make=(id,{x=300,far=false,swing=1}={})=>{const d=map({ground:"flagstones(L,box(0,0,1920,1080),{x:0,y:0,w:1920,h:1080});",walls:"greatWalls(L,["+(far?"[[1500,120],[1500,480]],":"")+"[[60,60],[960,60],[960,960],[60,960],[60,60]],[[960,60],[1860,60],[1860,960],[960,960]]]);",
  room:{name:'West',area:[81,81,858,858],objects:[obj('load','sack',x,500),obj('hatch','swingDoor',600,60,{kind:'door',swing})]}},id),j=path.join(d,'adventure.json'),a=JSON.parse(fs.readFileSync(j,'utf8'));a.rooms.push({id:'east',floor:'ground'});a.floors[0].sky=false;put(j,a);put(path.join(d,'rooms/east/room.json'),{name:'East',area:[981,81,858,858],revealed:true});return d};
 const runtime=buildRuntime(path.join(out,'look-runtime.html')).out,see=async d=>{const b=await bake(d,path.join(out,path.basename(d)+'.bwb')),p=await launch(runtime+'?test',{shots:out,pkg:b.out});try{await p.rest(800);return await lookPrints(p)}finally{await p.close()}},
  codes=d=>{const l=[];for(const id of['yard','east']){for(const a of'ACDEFHJKLMNPRTUVWXY347')for(const b of'ACDEFHJKLMNPRTUVWXY347')for(const c of'ACDEFHJKLMNPRTUVWXY347')l.push(id+'='+a+b+c+':what stands in the '+id+' room')}return l};
 const base=make('look-base'),first=await see(base);offer(base,first);const all=codes(base),good=[];for(const id of['yard','east']){let l=all.filter(s=>s.startsWith(id));while(l.length>1){const half=l.slice(0,l.length>>1);l=writeLooked(base,half).length<half.length?half:l.slice(l.length>>1)}good.push(l[0])}
 fs.rmSync(path.join(base,'looked.json'),{force:true});ok('codes from the pictures are taken, and the pictures kept',!writeLooked(base,good).length&&!checkLooked(base).length&&hasPrints(base),checkLooked(base));
 const after=async(id,o)=>{const d=make(id,o);for(const f of['looked.json','looked.bin'])fs.copyFileSync(path.join(base,f),path.join(d,f));const n=checkLooked(d).length,r=keepLooks(d,await see(d));return{n,kept:r.kept,left:checkLooked(d).map(s=>s.split(':')[0]).join(),parts:r.parts,d}};
 const[moved,wall,door]=await Promise.all([after('look-moved',{x:310}),after('look-wall',{far:true}),after('look-door',{swing:-1})]);
 ok('a sack moved by 10 units asks for its own room only',moved.n===2&&moved.left==='yard'&&moved.parts.get('yard').every(p=>Math.abs(p[0]-305)<50&&Math.abs(p[1]-500)<50),[moved.left,moved.parts.get('yard')]);
 ok('one more wall leaves the stones of the others alone',wall.left==='east'&&wall.parts.get('east').every(p=>Math.abs(p[0]-1500)<70),[wall.left,wall.parts.get('east')?.filter(p=>Math.abs(p[0]-1500)>=70)]);
 ok('a change nobody can see in the picture still asks for its room',door.left==='yard'&&!door.parts.has('yard'),door.left);
 const j=path.join(moved.d,'looked.json');fs.copyFileSync(path.join(base,'looked.json'),j);const l=JSON.parse(fs.readFileSync(j,'utf8'));l.rooms.east.code='AAA';put(j,l);ok('a look with a guessed code is not kept',keepLooks(moved.d,first).kept===0)}
/* ---- water moves by itself: painted into the ground, and inside a fountain that stands on it */
{const d=map({ground:"meadow(L,box(0,0,1920,1080),{x:0,y:0,w:1920,h:1080});liquidGround(L,box(100,300,600,500),{preset:'water',x:100,y:300,w:600,h:500});place(L,'rock',400,560,{r:90});liquidGround(L,box(1500,300,300,500),{preset:'lava',x:1500,y:300,w:300,h:500});liquidGround(L,[[760,-60],[960,-60],[960,1140],[760,1140]],{preset:'river'});",room:{objects:[obj('fountain','townFountain',1100,560)]}});
 const j=path.join(d,'adventure.json'),a=JSON.parse(fs.readFileSync(j,'utf8'));a.rooms.push({id:'shed',floor:'ground'});put(j,a);put(path.join(d,'rooms/shed/room.json'),{name:'Shed',area:[1300,850,200,200],revealed:true});
 const b=await bake(d,path.join(out,'water.bwb')),p=await launch(buildRuntime(path.join(out,'water-runtime.html')).out+'?test',{shots:out,pkg:b.out});
 try{
  await p.rest(1200);const cfg=JSON.parse(await p.ev('JSON.stringify([scene.cfg.liquids,scene.cfg.wetRooms])'));ok('the build notes which liquids a floor holds',JSON.stringify(cfg)==='[[{"preset":"lava","room":"yard"},{"preset":"river","room":"yard"},{"preset":"water","room":"yard"}],["yard"]]',cfg);
  /* how much of a square of the floor changes within a second or so */
  const moved=async spots=>{const pics=[await p.picture()];await p.sleep(1100);pics.push(await p.picture());return JSON.parse(await p.ev(`(async()=>{const px=[];for(const s of ${JSON.stringify(pics)}){const m=new Image();m.src='data:image/jpeg;base64,'+s;await m.decode();const c=document.createElement('canvas');c.width=m.width;c.height=m.height;const g=c.getContext('2d');g.drawImage(m,0,0);px.push(g)}
   return JSON.stringify(${JSON.stringify(spots)}.map(([x,y,r])=>{const k=px[0].canvas.width/(VIEWR[2]-VIEWR[0]),q=px.map(g=>g.getImageData((x-r-VIEWR[0])*k,(y-r-VIEWR[1])*k,2*r*k,2*r*k).data);let n=0;for(let i=0;i<q[0].length;i+=4)if(Math.abs(q[0][i]-q[1][i])+Math.abs(q[0][i+1]-q[1][i+1])+Math.abs(q[0][i+2]-q[1][i+2])>14)n++;return n*4/q[0].length}))})()`))};
  await p.ev("goTo('shed')");await p.sleep(300);ok('the shed is the room in play',await p.ev('room.id')==='shed');   // the water belongs to the yard, and must not stop for that
  const [river,pool,lava,basin,rock,grass]=await moved([[860,540,80],[220,420,80],[1650,550,110],[1100,560,60],[400,560,24],[1330,300,80]]);
  const course=JSON.parse(await p.ev("JSON.stringify(inRoom(scene.rooms.find(r=>r.id==='yard'),()=>sceneSprite(room,'liquid:river').course))"));ok('a river runs along its course',river>.03&&Math.abs(course[1])>9*Math.abs(course[0]),{river,course});
  ok('water and lava in the ground move',pool>.03&&lava>.3,{pool,lava});ok('water in a fountain moves',basin>.02,basin);ok('the rock in the water and the grass do not',rock<.01&&grass<.002,{rock,grass});
  await p.ev("ENV.object('fountain').state().s='wrecked';requestFrame();0");await p.sleep(500);const [broken]=await moved([[1100,560,60]]);ok('a wrecked fountain is dry',broken<.004,broken);
  ok('no errors with moving water',!p.errors.length,p.errors)
 }finally{await p.close()}}
/* ---- a room behind a panel leaves no trace: the wall before it keeps its thickness, and only the dark lies behind */
for(const[kind,ground,walls,panel,brew]of[
 ['stone','flagstones(L,box(0,0,1920,1080),{x:0,y:0,w:1920,h:1080});','walls(L,[[[921,1080],[921,588]],[[921,492],[921,0]]],{});',{},obj('Brew','stirringCauldron',400,540)],
 ['timber',"fill(L,box(0,0,1920,1080),'#9a8a78',mat(120));",'timberWalls(L,[[[900,1080],[900,588]],[[900,492],[900,0]]],{});',{wall:'timber'},obj('Brew','cauldronBase',400,540,{options:{brew:'green'}})]]){
 const d=map({ground,walls,room:{area:[0,0,900,1080],objects:[{id:'panel',name:'Panel',kind:'secretDoor',x:900,y:540,rot:-Math.PI/2,...panel},brew]}});
 const j=path.join(d,'adventure.json'),a=JSON.parse(fs.readFileSync(j,'utf8'));a.rooms.push({id:'cellar',floor:'ground'});a.floors[0].fog=true;put(j,a);put(path.join(d,'rooms/cellar/room.json'),{name:'Cellar',area:[900,0,1020,1080]});
 const l=findLayout(d);ok('a panel between two rooms is accepted',!l.length,l);
 const b=await bake(d,path.join(out,kind+'-secret.bwb')),p=await launch(buildRuntime(path.join(out,kind+'-secret-runtime.html')).out+'?test',{shots:out,pkg:b.out});
 try{await p.rest(1000);const clear=async()=>JSON.parse(await p.ev('JSON.stringify([905,914,960,1200].map(x=>{const m=SIGHT.mask,k=m.width/FW;return m.getContext("2d").getImageData(x*k|0,300*k|0,1,1).data[3]}))')),shut=await clear();
  ok('the whole wall shows before an unfound room, and nothing behind it',shut[0]>240&&shut[1]>200&&!shut[2]&&!shut[3],shut);
  const pics=[await p.picture()];await p.sleep(700);pics.push(await p.picture());
  const share=await p.ev(`(async()=>{const px=[];for(const s of ${JSON.stringify(pics)}){const m=new Image();m.src='data:image/jpeg;base64,'+s;await m.decode();const c=document.createElement('canvas');c.width=m.width;c.height=m.height;const g=c.getContext('2d');g.drawImage(m,0,0);px.push(g)}const k=px[0].canvas.width/(VIEWR[2]-VIEWR[0]),q=px.map(g=>g.getImageData((382-VIEWR[0])*k,(522-VIEWR[1])*k,36*k,36*k).data);let n=0;for(let i=0;i<q[0].length;i+=4)if(Math.abs(q[0][i]-q[1][i])>14)n++;return n/(q[0].length/4)})()`);ok('a brew bubbles before a '+kind+' wall',share>.02,String(share));
  /* on a plain floor the shadow before the panel is as deep as before the wall */
  if(kind==='timber'){const[at,by]=JSON.parse(await p.ev(`(async()=>{const m=new Image();m.src='data:image/jpeg;base64,${pics[0]}';await m.decode();const c=document.createElement('canvas');c.width=m.width;c.height=m.height;const g=c.getContext('2d');g.drawImage(m,0,0);const k=c.width/(VIEWR[2]-VIEWR[0]),light=y=>{const q=g.getImageData((858-VIEWR[0])*k,(y-VIEWR[1])*k,10*k,24*k).data;let n=0;for(let i=0;i<q.length;i+=4)n+=q[i]+q[i+1]+q[i+2];return n/q.length};return JSON.stringify([light(508),light(448)])})()`));ok('an unfound timber panel casts the shadow of its wall',Math.abs(at/by-1)<.12,[at,by])}
  await p.ev("ENV.apply({action:'discover',ids:['panel']});ENV.apply({action:'open',ids:['panel']});0");await p.rest(1500);const open=await clear();ok('an opened panel shows the room',open.every(v=>v>240),open);ok('no errors with a secret room',!p.errors.length,p.errors)
 }finally{await p.close()}}
console.log(`\nALL PASS (${n})`);process.exit(0);
