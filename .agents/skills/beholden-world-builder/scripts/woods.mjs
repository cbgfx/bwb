// Fills a room with trees, right to the edges of the map: a wood is never set tree by tree.
//   node woods.mjs <dungeon-folder> <room> [--tree=pine] [--r=70] [--dead=.14] [--seed=1] [--clear=x,y,r;x,y,r]
// Roads, water, walls, roofs and everything already in room.json stay free; --clear keeps more open ground, for a glade or a view. The trees go into the
// placements of the room under the name "Wood". Run it again after moving a road: only those are replaced.
import fs from'node:fs';import path from'node:path';import{pathToFileURL}from'node:url';import{readSite}from'./site.mjs';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
const gap=(pts,x,y)=>Math.min(...pts.slice(1).map((b,i)=>{const a=pts[i],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t)}));
const inside=(p,x,y)=>{let s=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const[a,b]=p[i],[c,d]=p[j];if(b>y!==d>y&&x<(c-a)*(y-b)/(d-b)+a)s=!s}return s};
export function plantWood(dir,room,{tree='pine',r=70,dead=.14,seed=1,clear=[]}={}){
 const file=path.join(dir,'rooms',room,'room.json');if(!fs.existsSync(file))throw Error('There is no room '+room+' in '+dir);
 const json=read(file),old=(json.placements||[]).filter(p=>p.name!=='Wood');fs.writeFileSync(file,JSON.stringify({...json,placements:old},null,1)+'\n');   // the roads are read without the old wood
 const site=readSite(dir),here=site.rooms.find(q=>q.id===room),f=site.floors.find(f=>f.id===here.floor),zone=here.shape||(here.area?[here.area]:[[0,0,f.w,f.h]]);
 const at=(m,[x,y])=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]],keep=[],free=(d,test)=>keep.push((x,y,q)=>test(x,y)<q+d);
 for(const n of f.notes){const p=n.pts?.map(p=>at(n.m,p));
  if(n.kind==='road')free(n.w/2+(n.w>=80?-6:-30),(x,y)=>gap(p,x,y));   // crowns lean a little over a footpath, never over a road
  else if(n.kind==='water')free(0,(x,y)=>inside(p,x,y)?-1e4:gap([...p,p[0]],x,y));
  else if(n.kind==='wall')free(24,(x,y)=>gap(p,x,y));else if(n.kind==='body'||n.name==='castleWall'){const l=[at(n.m,n.a),at(n.m,n.b)];free((n.w||84)/2+10,(x,y)=>gap(l,x,y))}
  else if(n.kind==='house'||n.name==='hippedRoof'){const[X,Y]=at(n.m,[n.x,n.y]),w=n.w||n.o?.w||440,h=n.h||n.o?.h||320;free(Math.hypot(w,h)/2,(x,y)=>Math.hypot(X-x,Y-y))}
  else if(Number.isFinite(n.x)&&n.kind!=='ground'&&n.kind!=='paving'){const[X,Y]=at(n.m,[n.x,n.y]);free((n.r||n.o?.r||40)+10,(x,y)=>Math.hypot(X-x,Y-y))}}
 for(const o of site.rooms.filter(q=>q.floor===f.id).flatMap(q=>[...q.objects||[],...q.placements||[]]))if(Number.isFinite(o.x)){const s=o.options||{};free(Math.max(s.r||0,(s.w||0)/2,(s.l||0)/2,34)*(s.scale||1)+8,(x,y)=>Math.hypot(o.x-x,o.y-y))}
 for(const[X,Y,q]of clear)free(q,(x,y)=>Math.hypot(X-x,Y-y));
 let n=(seed*2654435761)>>>0;const rnd=()=>{n=(n+0x6D2B79F5)|0;let t=Math.imul(n^n>>>15,1|n);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 const trees=[],[x0,y0,x1,y1]=[Math.min(...zone.map(z=>z[0])),Math.min(...zone.map(z=>z[1])),Math.max(...zone.map(z=>z[0]+z[2])),Math.max(...zone.map(z=>z[1]+z[3]))];
 for(let i=0;i<Math.min(40000,(x1-x0)*(y1-y0)/150);i++){
  const x=Math.round(x0+rnd()*(x1-x0)),y=Math.round(y0+rnd()*(y1-y0)),scale=[.8,.9,1,1.1,1.25][rnd()*5|0],q=r*scale,bare=rnd()<dead;
  if(!zone.some(z=>x>z[0]&&y>z[1]&&x<z[0]+z[2]&&y<z[1]+z[3])||keep.some(k=>k(x,y,q))||trees.some(t=>Math.hypot(t.x-x,t.y-y)<(t.q+q)*.82))continue;
  trees.push({x,y,q,scale,bare})}
 const placements=[...old,...trees.map(t=>({asset:t.bare?'deadTree':'tree',name:'Wood',x:t.x,y:t.y,options:t.bare?{r:r+10,scale:t.scale}:{kind:tree,r,scale:t.scale}}))];
 fs.writeFileSync(file,JSON.stringify({...json,placements},null,1)+'\n');
 const art=path.join(dir,'artwork.json');if(fs.existsSync(art)){const l=read(art),need=['tree',...(dead?['deadTree']:[])];if(Array.isArray(l)&&need.some(a=>!l.includes(a)))fs.writeFileSync(art,JSON.stringify([...new Set([...l,...need])],null,1)+'\n')}
 return trees.length;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const[dir,room]=process.argv.slice(2).filter(a=>!a.startsWith('--')),o=Object.fromEntries(process.argv.slice(2).filter(a=>a.startsWith('--')).map(a=>a.slice(2).split('=')));
 if(!dir||!room){console.log('node woods.mjs <dungeon-folder> <room> [--tree=pine] [--r=70] [--dead=.14] [--seed=1] [--clear=x,y,r;x,y,r]');process.exit(2)}
 const num=k=>o[k]===undefined?{}:{[k]:Number(o[k])};
 console.log(plantWood(path.resolve(dir),room,{...(o.tree&&{tree:o.tree}),...num('r'),...num('dead'),...num('seed'),clear:(o.clear||'').split(';').filter(Boolean).map(s=>s.split(',').map(Number))})+' trees. Now check-layout.mjs and look at the whole map');
}
