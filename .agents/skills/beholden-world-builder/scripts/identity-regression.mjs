// Culture, geography and context: the library agrees with itself, the nearest level wins, a bad field is refused, a brief puts function first,
// the map test names what is odd, and nothing of it reaches a package.
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {identityLibrary,resolveIdentity,checkIdentityFields,checkIdentity,brief,misfit,placeOf} from './identity.mjs';
import {plans,checkPlan} from './plan.mjs';
import {readAdventure,adventureContent} from './adventure.mjs';import {bake} from './bake.mjs';import {testArtifacts} from './test-artifacts.mjs';
const out=testArtifacts('identity'),L=identityLibrary(),here=n=>fileURLToPath(new URL('./fixtures/'+n,import.meta.url)),json=f=>JSON.parse(fs.readFileSync(f,'utf8')),save=(f,o)=>fs.writeFileSync(f,JSON.stringify(o,null,1));
let n=0;const ok=(name,v,info='')=>{n++;assert.ok(v,name+(info?': '+(typeof info==='string'?info:JSON.stringify(info)):''));console.log('PASS  '+name)};
/* ---- the library */
const wrong=[],asset=(id,where)=>{const a=L.manifest.get(id);if(!a)wrong.push(where+' names an unknown asset '+id);return a},option=(id,k,v,where)=>{const a=asset(id,where),p=a?.parameters[k];if(a&&!p)wrong.push(`${where}: ${id} has no option ${k}`);
 else if(p?.kind==='enum'&&!a.type.startsWith('legacy')&&!p.values.some(x=>JSON.stringify(x)===JSON.stringify(v)))wrong.push(`${where}: ${id}.${k} cannot be ${JSON.stringify(v)}`)};
for(const[kind,set]of[['cultures',L.cultures],['geographies',L.geographies],['contexts',L.contexts]])for(const[name,p]of Object.entries(set)){
 if(p.home&&!Object.hasOwn(L.geographies,p.home))wrong.push(name+' lives in unknown country');
 for(const key of['prefer','plants','add','avoid'])if(Array.isArray(p[key]))for(const id of p[key])asset(id,`${kind}.${name}.${key}`);
 for(const[id,o]of Object.entries(p.options??{}))for(const[k,v]of Object.entries(o))option(id,k,v,`${kind}.${name}`);
 for(const key of kind==='cultures'?['summary','structure','craft','ornament','layout']:kind==='geographies'?['summary','building','exterior','ground','plants']:['kind','summary','craft','layout'])if(!p[key])wrong.push(`${kind}.${name} says nothing about ${key}`)}
for(const[id,t]of Object.entries(L.assets)){asset(id,'assets');for(const k of['cultures','geographies','contexts'])for(const v of t[k]??[])if(!Object.hasOwn(L[k],v))wrong.push(`${id}: unknown ${v}`);
 for(const[k,vs]of Object.entries(t.options??{}))for(const[v,who]of Object.entries(vs)){option(id,k,v,'assets');for(const c of who)if(!Object.hasOwn(L.cultures,c))wrong.push(`${id}: unknown ${c}`)}}
for(const id of L.ornaments)asset(id,'ornaments');for(const[name,s]of Object.entries(L.places))for(const need of s.needs??[])for(const id of need.split('|'))asset(id,'needs of '+name);
ok('every profile, tag and need names real assets and real options',!wrong.length,wrong);
const own=[];for(const[c,p]of Object.entries(L.cultures))for(const id of p.prefer){const bad=misfit(id,resolveIdentity({map:{culture:c}}),p.options?.[id]);if(bad&&/suits|its/.test(bad))own.push(`${c} prefers ${id}, which ${bad}`)}
ok('no culture prefers what does not suit it',!own.length,own);
const lost=[];for(const[name,s]of Object.entries(L.places))if(s.needs)for(const c of Object.keys(L.cultures))for(const m of brief(name,resolveIdentity({map:{culture:c}})).missing)lost.push(`${c} ${name}: ${m}`);
ok('whoever runs a trade, the library has what the trade needs',!lost.length,lost);
/* ---- inheritance */
const map={culture:'human',geography:'desert',context:['wealthy'],place:'town',exceptions:[{asset:'globe',why:'the mayor travels'}]},smithy={culture:['dwarf','human'],place:'blacksmith',exceptions:[{asset:'orrery',why:'a debt'}]};
const r=resolveIdentity({map,building:smithy,room:{context:['wealthy','abandoned']}});
ok('a building replaces the people and keeps the land',r.culture.join()==='dwarf,human'&&r.geography==='desert');
ok('a room replaces the context, exceptions add up',r.context.join()==='wealthy,abandoned'&&r.exceptions.length===2&&r.place==='blacksmith');
ok('a floor may lie in other country',resolveIdentity({map,floor:{geography:'underdark'}}).geography==='underdark');
const plain=resolveIdentity();ok('nothing said: human, temperate',plain.culture.join()==='human'&&plain.geography==='temperate'&&!plain.context.length);
ok('no land named: a people is at home, a guest in a town is not',resolveIdentity({map:{culture:'dwarf'}}).geography==='mountain'&&resolveIdentity({map:{culture:'drow'}}).geography==='underdark'&&resolveIdentity({map:{culture:'human'},building:{culture:'dwarf'}}).geography==='temperate'&&resolveIdentity({map:{culture:'dwarf',geography:'desert'}}).geography==='desert');
ok('two words for one place',placeOf('blacksmith')==='smithy'&&placeOf('Smithy')==='smithy');
for(const[what,o,level,say]of[['an unknown people',{culture:'martian'},'map',/unknown culture/],['a misspelt field',{cultures:['elf']},'map',/no field cultures/],['geography on a building',{geography:'arctic'},'building',/belongs to the map/],['a floor with a culture',{culture:'elf'},'floor',/only say its geography/],['an exception without a reason',{exceptions:[{asset:'throne'}]},'room',/a why/],['an unknown place',{place:'spaceport'},'map',/unknown place/]])
 {assert.throws(()=>checkIdentityFields(o,level,'here'),say);ok('refused: '+what,true)}
/* ---- what suits */
const dwarf=resolveIdentity({map:{culture:'dwarf',geography:'mountain'}}),b=brief('smithy',dwarf);
ok('a dwarven smithy has all a smithy needs, dwarven where the library can',b.needs.every(x=>x.use)&&b.needs.find(x=>x.use==='forge').look.make==='monolith'&&b.leave.every(x=>x.bad));
ok('the plain pieces are named, not hidden',b.plain.includes('bellows'));
const bakery=brief('bakery',dwarf);ok('a dwarven bakery is a bakery',bakery.needs.some(x=>x.use==='stoneOven')&&!bakery.needs.some(x=>/anvil|forge/.test(x.use)));
ok('a look may belong to a people while the thing does not',/dwarf/.test(misfit('forge',plain,{make:'monolith'}))&&misfit('forge',plain,{})===null);
ok('a throne in a hovel is named, in a palace not',/speaks of/.test(misfit('throne',resolveIdentity({map:{context:['impoverished']}})))&&misfit('throne',resolveIdentity({map:{context:['royal','abandoned']}}))===null);
ok('a gilded chair in a hovel is named, in a palace not',/royal make/.test(misfit('chair',resolveIdentity({map:{context:['impoverished']}}),{quality:'royal'}))&&misfit('chair',resolveIdentity({map:{context:['royal']}}),{quality:'royal'})===null);
for(const[context,bed,quality]of[['impoverished','wornBed','poor'],['common','bed',undefined],['wealthy','fourPosterBed','wealthy'],['royal','royalBed','royal']]){const h=brief('home',resolveIdentity({map:{context:[context]}})),b=brief('bedroom',resolveIdentity({map:{context:[context]}}));
 ok(`${context}: the bed and the furniture of that rank come first`,h.needs[0].use===bed&&b.suits.find(x=>x.id==='wardrobe').look.quality===quality,[h.needs[0].use,b.suits.find(x=>x.id==='wardrobe')])}
ok('an exception with its reason is left in peace',misfit('orrery',{...resolveIdentity({map:{culture:'orc'}}),exceptions:[{asset:'orrery',why:'loot'}]})===null&&misfit('orrery',resolveIdentity({map:{culture:'orc'}}))!==null);
/* ---- a map: checked, and packed without a trace */
const bare=path.join(out,'bare'),told=path.join(out,'told');for(const d of[bare,told])fs.cpSync(here('declared-hall'),d,{recursive:true});
const cfg=json(told+'/adventure.json'),first=cfg.rooms[0].id;cfg.identity={culture:['orc'],geography:'swamp',context:['common'],place:'smithy'};cfg.buildings={annex:{name:'Annex',culture:['elf']}};cfg.floors[0].identity={geography:'underdark'};save(told+'/adventure.json',cfg);
const room=json(`${told}/rooms/${first}/room.json`);room.building='annex';room.identity={context:['ruined'],place:'bakery'};save(`${told}/rooms/${first}/room.json`,room);
assert.deepEqual(adventureContent(readAdventure(told)),adventureContent(readAdventure(bare)));ok('identity never reaches what is packed',true);
const[x,y]=await Promise.all([bare,told].map(d=>bake(d,d+'.bwb',{quiet:true})));void x;void y;ok('the package is the same, byte for byte',fs.readFileSync(bare+'.bwb').equals(fs.readFileSync(told+'.bwb')));
const look=checkIdentity(told);ok('the map test names a bakery without its oven',look.some(s=>/a bakery without stoneOven/.test(s)),look);ok('a map without identity is left in peace',!checkIdentity(bare).length);
room.identity.place='treasury';save(`${told}/rooms/${first}/room.json`,room);{const l=checkIdentity(told);ok('a place nobody knows is named, not stumbled over',l.some(s=>/unknown place treasury/.test(s)),l)}room.identity.place='bakery';save(`${told}/rooms/${first}/room.json`,room);
cfg.buildings={};save(told+'/adventure.json',cfg);assert.throws(()=>readAdventure(told),/unknown building/);ok('refused: a room in an unknown building',true);
/* ---- the plan of a building, measured */
const door=(x,y,rot=0)=>({id:'d'+x+y,kind:'door',x,y,rot}),bit=(asset,x,y,options)=>({id:asset+x+y,asset,x,y,options});
// a street along y 600, rooms above it. rooms: {id:[area,things,building,lamps]}
const drawn=(b,rooms)=>{const d=fs.mkdtempSync(path.join(out,'plan-'));fs.mkdirSync(d+'/rooms');save(d+'/adventure.json',{floors:[{id:'g'}],buildings:b,rooms:['street',...Object.keys(rooms)].map(id=>({id,floor:'g'}))});
 for(const[id,[area,objects,building,lamps]]of Object.entries({street:[[0,600,2400,300],[]],...rooms})){fs.mkdirSync(d+'/rooms/'+id);save(d+'/rooms/'+id+'/room.json',{area,objects,building,lamps})}return d};
const said=(b,rooms)=>checkPlan(drawn(b,rooms)).join(' | '),one=(context,more={})=>({h:{context:[context].flat(),...more}}),bedAndStove=[bit('bed',100,350),bit('kitchenCounter',300,350),door(200,600)];
ok('one room for everything suits the poor',said(one('impoverished'),{a:[[0,300,360,300],bedAndStove,'h']})==='');
const grand=said(one('wealthy'),{a:[[0,300,360,300],bedAndStove,'h']});ok('the same room is no plan for the wealthy',/a room for each use/.test(grand)&&/bedroom and kitchen/.test(grand),grand);
const row={a:[[0,300,360,299],[bit('bed',100,350),door(200,600)],'h'],b:[[0,0,360,299],[bit('bed',100,60),door(200,300)],'h']};
ok('a bedroom behind a bedroom is named',/b is reached only through a bedroom/.test(said(one('common'),row)));
row.a[1][0]=bit('longTable',100,350);ok('behind a living room it is not',said(one('common'),row)==='');
ok('the doors lead where they are',plans(drawn(one('common'),row))[0].depth.b===2);
{const p=plans(drawn(one('common'),{a:[[1000,-900,360,300],[door(1180,-600)],'h']}))[0];ok('a door to the open counts as a way in where the map has no room outside',p.depth.a===1&&p.ways===1,p)}
const fallen=(x,y)=>[0,1,2].map(i=>bit('rubble',x+i*20,y)),ruin=(x,y,past)=>said(one('ruined',{past}),{a:[[0,0,600,599],[...fallen(x,y),door(300,600)],'h']}),from={broke:{from:'northeast',how:'fire'}};
ok('a ruin says what broke it',/not by what/.test(ruin(500,60)));ok('damage lies on the side it came from',ruin(500,60,from)===''&&/broke from the northeast/.test(ruin(40,500,from)));
ok('nobody lights lamps in an abandoned house',/a flame burns/.test(said(one('abandoned'),{a:[[0,300,360,299],[door(200,600)],'h',[{x:9,y:9,flame:true}]]})));
ok('new owners need a name, a past and a use',/what was it before/.test(said(one('occupied'),{a:[[0,300,360,299],[door(200,600)],'h']}))&&said(one('occupied',{culture:['human','orc'],past:{was:'temple'}}),{a:[[0,300,360,299],[bit('orcBed',100,350),door(200,600)],'h']})==='');
ok('refused: a past nobody can read',[{was:'nowhere'},{broke:{from:'up',how:'x'}},{then:1}].every(past=>{try{checkIdentityFields({past},'building','here')}catch{return true}return false}));
console.log(`ALL PASS identity (${n})`);
