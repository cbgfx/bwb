// One piece of furniture as room.json holds it, with the light it gives. tower.mjs and bastion.mjs both furnish their rooms with it.
import {FLAT} from './check-layout.mjs';
// what nobody would move, burn or search lies in "placements"; the rest are "objects" the DM can use
const STAND=/^(starFloor|floatingSteps|flyingBooks|flyingCarpet|tree|bush|standingStone|giantMushroom|glowcaps|rock|rockOutcrop|flowers|fern|hedge|topiary)$/;
/* what is left of box one when box two is taken out of it */
export const without=([x,y,w,h],[a,b,c,d])=>{const l=Math.max(x,a),t=Math.max(y,b),r=Math.min(x+w,a+c),u=Math.min(y+h,b+d);return r<=l||u<=t?[[x,y,w,h]]:[[x,y,w,t-y],[x,u,w,y+h-u],[x,t,l-x,u-t],[r,t,x+w-r,u-t]].filter(q=>q[2]>0&&q[3]>0)};
export const n1=v=>Math.round(v*10)/10,n3=v=>{while(v>Math.PI)v-=2*Math.PI;while(v<=-Math.PI)v+=2*Math.PI;return Math.round(v*1000)/1000};
/* asset: its entry in the manifest. id(): makes the id, asked only when the piece needs one */
export function furnish(asset,x,y,rot,opt,id){
 const a=asset.id,item={asset:a,x:n1(x),y:n1(y),...(rot?{rot:n3(rot)}:{}),...(Object.keys(opt).length?{options:opt}:{})},c=Math.cos(rot),s=Math.sin(rot),at={x:n1(x),y:n1(y)};
 const lamp=a==='wallTorch'?{x:n1(x-s*20),y:n1(y+c*20),radius:340,power:1,flame:true}
  :/^(oilLamp|candles)$/.test(a)?{...at,radius:270,power:.8,flame:.45,name:asset.name}
  :asset.light==='glass'?{...at,radius:330,power:.9,name:asset.name,glow:'#ffd9a0',color:[1,.85,.63]}
  :asset.light==='flame'?{...at,radius:360,power:1,flame:true}:null;
 return FLAT.test(a)||STAND.test(a)||!/prop$/.test(asset.type)?{list:'placements',item,lamp}:{list:'objects',item:{id:id(),name:asset.name,...item},lamp};
}
