import { tones, type Element } from "./element";
import { BufferAttribute, BufferGeometry, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, type IUniform, type Scene, type Vector3 } from "three";
import { LIFE_VERTEX } from "../beast-life";

/** One beast as the crowd draws it now: its own model, pose and place (crowd.ts bodyOf). */
export interface GhostBody {
  readonly species: string;
  readonly geometry: BufferGeometry;
  readonly uniforms: Record<string, IUniform>;
  /** World matrix (16), gait and phase (4), living pose (4). */
  readonly pose: Float32Array;
}
export type GhostSource = (serial: number) => GhostBody | null;

/** Seconds the shade takes to lift, stretch and come apart. */
const GHOST_S = .46;
const EACH = 6;
const KINDS = 3;

const VERTEX = /* glsl */ `
uniform float uTime;
attribute vec4 g0, g1, g2, g3, aAnim, gHead;   // gHead: where its light forms, and its age 0..1
${LIFE_VERTEX}
varying float vEdge;
varying float vBody;
void main() {
  vec3 p = position, n = normal;
  crowdLife(p, n);
  float t = gHead.w, h = clamp(p.y, 0., 1.);
  mat4 m = mat4(g0, g1, g2, g3);
  vec3 w = (m * vec4(p, 1.)).xyz, wn = normalize(mat3(m) * n + vec3(0., 1e-5, 0.));
  float up = 1. - (1. - t) * (1. - t);
  w.y += .85 * up + h * h * .7 * t * t;
  // Its upper part is drawn on into the light; the legs only thin out.
  float pull = smoothstep(.35, 1., t) * (.20 + .60 * h);
  float a = (1. - h) * 2.4 * t * t;
  vec2 r = w.xz - gHead.xz;
  w.xz = gHead.xz + mat2(cos(a), sin(a), -sin(a), cos(a)) * r * (1. - pull);
  w.y = mix(w.y, gHead.y + .1, pull * .6);
  vec3 q = w * 2.1 + vec3(0., -uTime * 2.2, 0.);
  w += vec3(sin(q.y + sin(q.z * 1.7)), .5 * sin(q.x * 1.3 + q.z), cos(q.y * 1.2 + sin(q.x))) * (.02 + .16 * t * t);
  // Feet go first, in tatters.
  float tatter = .5 + .25 * sin(p.x * 13. + sin(p.z * 17.)) + .25 * sin(p.z * 21. + p.y * 9.);
  vBody = smoothstep(0., .38, h + tatter * .42 - (t * 1.75 - .18)) * smoothstep(0., .10, t) * (1. - smoothstep(.78, 1., t));
  vec4 view = viewMatrix * vec4(w, 1.);
  float facing = abs(dot(normalize(mat3(viewMatrix) * wn), normalize(-view.xyz)));
  vEdge = 1. - facing;
  gl_Position = projectionMatrix * view;
  vec4 near = projectionMatrix * vec4(view.xy, view.z + .9, 1.);
  gl_Position.z = near.z / near.w * gl_Position.w;
}`;
const FRAGMENT = (element: Element) => /* glsl */ `
varying float vEdge;
varying float vBody;
void main() {
  float e = clamp(vEdge, 0., 1.);
  float a = (.10 + .52 * e * e) * vBody * (1. - .55 * t);
  gl_FragColor = vec4(mix(${tones[element].ghost[0]}, ${tones[element].ghost[1]}, e * e), 1.);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`;
/** The spirit fire's: the body stands where it fell, black as ink, and burns away from its feet up along a white edge. */
const BURN_S = .34;
const BURN_VERTEX = /* glsl */ `
uniform float uTime;
attribute vec4 g0, g1, g2, g3, aAnim, gHead;
${LIFE_VERTEX}
varying vec3 vAt;
varying float vEdge, vAge;
void main() {
  vec3 p = position, n = normal;
  crowdLife(p, n);
  vAge = gHead.w; vAt = p;
  mat4 m = mat4(g0, g1, g2, g3);
  // What is about to burn is drawn up by the heat.
  float h = clamp(p.y, 0., 1.), hot = smoothstep(.30, 0., h - (vAge * 1.35 - .22));
  vec3 w = (m * vec4(p, 1.)).xyz, wn = normalize(mat3(m) * n + vec3(0., 1e-5, 0.));
  w += vec3(sin(w.y * 9. - uTime * 21.), 0., cos(w.y * 8. - uTime * 17.)) * .05 * hot; w.y += .22 * hot;
  vec4 view = viewMatrix * vec4(w, 1.);
  vEdge = 1. - abs(dot(normalize(mat3(viewMatrix) * wn), normalize(-view.xyz)));
  gl_Position = projectionMatrix * view;
  vec4 near = projectionMatrix * vec4(view.xy, view.z + .9, 1.);
  gl_Position.z = near.z / near.w * gl_Position.w;
}`;
const BURN_FRAGMENT = (element: Element) => /* glsl */ `
varying vec3 vAt;
varying float vEdge, vAge;
float grain(vec3 p) { return fract(sin(dot(floor(p), vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float cloud(vec3 p) {
  vec3 f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(grain(p), grain(p + vec3(1., 0., 0.)), f.x), mix(grain(p + vec3(0., 1., 0.)), grain(p + vec3(1., 1., 0.)), f.x), f.y),
    mix(mix(grain(p + vec3(0., 0., 1.)), grain(p + vec3(1., 0., 1.)), f.x), mix(grain(p + vec3(0., 1., 1.)), grain(p + 1.), f.x), f.y), f.z);
}
void main() {
  float n = cloud(vAt * 7.) * .65 + cloud(vAt * 17.) * .35, left = clamp(vAt.y, 0., 1.) + (n - .5) * .42 - (vAge * 1.55 - .26);
  if (left < 0.) discard;
  float edge = exp(-left * 13.), rim = vEdge * vEdge * vEdge, on = smoothstep(0., .07, vAge) * (1. - smoothstep(.88, 1., vAge));
  vec3 c = mix(${tones[element].burn}, ${tones[element].body}, rim * .55 + smoothstep(.02, .30, edge) * .8);
  c = mix(c, ${element === "jade" ? "vec3(2.6, 3.3, 3.1)" : tones[element].core}, smoothstep(.30, .85, edge));
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * on, on * .94);
}`;
const ROWS = ["g0", "g1", "g2", "g3", "aAnim", "aLife"] as const;

class Kind {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly attrs = ROWS.map(() => new InstancedBufferAttribute(new Float32Array(EACH * 4), 4).setUsage(DynamicDrawUsage));
  readonly head = new InstancedBufferAttribute(new Float32Array(EACH * 4), 4).setUsage(DynamicDrawUsage);
  readonly age = new Float32Array(EACH).fill(9);
  constructor(scene: Scene, source: BufferGeometry, uniforms: Record<string, IUniform>, time: IUniform, burn: boolean, element: Element) {
    const geo = new InstancedBufferGeometry();
    // The crowd's own vertex buffers, already on the GPU.
    geo.setIndex(source.index);
    for (const name of ["position", "normal", "aPartA", "aPartB"]) geo.setAttribute(name, source.getAttribute(name));
    ROWS.forEach((name, i) => geo.setAttribute(name, this.attrs[i]!));
    geo.setAttribute("gHead", this.head);
    geo.instanceCount = 0;
    this.mesh = new Mesh(geo, new ShaderMaterial({
      uniforms: { ...uniforms, uTime: time, uCalm: { value: .5 } }, vertexShader: burn ? BURN_VERTEX : VERTEX, fragmentShader: burn ? BURN_FRAGMENT(element) : FRAGMENT(element),
      transparent: true, depthWrite: false, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }));
    this.mesh.name = "souls-ghost"; this.mesh.frustumCulled = false; this.mesh.renderOrder = burn ? 9995 : 9997; this.mesh.visible = false;
    scene.add(this.mesh);
  }
}

/** The shade that leaves a dying beast: its own model, only its edges lit. */
export class SoulGhosts {
  private readonly kinds = new Map<string, Kind>();
  private readonly time = { value: 0 };
  private readonly primer: Kind;
  private readonly last: number;
  constructor(private readonly scene: Scene, private readonly source?: GhostSource, private readonly burn = false, private readonly element: Element = "jade") {
    this.last = burn ? BURN_S : GHOST_S;
    // One vertex, never drawn: the match's warm-up links the program before the first death.
    const dot = new BufferGeometry();
    dot.setAttribute("position", new BufferAttribute(new Float32Array(9), 3));
    dot.setAttribute("normal", new BufferAttribute(new Float32Array(9), 3));
    for (const name of ["aPartA", "aPartB"]) dot.setAttribute(name, new BufferAttribute(new Float32Array(12), 4));
    const v = () => ({ value: [0, 0, 0, 0] });
    this.primer = new Kind(scene, dot, { uBody: v(), uJointA: v(), uJointB: v(), uBreath: v(), uActing: v() }, this.time, burn, element);
    dot.dispose();
  }
  raise(serial: number, head: Vector3) {
    const body = this.source?.(serial);
    if (!body) return false;
    let kind = this.kinds.get(body.species);
    if (kind && kind.mesh.geometry.getAttribute("position") !== body.geometry.getAttribute("position")) {
      this.drop(kind); kind = undefined;
    }
    if (!kind) this.kinds.set(body.species, kind = new Kind(this.scene, body.geometry, body.uniforms, this.time, this.burn, this.element));
    if (!kind.mesh.visible && [...this.kinds.values()].filter(k => k.mesh.visible).length >= KINDS) return false;
    let i = kind.age.findIndex(a => a >= this.last);
    if (i < 0) i = 0;
    kind.age[i] = 0;
    kind.attrs.forEach((attr, k) => { attr.array.set(body.pose.subarray(k * 4, k * 4 + 4), i * 4); attr.needsUpdate = true; });
    kind.head.setXYZW(i, head.x, 1.75, head.z, 0);
    kind.mesh.visible = true;
    kind.mesh.geometry.instanceCount = EACH;
    return true;
  }
  update(dt: number) {
    this.time.value += dt;
    for (const kind of this.kinds.values()) if (kind.mesh.visible) {
      let on = false;
      for (let i = 0; i < EACH; i++) {
        const age = kind.age[i] = kind.age[i]! + dt;
        kind.head.setW(i, Math.min(1, age / this.last));
        on ||= age < this.last;
      }
      kind.head.needsUpdate = true;
      kind.mesh.visible = on;
    }
  }
  private drop(kind: Kind) { kind.mesh.removeFromParent(); kind.mesh.geometry.dispose(); kind.mesh.material.dispose(); }
  dispose() { for (const kind of [...this.kinds.values(), this.primer]) this.drop(kind); this.kinds.clear(); }
}
