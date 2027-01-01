import { finish } from "../finish";
// Source: captures/tu-tien/element-gather/water-r19-src/water-runout.ts sha256 315e9f29be24 @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** What runs out over the court behind the great ring, water sword r19 (Claude, 24/12/2026; docs/work/tasks/kiem-thuy-r19.md). `Sheet`: the thick water of the fallen wall, still on its way out over the broken slabs: it streams, foams where it crosses a crack,
 * lies round what stands higher, thins, tears off the foot of the sword first, and at last only runs in the cracks. `Bore`: a wave with a body: a long dark back, a round front that stands up from the stone, foam that breaks forward over it in places, never a
 * line all round. Matter and colours are those of the breakers (water-breaker.ts). Everything on them moves outward. World metres, seconds. */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { FROTH, frothGrain, ROUND, STREAMS } from "./water-froth";
import { grain, OVER, type U, WATER } from "./water-sword-body";

/** Metres the crack map covers, its pixels. */
const SPAN = 32, PIXELS = 384;
/** r: metres to the nearest crack / 1.5 · g: inside the broken court. */
export function crackMap(cells: readonly (readonly THREE.Vector2[])[]): THREE.DataTexture { return finish(crackSteps(cells)); }
export function* crackSteps(cells: readonly (readonly THREE.Vector2[])[]) {
  const M = SPAN / PIXELS, d = new Float32Array(PIXELS * PIXELS).fill(1.5), within = new Uint8Array(PIXELS * PIXELS), px = (v: number) => (v + SPAN / 2) / M;
  for (const cell of cells) {
    yield;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; cell.forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }); for (let y = Math.max(0, Math.floor(px(y0 - 1.5))); y <= Math.min(PIXELS - 1, Math.ceil(px(y1 + 1.5))); y++) for (let x = Math.max(0, Math.floor(px(x0 - 1.5))); x <= Math.min(PIXELS - 1, Math.ceil(px(x1 + 1.5))); x++) {
    const X = (x + .5) * M - SPAN / 2, Y = (y + .5) * M - SPAN / 2, o = y * PIXELS + x; let near = 1.5, inn = true, s0 = 0; cell.forEach((a, i) => { const b = cell[(i + 1) % cell.length]!, dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((X - a.x) * dx + (Y - a.y) * dy) / (dx * dx + dy * dy + 1e-9))), c = dx * (Y - a.y) - dy * (X - a.x); near = Math.min(near, Math.hypot(X - a.x - dx * t, Y - a.y - dy * t)); if (s0 === 0) s0 = Math.sign(c); else if (c * s0 < 0) inn = false; }); d[o] = Math.min(d[o]!, near); if (inn) within[o] = 255; } }
  const out = new Uint8Array(PIXELS * PIXELS * 4); for (let i = 0; i < d.length; i++) { out[i * 4] = Math.min(255, d[i]! / 1.5 * 255); out[i * 4 + 1] = within[i]!; out[i * 4 + 3] = 255; } const t = new THREE.DataTexture(out, PIXELS, PIXELS, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const N3 = "vec3 N3(vec2 p, float l) { return textureLod(uNoise, p, l).rgb; }";
/** The water itself: ink where it is deep, blue-green where the light of the sword comes through; it carries the sky. */
const MATTER = /* glsl */ `
vec3 matter(vec3 P, vec3 n, vec3 v, float thin, float strand, float up, vec3 lamp, float power) {
  float fr = pow(1. - clamp(dot(n, v), 0., 1.), 3.), sun = clamp(dot(n, SUN) * .5 + .5, 0., 1.); vec3 c = mix(vec3(.0008, .0065, .021), vec3(.0035, .058, .105), smoothstep(.05, .75, up + .6 * (strand - .5))); c = mix(c, vec3(.018, .29, .345), thin * thin); c *= (.42 + 1.05 * sun) * (.62 + .85 * smoothstep(.36, .62, strand));
  vec3 l = lamp - P; float q = length(l), glow = power * 90. / (90. + q * q), on = max(0., dot(n, l / q)); c += glow * (vec3(.012, .22, .28) * (.25 + 1.2 * thin) * (.35 + .9 * on) * (.35 + 1.5 * smoothstep(.42, .66, strand)) + vec3(.55, .92, 1.0) * pow(max(0., dot(reflect(-v, n), l / q)), 18.) * .55); return c + heaven(reflect(-v, n), .5) * (.10 + .90 * fr) * .62; }`;

const polar = (A: number, B: number, /** The rows from 0 to 1. */ one = B) => { const g = new THREE.BufferGeometry(), p: number[] = [], ix: number[] = []; for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { p.push(a / A, b / one, 0); if (a < A && b < B) { const i = b * (A + 1) + a; ix.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } } g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; };
const v4 = () => ({ value: new THREE.Vector4() });

export class Sheet {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private readonly u: U;
  constructor(parent: THREE.Object3D, t: Tone, cells: readonly (readonly THREE.Vector2[])[] | THREE.DataTexture, order: number) {
    this.u = { ...grain(t), uFroth: { value: frothGrain() }, uMap: { value: cells instanceof THREE.DataTexture ? cells : crackMap(cells) }, uAt: { value: new THREE.Vector3() }, uHow: v4(), uRun: v4() };
    this.mesh = new THREE.Mesh(polar(288, 180, 90), new THREE.ShaderMaterial({ ...OVER, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime; uniform vec3 uAt; uniform vec4 uHow; varying vec3 vW, vN; varying vec4 vK; // torn off the sword as far as (m), under the great ring from (m), thickness (m), all · metres from the torn edge, thickness here, turn, radius
      ${N3}
      float high(float a, float r, out float e, out float lead) {
        float n1 = N3(vec2(a * 2. + .3, .31), 3.).r - .5, n2 = N3(vec2(a * 7. + .1, .63 + uTime * .10), 2.5).r - .5; e = r - uHow.x * (1. + .55 * n1) - 3.4 * n2 * smoothstep(2., 8., uHow.x);
        float w = a * 6.2831853; vec2 P = vec2(cos(w), sin(w)) * r; float ph1 = fract(uTime * .9), k = abs(2. * ph1 - 1.); vec2 go = normalize(P + 1e-4) * 13.; float lump = mix(N3((P - go * (ph1 - .5)) * .085, 2.).r, N3((P - go * (fract(ph1 + .5) - .5)) * .085 + .4, 2.).r, k), roll = .5 + .5 * sin(r * 1.15 - uTime * 15. + 9. * n1 + 6. * (lump - .5));
        lead = uHow.y - r - (2.6 * n2 + 9. * n1) * smoothstep(1., 14., r); float lip = .85 * smoothstep(-.4, 1.1, lead) * exp(-max(0., lead - 1.1) * .55) * (.45 + 1.3 * lump) * smoothstep(34., 24., uHow.y);
        return uHow.z * (1. - exp(-max(0., e) / 2.4)) * smoothstep(-.6, 3.0, lead) * (lip + max(.12, .30 + 1.5 * (lump - .28) + .42 * roll * lump)); }
      void main() { float a = position.x, r = 1.2 + 30. * pow(position.y, 1.2), e, x, d, y; float h = high(a, r, e, d), ha = high(a + .0035, r, x, y) - high(a - .0035, r, x, y), hr = high(a, r + .3, x, y) - high(a, r - .3, x, y), w = a * 6.2831853; vec3 out1 = vec3(cos(w), 0., sin(w)), side = vec3(-out1.z, 0., out1.x); vN = normalize(vec3(0., 1., 0.) - out1 * hr / .6 - side * ha / (.044 * r)); vW = uAt + out1 * r + vec3(0., .07 + h, 0.); vK = vec4(e, h, d, r); vec4 q9 = viewMatrix * vec4(vW, 1.); gl_Position = projectionMatrix * q9; q9.z += .40; vec4 f9 = projectionMatrix * q9; gl_Position.z = f9.z / f9.w * gl_Position.w; }`, fragmentShader: /* glsl */ `
      uniform sampler2D uNoise, uMap; uniform float uTime; uniform vec3 uAt; uniform vec4 uHow, uRun; varying vec3 vW, vN; varying vec4 vK; ${WATER()} ${FROTH} ${N3} ${MATTER} ${ROUND} ${STREAMS} // what still runs in the cracks 0…1, light, –, –
      void main() {
        vec2 P = vW.xz - uAt.xz; float e = vK.x, h = vK.y, lead = vK.z, r = vK.w, a = atan(P.y, P.x) * .15915494 + 1.; vec2 dir = normalize(P + 1e-4), sway = N3(P * .11, 1.).rg - .5, m = textureLod(uMap, (P + 1.5 * sway) / ${SPAN.toFixed(1)} + .5, 0.).rg; float crack = mix(1.5, m.r * 1.5, step(.5, m.g) * smoothstep(14.6, 9.5, r + 9. * sway.x));
        // It carries its grain with it, outward; where one has run its way the next has taken over.
        float ph1 = fract(uTime * .9), ph2 = fract(ph1 + .5), k = abs(2. * ph1 - 1.); vec2 P1 = P - dir * 13. * (ph1 - .5), P2 = P - dir * 13. * (ph2 - .5) + 7.3; vec3 mid = mix(N3(P1 * .25, 0.), N3(P2 * .25, 0.), k);
        vec3 s1 = N3(vec2(a * 5. + .10 * mid.r, r * .042 - uTime * .55), Lo(5., r)), s2 = N3(vec2(a * 14. + .16 * mid.g, r * .072 - uTime * .95), Lo(14., r)); float strand = .46 * s1.g + .34 * s2.g + .20 * mid.b, body = smoothstep(.02, .13, h + .10 * (strand - .5)) * smoothstep(-.4, 2.2, lead + 1.6 * (strand - .5));
        vec3 v = normalize(cameraPosition - vW); GLINT = 0.; vec3 n = bump(vW, normalize(vN), .16 * mid.r + (.10 * s2.r + .10 * s1.r) * smoothstep(1., 11., r)); vec3 lamp = uAt + vec3(0., 3.2, 0.);
        float thin = clamp(.62 - 1.05 * h + .8 * (s1.r - .5), 0., 1.); vec3 c = matter(vW, n, v, thin, strand, clamp(h * 1.6, 0., 1.), lamp, uRun.y);
        // Foam: in long streaks the way it runs, standing where it crosses a crack, thick where it tears off.
        float ray = .52 * s1.g + .48 * s2.g, over = smoothstep(.42, .06, crack) * smoothstep(.05, .20, h), D = body * (.98 * smoothstep(.50, .68, ray) * (.45 + 1.05 * mid.g) + 1.05 * smoothstep(4.2, .8, lead) * smoothstep(-.3, 1.2, lead) * smoothstep(34., 24., uHow.y) * smoothstep(.40, .62, N3(vec2(a * 5. + .3, .77 - uTime * .2), 2.).g) * (.20 + 1.0 * mid.g) + .50 * over * (.35 + 1.1 * mid.g) + .34 * smoothstep(2.4, .1, e) * smoothstep(.38, .62, strand + .15) - .10); c *= mix(.58, 1.22, smoothstep(.08, .50, h)) * (.72 + .85 * smoothstep(.40, .62, ray)); vec4 f1 = froth(P1, D), f2 = froth(P2, D), f = mix(f1, f2, k); float near = uRun.y * 90. / (90. + dot(P, P));
        c = mix(c, f.rgb * (.40 + .55 * near), f.a * body); float al = body * mix(.62, .94, max(smoothstep(.08, .42, h), f.a));
        // Behind the edge where it tore it still runs in ribbons over the stone, clear, a glint along each.
        vec3 run = streams(P, uTime) * smoothstep(1.8, 4.5, r) * smoothstep(uHow.y + 1., uHow.y - 7., r) * uRun.x * (1. - body); c = mix(c, vec3(.004, .054, .076) * (.45 + near) + heaven(reflect(-v, n), .5) * .3, run.x) + vec3(.13, .43, .52) * run.y * (.17 + .62 * near) + vec3(.55, .86, .95) * run.z * (.12 + .34 * near); al = max(al, run.x * .70);
        // What is left lies in the cracks and hurries out along them: dark water, on it running heaps of white.
        float way = smoothstep(.42, .14, crack) * smoothstep(2.0, 4.5, r) * smoothstep(uHow.y + 7., uHow.y + 1., r), pack = smoothstep(.47, .66, mix(N3(P1 * .17 + .2, 0.).g, N3(P2 * .17 + .2, 0.).g, k)), left = uRun.x * way * (1. - body); c = mix(c, mix(vec3(.004, .050, .075) * (.4 + near), vec3(.26, .60, .70) * (.20 + .60 * near), pack * .60), clamp(left, 0., 1.)); al = max(al, left * mix(.60, .95, pack));
        al *= uHow.w * keep(vW); if (al < .012) discard; gl_FragColor = vec4(c * al, al); }` })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "ws-sheet"; parent.add(this.mesh);
  }
  show(at: THREE.Vector3, o: { /** Torn off the sword as far as (m). */ from: number; /** The great ring covers it from here (m). */ to: number; thick: number; /** 0…1: what still runs in the cracks. */ left: number; light: number; gain: number }) { (this.u.uAt!.value as THREE.Vector3).copy(at).setY(0); (this.u.uHow!.value as THREE.Vector4).set(o.from, o.to, o.thick, o.gain); (this.u.uRun!.value as THREE.Vector4).set(o.left, o.light, 0, 0); this.mesh.visible = o.gain > .01; }
  hide() { this.mesh.visible = false; }
}

export class Bore {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private readonly u: U;
  constructor(parent: THREE.Object3D, t: Tone, order: number, name: string) {
    this.u = { ...grain(t), uFroth: { value: frothGrain() }, uAt: { value: new THREE.Vector3() }, uHow: v4(), uLook: v4() };
    this.mesh = new THREE.Mesh(polar(340, 66), new THREE.ShaderMaterial({ ...OVER, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime; uniform vec3 uAt; uniform vec4 uHow; varying vec3 vW, vN; varying vec4 vK; varying vec2 vQ; // crest (m), height (m), length of its back (m), seed · turn, 0 back … 1 toe, height here (m), how far up 0…1 · metres behind the crest, how it breaks here 0…1
      ${N3}
      float uLean(float w) { return clamp(.45 + .75 * dot(vec2(cos(w), sin(w)), vec2(.42, .91)), .1, 1.2); }
      vec3 at(float a, float b, out float H, out float up, out float x, out float brk) {
        float z = uHow.w, n1 = N3(vec2(a * 2. + z, .17 + z), 3.4).r - .5, n2 = N3(vec2(a * 5. + z, .43 + uTime * .10), 3.).r - .5, n3 = N3(vec2(a * 13. + z, .71 + uTime * .28), 2.6).r - .5, n4 = N3(vec2(a * 3. + z * 2., .87 - uTime * .06), 3.2).g; float grown = smoothstep(3., 9., uHow.x), R = uHow.x * (1. + .34 * n1 * grown) + (2.0 * n2 + .55 * n3) * grown;
        H = uHow.y * clamp(.92 + 1.15 * (n4 - .5) + .55 * n2, .52, 1.42); brk = smoothstep(.40, .60, N3(vec2(a * 4. + z, .29 + uTime * .14), 2.8).r + .14 * (H / max(uHow.y, .05) - .9)) * smoothstep(4.5, 9., uHow.x); float L = min(uHow.z, R - .4), y, w = a * 6.2831853;
        if (b < .60) { float s = b / .60; x = -L * (1. - s); up = pow(sin(1.5708 * s), 2.3); y = H * up; } else if (b > .925) { float q = (b - .925) / .075; x = .55 + .80 * H + q * (.35 + .85 * H * uLean(w)); up = 0.; y = -.01; } else { float q = min(1., (b - .60) / .32), th = q * 1.5708; x = (.55 + .80 * H) * sin(th) + .34 * H * brk * sin(3.1416 * q); up = pow(max(0., cos(th)), .62); y = H * up * (1. + .10 * brk * sin(3.1416 * q)); }
        // Lumps, larger where it breaks; a back that is never smooth.
        float l1 = N3(vec2(a * 21. + z, x * .11 - uTime * .30), 2.6).r - .5, l2 = N3(vec2(a * 34. + z, x * .30 - uTime * .7), 2.8).r - .5, calm9 = smoothstep(3., 11., R); l1 *= calm9; l2 *= calm9; y += (.34 * l1 + .20 * l2) * H * smoothstep(.15, .8, up) * (.4 + .6 * brk); x += (.34 * l1 + .26 * l2) * H * step(.6, b) * up * (.35 + .65 * brk); float r = max(.3, R + x); return vec3(cos(w) * r, .05 + max(0., y), sin(w) * r); }
      void main() { float a = position.x, b = position.y, H, up, x, k, d1, d2, d3, d4; vec3 p = at(a, b, H, up, x, k), ea = at(a + .0026, b, d1, d2, d3, d4) - at(a - .0026, b, d1, d2, d3, d4), eb = at(a, min(1., b + .012), d1, d2, d3, d4) - at(a, max(0., b - .012), d1, d2, d3, d4); vN = normalize(cross(eb, ea) + 1e-6); if (vN.y < -.3) vN = -vN; vW = uAt + p; vK = vec4(a, b, H, up); vQ = vec2(-x, k); vec4 q9 = viewMatrix * vec4(vW, 1.); gl_Position = projectionMatrix * q9; q9.z += mix(1.35, .15, smoothstep(12., 17., length(p.xz))) * smoothstep(.0, .10, up + step(.6, b)); vec4 f9 = projectionMatrix * q9; gl_Position.z = f9.z / f9.w * gl_Position.w; }`, fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime; uniform vec3 uAt; uniform vec4 uHow, uLook; varying vec3 vW, vN; varying vec4 vK; varying vec2 vQ; ${WATER()} ${FROTH} ${N3} ${MATTER} ${ROUND} // light, how far it has fallen apart 0…1, all, –
      void main() {
        float a = vK.x, b = vK.y, H = vK.z, up = vK.w, back = vQ.x, z = uHow.w; vec2 P = vW.xz - uAt.xz, dir = normalize(P + 1e-4); vec3 v = normalize(cameraPosition - vW), n = normalize(vN); if (dot(n, v) < 0.) n = -n;
        // Its grain hangs behind it in long streaks: it is left lying while the crest goes on.
        vec3 s1 = N3(vec2(a * 9. + z, back * .050 + uTime * .16), Lo(9., length(P))), s2 = N3(vec2(a * 23. + z, back * .085 + uTime * .30), Lo(23., length(P))), s3 = N3(vec2(a * 61. + z, back * .30 + uTime * .7), Lo(61., length(P))); float far9 = smoothstep(5., 15., length(P)), strand = mix(.46, .44 * s1.g + .34 * s2.g + .22 * mix(.42, s3.g, far9), smoothstep(1.5, 8., length(P))), front = step(.60, b);
        // White only where it breaks: it tips over the crest and tumbles down the front in heaps with dark water showing between; behind it torn streaks that thin out. The foam lies on the water: it is slower than the crest, so it is left behind.
        float ph1 = fract(uTime * .9), k = abs(2. * ph1 - 1.); vec2 P1 = P - dir * 10. * (ph1 - .5), P2 = P - dir * 10. * (fract(ph1 + .5) - .5) + 7.3; float lump = mix(N3(P1 * .21, .5).r, N3(P2 * .21, .5).r, k), q = clamp((b - .60) / .32, 0., 1.), shade9 = smoothstep(.915, .93, b), fall = vQ.y * clamp(-.10 + 1.35 * lump + .35 * (strand - .5), 0., .95);
        float heap = mix(smoothstep(.10, .85, vQ.y) * exp(-max(0., back) * (1.15 - .7 * lump)), smoothstep(fall + .06, fall - .26, q), front) * smoothstep(.0, .35, vQ.y), streak = (1. - front) * smoothstep(.50, .70, strand + .12 * vQ.y) * exp(-back * .30) * smoothstep(.1, .8, back) * smoothstep(4., 11., length(P)), D = clamp(heap * (.40 + .52 * lump + .60 * (strand - .5)) + .62 * streak + .30 * uLook.y * smoothstep(.45, .65, strand), 0., .92); vec4 f = mix(froth(P1, D), froth(P2, D), k);
        GLINT = 0.; n = bump(vW, n, (.22 * s1.r + .14 * s2.r * (.35 + .65 * far9)) * smoothstep(1., 11., length(P)) + .06 * s3.r * far9 + .55 * heap * lump); float sunny = clamp(dot(n, SUN) * .5 + .5, 0., 1.), thin = clamp(pow(up, 2.1) * (.30 + 1.1 * s1.r) * (1. - .35 * smoothstep(.0, .35, q)) + .25 * (s2.r - .5), 0., 1.); vec3 c = matter(vW, n, v, thin, strand, .16 + .62 * up, uAt + vec3(0., 3.4, 0.), uLook.x);
        c *= mix(1., .22 + .78 * smoothstep(1., .30, q), front) * (1. - .55 * smoothstep(.0, .18, q) * smoothstep(fall + .42, fall, q) * vQ.y); vec3 l = uAt + vec3(0., 3.4, 0.) - vW; float ll = dot(l, l), near = uLook.x * 90. / (90. + ll) * (.35 + .65 * max(0., dot(n, l / sqrt(ll)))); c = mix(c, f.rgb * (mix(vec3(.16, .32, .40), vec3(.74, .80, .82), smoothstep(.28, .86, sunny + .30 * (lump - .5))) * (.62 + .38 * up) + .26 * near), f.a);
        // Its tail runs out to a skin on the stone; only when it is spent does it tear.
        float lie = smoothstep(.0, .15, up * H + .05 * (strand - .5)), al = max(lie * mix(.30, .98, smoothstep(.02, .42, up)), f.a * .9) * smoothstep(.04, .20, H); al *= mix(1., smoothstep(-.10, .22, strand - .26 - .34 * uLook.y + .34 * up * (1. - uLook.y)), smoothstep(0., .25, uLook.y)); c *= 1. - .45 * uLook.y; if (shade9 > 0.) { float way = clamp((b - .925) / .075, 0., 1.); c = mix(c, vec3(.0008, .003, .005), shade9); al = mix(al, .62 * (1. - way) * (1. - way) * smoothstep(.1, .7, H) * (1. - uLook.y), shade9); } al *= uLook.z * keep(vW); if (al < .05) discard; gl_FragColor = vec4(c * al, al * .985); }` })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = name; parent.add(this.mesh);
  }
  show(at: THREE.Vector3, o: { /** Where its crest stands (m), how high, how long its back. */ r: number; h: number; back: number; seed: number; light: number; torn: number; gain: number }) { (this.u.uAt!.value as THREE.Vector3).copy(at).setY(0); (this.u.uHow!.value as THREE.Vector4).set(o.r, o.h, o.back, o.seed); (this.u.uLook!.value as THREE.Vector4).set(o.light, o.torn, o.gain, 0); this.mesh.visible = o.gain > .01 && o.h > .03; }
  hide() { this.mesh.visible = false; }
}
