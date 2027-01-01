import { finish } from "../finish";
// Source: captures/tu-tien/fire-write-r5/r5-src/fire-write-court.ts sha256 5215c32be5c7 @25/12/2026 (adapted for the game field and clock).
/** The court under Hoa Tu Quyet (round 2, 25/12/2026): cut into plates of its own paving whose joints follow the edges of the four strokes. Where the
 * edge of the sword goes through, the plates inside a stroke break and sink; those beside it are thrown up as thick lips. In the trench lies melt, drawn out along the
 * stroke in dry streaks. When a stroke breaks open its lips are torn off. The fire lights the paving from where it burns: the map of the strokes says
 * how far away it is and on which side. Built after fire-sword-court.ts. */
import * as THREE from "three";
import { volumeNoise } from "../../volume-noise";
import { BLAZE } from "./fire-sword-ramp";
import { BLAST, BLOWS, BREAKS, BURST, INK, type InkUniforms, onStroke, passes, STROKES, strokes, toStroke } from "./fire-write-ink";
import { ease, fade, hash } from "../light-skill-kit";
import { FieldDisc, fieldEdges, FIELD_VERTEX, FIELD_FRAGMENT, fieldPaving } from "../lab/field";
import type { LocalCourt } from "../local-court";

export const COURT = { left: -34, right: 34, back: -37, front: 28 } as const;
type P2 = [number, number];
interface Plate { x: number; z: number; id: number; rim: P2[]; d: number; stroke: number; u: number; out: P2 }
const wave = (x: number, y: number, k: number) => Math.sin(x * 1.9 + k) * Math.cos(y * 1.6 - k * 2) + 0.5 * Math.sin(x * 4.3 - y * 3.7 + k * 3);
const nearest = (x: number, z: number) => {
  let d = 1e9, u = 0, s = 0;
  for (let i = 0; i < STROKES; i++) { const [e, v] = toStroke(i, x, z); if (e < d) { d = e; u = v; s = i; } }
  return { d, u, s };
};
let made: Plate[] | null = null;
function* outlines() {
  if (made) return made;
  const at: { x: number; z: number }[] = [],
    inside = (x: number, z: number) => x > COURT.left - 0.5 && x < COURT.right + 0.5 && z > COURT.back - 0.5 && z < COURT.front + 0.5,
    clear = (x: number, z: number, r: number) => at.every((o) => Math.hypot(o.x - x, o.z - z) > r);
  // Pairs of sites on both sides of every edge, so a joint runs along it.
  strokes.forEach((s, i) => {
    for (let u = 0.2, n = 0; u < s.long - 0.2; n++) {
      const k = onStroke(i, u);
      for (const side of [-1, 1]) {
        const near = 0.3 + 0.12 * hash(n * 3.1 + i + side), ox = -k.dz * side, oz = k.dx * side, pair = [k.w - near, k.w + near].map((r): P2 => [k.x + ox * r, k.z + oz * r]);
        if (k.w > 0.45 && nearest(...pair[1]!).d > 0.12 && pair.every(([x, z]) => inside(x, z) && clear(x, z, 0.42))) for (const [x, z] of pair) at.push({ x, z });
      }
      if (k.w > 0.95 && clear(k.x, k.z, 0.5)) at.push({ x: k.x, z: k.z });
      u += 0.75 + 0.75 * hash(n * 1.7 + i * 9);
    }
  });
  for (let i = 0; i < 15000 && at.length < 1600; i++) {
    if (i % 128 === 0) yield;
    const x = COURT.left - 0.5 + 69 * hash(i * 1.31 + 5), z = COURT.back - 0.5 + 66 * hash(i * 2.17 + 9), d = nearest(x, z).d;
    if (d < 0.75 && d > -0.6) continue;
    if (clear(x, z, Math.min(3.6, 0.7 + 0.3 * Math.max(0, d)) * (0.65 + 0.85 * hash(i + 77) ** 1.4))) at.push({ x, z });
  }
  const out: Plate[] = [],
    keep = (poly: P2[], side: (p: P2) => number) => {
      const next: P2[] = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i]!, b = poly[(i + 1) % poly.length]!, u = side(a), v = side(b);
        if (u <= 0) next.push(a);
        if (u * v < 0) next.push([a[0] + ((b[0] - a[0]) * u) / (u - v), a[1] + ((b[1] - a[1]) * u) / (u - v)]);
      }
      return next;
    };
  const shape = ({ x: cx, z: cz }: { x: number; z: number }, id: number) => {
    let poly: P2[] = [[Math.max(COURT.left, cx - 6), Math.max(COURT.back, cz - 6)], [Math.min(COURT.right, cx + 6), Math.max(COURT.back, cz - 6)], [Math.min(COURT.right, cx + 6), Math.min(COURT.front, cz + 6)], [Math.max(COURT.left, cx - 6), Math.min(COURT.front, cz + 6)]];
    for (const o of at) {
      if ((o.x === cx && o.z === cz) || Math.hypot(o.x - cx, o.z - cz) > 12) continue;
      const nx = o.x - cx, nz = o.z - cz, m = (o.x * o.x + o.z * o.z - cx * cx - cz * cz) / 2;
      poly = keep(poly, (p) => p[0] * nx + p[1] * nz - m);
      if (poly.length < 3) return;
    }
    const rim: P2[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!, b = poly[(i + 1) % poly.length]!, n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.34));
      for (let j = 0; j < n; j++) {
        const x = a[0] + ((b[0] - a[0]) * j) / n, z = a[1] + ((b[1] - a[1]) * j) / n,
          kx = Math.max(0, Math.min(1, (x - COURT.left) / 0.6, (COURT.right - x) / 0.6)), kz = Math.max(0, Math.min(1, (z - COURT.back) / 0.6, (COURT.front - z) / 0.6));
        rim.push([x + kx * (0.1 * wave(x, z, 1) + 0.05 * wave(x * 3.1, z * 3.1, 2)), z + kz * (0.1 * wave(x, z, 4) + 0.05 * wave(x * 3.1, z * 3.1, 5))]);
      }
    }
    let mx = 0, mz = 0;
    for (const p of rim) { mx += p[0] / rim.length; mz += p[1] / rim.length; }
    const own = nearest(cx, cz), { d, u, s } = nearest(mx, mz), e = 0.15, gx = nearest(mx + e, mz).d - nearest(mx - e, mz).d, gz = nearest(mx, mz + e).d - nearest(mx, mz - e).d, l = Math.hypot(gx, gz) || 1;
    out.push({ x: mx, z: mz, id, rim, d: own.d < 0 ? Math.min(-0.05, d) : Math.max(0.05, d), stroke: s, u, out: [gx / l, gz / l] });
  };
  for (const [i, site] of at.entries()) {
    if (i % 12 === 0) yield;
    shape(site, i);
  }
  return (made = out);
}
/** Top, thick sides, underside of every plate; `aS`: distance to the stroke, when the sword passed (s), when it breaks (s), which stroke. */
export function* plates() {
  const P: number[] = [], N: number[] = [], C: number[] = [], S: number[] = [], O: number[] = [], K: number[] = [], E: number[] = [];
  for (const { x: cx, z: cz, id, rim, d, stroke, u, out } of (yield* outlines())) {
    if (id % 12 === 0) yield;
    if (d > 15) continue;
    const deep = 0.34 + 0.3 * hash(id * 3.3) + 0.75 * Math.exp(-Math.abs(d) / 1.6),
      push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
        P.push(x, y, z); N.push(nx, ny, nz); C.push(cx, cz, hash(id * 5.1), hash(id * 7.9 + 2)); O.push(out[0], out[1]);
        S.push(d, passes(stroke, u) / 60, (BURST[stroke]!.at + u / BURST[stroke]!.run) / 60, stroke); K.push(y / -deep); E.push(x === cx && z === cz ? 0 : 1);
      };
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i]!, b = rim[(i + 1) % rim.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l,
        s = 0.84 + 0.1 * wave(a[0] * 2, a[1] * 2, 7), q = 0.84 + 0.1 * wave(b[0] * 2, b[1] * 2, 7),
        la: P2 = [cx + (a[0] - cx) * s, cz + (a[1] - cz) * s], lb: P2 = [cx + (b[0] - cx) * q, cz + (b[1] - cz) * q];
      push(cx, 0, cz, 0, 1, 0); push(b[0], 0, b[1], 0, 1, 0); push(a[0], 0, a[1], 0, 1, 0);
      push(a[0], 0, a[1], nx, 0.2, nz); push(b[0], 0, b[1], nx, 0.2, nz); push(lb[0], -deep, lb[1], nx, -0.3, nz);
      push(a[0], 0, a[1], nx, 0.2, nz); push(lb[0], -deep, lb[1], nx, -0.3, nz); push(la[0], -deep, la[1], nx, -0.3, nz);
    }
  }
  const g = new THREE.BufferGeometry(), set = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
  set("position", P, 3); set("normal", N, 3); set("uv", new Array((P.length / 3) * 2).fill(0), 2); set("aC", C, 4); set("aS", S, 4); set("aO", O, 2); set("aK", K, 1); set("aE", E, 1);
  return g;
}

const SHARED = /* glsl */ `
  uniform float uT, uSink, uWhole, uWarm, uFront, uStone, uDay; uniform vec4 uBurn; uniform vec2 uHero; // seconds; 0…1 the melt has sunk; 0…1 the court is whole again; heat of the melt; how far the blast is out; light of each stroke
`;
const slabMove = /* glsl */ `
  attribute vec4 aC, aS; attribute vec2 aO; attribute float aK, aE;
  varying float vHot, vDeep, vBroke, vEdge, vNear; varying vec3 vWorld; varying vec2 vFlat;
  mat3 turnBy(vec3 k,float a) { float c=cos(a),s=sin(a),o=1.-c; return mat3(o*k.x*k.x+c,o*k.x*k.y+k.z*s,o*k.x*k.z-k.y*s, o*k.x*k.y-k.z*s,o*k.y*k.y+c,o*k.y*k.z+k.x*s, o*k.x*k.z+k.y*s,o*k.y*k.z-k.x*s,o*k.z*k.z+c); }
  float mild(float x) { x=clamp(x,0.,1.); return x*x*(3.-2.*x); }
  void slab(out vec3 shift,out mat3 turn,out float size,out float broke,out float hot) {
    float d=aS.x, h1=aC.z, h2=aC.w, h3=fract(h1*7.31+h2*3.17), h4=fract(h1*13.7+h2*5.9), V=max(d,0.), left=1.-uWhole;
    float calm=smoothstep(1.4,3.2,length(aC.xy-uHero)), y=0., spin=0., lean=0.; vec2 slip=vec2(0.); vec3 ax=normalize(vec3(h1-.5,.12*(h2-.5),h2-.5)+1e-3), over=vec3(aO.y,0.,-aO.x); size=1.; hot=0.; broke=0.;
    float e=uT-aS.y-V/34., tip=0., F=aS.w<.5?1.05:aS.w<1.5?.8:aS.w<2.5?1.2:1.75;
    if(e>0.){
      broke=mild(e/.07)*exp(-V*.16);
      if(d<0.){ // under the point: it breaks, drops into the melt and is gone
        size=1.-mild((e-.01)/.10); y=-1.1*mild(e/.12); lean=(h1-.5)*1.6*mild(e/.1); hot=mild(e/.05);
      } else {
        // The lips stand up, thrown a little on, away from the cut; what lies farther off jumps once.
        float lip=exp(-V*V*.55), j=clamp(e/(.20+.10*h3+.05*F),0.,1.); y=lip*(.32+.95*h2)*mild(e/.05)*(1.-.35*uSink)+F*(.22+1.35*h1*h1)*exp(-V*(.42-.17*F))*4.*j*(1.-j)*calm;
        tip=(lip*(.18+.60*h3)+.34*F*(h3-.15)*exp(-V*.35)*4.*j*(1.-j))*mild(e/.05); lean=(h1-.5)*(.05+.30*lip)*mild(e/.1); slip=aO*lip*(.08+.26*h4)*mild(e/.1); hot=lip*exp(-e*1.4)*.35;
      }
    }
    // Before it breaks the court swells over the strokes.
    float held=smoothstep(${((BREAKS - 14) / 60).toFixed(2)},${((BREAKS - 1) / 60).toFixed(2)},uT)*(1.-smoothstep(${(BREAKS / 60).toFixed(2)},${((BREAKS + 12) / 60).toFixed(2)},uT)); y+=held*.5*exp(-V*.30)*step(0.,d); tip+=held*.12*exp(-V*.3);
    float b=uT-aS.z-V/40.;
    if(b>0. && d>=0.){
      float big=.7+.45*step(2.5,aS.w), j=clamp(b/(.36+.30*h4),0.,1.); y+=big*(.3+2.3*h2*h2)*exp(-V*.16)*4.*j*(1.-j)*calm; tip+=big*(.30*exp(-V*.4)*mild(b/.12)+.5*(h3-.2)*exp(-V*.2)*4.*j*(1.-j))*calm; lean+=.4*(h1-.5)*exp(-V*.25)*mild(b/.12)*calm; broke=max(broke,mild(b/.06)*exp(-V*.10)); hot=max(hot,.45*exp(-b*2.2)*exp(-V*.5));
      slip+=aO*.55*exp(-V*.5)*mild(b/.12);
      if(V<.9+.6*h4 && h3<.42 && calm>.6){ // torn off and thrown out
        float vy=9.+11.*h2*big, T=vy/11., k=clamp(b-.02*h1,0.,T); slip+=aO*(3.+10.*h1)*k+(h4-.4)*5.*k*vec2(-aO.y,aO.x); y+=vy*k-11.*k*k; spin=(4.+7.*h4)*k; hot=.12; broke=.12; size=smoothstep(T,T-.10,b);
      }
    }
    float fringe=1.-smoothstep(8.,14.,V); y*=fringe; tip*=fringe; lean*=fringe; broke*=fringe;
    if(uWhole>0.){ y*=left; tip*=left; lean*=left; broke*=left; hot*=left; } // it settles; nothing that was thrown out comes back
    y*=mix(.2,1.,calm); shift=vec3(slip.x,y,slip.y); turn=turnBy(over,-tip)*turnBy(ax,lean+spin);
  }
`;
/** Light of the burning strokes on a face that looks along \`n\`, at \`w\`. */
const GLOW = /* glsl */ `
  /** Above 0 the clean floor of the court has come over this place: dust creeps in over the scar from both sides, in patches. */
  float covered(vec2 p,float d) { return uWhole<=0.?-1.:uWhole*1.7-.27-.70*smoothstep(2.4,-1.1,d)-1.5*(textureLod(grain,vec3(p*.23,.6),0.).g-.42)-.22*(textureLod(grain,vec3(p*.9,.2),0.).r-.5)+.10*(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5); }

  vec3 inkLight(vec3 w,vec3 n) {
    vec4 U, D=inkAt(w.xz,U); const float E=.22; vec4 V, X=inkAt(w.xz+vec2(E,0.),V), Z=inkAt(w.xz+vec2(0.,E),V); vec3 c=vec3(0.);
    for(int i=0;i<4;i++){ if(uBurn[i]<.01 || run[i]<0.) continue; float d=max(D[i],0.), h=1.0+.12*d; vec2 g=normalize(vec2(X[i]-D[i],Z[i]-D[i])+1e-4); float f=max(0.,h*n.y-(d+.25)*dot(n.xz,g))/((d+.25)*(d+.25)+h*h)*exp(-d*.34);
      f*=1.+1.6*exp(-max(0.,run[i]-U[i])/4.)*step(uSink,.01); c+=uBurn[i]*f*mix(vec3(1.,.36,.085),vec3(1.,.16,.02),smoothstep(.4,6.5,d)); }
    return c;
  }
`;
const pit = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D grain; varying vec3 vW;
  ${BLAZE}
  ${INK}
  ${SHARED}
  ${GLOW}
  vec4 n3(vec3 p) { return textureLod(grain,p,0.); }
  void main() {
    vec4 U, D=inkAt(vW.xz,U); int i=nearest(D); float d=D[i]; if(d>12. || covered(vW.xz,d)>0.) discard;
    vec3 v=normalize(vW-cameraPosition), c; vec4 base1=n3(vec3(vW.xz*.33,.4));
    if(d<.35){
      // Down into the stroke: rock on both sides, melt at the bottom, drawn out in streaks the way the brush went.
      float D1=mix(.45,1.7,uSink), t=0.; vec3 q=vW; bool wall=false;
      for(int k=0;k<20;k++){ q=vW+v*t; vec4 U1; float e=inkAt(q.xz,U1)[i]+.30*(n3(q*vec3(.29,.4,.29)).g-.5)-.10*q.y; if(e>-.03){ wall=true; break; } if(q.y<-D1) break; t+=max(.05,min(-e*.6,(q.y+D1)/max(.3,-v.y)+.05)); }
      float down=clamp(-q.y/D1,0.,1.); vec2 T=WAY[i], f=vec2(dot(q.xz,T),dot(q.xz,vec2(-T.y,T.x))); vec4 a=n3(vec3(f.x*.05-uT*.02,f.y*.13,uT*.07)), b=n3(vec3(f*.17+.3*(a.rg-.5),uT*.13)), e=n3(vec3(f*.47+.2*(b.rb-.5),uT*.19));
      if(wall && t<.03) c=vec3(.014,.012,.012)+uDay*vec3(.05,.044,.042)*(.4+1.2*base1.g);
      else if(wall){ float rough=.4+1.2*n3(q*vec3(.9,1.3,.9)).g, g1=n3(q*vec3(.55,.8,.55)+.3).g, k=down*down*uWarm*mix(smoothstep(.50,.62,g1)*1.3,.22+1.05*smoothstep(.42,.64,g1),smoothstep(.45,.95,uWarm)); c=vec3(.034,.028,.028)*rough*mix(.30,1.,min(1.,uWarm))+(vec3(1.5,.24,.015)*k*1.6+vec3(.9,.42,.05)*pow(down,4.)*uWarm*uWarm*uWarm)*rough+uDay*vec3(.062,.052,.048)*rough*(1.-.65*down); }
      else {
        float s=U[i]/LONG[i], dry=smoothstep(.52,.66,n3(vec3(f.x*.030,f.y*.66,.7+.2*float(i))).r)*smoothstep(.30,.95,s), skin=smoothstep(.46,.62,.55*a.g+.45*b.g+.12*(e.r-.5)), rim=exp(-pow((D[i]+.30)/.28,2.));
        float h=.10-.34*(1.-min(1.,uWarm))+.86*uWarm+.75*(a.r-.5)+.46*(e.r-.5)+.30*smoothstep(.45,.9,b.a)-.80*skin*(1.-.30*uWarm)-.7*dry+.25*rim*uWarm; c=mix(vec3(.013,.010,.010)*(.5+e.r),fire(min(h,.86+.10*smoothstep(.56,.72,b.r))),smoothstep(.12,.40,h));
        // By daylight: a crust of burnt melt, wrinkled the way the brush went, a last dull red in its cracks.
        c+=uDay*(vec3(.040,.033,.031)*(.10+1.7*smoothstep(.36,.68,.5*b.g+.5*e.g))*(.45+.55*smoothstep(-.1,-.7,D[i]))+vec3(.85,.055,.004)*exp(-pow((b.r-.5)/.016,2.))*smoothstep(.45,.62,a.b)*(1.-uWhole));
      }
    } else {
      float h=(.95*uWarm*exp(-d*.85)+.7*exp(-pow((d-uFront+1.)/2.,2.))*step(.1,uFront)*(1.-uWhole))*(.5+base1.r)+.35*(base1.b-.5)-.3*smoothstep(.5,.66,base1.g); c=mix(vec3(.010,.009,.009)*(.4+1.3*base1.g),fire(min(h,.80)),smoothstep(.14,.44,h))+uDay*vec3(.045,.039,.037)*(.15+1.5*smoothstep(.36,.66,n3(vec3(vW.xz*.9,.2)).g))*(.4+.9*base1.g);
    }
    gl_FragColor=vec4(c,1.);
  }
`;
export class WriteCourt {
  private readonly slabs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly deep;
  private readonly u;
  private field = false;
  private disc: FieldDisc | null = null;
  private readonly centre = new THREE.Vector3(0, 0, -4);
  private previous = -1;
  constructor(private readonly parent: THREE.Group, ink: InkUniforms, private readonly touch: LocalCourt, slabs?: THREE.BufferGeometry) {
    this.u = { ...ink, grain: { value: volumeNoise() }, uT: { value: 0 }, uSink: { value: 0 }, uWhole: { value: 0 }, uWarm: { value: 1 }, uStone: { value: 0 }, uDay: { value: 0 }, uFront: { value: 0 }, uBurn: { value: new THREE.Vector4() }, uHero: { value: new THREE.Vector2() } };
    this.deep = new THREE.Mesh(
      new THREE.CircleGeometry(32, 96).rotateX(-Math.PI / 2).translate(0, 0.014, -4),
      new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: "varying vec3 vW; void main() { vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }", fragmentShader: pit }),
    );
    this.slabs = new THREE.Mesh(slabs ?? finish(plates()), new THREE.MeshStandardMaterial());
    [this.deep, this.slabs].forEach((mesh, i) => {
      mesh.renderOrder = i - 1;
      mesh.frustumCulled = mesh.visible = false;
      mesh.name = ["fire-write-trench", "fire-write-slabs"][i]!;
      parent.add(mesh);
    });
  }
  async load() {
    const field = fieldPaving(this.parent);
    if (!field) return;
    this.field = true;
    const mat = field.material, disc = this.disc = FieldDisc.find(this.parent), edges = fieldEdges();
    mat.side = THREE.DoubleSide;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.u, field.uniforms, edges.uniforms, disc?.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\n" + FIELD_VERTEX + SHARED + slabMove)
        .replace("#include <uv_vertex>", `vec3 sShift; mat3 sTurn; float sSize, sBroke, sHot; slab(sShift,sTurn,sSize,sBroke,sHot);
           vec3 sP=position-vec3(aC.x,0.,aC.y); sP.xz*=1.-min(.05,.05/max(.4,length(sP.xz)))*sBroke; sP.y-=.05*sBroke*step(.001,length(sP.xz))*(1.-step(.001,aK));
           vec3 sW=vec3(aC.x,.021,aC.y)+sShift+sTurn*(sP*sSize); if(aK<.01 && aS.x>=0.) sW.y=max(sW.y,.021+.012*aC.z);
           vec2 sFlat=position.xz;
           vField=(uField*vec4(sFlat.x,0.,sFlat.y,1.)).xz;
           #define uv fieldUv(vField)
           #include <uv_vertex>
           #undef uv`)
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal=normalize(sTurn*normal);\n#ifdef USE_TANGENT\n vec3 objectTangent=vec3(1.,0.,0.);\n#endif")
        .replace("#include <begin_vertex>", "vec3 transformed=sW; vHot=sHot; vDeep=aK; vEdge=aE; vBroke=sBroke; vNear=aS.x; vWorld=sW; vFlat=sFlat;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nprecision highp sampler3D; uniform sampler3D grain; varying float vHot, vDeep, vBroke, vEdge, vNear; varying vec3 vWorld; varying vec2 vFlat;\n" + FIELD_FRAGMENT + edges.declare + (disc?.declare ?? "") + SHARED + BLAZE + INK + GLOW)
        .replace("#include <map_fragment>", `#include <map_fragment>
           ${edges.paint} ${disc?.paint("vDeep") ?? ""}
           vec4 sG=textureLod(grain,vWorld*.13,0.), sF=textureLod(grain,vWorld*.41,0.), sD=textureLod(grain,vec3(vFlat*.95,.2+vDeep*.5),0.);
           diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.092,.088)*(.35+.9*smoothstep(.40,.60,textureLod(grain,vec3(vFlat*.2,vWorld.y*.9),0.).g))*(.5+sF.g),step(.01,vDeep));
           // The court of the skill: great dark flags instead of the thin courses of the lab floor, so the fire lights stone; the front of the last blast burns them away, under its own fire.
           vec2 kF=vFlat/vec2(3.1,2.35); float kR=floor(kF.y); kF.x+=.5*mod(kR,2.)+.17*sin(kR*7.3); vec2 kC=vec2(floor(kF.x),kR), kE=fract(kF); kE=min(kE,1.-kE)*vec2(3.1,2.35);
           vec4 sU, sE=inkAt(vFlat,sU); float kN=min(min(sE.x,sE.y),min(sE.z,sE.w)); vec4 kH=fract(sin(vec4(dot(kC,vec2(12.9,78.2)),dot(kC,vec2(39.3,11.1)),dot(kC,vec2(73.1,52.2)),dot(kC,vec2(27.7,61.7))))*43758.5453);
           float fringe=1.-smoothstep(7.,13.,vNear); float kW=min(kE.x,kE.y)+.10*(sD.r-.5)+.05*(sF.g-.5), kJ=smoothstep(.015,.085,kW), kV=smoothstep(.40,.47,sD.b)*smoothstep(.54,.47,sD.b)*smoothstep(.5,.6,sG.b), kS=fringe*uStone*step(vDeep,.01)*(1.-smoothstep(.2,2.6,uFront-kN)*step(.1,uFront));
           vec3 kD=vec3(.118,.108,.104)*(.62+.62*kH.x)*(.60+.85*smoothstep(.28,.72,.35*sD.g+.65*sG.r))*mix(.22,1.,kJ)*(1.-.45*kV);
           diffuseColor.rgb=mix(diffuseColor.rgb,kD,kS);
           // Burnt black beside what was written, wider where the blast has passed.
           if(covered(vFlat,kN)>0.) discard; float sNear=kN, sChar=fringe*max(smoothstep(2.0+1.6*(sG.g-.5),.2,sNear)*.85,smoothstep(0.,2.,uFront-sNear)*step(.1,uFront)*.75)*(1.-smoothstep(0.,.55,uWhole))*(1.-.34*uDay); 
           diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.22+vec3(.016,.014,.014)*(.3+1.4*sD.g),sChar);`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.80,kS);")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
           if(kS>.01){ vec2 kT=.09*(kH.yz-.5)+.75*(sD.rb-.5)*vec2(.55,.5)+.16*(sF.ga-.5)+(1.-kJ)*.35*sign(fract(kF)-.5)*step(kE.yx,kE.xy).yx; normal=normalize(mix(normal,normalize(nonPerturbedNormal+(viewMatrix*vec4(kT.x,0.,kT.y,0.)).xyz),kS)); }`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
           ${disc?.shine ?? ""}
           vec3 sN=inverseTransformDirection(normal,viewMatrix); totalEmissiveRadiance+=(diffuseColor.rgb+.006)*inkLight(vWorld,sN)*(1.-uWhole);
           float sLip=smoothstep(.72,1.02,vEdge+.42*(sF.r-.5)), sSide=smoothstep(.10,1.,vDeep)*vBroke, sNow=exp(-max(0.,vNear)*.55), sH;
           sH=sSide*(.62*uWarm*sNow+.25*sF.r*sNow)+step(vDeep,.01)*sLip*smoothstep(.42,.64,sG.r)*.60*uWarm*sNow*vBroke+vHot*(.55*sLip*smoothstep(.36,.62,sG.r)+.75*smoothstep(.60,.86,textureLod(grain,vec3(vFlat*.31,.7),0.).a));
           totalEmissiveRadiance+=fire(min(sH,.9))*smoothstep(.12,.42,sH)*(1.-uWhole);`);
      if (disc) shader.fragmentShader = disc.surface(shader.fragmentShader);
    };
    mat.customProgramCacheKey = () => "fire-write-slabs";
    this.slabs.material.dispose();
    this.slabs.material = mat;
  }
  start(hero: THREE.Vector3) {
    this.stop();
    this.u.uHero.value.set(hero.x, hero.z);
    this.touch.open(this.centre, hero, true);
  }
  stop() {
    this.previous = -1;
    this.slabs.visible = this.deep.visible = false;
    this.touch.clear();
    this.disc?.carry(false);
  }
  /** `burn`: how brightly each stroke lights the court; `warm`: heat of the melt; `out`: how far the last blast is; `whole` 0…1 the court has closed. */
  update(f: number, sink: number, warm: number, burn: THREE.Vector4, out: number, whole: number, day: number, hero: THREE.Vector3) {
    this.u.uHero.value.set(hero.x, hero.z);
    const { u } = this, t = f / 60;
    u.uT.value = t; u.uSink.value = sink; u.uWarm.value = warm; u.uBurn.value.copy(burn); u.uFront.value = out; u.uWhole.value = whole;
    u.uDay.value = day;
    u.uStone.value = f < BLAST + 80 ? ease(f / 46) : 0;
    this.slabs.visible = this.field && f > 1 && whole < 1;
    this.deep.visible = this.field && f > BLOWS[0].cut - 1 && whole < 1;
    this.disc?.carry(this.slabs.visible);
    for (const b of BLOWS) if (this.previous < b.cut && f >= b.cut) this.touch.blast(this.centre, 12, .4 * b.force, 34);
    for (const b of BURST) if (this.previous < b.at && f >= b.at) this.touch.blast(this.centre, 18, 1, 30);
    this.previous = f;
  }
}
