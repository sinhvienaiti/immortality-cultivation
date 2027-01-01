// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale5-air.ts sha256 dcd2cf72fbbf (26/12/2026, approved r6).
/** Vạn Phong Vân Chưởng r5: the air, all of it beneath the hands. `Ground`: the shadow and the gold that grow where the palm will strike, three frames of golden
 * light round its rim, and one short ring of pressed air that runs out over the stone. `Dust`: warm, thin, low. */
import * as THREE from "three";
import { type Blow, COURT, F, hash, RING } from "./gale5-plan";
import { grainMap, NOISE_GLSL, SPAN } from "./gale2-hands";
const PRE = { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const inst = (n: number, k: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k);
const quad = (flat: boolean) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(flat ? [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1] : [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex(flat ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; };
const MK = 32;
export class Ground {
  readonly shade: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly ring: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly a = inst(MK, 4); private readonly b = inst(MK, 4); private readonly c = inst(MK, 4);
  constructor(parent: THREE.Object3D, outline: THREE.Texture, time: THREE.IUniform) {
    const g = quad(true), u = { uTime: time, uGrain: { value: grainMap() }, tOut: { value: outline } }; g.setAttribute("iA", this.a); g.setAttribute("iB", this.b); g.setAttribute("iC", this.c);
    /* iA x z size yaw · iB leaves, strikes (s), strength, mirror · iC side it comes from, the ring dies (s), the ring starts (s), seed */
    const vert = (R: string, y: string, live: string, more = "", off = "") => /* glsl */ `attribute vec4 iA, iB, iC; uniform float uTime; varying vec2 vQ, vW; varying vec4 vB, vC; varying float vH; void main() { float s = clamp((uTime - iB.x) / (iB.y - iB.x), 0., 1.), hi = 1. - pow(s, 1.75); vH = hi; vB = iB; vC = iC; vec2 m = position.xz * iA.z * ${R}; float c = cos(iA.w), n = sin(iA.w); vQ = vec2(m.x * c - m.y * n, m.x * n + m.y * c) / iA.z; vQ.x *= iB.w; ${more} vec2 at = iA.xy ${off}; vW = at + m; gl_Position = ${live} ? projectionMatrix * viewMatrix * vec4(at.x + m.x, ${y}, at.y + m.y, 1.) : vec4(2., 2., 2., 1.); }`;
    const head = NOISE_GLSL + `varying vec2 vQ, vW; varying vec4 vB, vC; varying float vH; uniform sampler2D tOut; uniform float uTime; float sd(vec2 q) { return texture2D(tOut, clamp(q / ${SPAN.toFixed(1)}, -1., 1.) * .5 + .5).r + length(max(abs(q) - ${SPAN.toFixed(1)}, 0.)); }`;
    // As in r4, with more gold: the light of the palm gathers round its shadow as it comes down.
    this.shade = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PRE, uniforms: u, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, vertexShader: vert("mix(1.25, .62, hi)", ".07", "uTime > iB.x - .24 && uTime < iB.y + .5", "vQ /= mix(1., .42, hi);", "+ vec2(-sign(iC.x) * .74, .20) * hi * iA.z"),
      fragmentShader: head + /* glsl */ `void main() { float d = sd(vQ), soft = .03 + .30 * vH, a = smoothstep(soft, -soft * .7, d) * (.92 - .22 * vH) * smoothstep(vB.x - .24, vB.x - .04, uTime) * (1. - smoothstep(vB.y + .05, vB.y + .4, uTime)), low = smoothstep(.22, .0, vH), heel = 1. - .85 * smoothstep(.26, .40, vQ.y) * smoothstep(.5, .0, vH), on = step(uTime, vB.y); float g = on * low * (smoothstep(.07, 0., abs(d - .015)) * .60); gl_FragColor = vec4(vec3(.98, .60, .20) * g, max(a * heel, g * .25)); }` }));
    // The ring starts on the rim of the hand and is round when it dies, 1.3 hands wide. Uneven, torn, sharp in front; nothing is left behind it.
    this.ring = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PRE, uniforms: u, vertexShader: vert(".80", ".30", "uTime >= iC.z && uTime < iC.y"),
      fragmentShader: head + /* glsl */ `void main() { float age = uTime - vC.z, k = clamp(age / ${(RING * F).toFixed(3)}, 0., 1.), d = sd(vQ); if (d < -.02) discard; vec2 q = vQ - vec2(0., .01); float r = length(q); vec2 dir = q / max(r, .01);
        float n = fb(dir * 2.3 + vC.w), m = fb(vQ * 9. + vC.w * 3. - dir * age * 5.), fine = fb(vQ * 24. - dir * age * 9.), outer = .64 * (.88 + .20 * (n - .2)), way = max(d, 0.) + max(outer - r, .02), go = 1. - pow(1. - k, 2.2), s = max(d, 0.) - go * way + (m - .5) * .055 + (fine - .5) * .022; // s: hands before the front, torn
        float wide = .085 + .07 * n, x = clamp(1. + s / wide, 0., 1.), life = (1. - k * k) * smoothstep(1., .72, k) * smoothstep(vC.y, vC.y - .05, uTime) * step(.002, d);
        /* a low roll of pressed air: steep in front, thin behind, lit on the side of the sun, its own shade on the stone before it */
        float body = x * x * smoothstep(.012, -.026, s), a = body * smoothstep(.26, .58, m + .26 * x) * life, sun = .5 + .5 * dot(dir, vec2(-.7, .5)), roll = sin(3.1416 * pow(x, 1.7)), dark = smoothstep(.060, .004, s) * smoothstep(-.006, .008, s) * life * .50;
        vec3 c = mix(vec3(.30, .29, .29), vec3(.93, .88, .78), clamp(roll * (.45 + .5 * sun) + (fine - .5) * .5 + .10, 0., 1.)) + vec3(1.0, .52, .12) * exp(-age * 14.) * (.4 + .6 * x); float shore = smoothstep(2.2, -.6, max(abs(vW.x) - ${COURT.w.toFixed(1)}, abs(vW.y - (${COURT.z.toFixed(1)})) - ${COURT.d.toFixed(1)})); a *= shore; dark *= shore; float A = a * .74; // on the stone only, not over the cloud sea
        float f3 = age < .0165 ? 1. : age < .033 ? .72 : age < .0495 ? .36 : 0.; float lit = f3 * exp(-max(d, 0.) * 17.) * (.22 + .78 * smoothstep(.022, .075, d)) * smoothstep(.75, .5, r); vec3 fl = vec3(2.35, 1.18, .24) * lit * (.45 + .55 * vB.z); // three frames of gold round the hand, a darker seam left along the fingers so that they stay apart
        gl_FragColor = vec4(c * A + fl, clamp(A + dark * (1. - A) + .45 * lit, 0., 1.)); }` }));
    this.shade.renderOrder = 3; this.ring.renderOrder = 3.6; for (const m of [this.shade, this.ring]) { m.frustumCulled = false; m.visible = false; parent.add(m); } this.ring.name = "many-ring";
  }
  plan(list: readonly Blow[]) {
    list.forEach((b, i) => { const t0 = b.f1 + (b.pair ? 4 : 0); let end = t0 + RING; for (const n of list) if (n.f1 > b.f1 && Math.hypot(n.x - b.x, n.z - b.z) < (n.size + b.size) * .62) end = Math.min(end, n.f1 + 3); this.a.setXYZW(i, b.x, b.z, b.size, b.yaw); this.b.setXYZW(i, (b.f0 + b.g) * F, b.f1 * F, b.power, b.left ? 1 : -1); this.c.setXYZW(i, b.from.x, end * F, t0 * F, b.seed); });
    for (const x of [this.a, this.b, this.c]) x.needsUpdate = true; this.shade.geometry.instanceCount = list.length;
  }
  show(on: boolean) { this.shade.visible = this.ring.visible = on; }
}
const DS = 260;
export class Dust {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly a = inst(DS, 4); private readonly b = inst(DS, 4); private readonly c = inst(DS, 4);
  constructor(parent: THREE.Object3D, time: THREE.IUniform, sun: THREE.Vector3) {
    const g = quad(false); g.setAttribute("iA", this.a); g.setAttribute("iB", this.b); g.setAttribute("iC", this.c);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PRE, uniforms: { uTime: time, uGrain: { value: grainMap() }, uSun: { value: sun } }, vertexShader: /* glsl */ `attribute vec4 iA, iB, iC; uniform float uTime; varying vec2 vU, vW; varying vec4 vC; varying float vK; /* flat on the stone · iA place, born · iB speed, life · iC size, seed, strength, heat */
      void main() { float t = uTime - iA.w, k = t / iB.w; vK = k; vU = position.xy; vC = iC; vec3 p = iA.xyz + iB.xyz * (1. - exp(-t * 3.4)) / 3.4; float s = iC.x * (.5 + 1.0 * (1. - exp(-t * 3.4))); p += vec3(position.x, 0., -position.y) * s; p.y = max(p.y, .42); vW = p.xz; gl_Position = k > 0. && k < 1. ? projectionMatrix * viewMatrix * vec4(p, 1.) : vec4(2., 2., 2., 1.); }`,
      fragmentShader: NOISE_GLSL + /* glsl */ `varying vec2 vU, vW; varying vec4 vC; varying float vK; uniform vec3 uSun; void main() { float r = length(vU); vec2 q = vU * 2.1 + vC.y * 13.; float n = fb(q + vK * 1.2), m = fb(q * 2.3 + 5.), h = 1. - r + (n - .5) * 1.25 + (m - .5) * .65, a = smoothstep(.16 + .45 * vK, 1.05 + .25 * vK, h) * smoothstep(1., .45, r); if (a < .01) discard; a *= smoothstep(1.2, -1.5, max(abs(vW.x) - ${COURT.w.toFixed(1)}, abs(vW.y - (${COURT.z.toFixed(1)})) - ${COURT.d.toFixed(1)})); vec3 nn = normalize(vec3(vU.x + (n - .5), .7, -vU.y - (m - .5))); float l = clamp(dot(nn, uSun) * .42 + .34 + (n - .5) * .55, 0., 1.); vec3 c = mix(vec3(.120, .078, .042), vec3(.66, .48, .28), l) + vec3(1.1, .58, .16) * vC.w * exp(-vK * 8.) * smoothstep(.3, .9, h); a *= vC.z * (1. - vK) * smoothstep(0., .06, vK); gl_FragColor = vec4(c * a, a); }` }));
    this.mesh.renderOrder = 4.4; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "many-dust"; parent.add(this.mesh);
  }
  plan(list: readonly Blow[], few: boolean) {
    let n = 0; for (const b of list) { const c = Math.round((b.pair ? 80 : b.great ? 9 : 5) * (few ? .5 : 1)); for (let j = 0; j < c && n < DS; j++, n++) { const h = (k: number) => hash(b.seed * 5.3 + j * 2.7 + k * 1.3), f = 6.283 * (j + h(0)) / c, r = b.size * (.50 + .10 * h(1)), v = (b.pair ? 26 : 7 + 7 * b.power) * (.5 + .7 * h(2));
      this.a.setXYZW(n, b.x + Math.cos(f) * r, .25, b.z + Math.sin(f) * r, (b.f1 + (b.pair ? 4 : 1)) * F + .02 * h(3)); this.b.setXYZW(n, Math.cos(f) * v, .3 + .9 * h(4), Math.sin(f) * v, b.pair ? .8 + .7 * h(5) : .32 + .26 * h(5)); this.c.setXYZW(n, b.size * (b.pair ? .105 : .075) * (.6 + .9 * h(6)), h(7), b.pair ? .46 : .42, .45 * b.power); } }
    for (const x of [this.a, this.b, this.c]) x.needsUpdate = true; this.mesh.geometry.instanceCount = n;
  }
}
