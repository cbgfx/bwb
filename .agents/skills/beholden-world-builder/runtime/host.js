/* The runtime page. It opens a .bwb package, puts it together with the one engine it carries, and shows it in a frame of its own.
   One adventure, one frame: removing the frame ends everything that adventure started. The engine talks back through
   frameElement.bwbHost (engine/session.js). No network, no server: packages and progress stay in this browser. */
const $=id=>document.getElementById(id),part=id=>JSON.parse($(id).textContent);
const bytesOf=text=>{const s=atob(text),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u};
const unpack=async id=>JSON.parse(await new Response(new Blob([bytesOf($(id).textContent)]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
const [framework,library]=await Promise.all([unpack('framework'),unpack('library')]),SHARED=new Set(library.shared),query=new URLSearchParams(location.search);
// the page itself holds the only copy of these two
framework.dmCss=$('dm-css').textContent;framework.mark=$('mark').href.split(',')[1];$('brand').src=$('mark').href;
const debug=query.has('test'),RESUME='bwb-runtime:open';
let playing=null,opening=0,cancelPrompt=null,cancelMount=null;
/* ---- shared artwork: decoded from the page only when an adventure first asks for it ---- */
let bank=null;const bankBlobs=new Map();
function sharedImage(hash){
 let b=bankBlobs.get(hash);if(b)return b;
 bank??=part('shared');const[type,data]=bank[hash];
 bankBlobs.set(hash,b=new Blob([bytesOf(data)],{type:'image/'+type}));return b;
}
/* what this tab shows, so that a refresh returns to it. A browser that allows no storage still plays */
const tab={get(){try{return sessionStorage.getItem(RESUME)}catch{return null}},set(id){try{sessionStorage.setItem(RESUME,id)}catch{}},clear(){try{sessionStorage.removeItem(RESUME)}catch{}}};
/* ---- the shelf: every map (.bwb) and adventure (.bwa) opened here, kept by this browser until it is removed ---- */
const db=new Promise(resolve=>{try{const r=indexedDB.open('bwb-runtime',1);r.onupgradeneeded=()=>{r.result.createObjectStore('adventures',{keyPath:'id'});r.result.createObjectStore('files')};r.onsuccess=()=>resolve(r.result);r.onerror=r.onblocked=()=>resolve(null)}catch{resolve(null)}});
async function stored(mode,run){
 const d=await db;if(!d)return null;
 return new Promise(resolve=>{try{const tx=d.transaction(['adventures','files'],mode),out=run(tx.objectStore('adventures'),tx.objectStore('files'));tx.oncomplete=()=>resolve(out?out.result:true);tx.onerror=tx.onabort=()=>resolve(null)}catch{resolve(null)}});
}
const shelf=async()=>((await stored('readonly',a=>a.getAll()))||[]).sort((x,y)=>y.openedAt-x.openedAt);
const entryOf=id=>stored('readonly',a=>a.get(id)),fileOf=id=>stored('readonly',(_,f)=>f.get(id));
const remember=async(entry,blob)=>!!await stored('readwrite',(a,f)=>{a.put(entry);if(blob)f.put(blob,entry.id)});
/* Puts a map on the shelf. blob is its new copy, or null when the copy kept before stays. handle, where the browser gives one
   (Chrome and Edge), leads back to the file, so that a newer version is picked up; it has a record of its own, because a
   browser that cannot keep handles must still keep the map. */
async function shelve(pkg,blob,bytes,{file=null,handle=null,openedAt=Date.now()}={}){
 const a=pkg.manifest.adventure,before=await entryOf(a.id);let copy={addedAt:before?.addedAt,linked:before?.linked,stamp:before?.stamp};
 if(blob){
  if(handle)near.set(a.id,handle);else near.delete(a.id);
  if(!handle||!await stored('readwrite',(_,f)=>{f.put(handle,'link:'+a.id)}))await stored('readwrite',(_,f)=>{f.delete('link:'+a.id)});
  copy={addedAt:Date.now(),linked:!!handle,stamp:file&&stampOf(file)};
 }
 return remember({id:a.id,title:a.title,stateVersion:a.stateVersion,build:a.build,bytes,openedAt,...copy},blob);
}
const near=new Map();   // the same handles while this page is open
const stampOf=file=>file.lastModified+':'+file.size;
const progressKey=a=>a.kind==='bwa'?a.id:`bwb:${a.id}:v${a.stateVersion}`,hasProgress=a=>{try{return!!localStorage.getItem(progressKey(a))}catch{return false}};
/* ---- the start page ---- */
const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e};
const button=(textContent,onclick,className='bwb-button')=>el('button',{type:'button',textContent,onclick,className});
function notice(text,buttons=[],error=false){const n=$('notice');n.hidden=!text;n.className=error?'error':'';n.replaceChildren(...(text?[el('p',{textContent:text}),...(buttons.length?[el('div',{className:'row'},...buttons)]:[])]:[]))}
const size=b=>b<1048576?Math.max(1,Math.round(b/1024))+' KB':(b/1048576).toFixed(1)+' MB';
const LISTED=10;   // the start page shows this many adventures and this many maps, the ones opened last; an older one stays kept, and comes back when it is opened or another is removed
async function recentPicture(id){
 const blob=await fileOf(id);if(!(blob instanceof Blob))return null;
 const zip=await readZip(blob);
 if(zip.prefix>2&&zip.prefix<=2*1024*1024){
  const [a,b]=new Uint8Array(await blob.slice(0,2).arrayBuffer());
  if(a===255&&b===216)return blob.slice(0,zip.prefix,'image/jpeg');
 }
 if(!zip.has('art.json'))return null;
 const art=await zip.json('art.json');
 const floor=zip.has('adventure.json')?(await zip.json('adventure.json')).config?.preview:null;
 const record=art.records?.['map/'+floor]??Object.entries(art.records??{}).find(([name])=>name.startsWith('map/'))?.[1];
 const hash=record?.a,ext=art.files?.[hash],name=`art/${hash}.${ext}`;
 return ['png','webp'].includes(ext)&&zip.has(name)&&zip.size(name)<=2*1024*1024?new Blob([await zip.bytes(name)],{type:'image/'+ext}):null;
}
const TRASH_ICON='<svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 512 512" width="16" height="16" aria-hidden="true"><path d="M199 103v50h-78v30h270v-30h-78v-50zm18 18h78v32h-78zm-79 80 30.1 286h175.8L374 201zm62.34 13.38.64 8.98 16 224 .64 8.98-17.96 1.28-.64-8.98-16-224-.64-8.98zm111.32 0 17.96 1.28-.64 8.98-16 224-.64 8.98-17.96-1.28.64-8.98 16-224zM247 215h18v242h-18z"/></svg>';
const unfolded=new Set();   // the adventures whose maps are shown
/* Adventures on the left, maps on the right. A map that an adventure uses is not listed again: it lies in that adventure's card */
async function showList(){
 const kept=await shelf(),trips=kept.filter(entry=>entry.kind==='bwa'),maps=new Map(kept.filter(entry=>entry.kind!=='bwa').map(entry=>[entry.id,entry])),pictures=new Map();
 const held=new Set(trips.flatMap(entry=>entry.plan.places.map(p=>p.map))),alone=[...maps.values()].filter(entry=>!held.has(entry.id));
 const pictureOf=id=>{if(!pictures.has(id))pictures.set(id,recentPicture(id).catch(()=>null));return pictures.get(id)};
 const updateButton=entry=>Object.assign(button('Update',()=>chooseUpdate(entry),'bwb-button bwb-ghost'),{title:'Choose the newer .bwb file. Saved progress is kept.'});
 /* the maps of an adventure, folded away: each can still be opened on its own or updated */
 const mapsOf=entry=>{
  const ids=[...new Set(entry.plan.places.map(p=>p.map))],lost=ids.filter(id=>!maps.has(id)).length;
  const box=el('details',{className:'recent-maps',open:unfolded.has(entry.id),ontoggle:()=>unfolded[box.open?'add':'delete'](entry.id)},
   el('summary',{textContent:`${ids.length} ${ids.length>1?'maps':'map'}${lost?` · ${lost} missing`:''}`}),
   ...ids.map(id=>{const map=maps.get(id);return el('div',{className:'recent-map'},el('span',{textContent:map?.title??entry.plan.places.find(p=>p.map===id).title}),
    ...(map?[Object.assign(button('Open alone',()=>openRecent(id),'bwb-button bwb-ghost'),{title:'Without the adventure, with progress of its own.'}),...(map.linked?[]:[updateButton(map)])]:[el('em',{textContent:id+'.bwb is missing'})]))}));
  return box};
 const card=entry=>{
  const saved=hasProgress(entry),bwa=entry.kind==='bwa',opened=new Date(entry.openedAt).toLocaleString([],{dateStyle:'medium',timeStyle:'short'});
  const route=bwa?entry.plan.places.map(p=>p.title).join(' → '):'';
  const copy=bwa||!entry.addedAt?'':entry.linked?' · follows its file':' · copy added '+new Date(entry.addedAt).toLocaleString([],{dateStyle:'medium',timeStyle:'short'});
  /* the card stays one row high: the short line is always there, the whole story is its tooltip */
  const short=`${saved?'Saved':'Not started'} · ${opened}`;
  const details=`${route?route+'\n':''}${saved?'Progress saved':'Not started'} · last opened ${opened}${copy}${bwa?'':' · '+size(entry.bytes)}`;
  const remove=el('button',{type:'button',className:'bwb-button bwb-ghost recent-remove',ariaLabel:`Remove ${entry.title}`,title:'Remove from list. Saved progress is kept.',onclick:async()=>{
   await stored('readwrite',(entries,files)=>{entries.delete(entry.id);files.delete(entry.id);files.delete('pictures:'+entry.id);files.delete('link:'+entry.id)});
   showList();
  }});
  remove.innerHTML=TRASH_ICON;
  const openEntry=()=>openRecent(entry.id);
  const openLink=event=>{event.preventDefault();openEntry()};
  const thumb=el('a',{href:'#',className:'recent-preview',ariaLabel:`Open ${entry.title}`,onclick:openLink},el('span',{className:'recent-kind',textContent:bwa?'Adventure':'Map'}));
  const map=bwa?entry.plan.places.find(place=>maps.has(place.map))?.map:entry.id;
  if(map)void pictureOf(map).then(blob=>{
   if(!blob||!thumb.isConnected)return;
   const src=URL.createObjectURL(blob),img=el('img',{alt:'',decoding:'async'});
   const release=()=>URL.revokeObjectURL(src);
   img.onload=release;img.onerror=()=>{release();img.remove()};
   thumb.prepend(img);img.src=src;
  });
  return el('li',{className:bwa?'bwa':'bwb'},thumb,el('div',{className:'who'},
   el('b',{},el('a',{href:'#',className:'recent-title',onclick:openLink,textContent:entry.title})),el('span',{textContent:short,title:details})),
   el('div',{className:'recent-actions'},button(saved?'Resume':'Open',openEntry),...(bwa?[button('Edit',()=>editAdventure(entry.plan),'bwb-button bwb-ghost')]:entry.linked?[]:[updateButton(entry)]),remove),...(bwa?[mapsOf(entry)]:[]));
 };
 $('recent').hidden=!kept.length;
 $('list').replaceChildren(...[['Recent adventures',trips],['Recent maps',alone]].filter(([,list])=>list.length).map(([title,list])=>el('section',{},el('h2',{textContent:title}),el('ul',{},...list.slice(0,LISTED).map(card)))));
}
/* ---- opening ---- */
async function openRecent(id){
 if(id.startsWith('bwa:'))return openAdventure(id.slice(4));
 const turn=beginOpen();
 const entry=await entryOf(id),blob=await fileOf(id);
 if(turn!==opening)return;
 if(entry?.id!==id||!(blob instanceof Blob)){
  notice('This browser no longer has that map. Open its .bwb file again.',[],true);
  tab.clear();
  return showList();
 }
 const clicked=!!navigator.userActivation?.isActive,newer=await follow(entry,turn);if(turn!==opening)return;
 if(newer.pkg&&(await open(newer.blob,turn,{pkg:newer.pkg,source:newer,same:true})||turn!==opening))return;
 const opened=await open(blob,turn,{cacheFile:false});
 // a refresh in the middle of a game says nothing on the players' screen
 if(opened&&clicked&&(newer.note||newer.pkg))tell(newer.note||`The newer file of "${entry.title}" does not start, so this is the copy from before.`);
 return opened;
}
/* The newer version of a map whose file this browser can find again: {pkg,blob,file,handle}. Otherwise nothing, or a note that says why the kept copy is used. */
async function follow(entry,turn){
 if(!entry?.linked)return{};
 const over=()=>turn!==opening;   // something else was opened meanwhile: ask nothing any more
 const lost=()=>remember({...entry,linked:false},null);   // brings back Update
 const link=near.get(entry.id)||await fileOf('link:'+entry.id);if(!link?.getFile){await lost();return{}}
 const kept=`This is the copy of "${entry.title}" kept in this browser: `;
 try{
  // a handle kept from an earlier visit does not always answer
  let may=await Promise.race([link.queryPermission({mode:'read'}),new Promise(r=>setTimeout(r,1500))]);
  if(!may){await lost();return{}}
  if(over())return{};
  if(may==='prompt'&&navigator.userActivation?.isActive)may=await link.requestPermission({mode:'read'});   // browsers only ask after a click
  if(may!=='granted')return{note:kept+'it was not allowed to read the file.'};
  const file=await link.getFile();if(stampOf(file)===entry.stamp)return{};
  const got=await receive(file);if(over())return{};
  if(got.pkg?.manifest.adventure.id!==entry.id)return{note:kept+'the file now holds something else.'};
  return await fits(got.pkg,entry)?{...got,file,handle:link}:{};
 }catch(e){
  if(e.name==='NotFoundError'){near.delete(entry.id);await lost();return{note:kept+'the file is no longer where it was. Use Update on the start page to choose it again.'}}
  console.info('BWB could not read the newer file:',e);return{note:kept+'the newer file could not be read.'};
 }
}
/* a map that changed too much for its saves starts over, which is never done without asking */
const savedAs=entry=>{try{return Object.keys(localStorage).some(k=>!k.startsWith(TRIAL)&&k.endsWith(`:${entry.id}:v${entry.stateVersion}`))}catch{return false}};
const fits=async(pkg,entry)=>pkg.manifest.adventure.stateVersion===entry.stateVersion||!savedAs(entry)||confirmOpen(`The newer version of "${entry.title}" cannot use your saved progress and starts from the beginning. Continue with it, or cancel and keep the version you have.`);
/* Update on the start page: a newer file for one map of the list */
let updating=null;
async function chooseUpdate(entry){updating=entry;const got=await pick(false);if(got)updateMap(got[0]);else if(got===undefined)$('update-file').click()}
async function updateMap(file){
 const entry=updating;if(!file||!entry)return;
 const turn=beginOpen();
 try{
  const got=await receive(file),a=got.pkg?.manifest.adventure;if(turn!==opening)return;
  if(a?.id!==entry.id){notice(`That file is ${a?`"${a.title}"`:'an adventure'}, not "${entry.title}".`,[],true);return}
  if(!await fits(got.pkg,entry)||turn!==opening)return;
  notice(`Checking "${a.title}"…`);
  if(!await keepMap(got,turn))return;
  await showList();notice(`"${a.title}" is up to date.`);
 }catch(e){if(turn===opening)notice(e.name==='PackageError'?e.message:'The map could not be updated: '+e.message,[],true)}
}
/* Files from the browser's own picker, which also tells where they are. null: the person changed their mind; undefined: this browser has no such picker */
const links=new WeakMap();
async function pick(multiple){
 if(!window.showOpenFilePicker)return;
 try{
  const handles=await showOpenFilePicker({id:'bwb',multiple,types:[{description:'BWB maps and adventures',accept:{'application/octet-stream':multiple?['.bwb','.bwa']:['.bwb']}}]});
  return await Promise.all(handles.map(async h=>{const file=await h.getFile();links.set(file,h);return file}));
 }catch(e){return e.name==='AbortError'?null:undefined}
}
async function chooseFiles(){const got=await pick(true);if(got)openFiles(got);else if(got===undefined)$('file').click()}
const readMap=blob=>openPackage(blob,{version:framework.version,modules:Object.keys(library.modules),shared:h=>SHARED.has(h)});
/* one file from the person: checked, not yet kept */
async function receive(file){
 const no=m=>Object.assign(Error(m),{name:'PackageError'});
 if(/\.html?$/i.test(file.name))throw no('That is a standalone adventure page. Open it directly in the browser, or compile the adventure to a .bwb file.');
 if(/\.json$/i.test(file.name))throw no('That is not an adventure. To use a save file, open its adventure, then choose Import save in the Session tab of the DM window.');
 // a private copy: the file can be recompiled or moved while it is being played
 let blob;try{blob=new Blob([await file.arrayBuffer()])}catch{throw no('The file could not be read.')}
 if(!/\.bwa$/i.test(file.name))return{blob,file,pkg:await readMap(blob)};
 let raw;try{raw=JSON.parse((await blob.text()).replace(/^\uFEFF/,''))}catch{throw no('This file is not a .bwa adventure, or it is damaged.')}
 return{plan:readPlan(raw)};
}
const sameName=async pkg=>{const a=pkg.manifest.adventure,known=await entryOf(a.id);return!known||known.title===a.title||confirmOpen(`"${a.title}" has the same identity as "${known.title}", which you opened before. Continue to use its saved progress, or cancel and give the map its own id.`)};
/* a file from the person takes the place of the map of that id: the same map, and may its progress go on? */
const mayReplace=async pkg=>{if(!await sameName(pkg))return false;const known=await entryOf(pkg.manifest.adventure.id);return!known||fits(pkg,known)};
/* Puts a map on the shelf without playing it. The copy kept there may be the only one that works, so a new one replaces it only after
   it has started once, unseen. true, or false when something else was opened meanwhile; throws the reason in plain words */
async function keepMap({pkg,blob,file,handle},turn){
 const a=pkg.manifest.adventure,known=await entryOf(a.id),no=m=>Object.assign(Error(m),{name:'PackageError'});
 if(known)try{await unseen(pkg)}catch(e){throw no(`${e.message} The version you have was kept.`)}
 if(turn!==opening)return false;
 if(!await shelve(pkg,blob,blob.size,{file,handle:handle||await links.get(file),openedAt:known?.openedAt||Date.now()}))throw no(`This browser has no room to keep "${a.title}".`);
 return true;
}
/* files chosen or dropped, any number: one map opens at once; maps with an adventure, or for the one being made or played, are put on the shelf */
async function openFiles(files){
 files=[...files].filter(Boolean);if(!files.length)return;
 const turn=beginOpen(),got=[],problems=[];
 for(const f of files){
  try{got.push(await receive(f))}catch(e){if(e.name!=='PackageError')console.info('BWB could not read the file:',e);problems.push((files.length>1?f.name+': ':'')+(e.name==='PackageError'?e.message:'The adventure could not be opened: '+e.message))}
  if(turn!==opening)return;
 }
 const maps=got.filter(g=>g.pkg),plans=got.filter(g=>g.plan).map(g=>g.plan),trip=playing?.trip;
 if(maps.length===1&&!plans.length&&!problems.length&&!editing()&&!waiting?.maps.has(maps[0].pkg.manifest.adventure.id)&&!trip?.plan.places.some(p=>p.map===maps[0].pkg.manifest.adventure.id))return open(maps[0].blob,turn,{pkg:maps[0].pkg,source:{file:maps[0].file,handle:await links.get(maps[0].file)}});
 const kept=[];
 const had=new Set((await shelf()).map(e=>e.id));
 for(const m of maps){
  const a=m.pkg.manifest.adventure,ok=await mayReplace(m.pkg);if(turn!==opening)return;if(!ok)continue;
  try{if(await keepMap(m,turn))kept.push(a)}catch(e){problems.push(e.message)}
  if(turn!==opening)return;
 }
 for(const p of plans)if(!await keepPlan(p,(await entryOf(tripKey(p.id)))?.openedAt))problems.push(`This browser has no room to keep "${p.title}".`);
 if(turn!==opening)return;
 await showList();
 if(problems.length)refuse(problems.join(' '));
 if(editing()){
  // a map the adventure already names was only missing here: it is no new stop
  const more=kept.filter(a=>had.has(a.id)||!draft.places.some(p=>p.map===a.id));if(more.length)addToAdventure(more);else if(kept.length)drawEditor();
  if(plans.length&&!problems.length)notice(`"${plans.map(p=>p.title).join('", "')}" is now in your list.`);return}
 if(plans.length===1)return problems.length?undefined:openAdventure(plans[0].id);
 if(kept.some(a=>waiting?.maps.has(a.id)))return openAdventure(waiting.id);
 if(trip&&kept.some(a=>a.id===trip.plan.places.find(p=>p.id===trip.place).map))return travel(trip.plan,trip.state,trip.place,null);
 const names=[...kept,...plans].map(a=>a.title);if(names.length&&!problems.length)tell(names.length>1?`${names.length} files are now in your list.`:`"${names[0]}" is up to date.`);
}
function beginOpen(){
 cancelPrompt?.(false);cancelMount?.();notice('');
 return ++opening;
}
function confirmOpen(text){
 return new Promise(resolve=>{
  const finish=value=>{cancelPrompt=null;notice('');resolve(value)};
  cancelPrompt=finish;
  notice(text,[button('Continue',()=>finish(true),'bwb-button main'),button('Cancel',()=>finish(false),'bwb-button bwb-ghost')]);
 });
}
async function open(blob,turn,{cacheFile=true,pkg=null,trip=null,source=null,same=false}={}){
 const t0=performance.now();
 try{
  pkg??=await readMap(blob);
  const a=pkg.manifest.adventure;
  if(turn!==opening)return;
  if(!trip&&!same&&!await mayReplace(pkg)||turn!==opening)return;
  const page=await assemble(pkg);
  if(turn!==opening||!await mount(pkg,page,blob,t0,trip&&makeTrip(trip)))return;
  if(trip){tab.set(tripKey(trip.plan.id));await keepPlan(trip.plan);return true}
  const ok=await shelve(pkg,cacheFile?blob:null,blob.size,source||{});
  if(ok&&playing?.pkg===pkg)tab.set(a.id);
  return true;
 }catch(e){if(turn!==opening)return;console.info('BWB could not open the package:',e);refuse(e.name==='PackageError'?e.message:'The adventure could not be opened: '+e.message)}
 finally{if(pkg&&pkg!==playing?.pkg)releaseAssets(pkg)}
}
/* a wrong file must not end the game on screen */
let toastT=0;
function refuse(message){tell(message,true)}
function tell(message,error=false){
 if(!playing){notice(message,[],error);return}
 const t=$('toast');t.className=error?'error':'';t.textContent=message;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>{t.hidden=true},9000);
}
/* Keep declarative package content inert. */
function inert(v){
 if(Array.isArray(v))return v.map(inert);
 if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,inert(x)]));
 if(typeof v!=='string'||!v.includes('<'))return v;
 const t=document.createElement('template');t.innerHTML=v;
 for(const e of t.content.querySelectorAll('script,style,iframe,frame,object,embed,link,meta,base,form,template,animate,animateTransform,animateMotion,set,foreignObject'))e.remove();
 for(const e of t.content.querySelectorAll('*'))for(const a of [...e.attributes])
  if(/^on|^(srcdoc|srcset|action|formaction|ping)$/i.test(a.name)||/^(src|href|xlink:href)$/i.test(a.name)&&!/^(#|data:image\/|blob:)/i.test(a.value))e.removeAttribute(a.name);
 return t.innerHTML;
}
/* Package scripts are trusted: a map is as safe as the person who made it (references/runtime.md). */
/* the same page a standalone export contains, with two differences: artwork is read from the package, and the adventure's own
   code sits in a block, so a name the engine gains later can never clash with one the adventure already uses */
async function assemble(pkg){
 const{manifest:m,zip}=pkg,code={},safe=pkg.scripted?v=>v:inert;
 // only data is taken from adventure.json: code comes from the listed scripts and nowhere else
 const content=pkg.content&&safe({config:pkg.content.config,floors:pkg.content.floors.map(f=>({meta:f.meta,reuse:f.reuse===true,layout:f.layout})),
  rooms:pkg.content.rooms.map(r=>({room:r.room,links:r.links,notes:r.notes,sprites:(r.sprites||[]).map(({id,lazy})=>({id,lazy}))}))});
 for(const f of m.scripts){code[f]=await zip.text(f);
  try{new Function(f.startsWith('scripts/rooms/')?'meta':'','"use strict";'+(f.startsWith('scripts/rooms/')?code[f]:`{${code[f]}\n}`))}catch(e){throw Object.assign(Error(`"${m.adventure.title}" has an error in ${f}: ${e.message}`),{name:'PackageError'})}}
 const own=content?modularSource({...content,rooms:content.rooms.map(r=>({...r,code:code[`scripts/rooms/${r.room.id}.js`]}))}):code['scripts/adventure.js'];
 const sources=composeSources({framework,modular:!!content,assets:'HOST.assets',prepared:'HOST.prepared',data:zip.has('data.json')?`const DATA=${JSON.stringify(safe(await zip.json('data.json')))};`:'',
  artwork:artworkScripts(library.manifest,artworkModules(library.manifest,m.requires.modules),library.bindings,id=>library.modules[id]),
  source:`{\n${code['scripts/library.js']||''}\n${own}\n${debug?'HOST.eval=code=>eval(code);\n':''}}`});
 pkg.assets={};for(const f of zip.names.filter(n=>n.startsWith('assets/')))pkg.assets[f.slice(7).replace(/\.\w+$/,'')]=URL.createObjectURL(new Blob([await zip.bytes(f)],{type:'image/'+f.split('.').pop().replace('jpg','jpeg')}));
 return composePage(framework,{title:m.adventure.title,css:zip.has('style.css')?await zip.text('style.css'):'',revision:framework.version+'|'+m.adventure.build,sources});
}
const releaseAssets=pkg=>{if(!pkg?.assets)return;for(const u of Object.values(pkg.assets))URL.revokeObjectURL(u);pkg.assets=null};
function preparedOf({zip,art}){
 const read=async h=>{const f=`art/${h}.${art.files[h]}`;return zip.has(f)?new Blob([await zip.bytes(f)],{type:'image/'+art.files[h]}):sharedImage(h)};
 return{version:2,tilesBaked:art.tilesBaked,tileLevels:art.tileLevels,records:art.records,stamps:art.stamps,read};
}
function mount(pkg,page,blob,t0,trip=null){
 const{manifest:{adventure:a}}=pkg,frame=document.createElement('iframe'),title=trip?trip.plan.title:a.title;
 const candidate={id:a.id,trip,frame,pkg,blob,mounted:false},previous=playing;
 if(previous)try{previous.frame.contentWindow.eval('store()')}catch{}
 frame.className='adventure-frame staging';frame.title=a.title;frame.allow='fullscreen';frame.inert=true;
 if(previous)previous.frame.inert=true;
 return new Promise((resolve,reject)=>{
  const settle=()=>{
   clearTimeout(timer);cancelMount=null;
   if(previous)previous.frame.inert=false;
  };
  const discard=()=>{settle();frame.bwbHost=null;frame.remove()};
  const failed=message=>{discard();reject(Object.assign(Error(`"${a.title}" could not start: ${message}`),{name:'PackageError'}))};
  const timer=setTimeout(()=>failed('Startup timed out.'),60000);
  cancelMount=()=>{discard();resolve(false)};
  frame.bwbHost={document,staging:true,diag:query.get('diag')==='1',assets:pkg.assets,prepared:preparedOf(pkg),trip,
   leave:()=>{if(playing===candidate)leave()},acceptDrops,
   failed:message=>{if(frame.bwbHost?.staging)failed(message)},
   ready(){
    if(!frame.bwbHost?.staging)return;
    settle();
    // the next map of the same adventure takes over the DM window, which stays open
    if(trip&&previous?.trip?.plan.id===trip.plan.id)try{trip.adopt=previous.frame.contentWindow.eval('releaseDM()')}catch(e){console.info('BWB: the DM window could not be kept',e)}
    if(previous)unmount(previous);
    waiting=null;playing=candidate;if(trip){trip.state.place=trip.place;trip.store()}
    candidate.mounted=true;
    candidate.openMs=Math.round(performance.now()-t0);
    frame.bwbHost.staging=false;frame.id='adventure';frame.classList.remove('staging');frame.inert=false;
    document.body.classList.add('playing');document.title=title;frame.contentWindow.focus();
    resolve(true);
   },
   reopen:()=>trip?travel(trip.plan,trip.state,trip.place,null):open(blob,beginOpen(),{cacheFile:false})};
  frame.onload=()=>acceptDrops(frame.contentWindow);
  frame.srcdoc=page;document.body.append(frame);
 });
}
/* save, stop and forget the adventure on screen */
function unmount(p){
 try{p.frame.contentWindow.eval('disposeAdventure()')}catch(e){console.info('BWB: the adventure did not close cleanly',e)}
 releaseAssets(p.pkg);
 p.frame.bwbHost=null;p.frame.remove();
}
function leave(){
 beginOpen();
 const p=playing;if(!p)return;playing=null;unmount(p);
 tab.clear();document.body.classList.remove('playing');document.title='BWB Runtime';showList();
}
function acceptDrops(w){
 const over=on=>document.body.classList.toggle('over',on),files=e=>[...(e.dataTransfer?.types||[])].includes('Files');
 w.addEventListener('dragover',e=>{if(files(e)){e.preventDefault();over(true)}});
 w.addEventListener('dragleave',e=>{if(!e.relatedTarget)over(false)});
 w.addEventListener('drop',e=>{if(!files(e))return;e.preventDefault();over(false);
  // where each file is, asked while the drop still lasts. The copy belongs to this page: the original dies with the frame it was dropped on
  const dropped=[...e.dataTransfer.files],items=[...e.dataTransfer.items].filter(i=>i.kind==='file');
  dropped.forEach((f,i)=>{const h=items[i]?.getAsFileSystemHandle?.();if(h)links.set(f,h.then(structuredClone).catch(()=>null))});
  openFiles(dropped)});
}
acceptDrops(window);
$('open').onclick=chooseFiles;
$('update-file').onchange=()=>{const f=$('update-file').files[0];$('update-file').value='';updateMap(f)};
$('file').onchange=()=>{const f=[...$('file').files];$('file').value='';openFiles(f)};
$('create').onclick=()=>editAdventure(null);
for(const id of ['guide','about'])$('show-'+id).onclick=() => $(id).showModal();
$('runtime-version').textContent='v'+framework.version;
$('package-format').textContent=BWB_SCHEMA;
$('copyright-year').textContent=new Date().getFullYear();
window.BWB_RTE={version:framework.version,schema:BWB_SCHEMA,api:BWB_API,get playing(){return playing},open:f=>openFiles([f].flat()),openRecent,leave,pictures:picturesOf};
const again=tab.get();
showList().then(()=>{if(again)openRecent(again)}).finally(()=>{window.BWB_RTE_READY=true});
