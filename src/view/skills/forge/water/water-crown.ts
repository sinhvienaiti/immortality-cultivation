// Source: captures/tu-tien/element-gather/water-r19-src/water-crown.ts sha256 651eb799371a @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** The one crown of the water sword, r14 (Claude, 24/12/2026): the sea thrown up round the blow. A thick wall: dark and dense at its foot, thinner and lit through toward the top, drawn up in streaks along the throw. It has no cut
 * edge: every strand of it ends for itself, so its lip is a fringe of tongues and fingers, and what flies on from there are the drops (cast in water-sword.ts from `lip`). Its heights change all the time. When the throw is spent the
 * walls topple inward, each at its own second, one after another round the ring. One mesh from the first to the last. World metres, seconds; `now` seconds after the blow. */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { grain, OVER, type U, WATER } from "./water-sword-body";

/** The heights round the ring: (waves in a turn, from where, how fast they run, how much). The same in the shader and here. */
const WAVES = [[2, 1.1, .8, .20], [3, -.7, -1.1, .21], [5, 2.4, 1.7, .18], [8, .3, -2.4, .13], [13, 4.1, 3.4, .05]] as const, TAU = Math.PI * 2;
const heights = (w: number, now: number) => WAVES.reduce((s, [n, p, v, k]) => s + k * Math.sin(n * w + p + v * now), 0);
/** 0…1: when the wall at this bearing begins to topple, after the first. */
const order = (w: number) => Math.min(1, Math.max(0, .5 + .42 * Math.sin(w + 2.3) + .16 * Math.sin(2 * w + .6) + .09 * Math.sin(5 * w + 1)));
export interface CrownLook {
  now: number; /** Radius of its foot, height, thickness of its foot (m), how far it leans out (rad). */ foot: number; high: number; thick: number; lean: number;
  /** Second the first wall begins to fall, seconds until the last begins, seconds a wall takes. */ fall: number; spread: number; takes: number;
  /** How far the water has run up along it (m); 0…1; light of the blade inside. */ run: number; tear: number; foam: number; light: number; gain: number; /** 0…1: its throw is spent, the lip draws out into fingers. */ late: number; /** How far water has run down inside (m). */ down: number; /** It topples outward and breaks forward like a wave. */ out?: boolean;
}
const tilt = (o: CrownLook, w: number) => { const x = Math.min(1, Math.max(0, (o.now - o.fall - o.spread * order(w)) / o.takes)); return x ** 1.7; };
const height = (o: CrownLook, w: number) => o.high * (.86 - .34 * Math.sin(w)) * Math.max(.3, 1 + heights(w, o.now));
/** Where a wall is at `h` (0 foot … 1 lip): radius, height (m). */
const along = (o: CrownLook, w: number, h: number) => { const H = height(o, w), q = tilt(o, w), a = o.lean * .35 * (1 - q) + (o.out ? .46 : -.85) * q, b0 = o.lean * .95 * (1 - q) + (o.out ? 1.80 : -1.35) * q, b = Math.abs(b0) < .02 ? .02 : b0; return { r: Math.max(.05, o.foot + H * (Math.cos(a) - Math.cos(a + b * h)) / b), y: Math.max(.1, H * (Math.sin(a + b * h) - Math.sin(a)) / b) }; };

export class Crown {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, t: Tone, orderIn: number, A = 420, B = 96) {
    const g = new THREE.BufferGeometry(), p: number[] = [], ix: number[] = []; for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { p.push(a / A, b / B, 0); if (a < A && b < B) { const i = b * (A + 1) + a; ix.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } } g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const v4 = () => ({ value: new THREE.Vector4() }); this.u = { ...grain(t), uAt: { value: new THREE.Vector3() }, uWall: v4(), uFall: v4(), uLook: v4(), uMore: v4(), uSea: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: /* glsl */ `
      uniform sampler2D uNoise; uniform vec3 uAt; uniform vec4 uWall, uFall, uLook, uMore; varying vec3 vW, vN; varying vec4 vK; varying float vQ; // uWall: foot, height, thickness, lean · uFall: first, spread, takes, now · uLook: run, tear, foam, light · vK: a, h, inside 0…1, height here (m); vQ: how far it has toppled
      float heights(float w) { return ${WAVES.map(([n, q, v, k]) => `${k.toFixed(3)} * sin(${n.toFixed(1)} * w + ${q.toFixed(2)} + ${v.toFixed(2)} * uFall.w)`).join(" + ").replace(/\+ -/g, "- ")}; }
      float later(float w) { return clamp(.5 + .42 * sin(w + 2.3) + .16 * sin(2. * w + .6) + .09 * sin(5. * w + 1.), 0., 1.); }
      vec3 at(float a, float v, out float hh, out float inside, out float H, out float q) {
        float w = a * 6.2831853, rim = 1. + .357 * (textureLod(uNoise, vec2(a * 2. + .37, .568), 3.5).r - .5) + .10 * (textureLod(uNoise, vec2(a * 9. + .1, .33 + uFall.w * .16), 2.6).r - .5) + .055 * (textureLod(uNoise, vec2(a * 29. + .7, .81 + uFall.w * .30), 2.).r - .5); inside = step(.56, v); hh = v < .56 ? v / .56 : 1. - (v - .56) / .44; H = uWall.y * (.86 - .34 * sin(w)) * max(.3, 1. + heights(w)); q = pow(clamp((uFall.w - uFall.x - uFall.y * later(w)) / uFall.z, 0., 1.), 1.7);
        // A wall is a bent strip: it leans out more and more toward its lip; as it topples its top goes ahead.
        float h = hh, al = uWall.w * .35 * (1. - q) + mix(-.85, .46, uMore.w) * q, be = uWall.w * .95 * (1. - q) + mix(-1.35, 1.80, uMore.w) * q; be = abs(be) < .02 ? .02 : be; float ph = al + be * h, r = H * (cos(al) - cos(ph)) / be, y = H * (sin(ph) - sin(al)) / be;
        // Thick below, a skin above; folds along the throw, never the same.
        float t1 = uFall.w, limp = uMore.y, f1 = textureLod(uNoise, vec2(a * 7. + .2, h * .30 - t1 * .22), 3.1).r - .5, f2 = textureLod(uNoise, vec2(a * 17. + .6, h * .55 - t1 * .45), 3.2).r - .5, f3 = textureLod(uNoise, vec2(a * 41. + .4, h * .9 - t1 * .8), 2.6).r - .5, th = uWall.z * pow(1. - h, 1.5) + .34 * (1. - .75 * h) + smoothstep(.02, .55, q) * 1.5 * smoothstep(1., .55, h), side = inside > .5 ? -1. : 1.; vec2 o = vec2(cos(ph), -sin(ph)); float off = side * th * .5 + (3.0 * f1 + 1.7 * f2 + .8 * f3) * (1. + .55 * limp * h) * smoothstep(0., .45, h) * (.55 + .45 * h);
        r = uWall.x * rim + r + o.x * off + (side > 0. ? 4.6 * exp(-h * 8.) + 1.6 * exp(-h * 3.) : 0.); y = y + o.y * off; r = max(.04, r); return vec3(cos(w) * r, max(y, side > 0. ? .25 : .03), sin(w) * r);
      }
      void main() { float a = position.x, v = position.y, h, i, H, q, d1, d2, d3, d4; vec3 p = at(a, v, h, i, H, q), e1 = at(a + .0022, v, d1, d2, d3, d4) - at(a - .0022, v, d1, d2, d3, d4), e2 = at(a, min(v < .56 ? .5599 : 1., v + .010), d1, d2, d3, d4) - at(a, max(v < .56 ? 0. : .5601, v - .010), d1, d2, d3, d4); vN = normalize(cross(e1, e2) + 1e-6); vW = uAt + p; vK = vec4(a, h, i, H); vQ = q; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uSea; uniform vec3 uAt; uniform vec4 uWall, uFall, uLook, uMore; varying vec3 vW, vN; varying vec4 vK; varying float vQ; ${WATER()} // uMore: gain, how spent it is, how far water has run down inside, –
      void main() {
        vec3 v = normalize(cameraPosition - vW), n = normalize(vN); float faced = dot(n, v); if (faced < 0.) { n = -n; faced = -faced; } float a = vK.x, h = vK.y, S = h * vK.w, t = uFall.w, limp = uMore.y, R = uLook.x - vK.z * uMore.z;
        // Streaks along the throw: four sizes, each at its own pace, broken lengthwise so that none runs from foot to lip.
        vec2 w0 = texture2D(uNoise, vec2(a * 3., S * .06 - R * .05)).rb - .5; vec3 s1 = texture2D(uNoise, vec2(a * 5. + .10 * w0.x, S * .050 - R * .045 + .2)).rgb, s2 = texture2D(uNoise, vec2(a * 12. + .22 * w0.x, S * .062 - R * .055)).rgb, s3 = texture2D(uNoise, vec2(a * 27. + .32 * w0.y + .06 * s2.r, S * .155 - R * .12)).rgb, s4 = texture2D(uNoise, vec2(a * 62. + .4 * w0.x + .08 * s3.r, S * .52 - R * .36), .2).rgb;
        float strand = .36 * s1.r + .32 * s2.r + .20 * s3.r + .12 * s4.r, e1 = texture2D(uNoise, vec2(a * 6. + .3, .21 + t * .10)).r - .5, e2 = texture2D(uNoise, vec2(a * 15. + .1, .47 + t * .20)).r - .5, e3 = texture2D(uNoise, vec2(a * 37. + .5, .13 + t * .35)).r - .5, fell = smoothstep(.02, .42, vQ), ends = mix(.80 + .66 * e1 + .46 * e2 + .22 * e3 + limp * (.03 + .55 * e1 + .75 * e2 + .16 * e3), .92 + .40 * e1 + .24 * e2 + .16 * e3, .7 * fell), k = h / ends, up = smoothstep(.12, 1., k);
        // As it topples the throw is spent: what were strands is a heavy lumpy mass of water and foam.
        float lump = .44 * texture2D(uNoise, vec2(a * 10. + .3, S * .155 - R * .06)).r + .34 * texture2D(uNoise, vec2(a * 27., S * .43 - R * .14)).r + .22 * texture2D(uNoise, vec2(a * 66., S * 1.05 - R * .3), .3).r; strand = mix(strand, lump, .85 * max(fell, .55 * limp * smoothstep(.45, 1., h)));
        // The lip: every strand ends for itself, the thin ones first; holes open under it.
        float al = smoothstep(.0, .12, strand - .50 + (1.02 - k) * 1.15 - uLook.y + .70 * smoothstep(.0, .22, vQ) * smoothstep(1.06, .78, k) - .16 * smoothstep(.55, 1., k) * smoothstep(.45, .30, s2.b)); al *= smoothstep(uSea - .4, uSea + 1.5, vW.y + 1.4 * (s1.b - .5) + 30. * vK.z);
        GLINT = 0.; n = bump(vW, n, (.50 * s1.r + .30 * s2.r + .14 * s3.r + .05 * s4.r) * 1.0); float fr = pow(1. - clamp(dot(n, v), 0., 1.), 3.), sun = clamp(dot(n, SUN) * .5 + .5, 0., 1.);
        // Depth of water: ink at the foot, blue, then green-blue light where it is thin.
        float thin = clamp(pow(up, 2.1) * (.45 + 1.2 * s1.g) + .30 * (s2.g - .5), 0., 1.); vec3 c = mix(vec3(.0008, .0065, .021), vec3(.0035, .058, .105), smoothstep(.05, .70, k + .7 * (s1.g - .5))); c = mix(c, vec3(.018, .29, .345), thin * thin); c *= (.42 + 1.05 * sun) * (.62 + .85 * smoothstep(.36, .62, .6 * s2.r + .4 * s1.r));
        // The blade burns in the middle: its light falls on the inner side and comes through the thin of the outer.
        vec3 l = uAt + vec3(0., 2.6, 0.) - vW; float q1 = length(l), glow = uLook.w * 60. / (60. + q1 * q1), on = max(0., dot(n, l / q1)); c += glow * (vec3(.012, .22, .28) * (.25 + 1.2 * thin) * (.35 + .9 * on) * (.25 + 1.7 * smoothstep(.42, .66, .6 * s2.r + .4 * s3.r)) + vec3(.55, .92, 1.0) * pow(max(0., dot(reflect(-v, n), l / q1)), 18.) * .45 * smoothstep(.15, .5, k));
        c += heaven(reflect(-v, n), .5) * (.10 + .90 * fr) * .62;
        // White: air torn into the water, in streaks that grow toward the lip and all through it as it comes down.
        float lipw = smoothstep(.62 - .22 * smoothstep(.05, .6, vQ), 1.02, k), air = .10 * up + .30 * exp(-h * 34.) * vK.z + .30 * lipw + .09 * smoothstep(.12, .85, vQ) + .06 * uLook.z + .04 * limp * vK.z * smoothstep(.95, .25, h), white = smoothstep(.68 - air, .90 - .92 * air, strand + .20 * (s3.b - .5) * (.4 + lipw) + .14 * (s4.b - .5)), fine = .40 * s2.g + .35 * s3.g + .25 * s4.g; vec3 foam = mix(vec3(.050, .20, .275), vec3(1.10, 1.30, 1.35), clamp(.16 + .74 * sun + .55 * glow * (.4 + on) + 1.1 * (fine - .5), 0., 1.)); c = mix(c, foam, white * (.62 + .34 * lipw));
        al *= 1. - smoothstep(.84, 1., vQ + .16 * (strand - .5)); al *= 1. - smoothstep(.50, .84, vQ + .5 * (lump - .5)) * smoothstep(.62, .20, h + .5 * (lump - .5)); al *= mix(1., smoothstep(-.012, .030, h + .07 * (strand - .52)), vK.z); al *= mix(1., smoothstep(.15, 2.3, length(vW.xz - uAt.xz) + 1.6 * (strand - .5)), smoothstep(.04, .25, vQ)); al = min(1., al) * uMore.x * keep(vW) * mix(1., smoothstep(.0, .30, faced + 1.1 * (strand - .42)), smoothstep(.35, .8, k)); if (al < .015) discard; gl_FragColor = vec4(c * al, al * .985); }` })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = orderIn; this.mesh.name = "ws-crown"; parent.add(this.mesh);
  }
  show(at: THREE.Vector3, sea: number, o: CrownLook) { const u = this.u, v = (k: string, x: number, y: number, z: number, w: number) => (u[k]!.value as THREE.Vector4).set(x, y, z, w); (u.uAt!.value as THREE.Vector3).set(at.x, 0, at.z); u.uSea!.value = sea; v("uWall", o.foot, o.high, o.thick, o.lean); v("uFall", o.fall, o.spread, o.takes, o.now); v("uLook", o.run, o.tear, o.foam, o.light); v("uMore", o.gain, o.late, o.down, o.out ? 1 : 0); this.mesh.visible = o.gain > .01 && o.foot > .05; }
  hide() { this.mesh.visible = false; }
  /** A place on it: bearing (rad), 0 foot … 1 lip; and how fast that place moves (m/s). */
  static lip(o: CrownLook, w: number, h: number) { const p = along(o, w, h), q = along({ ...o, now: o.now + .02 }, w, h); return { ...p, vr: (q.r - p.r) / .02, vy: (q.y - p.y) / .02 }; }
  /** Second at which the wall at this bearing strikes the ground. */
  static strikes(o: CrownLook, w: number) { return o.fall + o.spread * order(w) + o.takes * .93; }
}
