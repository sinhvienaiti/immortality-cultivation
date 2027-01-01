// Source: captures/tu-tien/element-swords/tho-r11-src/earth-jet.ts sha256 58e59c01d0b0 @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** The last heave of the earth sword, r11 (Claude, 24/12/2026): the melt of the Sea of Fire r9 (fire-sea-melt.ts; its shaders unchanged) as one short thick jet: solid streams of white-hot stone in flight, white where they are thick, gold and red at the rim, black
 * scabs once they cool; every stream flies its own arc, so nothing in it stands. World metres; seconds since it broke out. */
import * as THREE from "three";
import { FIRE, volumeNoise } from "./earth-flame";
import { hash } from "../light-skill-kit";

/** The air brakes it (DRAG, 1/s) and it falls at last at PULL / DRAG m/s: a hard start, a short top. */
const DRAG = 2.2,
  PULL = 60;

const flight = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D grain; uniform vec3 uAt; uniform float uT;
  attribute vec3 iO; attribute vec4 iV, iB; // where it leaves the ground · speed, seed · birth, seconds it pours, half width, 0 stream 1 drop
  varying vec3 vW, vN; varying vec4 vM; // round it (cos, sin), second its matter left, seconds in flight
  varying float vR, vTorn; // half its thickness · 0…1 how far a thick stream is eaten into rags as it falls
  float n1(float a,float b) { return 2.*textureLod(grain,vec3(a,b,b*.37+.13),0.).r-1.; }
  vec3 centre(float s,float tau) {
    float k=clamp(tau/max(iB.y,.02),0.,1.); vec3 v=iV.xyz;
    if(iB.w<.5) { v*=mix(1.,mix(.50,.66,smoothstep(1.,1.8,iB.z)),pow(k,1.2)); v.xz+=.050*length(iV.xyz)*vec2(n1(tau*1.1+iV.w,iV.w*3.1),n1(tau*1.1+iV.w+.5,iV.w*5.7)); }
    float e=(1.-exp(-${DRAG.toFixed(2)}*s))/${DRAG.toFixed(2)}; return iO+v*e-vec3(0.,${(PULL / DRAG).toFixed(2)}*(s-e),0.);
  }
  vec3 place(float a,float u,out float tau,out float s,out float rad) {
    float now=uT-iB.x, s0=max(0.,now-iB.y); s=mix(s0,now,u); tau=now-s;
    vec3 c=centre(s,tau), way=centre(s+.008,tau-.008)-centre(s-.008,tau+.008), t=normalize(way+vec3(1e-4,2e-4,0.)); float pace=length(way)/.016; // metres of stream to a second of matter: near its turning point it bunches up
    vec3 x=normalize(cross(t,vec3(.23,.11,1.))), y=cross(t,x); vec2 cs=vec2(cos(a),sin(a));
    float w=iB.z, thick=iB.w<.5?smoothstep(.45,.80,w):0., br=clamp(s*mix(1.9,.85,smoothstep(.4,1.2,w)),0.,1.35);
    if(iB.w<.5){
      float l1=n1(tau*mix(4.2,2.1,smoothstep(.4,1.,w))+iV.w,iV.w*2.3), l2=n1(tau*6.1+iV.w*2.,iV.w*4.1+.4), head=clamp((u-.93)/.07,0.,1.);
      rad=w*sqrt(max(0.,1.-head*head))*(s0>0.?smoothstep(0.,.14,u):1.)*(1.+(.24*l1+.13*l2)*(1.-.75*thick))*(1.-.22*br)*mix(1.,.10,pow(smoothstep(mix(.22,.42,smoothstep(1.,1.8,w)),1.,u),mix(.8,1.15,smoothstep(.4,1.2,w)))); // every one runs out into a long point, never a round tip
      float late=max(smoothstep(.40,1.05,s),smoothstep(.62,1.12,now)), l3=n1(tau*9.+iV.w*3.,iV.w*6.7);
      rad*=mix(smoothstep(-1.05+1.05*br,-.55+1.15*br,l1+.55*l2+.30)*mix(1.,.34,late)*mix(1.,smoothstep(-.25,.35,l3+.4*l2),late),smoothstep(5.,21.,pace)*mix(1.,.24,smoothstep(.42,.95,s))*mix(1.,.09,smoothstep(.45,1.02,now)),thick); // thin ones pull into necks and part; thick ones thin away toward their turning point and come down as rags and drops
      rad*=1.+.45*exp(-max(0.,c.y)*.5);
    } else rad=w*pow(max(u,.001),.7)*sqrt(max(0.,1.-pow(clamp((u-.70)/.30,0.,1.),2.)));
    float lobe=textureLod(grain,vec3(cs*.13+iV.w,tau*1.5+s*.12),0.).g-.5;
    rad*=1.+(iB.w<.5?.85:.5)*lobe*(.6+.4*br);
    return uAt+c+(x*cs.x+y*cs.y)*rad;
  }
  void main() {
    float now=uT-iB.x; if(now<=0. || now>4.){ gl_Position=vec4(2.,2.,2.,1.); return; }
    float a=position.x*6.2831853, u=position.y, tau,s,rad,q1,q2,q3; vec3 p=place(a,u,tau,s,rad);
    vec3 e1=place(a+.05,u,q1,q2,q3)-place(a-.05,u,q1,q2,q3), e2=place(a,min(1.,u+.008),q1,q2,q3)-place(a,max(0.,u-.008),q1,q2,q3);
    vN=normalize(cross(e2,e1)+1e-7); vW=p; vM=vec4(cos(a),sin(a),tau+iV.w*9.,s); vTorn=(iB.w<.5?smoothstep(.45,.80,iB.z):0.)*max(smoothstep(.55,1.25,s),smoothstep(.58,1.12,now)); vR=max(rad,.02); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }
`;
const matter = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D grain; uniform float uHot; varying vec3 vW, vN; varying vec4 vM; varying float vR, vTorn;
  ${FIRE}
  vec3 relief(vec3 P,vec3 N,float h) { vec3 sx=dFdx(P), sy=dFdy(P), r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1); return normalize(abs(det)*N-sign(det)*(dFdx(h)*r1+dFdy(h)*r2)); }
  void main() {
    if(vW.y<.03) discard;
    vec3 v=normalize(cameraPosition-vW), n=normalize(vN); if(dot(n,v)<0.) n=-n;
    // The pattern rides on the matter and is drawn out along its way.
    float w=min(vR,1.4); vec4 a=textureLod(grain,vec3(vM.xy*w*.17,vM.z*1.5),0.), b=textureLod(grain,vec3(vM.xy*w*.42+.2*a.rg,vM.z*4.3),0.), d=textureLod(grain,vec3(vM.xy*w*1.1+.15*b.rb,vM.z*11.+vM.w*.3),0.);
    // Falling, it tears: long holes open along its way, wider and wider, their edges the hottest.
    float left=.46*textureLod(grain,vec3(vM.xy*.21,vM.z*1.9+.3),0.).g+.34*textureLod(grain,vec3(vM.xy*.55,vM.z*4.6),0.).g+.20*d.g-(.10+.50*vTorn); if(vTorn>.001 && left<0.) discard;
    n=relief(vW,n,(.34*a.g+.20*b.g+.08*d.g)*min(1.,vR*1.6));
    float nv=max(0.,dot(n,v)), cool=smoothstep(.10,1.75,vM.w+.5*(a.r-.5))*(1.+.5*smoothstep(.35,.10,vR)), scab=smoothstep(.62-.24*cool,.74-.20*cool,.52*a.g+.33*b.g+.22*(d.r-.5)+.05);
    float h=1.10-.60*pow(1.-nv,1.35)-.36*cool+1.15*(a.r-.5)+.95*(b.r-.5)+.40*(d.r-.5)+.20*smoothstep(.5,.9,b.a)+.20*exp(-vM.w*5.)-scab*(.30+.55*cool)+.34*vTorn*smoothstep(.09,.0,left);
    vec3 c=mix(vec3(.018,.012,.010)*(.5+d.g),fire(h*uHot),smoothstep(.12,.40,h));
    c+=vec3(1.,.86,.66)*pow(max(0.,dot(n,normalize(vec3(-.45,.78,.44)+v))),46.)*.55*(.3+.7*scab)+fire(.72)*pow(1.-nv,3.)*.22;
    gl_FragColor=vec4(c,1.);
  }
`;

/** A tube, `round` × `along`: x once round it, y from its youngest matter to its head. */
function tube(round: number, along: number) {
  const g = new THREE.InstancedBufferGeometry(),
    p: number[] = [],
    ix: number[] = [];
  for (let b = 0; b <= along; b++)
    for (let a = 0; a <= round; a++) {
      p.push(a / round, b / along, 0);
      if (a < round && b < along) {
        const i = b * (round + 1) + a;
        ix.push(i, i + 1, i + round + 1, i + 1, i + round + 2, i + round + 1);
      }
    }
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.instanceCount = 0;
  return g;
}

export class Jet {
  private readonly u = { grain: { value: volumeNoise() }, uAt: { value: new THREE.Vector3() }, uT: { value: 0 }, uHot: { value: 1 } };
  private readonly parts;
  constructor(parent: THREE.Object3D) {
    const material = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: flight, fragmentShader: matter, side: THREE.DoubleSide });
    this.parts = (
      [
        [26, 110, 16],
        [14, 70, 28],
        [9, 12, 120],
      ] as const
    ).map(([round, along, cap], i) => {
      const g = tube(round, along),
        rows = [3, 4, 4].map((n) => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n)),
        mesh = new THREE.Mesh(g, material);
      ["iO", "iV", "iB"].forEach((name, j) => g.setAttribute(name, rows[j]!));
      mesh.frustumCulled = mesh.visible = false;
      mesh.renderOrder = 5.4;
      mesh.name = ["es-jet", "es-jet-streams", "es-jet-drops"][i]!;
      parent.add(mesh);
      return { g, rows, mesh, cap, n: 0 };
    });
  }
  private add(part: number, o: readonly [number, number, number], v: readonly [number, number, number], seed: number, birth: number, pour: number, wide: number) {
    const p = this.parts[part]!;
    if (p.n >= p.cap) return;
    p.rows[0]!.setXYZ(p.n, ...o);
    p.rows[1]!.setXYZW(p.n, ...v, seed % 1);
    p.rows[2]!.setXYZW(p.n++, birth, pour, wide, part === 2 ? 1 : 0);
  }
  /** Written once a cast; `foot`: where it breaks out, from `at`. One short thick bundle, half as high as the blast; a crown of a few thinner ones; heavy drops. */
  plan(seed: number, foot: THREE.Vector2, few: boolean) {
    const h = (i: number, k: number) => hash(seed * 3.1 + i * 7.31 + k * 1.93), { x, y: z } = foot; for (const p of this.parts) p.n = 0;
    for (let i = 0; i < 15; i++) { const w = i * 2.399 + seed, d = 2.0 * Math.sqrt((i + .3) / 15), out = 1 + 9 * (d / 2.0) * (.25 + .75 * h(i, 2)); this.add(0, [x + d * Math.cos(w), -.5, z + d * Math.sin(w)], [Math.cos(w) * out, (i < 4 ? 58 - 5 * i : 48 - 16 * (d / 2.0) - 10 * h(i, 3)), Math.sin(w) * out + 2.5], h(i, 4), i < 4 ? .012 * i : .12 * h(i, 5), .34 * (.6 + .4 * h(i, 6)), .42 + .46 * h(i, 7)); }
    for (let i = 0; i < (few ? 10 : 26); i++) { const w = i * 2.39996 + .8 * h(i, 11), out = 5 + 14 * h(i, 13), d = 1.3 + 1.0 * h(i, 14); this.add(1, [x + d * Math.cos(w), -.3, z + d * Math.sin(w)], [Math.cos(w) * out, 18 + 22 * h(i, 12), Math.sin(w) * out * .9 + 1.5], h(i, 15), .22 * h(i, 16) ** 1.6, .08 + .16 * h(i, 17), .11 + .20 * h(i, 18) ** 1.5); }
    for (let i = 0; i < (few ? 30 : 110); i++) { const w = i * 2.39996 + .9 * h(i, 21), out = 3 + 17 * h(i, 22) ** 1.2, big = i < 18; this.add(2, [x + Math.cos(w), 0, z + Math.sin(w)], [Math.cos(w) * out, 16 + 26 * h(i, 23), Math.sin(w) * out], h(i, 24), .02 + .30 * h(i, 25), big ? .06 : .035, big ? .11 + .10 * h(i, 26) : .03 + .07 * h(i, 26) ** 2); }
    for (const p of this.parts) { for (const a of p.rows) a.needsUpdate = true; p.g.instanceCount = p.n; }
  }
  /** `t`: seconds since it broke out. */
  show(at: THREE.Vector3, t: number) {
    this.u.uAt.value.copy(at).setY(0);
    this.u.uT.value = t;
    for (const p of this.parts) p.mesh.visible = t > 0 && t < 1.12;
  }
  hide() {
    for (const p of this.parts) p.mesh.visible = false;
  }
}
