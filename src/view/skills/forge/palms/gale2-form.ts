// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale2-form.ts sha256 13d78b059ec8 (26/12/2026, approved r6).
/** Nhu Lai Than Chuong r5 (25/12/2026; lab only, ?palm5=sutra): the articulated hand and the phantom Buddha (art-src/lab/models/sutra-palm, from the CC0 MakeHuman base, build/build.py).
 * Both are drawn first into a picture of their own: which way each point faces, how far it is, where on the form it lies, and how thick the form is there. sutra-palm-air.ts turns that into dark glass with burning rims. */
import * as THREE from "three";
interface Bone { name: string; h: [number, number, number]; t: [number, number, number]; p: number }
const VERT = /* glsl */ `
  attribute vec4 aN, aI, aW, aM; uniform mat4 uB[NB]; varying vec3 vN, vR; varying float vD; varying vec2 vC;
  void main() { ivec4 i = ivec4(aI + .5); mat4 s = uB[i.x] * aW.x + uB[i.y] * aW.y + uB[i.z] * aW.z + uB[i.w] * aW.w; float k = dot(aW, vec4(1.)); vec4 p = s * vec4(position, 1.); p /= max(k, .01);
    vec4 v = viewMatrix * modelMatrix * vec4(p.xyz, 1.); vN = mat3(viewMatrix) * mat3(modelMatrix) * mat3(s) * aN.xyz; vR = position; vD = -v.z; vC = vec2(aN.w, aM.x); gl_Position = projectionMatrix * v; }`;
const FRONT = /* glsl */ `layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform float uPart, uCut; varying vec3 vN, vR; varying float vD; varying vec2 vC;
  void main() { if (uCut > -90. && vR.z < uCut) discard; vec3 n = normalize(vN); if (n.z < 0.) n.z = -n.z * .2; o0 = vec4(n.xy, vD, vC.x); o1 = vec4(vR, uPart + .45 * clamp(vC.y, 0., 1.)); }`;
const THICK = /* glsl */ `layout(location=0) out vec4 o0; uniform float uCut; varying vec3 vN, vR; varying float vD; varying vec2 vC; void main() { if (uCut > -90. && vR.z < uCut) discard; o0 = vec4(gl_FrontFacing ? -vD : vD, 0., 0., 1.); }`;
export class Form {
  readonly front: THREE.Mesh; readonly thick: THREE.Mesh; readonly bones: Bone[] = []; private readonly at = new Map<string, number>(); private readonly mats: THREE.Matrix4[] = []; private readonly uB = { value: this.mats }; readonly uPart: { value: number }; readonly uCut = { value: -99 }; readonly matrix = new THREE.Matrix4(); private readonly q = new Map<string, THREE.Quaternion>();
  private readonly m = new THREE.Matrix4(); private readonly n = new THREE.Matrix4(); private readonly v = new THREE.Vector3();
  constructor(part: number) { this.uPart = { value: part }; this.front = new THREE.Mesh(); this.thick = new THREE.Mesh(); for (const o of [this.front, this.thick]) { o.frustumCulled = false; o.matrixAutoUpdate = false; } }
  /** `extra`: egg-shaped masses added to the form (middle, radii, bone): crown and long lobes of the phantom, which is only ever seen blurred. */
  async load(url: string, extra: readonly { c: number[]; r: number[]; bone: string }[] = []) {
    const [J, b] = await Promise.all([fetch(url + ".json").then((r) => r.json()), fetch(url + ".bin").then((r) => r.arrayBuffer())]), n = J.verts as number, o = J.offsets as number[], g = new THREE.BufferGeometry(), at = (k: string, a: THREE.BufferAttribute) => g.setAttribute(k, a);
    const eggs = extra.map((e) => ({ e, g: new THREE.SphereGeometry(1, 28, 18), i: (J.bones as Bone[]).findIndex((x) => x.name === e.bone) })), more = eggs.reduce((k, x) => k + x.g.getAttribute("position").count, 0), tris = eggs.reduce((k, x) => k + x.g.index!.count, 0), N = n + more, pos = new Float32Array(N * 3), nor = new Int8Array(N * 4), ind = new Uint8Array(N * 4), wei = new Uint8Array(N * 4), mas = new Int8Array(N * 4), idx = new Uint32Array(J.tris * 3 + tris);
    pos.set(new Float32Array(b, o[0], n * 3)); nor.set(new Int8Array(b, o[1], n * 4)); ind.set(new Uint8Array(b, o[2], n * 4)); wei.set(new Uint8Array(b, o[3], n * 4)); mas.set(new Int8Array(b, o[4], n * 4)); idx.set(new Uint32Array(b, o[5], J.tris * 3)); let v = n, q = J.tris * 3;
    for (const { e, g: s, i: k } of eggs) { const a = s.getAttribute("position"), ix = s.index!; for (let m = 0; m < ix.count; m++) idx[q++] = ix.getX(m) + v; for (let m = 0; m < a.count; m++, v++) { const x = a.getX(m), y = a.getY(m), z = a.getZ(m), l = Math.hypot(x / e.r[0]!, y / e.r[1]!, z / e.r[2]!); pos.set([e.c[0]! + x * e.r[0]!, e.c[1]! + y * e.r[1]!, e.c[2]! + z * e.r[2]!], v * 3); nor.set([x / e.r[0]! / l * 127, y / e.r[1]! / l * 127, z / e.r[2]! / l * 127, 0], v * 4); ind[v * 4] = k; wei[v * 4] = 255; } s.dispose(); }
    at("position", new THREE.BufferAttribute(pos, 3)); at("aN", new THREE.BufferAttribute(nor, 4, true)); at("aI", new THREE.BufferAttribute(ind, 4)); at("aW", new THREE.BufferAttribute(wei, 4, true)); at("aM", new THREE.BufferAttribute(mas, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.bones.push(...(J.bones as Bone[])); this.bones.forEach((x, i) => { this.at.set(x.name, i); this.mats.push(new THREE.Matrix4()); }); const uniforms = { uB: this.uB, uPart: this.uPart, uCut: this.uCut }, defines = { NB: this.bones.length };
    this.front.geometry = this.thick.geometry = g; this.front.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, defines, vertexShader: VERT, fragmentShader: FRONT, side: THREE.DoubleSide });
    this.thick.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, defines, vertexShader: VERT, fragmentShader: THICK, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  }
  bone(n: string) { return this.bones[this.at.get(n)!]!; }
  turn(n: string, q: THREE.Quaternion) { const o = this.q.get(n); if (o) o.copy(q); else this.q.set(n, q.clone()); }
  /** Bones after their turns (each about its own head, inside its parent's turn). */
  settle() { this.bones.forEach((b, i) => { const m = this.mats[i]!, q = this.q.get(b.name); m.makeTranslation(b.h[0], b.h[1], b.h[2]); if (q) m.multiply(this.m.makeRotationFromQuaternion(q)); m.multiply(this.m.makeTranslation(-b.h[0], -b.h[1], -b.h[2])); if (b.p >= 0) m.premultiply(this.mats[b.p]!); }); for (const o of [this.front, this.thick]) { o.matrix.copy(this.matrix); o.matrixWorldNeedsUpdate = true; } }
  /** A point of the rest form in the world. */
  point(bone: string, x: number, y: number, z: number, out: THREE.Vector3) { return out.set(x, y, z).applyMatrix4(this.mats[this.at.get(bone)!]!).applyMatrix4(this.matrix); }
  /** Capsules of all bones of the hand as it is posed now, on the plane y = 0 of the world. */
  caps(size: number) { const p = new THREE.Vector3(), q = new THREE.Vector3(), at = (b: string, v: readonly number[], o: THREE.Vector3) => this.point(b, v[0]!, v[1]!, v[2]!, o), out: [number, number, number, number, number, number][] = []; for (const b of this.bones) { const m = /^finger(\d)-(\d)$/.exec(b.name); if (m) { const f = +m[1]!, j = +m[2]!, r = (k: number) => (f === 1 ? .34 : f === 5 ? .22 : .27) * (1 - .09 * k) * size; at(b.name, b.h, p); at(b.name, b.t, q); out.push([p.x, p.z, r(j - 1), q.x, q.z, r(j) * .92]); } } for (const x of [-.55, -.1, .4]) { at("wrist", [x * .85, 0, -1.0], p); at("wrist", [x * 1.05, 0, .72], q); out.push([p.x, p.z, .46 * size, q.x, q.z, .44 * size]); } return out; }
  /** The great lines of the palm and the creases of the joints as a map over its own x (-3 .. 3) and z (-2 .. 4.2); `posed`: where they lie in the pose it has now. */
  lines(posed: boolean) { const W = 256, H = 264, d = new Uint8Array(W * H), segs: number[][] = [], p = new THREE.Vector3(), un = this.matrix.clone().invert(), P = (b: string, x: number, y: number, z: number) => { if (posed) { this.point(b, x, y, z, p).applyMatrix4(un); return [p.x, p.z]; } return [x, z]; }, curve = (b: string, a: number[], c: number[], e: number[], w: number) => { let o = P(b, a[0]!, -.3, a[1]!); for (let i = 1; i <= 10; i++) { const t = i / 10, u = 1 - t, n = P(b, u * u * a[0]! + 2 * u * t * c[0]! + t * t * e[0]!, -.3, u * u * a[1]! + 2 * u * t * c[1]! + t * t * e[1]!); segs.push([...o, ...n, w * (.45 + .55 * Math.sin(Math.PI * (t * .8 + .15)))]); o = n; } };
    curve("wrist", [.86, .52], [-.12, .30], [.02, -1.15], 1); curve("wrist", [.80, .56], [.05, .42], [-.80, -.12], .9); curve("wrist", [-.98, .42], [-.25, .28], [.32, .98], .95); curve("wrist", [-.62, -1.0], [-.40, -.3], [-.52, .32], .5);
    for (const b of this.bones) { const m = /^finger(\d)-(\d)$/.exec(b.name); if (!m) continue; const f = +m[1]!, j = +m[2]!, dx = b.t[0] - b.h[0], dz = b.t[2] - b.h[2], l = Math.hypot(dx, dz), r = (f === 1 ? .26 : f === 5 ? .17 : .21) * (1 - .06 * j), k = j === 1 ? .42 : 0; if (f === 1 && j === 1) continue; const x = b.h[0] + dx * k, z = b.h[2] + dz * k; for (const s of j === 2 ? [0, .10] : [0]) curve(b.name, [x - dz / l * r + dx / l * s, z + dx / l * r + dz / l * s], [x - dx / l * .06 + dx / l * s, z - dz / l * .06 + dz / l * s], [x + dz / l * r + dx / l * s, z - dx / l * r + dz / l * s], s ? .45 : .8); }
    // Outside a segment's box plus .3, q cannot pass the original distance test.
    // Leave a small margin for rounding. Keep the exact inner computation and order.
    const bounds = segs.map(([ax, az, bx, bz, gain]) => ({
      ax: ax!, az: az!, gain: gain!, ex: bx! - ax!, ez: bz! - az!,
      left: Math.min(ax!, bx!) - .31, right: Math.max(ax!, bx!) + .31,
      bottom: Math.min(az!, bz!) - .31, top: Math.max(az!, bz!) + .31,
    }));
    for (let j = 0; j < H; j++) {
      const z = -2 + 6.2 * (j + .5) / H;
      const row = bounds.filter(s => z >= s.bottom && z <= s.top);
      for (let i = 0; i < W; i++) {
        const x = -3 + 6 * (i + .5) / W;
        let k = 0;
        for (const s of row) {
          if (x < s.left || x > s.right) continue;
          const { ax, az, ex, ez } = s;
          const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez + 1e-9)));
          const q = Math.hypot(x - ax - ex * t, z - az - ez * t);
          if (q < .3) k = Math.max(k, s.gain * Math.exp(-q * q / (posed ? .009 : .0018)));
        }
        d[j * W + i] = Math.min(255, k * 255);
      }
    }
    const t = new THREE.DataTexture(d, W, H, THREE.RedFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t; }
  show(k: boolean) { this.front.visible = this.thick.visible = k; }
}
const Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), D = (a: number) => a * Math.PI / 180;
/** Pose of the hand in degrees. `curl` base, middle, tip (+ towards the palm); `fan` 0 fingers side by side … 1 spread as wide as they go; `thumb` in towards the forefinger, bend of its joints. */
export interface Pose { curl: [number, number, number]; fan: number; thumb: [number, number]; wrist: [number, number]; /** degrees the thumb is lifted to lie flat beside the palm */ lift?: number }
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), ax = new THREE.Vector3(), dir = new THREE.Vector3(), FAN = [0, 0, 15, 2, -9, -21];
export function pose(h: Form, at: (finger: number) => Pose) {
  for (let i = 1; i < 6; i++) { const p = at(i); for (let j = 1; j < 4; j++) { const b = h.bone(`finger${i}-${j}`); dir.set(b.t[0] - b.h[0], b.t[1] - b.h[1], b.t[2] - b.h[2]).normalize();
    if (i > 1) { ax.crossVectors(Y, dir).normalize(); q0.setFromAxisAngle(ax, D(p.curl[j - 1]! * (i === 5 ? 1.12 : 1))); if (j === 1) q0.premultiply(q1.setFromAxisAngle(Y, D(-FAN[i]! * (1 - p.fan)))); }
    else { ax.set(.62, .78, 0).cross(dir).normalize(); q0.setFromAxisAngle(ax, D([.25, .9, 1.1][j - 1]! * p.thumb[1])); if (j === 1) q0.premultiply(q1.setFromAxisAngle(Y, D(-p.thumb[0]))).premultiply(q1.setFromAxisAngle(Z, D(p.lift ?? 0))); }
    h.turn(b.name, q0); } }
  const w = at(3).wrist; h.turn("wrist", q0.setFromAxisAngle(X, D(w[0])).multiply(q1.setFromAxisAngle(Y, D(w[1]))));
}
