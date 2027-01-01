// Source: captures/tu-tien/fire-write-r5/r5-src/fire-write-fire.ts sha256 9d44e23fddfe @25/12/2026 (adapted for the game field and clock).
/** The fire of Hoa Tu Quyet (round 2, 25/12/2026): one volume marched over the map of the strokes. Out of what the sword has cut a wall
 * bursts and settles to thick fire, each stroke with its own flame; it sinks; then each stroke breaks open as a torn curtain along its whole length,
 * and the last blast runs outwards as one low front. */
import * as THREE from "three";
import { volumeNoise } from "../../volume-noise";
import { BLAZE } from "./fire-sword-ramp";
import { BLAST, BLOWS, BREAKS, BURST, burstTo, INK, inkUniforms, LEFT, MAP, outAt, stands, strokes, sunk, surges, WRITTEN, writtenTo } from "./fire-write-ink";
import { clamp, ease, fade, hash } from "../light-skill-kit";

export const field = /* glsl */ `
  precision highp sampler3D;
  uniform mat4 projectionMatrix;
  uniform sampler3D grain;
  uniform vec3 halfBox, mid; uniform vec2 hero;
  uniform float age, seed, stepSize;
  uniform vec4 tall;   // how high what is written burns, a stroke each (m)
  uniform vec4 wall;   // the first burst out of a cut: how much higher it still stands (m), a stroke each
  uniform vec4 pace;   // metres behind its front at which it stands at its full height
  uniform vec4 blow;   // height of the curtains (m), a stroke each
  uniform vec4 torn;   // how far each has come apart
  uniform vec4 front;  // the last blast: how far out, height, life, how young
  uniform float cool;
  uniform vec4 dying;  // small flames left: 0 whole, 1 gone, a stroke each
  uniform vec4 bladeA, bladeB; uniform vec3 bladeW; // the burning blade: its point and how strongly, up the blade and how thick; the way its flames stream off (m)
  varying vec3 local;
  float fall;
  float sat(float a) { return clamp(a,0.,1.); }
  ${BLAZE}
  ${INK}
  // Its own flame for every stroke: grain along it, grain upwards, how fast it climbs, how much soot it carries.
  const vec4 KIND[4]=vec4[4](vec4(.62,.60,3.4,.55),vec4(1.75,.55,8.6,.05),vec4(.95,.38,6.6,.25),vec4(.72,.44,4.6,.38));
  const vec4 LEAN=vec4(.05,.46,.26,.16);
  vec4 noise3(vec3 p) { return textureLod(grain,p+seed,0.); }
  const mat3 ASKEW=mat3(.36,-.80,.48,.48,.60,.64,-.80,0.,.60);
  vec3 bq; float bg;
  vec3 tongue(vec3 q) {
    vec4 a=noise3(q*.081); vec3 warp=a.rgb-.5;
    bq=q*.187+warp*.21; vec4 b=noise3(bq), c=noise3(q*.435+.17*(b.rga-.5)+warp*.21), e=noise3(q*1.03+.3*(c.gbr-.5)); bg=b.g;
    return vec3(.45*a.r+.33*b.r+.22*c.r+.17*(e.r-.5),.52*a.g+.30*b.g+.18*c.b,c.a);
  }
  vec3 soot(vec3 n,float under,float hard) {
    float sun=sat(.42+hard*(bg-noise3(bq+vec3(-.035,.050,-.022)).g)), roll=smoothstep(.28,.74,n.y), near1=min(1.,under*1.4);
    return mix(vec3(.0044,.0038,.0040),mix(vec3(.070,.050,.046),vec3(.082,.040,.028),near1)*(.15+1.25*roll),sun*(.2+.8*sun))+vec3(.46,.052,.004)*under*(1.-.9*sun)*(.05+.95*roll*roll);
  }
  // Cull only after the last sword and surge. The original ray endpoints,
  // jitter and march are untouched. Check eight intervals against the same
  // distance map as body(), allowing the full lean of ANY initial stroke.
  bool written;
  float lastPossible(vec3 a,vec3 b) {
    if(!written || bladeA.w>.01) return 1.;
    vec4 height=max(1.67*tall,1.46*blow);
    // A stroke can lower lim to zero only below 1.3 H + 1.6, d <= w + 1.6.
    vec4 top=1.3*height+1.6, reach=max(vec4(3.45),2.75+.06*height);
    vec4 strokeReach=reach, strokeTop=top;
    float inner=-1.;
    if(front.z>.01){
      // dF <= 1.4 requires xf <= .7*(1 + 1.4/(.58*min(.7,hf)))
      // on the outer side. Include all of the interior and the noise warp.
      float outer=front.x+2.25*min(1.,front.x*.2)+.7*(1.+1.4/(.58*min(.7,.3*front.y)));
      inner=front.x-2.25-2.6*(1.+1.4/(.58*min(2.6,.3*front.y)));
      reach=max(reach,vec4(outer));
      top=max(top,vec4(1.8*front.y*(1.+1.4/(.58*.7))));
    }
    // Edge is distance to a polyline minus a varying half-width (0..2 m).
    // Two bilinear footprints (37/368 m texels) plus half-float rounding
    // fit in another .4 m. Clamping the midpoint only brings it closer
    // to the lines inside the map; inkAt adds back the outside distance.
    vec3 span=(b-a)*.125;
    float radius=.5*length(span.xz), dy=.5*abs(span.y);
    for(int k=7;k>=0;k--){
      vec3 p=a+(float(k)+.5)*span;
      vec2 uv=inkUv(p.xz);
      float outside=length((uv-clamp(uv,0.,1.))*${MAP.side.toFixed(1)});
      vec4 distanceAtMid=textureLod(edge,uv,0.)+outside;
      // Projection onto the map and the residual are both nonexpansive.
      // Together their lengths vary by at most sqrt(2) times the movement.
      float pad=2.4+1.415*(radius+.461*(p.y+dy));
      vec4 low=distanceAtMid-pad;
      bool stroke=any(lessThanEqual(max(low-strokeReach,vec4(p.y-dy-.01)-strokeTop),vec4(0.)));
      bool frontHit=front.z>.01 && all(greaterThanEqual(distanceAtMid+pad,vec4(inner))) &&
        any(lessThanEqual(max(low-reach,vec4(p.y-dy-.01)-top),vec4(0.)));
      if(stroke || frontHit) return float(k+1)*.125;
    }
    return 0.;
  }
  float body(vec3 p,out vec3 rgb) {
    vec4 U, D; float lim=1e3, man=length(p.xz-hero);
    // Once every stroke is complete, U-run is below every edge and the
    // first lookup needs no arc coordinates. Retain the outside offset for ties.
    if(written){
      vec2 uv=inkUv(p.xz);
      D=textureLod(edge,uv,0.)+length((uv-clamp(uv,0.,1.))*${MAP.side.toFixed(1)});
      U=vec4(0.);
    } else D=inkAt(p.xz,U);
    int i=nearest(D);
    vec4 K=KIND[i]; vec2 T=WAY[i];
    // It leans the way the stroke went; hardest right behind the sword.
    float back0=run[i]-U[i], fresh=wall[i]*smoothstep(-.2,pace[i],back0), lean=LEAN[i]+.075*fresh;
    vec2 g=p.xz-T*lean*p.y*(1.-.5*sat(blow[i]*.2)); D=inkAt(g,U); int j=nearest(D); if(j!=i){ i=j; K=KIND[i]; T=WAY[i]; }
    float d=D[i], u=U[i], s=u/LONG[i], back=run[i]-u;
    vec4 slow=noise3(vec3(g*.061,.17+.21*float(i)+age*.05));
    // Height of what is written: uneven, more where the brush pressed; the wall behind the sword.
    float w=1.30+.55*smoothstep(-.6,-1.6,texelFetch(edge,ivec2(inkUv(g)*368.),0)[i]);
    float H=tall[i]*(.42+1.25*smoothstep(.33,.68,slow.r))*smoothstep(-.1,1.,back)*mix(1.,.40,smoothstep(.70,1.,s))*(dying[i]>0.?smoothstep(dying[i]*.78,dying[i]*.78+.16,slow.g+.18*(slow.a-.5)):1.)+wall[i]*smoothstep(-.15,pace[i],back)*(.35+1.3*smoothstep(.30,.68,slow.g))*mix(1.,.5,smoothstep(.62,1.,s));
    // The curtain, once the break has passed here.
    // Before the break, both curtain uniforms are zero. Skip the two volume
    // reads on those steps, preserving the march distance and every live sample.
    float Hb=0., tear=0.;
    if(blow[i]!=0. || torn[i]!=0.){
      float b=burst[i]-u+step(0.,burst[i])*(6.5*(noise3(vec3(p.x*.10,p.y*.13-age*.5,p.z*.10+.3)).g-.5)-.16*p.y), up=smoothstep(0.,5.,b);
      Hb=blow[i]*up*(.46+1.0*smoothstep(.34,.66,noise3(vec3(g*.045,.61+.3*float(i))).g+.10*(slow.b-.5)));
      tear=step(0.,b)*torn[i];
    }
    H=max(H,Hb); w=mix(w,1.15+.06*H,sat(Hb*.3));
    float dC=1e3, dF=1e3, x=0.; 
    if(H>.05){
      x=d+w; dC=(length(vec2(max(x,0.)/w,p.y/H))-1.)*min(w,H)*.60; if(d<0. && p.y<.4) dC=min(dC,-.12);
      lim=min(lim,p.y>H*1.3+1.6?(p.y-H*1.3-1.2)/fall:max(dC-1.2,(d-w-1.6)*.6));
    } else lim=max(.2,(d-1.)*.6);
    // The front of the last blast.
    float hf=0., xf=0.;
    if(front.z>.01){
      vec4 lay=noise3(vec3(p.xz*.05,.33)); float e=min(min(D.x-U.x*0.,D.y),min(D.z,D.w)); xf=e-front.x+4.5*(lay.b-.5)*min(1.,front.x*.2); hf=max(.05,front.y*(.3+1.5*smoothstep(.32,.7,lay.g)));
      float wd=xf>0.?.7:2.6; dF=(length(vec2(xf/wd,p.y/hf))-1.)*min(wd,hf)*.58+1.2*(1.-front.z); lim=min(lim,dF-1.4);
    }
    // Fire that streams off the blade.
    float dB=1e3, along1=0.; vec3 off=vec3(0.); float WL=length(bladeW);
    if(bladeA.w>.01){
      vec3 ab=bladeB.xyz-bladeA.xyz; along1=sat(dot(p-bladeA.xyz-bladeW*.25,ab)/dot(ab,ab)); off=p-bladeA.xyz-ab*along1; vec3 W=bladeW/max(WL,.01); float s1=dot(off,W), tail=clamp(s1,0.,WL*(1.-.55*along1));
      dB=length(off-W*tail)-bladeB.w*(1.-.45*along1)*(1.-.75*tail/max(WL,.01)); lim=min(lim,dB-1.1);
    }
    if(lim>0.) return max(.14,lim);
    float F=-1e3, heat=0., S=-1e3; vec3 smoke=vec3(0.);
    vec2 q=vec2(dot(p.xz,T),dot(p.xz,vec2(-T.y,T.x))); 
    if(dC<1.2){
      float hot=sat(Hb*.25), v=p.y/H, fast=mix(K.z,13.,hot);
      vec3 n=tongue(ASKEW*vec3(q.x*mix(K.x,1.25,hot)-lean*p.y,p.y*mix(K.y,.24,hot)-age*fast*mix(1.,.6,hot),q.y*mix(1.25,1.1,hot)));
      F=-dC*1.05+mix(2.9,4.4,hot)*(n.x-.5)*min(1.,H)-.02-2.2*tear*smoothstep(.40,.62,n.y);
      // Dry brush: towards its end the stroke parts into streaks that run along it.
      float streak=noise3(vec3(q.x*.035,q.y*.62,.4+.2*float(i))).r, dry=smoothstep(.45,.95,s)*(1.-hot); F-=1.9*dry*smoothstep(.50,.62,streak);
      // The living line: hottest where stone and fire meet and where the brush pressed, never even; dark folds inside.
      float line=exp(-pow((d+.22)/.36,2.))*smoothstep(1.1,.1,p.y)*smoothstep(.38,.66,slow.b+.25*(n.x-.5)), young=sat(wall[i]*.22);
      float h=mix(.53,.73,hot)+.26*sat(F)+mix(1.75,1.55,hot)*(n.x-.5)+.32*(n.z-.43)-mix(.22,.42,hot)*sat(v-.25)-(.30+.34*K.w)*smoothstep(.46,.66,n.y)*sat(.45+v)+.42*line+.36*young*sat(1.1-v)+.16*(slow.a-.4);
      h-=.75*cool+.55*tear*sat(v+.2); heat=h;
      S=(1.3*K.w+.7*hot+.35*tear-1.1*step(0.,burst[i])*(1.-hot))*sat(v*1.4-.35)-dC*.8+2.4*(n.y-.56)-.6; smoke=soot(n,(.35+.75*hot)*sat(1.25-v)*(1.-.6*tear),2.4);
    }
    if(dF<1.4){
      float back2=sat(-xf/2.6); vec3 n=tongue(ASKEW*vec3(p.x*1.3,p.y*.62-age*6.,p.z*1.3+age*3.)); float f=-dF*.9+4.2*(n.x-.5)-.1-.9*back2*back2;
      float h=.56+.24*sat(f)+2.1*(n.x-.5)+.35*(n.z-.43)-.5*sat(p.y/hf-.3)-.5*back2-.6*smoothstep(.48,.65,n.y)-.6*(1.-front.z)+.30*front.w; heat=mix(heat,h,smoothstep(-.3,.3,f-F)); F=max(F,f);
      float k=1.2-.9*abs(xf+1.6)/1.6+2.4*(n.y-.52)-1.4*(1.-front.z)-1.6*front.w; if(k>S){ S=k; smoke=soot(n,.6*front.z*sat(1.2-p.y/hf),2.6); }
    }
    if(dB<1.1){
      vec3 W=bladeW/max(WL,.01); float s1=dot(p,W), v=sat(dot(off,W)/max(WL,.3)); vec3 o=p-W*s1, n=tongue(ASKEW*(o*1.55+W*(s1*.42-age*7.)));
      float f=-dB*1.15+3.6*(n.x-.47)+.16-.9*v*smoothstep(.42,.6,n.y)-1.5*smoothstep(-.05,.40,off.y)*smoothstep(1.7,.4,dot(off,W)), h=.66+.30*sat(f)+1.5*(n.x-.5)+.3*(n.z-.43)-.42*v-.45*smoothstep(.47,.64,n.y); f=mix(-1.,f,bladeA.w); heat=mix(heat,h,smoothstep(-.3,.3,f-F)); F=max(F,f);
    }
    float keep=smoothstep(1.,2.3,man+max(0.,p.y-3.4)*2.), a=smoothstep(.0,.55,F)*keep, c=.9*smoothstep(.0,.95,S)*keep, all=a+c*(1.-a);
    if(all<.002) return stepSize;
    heat-=.17*(1.-a); vec3 burn=fire(min(heat,1.06))+smoke*(1.-smoothstep(.24,.50,heat));
    rgb=mix(smoke,burn,a/all);
    return -all;
  }
`;

const flame = /* glsl */ `${field}
  void main() {
    vec3 eye=cameraPosition-mid, dir=normalize(local-eye);
    vec3 nearT=(-halfBox-eye)/dir, farT=(halfBox-eye)/dir, lo=min(nearT,farT), hi=max(nearT,farT);
    float t=max(max(max(lo.x,lo.y),lo.z),0.), end=min(min(hi.x,hi.y),hi.z);
    written=all(equal(wall,vec4(0.))) && all(greaterThan(run,LONG+4.));
    float last=lastPossible(eye+t*dir+mid,eye+end*dir+mid);
    if(last==0.) discard;
    float stopAt=last==1. ? end : min(end,t+(end-t)*last+.01);
    float grit=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*floor(mod(age*60.+.5,64.)),vec2(.06711056,.00583715))));
    t+=stepSize*grit; fall=max(.2,-dir.y);
    vec4 sum=vec4(0.); float first=end; bool lit=false;
    for(int i=0;i<110;i++){
      if(t>=stopAt || sum.a>.97) break;
      vec3 p=eye+t*dir+mid, rgb; float s=body(p,rgb);
      grit=fract(grit+.618034);
      if(s>0.){ t+=s*(.80+.20*grit); continue; }
      float ds=stepSize*(.66+.68*grit), a=(1.-sum.a)*(1.-exp(2.0*s*ds));
      sum+=vec4(rgb,1.)*a;
      if(!lit && sum.a>.002){ first=t; lit=sum.a>.10; }
      t+=ds;
    }
    if(sum.a<.003) discard;
    #ifdef SPLIT_DISTANCE
    // Local metres for the edge pass. Even the farthest camera fits inside 1024 m.
    gl_FragDepth=first/1024.;
    #else
    vec3 q=eye+(first-.8)*dir+mid;
    vec4 clip=projectionMatrix*viewMatrix*vec4(q,1.);
    gl_FragDepth=.5+.5*clip.z/clip.w;
    #endif
    gl_FragColor=sum;
  }
`;

/** Metres the written strokes burn when all is still: squat, quick, tall, heavy. */
export const BURNS = [1.55, 2.0, 2.9, 2.3] as const;
export class WriteFire {
  readonly ink = inkUniforms();
  private readonly u;
  readonly mesh;
  constructor(soft: THREE.Scene) {
    const four = () => ({ value: new THREE.Vector4() });
    this.u = {
      ...this.ink,
      grain: { value: volumeNoise() },
      halfBox: { value: new THREE.Vector3(1, 1, 1) },
      mid: { value: new THREE.Vector3() },
      hero: { value: new THREE.Vector2() },
      age: { value: 0 },
      seed: { value: 0 },
      stepSize: { value: 0.16 },
      tall: four(),
      wall: four(),
      pace: { value: new THREE.Vector4(...BLOWS.map((b, i) => (3 * strokes[i]!.long) / b.runs)) },
      blow: four(),
      torn: four(),
      front: four(),
      cool: { value: 0 },
      dying: four(),
      bladeA: four(),
      bladeB: four(),
      bladeW: { value: new THREE.Vector3(0, 1, 0) },
    };
    this.mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        premultipliedAlpha: true,
        side: THREE.BackSide,
        vertexShader: "uniform vec3 halfBox, mid; varying vec3 local; void main() { local=position*halfBox; gl_Position=projectionMatrix*viewMatrix*vec4(local+mid,1.); }",
        fragmentShader: flame,
      }),
    );
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.name = "fire-write-flame";
    soft.add(this.mesh);
  }
  hide() {
    this.mesh.visible = false;
  }
  /** The burning blade: from its point, `up` (unit) the blade, streaming off along `w` (m). */
  blade(tip: THREE.Vector3, up: THREE.Vector3, long: number, w: THREE.Vector3, k: number) {
    this.u.bladeA.value.set(tip.x, tip.y, tip.z, k);
    this.u.bladeB.value.set(tip.x + up.x * long, tip.y + up.y * long, tip.z + up.z * long, 0.86);
    this.u.bladeW.value.copy(w);
  }
  /** One frame at tick `f`; `t` seconds of the story. */
  set(f: number, t: number, seed: number, hero: THREE.Vector3) {
    const { u, ink } = this,
      down = sunk(f),
      wrote = [0, 1, 2, 3].map((i) => writtenTo(i, f)),
      broke = [0, 1, 2, 3].map((i) => burstTo(i, f));
    ink.run.value.fromArray(wrote.map((x) => (x < 0 ? -60 : x)));
    ink.burst.value.fromArray(broke.map((x) => (x < 0 ? -60 : x)));
    u.age.value = t;
    u.seed.value = hash(seed) * 0.7;
    u.hero.value.set(hero.x, hero.z);
    const swell = ease((f - BREAKS + 8) / 8);
    // A written stroke is high at once and settles while it is left to itself; then the fire runs down into the stone.
    const now = WRITTEN + 10 - f;
    u.tall.value.fromArray(BURNS.map((h, i) => (wrote[i]! < 0 ? 0 : broke[i]! < 0 ? h * (1 + 0.45 * clamp(now / 60)) * (1 - 0.97 * down) + 0.5 * swell : 1.25 + 0.12 * h)));
    u.dying.value.fromArray(LEFT.map(([at, n]) => clamp((f - at + 60) / (n + 60))));
    u.wall.value.fromArray(BLOWS.map((_, i) => surges(i, f)));
    u.blow.value.fromArray(BURST.map((b, i) => (broke[i]! < 0 ? 0 : b.high * (0.85 + 0.25 * clamp((f - b.at) / 16)) * stands(i, f))));
    u.torn.value.fromArray(BURST.map((b) => ease((f - b.at - b.hold + 3) / (b.falls + 6)) * fade(f, b.at + b.hold + b.falls, 20)));
    const out = outAt(f);
    u.front.value.set(out, 1 + 4.6 * Math.exp(-out / 11), f < BLAST ? 0 : ease((f - BLAST) / 3) * fade(f, BLAST + 24, 36), Math.exp(-Math.max(0, f - BLAST) / 13));
    u.cool.value = 0.22 * ease((f - BLAST - 20) / 90);
    const high = f < BLOWS[3].cut + 26 ? 15 : f < SINKS_HIGH ? 7.5 : f < BLAST + 62 ? 15 : 4;
    // Keep the running front inside the volume even beyond the lab camera.
    const extra = u.front.value.z > 0 ? out + 3 : 0;
    u.halfBox.value.set(19 + extra, high / 2, 17 + extra);
    u.mid.value.set(MAP.x, high / 2 + 0.03, -5.2);
    u.stepSize.value = f < SINKS_HIGH ? (f > BLOWS[3].cut && f < BLOWS[3].cut + 26 ? 0.165 : 0.14) : f > BLAST - 2 && f < BLAST + 34 ? 0.265 : f > BURST[3].at && f < BLAST ? 0.2 : 0.17;
    this.mesh.visible = f > 6 && f < LEFT[3][0] + LEFT[3][1] && !(down > 0.995 && f < BREAKS - 8);
  }
}
const SINKS_HIGH = BREAKS - 6;
