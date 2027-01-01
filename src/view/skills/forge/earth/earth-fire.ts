// Source: captures/tu-tien/element-swords/tho-r11-src/earth-fire.ts sha256 ee9d4ba35b65 @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** The blast of the earth sword, r9 (Claude, 24/12/2026): the burst and the wall of fire of the Sea of Fire r9 (fire-sea-storm.ts), without what burns there afterwards; its smoke brown and violet. White-gold and larger than the mountain for a
 * third of a second, torn open from the middle, its rim rolls out low over the court; then it is dark smoke. Marched at half size (fire-sea-soft.ts), cut by the depth of the picture: rock before it stands black. */
import { fireFolds, SplitVolume } from "../split-volume";
import * as THREE from "three";
import { FIRE, volumeNoise } from "./earth-flame";
import { clamp, ease, fade, hash } from "../light-skill-kit";

const field = /* glsl */ `
  precision highp sampler3D;
  uniform mat4 projectionMatrix;
  uniform sampler3D grain;
  uniform vec3 origin, halfBox; uniform vec2 hero;
  uniform float age, seed, stepSize;
  uniform vec4 dome;    // reach, height, white 0…1, how far it has cooled 0…1
  uniform vec4 wall;    // radius, height, thickness, life 0…1
  varying vec3 local;
  float fall;
  float sat(float a) { return clamp(a,0.,1.); }
  float smin(float a,float b,float w) { float k=max(0.,w-abs(a-b)); return min(a,b)-.25*k*k/w; }
  ${FIRE}
  vec4 noise3(vec3 p) { return textureLod(grain,p+seed,0.); }
  const mat3 ASKEW=mat3(.36,-.80,.48,.48,.60,.64,-.80,0.,.60); // the grain stands askew to the eye, or its cells show as squares
  vec3 bq; float bg; vec2 slowAt=vec2(1e4); vec4 slowIs=vec4(0.); // the slowest noise hardly changes from step to step: read again only after a hand's breadth of way
  /** x: plume, y: billows (dark where they fold), z: threads. */
  vec3 tongue(vec3 q) {
    vec4 a=noise3(q*.081); vec3 warp=a.rgb-.5;
    bq=q*.187+warp*.21; vec4 b=noise3(bq), c=noise3(q*.435+.17*(b.rga-.5)+warp*.21); bg=b.g;
    return vec3(.45*a.r+.33*b.r+.22*c.r,.52*a.g+.30*b.g+.18*c.b,c.a);
  }
  // Smoke: blue-black, a cold lit side, fire light from below on the rest.
  vec3 soot(vec3 n,float under) {
    float sun=sat(.42+2.7*(bg-noise3(bq+vec3(-.035,.050,-.022)).g)), roll=smoothstep(.28,.74,n.y), near1=min(1.,under*1.4);
    return mix(vec3(.0046,.0038,.0064),mix(vec3(.076,.064,.108),vec3(.080,.048,.036),near1)*(.15+1.25*roll),sun*(.2+.8*sun))+vec3(.46,.052,.004)*under*(1.-.9*sun)*(.05+.95*roll*roll);
  }
  float body(vec3 p,out vec3 rgb) {
    float r=length(p.xz), re=length(vec2(p.x,p.z*(p.z>0.?1.35:1.))), lim=1e3, safe=1e3, dM=1e3, dW=1e3, x=0., hw=1., wob=0.; vec2 dir=p.xz/max(r,.05);
    if(dome.x>.1 || wall.w>.01){
      vec2 gone9=p.xz-slowAt; if(dot(gone9,gone9)>.09){ slowIs=noise3(vec3(p.xz*.036,.31)); slowAt=p.xz; } vec4 slow=slowIs; wob=6.*(slow.b-.5);
      if(dome.x>.1){
        float R=max(.5,dome.x+wob), H=dome.y*(.55+.95*slow.g);
        dM=(length(vec2(r/R,p.y/H))-1.)*min(R,H)*.72;
        if(wall.w>.01) dM=max(dM,wall.x-r+.7*wob); // torn open from the middle
      }
      if(wall.w>.01){
        x=r-wall.x-.7*wob-.36*p.y; hw=wall.y*(.40+1.25*smoothstep(.32,.72,slow.g)); float w=x>0.?wall.z*.75:wall.z*1.7;
        dW=(length(vec2(x/w,p.y/hw))-1.)*min(w,hw)*.62+1.3*(1.-wall.w);
      }
      lim=min(lim,min(dM,dW)-1.7);
      if(wall.w>.01 && p.y<hw*1.4) safe=max(.30,(abs(x)-2.4)*.7);
    }
    if(lim>0.) return max(.15,min(lim,safe));

    float F=-1e3, heat=0., under=0.; vec3 n=vec3(.5);
    if(dM<1.7 || dW<1.7){
      float turn=age*2.4, co=cos(turn), si=sin(turn); vec2 e=mat2(co,-si,si,co)*vec2(x,p.y-.35*hw); // the crest rolls over itself, outwards
      float run=12.*(1.-exp(-age*4.2)), at=smoothstep(-.8,.8,dM-dW);
      vec3 q=mix(vec3(p.x,p.y*1.1-age*3.,p.z),vec3(dir.x*(r-run+12.),p.y*1.1-age*3.,dir.y*(r-run+12.)),smoothstep(.5,4.5,r));
      n=tongue(ASKEW*mix(q,vec3(dir.x*(15.+e.x),e.y-age*3.4,dir.y*(15.+e.x)),at));
      F=-smin(dM,dW,1.2)*.8+4.4*(n.x-.5)-.1;
      float black=smoothstep(.50,.68,n.y), core=dome.z*exp(-r*r/(dome.x*dome.x*.32+1.));
      float hD=.70+.20*sat(F/1.6)+1.9*(n.x-.5)+.34*(n.z-.43)+.80*core-.62*smoothstep(.40,1.02,r/max(dome.x,.1))*(1.-.5*dome.z)-1.05*dome.w-.46*black*(1.-core);
      float hW=.74+.28*sat(F/1.2)+1.7*(n.x-.5)+.34*(n.z-.43)+.30*exp(-x*x*.4)*sat(1.-p.y/hw)-.42*sat(p.y/hw-.55)-.46*black-.85*(1.-wall.w);
      heat=mix(hD,hW,at); under=.55*(1.-dome.w)*sat(1.2-r/16.)+.6*at*wall.w*sat(1.-p.y/hw);
    }
    float a=smoothstep(.0,.70,F), all=a*smoothstep(1.1,2.9,length(p.xz-hero));
    if(all<.002) return stepSize;
    heat-=.17*(1.-a); rgb=fire(heat); if(heat<.50) rgb+=soot(n,under)*(1.-smoothstep(.24,.50,heat));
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
      if(t>=end || sum.a>.955) break;
      vec3 p=eye+t*dir; p.y+=halfBox.y; vec3 rgb;
      float s=body(p,rgb);
      grit=fract(grit+.618034);
      if(s>0.){ t+=s*(.88+.12*grit); continue; }
      float ds=stepSize*(.66+.68*grit)*(1.+.7*sum.a*sum.a), a=(1.-sum.a)*(1.-exp(1.75*s*ds));
      sum+=vec4(rgb,1.)*a;
      if(!lit && sum.a>.002){ first=t; lit=sum.a>.10; }
      t+=ds;
    }
    if(sum.a>.955) sum/=sum.a; // what little was still to come is the same fire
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

export class Blast {
  private readonly u; private readonly mesh;
  readonly volume?: SplitVolume;
  constructor(soft: THREE.Scene, split = true) {
    this.u = { grain: { value: volumeNoise() }, origin: { value: new THREE.Vector3() }, halfBox: { value: new THREE.Vector3(1, 1, 1) }, hero: { value: new THREE.Vector2() }, age: { value: 0 }, seed: { value: 0 }, stepSize: { value: .2 }, dome: { value: new THREE.Vector4() }, wall: { value: new THREE.Vector4() } };
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, premultipliedAlpha: true, side: THREE.BackSide, vertexShader: "uniform vec3 origin,halfBox; varying vec3 local; void main() { local=position*halfBox; gl_Position=projectionMatrix*viewMatrix*vec4(origin+local,1.); }", fragmentShader: storm })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.name = "es-blast"; soft.add(this.mesh);
    if (split) this.volume = new SplitVolume(soft, this.mesh, fireFolds(field));
  }
  hide() { this.mesh.visible = false; }
  /** How far the wall of fire has run (m), s seconds after the burst. */
  static wall(s: number) { return 1.2 + 21 * clamp((s - .30) / .60) ** .95; }
  set(at: THREE.Vector3, hero: THREE.Vector3, s: number, seed: number) {
    const u = this.u, open = clamp((s - .30) / .60); u.age.value = s; u.seed.value = hash(seed); u.hero.value.set(hero.x - at.x, hero.z - at.z);
    u.dome.value.set(s < 1.12 ? 7.6 + 8.4 * (1 - (1 - clamp(s / .20)) ** 2.6) + 3.0 * clamp((s - .15) / .7) : 0, 9.0 + 4.0 * ease(s / .12) - 8.0 * ease((s - .30) / .6), fade(s, .35, .20), ease((s - .50) / .52)); u.wall.value.set(Blast.wall(s), 4.4 * ease((s - .28) / .14) * (1 - .35 * open), 1.6 + 1.0 * open, ease((s - .28) / .1) * fade(s, .80, .36));
    const height = 15.5 - 6 * ease((s - .5) / .4); const wide = Math.max(22.5, Blast.wall(s) + 8); /* the ring runs on in the wider view of the game: its room goes with it */ u.halfBox.value.set(wide, height / 2, wide - 1); u.origin.value.copy(at).setY(height / 2 + .035); u.stepSize.value = .21 + .06 * ease((s - .30) / .14) + .01 * ease((s - .46) / .12); this.mesh.visible = s >= 0 && s < 1.17;
  }
}
