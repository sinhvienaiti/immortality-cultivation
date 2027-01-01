// Source: captures/tu-tien/meteor-fall/r14-src/meteor-fall-fire.ts sha256 9f50f901ae54 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Fire, smoke and dust of the burning meteor fall (Claude, 23/12/2026): bodies marched through a grain, so each has a lit side, a dark side and
 * a thickness. The trail hangs in the air where the stone burned it; a blow throws earth in thick arms that lean the way the stone was going. */
import * as THREE from "three";
import { gameImages } from "../../../game-assets";
import { armVertex, type Kit, type Volume } from "./element-gather-kit";
import type { Tone } from "../light-skill-kit";

/** uA the stone, uB the far end of its smoke, uR its radius, uGrow how far the smoke swells. The grain stays in the world: the stone passes through it. */
export const TRAIL = /* glsl */ `
uniform float uLoose; uniform vec3 uBend; float gS, gR; // uLoose: no end one could see, it rolls away into nothing · uBend: how far the wind has bowed it, m
float form(vec3 p, inout vec3 q) {
  vec3 ax = uB - uA; float L = length(ax); ax /= L; vec3 o = p - uA; { float u0 = clamp(dot(o, ax) / L, 0., 1.); o -= uBend * u0 * (1. - u0) * 4.; } float s = dot(o, ax), u = clamp(s / L, 0., 1.); vec3 e1 = normalize(cross(ax, vec3(.31, .12, 1.))), e2 = cross(ax, e1); float n = .17 * sin(s * .47 + uSeed * 17. + uTime * .5) + .09 * sin(s * 1.13 + uSeed * 31.), m = .16 * sin(s * .41 + uSeed * 23.) + .09 * sin(s * .97 + uSeed * 11. - uTime * .4); // A smooth wander: a grained one shifts slice against slice and leaves ledges across the smoke.
  vec3 side = o - ax * s + (e1 * n + e2 * m) * uR * 2.6 * u; float r = length(side), w = uR * (1.20 + .45 * smoothstep(0., .12, u) + uGrow * pow(u, .8)) * (1. - .45 * smoothstep(.6, 1., u)) * mix(1., sqrt(max(0., 1. - u * u * u)), uLoose); gS = u; gR = r / w; q = p + ax * uTime * uRise; q *= mix(1., .72, u);
  return (s < 0. ? length(o) - uR * 1.22 : max(r - w, s - L)) + uAmp * (-.05 + .95 * u * u + .95 * uLoose * smoothstep(.55, 1., u));
}`;
export const TRAIL_SHADE = /* glsl */ `
  float near = pow(1. - gS, mix(1.9, 3.0, uTall)), core = 1. - smoothstep(.15, .95, gR), cr = crease * crease, T = uHot * (near * (.30 + .62 * core) + (.22 + .62 * near) * cr * (1. - .35 * gS) + .10 * soft * near) - .06; e = heat(T) * smoothstep(.13, .48, T) * (.30 + 1.05 * T);
  s = mix(mix(vec3(.0045, .0035, .0032), vec3(.026, .032, .046), clamp(uLoose * 3., 0., 1.)), mix(mix(vec3(.230, .165, .125), vec3(.036, .050, .092), min(uTall, 1.)), vec3(.250, .285, .345), clamp(uTall - 1., 0., 1.)), sun * sun) * (1. - smoothstep(.22, .6, T)) + heat(.40) * .10 * near * (1. - sun) * uHot; k = mix(2.1, 1.1, smoothstep(.25, .8, T)) * (1. - mix(.45, .12, uTall) * gS) * (1. - .93 * uLoose * smoothstep(.22, .92, gS + .30 * (soft - .5))); s *= mix(1., (.30 + 2.1 * smoothstep(.34, .72, bump)) * (.55 + .9 * soft), clamp(uLoose * 3., 0., 1.));`; // a loose trail thins out to nothing

/** A blow: a boiling heart and thick arms of earth and fire thrown up and on ahead (uA: which way), a roll of dust along the floor. uRise lifts the whole off the ground, uTall 1 → 0 lets the arms sink back. */
export const ERUPT_ARMS = armVertex(9, /* glsl */ `float w = f * 2.39996 + h * 1.3, late = 1. - exp(-max(0., uAge - .035 * h2) * (5. + 3. * h));
    vec3 dir = normalize(vec3(cos(w) * (.42 + .55 * h2), .45 + 1.15 * h, sin(w) * (.42 + .55 * h2)) + uA * .55);
    float len = uR * (.62 + .86 * h) * late * uGrow * uTall;`);
export const ERUPT = /* glsl */ `
flat in vec4 vArm[9];
flat in vec4 vWidth[3];
float gY, gE; uniform float uMode;
float form(vec3 p, inout vec3 q) {
  // No two blasts of the six alike. 1: thrown flat ahead like a fan · 2: two wings across the way of the fall · 3: a crown round an open middle · 0: a dome of spears.
  vec3 o = p - uC; if (uMode > .5 && uMode < 2.5) { float al = dot(o.xz, uA.xz) / max(length(uA.xz), .01), pe = dot(o.xz, vec2(-uA.z, uA.x)) / max(length(uA.xz), .01); if (uMode < 1.5) { al = al > 0. ? al / 1.75 : al * 1.5; pe *= 1.12; o.y *= 1.75; } else { pe *= al > 0. ? mix(1., .72, min(1., al / (uR * .6))) : 1.30; al = al > 0. ? al / 1.55 : al * 1.5; o.y *= 1.20; } o.xz = (uA.xz * al + vec2(-uA.z, uA.x) * pe) / max(length(uA.xz), .01); } float g = uGrow, lift = uRise; gY = o.y; vec3 c0 = vec3(uA.x * uR * .20 * g + lift * .16, uH * .30 * g + lift, uA.z * uR * .20 * g - lift * .10); float d = (length((o - c0) * vec3(1., .94, 1.)) - uR * (.47 + .03 * lift) * g) * .93;
  if (d < uR * 1.1) for (int i = 0; i < 9; i++) {
    vec3 dir = vArm[i].xyz; float len = vArm[i].w, h2 = vWidth[i / 4][i % 4];
    vec3 a = vec3(lift * .12, lift * .92, 0.); float t = clamp(dot(o - a, dir) / max(len, .01), 0., 1.); d = smin(d, length(o - a - dir * len * t) - uR * mix(.165, .012, pow(t, .8)) * (.70 + .6 * h2) * g, uR * .085); }
  float r = length(o.xz), rn = texture2D(uNoise, o.xz * .30 / uR + uSeed).r; gE = smoothstep(.42, .80, r / uR) * smoothstep(uR * .45, uR * .1, o.y); d = smin(d, length(vec2(r - uR * (.50 + .50 * rn) * g, (o.y - uR * .04) * 1.1)) - uR * .22 * rn * g * uTall, uR * .12);
  q = (o - vec3(0., lift * .55, 0.)) * (1. - .12 * min(uAge, 2.)); { float l1 = max(length(q), .1); q = mix(q, q / l1 * uR * .62 + q * .34, smoothstep(.12 * uR, .45 * uR, l1)); } q.y -= uAge * .55; if (uMode > 2.5) d = max(d, uR * .30 * g - length(vec3(o.x, o.y * .45, o.z))); if (uMode > .5 && uMode < 2.5) d *= .60; return d;
}`;
/** Earth on the outside, fire in the folds and inside; as it cools the folds go last. `uHot` heat, `sun` the lit side. */
export const ERUPT_SHADE = /* glsl */ `
  float cr = crease * crease, T = uHot * (.02 + 1.02 * smoothstep(.70, .34, bump) + .14 * cr + .20 * smoothstep(.2, 1.6, depth)) + .40 * max(0., uHot - 1.); T *= (1. - .62 * gE) * (1. - .52 * smoothstep(.50, 1.05, gY / max(uH, .1))); e = heat(T) * smoothstep(.14, .50, T) * (.30 + 1.05 * T);
  vec3 dirt = mix(vec3(.0050, .0050, .0065), vec3(.082, .086, .112), sun * sun); float low = exp(-max(0., gY) / (uH * .45)); s = dirt * (1. - smoothstep(.22, .62, T)) + heat(.42) * (.015 + .10 * low) * uHot * (1. - .6 * sun); k = mix(1.7, .85, smoothstep(.2, .7, T));`;

/** One beat of the gathering: fire bursts out of the rock's cracks on every side and a torn ring of fire and dust runs away over the court.
 * uR the rock, uGrow how far the shell has come off it, uTall 0 … 1 the shell burnt away; uA: x the ring's reach now, y its height, z the ring's life; uB.x the reach it is going for. */
export const BEAT = /* glsl */ `
float gRing, gY;
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC; float r3 = length(o); vec3 d3 = o / max(r3, .05); vec4 a = texture(uVol, d3 * .34 + uSeed), b = texture(uVol, d3 * .92 + uSeed * 2.); float spike = a.g * .55 + b.g * .45, R = uR * (1. + uGrow * (.25 + 2.3 * spike * spike)), shell = (abs(r3 - mix(uR * .9, R, .62)) - mix(.35, R * .34, uGrow) * (1. - uTall)) * .60;
  vec2 g = o.xz; float r = length(g); vec2 dir = g / max(r, .05); float n = texture2D(uNoise, dir * .15 + uSeed).r, m = texture2D(uNoise, dir * .23 + uSeed * 1.7).r, tongue = clamp(texture2D(uNoise, dir * .62 + uSeed * .7).r - .5, -.2, .2), Rr = uA.x * (.86 + .28 * n + .55 * tongue), w = .55 + .13 * uA.x, h = uA.y * (.45 + 1.1 * smoothstep(.30, .68, m)); vec2 e = vec2((r - .42 * p.y - Rr) / w, p.y / h); float ring = (length(e) - 1.) * min(w, h) * .46 + (1. - uA.z) * 3.;
  gRing = smoothstep(-.8, .8, shell - ring); gY = p.y / max(h, .1); float far = max(.4, r - uA.x + uB.x * 1.05); q = mix(d3 * (r3 - uR * uGrow * 1.6 + 3.), vec3(dir.x * far, p.y * 1.05 - uAge * 1.4, dir.y * far), gRing); return min(shell, ring) + 3.5 * smoothstep(.82, 1.22, length(vec2(max(0., abs(p.x) - 9.) / 11., max(0., p.z + 3.) / 11.5)) + .5 * (m - .5));
}`;
export const BEAT_SHADE = /* glsl */ `
  float fold = smoothstep(.74, .36, bump), T = uHot * (.14 + .74 * fold + .24 * smoothstep(.1, .9, depth)) * mix(1., .92 - .34 * smoothstep(.4, 1.1, gY), gRing); e = heat(T) * smoothstep(.15, .52, T) * (.28 + 1.05 * T);
  s = mix(vec3(.0065, .0048, .0042), vec3(.205, .145, .104), sun * (.25 + .75 * sun)) * (1. - smoothstep(.24, .60, T)); k = mix(1.3, .95, smoothstep(.22, .7, T));`;
/** The breath in after a blow: broad torn streams of fire and dust that rush back over the floor and pile up against the rock. uR how far out they
 * still reach, uB.x the rock's radius on the floor, uAge seconds of the breath, uH their height. */
export const DRAW = /* glsl */ `
float gB;
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC; float r = length(o.xz), a = atan(o.z, o.x) * .1591549, w0 = texture2D(uNoise, o.xz * .05 + uSeed).r - .5, in1 = r + uAge * 15.; float lane = texture2D(uNoise, vec2(a * 4. + .22 * w0 + .05 * r, in1 * .026 + uSeed)).r * .62 + texture2D(uNoise, vec2(a * 9. + .3 * w0 + .05 * r, in1 * .052 + uSeed * 2.)).r * .38;
  float close1 = exp(-max(0., r - uB.x) * .55), have = smoothstep(.45 - .16 * close1, .60 - .10 * close1, lane) * smoothstep(uR + 1.6 * w0, uR * .72 - .6, r), top = uH * have * (.45 + .95 * texture2D(uNoise, vec2(a * 14., in1 * .10)).g) * (1. + 1.9 * close1) * (.55 + .45 * smoothstep(uR, uB.x, r)); gB = clamp(o.y / max(top, .1), 0., 1.5); vec2 dir = o.xz / max(r, .05); float far = in1 + 3.;
  q = vec3(dir.x * far, o.y * 1.2, dir.y * far); q = mix(q, vec3(o.x, o.y * .7 - uAge * 5., o.z), close1 * .6); return (o.y - top) * .55 + uAmp * 1.5 * (1. - have) + 3. * smoothstep(6.2, 9.5, p.z);
}`;
export const DRAW_SHADE = /* glsl */ `
  float fold = smoothstep(.72, .36, bump), T = uHot * (.20 + .72 * fold + .16 * soft) * (1.08 - .36 * gB); e = heat(T) * smoothstep(.15, .52, T) * (.28 + 1.05 * T); s = mix(vec3(.0065, .0048, .0042), vec3(.185, .130, .094), sun * sun) * (1. - smoothstep(.24, .60, T)); k = mix(.9, 1.15, smoothstep(.2, .55, T));`;

/** The great blow. For a few frames a dome of fire; then it is torn open from the middle and what is left is its front: a low wall of fire and broken
 * earth that leans over its own foot and runs across the court, further along the line of the fall than behind. Nothing of it stays where the stone
 * struck. uA.xz the way of the fall, uA.y the white of the first frames, uR reach ahead, uH height of the crest, uGrow how far it has run, uTall 0 dome … 1 front. */
export const SURGE = /* glsl */ `
float gY, gF;
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC; float r = length(o.xz); vec2 dir = o.xz / max(r, .05); float ah = .5 + .5 * dot(dir, uA.xz), n = texture2D(uNoise, dir * .13 + uSeed).r, m = texture2D(uNoise, dir * .21 + uSeed * 1.7).r, tongue = clamp(texture2D(uNoise, dir * .58 + uSeed * .7).r - .5, -.17, .13), run = uR * uGrow, far1 = .54 + .46 * ah * ah, R = run * mix(.92, far1, smoothstep(.0, .5, uTall)) * (.88 + .24 * n + 1.1 * tongue * min(1., uAge * 7.)), H = uH * mix(1., (.55 + .60 * ah) * (.45 + 1.05 * smoothstep(.32, .66, m)), uTall);
  float back = mix(-R, R - (1.2 + .22 * R), uTall), mid = .5 * (R + back), w = .5 * (R - back), x = r - .40 * o.y * uTall; vec2 e = vec2((x - mid) / w, o.y / H); gY = o.y / H; gF = clamp((x - back) / max(R - back, .1), 0., 1.); float d = (length(e) - 1.) * min(w, H) * .56;
  // Spears of fire and earth that outrun the front, flat along the ground, most of them ahead.
  if (uAge < .5 && o.y < uH * 1.1 && r < run * 1.4 + 1.5 && d < 5.) for (int i = 0; i < 6; i++) { float f = float(i), h = h11(f + uSeed), h2 = h11(f * 3.7 + uSeed + 2.), a = (f - 2.5) * .58 + .5 * (h - .5), ca = cos(a), sa = sin(a); vec2 g = mat2(ca, sa, -sa, ca) * uA.xz; vec3 v = normalize(vec3(g.x, .10 + .34 * h2, g.y)); float len = run * (.80 + .46 * h) * (1. - .30 * abs(a)), sink = smoothstep(.50, .16, uAge), t = clamp(dot(o, v) / max(len, .01), 0., 1.); d = smin(d, length(o - v * len * t) - (.30 + 1.30 * t * (1. - .72 * t * t) * (.5 + .7 * h2)) * sink * min(1., uAge * 9.), .9); }
  float far = max(.4, r - run + uR * 1.25); vec3 rays = vec3(dir.x * far, o.y * 1.05, dir.y * far); q = mix(o, rays, smoothstep(.0, .35, uTall)); q.y -= uAge * 1.3; return d;
}`;
export const SURGE_SHADE = /* glsl */ `
  float fold = smoothstep(.74, .36, bump), low = exp(-max(0., gY) * 1.8), T = uHot * (.08 + .76 * fold + .26 * smoothstep(.2, 1.6, depth) + .20 * low) * (1. - .42 * uTall * smoothstep(.45, 1.05, gY)) * mix(1., .70 + .62 * smoothstep(.45, .95, gF), uTall) + uA.y * (.42 + .40 * fold); e = heat(T) * smoothstep(.15, .52, T) * (.28 + 1.05 * T);
  s = mix(vec3(.0070, .0052, .0045), vec3(.205, .145, .104), sun * (.25 + .75 * sun)) * (1. - smoothstep(.24, .60, T)) + heat(.44) * (.02 + .24 * low * fold) * min(1., uHot * 1.2); k = mix(1.35, .95, smoothstep(.22, .7, T));`;

/** Flames that stand straight up round a stone in the hand of the skill: uC its middle, uR its radius, uH their height; uTall 1 → 0 sucks them in. */
export const CROWN = /* glsl */ `
uniform vec2 uLean; float gT; // uLean: how far it leans, m a metre of height
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC; o.xz -= uLean * max(0., o.y); float r = length(o.xz), y = o.y / uR, u = clamp((o.y + uR * .3) / (uH + uR * .3), 0., 1.); gT = u; float w = uR * (1.16 + .10 * uGrow) * (1. - .80 * pow(u, .85)); q = o; float a = o.y * .55 / uR - uTime * 1.9, ca = cos(a), sa = sin(a); q.xz = mat2(ca, -sa, sa, ca) * q.xz; q.y = q.y * .62 - uTime * uRise; return (o.y < 0. ? length(o) - uR * 1.16 : max(r - w, o.y - uH)) + uAmp * (.15 + .9 * u);
}`;
export const CROWN_SHADE = /* glsl */ `
  float T = uHot * (.16 + .58 * (1. - gT) * (1. - gT) + .62 * crease * crease * (1. - .45 * gT) + .10 * soft); e = heat(T) * smoothstep(.14, .5, T) * (.35 + 1.05 * T); s = mix(vec3(.004, .003, .003), vec3(.09, .062, .048), sun * sun) * (1. - smoothstep(.2, .55, T)); k = .55 + .5 * smoothstep(.2, .5, T);`;

/** Melt that seeps out of the hole and lies in the joints, going dark from the rim inwards. */
export const SEEP = /* glsl */ `
  vec3 g = texture2D(uNoise, p * .075 + uSeed).rgb, h = texture2D(uNoise, p * .21 + g.xy * .12).rgb; float line = texture2D(uNoise, p * .050 + (g.xy - .5) * .11 + uSeed * .7).a, vein = smoothstep(.34, .05, line) * (.35 + h.g), lim = uR * (.62 + .75 * g.r), have = smoothstep(lim, lim - 2.2, r), run = .5 + .5 * sin(r * 1.1 - uT * 2.4 + g.r * 11.);
  float T = uHot * vein * (.50 + .30 * run) * have * (1.1 - .6 * r / uR); al = have * (.34 + .42 * smoothstep(.25, .7, h.r)); c = vec3(.010, .0065, .005) * al + heat(T) * smoothstep(.12, .55, T) * (.5 + T);`;

/** Soft skin for a marched volume: samples just outside the surface count a little, and the steps are uneven and new in every frame, so thin fire
 * fades out instead of breaking up into dots or contour lines. */
/** `skin`: how many steps the soft edge is measured in; half the step with `skin` 2 looks the same and is sampled twice as finely. */
export function soften(v: Volume, skin = 1): Volume {
  const m = v.mesh.material, S = `(uStep * ${skin.toFixed(1)})`, swap = (a: string, b: string) => { if (!m.fragmentShader.includes(a)) throw new Error("meteor-fall: the volume moved"); m.fragmentShader = m.fragmentShader.replace(a, b); };
  // Neighbouring rays stand at different depths, so inside a march the graphics chip picks a wrong mip level for every flat noise read: always read level 0.
  m.fragmentShader = "#undef texture2D\n#define texture2D(s, c) textureLod(s, c, 0.)\n" + m.fragmentShader;
  swap("if (d > uAmp) return d - uAmp * .85;", `if (d > uAmp) return max(d - uAmp * .85, ${S});`); // the far estimate must never fall inside the soft skin
  swap("t += uStep * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));", "float gr1 = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * floor(mod(uTime * 60. + .5, 64.)), vec2(.06711056, .00583715)))); t += uStep * gr1;");
  swap("vec3(-.80, .34, -.49) * uStep * 2.4) - d) / (uStep * 2.4)", `vec3(-.80, .34, -.49) * ${S} * 2.4) - d) / (${S} * 2.4)`); swap("b.b * .21", "b.r * .21"); // grit finer than a step only sparkles
  swap("if (d > 0.) { t += max(d * .8, uStep * .45); continue; }", `gr1 = fract(gr1 + .618034); if (d > ${S} * .70) { t += max(d * .72, ${S} * .70) * (.80 + .20 * gr1); continue; }`); swap("den = clamp(-d / (uStep * 1.6), 0., 1.)", `den = smoothstep(${S} * .70, -${S} * 2.3, d)`); swap("t += uStep;\n", "t += uStep * (.66 + .68 * gr1);\n"); return v;
}

const CARDS = 112;
/** Firefly's own fire laid on the ground (fire-ground-burn-loop-w2), its drifting embers (cutin-ember-drift) and its long flame stood upright (dragonhold-ground-fire): one draw each, frames cross-faded. */
export class FilmCards {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(CARDS * 4), 4).setUsage(THREE.DynamicDrawUsage); private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(CARDS * 4), 4).setUsage(THREE.DynamicDrawUsage); private n = 0;
  constructor(parent: THREE.Object3D, tone: Tone, name: string, how: "flat" | "air" | "stand", grid: readonly [number, number, number], order: number) {
    const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.setAttribute("iA", this.a); g.setAttribute("iB", this.b); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: how !== "air", ...(how === "stand" ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : { blending: THREE.AdditiveBlending }), side: THREE.DoubleSide, forceSinglePass: true, uniforms: { uMap: { value: null }, uRamp: { value: tone.ramp }, uTime: tone.time, uNoise: tone.grain, uGrid: { value: new THREE.Vector3(...grid) } },
      vertexShader: `uniform float uTime; attribute vec4 iA, iB; varying vec2 vP; varying vec4 vK; void main() { vP = position.xy; vK = iB; float c = cos(iB.x), s = sin(iB.x); vec2 q = mat2(c, s, -s, c) * position.xy * iA.w; ${how === "flat" ? "gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + vec3(q.x, 0., q.y), 1.);" : how === "stand" ? "vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); float up = position.y * .5 + .5; gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + (cr * (position.x * .27 + iB.x * up * up + .10 * up * sin(uTime * 7. + iB.z * 3. + up * 5.)) + normalize(vec3(0., 1., 0.) + cu * .7) * up) * iA.w, 1.);" : "vec4 v = viewMatrix * vec4(iA.xyz, 1.); v.xy += q * vec2(1.78, 1.); gl_Position = projectionMatrix * v;"} }`,
      fragmentShader: /* glsl */ `uniform sampler2D uMap, uNoise; uniform vec3 uGrid, uRamp[5]; uniform float uTime; varying vec2 vP; varying vec4 vK; // turn, gain, first frame, burnt away
      vec3 cell(float f) { f = mod(f, uGrid.z); vec2 at = vec2(mod(f, uGrid.x), floor(f / uGrid.x)), in1 = ${how === "stand" ? "vec2(.875, .80) + vec2(-.78, -.63) * (vP.y * .5 + .5) + vec2(.63, -.78) * vP.x * .185" : "vP * vec2(.5, -.5) + .5"}, uv = (at + clamp(in1, .01, .99)) / uGrid.xy; return texture2D(uMap, vec2(uv.x, 1. - uv.y)).rgb; }
      void main() { float f = uTime * 24. + vK.z, k = fract(f); ${how === "stand" ? `vec3 fl = mix(cell(floor(f)), cell(floor(f) + 1.), k); float up = vP.y * .5 + .5, gr = texture2D(uNoise, vec2(vP.x * .12 + vK.z * .37, up * .22 - uTime * .55)).r, eaten = smoothstep(vK.w * 1.3 - .2, vK.w * 1.3 + .1, 1.05 - up * .8 + .5 * (gr - .5)), lum = max(fl.r, fl.g) * eaten * smoothstep(0., .10, up) * smoothstep(1., .8, abs(vP.x));
        float T = (.13 + .80 * lum * lum * lum) * (1.26 - .80 * up) * vK.y * smoothstep(.12, .5, lum); vec3 hot = uRamp[1] * 1.0; float q = clamp(T, 0., 1.) * 4.; hot = mix(uRamp[0], uRamp[1], clamp(q, 0., 1.)); hot = mix(hot, uRamp[2], clamp(q - 1., 0., 1.)); hot = mix(hot, uRamp[3], clamp(q - 2., 0., 1.)); hot = mix(hot, uRamp[4], clamp(q - 3., 0., 1.)); float al = smoothstep(.10, .55, lum) * min(1., vK.y);
        gl_FragColor = vec4(hot * al * 1.15, al * .72); return;` : ""} vec3 c = mix(cell(floor(f)), cell(floor(f) + 1.), k); float r = length(vP), n = texture2D(uNoise, vP * .23 + vK.z * .1).r; float cut = smoothstep(vK.w * 1.25 - .22, vK.w * 1.25 + .04, n * .55 + .55 * (1. - r)); c *= c * 1.5 * cut * smoothstep(1., .72, r) * vK.y; gl_FragColor = vec4(c, 1.); }` }));
    this.mesh.name = name; this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; parent.add(this.mesh);
  }
  async load(url: string, upload?: (t: THREE.Texture) => void) { const t = await gameImages.loadAsync(url); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; upload?.(t); this.mesh.material.uniforms.uMap!.value = t; }
  get free() { return CARDS - this.n; }
  begin() { this.n = 0; }
  add(x: number, y: number, z: number, size: number, turn: number, gain: number, first: number, burnt: number) { if (this.n >= CARDS || gain < .004) return; this.a.setXYZW(this.n, x, y, z, size); this.b.setXYZW(this.n++, turn, gain, first, burnt); }
  end() { this.mesh.geometry.instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = true; this.mesh.visible = this.n > 0; }
}
export type { Kit };

/** The front the launch drives over the court: one round, torn wall of fire, here a low flicker, there a breaker, with a roll of dust pushed ahead of it. */
export const RAMPART = /* glsl */ `
float gD, gY;
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC; float r = length(o.xz); vec2 dir = o.xz / max(r, .05); float n = texture2D(uNoise, dir * .10 + uSeed).r, m = texture2D(uNoise, dir * .24 + uSeed * 1.7).r, t = clamp(texture2D(uNoise, dir * .66 + uSeed * .7).r - .5, -.2, .2), g = texture2D(uNoise, dir * .17 + uSeed * 3.1).g, thick = smoothstep(.26, .72, m);
  float whole = smoothstep(.10, .34, g + .85 - 1.10 * uAge), Rr = uA.x * (.84 + .26 * n + .34 * t), w = (.55 + .10 * uA.x) * (.35 + 1.35 * thick), h = uA.y * (.58 + .95 * thick * thick) * mix(.12, 1., whole); vec2 e = vec2((r - .50 * p.y - Rr) / w, p.y / h); float fire1 = (length(e) - 1.) * min(w, h) * .46;
  float Rd = Rr + w * 1.15 + .25, hd = uA.y * (.11 + .26 * n) * (.5 + .5 * whole), dust1 = (length(vec2(r - Rd, (p.y - hd * .35) * 1.05)) - hd) * .55; gD = smoothstep(-.10, .60, fire1 - dust1); gY = p.y / max(h, .1);
  float far = max(.4, r - uA.x + uB.x * 1.05); q = vec3(dir.x * far, p.y * 1.05 - uAge * 1.6, dir.y * far); return smin(fire1, dust1, .5) + (1. - uA.z) * 3. + 3.5 * smoothstep(.86, 1.25, length(vec2(max(0., abs(p.x) - 9.) / 11., max(0., p.z + 3.) / 11.5)) + .4 * (m - .5));
}`;
/** One thick wave of dust that runs out along the ground to the edge of the court, rolling over itself. Its thickness and its grain live in space, never in the angle alone: no upright streaks. */
export const WAVE = /* glsl */ `
float gIn, gY;
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC; float r = length(o.xz); vec2 d = o.xz / max(r, .05); vec4 a = textureLod(uVol, vec3(o.x, uAge * 1.1, o.z) * .038 + uSeed, 0.), b = textureLod(uVol, vec3(o.x, uAge * 2., o.z) * .105 + uSeed * 2., 0.); float Rr = uA.x * (.88 + .26 * (a.r - .5) + .16 * (b.r - .5)), h = uA.y * (.45 + 1.10 * smoothstep(.30, .70, a.g * .6 + b.g * .4)), w = 1.1 + .10 * uA.x; vec2 e = vec2(r - Rr, p.y - h * .30); gIn = smoothstep(.5, -1.6, e.x / w); gY = p.y / max(h, .1);
  float tail = e.x < 0. ? e.x * .42 : e.x, k = -uAge * 2.6, ca = cos(k), sa = sin(k); vec2 e2 = mat2(ca, -sa, sa, ca) * e; q = vec3(d.x * (uB.x * .78 + e2.x), e2.y, d.y * (uB.x * .78 + e2.x)); q = mat3(.36, -.80, .48, .48, .60, .64, -.80, 0., .60) * q; return (length(vec2(tail / w, e.y / h)) - 1.) * min(w, h) * .62 + (1. - uA.z) * 3.;
}`;
export const WAVE_SHADE = /* glsl */ `
  float fold = smoothstep(.70, .36, bump), T = uHot * gIn * (.16 + .46 * fold); e = heat(T) * smoothstep(.14, .5, T) * (.25 + .9 * T); s = mix(vec3(.010, .0085, .0095), mix(vec3(.078, .092, .128), vec3(.165, .132, .120), uTall), sun * (.25 + .75 * sun)) * (.65 + .6 * soft); k = 1.25 * smoothstep(1.35, .5, gY);`;
export const RAMPART_SHADE = /* glsl */ `
  float fold = smoothstep(.74, .36, bump), T = uHot * (.14 + .74 * fold + .24 * smoothstep(.1, .9, depth)) * (.94 - .34 * smoothstep(.4, 1.1, gY)) * (1. - .90 * gD); e = heat(T) * smoothstep(.15, .52, T) * (.28 + 1.05 * T);
  s = mix(vec3(.0065, .0050, .0048), mix(vec3(.205, .145, .104), vec3(.215, .180, .165), gD), sun * (.25 + .75 * sun)) * (1. - smoothstep(.24, .60, T)) + heat(.40) * .05 * gD * (1. - sun) * uHot; k = mix(1.3, .95, smoothstep(.22, .7, T)) * (1. - .45 * gD);`;

/** The last blow: one joined, rolling body of fire, wide and low. White-gold in the middle, orange round it, thick blue-black smoke at the rim; it is
 * eaten from the outside in, in large tatters. uR, uH its size, uTall how far in it is eaten (> 1.4 whole, 0 gone), uCore how far out it still burns. */
export const MASS = /* glsl */ `
uniform float uCore, uWhite, uSplit; float gR, gY; // uSplit: torn from the rim inwards into tongues
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC; o.xz -= uA.xz * uR * .09; float r = length(o.xz); vec2 dir = o.xz / max(r, .05); float ah = .5 + .5 * dot(dir, uA.xz), n = texture2D(uNoise, dir * .11 + uSeed).r, m = texture2D(uNoise, dir * .27 + uSeed * 1.7).r;
  float Rl = uR * uGrow * (.74 + .16 * ah + .22 * n + .18 * m) * (1. - .44 * uSplit * smoothstep(.45, .60, textureLod(uNoise, dir * .30 + uSeed * .9, 3.).g)), H = uH * (.66 + .62 * texture2D(uNoise, o.xz * .035 + uSeed * 2.).r); gR = r / max(Rl, .1); gY = o.y / max(H, .1);
  float d = (length(vec3(o.x / Rl, o.y / H, o.z / Rl)) - 1.) * min(Rl, H) * .80; vec4 t = texture(uVol, vec3(o.xz * .050, uSeed * .3 + uAge * .09)); d += 5. * smoothstep(uTall - .15, uTall + .17, gR + .70 * (t.r - .5) + .25 * (t.g - .5));
  float run = 10. * (1. - exp(-uAge * 1.9)); float along = mix(r - run + 10., 10. + (r - run) * .74, uSplit); q = mix(vec3(o.x, o.y * 1.1 - uAge * 2.6, o.z), vec3(dir.x * along, o.y * 1.1 - uAge * 2.0, dir.y * along), smoothstep(.5, 4.5, r)); q = mat3(.36, -.80, .48, .48, .60, .64, -.80, 0., .60) * q; return d; // the grain stands askew to the eye, or its cells show as squares
}`;
export const MASS_SHADE = /* glsl */ `
  float fold = smoothstep(.74, .36, bump), burn = 1. - smoothstep(uCore * .30, uCore * 1.12, gR + .34 * (soft - .5)), T = uHot * (mix(burn * (.42 + .24 * burn) + burn * .80 * (fold - .42), burn * (.66 + .44 * burn) + burn * .26 * (fold - .45), uWhite) + (1. - burn) * fold * fold * .62 * smoothstep(uCore * 1.9, uCore * .9, gR)); e = heat(T) * smoothstep(.13, .50, T) * (.30 + 1.05 * T);
  float fine1 = textureLod(uVol, p * .30 + vec3(0., -uAge * .12, uSeed), 0.).g * .6 + textureLod(uVol, p * .74 + uSeed, 0.).g * .4; s = mix(vec3(.0042, .0048, .0068), vec3(.058, .072, .116) * (.35 + 1.25 * fine1), sun * (.2 + .8 * sun)) * (1. - smoothstep(.20, .56, T)) + (heat(.44) * .16 * burn + heat(.44) * .13 * smoothstep(uCore * 1.75, uCore * .9, gR) * fold) * (1. - .85 * sun) * uHot; k = 1.7;`;
/** The same wall as plain dust: what a small blow drives over the floor, lit warm from the fire behind it. */
export const SWEEP_SHADE = /* glsl */ `
  float fold = smoothstep(.74, .36, bump); e = heat(.46) * .10 * uHot * (1. - gD) * fold; s = mix(vec3(.040, .032, .030), vec3(.56, .39, .27), sun * (.35 + .65 * sun)) * (.75 + .5 * soft); k = 1.1 * smoothstep(1.3, .5, gY);`;
