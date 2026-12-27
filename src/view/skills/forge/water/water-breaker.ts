// Source: captures/tu-tien/element-swords/tho-r11-src/water-breaker.ts sha256 e38652be685c @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** Breakers of the water sword, r15 (Claude, 24/12/2026). `Breaker`: a real breaking wave that runs over the court: a long back that rises hollow to a thin crest, a lip thrown forward that falls sooner here, later there, and tears into tongues at
 * its end, a hollow face, a thin sheet of water before its foot. It is built and coloured as the crown is (water-crown.ts), so it is the same water. `Stroke`: the light with which the sword calls: it runs out over the ground and lights the
 * paving itself. World metres, seconds. */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { READ_BACK } from "../low-ink";
import { grain, OVER, type U, WATER } from "./water-sword-body";

/** How high the crest stands along it: waves in a metre, from where (× seed), how fast they run, how much. The same in the shader and here. */
const CREST = [[.27, 20, .9, .20], [.58, -11, -1.7, .11], [1.16, 31, 2.6, .05], [2.10, 7, -3.9, .02]] as const;
export interface Roller {
  /** Middle of the circle its crest is a piece of, radius of the crest (m), bearing of its middle (rad), half its length (m). */ x: number; z: number; r: number; to: number; half: number;
  /** Height (m); 0 it stands … 1 its lip has gone over; 0…1. */ h: number; over: number; tear: number; gain: number; seed: number; /** Height (m) of the sea at its back. */ base: number;
  /** The blade that lights it. */ lamp: THREE.Vector3; light: number; /** Second. */ now: number; /** A low wave: 1 a great breaker … .2 a ripple; its crest keeps in line, its foam is narrow. */ fine?: number; /** It is one of several that run into each other: its ends are torn, not faded, so that they hide nothing behind them. */ joined?: boolean;
}
export class Breaker {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, t: Tone, order: number, name: string, A = 240, B = 72) {
    const g = new THREE.BufferGeometry(), p: number[] = [], ix: number[] = []; for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { p.push(a / A * 2 - 1, b / B, 0); if (a < A && b < B) { const i = b * (A + 1) + a; ix.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } } g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const v4 = () => ({ value: new THREE.Vector4() }); this.u = { ...grain(t), uC: { value: new THREE.Vector2() }, uArc: v4(), uSet: v4(), uLook: v4(), uFine: { value: 1 }, uJoin: { value: 0 }, uLamp: { value: new THREE.Vector3() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uFine; uniform vec2 uC; uniform vec4 uArc, uSet; varying vec3 vW, vN; varying vec4 vK; varying vec2 vQ; // uArc: radius, bearing, half (m), seed · uSet: height, over, sea at its back, now · vK: metres along, metres up its back and over, metres to the end of its lip, 0 back … 1 face · vQ: height 0…1, the sheet before its foot 0…1
      float tall(float U) { return 1. + ${CREST.map(([k, s, v, q]) => `${q.toFixed(2)} * sin(${k.toFixed(2)} * U + ${s.toFixed(1)} * uArc.w + ${v.toFixed(1)} * uSet.w)`).join(" + ").replace(/\+ -/g, "- ")}; }
      vec3 at(float u, float v, out vec4 k, out vec2 q) {
        float U = u * uArc.z, H = uSet.x * pow(max(0., cos(1.5 * u)), .5) * max(.25, tall(U)), ov = clamp(uSet.y + .42 * sin(.41 * U + uArc.w * 17. + 1.3 * uSet.w), 0., 1.), back = 5. + .85 * H, reach = .35 + H * (.20 + .52 * ov), drop = .40 + .95 * ov, x, y, S, tip, side = step(.56, v), sheet = 0., rise;
        if (v < .56) { float b = v / .56; if (b < .66) { float e = b / .66; x = -back * (1. - e); y = uSet.z * (1. - e) + H * pow(e, 2.3); S = back * 1.12 * e; tip = back * 1.12 * (1. - e) + reach * 1.12; rise = pow(e, 2.3); } else { float e = (b - .66) / .34; x = reach * e; y = H * (1. + .34 * e - drop * e * e); S = back * 1.12 + reach * 1.12 * e; tip = reach * 1.12 * (1. - e); rise = y / max(H, .1); } }
        else { float b = (v - .56) / .44; if (b < .32) { float e = 1. - b / .32; x = reach * e - .03 * H * (1. - e); y = H * (1. + .34 * e - drop * e * e) - (.05 + .09 * H) * (1. - .85 * e); tip = reach * 1.12 * (1. - e); rise = y / max(H, .1); } else { float e = (b - .32) / .68; x = -.03 * H - .19 * H * sin(3.1416 * min(1., e * 1.15)) * (1. - .4 * e) + (.8 + .30 * H) * smoothstep(.62, 1., e); y = (.91 * H - .05) * pow(1. - e, 1.5); tip = reach * 1.12 + 1.05 * H * e; sheet = smoothstep(.70, .98, e); rise = y / max(H, .1); } S = back * 1.12 + reach * 1.12 + tip; }
        // The crest does not stand in line, and nothing on it is smooth.
        float n1 = textureLod(uNoise, vec2(U * .040 + uArc.w, .3 + uSet.w * .10), 3.2).r - .5, n2 = textureLod(uNoise, vec2(U * .115 + uArc.w * 3., v * .4 - uSet.w * .35), 2.8).r - .5, n3 = textureLod(uNoise, vec2(U * .30, v * 1.1 - uSet.w * .8), 2.2).r - .5, up = smoothstep(.1, .8, rise); x += (6.5 * n1 + (2.4 * n2 + .8 * n3) * up) * uFine; y += (1.2 * n2 + .5 * n3) * up * min(1., H / 4.);
        float w = uArc.y + U / uArc.x, r = uArc.x + x; k = vec4(U, S, tip, side); q = vec2(clamp(rise, 0., 1.2), sheet); return vec3(uC.x + cos(w) * r, max(.03, y), uC.y + sin(w) * r);
      }
      void main() { vec4 k, k1; vec2 q, q1; float u = position.x, v = position.y; vec3 p = at(u, v, k, q), a1 = at(u + .005, v, k1, q1) - at(u - .005, v, k1, q1), b1 = at(u, min(v < .56 ? .5599 : 1., v + .010), k1, q1) - at(u, max(v < .56 ? 0. : .5601, v - .010), k1, q1); vN = normalize(cross(a1, b1) + 1e-6); vW = p; vK = k; vQ = q; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uFine, uJoin; uniform vec3 uLamp; uniform vec4 uArc, uSet, uLook; varying vec3 vW, vN; varying vec4 vK; varying vec2 vQ; ${WATER()} // uLook: gain, tear, light, –
      void main() {
        vec3 v = normalize(cameraPosition - vW), n = normalize(vN); if (dot(n, v) < 0.) n = -n; float U = vK.x, S = vK.y, tip = vK.z / uFine, face = vK.w, rise = vQ.x, sheet = vQ.y, z = uArc.w, t = uSet.w, R = t * 9.;
        // Streaks up its back and over: the four sizes of the crown, each at its own pace.
        vec2 w0 = texture2D(uNoise, vec2(U * .040 + z, S * .06 - R * .05)).rb - .5; vec3 s1 = texture2D(uNoise, vec2(U * .067 + z + .10 * w0.x, S * .050 - R * .045 + .2)).rgb, s2 = texture2D(uNoise, vec2(U * .16 + .22 * w0.x, S * .062 - R * .055)).rgb, s3 = texture2D(uNoise, vec2(U * .36 + .32 * w0.y + .06 * s2.r, S * .155 - R * .12)).rgb, s4 = texture2D(uNoise, vec2(U * .83 + .4 * w0.x + .08 * s3.r, S * .52 - R * .36), .2).rgb;
        float strand = .36 * s1.r + .32 * s2.r + .20 * s3.r + .12 * s4.r, e1 = texture2D(uNoise, vec2(U * .080 + .3 + z, .21 + t * .12)).r - .5, e2 = texture2D(uNoise, vec2(U * .20 + z, .47 + t * .25)).r - .5, e3 = texture2D(uNoise, vec2(U * .49 + .5, .13 + t * .4)).r - .5, rag = max(0., .55 + 3.0 * e1 + 2.0 * e2 + 1.0 * e3); vec3 g1 = texture2D(uNoise, vec2(U * .155 + z, S * .155 - R * .10)).rgb, g2 = texture2D(uNoise, vec2(U * .43 + .2, S * .43 - R * .24)).rgb, g3 = texture2D(uNoise, vec2(U * 1.05, S * 1.05 - R * .5), .3).rgb; float lump = .44 * g1.r + .34 * g2.r + .22 * g3.r, near = smoothstep(4.6, .9, tip);
        // The lip runs out into tongues: every strand of it ends for itself.
        float al = smoothstep(.0, .11, mix(strand, lump, .82) - .50 + (tip - rag) * .36) * smoothstep(0., .12, strand + .20 - 1.10 * uLook.y) * smoothstep(.2, 6.0, S + 3. * (s1.r - .5)) * mix(smoothstep(1., .80, abs(U) / uArc.z + .30 * (strand - .5)), smoothstep(.90, .87, abs(U) / uArc.z + .75 * (mix(strand, lump, .5) - .5)), uJoin);
        GLINT = 0.; n = bump(vW, n, .50 * s1.r + .30 * s2.r + .14 * s3.r + .05 * s4.r); float fr = pow(1. - clamp(dot(n, v), 0., 1.), 3.), sun = clamp(dot(n, SUN) * .5 + .5, 0., 1.), up = smoothstep(.10, 1., rise);
        float thin = clamp(pow(up, 2.1) * (.45 + 1.2 * s1.g) + .30 * (s2.g - .5), 0., 1.); vec3 c = mix(vec3(.0008, .0065, .021), vec3(.0035, .058, .105), smoothstep(.05, .70, rise + .7 * (s1.g - .5))); c = mix(c, vec3(.018, .29, .345), thin * thin); c *= (.42 + 1.05 * sun) * (.62 + .85 * smoothstep(.36, .62, .6 * s2.r + .4 * s1.r)) * mix(1., .40 + .70 * rise, face);
        vec3 l = uLamp - vW; float q1 = length(l), glow = uLook.z * 90. / (90. + q1 * q1), on = max(0., dot(n, l / q1)); c += glow * (vec3(.012, .22, .28) * (.25 + 1.2 * thin) * (.35 + .9 * on) * (.25 + 1.7 * smoothstep(.42, .66, .6 * s2.r + .4 * s3.r)) + vec3(.55, .92, 1.0) * pow(max(0., dot(reflect(-v, n), l / q1)), 18.) * .45 * up); c += heaven(reflect(-v, n), .5) * (.10 + .90 * fr) * .62;
        // White: the lip, what it leaves on its back in streaks, the edge of the sheet before its foot.
        float lipw = smoothstep(3.4, .3, tip - .7 * rag), left = (1. - face) * exp(-max(0., tip - 2.5) * .20), air = .10 * up + .30 * lipw + .17 * left + .15 * sheet + .30 * uLook.y, grainy = mix(strand, lump, .75 * near), white = smoothstep(.68 - air, .90 - .92 * air, grainy + .20 * (s3.b - .5) * (.4 + lipw) + .14 * (s4.b - .5)), fine = mix(.40 * s2.g + .35 * s3.g + .25 * s4.g, .5 + 1.5 * (lump - .5), near); c = mix(c, mix(vec3(.050, .20, .275), vec3(.98, 1.17, 1.22), clamp(.06 + .68 * sun + .40 * glow * (.3 + on) + 1.5 * (fine - .5), 0., 1.)), white * (.62 + .34 * lipw));
        al *= (1. - sheet * (.62 - .56 * white)) * smoothstep(1.02, .72, sheet + .55 * (strand - .5)); al = min(1., al) * uLook.x * keep(vW); if (al < mix(.02, .22, uJoin)) discard; gl_FragColor = vec4(c * al, al * .985); }` })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = name; parent.add(this.mesh);
  }
  show(o: Roller) { const u = this.u, v = (k: string, x: number, y: number, z: number, w: number) => (u[k]!.value as THREE.Vector4).set(x, y, z, w); (u.uC!.value as THREE.Vector2).set(o.x, o.z); v("uArc", o.r, o.to, o.half, o.seed); v("uSet", o.h, o.over, o.base, o.now); v("uLook", o.gain, o.tear, o.light, 0); u.uFine!.value = o.fine ?? 1; u.uJoin!.value = o.joined ? 1 : 0; (u.uLamp!.value as THREE.Vector3).copy(o.lamp); this.mesh.visible = o.gain > .01; }
  hide() { this.mesh.visible = false; }
  /** How high the crest stands `U` metres from the middle, against its own height. */
  static tall(U: number, now: number, seed: number) { return Math.max(.25, CREST.reduce((s, [k, p, v, q]) => s + q * Math.sin(k * U + p * seed + v * now), 1)); }
}

/** One stroke of light over the ground: the paving, as it is printed, flares up as the front goes by, and glows on a little behind it. */
export class Stroke {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, t: Tone, print: { map: THREE.IUniform; vp: THREE.IUniform }, order: number) {
    this.u = { ...grain(t), uPrint: print.map, uVP: print.vp, uAt: { value: new THREE.Vector2() }, uHow: { value: new THREE.Vector4() }, uSelf: { value: new THREE.Vector3() } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(80, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u, vertexShader: "uniform mat4 uVP; uniform vec3 uSelf; varying vec3 vW; varying vec4 vC; void main() { vec4 w = vec4(position + uSelf, 1.); vW = w.xyz; vC = uVP * vec4(w.x, 0., w.z, 1.); gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: /* glsl */ `
      uniform sampler2D uPrint, uNoise; uniform float uLow; uniform float uTime; uniform vec2 uAt; uniform vec4 uHow; varying vec3 vW; varying vec4 vC; // front (m), strength, what stays, –
      void main() { // A wash of light that runs out over the paving: no outline, no patches; the edges of the slabs catch it.
        vec2 d = vW.xz - uAt; float r = length(d), a = atan(d.y, d.x) / 6.2831853, x = r - uHow.x, ray = .86 + .7 * (textureLod(uNoise, vec2(a * 4., .3), 2.5).r - .5), band = (x > 0. ? exp(-x * x * .16) : exp(x * .17)) * ray * smoothstep(38., 15., r), core = exp(-r * r / 14.) * uHow.z; vec3 pic = max(vec3(0.), texture2D(uPrint, vC.xy / vC.w * .5 + .5).rgb); ${READ_BACK} float l = dot(pic, vec3(.3, .5, .2)), joint = clamp((abs(dFdx(l)) + abs(dFdy(l))) * 26., 0., 1.);
        gl_FragColor = vec4(mix(vec3(.26, .80, 1.10), vec3(.95, 1.12, 1.16), band * band * .7) * ((pic * 3.2 + .020) * (band * uHow.y + core) + joint * band * uHow.y * .16), 1.); }` })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "ws-stroke"; parent.add(this.mesh);
  }
  show(mid: THREE.Vector3, at: THREE.Vector3, front: number, strength: number, core: number) { (this.u.uSelf!.value as THREE.Vector3).set(mid.x, .03, mid.z); (this.u.uAt!.value as THREE.Vector2).set(at.x, at.z); (this.u.uHow!.value as THREE.Vector4).set(front, strength, core, 0); this.mesh.visible = strength + core > .01; }
  hide() { this.mesh.visible = false; }
}
