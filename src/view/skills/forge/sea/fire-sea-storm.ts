// Source: captures/tu-tien/fire-sea-r10/r10-src/fire-sea-storm.ts sha256 ee7dd112aee9 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** What the burst sun does (rounds 8 and 9, 24/12/2026). One body of fire and smoke, marched at half size: a white burst larger than the court, torn open
 * from the middle; its rim rolls out over the edge as a wall of fire and is gone: nothing that was thrown out comes back (round 10, rule 15). The sun
 * went into the ground, so there the melt stirs: its light spreads from the middle outwards in the cracks under the shut crust, the crust swells, and
 * after one still beat it breaks out once, where the sun went in, as melt (fire-sea-melt.ts). What burns here then is
 * only the smoke at its sides, lit from within, the dust it presses out, small fires where drops fell and thin smoke that drifts one way. */
import { fireFolds, SplitVolume } from "../split-volume";
import * as THREE from "three";
import { HIT, SPREAD as SPREADS, WALL as WALLS } from "../../../../content/data/fire-sea-clock";
import { volumeNoise } from "../../volume-noise";
import { FIRE } from "./fire-sea-body";
import { crackMap, CRACKS, nearCrack } from "./fire-sea-court";
import { BREAK } from "./fire-sea-melt";
import { clamp, ease, fade, hash } from "../light-skill-kit";

/** Seconds after the blow: the glow under the crust spreads from the middle to the rim; the still beat lasts until BREAK. */
export const SPREAD = [SPREADS[0] - HIT, SPREADS[1] - HIT] as const;
/** Where it breaks out (m from the blow), half width of the column, how far the crust is torn. */
export const FOOT = { x: 0, z: -1, wide: 4.4, tear: 6 } as const;
/** The wall sets off, is over the edge. */
export const WALL = [WALLS[0] - HIT, WALLS[1] - HIT] as const;
/** How far the glow has come (m from the middle): it bursts up under the middle, then feels its way out along the joints. */
export const spread = (t: number) => 13.8 * clamp((t - SPREAD[0]) / (SPREAD[1] - SPREAD[0])) ** 0.92;
/** How high the crust stands over the middle (m) before it breaks. */
export const swell = (t: number) => (t > BREAK ? 0 : 3.0 * clamp((t - 0.78) / 0.8) ** 1.5 + 0.7 * ease((t - 1.58) / 0.18));
export const REACH = 17;
/** How far the burst has come (m) `t` seconds after the blow: over the whole court in a quarter of a second. */
export const front = (t: number) => REACH * (1 - (1 - clamp(t / 0.25)) ** 6);
const field = /* glsl */ `
  precision highp sampler3D;
  uniform mat4 projectionMatrix;
  uniform sampler3D grain; uniform sampler2D crack;
  uniform vec3 origin, halfBox; uniform vec2 hero;
  uniform float age, seed, stepSize, low, fume;
  uniform vec4 dome;    // reach, height, white 0…1, how far it has cooled 0…1
  uniform vec4 wall;    // radius, height, thickness, life 0…1
  uniform vec4 pipe;    // place and half width of the column of melt, its light on the smoke
  uniform vec4 air;     // height of its smoke, life of the smoke, radius of the dust it presses out, life of the dust
  uniform vec4 drawn;   // how far out the glow under the crust has come, how high it licks out, 0, how far the smoke has left the ground
  uniform float bulge;  // how high the crust stands over the middle
  varying vec3 local;
  float fall;
  float sat(float a) { return clamp(a,0.,1.); }
  float smin(float a,float b,float w) { float k=max(0.,w-abs(a-b)); return min(a,b)-.25*k*k/w; }
  ${FIRE}
  vec4 noise3(vec3 p) { return textureLod(grain,p+seed,0.); }
  vec4 cracks(vec2 p) { return textureLod(crack,.5+p/${CRACKS.toFixed(1)},0.); }
  const mat3 ASKEW=mat3(.36,-.80,.48,.48,.60,.64,-.80,0.,.60); // the grain stands askew to the eye, or its cells show as squares
  vec3 bq; float bg;
  /** x: plume, y: billows (dark where they fold), z: threads. */
  vec3 tongue(vec3 q) {
    vec4 a=noise3(q*.081); vec3 warp=a.rgb-.5;
    bq=q*.187+warp*.21; vec4 b=noise3(bq), c=noise3(q*.435+.17*(b.rga-.5)+warp*.21); bg=b.g;
    return vec3(.45*a.r+.33*b.r+.22*c.r,.52*a.g+.30*b.g+.18*c.b,c.a);
  }
  // Smoke: blue-black, a cold lit side, fire light from below on the rest.
  vec3 soot(vec3 n,float under,float hard) {
    float sun=sat(.42+hard*(bg-noise3(bq+vec3(-.035,.050,-.022)).g)), roll=smoothstep(.28,.74,n.y), near1=min(1.,under*1.4);
    return mix(vec3(.0036,.0042,.0064),mix(vec3(.070,.090,.146),vec3(.075,.050,.040),near1)*(.15+1.25*roll),sun*(.2+.8*sun))+vec3(.46,.052,.004)*under*(1.-.9*sun)*(.05+.95*roll*roll);
  }
  float body(vec3 p,out vec3 rgb) {
    float r=length(p.xz), re=length(vec2(p.x,p.z*(p.z>0.?1.35:1.))), lim=1e3, safe=1e3, dM=1e3, dW=1e3, x=0., hw=1., wob=0.; vec2 dir=p.xz/max(r,.05);
    if(dome.x>.1 || wall.w>.01){
      vec4 slow=noise3(vec3(p.xz*.036,.31)); wob=6.*(slow.b-.5);
      if(dome.x>.1){
        float R=max(.5,dome.x+wob), H=dome.y*(.55+.95*slow.g);
        dM=(length(vec2(r/R,p.y/H))-1.)*min(R,H)*.72;
        if(wall.w>.01) dM=max(dM,wall.x-r+.7*wob); // torn open from the middle
      }
      if(wall.w>.01){
        x=r-wall.x-.7*wob-.36*p.y; hw=wall.y*(.40+1.25*smoothstep(.32,.72,slow.g)); float w=x>0.?wall.z*.75:wall.z*1.7;
        dW=(length(vec2(x/w,p.y/hw))-1.)*min(w,hw)*.62+1.3*(1.-wall.w);
      }
      lim=min(lim,min(dM,dW)-1.3);
      if(wall.w>.01 && p.y<hw*1.4) safe=max(.30,(abs(x)-2.4)*.7);
    }
    // Low fire that stands in the cracks of the court.
    vec4 lay=vec4(0.); float Hc=0., band=0., rr=length(p.xz-pipe.xy), py=p.y-bulge*exp(-rr*rr*.0385); vec2 in3=(p.xz-pipe.xy)/max(rr,.1);
    if(py<3.2){
      lay=cracks(p.xz);
      Hc=low*lay.r*lay.r*(.06+2.7*smoothstep(.50,.72,lay.b))*smoothstep(13.4,11.2,re+4.*(lay.b-.5))*smoothstep(1.1,2.9,length(p.xz-hero));
      if(drawn.y>.01 && re<drawn.x+2.2) { // it licks out of the cracks the glow has reached, most of all over the middle
        float Fr=drawn.x+3.4*(noise3(vec3(in3*.55,.37)).r-.5)*smoothstep(0.,6.,drawn.x);
        band=smoothstep(Fr+.4,Fr-1.6,re);
        Hc+=drawn.y*band*lay.r*(.08+1.1*smoothstep(.46,.70,lay.b))*(.22+.78*exp(-re*re*.022))*smoothstep(1.1,2.6,length(p.xz-hero));
      }
      lim=min(lim,Hc<.05 ? max(.34,(py-.05)*.8) : (py-1.75*Hc-.05)*.62); // bare floor needs no small steps
      if(fume>.01) lim=min(lim,(py-3.*fume-.2)*.5);
    } else lim=min(lim,(p.y-3.1-bulge)/fall);
    // Smoke that rolls up the sides of the melt and leans to the eye with it.
    float dS=1e3, dD=1e3; vec2 o=p.xz-pipe.xy-vec2(.10*p.y+.018*p.y*p.y*step(0.,air.x),.05*p.y); float rho=length(o), W=pipe.z;
    if(air.y>.01){
      vec4 big=noise3(vec3(o.x,p.y-age*3.4,o.y)*.036);
      dS=max(length(o+vec2(0.,.30*W)-vec2(8.,5.)*(big.rg-.5))-W*(1.12+.125*p.y)*(.40+1.35*big.b),max(max(p.y-air.x*(.6+.8*big.r),drawn.w*(.5+big.g)-p.y),(o.y-.30*W+.04*p.y)*.8));
      lim=min(lim,dS*.62-.95);
    }
    if(air.w>.01){ dD=length(vec2(length(p.xz-pipe.xy)-air.z*(.86+.30*noise3(vec3(in3*.7,.63)).r),(p.y-.35)*1.5))-(.45+.075*air.z); lim=min(lim,dD*.62-.95); }
    if(lim>0.) return max(.15,min(lim,safe));

    float F=-1e3, heat=0., S=-1e3, under=0.; vec3 smoke=vec3(0.);
    if(dM<1.3 || dW<1.3){
      float turn=age*2.4, co=cos(turn), si=sin(turn); vec2 e=mat2(co,-si,si,co)*vec2(x,p.y-.35*hw); // the crest rolls over itself, outwards
      float run=12.*(1.-exp(-age*4.2)), at=smoothstep(-.8,.8,dM-dW);
      vec3 q=mix(vec3(p.x,p.y*1.1-age*3.,p.z),vec3(dir.x*(r-run+12.),p.y*1.1-age*3.,dir.y*(r-run+12.)),smoothstep(.5,4.5,r));
      vec3 n=tongue(ASKEW*mix(q,vec3(dir.x*(15.+e.x),e.y-age*3.4,dir.y*(15.+e.x)),at));
      F=-smin(dM,dW,1.2)*.8+4.4*(n.x-.5)-.1;
      float black=smoothstep(.50,.68,n.y), core=dome.z*exp(-r*r/(dome.x*dome.x*.20+1.));
      float hD=.70+.20*sat(F/1.6)+1.9*(n.x-.5)+.34*(n.z-.43)+.80*core-.62*smoothstep(.40,1.02,r/max(dome.x,.1))*(1.-.5*dome.z)-1.05*dome.w-.46*black*(1.-core);
      float hW=.74+.28*sat(F/1.2)+1.7*(n.x-.5)+.34*(n.z-.43)+.30*exp(-x*x*.4)*sat(1.-p.y/hw)-.42*sat(p.y/hw-.55)-.46*black-.85*(1.-wall.w);
      heat=mix(hD,hW,at); smoke=soot(n,.55*(1.-dome.w)*sat(1.2-r/16.)+.6*at*wall.w*sat(1.-p.y/hw),2.7);
    }
    if(Hc>.03 && py<1.75*Hc+.1){
      vec3 q=vec3(p.x,py*.42-age*2.7,p.z);
      vec3 n=tongue(q*1.25); float u=py/max(Hc,.05), f=.62*Hc*(1.-u)+2.3*(n.x-.5)*min(Hc,2.)-.08;
      float g=.40+.34*sat(f/.7)+1.8*(n.x-.5)+.30*(n.z-.43)+.12*sat(1.-u)*lay.r-.34*sat(u-.25)-.46*smoothstep(.50,.70,n.y)*sat(.2+u)*(1.-.5*band)+.34*band*(1.-.6*u);
      heat=mix(heat,g,smoothstep(-.3,.3,f-F)); F=max(F,f); smoke=max(smoke,soot(n,.5,2.7));
    }
    if(dS<1.6 || dD<1.6){
      vec3 n=tongue(vec3(o.x,p.y*.62-age*4.2,o.y)*.66); float f=-dS*.85+3.6*(n.x*.45+n.y*.55-.47)-2.1*(1.-air.y), fd=-dD*.8+2.8*(n.x-.48)-1.8*(1.-air.w), dust=smoothstep(-.3,.3,fd-f);
      float in1=pipe.w*exp(-max(0.,rho-W)*.55)*(1.-.030*p.y);
      vec3 c=soot(n,1.25*in1,1.35)+vec3(1.5,.42,.03)*in1*in1*smoothstep(.52,.74,n.x)*.38; // the melt shines through where it is thin
      c=mix(c,vec3(.060,.049,.044)*(.2+1.2*n.y)+vec3(.62,.10,.010)*pipe.w*(.03+.42*smoothstep(.46,.70,n.y))*exp(-max(0.,rho-3.)*.13),dust);
      S=max(f,fd); smoke=c;
    }
    if(fume>.01 && py<3.2){
      vec3 n=tongue(vec3(p.x-.55*p.y,p.y*.42-age*1.5,p.z+.18*p.y)*1.25); float f=4.4*(n.x-.545)+.50*lay.r-.16*p.y-1.4*(1.-fume)-.9*smoothstep(10.,13.,re); // wisps out of the cracks, all drifting one way
      if(f>S){ S=f; smoke=soot(n,.55*fume*exp(-p.y*1.3),2.7)*1.7; }
    }
    float a=smoothstep(.0,.70,F), b=.95*smoothstep(.0,1.1,S), all=a+b*(1.-a);
    if(all<.002) return stepSize;
    heat-=.17*(1.-a); vec3 burn=fire(heat)+smoke*(1.-smoothstep(.24,.50,heat));
    rgb=mix(smoke,burn,a/all);
    return -all;
  }
`;
const storm = /* glsl */ `${field}
  void main() {
    vec3 eye=cameraPosition-origin, dir=normalize(local-eye);
    vec3 nearT=(-halfBox-eye)/dir, farT=(halfBox-eye)/dir, lo=min(nearT,farT), hi=max(nearT,farT);
    float t=max(max(max(lo.x,lo.y),lo.z),0.), end=min(min(hi.x,hi.y),hi.z);
    float grit=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*floor(mod(age*60.+.5,64.)),vec2(.06711056,.00583715))));
    t+=stepSize*grit; fall=max(.2,-dir.y);
    vec4 sum=vec4(0.); float first=end; bool lit=false;
    for(int i=0;i<92;i++){
      if(t>=end || sum.a>.97) break;
      vec3 p=eye+t*dir; p.y+=halfBox.y; vec3 rgb;
      float s=body(p,rgb);
      grit=fract(grit+.618034);
      if(s>0.){ t+=s*(.80+.20*grit); continue; }
      float ds=stepSize*(.66+.68*grit), a=(1.-sum.a)*(1.-exp(1.75*s*ds));
      sum+=vec4(rgb,1.)*a;
      if(!lit && sum.a>.002){ first=t; lit=sum.a>.10; }
      t+=ds;
    }
    if(sum.a<.003) discard;
    #ifdef SPLIT_DISTANCE
    gl_FragDepth=first/1024.;
    #else
    vec4 clip=projectionMatrix*viewMatrix*vec4(cameraPosition+first*dir,1.);
    gl_FragDepth=.5+.5*clip.z/clip.w;
    #endif
    gl_FragColor=sum;
  }
`;

export class FireStorm {
  /** Where the melt breaks out: a crack that is already there. */
  readonly foot = new THREE.Vector2();
  private readonly u;
  private readonly mesh;
  /** `soft`: marched there at half size. */
  readonly volume?: SplitVolume;
  constructor(soft: THREE.Scene, split = true) {
    const num = () => ({ value: 0 }),
      four = () => ({ value: new THREE.Vector4() });
    this.u = {
      grain: { value: volumeNoise() },
      crack: { value: crackMap() },
      origin: { value: new THREE.Vector3() },
      halfBox: { value: new THREE.Vector3(1, 1, 1) },
      hero: { value: new THREE.Vector2() },
      age: num(),
      seed: num(),
      stepSize: { value: 0.18 },
      low: num(),
      fume: num(),
      dome: { value: new THREE.Vector4() },
      wall: { value: new THREE.Vector4() },
      pipe: four(),
      air: four(),
      drawn: { value: new THREE.Vector4(99, 0, 0, -1) },
      bulge: num(),
    };
    this.mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        premultipliedAlpha: true,
        side: THREE.BackSide,
        vertexShader: "uniform vec3 origin,halfBox; varying vec3 local; void main() { local=position*halfBox; gl_Position=projectionMatrix*viewMatrix*vec4(origin+local,1.); }",
        fragmentShader: storm,
      }),
    );
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.name = "fire-storm";
    soft.add(this.mesh);
    if (split) this.volume = new SplitVolume(soft, this.mesh, fireFolds(field));
    nearCrack(FOOT.x, FOOT.z, this.foot);
  }
  begin() {
    this.mesh.visible = false;
  }
  set(at: THREE.Vector3, hero: THREE.Vector3, t: number, seed: number) {
    const { u, foot } = this;
    u.age.value = t;
    u.seed.value = hash(seed);
    u.hero.value.set(hero.x - at.x, hero.z - at.z);
    // The burst: larger than any ring of the gathering in its second frame; white in the middle for a third of a second, then it cools from the rim.
    const open = clamp((t - WALL[0]) / (WALL[1] - WALL[0])),
      gone = ease((t - 0.42) / 0.62);
    u.dome.value.set(t < 0.86 ? front(t) + 2.6 * clamp((t - 0.25) / 0.6) : 0, 7.8 - 4.6 * ease((t - 0.26) / 0.5), fade(t, 0.3, 0.2), gone);
    u.wall.value.set(1.2 + 18.6 * open ** 0.92, 5.6 * ease((t - 0.26) / 0.16) * (1 - 0.3 * open), 1.7 + 1.1 * open, ease((t - 0.26) / 0.1) * fade(t, 0.8, 0.42));
    // The light under the crust, from the middle outwards; then the melt and what it does.
    const k = t - BREAK,
      smoke = 18 * (1 - Math.exp(-Math.max(0, k - 0.02) * 4.6)) + 3 * Math.max(0, k - 1.3),
      life = ease((k - 0.03) / 0.16) * fade(k, 1.35, 1.5);
    u.drawn.value.set(spread(t), (0.5 + 1.1 * clamp((t - SPREAD[0]) / 0.9)) * ease((t - SPREAD[0]) / 0.16) * fade(t, BREAK - 0.05, 0.1), 0, k > 1 ? 6 * (k - 1) ** 1.2 : -1);
    u.bulge.value = swell(t);
    u.pipe.value.set(foot.x, foot.y, FOOT.wide * (0.7 + 0.3 * ease(k / 0.2)), k > 0 ? ease(k / 0.05) * fade(k, 0.8, 1.1) : 0);
    u.air.value.set(smoke, k > 0 ? life : 0, 1.5 + 15 * (1 - Math.exp(-Math.max(0, k) * 2.6)), k > 0 ? ease(k / 0.06) * fade(k, 0.5, 0.9) : 0);
    // Low fire in the cracks: high while the wall has just passed; again, small, once the melt has rained down.
    u.low.value = t < BREAK ? ease((t - 0.36) / 0.3) * (0.16 + 1.0 * Math.exp(-Math.max(0, t - 0.75) * 1.9)) * fade(t, 0.62, 0.42) : 0.62 * ease((k - 0.62) / 0.5) * fade(k, 1.35, 1.1);
    u.fume.value = 0.72 * ease((t - 3.1) / 0.7) * fade(t, 4.9, 0.9);
    const early = t < 1.26,
      wide = early ? 21.5 : k > 0 && k < 1.5 ? 18 : 14.6,
      height = Math.max(early ? (t < 0.5 ? 10.5 : 8.6) : 3.4 + swell(t), life > 0.01 && k > 0 ? Math.min(20, smoke + 1.5) : 0);
    u.halfBox.value.set(wide, height / 2, wide);
    u.origin.value.copy(at).setY(height / 2 + 0.035);
    u.stepSize.value = early ? (t < 0.42 ? 0.2 : 0.26) : 0.155 + 0.003 * height;
    this.mesh.visible = t < 5.85;
  }
}
