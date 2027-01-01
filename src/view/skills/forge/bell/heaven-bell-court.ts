import { finish } from "../finish";
// Source: captures/tu-tien/heaven-bell/r14-final-src/heaven-bell-court.ts sha256 1a2bc0b36947 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise; in the game: see below).
/** The court takes part in the great bell (Claude, 24/12/2026, round 4; round 11: the breaks have depth, see `punch`; owner's rule: "mặt đất và vật xung quanh phải tham gia"). Three beats, each stronger:
 * the paving breaks into slabs that jump and tilt over molten gold, dust, plants and foes are thrown outwards, then everything is drawn in again. When the bell lands they
 * are pressed flat and a wave runs out through the stone; at the last toll once more; behind the last ring the breaks close.
 * In the game (25/12/2026): the slabs wear the field's own paving and the painted disc that lies on it; plants and foes move through the shared court (../local-court.ts);
 * the ground has no front edge; the lab's borrowed props, its cast plates and its rivers of gold, unseen in the approved film, are left out. */
import * as THREE from "three";
import { LIB, type Kit } from "../meteor/element-gather-kit";
import type { LabHerd } from "../lab/herd";
import { clamp, ease, fade, hash, TAU } from "../light-skill-kit";
import { FIELD_FRAGMENT, FIELD_VERTEX, fieldPaving } from "../lab/field";
import { OPEN_DISC_M, OPEN_EDGE_BRIGHTNESS } from "../../../open-ground";
import { OPEN_ARENA } from "../../../../content/open-arena";
import type { LocalCourt } from "../local-court";

/** Seconds of the three beats and how far each breaks the court (m); then the landing, the last toll, the end. */
export interface Beats { at: readonly [number, number, number]; reach: readonly [number, number, number]; land: number; last: number; end: number }
const EDGE = 13.6, SHADOWS = 130, GLOW = new THREE.Color(1, .72, .32);

/** Uneven plates that fill the court without a gap: small in the middle, broad outside. One mesh. */
export function* bellPlates() {
  const at: [number, number][] = [];
  for (let i = 0; i < 16000 && at.length < 620; i++) {
    if (i % 128 === 0) yield;
    const r = (EDGE + 6.5) * Math.sqrt(hash(i * 1.31 + 5)),
      a = TAU * hash(i * 2.17 + 9),
      x = r * Math.cos(a),
      y = r * Math.sin(a),
      gap = (0.72 + 0.075 * Math.min(r, 9)) * (0.40 + (y > 2.2 || r > EDGE - 3 ? 0.8 : 2.5) * hash(i + 77) ** 2.6);
    if (at.every(([u, v]) => Math.hypot(u - x, v - y) > gap)) at.push([x, y]);
  }
  /** How wide the crack gapes at a place: a few long ones run out from the middle, crooked; between them hairlines; all of it closes outwards. */
  const RUNS = [0.35, 1.5, 2.45, 3.75, 4.6, 5.75].map((a, i) => [a, 0.55 + 0.45 * hash(i * 7.7 + 2), 9 + 5 * hash(i * 3.1)] as const);
  const gape = (x: number, y: number) => {
    const r = Math.hypot(x, y), a = Math.atan2(y, x);
    let big = 0;
    for (const [b, k, far] of RUNS) {
      const way = b + 0.26 * Math.sin(r * 0.55 + b * 5) + 0.12 * Math.sin(r * 1.7 + b * 9), off = Math.abs(Math.atan2(Math.sin(a - way), Math.cos(a - way))) * r;
      big = Math.max(big, k * Math.exp(-((off / 0.62) ** 2)) * clamp((far - r) / 5));
    }
    const h = 0.5 + 0.5 * Math.sin(x * 2.3 + y * 1.1 + 1.7) * Math.sin(y * 2.9 - x * 0.9 + 0.6);
    return (0.30 * big + 0.085 * h ** 4 + 0.012) * clamp(1.15 - r / 14);
  };
  const G: number[] = [];
  const wave = (x: number, y: number, k: number) => Math.sin(x * 1.9 + k) * Math.cos(y * 1.6 - k * 2) + 0.5 * Math.sin(x * 4.3 - y * 3.7 + k * 3);
  const P: number[] = [],
    N: number[] = [],
    C: number[] = [],
    K: number[] = [];
  const plate = ([cx, cy]: [number, number], id: number) => {
    if (Math.hypot(cx, cy) > EDGE + 0.6) return;
    let poly: [number, number][] = [
      [cx - 6, cy - 6],
      [cx + 6, cy - 6],
      [cx + 6, cy + 6],
      [cx - 6, cy + 6],
    ];
    for (const [ox, oy] of at) {
      if (ox === cx && oy === cy) continue;
      const nx = ox - cx,
        ny = oy - cy,
        m = (ox * ox + oy * oy - cx * cx - cy * cy) / 2,
        side = (p: [number, number]) => p[0] * nx + p[1] * ny - m,
        next: [number, number][] = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i]!,
          b = poly[(i + 1) % poly.length]!,
          u = side(a),
          v = side(b);
        if (u <= 0) next.push(a);
        if (u * v < 0) next.push([a[0] + ((b[0] - a[0]) * u) / (u - v), a[1] + ((b[1] - a[1]) * u) / (u - v)]);
      }
      poly = next;
      if (poly.length < 3) return;
    }
    // Rough edges, the same for both neighbours.
    const rim: [number, number][] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!,
        b = poly[(i + 1) % poly.length]!,
        n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3));
      for (let j = 0; j < n; j++) {
        const x = a[0] + ((b[0] - a[0]) * j) / n,
          y = a[1] + ((b[1] - a[1]) * j) / n;
        rim.push([x + 0.13 * wave(x, y, 1) + 0.05 * wave(x * 3.1, y * 3.1, 2), y + 0.13 * wave(x, y, 4) + 0.05 * wave(x * 3.1, y * 3.1, 5)]);
      }
    }
    const deep = 1.20 + 0.30 * hash(id * 3.3), // a column of stone: its side is the wall of the break
      push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
        P.push(x, y, z);
        N.push(nx, ny, nz);
        C.push(cx, cy, hash(id * 5.1), hash(id * 7.9 + 2));
        K.push(y / -deep);
        G.push(nx === 0 && nz === 0 && x === cx && z === cy ? 0 : gape(x, z));
      };
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i]!,
        b = rim[(i + 1) % rim.length]!,
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        nx = (b[1] - a[1]) / l,
        nz = -(b[0] - a[0]) / l,
        s = 0.985 + 0.012 * wave(a[0] * 2, a[1] * 2, 7),
        q = 0.985 + 0.012 * wave(b[0] * 2, b[1] * 2, 7),
        la: [number, number] = [cx + (a[0] - cx) * s, cy + (a[1] - cy) * s],
        lb: [number, number] = [cx + (b[0] - cx) * q, cy + (b[1] - cy) * q];
      // top, side, underside
      push(cx, 0, cy, 0, 1, 0);
      push(b[0], 0, b[1], 0, 1, 0);
      push(a[0], 0, a[1], 0, 1, 0);
      push(a[0], 0, a[1], nx, 0.2, nz);
      push(b[0], 0, b[1], nx, 0.2, nz);
      push(lb[0], -deep, lb[1], nx, -0.3, nz);
      push(a[0], 0, a[1], nx, 0.2, nz);
      push(lb[0], -deep, lb[1], nx, -0.3, nz);
      push(la[0], -deep, la[1], nx, -0.3, nz);
      push(cx, -deep, cy, 0, -1, 0);
      push(la[0], -deep, la[1], 0, -1, 0);
      push(lb[0], -deep, lb[1], 0, -1, 0);
    }
  };
  for (const [i, point] of at.entries()) {
    if (i % 8 === 0) yield;
    plate(point, i);
  }
  yield;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
  g.setAttribute("aC", new THREE.Float32BufferAttribute(C, 4));
  g.setAttribute("aK", new THREE.Float32BufferAttribute(K, 1));
  g.setAttribute("aGape", new THREE.Float32BufferAttribute(G, 1));
  return g;
}

const GOLDEN = /* glsl */ `
  /* deep gold, darker and redder than anything of the bell: it lies far down */
  vec3 golden(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(vec3(.005, .003, .002), vec3(.115, .034, .005), clamp(h, 0., 1.)); c = mix(c, vec3(.62, .215, .022), clamp(h - 1., 0., 1.)); c = mix(c, vec3(1.55, .72, .105), clamp(h - 2., 0., 1.)); return mix(c, vec3(2.6, 1.7, .62), clamp(h - 3., 0., 1.)); }`;
const slabMove = /* glsl */ `
  attribute vec4 aC; attribute float aK, aGape; uniform vec3 uFoot, uAt, uReach; uniform vec4 uWhen, uBlow; uniform float uT, uMouth, uShut, uHeal; varying float vHot, vDeep, vBroke; varying vec3 vWorld; // when: landing, last toll, -, -
  mat3 turnBy(vec3 k, float a) { float c = cos(a), s = sin(a), o = 1. - c; return mat3(o * k.x * k.x + c, o * k.x * k.y + k.z * s, o * k.x * k.z - k.y * s, o * k.x * k.y - k.z * s, o * k.y * k.y + c, o * k.y * k.z + k.x * s, o * k.x * k.z + k.y * s, o * k.y * k.z - k.x * s, o * k.z * k.z + c); }
  float mild(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
  void slab(out vec3 shift, out mat3 turn, out float size, out float broke, out float hot) {
    float r = length(aC.xy); vec3 away = vec3(aC.x, 0., aC.y) / max(r, .1); float calm = smoothstep(1.3, 2.7, r), hop = 0., lean = 0., drawn = 0.; broke = 0.; hot = 0.; size = 1.;
    // The beats: up and tilted for good as the ring passes, then dragged a little inwards.
    for (int k = 0; k < 3; k++) { float reach = uReach[k], e = uT - (uAt[k] + .28 * (1. - pow(max(0., 1. - r / reach), 1. / 2.4)) - .03); if (r > reach || e < 0.) continue; float a = (.55 + .48 * float(k)) * (1.18 - r / reach) * (.45 + 1.05 * aC.z), s = clamp(e / (.34 + .06 * float(k)), 0., 1.);
      hop += a * 4. * s * (1. - s); broke = max(broke, mild(e / .12)); lean += (.13 + .09 * float(k)) * (aC.w - .42) * mild(e / .2) * (1.25 - r / reach) * 2. + a * .30 * exp(-e * 4.4) * sin(e * 12.) * (aC.z > .5 ? 1. : -1.); drawn = max(drawn, mild((e - .20) / .30) * (.4 + .3 * float(k))); }
    hop = hop * calm + calm * broke * .34 * aC.z * aC.z * (1.2 - r / 14.); lean *= .12 + .88 * calm;
    vec3 axis = normalize(vec3(-away.z, .12 * (aC.w - .5), away.x) + .6 * vec3(aC.z - .5, 0., aC.w - .5));
    // The landing presses all of it flat, and a wave runs out through the stone; the last toll sends a higher one.
    float flat_ = mild((uT - uWhen.x - max(0., r - 4.4) / 30.) / .10); hop *= 1. - flat_; lean *= 1. - flat_; drawn *= 1. - flat_;
    for (int k = 0; k < 2; k++) { float e = uT - uWhen[k] - r / (k == 0 ? 27. : 31.); if (e < 0. || r < (k == 0 ? 4.1 : 1.6)) continue; float s = clamp(e / (k == 0 ? .40 : .52), 0., 1.), a = (k == 0 ? .85 : 1.45) * max(0., 1.10 - r / 15.) * (.55 + .9 * aC.z); hop += a * 4. * s * (1. - s); lean += a * .42 * exp(-e * 4.) * sin(e * 11.); broke = max(broke, mild(e / .08)); }
    // Each blow on the bell sends one more through it, higher every time.
    for (int k = 0; k < 3; k++) { float e = uT - uBlow[k] - max(0., r - 3.6) / 21.; if (e < 0. || r < 4.2) continue; float s = clamp(e / .40, 0., 1.), a = (.34 + .30 * float(k) + .55 * step(1.5, float(k))) * max(0., 1. - r / (9. + 3.4 * float(k))) * (.5 + 1. * aC.z); hop += a * 4. * s * (1. - s); lean += a * .46 * exp(-e * 4.4) * sin(e * 12.); broke = max(broke, mild(e / .08) * step(.01, a)); }
    float whole = max(uShut, smoothstep(0., 3.4, uHeal - r)), e3 = uT - uWhen.y - r / 26.; if (e3 > 0. && r > 1.15) { float f = mild(e3 / .13) * max(0., 1.10 - r / 14.) * (1. - whole) * smoothstep(1.1, 2.4, r); hop += f * (.06 + .62 * aC.z * aC.z * aC.z); lean += f * (aC.w - .46) * .46; broke = max(broke, mild(e3 / .10) * (1. + 1.5 * exp(-r * r * .020) * aC.w)); }
    shift = vec3(0., hop + .03 * broke, 0.) - away * drawn * .32 * calm * max(0., 1.2 - r / 13.); turn = turnBy(axis, lean);
    // Those round his feet, under the bell, are lifted into its mouth.
    if (r < 0.) { /* no slab flies up before the bell any more */ float go = uAt.y + .22 + .13 * (r - 1.9) + .34 * aC.w, s = clamp((uT - go) / (.52 + .22 * aC.z), 0., 1.); if (s > 0. && uT < uWhen.x) { float th = atan(aC.y, aC.x) + 1.5 * s * s, rad = r * (1. - .34 * s * s); shift = mix(shift, vec3(cos(th) * rad, (uMouth + 2.4) * s * s * (.4 + .6 * s), sin(th) * rad) - vec3(aC.x, 0., aC.y), mild(s / .14)); turn = turnBy(normalize(vec3(aC.z - .5, .35, aC.w - .4)), 5.2 * s * s + lean); size = (1. - .55 * s * s) * (1. - smoothstep(.90, 1., s)); hot = s * s; } }
    broke *= 1. - whole; if (uT < uWhen.y) broke *= mix(1., smoothstep(4.2, 5.4, r), flat_);
  }`;
/** The breaks are real: the paving is cut open in the picture's depth (`punch`: the ground is drawn first, then this sheet sets its depth to the far end), so the sides
 * of the slabs are seen going down, and far below them a dark floor with thin veins of gold that cools. */
const REACHED = /* glsl */ `uniform vec3 uAt, uReach; uniform float uT, uShut; float opened() { float far = 0.; for (int k = 0; k < 3; k++) { float e = clamp((uT - uAt[k]) / .28, 0., 1.); far = max(far, uReach[k] * (1. - pow(1. - e, 2.4)) * step(.001, e)); } return min(far, 13.) - .3; }`;
const punch = /* glsl */ `uniform vec3 uFoot; varying vec3 vW; ${REACHED} void main() { if (length(vW.xz - uFoot.xz) > opened() || uShut > .995) discard; gl_FragColor = vec4(0., 0., 0., 1.); gl_FragDepth = 1.; }`;
const DEEP = 1.12;
const under = /* glsl */ `
  precision highp sampler3D; uniform sampler3D grain; uniform vec3 uFoot, uAt, uReach; uniform vec4 uWhen; uniform float uT, uGlow, uShut, uHeal; varying vec3 vW; ${GOLDEN}
  void main() {
    vec2 p = vW.xz - uFoot.xz; float r = length(p); vec2 in_ = p / max(r, .1); vec4 a = textureLod(grain, vec3(p * .060 + in_ * uT * .05, uT * .04), 0.), b = textureLod(grain, vec3(p * .19 + in_ * uT * .08, uT * .06) + .24 * (a.rgb - .5), 0.);
    float beat = 0.; for (int k = 0; k < 3; k++) { float e = uT - uAt[k], f = uReach[k] * (1. - pow(1. - clamp(e / .28, 0., 1.), 2.4)); if (e > 0.) beat += exp(-pow((r - f) / 1.3, 2.)) * exp(-e * 3.) * (.35 + .2 * float(k)); } for (int k = 0; k < 2; k++) { float e = uT - uWhen[k]; if (e > 0.) beat += exp(-pow((r - e * (k == 0 ? 27. : 31.)) / 1.6, 2.)) * exp(-e * 2.6) * (k == 0 ? .5 : .7); }
    beat *= smoothstep(.8, 4.5, r); float vein = pow(1. - abs(2. * b.a - 1.), 3.), live = .55; if (uT > uWhen.y) { float gone = (uT - uWhen.y) * 13. - r * (.78 + .55 * a.g); live = .22 + 1.0 * smoothstep(-.4, .7, gone) * exp(-max(0., gone) / (7. + 9. * a.r)); }
    float h = .10 + (.20 + .55 * vein) * live * (.6 + .8 * a.r) + .45 * beat - .012 * r; h *= 1. - smoothstep(0., 3.4, uHeal - r); gl_FragColor = vec4(golden(h) * smoothstep(.05, .30, h) * .85, 1.);
  }`;

export class BellCourt {
  private readonly slabs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; private readonly melt: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private readonly hole: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private floors: { mesh: THREE.Mesh; order: number }[] = []; private readonly shade: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly u; private readonly o = new THREE.Object3D(); private readonly hub = new THREE.Vector3(); private disc: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null; private field = false; private away = false;
  constructor(private readonly parent: THREE.Object3D, kit: Kit, private readonly herd: LabHerd | null, private readonly beats: Beats, private readonly touch: LocalCourt, slabs?: THREE.BufferGeometry) {
    const u = this.u = { uFoot: { value: new THREE.Vector3() }, uAt: { value: new THREE.Vector3(...beats.at) }, uReach: { value: new THREE.Vector3(...beats.reach) }, uWhen: { value: new THREE.Vector4(beats.land, beats.last + .12, 0, 0) }, uT: { value: 0 }, uMouth: { value: 9 }, uShut: { value: 0 }, uGlow: { value: 0 }, uHeal: { value: 0 }, uLast: { value: beats.last + .12 }, uBlow: { value: new THREE.Vector4(99, 99, 99, 99) }, uDisc: { value: null as THREE.Texture | null }, uDiscGlow: { value: null as THREE.Texture | null }, uDiscAt: { value: new THREE.Vector4(0, 0, 1, 0) }, uDiscLit: { value: 0 }, uDiscWay: { value: new THREE.Matrix3() }, grain: kit.vol };
    this.melt = new THREE.Mesh(new THREE.PlaneGeometry(29, 29).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: `uniform vec3 uFoot; varying vec3 vW; void main() { vW = position + vec3(uFoot.x, -${DEEP.toFixed(2)}, uFoot.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: under }));
    this.hole = new THREE.Mesh(new THREE.PlaneGeometry(29, 29).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ depthFunc: THREE.AlwaysDepth, uniforms: u, vertexShader: "uniform vec3 uFoot; varying vec3 vW; void main() { vW = position + vec3(uFoot.x, .0, uFoot.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }", fragmentShader: punch })); this.hole.frustumCulled = this.hole.visible = false; this.hole.name = "bell-hole"; this.hole.renderOrder = -4; parent.add(this.hole);
    this.slabs = new THREE.Mesh(slabs ?? finish(bellPlates()), new THREE.MeshStandardMaterial());
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, .5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: "varying vec2 vQ; varying float vA; void main() { vQ = vec2(position.x * 2., position.z); vA = instanceColor.r; vec4 w = instanceMatrix * vec4(position.x * (.75 + .6 * position.z), 0., position.z, 1.); gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: "varying vec2 vQ; varying float vA; void main() { float a = smoothstep(1., .35 - .3 * vQ.y, abs(vQ.x)) * smoothstep(0., .06, vQ.y) * pow(1. - vQ.y, 1.2); gl_FragColor = vec4(.010, .006, .003, a * vA); }" }), SHADOWS);
    this.shade.setColorAt(0, new THREE.Color()); this.shade.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.shade.count = 0; [this.melt, this.slabs, this.shade].forEach((x, i) => { x.frustumCulled = x.visible = false; x.name = ["bell-melt", "bell-slabs", "bell-shadows"][i]!; x.renderOrder = [-3, 0, 2][i]!; parent.add(x); });
  }
  /** The slabs wear the field's own paving: same maps, same place, same light. A stage without that field breaks no ground. */
  async load() {
    const field = fieldPaving(this.parent); if (!field) return; const mat = field.material; mat.side = THREE.DoubleSide; this.field = true;
    let top: THREE.Object3D = this.parent; while (top.parent) top = top.parent; const disc = top.getObjectByName("open-formation-disc") as typeof this.disc; if (disc?.material.map && disc.material.emissiveMap) { this.disc = disc; this.u.uDisc.value = disc.material.map; this.u.uDiscGlow.value = disc.material.emissiveMap; this.u.uDiscWay.value = disc.material.map.matrix; }
    const corners = OPEN_ARENA.play.vertices, hero = OPEN_ARENA.hero, edges = corners.map((a, i) => { const b = corners[(i + 1) % corners.length]!, dx = (b.xMm - a.xMm) / 1000, dz = (b.zMm - a.zMm) / 1000, l = Math.hypot(dx, dz); return new THREE.Vector3(-dz / l, dx / l, (dz * a.xMm - dx * a.zMm) / (1000 * l)); }), middle = Math.min(...edges.map(e => (e.x * hero.xMm + e.y * hero.zMm) / 1000 + e.z)), rim = { uEdge: { value: edges }, uMiddle: { value: middle } }, wearsDisc = this.disc !== null;
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.u, field.uniforms, rim);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\n" + FIELD_VERTEX + slabMove).replace("#include <uv_vertex>", `vec3 sShift; mat3 sTurn; float sSize, sBroke, sHot; slab(sShift, sTurn, sSize, sBroke, sHot);
        vec3 sP = position - vec3(aC.x, 0., aC.y); sP.xz -= normalize(sP.xz + vec2(1e-5)) * min(aGape * sBroke * mix(1., .34, aK), length(sP.xz) * .8); sP.y -= .05 * sBroke * step(.001, length(sP.xz)) * (1. - step(.001, aK)); vec3 sW = uFoot + vec3(aC.x, .021, aC.y) + sShift + sTurn * (sP * sSize); if (aK < .001) sW.y = max(sW.y, .024); vec2 sFlat = uFoot.xz + position.xz;
        vField = (uField * vec4(sFlat.x, 0., sFlat.y, 1.)).xz;
        #define uv fieldUv(vField)
        #include <uv_vertex>
        #undef uv`).replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(sTurn * normal);\n#ifdef USE_TANGENT\n vec3 objectTangent = vec3(1., 0., 0.);\n#endif").replace("#include <begin_vertex>", "vec3 transformed = sW; vHot = sHot; vDeep = aK; vBroke = sBroke; vWorld = sW - uFoot + vec3(0., 0., 3.); /* the stone's own grain: it stays with the stone */");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nprecision highp sampler3D; uniform sampler3D grain; uniform vec3 uFoot; uniform float uT, uGlow, uLast; uniform sampler2D uDisc, uDiscGlow; uniform vec4 uDiscAt; uniform mat3 uDiscWay; uniform float uDiscLit, uMiddle; uniform vec3 uEdge[4]; varying float vHot, vDeep, vBroke; varying vec3 vWorld;\n" + FIELD_FRAGMENT + GOLDEN)
        .replace("#include <map_fragment>", `#include <map_fragment>
          float sNear = 1000.; for (int i = 0; i < 4; i++) sNear = min(sNear, dot(uEdge[i], vec3(vField, 1.))); if (sNear < 0.) discard; diffuseColor.rgb *= fieldTone(vField) * mix(${OPEN_EDGE_BRIGHTNESS.toFixed(2)}, 1., smoothstep(0., uMiddle, sNear));
          /* the painted disc round his place breaks with the stones it lies on */ vec2 sD = vec2(vField.x - uDiscAt.x, uDiscAt.y - vField.y) / uDiscAt.z + .5; float sOn = ${wearsDisc ? "uDiscAt.w * step(vDeep, .004) * step(abs(sD.x - .5), .5) * step(abs(sD.y - .5), .5)" : "0."}; vec3 sShine = vec3(0.); float sLod = log2(max(length(dFdx(sD)), length(dFdy(sD))) * 2048. + 1e-5) - .5; if (sOn > .001) { vec2 sE = (uDiscWay * vec3(sD, 1.)).xy; vec4 sP = textureLod(uDisc, sE, sLod); sOn *= sP.a; diffuseColor.rgb = mix(diffuseColor.rgb, sP.rgb, sOn); sShine = textureLod(uDiscGlow, sE, sLod).rgb * uDiscLit * mix(.4375, 1., smoothstep(.27, .42, length(sD - .5))); }
          vec4 sG = textureLod(grain, vWorld * .13, 0.), sF = textureLod(grain, vWorld * .41, 0.); { /* the side of a slab: dark layered stone, its lip just caught by the light, darker the deeper */ vec4 sL = textureLod(grain, vec3(vWorld.x * .09, vWorld.y * .95, vWorld.z * .09), 0.); float on = step(.004, vDeep); vec3 wall = vec3(.040, .044, .060) * (.35 + .9 * sF.r) * (.45 + 1.1 * smoothstep(.38, .62, sL.r)); wall = mix(wall + vec3(.10, .10, .115) * exp(-vDeep * 16.), wall * .16, smoothstep(.05, .85, vDeep)); diffuseColor.rgb = mix(diffuseColor.rgb, wall, on); } diffuseColor.rgb *= 1. - .25 * vHot;`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float sR = length(vWorld.xz - vec2(0., 3.)), sGone = uT > uLast ? (uT - uLast) * 13. - sR : 0., sLive = uT > uLast ? smoothstep(-.4, .7, sGone) * exp(-max(0., sGone) / 9.) * 1.5 + .16 : 1., sSide = smoothstep(.38, 1., vDeep) * smoothstep(.38, 1., vDeep) * vBroke, sVein = smoothstep(.34 + .5 * vHot, .18 + .42 * vHot, sG.g + .25 * (sF.g - .5)), sH = sSide * sLive * (.34 + .26 * uGlow - .016 * sR) * (.7 + .6 * sG.r) + vHot * (.10 + .12 * vHot + .30 * (sG.r - .5)) + sVein * vHot * .52; totalEmissiveRadiance += golden(sH) * smoothstep(.06, .34, sH) * (1. - .35 * sF.b) + sShine * sOn;`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .78, sOn);").replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, .15, sOn);").replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal = normalize(mix(normal, nonPerturbedNormal, sOn));");
    };
    mat.customProgramCacheKey = () => "heaven-bell-slabs" + (wearsDisc ? "-disc" : ""); this.slabs.material.dispose(); this.slabs.material = mat;
  }
  /** Takes the court round `foot`; what stands on it answers from now on. */
  start(foot: THREE.Vector3) {
    this.stop(); this.u.uFoot.value.copy(foot).setY(0); this.touch.open(foot, foot, true); let root: THREE.Object3D = this.parent; while (root.parent) root = root.parent; if (this.field) root.getObjectByName("ground")?.traverse(x => { if (x instanceof THREE.Mesh && !(x.material as THREE.Material).transparent) { this.floors.push({ mesh: x, order: x.renderOrder }); x.renderOrder = -5; } });
  }
  /** Where the broken place lies now, in the metres of the skill: it stays on the ground while the skill goes with him. `anew`: it is broken here from now on. */
  lie(foot: THREE.Vector3, anew = false) { this.u.uFoot.value.copy(foot).setY(0); if (anew) { this.touch.clear(); this.touch.open(foot, foot, true); } }
  /** While the slabs carry the painted disc, the disc itself is put away. */
  private carry(on: boolean) { const d = this.disc; if (!d) return; if (on) { if (!this.away && d.visible) { this.away = true; d.visible = false; } const m = d.material; this.u.uDiscAt.value.set(d.position.x, d.position.z, OPEN_DISC_M, this.away ? m.opacity : 0); this.u.uDiscLit.value = m.emissiveIntensity; } else if (this.away) { this.away = false; d.visible = true; } }
  /** A blow of rank 0, 1, 2 shakes the paving; the last toll heals it, `front` metres out so far. */
  shake(k: number, t: number) { this.u.uBlow.value.setComponent(k, t); }
  /** The marks of the call fade off the shared court. */
  still(seconds: number) { this.touch.clear(seconds); }
  heal(front: number) { this.u.uHeal.value = front; }
  /** Everything back in its place. */
  stop() { this.touch.clear(); this.carry(false); this.slabs.visible = this.melt.visible = this.hole.visible = this.shade.visible = false; for (const f of this.floors) f.mesh.renderOrder = f.order; this.floors.length = 0; this.u.uHeal.value = 0; this.u.uBlow.value.set(99, 99, 99, 99); }
  private put(x: number, z: number, wide: number, tall: number, lamp: THREE.Vector3, k: number) {
    const { shade, o } = this; if (shade.count >= SHADOWS || k < .02) return; const dx = x - lamp.x, dz = z - lamp.z, d = Math.hypot(dx, dz); if (d < 1.2 || d > 19) return;
    o.position.set(x - dx / d * wide * .3, .052, z - dz / d * wide * .3); o.rotation.set(0, Math.atan2(dx, dz), 0); o.scale.set(wide * 1.25, 1, Math.min(8, tall * d / Math.max(1.2, lamp.y - tall * .6)) + wide * .6); o.updateMatrix(); shade.setMatrixAt(shade.count, o.matrix); shade.instanceColor!.setX(shade.count++, k * fade(d, 11, 8));
  }
  /** One frame. `lamp`: where the light hangs that throws the shadows; `mouth`: height of the bell's mouth; `light` 0…1. */
  update(t: number, lamp: THREE.Vector3, mouth: number, light: number) {
    const { u, beats, herd, shade } = this; u.uT.value = t; u.uMouth.value = mouth; u.uGlow.value = light; const shut = u.uShut.value = Math.max(ease((t - beats.end + .55) / .45), .55 * ease((t - beats.land - .7) / 1.4) * (t < beats.last + .12 ? 1 : 1 - ease((t - beats.last - .12) / .06))); this.slabs.visible = this.melt.visible = this.hole.visible = this.field && t > beats.at[0] - .05 && t < beats.end - .03 && !(t > beats.last && shut >= 1); this.carry(this.slabs.visible);
    // After every beat a breath in: plants and foes lean to the middle until the bell lands.
    let draw = 0; for (let k = 0; k < 3; k++) { const e = t - beats.at[k]!; if (e > 0) draw = Math.max(draw, (.42 + .28 * k) * ease((e - .24) / .26)); } draw *= 1 - ease((t - beats.land) / .08); this.touch.draw(this.hub.copy(u.uFoot.value).setY(3), 14, draw); this.touch.light(lamp, GLOW, Math.max(3, lamp.y), 0, 0); shade.count = 0;
    if (herd && light > .05) for (let i = 0; i < herd.size; i++) if (herd.alive(i)) this.put(herd.x(i), herd.z(i), 1.1 + .5 * herd.tier(i), 1.1 + .6 * herd.tier(i), lamp, light * .62);
    shade.visible = shade.count > 0; if (shade.visible) { shade.instanceMatrix.needsUpdate = true; shade.instanceColor!.needsUpdate = true; }
  }
  /** A blow goes out over the court: beat `k` of the charge, or one of its own reach and strength. */
  strike(k: number) { this.touch.burst(this.u.uFoot.value, this.beats.reach[k]!, 1 + .5 * k); }
  gust(reach: number, strength: number) { this.touch.burst(this.u.uFoot.value, reach, strength); }
}
