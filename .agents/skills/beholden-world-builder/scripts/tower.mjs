// Makes a whole round tower from a short plan: every floor round one middle, furniture against the round wall, stairs, doors, windows, lamps.
//   node tower.mjs <dungeon-folder> [--force]
// The plan is <dungeon-folder>/tower.json; copy scripts/fixtures/watchtower/tower.json and change it. Angles are in degrees: 0 right, 90 down, 180 left, 270 up.
//   title, subtitle, place, culture, geography, context, exceptions   as in adventure.json (exceptions: [[asset, why]])
//   radius    of the rooms, 180 to 420 (270)          size, middle   of the map (made to fit)          tone   of the wall, three colours
//   door      {angle, asset, variant, name}: the way in on level 0; a path leads from it to the edge of the map
//   way       {angle, disc}: the spiral stair, at one place on every floor. disc: "azure" makes it a levitation disc
//   outside   [[asset, x, y, options]]   what stands round the tower, in map coordinates
//   floors    from the lowest up: {id, name, floor: "flagstones" | "planks" | "rings", tone, windows: [angle], doors: [{id, name, angle}], cellar: true, open: true,
//              wall:   [[asset, angle, options]]       with its back to the wall
//              middle: [[asset, dx, dy, options]]}     counted from the middle
//             options may hold rot, which is added to how the piece stands. cellar: under the ground. open: the top of the tower, with battlements
// place, culture, geography and context: find-asset.mjs --settings lists them.
// It writes an ordinary map that can be changed by hand. After that it will not write over your changes: change the files, or give --force to lose them.
import fs from 'node:fs';import path from 'node:path';import{createHash}from'node:crypto';import{fileURLToPath,pathToFileURL}from'node:url';
import{findLayout,sizeOf,depth,turned,round,FLAT}from'./check-layout.mjs';
const HERE=path.dirname(fileURLToPath(import.meta.url)),D=Math.PI/180,T=Math.PI/2,read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')),sha=s=>createHash('sha256').update(s).digest('hex').slice(0,16);
const n1=v=>Math.round(v*10)/10,n3=v=>{while(v>Math.PI)v-=2*Math.PI;while(v<=-Math.PI)v+=2*Math.PI;return Math.round(v*1000)/1000},q=JSON.stringify,quote=s=>String(s).replace(/[\\']/g,'\\$&');
const STAND=/^(starFloor|floatingSteps|flyingBooks|flyingCarpet|tree|bush|standingStone|giantMushroom|glowcaps|rock|rockOutcrop|flowers|fern|hedge|topiary)$/;
const TONES={flagstones:[[118,112,116],[106,100,106],[128,122,124]],planks:[[132,98,66],[122,88,58],[142,106,72]],rings:[[138,130,122],[126,118,112],[146,138,128]]};
const GRASS=[[104,124,76],[112,132,82],[96,116,70]];

export function planTower(M,id){
 const bad=s=>{throw Error('tower.json: '+s)},man=new Map(read(path.join(HERE,'../library/manifest.json')).assets.map(a=>[a.id,a]));
 const R=M.radius??270;if(!(R>=180&&R<=420))bad('radius is 180 to 420, not '+R);if(!M.title)bad('give it a title');if(!M.floors?.length)bad('it has no floors');
 const ids=new Set();for(const f of M.floors){if(!/^[a-z][\w-]*$/i.test(f.id||''))bad('every floor needs an id of letters');if(ids.has(f.id)||f.id==='outside')bad('two rooms are called '+f.id);ids.add(f.id);if(!f.name)bad(f.id+' needs a name');if(f.floor&&!TONES[f.floor])bad(`${f.id}: floor is flagstones, planks or rings, not ${f.floor}`)}
 const under=M.floors.findIndex(f=>!f.cellar);if(under<0)bad('one floor has to stand on the ground');if(M.floors.slice(under).some(f=>f.cellar))bad('cellars come first');if(M.floors.slice(0,-1).some(f=>f.open))bad('only the last floor is open');if(M.floors[under].open)bad('the open top needs a floor below it');
 const[W,H]=M.size||[Math.max(1620,2*R+960),Math.max(1320,2*R+780)].map(v=>Math.ceil(v/60)*60),[X,Y]=M.middle||[W/2,H/2-30],door={angle:90,asset:'swingDoor',name:'Tower door',...M.door},way={angle:315,...M.way},far=R-(way.disc?98:72),pol=(a,r)=>[n1(X+Math.cos(a*D)*r),n1(Y+Math.sin(a*D)*r)],[sx,sy]=pol(way.angle,far);
 if(X-R<90||Y-R<90||X+R>W-90||Y+R>H-90)bad(`the tower does not fit: ${2*R+84} wide on a map of ${W} x ${H}`);
 // a circle as rows of boxes, 18 high: what is seen of a room, and where its roof is
 const rows=r=>{const o=[];for(let y=-r;y<r;y+=18){const h=Math.min(18,r-y),m=y+h/2,w=Math.sqrt(Math.max(0,r*r-m*m));if(w>8)o.push([Math.round(X-w),Y+y,Math.round(w*2),h])}return o};
 const around=r=>[[0,0,W,Y-r],[0,Y+r,W,H-Y-r],...rows(r).flatMap(([x,y,w,h])=>[[0,y,x-1,h],[x+w+1,y,W-x-w-1,h]])];
 const files={},used=new Set(['towerWall']),floors=[],rooms=[],put=(f,v)=>files[f]=typeof v==='string'?v.trim()+'\n':JSON.stringify(v,null,1)+'\n',problems=[];
 M.floors.forEach((f,i)=>{
  const level=i-under,ground=level===0,kind=f.floor||(f.open?'rings':level>0&&level%2?'planks':'flagstones'),tone=q(f.tone||TONES[kind]),fid=ground?'ground':f.id+'-floor',objects=[],placements=[],lamps=[],panes=[],doors=[...(ground?[{id:'towerDoor',...door,way:true}]:[]),...(f.doors||[])];
  const stair=round(sx,sy,way.disc?66:60);
  const piece=(asset,x,y,rot,o,where,set)=>{
   const a=man.get(asset);if(!a)bad(`${where}: there is no asset ${asset}. Ask find-asset.mjs`);if(a.type==='assembly'||a.type==='legacy-painter')bad(`${where}: ${asset} is not a piece of furniture. Doors go in "doors", windows in "windows"; anything else by hand, after the tower is made`);
   used.add(asset);const{rot:_,...opt}=o,item={asset,x:n1(x),y:n1(y),...(rot?{rot:n3(rot)}:{}),...(Object.keys(opt).length?{options:opt}:{})};
   if(set&&!FLAT.test(asset)){const[w,h]=sizeOf(a,opt);if(depth(turned(x,y,w,h,rot),stair)>8)problems.push(`${f.id}: ${asset} (${Math.round(x)}, ${Math.round(y)}) stands on the ${way.disc?'disc':'stair'} at ${way.angle} degrees`)}
   if(FLAT.test(asset)||STAND.test(asset)||a.type!=='prop'&&a.type!=='legacy-prop')placements.push(item);else objects.push({id:`${where}-${asset}-${objects.length+1}`,name:a.name,...item});
   const c=Math.cos(rot),s=Math.sin(rot);
   if(asset==='wallTorch')lamps.push({x:n1(x-s*20),y:n1(y+c*20),radius:340,power:1,flame:true});
   else if(/^(oilLamp|candles)$/.test(asset))lamps.push({x:n1(x),y:n1(y),radius:270,power:.8,flame:.45,name:a.name});
   else if(a.light==='glass')lamps.push({x:n1(x),y:n1(y),radius:330,power:.9,name:a.name,glow:'#ffd9a0',color:[1,.85,.63]});
   else if(a.light==='flame')lamps.push({x:n1(x),y:n1(y),radius:360,power:1,flame:true});
  };
  for(const[asset,angle,o={}]of f.wall||[]){
   if(!Number.isFinite(angle))bad(`${f.id}: "wall" holds [asset, angle, options]; ${q(asset)} has no angle`);const face=(angle+90)*D+(o.rot||0),a=man.get(asset);
   if(asset==='wallTorch'){piece(asset,...pol(angle,R-3),face,o,f.id);continue}if(asset==='curvedShelf'){piece(asset,...pol(angle,R-21),face,{l:180,...o,wall:R},f.id,true);continue}
   if(!a)bad(`${f.id}: there is no asset ${asset}. Ask find-asset.mjs`);const[w,h]=sizeOf(a,o);if(w>R*1.5)bad(`${f.id}: ${asset} is ${Math.round(w)} wide, too wide for this wall`);
   piece(asset,...pol(angle,Math.sqrt(R*R-w*w/4)-h/2-3),face,o,f.id,true)}
  for(const[asset,dx,dy,o={}]of f.middle||[]){if(!Number.isFinite(dy))bad(`${f.id}: "middle" holds [asset, dx, dy, options]; look at ${q(asset)}`);piece(asset,X+dx,Y+dy,o.rot||0,o,f.id,true)}
  for(const[k,a]of(f.windows||[]).entries()){const[x,y]=pol(a,R+21),rot=n3((a+90)*D),c=Math.cos(rot),s=Math.sin(rot);objects.push({id:`${f.id}Window${k}`,name:'Window',asset:'windowGlass',kind:'window',x,y,rot,w:60,size:[60,20]});placements.push({asset:'window',x:n1(x-s*21),y:n1(y+c*21),rot,options:{w:60},pass:'architecture'});used.add('window').add('windowGlass');panes.push([[x-c*25,y-s*25],[x+c*25,y+s*25]].map(p=>p.map(Math.round)));
   if(f.open||f.cellar)bad(f.id+' cannot have windows')}
  const outsideDoors=[];for(const d of doors){if(!d.id||!Number.isFinite(d.angle))bad(f.id+': a door needs an id and an angle');if(f.open||f.cellar)bad(f.id+' cannot have doors in the round wall');
   const asset=d.asset||'swingDoor',[x,y]=pol(d.angle,R+21),rot=n3((d.angle-90)*D),opt=d.variant?{variant:d.variant}:{};used.add(asset);
   (d.way?outsideDoors:objects).push({id:d.id,name:d.name||'Door',kind:'door',asset,x,y,rot,swing:1,options:opt});placements.push({asset,part:'jamb',x,y,rot,pass:'architecture',options:opt});
   for(const a of f.windows||[])if(Math.abs(n3((a-d.angle)*D))*(R+21)<90)problems.push(`${f.id}: the window at ${a} stands in the door at ${d.angle}`)}
  for(const d of doors)if(Math.hypot(pol(d.angle,R-40)[0]-sx,pol(d.angle,R-40)[1]-sy)<110)problems.push(`${f.id}: the door at ${d.angle} opens onto the ${way.disc?'disc':'stair'} at ${way.angle}`);
  if(way.disc){placements.push({asset:'levitationDisc',x:sx,y:sy,options:{color:way.disc}});used.add('levitationDisc')}
  // the art of this floor
  const room=`const deck=circle(TX,TY,TR+6),b={x:TX-TR-8,y:TY-TR-8,w:2*TR+16,h:2*TR+16};\n`,laid=kind==='planks'?`planks(L,deck,{...b,dir:'h',board:24,tone:${tone}});`:kind==='flagstones'?`flagstones(L,deck,{...b,tone:${tone}});`:`fill(L,deck,'#1a1620',mat(120));clipTo(L,deck,()=>{for(let i=0;i<${Math.ceil((R-26)/60)};i++)ringTiles(L,TX,TY,34+i*60,94+i*60,8+i*6,{tone:${tone},offset:i*.13})});stone(L,circle(TX,TY,34),TX-34,TY-34,68,68,${tone}[0],{top:140,ink:2});`;
  const [ex,ey]=[Math.cos(door.angle*D),Math.sin(door.angle*D)],away=Math.min(ex?((ex>0?W:0)-X)/ex:Infinity,ey?((ey>0?H:0)-Y)/ey:Infinity),bend=(r,k)=>[n1(X+ex*r-ey*k),n1(Y+ey*r+ex*k)];
  const before=ground?`meadow(L,box(0,0,FW,FH),{x:0,y:0,w:FW,h:FH,tone:${q(GRASS)},density:.6});\ndirtPath(L,${q([bend(R+34,0),bend((R+away)/2,18),bend(away+70,-14)])},{w:96,grass:${q(GRASS)}});\n`:f.cellar?'boulders(L);\n':'dropShadow(L,circle(TX,TY,TR+40),34);\n';
  put(`floors/${fid}/ground.js`,before+room+laid+(way.disc?'':`\nspiralStair(L,${sx},${sy},60);`));
  put(`floors/${fid}/walls.js`,`towerWall(L,TX,TY,TR,${q({tone:M.tone||[[136,130,130],[124,118,120],[146,140,136]],...(doors.length?{doors:doors.map(d=>d.angle)}:{}),...(f.open?{crenels:true}:{})})});`);
  floors.push({id:fid,name:f.name,level,size:[W,H],ambient:f.cellar?[.5,.48,.52]:[.6,.57,.54],fog:true,occlusion:true,sky:f.cellar?false:{indoors:f.open?[]:rows(R+42),windows:panes,start:M.start||'day'},art:[{id:'ground',file:'ground.js',bounds:[0,0,W,H],pass:'terrain'},{id:'walls',file:'walls.js',bounds:[0,0,W,H],pass:'architecture'}],...(level>0?{below:'ground'}:{})});
  if(!f.cellar){const oid=ground?'outside':'air-'+f.id,keep=[objects.splice(0),placements.splice(0),lamps.splice(0)];if(ground)for(const[asset,x,y,o={}]of M.outside||[])piece(asset,x,y,o.rot||0,o,'outside');
   rooms[ground?'unshift':'push']({id:oid,floor:fid});put(`rooms/${oid}/room.json`,{name:ground?'Outside the tower':'Outside, from the '+f.name.toLowerCase(),area:[0,0,W,H],shape:around(R+21),revealed:true,placements:placements.splice(0),objects:[...outsideDoors,...objects.splice(0)],lamps:lamps.splice(0)});objects.push(...keep[0]);placements.push(...keep[1]);lamps.push(...keep[2])}
  rooms.push({id:f.id,floor:fid});put(`rooms/${f.id}/room.json`,{name:f.name,area:[X-R,Y-R,2*R,2*R],shape:rows(R+12),revealed:!ground,placements,objects,lamps});
  const up=M.floors[i+1],down=M.floors[i-1],both=up&&down,hit=(id,to,dx)=>`{id:'${id}-${f.id}',label:'${way.disc?'Disc':'Stairs'} ${id} to ${quote(to.name)}',x:${n1(sx+dx)},y:${sy},r:${both?27:46},click:()=>goTo('${to.id}')}`;
  if(up||down)put(`rooms/${f.id}/logic.js`,`return {hits:()=>[${[down&&hit('down',down,both?-27:0),up&&hit('up',up,both?27:0)].filter(Boolean).join(',\n ')}]};`);
  if(ground&&!files.exit)files.exit=[Math.max(50,Math.min(W-50,X+ex*away)),Math.max(50,Math.min(H-50,Y+ey*away))].map(Math.round);
 });
 const[x,y]=files.exit;delete files.exit;
 put('adventure.json',{id,title:M.title,subtitle:M.subtitle||'',stateVersion:1,identity:{...(M.place?{place:M.place}:{}),culture:M.culture||['human'],geography:M.geography||'temperate',context:M.context||['common'],exceptions:(M.exceptions||[]).map(([asset,why])=>({asset,why}))},floors:[...floors.filter(f=>f.id==='ground'),...floors.filter(f=>f.id!=='ground')],rooms,connections:M.floors.slice(1).map((f,i)=>({id:'way'+(i+1),rooms:[M.floors[i].id,f.id]})),exits:[{id:'path',name:'Path',floor:'ground',x,y}]});
 put('artwork.json',[...used].sort());put('library.js',`/* Every floor of the tower stands round this middle. 60 units are 5 ft. */\nconst TX=${X},TY=${Y},TR=${R};`);
 const home=M.floors[under],above=M.floors.slice(under+1),below=M.floors.slice(0,under).reverse(),go=(list,dir,back)=>{let at=home,s='';for(const f of list){s+=` await d.tap('${dir}-${at.id}'); await d.rest(2600); d.check('${dir} to ${f.id}', await room() === '${f.id}');${(f.doors||[]).map(e=>` await d.tap('${e.id}'); await d.rest(1100); d.check('${e.id} opens', await d.ev("ENV.object('${e.id}').state().o===1"));`).join('')} await d.shot('${f.id}');\n`;at=f}for(const f of[...list].reverse())s+=` await d.tap('${back}-${f.id}'); await d.rest(2600);\n`;return s+(list.length?` d.check('and back to ${home.id}', await room() === '${home.id}');\n`:'')};
 put('test.mjs',`export default async d => {\n const room = () => d.ev('ALL.room'), seen = id => d.ev(\`!!ALL.seen['\${id}']\`);\n d.check('starts outside, the tower unseen', await seen('outside') && !await seen('${home.id}'));\n await d.tap('towerDoor'); await d.rest(1100); d.check('the door opens ${home.id}', await seen('${home.id}')); await d.shot('${home.id}');\n${go(above,'up','down')}${go(below,'down','up')}};`);
 return{files,problems};
}
/* writes the map; returns what was changed by hand and so left alone, in which case nothing at all is written */
export function writeTower(dir,{force=false}={}){
 const plan=path.join(dir,'tower.json');if(!fs.existsSync(plan))throw Error(`There is no ${plan}. Copy scripts/fixtures/watchtower/tower.json there and change it`);
 const id=path.basename(path.resolve(dir)),{files,problems}=planTower(read(plan),id),log=path.join(dir,'.tower'),was=fs.existsSync(log)?read(log):{},full=f=>path.join(dir,f),now=f=>fs.existsSync(full(f))?sha(fs.readFileSync(full(f),'utf8').replace(/\r\n/g,'\n')):null;
 const touched=[...new Set([...Object.keys(files),...Object.keys(was)])].filter(f=>{const h=now(f);return h&&h!==was[f]&&(!files[f]||h!==sha(files[f]))});
 const own=touched.filter(f=>f==='test.mjs'),stop=touched.filter(f=>f!=='test.mjs');if(stop.length&&!force)return{touched:stop,problems};
 for(const f of Object.keys(was))if(!files[f]&&now(f)&&!own.includes(f)){fs.rmSync(full(f));const up=path.dirname(full(f));if(path.resolve(up)!==path.resolve(dir)&&!fs.readdirSync(up).length)fs.rmdirSync(up)}
 const record={};for(const[f,s]of Object.entries(files)){if(own.includes(f)&&!force)continue;fs.mkdirSync(path.dirname(full(f)),{recursive:true});fs.writeFileSync(full(f),s);record[f]=sha(s)}
 fs.writeFileSync(log,JSON.stringify(record,null,1)+'\n');return{touched:[],kept:force?[]:own,problems};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=process.argv[2];if(!dir||dir.startsWith('-')){console.log('node tower.mjs <dungeon-folder> [--force]   the plan is <dungeon-folder>/tower.json');process.exit(1)}
 try{const r=writeTower(dir,{force:process.argv.includes('--force')});
  if(r.touched.length){console.log(`Nothing written. Changed by hand since the last time:\n  ${r.touched.join('\n  ')}\nGo on by hand, or give --force to lose those changes.`);process.exit(1)}
  if(r.kept.length)console.log('Your own test.mjs stays as it is.');const wrong=[...r.problems,...findLayout(dir)];for(const l of wrong)console.log('WRONG  '+l);
  console.log(wrong.length?`\n${wrong.length} to put right in tower.json`:`Everything stands where it should. Next: build.mjs, then test.mjs`);process.exit(wrong.length?1:0)
 }catch(e){console.log(e.message);process.exit(1)}}
