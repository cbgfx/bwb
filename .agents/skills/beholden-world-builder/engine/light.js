/* ============================================================================
   LIGHT  (engine/light.js): WebGL material-aware lighting.
   Lighting maths is verbatim from the golden reference. Added: sprite rotation,
   sprite alpha, a configurable ambient colour, and a registry of shader effects.
   ========================================================================== */
const NL=32;                                    // lights per frame (shader cost grows with this)
const gl=$('gl').getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:true});
if(!gl)throw Error('This browser cannot draw maps: its graphics (WebGL) are switched off or not available.');
/* A graphics driver that restarts takes every picture with it. The map is opened again where it was, instead of staying black */
$('gl').addEventListener('webglcontextlost',e=>{if(!ready||storeLocked)return;e.preventDefault();store()});
$('gl').addEventListener('webglcontextrestored',()=>{if(!ready||storeLocked)return;if(HOST)HOST.reopen();else location.reload()});
/* CAM maps world units to the canvas: [left, top, 2/width, 2/height] of the part of the floor the canvas shows */
let CAM=[0,0,1/960,1/540],VIEWR=[0,0,W,H],LIGHTCULL=null;
const VS=`attribute vec2 p;uniform vec4 r,cam;uniform vec2 rot;varying vec2 uv,w;void main(){uv=p;vec2 q=(p-.5)*r.zw;w=r.xy+r.zw*.5+vec2(q.x*rot.x-q.y*rot.y,q.x*rot.y+q.y*rot.x);gl_Position=vec4((w.x-cam.x)*cam.z-1.,1.-(w.y-cam.y)*cam.w,0.,1.);}`;
const FS=`precision highp float;varying vec2 uv,w;uniform sampler2D A,M;uniform vec2 px;uniform highp vec2 rot;uniform vec4 clip;uniform sampler2D OC,SK;uniform vec4 LM[${NL}];uniform vec2 fsz;uniform float glow,amb,alpha,occ,sky,so,wet,snw,obj;uniform vec3 SD,SC,MD,MC,KC;uniform vec3 ambc,LP[${NL}],LC[${NL}];uniform float LR[${NL}];
float h(vec2 o){return texture2D(M,uv+o*px).r;}
float r2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(r2(i),r2(i+vec2(1,0)),f.x),mix(r2(i+vec2(0,1)),r2(i+vec2(1,1)),f.x),f.y);}
/* Snow lying on a surface of colour c and material m: its colour, and in k how much it covers. Only what is walked on takes it, ground and bridge decks: it is covered whole, shadows stay as blue
   shade, trodden earth shows in patches. Whatever stands above the ground (m.r is its height) or is an object of its own keeps its summer look: roofs, parapets, stalls, trees, props.
   Pale blue artwork is snow or ice already; what shines is water, ice or metal */
float lump(vec2 p){return vn(vec2(p.x*.8-p.y*.6,p.x*.6+p.y*.8)/15.)*.64+vn(vec2(p.x*.6+p.y*.8,p.y*.6-p.x*.8)/6.3)*.36;}
vec3 snowOn(vec3 c,vec3 m,out float k){
 float l=dot(c,vec3(.3,.55,.15)),low=(1.-smoothstep(.56,.61,m.r))*(1.-max(obj,so)),bare=(1.-smoothstep(.58,.82,m.g))*(1.-smoothstep(.03,.09,c.b-c.r)*smoothstep(.48,.58,l));
 float broad=vn(w/120.)*.6+vn(w.yx/47.)*.4,trod=smoothstep(.03,.09,c.r-c.g);vec3 snow=vec3(.8,.86,.95)*(.93+.12*broad);
 k=.97*mix(1.,.3+.7*smoothstep(.25,.31,lump(w*.8)),trod)*low*bare;
 return mix(vec3(.42,.52,.76),snow*mix(vec3(1.),vec3(.93,.95,.985),trod),smoothstep(.015,.13,l));}
void main(){if(w.x<clip.x||w.x>clip.z||w.y<clip.y||w.y>clip.w)discard;
vec4 a=texture2D(A,uv);if(a.a<.004)discard;vec3 m=texture2D(M,uv).rgb;
vec2 g=vec2(h(vec2(1.5,0))-h(vec2(-1.5,0)),h(vec2(0,1.5))-h(vec2(0,-1.5)))*3.2+vec2(h(vec2(5,0))-h(vec2(-5,0)),h(vec2(0,5))-h(vec2(0,-5)))*1.4;
g=vec2(g.x*rot.x-g.y*rot.y,g.x*rot.y+g.y*rot.x);
vec3 n=normalize(vec3(-g,1.));vec4 s=vec4(0.);if(sky>.5)s=so>.5?vec4(1.):texture2D(SK,clamp(w*fsz,.001,.999));float sh=m.g;if(sky>.5){float o=s.r;if(snw>.001){float k=0.;vec3 on=snowOn(a.rgb/max(a.a,.01),m,k);k*=o*snw*mix(1.,smoothstep(.55,.9,a.a),obj);a.rgb=mix(a.rgb,on*a.a,k);n=normalize(mix(n,vec3(0.,0.,1.),k*.6));}if(wet>.001){a.rgb*=1.-.3*wet*o;sh=max(sh,wet*o*.6);}}
vec3 L=ambc*amb*(1.-s.r)*(.72+.28*n.z+dot(n.xy,vec2(-.25,-.3)));vec3 sp=vec3(0.);
for(int i=0;i<${NL};i++){if(LR[i]<1.)break;vec3 d=LP[i]-vec3(w,m.r*34.);float l=length(d);if(l>=LR[i])continue;float f=1.-l/LR[i];f*=f;if(occ>.5&&so<.5&&LM[i].w>=0.){vec2 e=clamp((w-LM[i].xy)*LM[i].z,.001,.999);float fi=LM[i].w;vec2 q=(vec2(e.x,1.-e.y)+vec2(mod(floor(fi/4.),4.),floor(fi/16.)))/vec2(4.,2.);vec4 o=texture2D(OC,q);float ch=mod(fi,4.);f*=ch<.5?o.r:ch<1.5?o.g:ch<2.5?o.b:o.a;if(f==0.)continue;}d/=l;float k=max(dot(n,d),0.);L+=LC[i]*f*k;sp+=LC[i]*f*pow(max(dot(n,normalize(d+vec3(0,0,1))),0.),34.)*sh;}
if(sky>.5){L+=KC*s.r*(.72+.28*n.z+dot(n.xy,vec2(-.25,-.3)));L+=SC*s.g*max(dot(n,SD),0.)+MC*s.b*max(dot(n,MD),0.);sp+=(SC*s.g*pow(max(dot(n,normalize(SD+vec3(0,0,1))),0.),34.)+MC*s.b*pow(max(dot(n,normalize(MD+vec3(0,0,1))),0.),34.))*sh;}
vec3 c=a.rgb*L+sp*.55*a.a+a.rgb*m.b*glow;c=c/(1.+max(max(c.r,c.g),c.b)*.22)*1.16;
float lu=dot(c,vec3(.3,.59,.11));c=mix(vec3(lu),c,1.18);gl_FragColor=vec4(max(c,0.),a.a)*alpha;}`;

/* Shader effects. Each body sets `c` (light) and `a` (cover; 0 = purely additive).
   Available: uv 0..1 in the quad, w world position, size quad size, t seconds,
   c1 c2 c3 colours, k free parameter, and noise: ns() value, fb() fractal, f3() a coarse fractal read from
   a small texture (noiseTex), far cheaper, for soft washes over a large area.
   SK at w*fsz is the open sky (engine/sky.js): .r is 1 out of doors.
   Add new ones from a dungeon with EFFECTS.name = `...glsl...`. */
const EFFECTS={
 groundCover:`if(mk<.5)discard;a=1.;`,
 /* the shade under a spell on lying snow, and a dark edge where the spell ends (shadeSnow in engine/spells.js). p1: radius of a circle, or 0 and half the length and width of a box; softness of the edge. k how dark */
 snowShade:`vec2 d=abs((uv-.5)*size);float s=p1.x>0.?length(d)-p1.x:max(d.x-p1.y,d.y-p1.z);a=max(k*smoothstep(p1.w,-p1.w,s),.62*smoothstep(4.2,1.4,abs(s)))*texture2D(SK,clamp(w*fsz,.001,.999)).r;c=c1*a;`,
 veil:`float x=abs(uv.x-.5)*2.;vec2 q=vec2(x*1.6,uv.y*9.);float f=fb(q+vec2(t*.12,-t*.35)+fb(q*1.7+t*.2)*1.6);float v=pow(1.-abs(f*2.-1.),5.);float e=smoothstep(1.,.55,x)*smoothstep(0.,.03,uv.y)*smoothstep(1.,.97,uv.y);float core=pow(max(0.,1.-x),3.);c=(c1*(.5+f)+c2*v*1.25+c3*core*(.35+.35*f))*e;a=e*.92;`,
 mist:`float f=fb(w/260.+vec2(t*.03,t*.018))*fb(w/120.-vec2(t*.04,0.));f=smoothstep(.16,.55,f);vec2 d=uv*2.-1.;float e=smoothstep(1.,.72,abs(d.x))*smoothstep(1.,.8,abs(d.y));c=c1*f*e*.5;a=f*e*.2;`,
 water:`vec2 q=w/90.;vec2 o=vec2(fb(q+t*.11),fb(q+7.3-t*.09));float f=fb(q*1.3+o*1.9);float v=pow(1.-abs(fb(q*2.2+o*2.4+t*.06)*2.-1.),9.);float v2=pow(1.-abs(fb(q*1.1-o*1.7-t*.05)*2.-1.),12.);c=c1*(.45+f*.8)+c2*v*.55+c3*v2*.5;a=k;`,
 lava:`vec2 q=w/110.;vec2 o=vec2(fb(q+t*.05),fb(q+5.-t*.04));float f=fb(q*1.6+o*2.2);float v=smoothstep(.62,.36,f);float s=.85+.15*sin(t*1.7+f*20.);c=mix(c1,c2*s,v)+c3*pow(v,5.)*s;a=1.;`,
 portal:`vec2 d=uv*2.-1.;float r=length(d),g=atan(d.y,d.x);float f=fb(vec2(sin(g),cos(g))*1.6+r*4.-t*.7);float v=pow(1.-abs(sin(g*3.+r*9.-t*2.2+f*5.)),4.);float e=smoothstep(1.,.86,r);c=(c1*(.4+f)+c2*v*(1.-r*.5)+c3*pow(max(0.,1.-r),2.5)*1.5)*e;a=e*.95;`,
 shield:`vec2 d=uv*2.-1.;float r=length(d);vec2 q=uv*size/22.;q.x+=mod(floor(q.y),2.)*.5;vec2 u=fract(q)-.5;float hx=smoothstep(.36,.5,max(abs(u.x),abs(u.y)));float e=smoothstep(1.,.97,r);float rim=smoothstep(.72,1.,r)*e;c=(c2*rim*(.8+.2*sin(t*3.))+c1*hx*(.35+.4*fb(uv*6.+t*.4)))*e;a=.1*e;`,
 rays:`vec2 d=uv*2.-1.;float r=length(d),g=atan(d.y,d.x);float v=.5+.5*sin(g*9.+t*.5)*sin(g*5.-t*.33);c=c1*pow(max(0.,1.-r),1.6)*(.35+v);a=0.;`,
 smoke:`float x=uv.x,y=abs(uv.y-.5)*2.;float wd=.1+x*.75;float e=smoothstep(1.,0.,y/wd)*smoothstep(0.,.04,x)*smoothstep(1.,.35,x);vec2 q=uv*size/38.-vec2(t*.9,0.);float f=fb(q+vec2(fb(q*.7+t*.2),fb(q*1.3-t*.15))*1.6);float d=e*smoothstep(.42,.8,f+.2*(1.-x));c=c1*d*k;a=d*k;`,
 caustics:`vec2 q=w/70.;float v=pow(1.-abs(fb(q+vec2(fb(q+t*.2),fb(q-t*.17))*1.8)*2.-1.),10.);vec2 d=uv*2.-1.;c=c1*v*smoothstep(1.,.5,length(d));a=0.;`,
 fire:`vec2 d=uv*2.-1.;d.y-=.12;float up=max(0.,-d.y);vec2 q=vec2(d.x*2.4+k,d.y*1.9+t*2.6);float n=fb(q)*.65+fb(q*2.1+vec2(0.,t*1.3))*.35;float r=length(vec2(d.x*(1.+up*1.1),d.y*(d.y<0.?.62:1.9)));float f=clamp(1.-r+(n-.5)*(.55+up*.9),0.,1.);f*=smoothstep(.0,.2,f)*smoothstep(0.,.22,uv.y)*smoothstep(1.,.78,uv.y)*smoothstep(0.,.18,uv.x)*smoothstep(1.,.82,uv.x);vec3 col=mix(c1,c2,smoothstep(.12,.45,f));col=mix(col,c3,smoothstep(.62,.97,f));c=col*smoothstep(.04,.3,f)*1.25;a=0.;`,
 /* mist and glow of a mechanism aura in one pass: p1.x mist and p1.y glow amount, c1 and c2 their colours. An aura can cover a whole floor */
 aura:`if(mk<.003)discard;vec2 d=uv*2.-1.;float m=smoothstep(.16,.55,f3(w/260.+vec2(t*.03,t*.018))*f3(w/120.-vec2(t*.04,0.)))*smoothstep(1.,.72,abs(d.x))*smoothstep(1.,.8,abs(d.y));float g=(.22+smoothstep(.28,.78,f3(w/190.+vec2(t*.022,-t*.017)))*(.55+.45*f3(w/75.-vec2(t*.01,t*.04))))*smoothstep(1.,.7,abs(d.x))*smoothstep(1.,.7,abs(d.y));c=c1*m*.5*p1.x+c2*g*.65*p1.y;a=m*.2*min(p1.x,1.);`,
 forceBarrier:`if(k<.5){float y=abs(uv.y-.5)*2.;float end=smoothstep(0.,.035,uv.x)*smoothstep(1.,.965,uv.x);vec2 q=vec2(uv.x*max(2.,size.x/54.),uv.y*2.6);float f1=fb(q+vec2(t*.26,-t*.18));float f2=fb(q*1.9+vec2(-t*.34,t*.22)+f1*1.4);float wave=sin(uv.x*size.x*.05-t*2.2+f1*5.4)*.5+.5;float pulse=pow(.5+.5*sin(uv.x*5.2-t*2.4+f1*2.),7.);float rib=pow(1.-abs(f2*2.-1.),4.2);float edge=smoothstep(.44,.95,y)*smoothstep(1.,.93,y);float body=smoothstep(1.,.20,y)*end;float core=smoothstep(.72,.0,y)*(.20+.30*wave*f1)*end;float shimmer=(.22+.44*f1+.48*rib)*body;c=(c1*(shimmer*.55+core*.45)+c2*(rib*.72+edge*.82+pulse*.55*body)+c3*(pow(edge,1.8)*.92+pulse*.65*edge+pow(rib,2.)*.38))*end;a=clamp((.13+.15*f1+.34*edge+.14*rib+.10*pulse)*body,0.,.68);}else{vec2 d=uv*2.-1.;float r=length(d),g=atan(d.y,d.x);float mask=smoothstep(1.,.955,r);vec2 q=w/66.+vec2(t*.12,-t*.09);float f1=fb(q+vec2(cos(g),sin(g))*.48);float f2=fb(q*1.8-vec2(t*.18,t*.14)+f1*1.3);float rib=pow(1.-abs(f2*2.-1.),4.5);float ripple=sin(r*15.-t*2.0+f1*4.5)*.5+.5;float pulse=pow(.5+.5*sin(g*2.-t*1.8+f1*2.5),6.)*smoothstep(.62,.96,r)*mask;float fresnel=pow(clamp(r,0.,1.),2.9)*mask;float rim=smoothstep(.79,.96,r)*mask;float baseRing=k>1.5?smoothstep(.90,.98,r)*mask:0.;c=(c1*(.16*f1+.40*fresnel)+c2*(.52*rim+.46*rib*fresnel+.20*ripple*fresnel+.48*pulse)+c3*(.88*pow(rim,1.7)+.52*baseRing+.55*pulse+.32*rib*rim))*mask;a=clamp((.05+.13*fresnel+.36*rim+.15*baseRing+.10*rib*fresnel+.08*pulse)*mask,0.,.68);}`,
 spellCloud:`if(k>1.5){float y=abs(uv.y-.5)*2.;float end=smoothstep(0.,.04,uv.x)*smoothstep(1.,.96,uv.x);vec2 q=vec2(uv.x*max(2.,size.x/42.),uv.y*2.4);float f=fb(q+vec2(t*.35,-t*1.4)+fb(q*1.6+t*.8)*1.2);float body=smoothstep(1.,.15,y)*end;float core=smoothstep(.65,.0,y)*body;c=(c1*(.45+.55*f)+c2*pow(f,1.4)*1.1+c3*core*pow(f,2.)*1.2)*body;a=clamp((.38+.52*f)*body,0.,.88);}else{vec2 d=uv*2.-1.;float r=length(d);float edge=smoothstep(1.,.58,r);vec2 q=w/78.+vec2(t*.08,-t*.05);float f1=fb(q+fb(q*1.4-t*.06)*1.1);float f2=fb(q*2.1+vec2(-t*.09,t*.07)+f1);float billow=smoothstep(.22,.82,f1*.65+f2*.45);a=clamp(edge*(.40+.48*billow)*k,0.,.86);c=(mix(c1,c2,billow)+c3*pow(billow,2.2)*.18)*a;}`,
 sleetStorm:`vec2 d=uv*2.-1.;float r=length(d),g=atan(d.y,d.x);float nEdge=fb(vec2(cos(g),sin(g))*2.2+vec2(t*.18,-t*.14));float mask=smoothstep(1.,.52,r+(nEdge-.5)*.22);vec2 swirl=vec2(cos(g+t*.45+r*2.4),sin(g+t*.45+r*2.4));float haze=fb(w/90.+swirl*.35+vec2(-t*.32,t*.18));float ca=.866,sa=.5;vec2 wp=vec2(w.x*ca+w.y*sa,-w.x*sa+w.y*ca);float s1=fb(vec2(wp.x/95.-t*2.6,wp.y/14.+haze*.9));float s2=fb(vec2(wp.x/58.-t*3.8,wp.y/9.-haze*.7));float streak=pow(smoothstep(.48,.92,s1),2.4)+pow(smoothstep(.54,.94,s2),2.8)*1.25;float flake=pow(smoothstep(.76,.96,ns(wp/13.+vec2(-t*4.5,t*1.4))),2.5)+pow(smoothstep(.78,.97,ns(wp/9.+vec2(-t*6.2,-t*1.1))),2.8);float frost=smoothstep(.25,.85,haze)*.32;a=clamp(mask*(.18+frost+streak*.46+flake*.52),0.,.84);c=(mix(c1,c2,clamp(haze+streak*.5,0.,1.))*a+c3*(streak*.42+flake*.78)*mask);`,
 voidStorm:`vec2 d=uv*2.-1.;float r=length(d),g=atan(d.y,d.x);float wisp=fb(vec2(cos(g),sin(g))*3.2+vec2(t*.25,-t*.21));float mask=smoothstep(1.,.64,r+(wisp-.5)*.20);vec2 q=w/68.+vec2(t*.12,-t*.09);float f1=fb(q+fb(q*1.6-t*.1)*1.2);float f2=fb(q*2.4+vec2(-t*.16,t*.13)+f1*1.4);float rim=smoothstep(.48,.92,r+(wisp-.5)*.16)*mask;if(k<.5){float rift=pow(smoothstep(.70,.95,f2),3.2)*smoothstep(.92,.25,r);float voidCore=smoothstep(.94,.42,r+(wisp-.5)*.14);a=clamp(mask*(.78+.20*voidCore),0.,.97);c=(c1*voidCore*.22+c2*rim*(.35+.55*f1)+c3*rift*1.35)*mask;}else{float vein=pow(1.-abs(f2*2.-1.),3.4)*smoothstep(.96,.18,r);float tide=smoothstep(.24,.84,f1*.6+f2*.4);a=clamp(mask*(.68+.26*tide),0.,.94);c=(mix(c1,c2,tide*.7+rim*.35)*a+c3*(vein*.85+rim*pow(wisp,1.6)*.45)*mask);}`,
 spiritAura:`vec2 d=uv*2.-1.;float r=length(d),g=atan(d.y,d.x);float mask=smoothstep(1.,.86,r);float dir=k<.5?-1.:1.;float ga=g-dir*t*1.15;vec2 q=vec2(cos(ga),sin(ga))*r*2.4+vec2(t*.18,-t*.15);float f1=fb(q+fb(q*1.8)*1.1);float band=smoothstep(.24,.72,r)*smoothstep(1.,.82,r);float outerRim=smoothstep(.82,.96,r)*smoothstep(1.,.94,r);float spiral=pow(.5+.5*sin(ga*6.+r*8.5-f1*4.5),3.2)*band;float wisps=pow(.5+.5*sin(ga*8.-r*3.2+f1*3.0),7.0)*smoothstep(.35,.88,r)*smoothstep(.98,.72,r);a=clamp((band*(.09+.14*f1)+outerRim*.34+spiral*.18+wisps*.42)*mask,0.,.78);c=(c1*(band*(.14+.22*f1)+outerRim*.45)+c2*(spiral*.55+outerRim*.55)+c3*(wisps*1.25+pow(outerRim,1.6)*.65))*mask;`,
 moonbeam:`vec2 d=uv*2.-1.;float r=length(d),g=atan(d.y,d.x);float mask=smoothstep(1.,.30,r);float shaft=smoothstep(.66,.08,r);vec2 q=w/34.+vec2(0.,-t*.38);float f1=fb(q+fb(q*1.7+t*.22)*1.1);float rays=pow(.5+.5*sin(g*7.+t*.6+f1*3.2),3.0)*smoothstep(.76,.18,r);float ring=smoothstep(.54,.63,r)*smoothstep(.72,.61,r)*(.55+.45*f1);float motes=pow(smoothstep(.74,.96,ns(w/11.+vec2(sin(t*.4)*2.,-t*1.8))),3.0)*shaft;a=clamp((mask*.16+shaft*(.24+.22*f1)+ring*.36+rays*.16+motes*.45),0.,.82);c=(c1*(mask*.28+shaft*.38)+c2*(ring*.75+rays*.52+shaft*f1*.48)+c3*(shaft*.55+motes*1.35+ring*.45));`
};
/* Generalised liquid (engine/mechanisms.js chooses the values from library/liquids.json): one surface for water, lava, acid,
   blood and magical liquids. c1 deep colour, c2 shallow colour, c3 highlight or emission, k opacity, amt presence;
   p1 flow x, flow y (world units/s), distortion, ripples; p2 reflection, emission, scale (viscosity), crust;
   p3 fill source x, y, front radius (0: whole region), depth 0..1. Always drawn with the region's mask, so it stays inside it. */
EFFECTS.liquid=`vec2 fl=p1.xy;float sc=max(p2.z,.25);vec2 q=(w-fl*t)/(95.*sc);vec2 o=vec2(fb(q+t*.07/sc),fb(q+7.3-t*.06/sc))*(.4+p1.z*1.6);float f=fb(q*1.3+o);float v=pow(1.-abs(fb(q*2.2+o*1.4+t*.05)*2.-1.),9.);float crust=p2.w*smoothstep(.40,.62,f);vec2 cl=floor(w/150.);float ph=fract(t*.28+hh(cl+9.17));vec2 cp=(cl+.2+.6*vec2(hh(cl),hh(cl+3.1)))*150.;float rd=length(w-cp)-ph*64.;float ring=exp(-rd*rd/9.)*(1.-ph)*p1.w;float sh=pow(smoothstep(.56,.82,fb(q*.6+o*.45+vec2(t*.015,0.))),3.)*p2.x;float d=clamp(p3.w,0.,1.);vec3 body=mix(c2,c1,d)*(.62+f*.55);float cov=p3.z<=0.?1.:1.-smoothstep(p3.z-48.,p3.z,length(w-p3.xy));float op=mix(k*(.45+.55*d),1.,crust);vec3 hot=c3*p2.y*(1.-crust)*(.55+.45*v+.25*sin(t*1.1+f*9.));c=(mix(body,c1*.55,crust)*op+c3*(v*.3*min(1.,p1.z)+sh*.75+ring*.7)*(1.-p2.y*.5)*op+hot)*cov;a=op*cov;if(p2.w>.01){vec2 g=(w-fl*t*mix(1.,.25,smoothstep(.8,1.,p2.w)))/(48.*sc);vec2 ip=floor(g),fp=fract(g);float d1=8.,d2=8.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 b=vec2(float(i),float(j));vec2 h2=vec2(hh(ip+b),hh(ip+b+17.31));vec2 r=b+.5+.42*sin(t*.07+6.2831*h2)-fp;float dd=dot(r,r);if(dd<d1){d2=d1;d1=dd;}else if(dd<d2){d2=dd;}}float e=sqrt(d2)-sqrt(d1),wob=fb(q*3.1+o*.6),wd=.035+.22*(1.-p2.w)+.05*wob+.2*smoothstep(.6,.82,fb(g*.3+3.1))+(1.-p2.w)*2.4*smoothstep(.44,.62,fb(vec2(g.x*.62-g.y*.12,g.y*.2)+7.7));float crk=1.-smoothstep(wd*.4,wd,e),heat=1.-smoothstep(0.,.32,e),tex=fb(w/9.);vec3 rock=c1*(.55+.9*tex)+vec3(.035,.026,.022)*tex;vec3 melt=mix(c2,c3,smoothstep(.3,.8,fb(q*1.7+o+t*.03)))*(.88+.12*sin(t*1.3+tex*11.));c=mix(rock+c2*heat*.45*p2.y,melt*(.8+.4*crk),crk)*cov;a=cov;}`;
/* Water that is painted into the floor (liquidGround) only needs what moves on it: slow bands of shade and thin bright lines, over a
   picture that is already lit. c3 their light, k their strength, p1 and p2 as in EFFECTS.liquid. A fraction of its cost */
EFFECTS.ripple=`if(mk<.01)discard;float sc=max(p2.z,.25);float go=length(p1.xy);vec2 al=go>.01?p1.xy/go:vec2(1.,0.);vec2 q=(vec2(dot(w,al),dot(w,vec2(-al.y,al.x)))-vec2(go*t,0.))/(95.*sc);vec2 o=vec2(f3(q*.8+t*.045),f3(q*.8+7.3-t*.04))*(.5+p1.z*1.5);float f=f3(q*.7+o*.5+t*.012);vec2 e=vec2(q.x*.8,q.y*2.1);float n=ns(e*1.5+o*1.9+t*.09)*.62+ns(e*3.1-o*1.3-t*.12)*.38;float m=ns(e*1.1-o*1.6+11.-t*.07)*.6+ns(e*2.4+o+5.+t*.1)*.4;float v=smoothstep(.93,.975,1.-abs(n*2.-1.))*smoothstep(.4,.62,f);float v2=smoothstep(.95,.985,1.-abs(m*2.-1.))*smoothstep(.62,.38,f);c=c3*((v*.27+v2*.18)*p1.w+p2.y*.18*smoothstep(.45,.7,f))*k;a=smoothstep(.58,.36,f)*.2*k;`;
/* A waterfall seen from above, over its picture: the lip at the top of the box, the curtain that falls ever faster, the foam boiling at its foot and
   the churned water that calms down in the pool. size: twice the reach to every side, so the box has room below the pool; k: half the height of the fall,
   p1.x half its width; c1 deep water, c2 bright water, c3 white, all already lit. p3.xy: 1 / size of the floor, when the mask covers the whole floor */
EFFECTS.cascade=`if(p3.x>0.)mk=texture2D(A,w*p3.xy).a;if(mk<.01)discard;vec2 l=(uv-.5)*size;float W=p1.x,y=(l.y+k)/(1.5*k),x=l.x/W;
float side=smoothstep(.85,.815,abs(x)),wob=(f3(vec2(l.x/15.,t*.9))-.5)*.16,foot=1.-smoothstep(-.02,.03,y-1.-wob*.4);float g=y*(.45+.55*y);
float s1=f3(vec2(l.x/5.5,g*k*.026-t*2.3)),s2=f3(vec2(l.x/2.6+9.,g*k*.05-t*4.1)),s3=f3(vec2(l.x/13.+3.,g*k*.018-t*1.5));
float white=smoothstep(.52,.7,s1)*.62+smoothstep(.57,.76,s2)*.5;vec3 body=mix(c1,c2,clamp(.3+y*.45+(s3-.5)*1.5,0.,1.));body=mix(c1,body,smoothstep(0.,.13,y));
vec3 fall=mix(body,c3,clamp(white*(.35+.75*y)*smoothstep(.02,.16,y)+smoothstep(.05,.0,abs(y-.06-wob*.35))*.3*smoothstep(.38,.62,s3),0.,1.));float fa=side*step(0.,y)*foot;
vec2 q=vec2(l.x,l.y-.5*k);float d=length(q/vec2(.93*W,.42*k));float n=f3(l/15.+vec2(t*.35,-t*1.1))*.6+f3(l/7.-vec2(t*.5,t*.9)+5.)*.4;
float bow=q.y/k+.1*x*x,near=smoothstep(.31,.17,abs(bow-.03)+(n-.5)*.34)*smoothstep(1.02,.86,abs(x)+(n-.5)*.2),lace=smoothstep(.055,.0,abs(f3(vec2(l.x/17.,l.y/17.-t*1.2)+n*.7)-.5))*smoothstep(1.05,.3,d)*step(0.,q.y);
float foam=clamp(near*(.9+.3*smoothstep(.4,.62,n)),0.,1.);vec3 fc=mix(c2,c3,smoothstep(.36,.58,n)*.65+.35);
c=fall*fa;a=fa;c=mix(c,c3,lace*.5);a=max(a,lace*.5);c=mix(c,fc,foam);a=max(a,foam);`;
/* A liquid on the boil, over its picture: bubbles that swell, each in a place of its own, and burst into a ring. c3 their light,
   p1.x the size of the largest in world units. */
EFFECTS.boil=`if(mk<.01)discard;for(int i=0;i<2;i++){float z=p1.x*(i==0?2.6:1.7);vec2 g=w/z+float(i)*7.37,cl=floor(g);float h=hh(cl+3.7),T=t*(.45+.5*h)+h*9.,n=floor(T),u=fract(T);vec2 s=cl+n*vec2(1.71,2.93);vec2 o=.5+(vec2(hh(s),hh(s+5.3))-.5)*.26;float sz=(.45+.55*hh(s+9.1))*.3*z,d=length(fract(g)-o)*z,on=step(.22,hh(s+2.2));float r=sz*smoothstep(0.,.8,u),live=on*step(u,.88);float body=live*smoothstep(r,r-.7,d),rim=live*smoothstep(1.1,.3,abs(d-r+.5))*step(1.,r);vec2 q=(fract(g)-o)*z+r*.36;float shine=live*step(1.6,r)*smoothstep(r*.3,r*.12,length(q));float pop=on*step(.88,u)*(1.-u)*8.*smoothstep(1.2,.2,abs(d-sz*(1.+(u-.88)*4.)));c=c*(1.-body*.3)+c3*(body*.24+pop*.6);a=max(a,body*.3);c*=1.-rim*.55;a=max(a,rim*.6);c+=vec3(shine*.95);a=max(a,shine*.95);}c*=k;a*=k;`;
/* The Astral Sea (a liquid preset with "surface":"nebula"): slow violet and blue gas, silver veils drawn out along the drift, and stars
   that stay where they are. No ripples: it is not water. Same parameters as EFFECTS.liquid. */
EFFECTS.nebula=`vec2 fl=p1.xy;float sc=max(p2.z,.25);vec2 q=(w-fl*t)/(430.*sc);vec2 o=vec2(fb(q+t*.010),fb(q*1.1+5.2-t*.008));float f=fb(q*1.5+o*(.6+p1.z*1.4));float g=smoothstep(.36,.64,fb(q*.8-o*.9+9.1));vec3 blue=vec3(c2.r*.34,c2.g*1.55,c2.b*1.04);vec3 body=mix(c1,mix(blue,c2,g),smoothstep(.30,.78,f)*.95);body*=.62+.62*smoothstep(.25,.8,f);vec2 z=mat2(.90,-.44,.44,.90)*q;float veil=smoothstep(.52,.80,fb(z*vec2(1.3,4.6)+o*1.7+3.7))*smoothstep(.34,.62,f);c=body+mix(blue,c3,.55)*veil*.34;for(int i=0;i<2;i++){float s=i==0?74.:31.;vec2 cl=floor(w/s+float(i)*17.);vec2 fr=fract(w/s+float(i)*17.)-.5;vec2 pt=(vec2(hh(cl),hh(cl+4.7))-.5)*.7;float d=length(fr-pt)*s,h=hh(cl+8.3);float on=step(i==0?.45:.62,h);c+=c3*on*exp(-d*d/(i==0?3.2:1.1))*(.55+.45*sin(t*(.4+h)+h*40.))*(i==0?1.:.6);}float cov=p3.z<=0.?1.:1.-smoothstep(p3.z-48.,p3.z,length(w-p3.xy));a=k*(.45+.55*clamp(p3.w,0.,1.))*cov;c*=a;`;
/* Soft shadow in the shape of a sprite (its alpha is the mask): how a raised mechanism shows its height from above.
   Not enumerable: it needs a sprite as its mask, so lists of effects (the gallery) leave it out and it compiles on first use.
   p1.x enlarges the sampled area (the quad is drawn that much larger), p1.y is the blur step in mask uv, k the darkness. */
Object.defineProperty(EFFECTS,'silhouette',{enumerable:false,value:`mk=1.;float s=0.;vec2 q=(uv-.5)*p1.x+.5;for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){vec2 z=q+vec2(float(i),float(j))*p1.y;s+=(z.x<0.||z.y<0.||z.x>1.||z.y>1.)?0.:texture2D(A,z).a;}a=k*s/25.;c=vec3(0.);`});
/* Rare ones: left out of the lists above, they compile the first time a map draws them.
   prism: crystal that breaks the light. Colours wander over the sprite in the mask, a bright sweep passes and small stars glint. c1 the hue it keeps, k how far the colours cover it.
   darkSwirl: a ring of living darkness that rolls round its middle, k its inner radius (0 to 1). c1 the dark, c2 its light, c3 the brightest threads. */
Object.defineProperties(EFFECTS,{prism:{value:`if(mk<.02)discard;float l=dot(texture2D(A,uv).rgb/mk,vec3(.3,.55,.15));vec2 d=uv*2.-1.;float r=length(d),g=atan(d.y,d.x);float n=f3(w/110.+vec2(t*.11,-t*.08));float h=r*1.3+sin(g*3.+t*.3)*.18+n*1.3-t*.1;vec3 s=mix(.5+.5*cos(6.2832*(h+vec3(0.,.33,.67))),c1,.34);float b=pow(.5+.5*sin(6.2832*(dot(d,vec2(.6,.8))*.9-t*.17+n*.6)),7.);vec2 q=w/44.,e=floor(q);float z=hh(e),st=pow(max(0.,sin(t*(.5+z)+z*40.)),26.)*step(.5,z);vec2 o=abs(fract(q)-.5-(vec2(hh(e+3.1),hh(e+7.7))-.5)*.5);st*=exp(-min(o.x,o.y)*46.)*exp(-max(o.x,o.y)*9.)*smoothstep(.12,.3,l);c=s*(l*1.35+.05)*(1.25*k+b*.95)+vec3(1.,.95,1.)*st*1.3;a=k;`},
darkSwirl:{value:`vec2 d=uv*2.-1.;float r=length(d);if(r>1.||r<k-.12)discard;float g=atan(d.y,d.x),ga=g-t*.42,gb=g-t*.75;vec2 u=vec2(cos(ga),sin(ga)),v=vec2(cos(gb),sin(gb));float n=f3(u*3.2+vec2(r*7.-t*.35,r*5.));float f=f3(u*(4.+r*3.)+vec2(n*3.4+t*.12,r*6.-n*2.6));float e=f3(v*(9.+r*5.)+vec2(f*3.,t*.3-r*4.));float y=r+(f-.5)*.3;float m=smoothstep(k-.02,k+.13,y)*smoothstep(1.,.74,y)*smoothstep(1.,.93,r);float arm=.5+.5*sin(3.*ga+r*13.+f*8.);float body=m*smoothstep(.2,.72,f*.62+arm*.42+e*.18);float th=pow(1.-abs(sin(2.*ga+r*10.+f*9.+e*1.6)),9.)*m,th2=pow(1.-abs(sin(3.*gb-r*8.+e*7.)),14.)*m;c=c1*body*(.35+e*.9)+c2*(th*(.35+e)+body*pow(e,3.)*.9)+c3*(th2*f*.9+th*pow(e,3.)*1.6);a=body*.86;`}});
/* mk is read before the body, so a body may sample the mask itself or set mk=1. p1..p3 are optional parameters (unused: zero) */
const fxShader=b=>`precision highp float;varying vec2 uv,w;uniform sampler2D A,N,SK;uniform float t,amt,k;uniform vec2 size,fsz;uniform vec3 c1,c2,c3;uniform vec4 p1,p2,p3;
float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+17.;a*=.5;}return s;}
float f3(vec2 p){return texture2D(N,p/32.).r;}
void main(){vec3 c=vec3(0.);float a=0.;float mk=texture2D(A,uv).a;${b}gl_FragColor=vec4(c*amt*mk,a*min(amt,1.)*mk);}`;

/* shaders are started early (progStart) and collected later (prog), so the GPU compiles them while the art is painted */
function progStart(fs,vs=VS){const p=gl.createProgram(),sh=[];for(const[t,s]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);gl.attachShader(p,o);sh.push(o)}gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);return{p,sh}}
/* A browser may hold the picture while an effect compiles, up to 200 ms each in Firefox and 700 for the liquid. So nothing is compiled while something
   on the map moves: there it shows as a stutter. The liquid is ready before a map that has one appears (openingEffects), perhaps behind a door;
   the effect of a spell when the DM picks it (warmSpell in engine/spells.js); the rest while the picture stands still. What is needed sooner compiles
   when it is drawn. STIRRING: water, flames or weather move in view (requestFrame in engine/core.js) */
let STIRRING=false;
const warmEffect=k=>{if(!PX[k]&&!PRE[k])PRE[k]=progStart(fxShader(EFFECTS[k]))};
const hasLiquid=()=>SCENES.some(s=>s.cfg?.liquids?.some(l=>needsLiquid(MECH_LIQUIDS[l.preset],true)))||BWB_MECH.presets('liquid').some(P=>needsLiquid(P));
function openingEffects(){if(hasLiquid())PX.liquid??=prog(fxShader(EFFECTS.liquid))}
function warmEffects(){
 const left=Object.keys(EFFECTS).filter(k=>k!=='liquid');
 const step=()=>{
  if(gl.isContextLost())return;
  if(document.hidden||dragging||panning||spellTarget||STIRRING||inMotion()||performance.now()-SCENE_ART.inputAt<1000){setTimeout(step,500);return}
  let k;while((k=left.shift())&&(PX[k]||PRE[k]));if(!k)return;
  warmEffect(k);setTimeout(step,500);
 };
 setTimeout(step,1000);
}
function prog(fs){const{p,sh}=typeof fs==='string'?progStart(fs):fs;if(!gl.getProgramParameter(p,gl.LINK_STATUS)){for(const o of sh)if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));throw Error(gl.getProgramInfoLog(p))}const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const k=gl.getActiveUniform(p,i).name;u[k.replace('[0]','')]=gl.getUniformLocation(p,k)}return{p,u}}
function tex(c){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);return t}
/* upload a painted layer, then free its canvases */
const sprite=L=>{
 const a=L.a.canvas,m=L.m?.canvas;
 const s={a:tex(a),m:m?tex(m):ZERO,w:a.width,h:a.height,mat:m&&[m.width,m.height]};   // mat: pixels of the material picture
 a.width=0;if(m)m.width=0;
 return s;
};
const freeSprite=s=>{if(s.uses){if(--s.uses)return false;s.pool.delete(s.share)}gl.deleteTexture(s.a);if(s.m!==ZERO)gl.deleteTexture(s.m);return true};
/* three octaves of value noise that repeat every 32 cells, made once: four reads of it replace some eighty hashes a pixel */
let NOISE=null;
function noiseTex(){
 if(NOISE)return NOISE;
 const S=256,d=new Uint8Array(S*S),h=(x,y,n)=>{let v=Math.imul(x+n*57,374761393)^Math.imul(y+n*131,668265263);v=Math.imul(v^v>>>13,1274126177);return((v^v>>>16)>>>0)/4294967295},m=(a,b,f)=>a+(b-a)*f*f*(3-2*f);
 for(let y=0;y<S;y++)for(let x=0;x<S;x++){let v=.047;for(let o=0;o<3;o++){const P=32<<o,u=x*P/S,w=y*P/S,i=u|0,j=w|0,a=(i+1)%P,b=(j+1)%P;v+=(.5/(1<<o))*m(m(h(i,j,o),h(a,j,o),u-i),m(h(i,b,o),h(a,b,o),u-i),w-j)}d[y*S+x]=v*255}
 NOISE=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,NOISE);gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,S,S,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,d);
 for(const k of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
 return NOISE;
}
let P1,PX={},PRE={},WHITE,ZERO,QB;
function setupGL(){
 gl.getExtension('KHR_parallel_shader_compile');PRE.P1=progStart(FS);if(anySky())PRE.WFS=progStart(WFS);const b=QB=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 const c=document.createElement('canvas');c.width=c.height=2;const x=c.getContext('2d');ZERO=tex(c);x.fillStyle='#fff';x.fillRect(0,0,2,2);WHITE=tex(c);
}
const bind=(i,t)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t)};
/* does this box, turned by r, lie wholly outside the picture? CAM, not VIEWR: the DM's picture of the whole floor is drawn through a camera of its own */
function offPicture(x,y,w,h,r){
 const left=CAM[0],top=CAM[1],right=left+2/CAM[2],bottom=top+2/CAM[3];
 if(r){const d=Math.hypot(w,h);x+=(w-d)/2;y+=(h-d)/2;w=h=d}   // turned: the circle round it
 return x+w<left||x>right||y+h<top||y>bottom;
}
/* lit sprite by top-left corner and size. Costs nothing when it lies outside the picture. o: glow (self-light), clip [x0,y0,x1,y1], rot (radians), alpha */
function draw(s,x,y,w,h,o={}){
 if(typeof s==='string')s=IMG[s];const r=o.rot||0;if(offPicture(x,y,w,h,r))return;
 BATCH.seen++;if(BATCH.open&&addToBatch(s,x,y,w,h,r,o))return;
 const u=P1.u,k=(s.q||2)/2;gl.useProgram(P1.p);bind(0,s.a);bind(1,s.m);   // k: relief is measured over the same world distance at every resolution
 gl.uniform4f(u.r,x,y,w,h);gl.uniform4f(u.cam,...CAM);gl.uniform2f(u.rot,Math.cos(r),Math.sin(r));gl.uniform2f(u.px,k/s.w,k/s.h);gl.uniform1f(u.glow,o.glow??1);gl.uniform1f(u.alpha,o.alpha??1);gl.uniform1f(u.so,o.sky?1:0);gl.uniform1f(u.obj,o.ground?0:1);   // obj: not the ground, so snow only dusts it and its shape and colour stay readable
 gl.uniform4f(u.clip,...(o.clip||[-1e6,-1e6,1e6,1e6]));gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
}
/* Cache the lit floor only when consecutive frames have identical illumination.
   The animated path keeps drawing straight to the display. paint() draws the floor; rect = the world area the canvas shows. */
const FLOOR_CACHE={map:null,w:0,h:0,fb:null,tex:null,bright:null,previous:null,key:null,program:null,pulseProgram:null};
const FLOOR_COPY=`precision highp float;varying vec2 uv;uniform sampler2D A;
void main(){gl_FragColor=texture2D(A,vec2(uv.x,1.-uv.y));}`;
const FLOOR_PULSE=`precision highp float;varying vec2 uv;uniform sampler2D A,B;uniform float pulse;
void main(){vec2 p=vec2(uv.x,1.-uv.y);gl_FragColor=mix(texture2D(A,p),texture2D(B,p),pulse);}`;
function floorTexture(w,h){
 const texture=gl.createTexture();bind(0,texture);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 for(const [p,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);
 return texture;
}
function pulseColours(sample,multiplier){
 return sample.colours.map((v,i)=>sample.steady[Math.floor(i/3)]?v:v*multiplier);
}
function releaseFloorCache(){
 const c=FLOOR_CACHE;
 if(c.fb)gl.deleteFramebuffer(c.fb);
 if(c.tex)gl.deleteTexture(c.tex);
 if(c.bright)gl.deleteTexture(c.bright);
 Object.assign(c,{map:null,fb:null,tex:null,bright:null,previous:null,key:null});
}
function drawFloor(map,glow,key,scissored,bake=null,paint=()=>draw(map,0,0,FW,FH,{glow,ground:true}),rect=[0,0,FW,FH]){
 const c=FLOOR_CACHE,w=gl.canvas.width,h=gl.canvas.height;
 if(c.map!==map||c.w!==w||c.h!==h){
  releaseFloorCache();Object.assign(c,{map,w,h});
 }
 const stable=c.previous===key;c.previous=key;
 if(!key||c.tex===false||(!stable&&c.key!==key)){
  paint();return;
 }
 if(c.key!==key){
  if(!c.tex)c.tex=floorTexture(w,h);
  if(bake&&!c.bright)c.bright=floorTexture(w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,c.fb||(c.fb=gl.createFramebuffer()));
  if(scissored)gl.disable(gl.SCISSOR_TEST);
  const targets=bake?[c.tex,c.bright]:[c.tex];
  let complete=true;
  for(const [i,texture] of targets.entries()){
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){complete=false;break}
   if(bake)litColours(pulseColours(bake.sample,i?1.13:.87))
   gl.clear(gl.COLOR_BUFFER_BIT);paint();
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,FRAME_TO);if(scissored)gl.enable(gl.SCISSOR_TEST);
  if(bake)litColours(bake.activeColours)
  if(!complete){
   gl.deleteFramebuffer(c.fb);gl.deleteTexture(c.tex);if(c.bright)gl.deleteTexture(c.bright);
   c.fb=null;c.tex=false;c.bright=null;paint();return;
  }
  c.key=key;
 }
 const p=bake?(c.pulseProgram||(c.pulseProgram=prog(FLOOR_PULSE))):(c.program||(c.program=prog(FLOOR_COPY)));
 gl.useProgram(p.p);bind(0,c.tex);gl.uniform1i(p.u.A,0);
 if(bake){bind(1,c.bright);gl.uniform1i(p.u.B,1);gl.uniform1f(p.u.pulse,bake.pulse)}
 gl.uniform4f(p.u.r,...rect);gl.uniform4f(p.u.cam,...CAM);gl.uniform2f(p.u.rot,1,0);
 gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
}
/* lit sprite by its centre, at natural size. o adds: scale, shadow (true, or a size multiplier) */
function put(s,x,y,o={}){
 if(typeof s==='string')s=IMG[s];const k=(o.scale??1)/Q,w=s.w*k,h=s.h*k;
 if(o.shadow){const m=o.shadow===true?1:o.shadow,a=w*1.3*m,b=h*1.3*m;draw(IMG._shadow,x-a/2+3,y-b/2+w*.07,a,b,{glow:0,alpha:o.alpha??1,rot:o.rot})}
 draw(s,x-w/2,y-h/2,w,h,o);
}
/* shader effect. o: amt, c1 c2 c3 ([r,g,b] 0..1), k, rot, mask (IMG name or sprite whose alpha shapes it) */
function effect(name,x,y,w,h,o={}){
 const e=PX[name]||(PX[name]=prog(PRE[name]||fxShader(EFFECTS[name]))),u=e.u,r=o.rot||0,m=typeof o.mask==='string'?IMG[o.mask]:o.mask;
 gl.useProgram(e.p);if(u.N){bind(4,noiseTex());gl.uniform1i(u.N,4)}if(u.SK){bind(3,SKY.tex||WHITE);gl.uniform1i(u.SK,3);gl.uniform2f(u.fsz,1/FW,1/FH)}bind(0,m?m.a:WHITE);gl.uniform1i(u.A,0);gl.uniform4f(u.r,x,y,w,h);gl.uniform4f(u.cam,...CAM);gl.uniform2f(u.rot,Math.cos(r),Math.sin(r));gl.uniform2f(u.size,w,h);
 gl.uniform1f(u.t,now);gl.uniform1f(u.amt,o.amt??1);gl.uniform1f(u.k,o.k??.6);const d=[[.2,.07,.42],[.78,.45,1],[.75,.6,1]];['c1','c2','c3'].forEach((n,i)=>gl.uniform3f(u[n],...(o[n]||d[i])));for(const n of['p1','p2','p3'])if(u[n])gl.uniform4fv(u[n],o[n]||[0,0,0,0]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
}
/* Marks on the ground (scorch, ash) stay under what stands on it. A room's cover names a sprite whose alpha, stretched over the
   whole floor, is everything painted into the floor that is not ground: roofs and trees. Used only while a mark is on the floor. */
function groundOnly(on){
 if(!on){gl.disable(gl.STENCIL_TEST);return}
 const masks=scene.rooms.map(r=>r.cover&&sceneSprite(r,r.cover)).filter(Boolean);if(!masks.length)return;
 onlyWhere(()=>{for(const mask of masks)effect('groundCover',0,0,FW,FH,{mask})},0);
}
/* from now on draw only where shapes() drew (inside 1), or only where it did not (0), until the stencil test is switched off */
function onlyWhere(shapes,inside){
 gl.enable(gl.STENCIL_TEST);gl.clearStencil(0);gl.clear(gl.STENCIL_BUFFER_BIT);gl.stencilFunc(gl.ALWAYS,1,1);gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);gl.colorMask(false,false,false,false);
 shapes();
 gl.colorMask(true,true,true,true);gl.stencilFunc(gl.EQUAL,inside,1);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);
}
/* the outline of a sprite as a 2D picture, read back from the graphics card once */
function maskPicture(s){
 if(s.outline)return s.outline;
 const{w,h}=s,fb=gl.createFramebuffer(),t=floorTexture(w,h),px=new Uint8Array(w*h*4),p=PX.outline||(PX.outline=prog(COVER_FS)),cut=gl.isEnabled(gl.SCISSOR_TEST);
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.viewport(0,0,w,h);gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);
 gl.useProgram(p.p);bind(0,s.a);gl.uniform1i(p.u.A,0);gl.uniform4f(p.u.r,0,0,w,h);gl.uniform4f(p.u.cam,0,0,2/w,2/h);gl.uniform2f(p.u.rot,1,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,px);
 gl.enable(gl.BLEND);if(cut)gl.enable(gl.SCISSOR_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,gl.canvas.width,gl.canvas.height);gl.deleteFramebuffer(fb);gl.deleteTexture(t);
 const c=s.outline=Object.assign(document.createElement('canvas'),{width:w,height:h}),g=c.getContext('2d'),d=g.createImageData(w,h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)d.data[(y*w+x)*4+3]=px[((h-1-y)*w+x)*4];   // the framebuffer has its first row at the bottom
 g.putImageData(d,0,0);return c;
}
/* call light(x, y, height, radius, [r,g,b], strength) from room.lights() every frame */
let LPa=[],LCa=[],LRa=[],steadySlots=[],overBudget=false,steadyLights=false;   // steadyLights: lights() on a baked floor take no shared pulse
/* on a tiled floor only lights that reach the view are kept (LIGHTCULL) */
function light(x,y,z,r,c,k=1,steady=false){if(k<=.01||r<1)return;const v=LIGHTCULL;if(v&&(x+r<v[0]||x-r>v[2]||y+r<v[1]||y-r>v[3]))return;if(LRa.length>=NL&&!TILES.on){if(!overBudget){overBudget=true;console.warn('More than '+NL+' lights; extras ignored')}return}LPa.push(x,y,z);LCa.push(c[0]*k,c[1]*k,c[2]*k);LRa.push(r);steadySlots.push(steady||steadyLights)}
function floorLightKey(ambient,colour,glow){
 return JSON.stringify([ambient,colour,glow,LPa,LCa,LRa,lightOcclusionOn()?SIGHT.ver:null,
  skyOn()?[SKY.key,SKY.wet,SKY.cover,...skyLight()]:null]);
}
/* a tiled floor may hold more lights than the shader takes: keep those that reach rooms the players can see, nearest the middle of the view first */
function trimLights(){
 const n=LRa.length;if(n<=NL)return;const cx=(VIEWR[0]+VIEWR[2])/2,cy=(VIEWR[1]+VIEWR[3])/2,seen=fogOn()?scene.rooms.filter(revealed).flatMap(shapeOf):null;
 const score=i=>{const x=LPa[i*3],y=LPa[i*3+1],r=LRa[i];return(!seen||seen.some(([a,b,w,h])=>x+r>=a&&x-r<=a+w&&y+r>=b&&y-r<=b+h)?0:1e9)+Math.hypot(x-cx,y-cy)};
 const keep=[...Array(n).keys()].sort((a,b)=>score(a)-score(b)).slice(0,NL).sort((a,b)=>a-b);
 LPa=keep.flatMap(i=>LPa.slice(i*3,i*3+3));LCa=keep.flatMap(i=>LCa.slice(i*3,i*3+3));LRa=keep.map(i=>LRa[i]);steadySlots=keep.map(i=>steadySlots[i]);
}
let LIT=null;                                     // what the lit program was last given, for relight()
function beginLit(amb,ambc,occ=false){const u=P1.u;trimLights();while(LRa.length<NL){LPa.push(0,0,0);LCa.push(0,0,0);LRa.push(0)}const masks=occ?occUpdate(LPa,LRa):null;gl.useProgram(P1.p);LIT={amb,ambc,occ,masks,at:LPa,colours:LCa,radii:LRa};litUniforms(u,LIT);NEARBY.last=null;LPa=[];LCa=[];LRa=[];steadySlots=[]}
/* hand a lighting program (P1, or that of engine/batch.js) the light l of this picture */
function litUniforms(u,{amb,ambc,occ,masks,at,colours,radii}){bind(2,occ?OCC.tex:WHITE);gl.uniform1i(u.OC,2);gl.uniform1f(u.occ,occ?1:0);if(masks)gl.uniform4fv(u.LM,masks);gl.uniform2f(u.fsz,1/FW,1/FH);gl.uniform1i(u.A,0);gl.uniform1i(u.M,1);gl.uniform1f(u.amb,amb);gl.uniform3f(u.ambc,...ambc);skyBind(u);gl.uniform3fv(u.LP,at);gl.uniform3fv(u.LC,colours);gl.uniform1fv(u.LR,radii)}
/* Every pixel asks every light whether it reaches so far. For a piece of floor only those that reach the box [x0,y0,x1,y1] are handed over; without a box, all again */
const NEARBY={at:new Float32Array(NL*3),colours:new Float32Array(NL*3),radii:new Float32Array(NL),masks:new Float32Array(NL*4),last:null};
function lightsNear(x0,y0,x1,y1){
 const u=P1.u,{at,colours,radii,masks}=LIT,N=NEARBY;let n=0,key='';
 if(x0===undefined){if(N.last!==null){N.last=null;gl.useProgram(P1.p);gl.uniform3fv(u.LP,at);gl.uniform3fv(u.LC,colours);gl.uniform1fv(u.LR,radii);if(masks)gl.uniform4fv(u.LM,masks)}return}
 for(let i=0;i<NL&&radii[i]>=1;i++){
  const r=radii[i],dx=Math.max(x0-at[i*3],0,at[i*3]-x1),dy=Math.max(y0-at[i*3+1],0,at[i*3+1]-y1);if(dx*dx+dy*dy>=r*r)continue;
  for(let k=0;k<3;k++){N.at[n*3+k]=at[i*3+k];N.colours[n*3+k]=colours[i*3+k]}
  N.radii[n]=r;if(masks)for(let k=0;k<4;k++)N.masks[n*4+k]=masks[i*4+k];n++;key+=i+',';
 }
 if(key===N.last)return;N.last=key;gl.useProgram(P1.p);if(n<NL)N.radii[n]=0;   // the first light without a radius ends the list
 if(n){gl.uniform3fv(u.LP,N.at.subarray(0,n*3));gl.uniform3fv(u.LC,N.colours.subarray(0,n*3));if(masks)gl.uniform4fv(u.LM,N.masks.subarray(0,n*4))}
 gl.uniform1fv(u.LR,N.radii.subarray(0,Math.min(NL,n+1)));
}
/* the same lights in other colours */
function litColours(colours){LIT.colours=colours;NEARBY.last=null;gl.useProgram(P1.p);gl.uniform3fv(P1.u.LC,colours)}
/* give the lit program back the lights of this floor after another one was painted in between */
function relight(l=LIT){if(!l)return;LPa=l.at;LCa=l.colours;LRa=l.radii;beginLit(l.amb,l.ambc,l.occ)}
