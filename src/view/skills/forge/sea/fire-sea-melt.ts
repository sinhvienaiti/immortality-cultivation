// Source: captures/tu-tien/fire-sea-r10/r10-src/fire-sea-melt.ts sha256 9f0cefa5ef6a @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** The second summit of Phan Thien Hoa Hai (round 9, 24/12/2026): melt, not flame. The fire that ran back in under the crust breaks out once: a bundle of
 * thick streams of white-hot stone, a crown of thinner ones thrown wide, heavy drops that fall over the whole court and splash. Every stream is matter in
 * flight: what left the ground at second `tau` flies its own arc, so the column rises, leans, tears into lumps and falls back by itself; nothing in it
 * stands. Solid bodies drawn at full size: white where they are thick, gold and red at the rim, black scabs once they cool. Seconds count from the blow. */
import * as THREE from "three";
import { BREAK as BREAKS, HIT, WELLS as WELLED } from "../../../../content/data/fire-sea-clock";
import { volumeNoise } from "../../volume-noise";
import { FIRE } from "./fire-sea-body";
import { hash } from "../light-skill-kit";
import { grain } from "../meteor/meteor-fall-stone";

/** It breaks out; so long the ground throws it. The air brakes it (DRAG, 1/s) and it falls at last at PULL / DRAG m/s: a hard start, a hanging top. */
export const BREAK = BREAKS - HIT;
const POUR = 0.68,
  DRAG = 2.2,
  PULL = 60,
  reach = (s: number) => (1 - Math.exp(-DRAG * s)) / DRAG;
/** After it has broken out the hole wells up twice more: seconds after BREAK, how strong. Each time a few gobs go over the lip, outwards. */
export const WELLS = WELLED.map(([at, force]) => [at - BREAKS, force] as const);
/** A broken slab of the paving: a rough polygon with square edges, radius about one; its thickness is the scale in y (from Meteor Fall r14). */
export function slabShape(seed: number): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(2, 2, 2, 7, 2, 7).toNonIndexed(),
    p = box.getAttribute("position") as THREE.BufferAttribute,
    sides = Array.from({ length: 7 }, (_, i) => ({ a: ((i + 0.95 * hash(seed + i * 1.7)) / 7) * Math.PI * 2, h: 0.52 + 0.62 * hash(seed + i * 2.9) }));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      w = Math.atan2(z, x);
    let r = 1.25;
    for (const s of sides) {
      const c = Math.cos(w - s.a);
      if (c > 0.05) r = Math.min(r, s.h / c);
    }
    r *= Math.max(Math.abs(x), Math.abs(z));
    const u = r * Math.cos(w),
      v = r * Math.sin(w);
    p.setXYZ(i, u * (1 + 0.1 * grain(u * 3, y * 2, v * 3)), y * (1 + 0.22 * grain(u * 2.2 + 7, y * 5, v * 2.2)), v * (1 + 0.1 * grain(u * 3 + 9, y * 2, v * 3)));
  }
  box.deleteAttribute("uv");
  box.computeVertexNormals();
  return box;
}
export interface Landing {
  t: number;
  x: number;
  z: number;
  size: number;
}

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
      rad=w*sqrt(max(0.,1.-head*head))*(s0>0.?smoothstep(0.,.14,u):1.)*(1.+(.24*l1+.15*l2)*(1.-.30*thick))*(1.-.22*br)*mix(1.,.10,pow(smoothstep(mix(.22,.42,smoothstep(1.,1.8,w)),1.,u),mix(.8,1.15,smoothstep(.4,1.2,w)))); // every one runs out into a long point, never a round tip
      float late=max(smoothstep(.40,1.05,s),smoothstep(.62,1.12,now)), l3=n1(tau*9.+iV.w*3.,iV.w*6.7);
      rad*=mix(smoothstep(-1.05+1.05*br,-.55+1.15*br,l1+.55*l2+.30)*mix(1.,.34,late)*mix(1.,smoothstep(-.25,.35,l3+.4*l2),late),smoothstep(5.,21.,pace)*mix(1.,.24,smoothstep(.42,.95,s))*mix(1.,.09,smoothstep(.45,1.02,now)),thick); // thin ones pull into necks and part; thick ones thin away toward their turning point and come down as rags and drops
      rad*=(1.+.45*exp(-max(0.,c.y)*.5))*(.30+.70*smoothstep(0.,.20,now)); // it breaks out thin and widens
    } else { float m1=n1(u*1.7+iV.w*7.,iV.w*3.3), m2=n1(u*4.1+iV.w*11.,iV.w*5.9+.2), nose=mix(.55,.86,iV.w); rad=w*pow(max(u,.001),mix(.55,1.6,fract(iV.w*7.7)))*sqrt(max(0.,1.-pow(clamp((u-nose)/(1.-nose),0.,1.),2.)))*max(.3,1.+.55*m1); c+=(x*m1+y*m2)*w*(1.1-.5*u); } // bent and lumpy, never turned on a lathe
    float lobe=textureLod(grain,vec3(cs*(iB.w<.5?.13:.24)+iV.w,tau*1.5+s*.12+(iB.w<.5?0.:u*.35)),0.).g-.5;
    rad*=1.+(iB.w<.5?.85:1.15)*lobe*(.6+.4*br);
    return uAt+c+(x*cs.x+y*cs.y)*rad;
  }
  void main() {
    float now=uT-iB.x; if(now<=0. || now>4.){ gl_Position=vec4(2.,2.,2.,1.); return; }
    float a=position.x*6.2831853, u=position.y, tau,s,rad,q1,q2,q3; vec3 p=place(a,u,tau,s,rad);
    vec3 e1=place(a+.05,u,q1,q2,q3)-place(a-.05,u,q1,q2,q3), e2=place(a,min(1.,u+.008),q1,q2,q3)-place(a,max(0.,u-.008),q1,q2,q3);
    vN=normalize(cross(e2,e1)+1e-7); vW=p; vM=vec4(cos(a),sin(a),tau+iV.w*9.,s*(iB.w<.5?1.:mix(.45,.8,iV.w))); vTorn=(iB.w<.5?smoothstep(.45,.80,iB.z):0.)*max(smoothstep(.55,1.25,s),smoothstep(.58,1.12,now)); vR=max(rad,.02); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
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

export class Melt {
  /** Where and when the heavy drops strike, in order of time. */
  readonly lands: Landing[] = [];
  protected readonly u = { grain: { value: volumeNoise() }, uAt: { value: new THREE.Vector3() }, uT: { value: 0 }, uHot: { value: 1 } };
  protected readonly parts;
  constructor(parent: THREE.Object3D) {
    const material = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: flight, fragmentShader: matter, side: THREE.DoubleSide });
    this.parts = (
      [
        [26, 110, 24],
        [14, 70, 90],
        [12, 17, 620],
      ] as const
    ).map(([round, along, cap], i) => {
      const g = tube(round, along),
        rows = [3, 4, 4].map((n) => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n)),
        mesh = new THREE.Mesh(g, material);
      ["iO", "iV", "iB"].forEach((name, j) => g.setAttribute(name, rows[j]!));
      mesh.frustumCulled = mesh.visible = false;
      mesh.name = ["melt-column", "melt-streams", "melt-drops"][i]!;
      parent.add(mesh);
      return { g, rows, mesh, cap, n: 0 };
    });
  }
  protected add(part: number, o: readonly [number, number, number], v: readonly [number, number, number], seed: number, birth: number, pour: number, wide: number) {
    const p = this.parts[part]!;
    if (p.n >= p.cap) return;
    p.rows[0]!.setXYZ(p.n, ...o);
    p.rows[1]!.setXYZW(p.n, ...v, seed % 1);
    p.rows[2]!.setXYZW(p.n++, birth, pour, wide, part === 2 ? 1 : 0);
  }
  /** Written once a cast. All places from the blow; `foot`: where it breaks out; `few`: half of it, for reduced motion. */
  plan(seed: number, foot: THREE.Vector2, hero: THREE.Vector2, few: boolean) {
    const h = (i: number, k: number) => hash(seed * 3.1 + i * 7.31 + k * 1.93),
      { x, y: z } = foot;
    for (const p of this.parts) p.n = 0;
    this.lands.length = 0;
    // Six jets out of one torn hole, each with its own place, way, force and moment, none like the next: thick streams, thinner ones beside them. No cone.
    const JETS = [
      [0.7, 0.4, 96, 0, 0.62, 1.0],
      [2.9, 2.2, 74, 0.05, 0.42, 0.86],
      [3.4, 4.4, 62, 0.16, 0.5, 0.78],
      [2.5, 5.6, 86, 0.22, 0.34, 0.8],
      [3.9, 0.9, 52, 0.1, 0.3, 0.62],
      [4.1, 3.3, 57, 0.34, 0.38, 0.7],
    ] as const;
    for (let i = 0; i < 24; i++) {
      const j = i % 6,
        n = Math.floor(i / 6),
        [far, way, force, late, pour, thick] = JETS[j]!,
        w = way + 0.35 * (h(j, 1) - 0.5),
        jx = Math.cos(w) * far + (n ? 1.0 * (h(i, 2) - 0.5) + 0.7 * Math.cos(i * 2.4) : 0),
        jz = Math.sin(w) * far * 0.8 + (n ? 1.0 * (h(i, 3) - 0.5) + 0.7 * Math.sin(i * 2.4) : 0),
        out = 2 + 3.4 * far + 5 * (h(i, 8) - 0.5),
        a = w + 0.8 * (h(i, 9) - 0.5);
      this.add(0, [x + jx, -0.5, z + jz], [Math.cos(a) * out, force * (n ? 0.62 + 0.36 * h(i, 4) : 1), Math.sin(a) * out + 4.5], h(i, 5), BREAK + late + (n ? 0.03 * n + 0.1 * h(i, 6) : 0), pour * (n ? 0.45 + 0.55 * h(i, 7) : 1), 2.0 * thick * [1, 0.72, 0.5, 0.34][n]!);
    }
    // The crown: thinner streams thrown wide at uneven moments, most of them early.
    for (let i = 0; i < (few ? 22 : 60); i++) {
      const w = i * 2.39996 + 0.8 * h(i, 11),
        out = 8 + 24 * h(i, 13),
        d = 1.6 + 1.2 * h(i, 14);
      this.add(1, [x + d * Math.cos(w), -0.3, z + d * Math.sin(w)], [Math.cos(w) * out, 30 + 38 * h(i, 12), Math.sin(w) * out * 0.9 + 2.5], h(i, 15), BREAK + 0.4 * h(i, 16) ** 1.8, 0.1 + 0.24 * h(i, 17), 0.13 + 0.27 * h(i, 18) ** 1.5);
    }
    // The drops: each has a place to strike and a second to strike it, from the middle outwards; that fixes its arc.
    const heavy = few ? 20 : 46,
      fine = few ? 50 : 230;
    for (let i = 0; i < heavy + fine; i++) {
      const big = i < heavy,
        k = i + 200;
      let w = i * 2.39996 + 0.7 * h(k, 1);
      const r = big ? 3 + 10.4 * Math.sqrt((i + 0.5 * h(k, 2)) / heavy) : 1 + 12.4 * h(k, 9) ** 1.25;
      let lx = Math.cos(w) * r,
        lz = Math.sin(w) * r;
      if (lz > 0) lz /= 1.35;
      if (Math.hypot(lx - hero.x, lz - hero.y) < 2.6) {
        w += 0.7;
        lx = Math.cos(w) * r;
        lz = Math.sin(w) * r * 0.74;
      }
      const down = BREAK + (big ? 0.7 : 0.9) + 0.95 * (r / 13.4) + 0.28 * h(k, 3) + (big ? 0 : 0.5 * h(k, 10)),
        up = BREAK + 0.02 + 0.3 * h(k, 4),
        s = down - up,
        size = big ? 0.22 + 0.34 * h(k, 5) ** 1.6 : 0.05 + 0.2 * h(k, 5) ** 3;
      const e = reach(s);
      this.add(2, [x, 0, z], [(lx - x) / e, ((PULL / DRAG) * (s - e)) / e, (lz - z) / e], h(k, 6), up, big ? 0.07 + 0.11 * h(k, 7) : 0.03 + 0.1 * h(k, 7) ** 2, size);
      if (!big) continue;
      this.lands.push({ t: down, x: lx, z: lz, size });
      // It splashes: small ones leap from where it struck.
      for (let j = 0; j < (few ? 2 : 5); j++) {
        const a = j * 1.2566 + 5 * h(k, 20 + j),
          v = 1.8 + 3.4 * h(k, 30 + j);
        this.add(2, [lx, 0, lz], [Math.cos(a) * v, 5 + 6 * h(k, 40 + j), Math.sin(a) * v], h(k, 50 + j), down + 0.02 * h(k, 60 + j), 0.035, size * (0.2 + 0.25 * h(k, 70 + j)));
      }
    }
    WELLS.forEach(([late, force], n) => {
      for (let i = 0; i < (few ? 14 : 44); i++) {
        const k = 700 + n * 60 + i,
          w = i * 2.39996 + 1.2 * h(k, 1),
          far = 1.2 + 2.2 * h(k, 2),
          out = (3.5 + 9 * h(k, 3)) * (0.7 + 0.3 * force),
          big = i % 11 === 0;
        this.add(big ? 1 : 2, [x + far * Math.cos(w), -0.4, z + far * Math.sin(w) * 0.8], [Math.cos(w) * out, (13 + 15 * h(k, 4) ** 1.5) * force ** 0.6, Math.sin(w) * out], h(k, 5), BREAK + late + 0.16 * h(k, 6), big ? 0.1 + 0.12 * h(k, 7) : 0.04 + 0.1 * h(k, 7), big ? 0.24 + 0.2 * h(k, 8) : 0.08 + 0.26 * h(k, 8) ** 2.2);
      }
    });
    this.lands.sort((a, b) => a.t - b.t);
    for (const p of this.parts) {
      for (const a of p.rows) a.needsUpdate = true;
      p.g.instanceCount = p.n;
    }
  }
  show(at: THREE.Vector3, t: number) {
    this.u.uAt.value.copy(at).setY(0);
    this.u.uT.value = t;
    for (const p of this.parts) p.mesh.visible = t > BREAK && t < BREAK + 2.9;
  }
  hide() {
    for (const p of this.parts) p.mesh.visible = false;
  }
}
