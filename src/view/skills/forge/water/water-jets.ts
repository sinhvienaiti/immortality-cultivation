// Source: captures/tu-tien/element-gather/water-r19-src/water-jets.ts sha256 8c1fc0a1c35c @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** What flies off the water sword, r9 "one plunge" (Claude, 24/12/2026), in the heavy water of water-sword-body.ts: `Jets`, long soft jets and falling masses that stretch in flight, neck and part into
 * drops and spray. World metres, seconds. */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { hash } from "../light-skill-kit";
import { grain, OVER, type U, WATER } from "./water-sword-body";

/** Every mass is a bundle of three jets that part from one another. Written once at the cast, flown by the shader. */
export class Jets {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly a: THREE.InstancedBufferAttribute[]; private n = 0; private from = 99; private till = -1; /** The gold light below: place, power. */ readonly pit = { value: new THREE.Vector4() }; /** Jets thrown before x are gone between x and y (s). */ readonly gone = { value: new THREE.Vector2(98, 99) };
  constructor(parent: THREE.Object3D, t: Tone, order: number, readonly cap = 1100) {
    const A = 34, B = 4, g = new THREE.InstancedBufferGeometry(), p: number[] = [], ix: number[] = []; for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { p.push(a / A, b / B * 2 - 1, 0); if (a < A && b < B) { const i = b * (A + 1) + a; ix.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } } g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    this.a = ["iP", "iV", "iS"].map(k => { const q = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute(k, q); return q; }); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...grain(t), uPit: this.pit, uGone: this.gone }, vertexShader: /* glsl */ `
      attribute vec4 iP, iV, iS; uniform float uTime; uniform vec2 uGone; uniform sampler2D uNoise; varying float vGone; varying vec3 vW, vE, vO; varying vec4 vK; varying float vL, vF, vG, vT, vFall; // iP: from, second · iV: speed, thickness · iS: seed, how long (s), gravity, foam
      vec3 way(float s) { s = max(s, 0.); return iP.xyz + iV.xyz * s - vec3(0., .5 * iS.z * s * s, 0.); }
      void main() {
        float s = uTime - iP.w, x = position.x; if (s <= 0. || s > 4.2 || way(s - iS.y).y < -.4 && s > .3) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vGone = 1. - step(iP.w, uGone.x) * smoothstep(uGone.x, uGone.y, uTime);
        float back = s - iS.y * x, len = length(iV.xyz) * iS.y; vec3 c = way(back), t = normalize(iV.xyz - vec3(0., iS.z * max(back, 0.), 0.) + 1e-4), e = normalize(cross(t, normalize(cameraPosition - c))), o = cross(e, t); vL = x * len; vF = iS.w; vT = clamp(iV.w * (1. + .5 * s), .16, 2.4); vG = clamp(iS.z / 30., .4, 1.4);
        float sway = textureLod(uNoise, vec2(vL * .07 + iS.x * 3.1, .4 + s * .12), 3.).r - .5, thick = iV.w * smoothstep(0., .05, x + .012) * pow(max(0., 1. - x), .42) * (1. + mix(.22, .60, smoothstep(17., 28., iS.z)) * s) * smoothstep(0., .05, s); c += e * sway * (.25 + 1.6 * s) * (.3 + x);
        vW = c + e * position.y * thick; vE = e; vO = o; vK = vec4(x, position.y, s, iS.x); vFall = clamp((iS.z * back - iV.y) / 11., 0., 1.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime; uniform vec4 uPit; varying float vGone; varying vec3 vW, vE, vO; varying vec4 vK; varying float vL, vF, vG, vT, vFall; ${WATER()}
      void main() {
        if (vW.y < .03) discard; float x = vK.x, w = vK.y, s = vK.z * vG, z = vK.w, l = vL, d = abs(w); vec3 v = normalize(cameraPosition - vW), n = normalize(vE * w + vO * sqrt(max(0., 1. - w * w)) * sign(dot(vO, v) + 1e-4));
        // It necks where it is thin, parts, and goes on as drops; the tail goes first. Its rim is never clean.
        float b1 = texture2D(uNoise, vec2(l * .085 + z, z * 3.1 + .02 * s)).r, b2 = texture2D(uNoise, vec2(l * .27 + z * 5., z * 1.7)).r, e1 = texture2D(uNoise, vec2(l * .55 + z, w * .30 + z * 2.)).r, e2 = texture2D(uNoise, vec2(l * 1.5 - z, w * .75 + z * 7.)).r, old = clamp(smoothstep(.30, 1.45, s) + .34 * x * smoothstep(.05, .5, s) + 3.6 * max(0., vF - .32) * smoothstep(.04, .34, s) + .75 * vFall, 0., 1.);
        float full = .62 + 1.1 * (b1 - .5), drop = (.45 * b1 + .55 * b2 - .34 - .11 * old) * 6.0, hw = clamp(mix(full, drop, smoothstep(.15, .85, old)), 0., 1.05), rim = d + .62 * (e1 - .5) + .42 * (e2 - .5) * (.5 + old), fine = texture2D(uNoise, vec2(l * 2.1 + z, w * 1.35 + z)).b, body = smoothstep(hw * (1. + .30 * old), hw * (.45 - .40 * old), rim + .55 * old * (fine - .5)) * smoothstep(.02 + .24 * old, .10 + .34 * old, hw), drops = smoothstep(.64, .74, fine * .62 + e2 * .38), haze = .30 * smoothstep(.20, .75, e2 + .25 - d * .8), mist = (drops * .85 + haze) * smoothstep(1., .45, d) * smoothstep(-.25, .25, hw - .1 + .3 * e1) * (.20 + .80 * old), al = max(body, mist); if (al < .03) discard;
        vec3 s1 = texture2D(uNoise, vec2(w * vT * .16 + z, l * .07 + z * 2. - s * .3)).rgb, s2 = texture2D(uNoise, vec2(w * vT * .38 + z * 3., l * .20 - s * .7)).rgb, s3 = texture2D(uNoise, vec2(w * vT * .95 + z, l * .55 + z - s * 1.2), .5).rgb;
        vec4 k = water(s1, s2, s3, .20 + .55 * d, -.26 + .30 * old, .55, vW, n, v), f = lather(vec2(w * vT * .46 + z, l * .20 - s * .30), (.22 + vF + .30 * old + .30 * d) * (.62 + 1.4 * (s1.r - .3))); vec3 c = mix(mix(k.rgb, vec3(.10, .42, .53) * (.35 + 1.3 * s1.r), mix(.20, .62, smoothstep(1.0, .35, vT))), f.rgb, max(f.a, mist * step(body, mist)) * .88);
        // The light of the pit goes up through them.
        vec3 q = vW - uPit.xyz; c += vec3(.55, 1.45, 1.75) * uPit.w * exp(-dot(q, q) / 38.) * (.22 + .9 * s2.g * (1. - d * .5)); al *= keep(vW) * vGone * smoothstep(0., .12, x + .1) * smoothstep(1., .80, x) * smoothstep(4.1, 3.2, s) * .95 * smoothstep(-.05, .75, vW.y - .9 * (e2 - .35)); gl_FragColor = vec4(c * al, al * .97); }` })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "ws-jets"; parent.add(this.mesh);
  }
  clear() { this.n = 0; this.from = 99; this.till = -1; this.mesh.visible = false; }
  /** One mass: from here, at this second, at this speed; `wide` how thick a lump it would be, `long` seconds from head to tail. */
  add(at: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, wide: number, seed: number, long = .16, g = 26, foam = 0, strands = 3) {
    for (let k = 0; k < strands && this.n < this.cap; k++) { const i = this.n++, h = (o: number) => hash(seed * 91.7 + k * 7.3 + o) - .5, sp = .13 + .05 * k; this.a[0]!.setXYZW(i, x + .5 * h(1) * wide, y, z + .5 * h(2) * wide, at + .05 * k * (.5 + h(3))); this.a[1]!.setXYZW(i, vx * (1 + sp * h(4)) + 1.3 * h(5), vy * (1 + 2 * sp * h(6)), vz * (1 + sp * h(7)) + 1.3 * h(8), wide * (k ? .42 + .28 * (h(9) + .5) : .74)); this.a[2]!.setXYZW(i, (seed + .31 * k) % 1, long * (1.45 + .5 * h(10)), g, Math.min(.45, foam)); this.from = Math.min(this.from, at); this.till = Math.max(this.till, at + 4.2); }
  }
  flush() { for (const q of this.a) q.needsUpdate = true; this.mesh.geometry.instanceCount = this.n; }
  show(t: number) { this.mesh.visible = this.n > 0 && t >= this.from && t < this.till; }
  hide() { this.mesh.visible = false; }
}
