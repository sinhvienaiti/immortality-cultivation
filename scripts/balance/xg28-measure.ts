/** Offline only. Project the intact ice crown onto XZ and sample Bladefall's additive core. */
import assert from "node:assert/strict";
import { HIT_AREA } from "../../src/content/hit-area";
import { MathUtils, Object3D, Vector3 } from "three";
import { SKILL_REGISTRY } from "../../src/content/data/skill-registry";
import { FROST_LANCE, LOTUS_RAIN } from "../../src/content/data/frost-lance";
import { Rand } from "../../src/view/skills/fxkit";
import { gamePlan } from "../../src/view/skills/ice-meteor-v13";
import { bloom } from "../../src/view/skills/ice-meteor-v13/lotus-rain";
import { petalShape } from "../../src/view/skills/ice-meteor-v13/lotus";
import { buildNoise } from "../../src/view/skills/forge/sword-guard-v17-kit";

const smooth = MathUtils.smoothstep;
const mesh = petalShape(12, 16).getAttribute("position");
const pick = (a:number,b:number) => Math.abs(Math.sin(a*12.9898+b*78.233)*43758.5453)%1;
// lotus-rain.ts shatter, +7 ticks. All blades are fully raised and melt is zero.
// Rotate the entire scene so the fall points along +Z. This preserves XZ distances.
function crown(index:number, seed:number) {
  const s=bloom(index,seed,undefined,true), heavy=s.rank===2, n=heavy?11:s.rank?7:5;
  const leaf=new Object3D(), p=new Vector3();
  let reach=0;
  for(let j=0;j<n;j++) {
    const f=pick(s.seed,j+20), g=pick(s.seed,j+30), h=(j-(n-1)/2)*.50+.42*(f-.5);
    const size=s.foot*(.95+.55*f+.95*(.5+.5*Math.cos(h)))*(heavy?1.12:s.rank?.74:.58);
    leaf.rotation.set(0,h,0); leaf.rotateX(-(.36+.42*g+.30*(j%2))); leaf.rotateZ(.8*(f-.5));
    for(let i=0;i<mesh.count;i++) {
      // lotus-shapes.ts LEAF, with form=(.60+.25*g,1.2,.45,1)
      p.fromBufferAttribute(mesh,i);
      const z=p.z, draw=smooth(z,.46,1.06);
      p.y-=.05*z+.28*z*z*z;
      p.x*=(.60+.25*g)*(.62+.38*smooth(z,0,.42))*(1-.60*draw*draw);
      p.z+=.12*draw*draw; p.y+=1.2*p.x*p.x;
      const a=.45*p.z, y=p.y;
      p.y=(1-Math.cos(a))/.45+y*Math.cos(a); p.z=Math.sin(a)/.45-y*Math.sin(a);
      p.applyQuaternion(leaf.quaternion).multiplyScalar(size);
      reach=Math.max(reach,Math.hypot(p.x+.9*Math.sin(h),p.z+.9*Math.cos(h)+.6));
    }
  }
  return Math.round(reach*1000);
}

for(const schedule of [LOTUS_RAIN,FROST_LANCE.effect]) {
  const rng=new Rand(191);
  for(let i=0;i<2*163;i++) rng.next();
  let extra=6;
  const strikes=schedule.rain.map(([launch,flower,,,id],i)=>({
    k:id??(i<20&&i%4===0?i/4:extra++),launchTick:launch,hitTick:launch+schedule.fallTicks,flower,x:0,z:0,radiusMm:3100,
  }));
  strikes.push({k:5,launchTick:schedule.finishLaunch,hitTick:schedule.finishTick,flower:0,x:0,z:0,radiusMm:16000});
  const plan=gamePlan({stage:"frost-charge",castId:1,castTick:0,x:0,z:0,centreX:0,centreZ:0,strikes},rng);
  const sizes=plan.slice(1).map(({k,hit,seed},i)=>[k,Math.round(hit*60),crown(i,seed)] as const);
  const changed=Object.fromEntries(sizes.filter(row=>row[2]>FROST_LANCE.effect.rainRadiusMm*1.1).map(([k,,r])=>[k,r]));
  assert.deepEqual(changed,schedule===LOTUS_RAIN?HIT_AREA.lotusMm:HIT_AREA.classicMm);
  console.log(schedule===LOTUS_RAIN?"lotus":"classic",JSON.stringify(sizes));
}

// sword-guard-v17-kit.ts LightBody, vS=0 (body=core=1), normal motion.
// Sample the sheet itself, excluding strands, dust, floor light and isolated glints.
const data=buildNoise().image.data!;
function noise(x:number,y:number,c=0) {
  x=x*256-.5; y=y*256-.5;
  const i=Math.floor(x), j=Math.floor(y), a=x-i,b=y-j;
  const at=(u:number,v:number)=>Number(data[4*((u&255)+256*(v&255))+c])/255;
  return (1-b)*((1-a)*at(i,j)+a*at(i+1,j))+b*((1-a)*at(i,j+1)+a*at(i+1,j+1));
}
const ramp=[[.016,.010,.016],[.27,.125,.115],[1.12,.66,.47],[2.15,1.72,1.36],[4.3,4.1,3.8]]
  .map(c=>.2126*c[0]!+.7152*c[1]!+.0722*c[2]!);
const hash=(i:number)=>{const h=Math.sin(311.7+i*127.1)*43758.5453;return h-Math.floor(h);};
let reach=0;
for(let i=0;i<8;i++) {
  const r=(i%2?10.2:14.6)+1.2*(hash(i+2)-.5);
  let edge=0;
  for(let tick=0;tick<=33;tick++) {
    const t=(154+tick)/60, dt=tick/60-.012*(i%4)-(i%2?.05:0);
    if(dt<0) continue;
    const flash=1-smooth(dt,.04,.28), white=.35*flash, gain=.46+.36*flash;
    const erode=.10+.20*smooth(dt,0,.4)+.75*smooth(dt,.34,1.29);
    for(let q=1;q<=64;q++) {
      const u=q/64*(1-(1-Math.min(1,dt/.30))**2.2), x=u*Math.hypot(r,.8);
      for(let l=0;l<3;l++) {
        const k=l+hash(i+10), w=noise(x*.06-t*.5+k*.3,k*.41)-.5, y=w*.75;
        const f1=noise(x*.055-t*(.75+.2*l)+k*.17,y*.4+k*.23,1);
        const f2=noise(x*.15-t*1.5+k,y*.95+w+k*.6,1), f3=noise(x*.36-t*2.3,y*2.1+k,1);
        const fil=f1*.46+f2*.34+f3*.2, hot=smooth(f1,.4,.68)*(1-erode)**2;
        const cut=smooth(fil*.85+.24,erode*1.05-.05,erode*1.05+.13);
        const a=(.012+2.3*Math.max(0,fil-.12)**3.6+.2*fil**2+.8*hot+white*.8)*cut*
          [ .3,.5,.55 ][l]!*(1-.72*Math.exp(-(((u-.2)/.085)**2))*(1-white));
        // Linear luminance of the actual platinum ramp, before bloom.
        const lip=1-smooth(fil*.85+.24,erode*1.05+.04,erode*1.05+.2);
        const cool=.06+.52*smooth(dt,.22,1.12);
        const heat=.24+.6*hot+.85*fil**2.4+.2*(1-erode)+white*.5-cool*.48+lip*.12;
        const h=MathUtils.clamp(heat,0,1)*4, m=Math.min(3,Math.floor(h));
        const light=MathUtils.lerp(ramp[m]!,ramp[m+1]!,h-m);
        if(light*a*gain*(1+white)>=.35) edge=Math.max(edge,r*u);
      }
    }
  }
  reach=Math.max(reach,edge);
  console.log("petal",i,r,edge);
}
assert.equal(Math.round(reach*1000),HIT_AREA.bladefallFinishMm);
assert.equal(SKILL_REGISTRY.length,31);
for(const {shortName,def:{effect:e}} of SKILL_REGISTRY) {
  if(e.kind!=="forge") {console.log(shortName,e.kind,JSON.stringify(e)); continue;}
  const groups=new Map<string, number[]>();
  for(const b of e.strikes) {
    const key=[b.innerMm??"",b.radiusMm,b.once??"",b.w100].join("/");
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(b.tick);
  }
  console.log(shortName,e.strikes.length,...[...groups].map(([key,t])=>key+"@"+t.join(",")));
}
