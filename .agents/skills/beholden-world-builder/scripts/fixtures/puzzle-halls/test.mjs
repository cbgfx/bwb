// Every puzzle: the solution, wrong answers, and what the DM can do. Its rules are also tried in every combination.
export default async d=>{
 const ev=s=>d.ev(s),solved=id=>ev(`ALL.rooms.${id}.solved`),still=()=>d.rest(900);
 const at=async id=>JSON.parse(await ev(`JSON.stringify((h=>[h.x,h.y])(allHits().find(h=>h.id==='${id}')))`)),carry=async(id,x,y)=>{const[a,b]=await at(id);await d.drag(id,x-a,y-b);await still()};
 // weights: a level scale with a weight left over is no solution
 await carry('weight0',200,300);await carry('weight2',200,300);await carry('weight3',460,300);d.check('level, but not all weights',await ev("roomState('scales').on.filter(Boolean).length===3")&&!await solved('scales'));
 await carry('weight1',900,430);d.check('a weight dropped elsewhere goes home',await ev("roomState('scales').on[1]===null"));
 await carry('weight1',460,300);d.check('4 against 6 is not level',!await solved('scales'));
 await carry('weight2',460,300);await carry('weight3',200,300);d.check('1 and 4 against 2 and 3 opens the niche',await solved('scales'));
 // chimes: a mistake clears the order and doubles the next damage, up to 8 dice
 for(const n of[2,0,1]){await d.tap('bowl'+n);await d.rest(250)}d.check('a wrong note clears the order',await ev("roomState('chimes').played.length===0&&roomState('chimes').fails===1"));
 await d.tap('bowl0');await d.rest(250);d.check('the second mistake deals twice as much',/2d6/.test(await ev('ALL.log[0].html')),await ev('ALL.log[0].html'));
 for(let i=0;i<4;i++){await d.tap('bowl0');await d.rest(250)}d.check('never more than 8 dice',/: 8d6 thunder.*8d6\./.test(await ev('ALL.log[0].html')),await ev('ALL.log[0].html'));
 for(const n of[2,0,3,1]){await d.tap('bowl'+n);await d.rest(250)}d.check('the right order still opens it',await solved('chimes'));
 // statues
 await carry('statue0',1380,275);await carry('statue1',1530,270);d.check('two plates are not enough',!await solved('statues'));await carry('statue2',1690,262);d.check('three are',await solved('statues'));
 // pipes: turn them one by one
 d.check('at first the water stops',!await solved('pipes'));for(const[i,n]of[[0,2],[1,1],[2,3],[3,3],[4,2],[5,2]])for(let k=0;k<n;k++){await d.tap('pipe'+i);await d.rest(250)}d.check('joined pipes reach the drain',await solved('pipes'));
 // the DM counts the rounds; the lever lets the water out
 for(let i=0;i<4;i++){await ev("BWB_MECH.act('water','next');0");await d.rest(400)}d.check('four rounds fill the room',await ev("roomState('flood').mech.water.at==='over'"));await d.shot('flood');
 await d.tap('mech-drain');await d.rest(600);d.check('the lever empties it',await ev("roomState('flood').mech.water.at==='dry'"));
 // traps
 for(const t of['pit','rune','plate']){d.check(t+' cannot be clicked',!await ev(`allHits().some(h=>h.id==='mech-${t}')`));await ev(`BWB_MECH.act('${t}','set','found');0`);d.check(t+' can be found without going off',await ev(`roomState('traps').mech['${t}-seen'].at==='seen'&&roomState('traps').mech.${t}.at==='found'`));await ev(`BWB_MECH.act('${t}','set','sprung');0`)}
 await d.rest(900);await d.shot('solved');
};
