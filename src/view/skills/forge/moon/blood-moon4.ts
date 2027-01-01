import { releaseQuad } from "../../../match-resources";
// Source: captures/tu-tien/blood-sword/huyet-nguyet-r4-src/blood-moon4.ts sha256 c5dcf6c59e17 @25/12/2026 (r4).
/** Trảm Huyết Nguyệt, r4 (Claude, 25/12/2026; brief docs/work/tasks/tram-huyet-nguyet-r4.md, the owner's own idea; r3 is blood-moon3.ts, ?moon=r3): the blood moon drinks the blood and the bones out of the foes; inside, the bones lock into a ball of spikes round
 * a burning heart; the sword cuts the skin, the pressure is let go, and the spikes shoot out on all sides and nail the foes.
 *
 * FEED    With every heartbeat ropes of blood and torn bones fly into it. It swells, its skin grows thin and tight, and one sees them gather, turn and lock, points outwards; the points press the skin out from within.
 * CUTS    The nine cuts of r2 now cut the SKIN: points come through every line.
 * BARE    The skin tears and slides off in wet sheets: the ball of spikes hangs bare, turning slowly, the heart burns through the gaps; it draws together, the heart goes white.
 * BURST   Everything flies outwards and stays out: great spears past the eye, some that one can follow, a cloud of splinters, each with its rope of blood. They run foes through, carry them back and nail them down. Then the wave of blood runs out over the rim.
 * FIELD   The spears stand round the empty middle, throb, and burst from the middle outwards; silver light; the court closes. World metres, seconds. */
import * as THREE from "three";
import { Haze } from "./blood-moon-body";
import { Ball, type BallLook } from "./blood-moon2-body";
import { Cuts, CUTS, head, heads, LAST, LEAVES, on, STILL } from "./blood-moon2-cuts";
import { MoonFluid, Vapour } from "./blood-moon-fluid";
import { Fans, Film2, STONES, Tide, tide } from "./blood-moon2-flood";
import { Grade, Shaft } from "./blood-moon-light";
import { Shadow } from "./blood-moon-wave";
import { Blast, type BlastLook } from "./blood9-blast";
import { Floor, Shades, Sway } from "./blood9-ground";
import { LensWater } from "./blood9-lens";
import { Smoke, type SmokeLook } from "./blood9-smoke";
import { darkSteel } from "./blood9-steel";
import { ElementAir } from "../space/element-air";
import { bindTone, clamp, ease, fade, framePass, hash, layBlade, pickedSwords, type Sword, TAU, tone, type Tone } from "../light-skill-kit";
import { buildNoise, Flares, NOISE, Sparks } from "../sword-guard-v17-kit";
import type { FilmHost } from "../film-look";
import { Print } from "../earth/earth-ground";
import { inkForLow } from "../low-ink";
import { disposeTree } from "../../../dispose-tree";
import { BEATS, HUSH, GLINT, GO, TEAR, BURST, WAVE, THROB, BREAK, SILVER, SHAKE, MEND, END } from "../../../../content/data/blood-moon-clock";
import { STRIKES, blows } from "../../../../content/data/blood-moon";
import { MoonPins, stakes } from "./pins";
import { HEART, Womb } from "./blood-moon3-womb";
import { type Ball4, flown, type Kind, placed, shot, type Spike, Spikes, Wakes, Wounds } from "./blood-moon4-spikes";
import { type Rope, Ropes } from "./blood-moon4-ropes";

const R = 5.9, AHEAD = 8.6, HIGH = 7.2, NEAR = .90, RN = R * NEAR, G = 24;
const RAMP = [[.012, .0010, .0018], [.20, .008, .012], [.95, .045, .035], [2.5, .46, .20], [4.4, 2.5, 1.5]] as const, lerp = (a: number, b: number, k: number) => a + (b - a) * k, bell = (t: number, at: number, w: number) => Math.exp(-(((t - at) / w) ** 2));
const thump = (x: number) => x < -.05 ? 0 : Math.exp(-((x / .055) ** 2)) + .55 * Math.exp(-(((x - .19) / .075) ** 2)), Z = new THREE.Vector3(0, 0, 1), RIPS = 10, TIPS = 26;
const BASIS = (() => { const u = new THREE.Vector3(0, .5736, -.8192), c = new THREE.Vector3(0, .8192, .5736), r = new THREE.Vector3(1, 0, 0), a = 18 * Math.PI / 180, q = 15 * Math.PI / 180, up = u.clone().multiplyScalar(Math.cos(q)).addScaledVector(r, Math.sin(q)); return { n: up.clone().multiplyScalar(Math.cos(a)).addScaledVector(c, Math.sin(a)), s: r.clone().multiplyScalar(Math.cos(q)).addScaledVector(u, -Math.sin(q)), f: c.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, -Math.sin(a)) }; })();
const M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), W1 = new THREE.Vector3(), W2 = new THREE.Vector3(), W3 = new THREE.Vector3(), RIGHT = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, .5736, -.8192), EYE = new THREE.Vector3(0, .8192, .5736);

/** The rinds, the clot, the ropes and the light of r3; in the middle the heart alone. And the picture of the bones seen through the skin. */
class Womb4 extends Womb {
  readonly inside = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); spy: THREE.Scene | null = null; spyOn = false; private readonly px = new THREE.Vector2(); private readonly col = new THREE.Color();
  get uniforms() { return this.u as unknown as Record<string, THREE.IUniform>; } get caster() { return this.shades; } get casterLook() { return this.far; }
  /** `s`: seconds since the skin tore; `x`: since the burst. */
  bare(o: { s: number; x: number; mid: THREE.Vector3; r: number; power: number; foot: THREE.Vector3; sun: THREE.Color; sky: THREE.Color; dry: number }) {
    this.set(o.mid, o.r); const u = this.u; u.uH.value.set(o.mid.x, o.mid.y, o.mid.z, o.power * 30); u.uLine.value = Math.max(0, .30 * (1 - o.s / .10)); u.uSun.value.copy(o.sun); u.uSky.value.copy(o.sky); u.uDry.value = o.dry; u.uFoot.value.copy(o.foot);
    const live = o.s >= 0 && o.x < .20, sag = Math.max(0, o.s - .24), f = o.x < 0 ? sag : .24, low = .5 * 74 * Math.max(0, f - .01) ** 2, fly = Math.max(0, o.x); u.uFall.value = f; this.inner.copy(this.base).premultiply(M4.makeTranslation(0, -low, 0));
    M5.copy(this.base).premultiply(M4.makeTranslation(-o.mid.x, -o.mid.y, -o.mid.z)).premultiply(M4.makeScale(1 + 7 * fly, 1 + 7 * fly, 1 + 7 * fly)).premultiply(M4.makeTranslation(o.mid.x, o.mid.y, o.mid.z)); this.put("clot", M5, ease(o.s / .16), live && o.s < .16); const big = 1.75 * (1 - .15 * clamp((o.s - .28) / .1));
    M5.copy(this.base).multiply(M4.makeScale(big, big, big)).multiply(M4.makeTranslation(-HEART.x, -HEART.y, -HEART.z)); if (fly > 0) M5.multiply(M4.makeTranslation(HEART.x, HEART.y, HEART.z)).multiply(M4.makeScale(1 + 9 * fly, 1 + 9 * fly, 1 + 9 * fly)).multiply(M4.makeTranslation(-HEART.x, -HEART.y, -HEART.z)); this.put("heart", M5, clamp((fly - .10) / .10), o.s >= 0 && o.x < .20);
    // The skin snaps back like wet hide: each sheet shrinks to less than half, whips out sideways past the ball and is gone before the ball is looked at.
    LEAVES.forEach((l, i) => { const M = this.rind(i, o.s * 1.3, 0), k = 1 - .60 * ease(o.s / .10), go = 10.5 * (1 - Math.exp(-Math.max(0, o.s - .015) * 11)); W1.copy(l.mid).multiplyScalar(o.r).add(o.mid).applyMatrix4(M5.copy(M).multiply(this.back)); W2.copy(l.mid).addScaledVector(EYE, -l.mid.dot(EYE)); if (W2.lengthSq() < .02) W2.set(i % 2 ? .9 : -.9, 0, .3); W2.normalize(); M.premultiply(M4.makeTranslation(-W1.x, -W1.y, -W1.z)).premultiply(M4.makeScale(k, k, k)).premultiply(M4.makeTranslation(W1.x + W2.x * go, W1.y + W2.y * go - 9 * o.s * o.s, W1.z + W2.z * go)); this.put("p_" + l.name, M, ease((o.s - .10 - .05 * (i % 3)) / .15), o.s >= 0 && o.s < .36 && o.x < 0); });
    if (live && o.s < .10) this.webs.show(k => k < 0 ? this.inner : this.rinds[k]!, clamp(o.s / .10), f, low); else this.webs.mesh.visible = false; this.floor.position.set(o.foot.x, .05, o.foot.z); this.floor.visible = this.due = o.power > .01; this.mist.visible = false;
  }
  /** Before the skin tears: only where the heart is, for the bones that fly and those within. */
  feed(mid: THREE.Vector3, r: number, sun: THREE.Color, sky: THREE.Color) { this.set(mid, r); const u = this.u; u.uH.value.set(mid.x, mid.y, mid.z, 0); u.uSun.value.copy(sun); u.uSky.value.copy(sky); u.uDry.value = 0; }
  dispose() { this.inside.dispose(); this.cube.dispose(); this.depth.dispose(); this.fog.dispose(); this.table.dispose(); this.march.material.dispose(); releaseQuad(this.march); }
  override draw(r: THREE.WebGLRenderer, camera: THREE.Camera) {
    super.draw(r, camera); if (!this.spyOn || !this.spy || camera !== this.camera) return; this.spyOn = false; r.getDrawingBufferSize(this.px); const w = Math.ceil(this.px.x / 2), h = Math.ceil(this.px.y / 2), back = r.getRenderTarget(), alpha = r.getClearAlpha(), auto = r.autoClear; r.getClearColor(this.col); if (this.inside.width !== w || this.inside.height !== h) this.inside.setSize(w, h); r.setClearColor(0, 0); r.autoClear = true; r.setRenderTarget(this.inside); r.render(this.spy, camera); r.setRenderTarget(back); r.setClearColor(this.col, alpha); r.autoClear = auto;
  }
}

export class BloodMoon4 {
  readonly group = new THREE.Group(); ready = false; error: string | null = null; active = false; clock = 0; 
  private readonly tone: Tone = tone(RAMP, [[.016, .008, .009], [.10, .045, .045], [.34, .19, .18], [.85, .62, .60], [1.5, 1.3, 1.28]], [1, .56, .33], { value: NOISE.value ?? buildNoise() }); private readonly frame: ReturnType<typeof framePass>; private readonly air: ElementAir; private readonly grade: Grade; private readonly glass: LensWater;
  private readonly ball: Ball; private readonly womb: Womb4; private readonly spikes: Spikes; private readonly wakes: Wakes; private readonly wounds: Wounds; private readonly ropes: Ropes; private readonly uBare = { value: 0 }; private readonly uPale = { value: 0 }; private readonly pulled = new Set<number>(); private readonly limp = new THREE.Vector3(); private readonly cuts: Cuts; private readonly haze: Haze; private readonly tide: Tide; private readonly fans: Fans; private readonly fluid: MoonFluid; private readonly breath: Vapour; private readonly shaft: Shaft; private readonly smoke: Smoke; private readonly film: Film2; private readonly shade: Shadow; private readonly blast: Blast;
  private readonly print: Print; private readonly floor: Floor; private readonly sway = new Sway(); private readonly dark: Shades; private readonly bulb; private readonly flares: Flares; private readonly glint: Flares; private readonly fire: Sparks; private readonly ash: Sparks; private sword!: Sword;
  private readonly hero = new THREE.Vector3(); private readonly P0 = new THREE.Vector3(); private readonly P = new THREE.Vector3(); private readonly M = new THREE.Vector3(); private readonly M1 = new THREE.Vector3(); private readonly a = new THREE.Vector3(); private readonly b = new THREE.Vector3(); private readonly c = new THREE.Vector3(); private readonly d = new THREE.Vector3(); private readonly tu = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly q2 = new THREE.Quaternion();
  private readonly look: BallLook = { r: R, flow: 0, rim: 0, heart: 0, beat: 0, line: 0, gain: 0, t: 0 }; private readonly sun = new THREE.Color(0, 0, 0); private readonly sky = new THREE.Color(0, 0, 0); private readonly puff: SmokeLook = { r: 1, high: 1, ring: 0, wide: 3, roll: 0, light: 0, worn: 0, gain: 0, under: 0, seed: .3, red: 0, heart: 11 }; private readonly burst: BlastLook = { now: 0, run: 0, high: 0, front: 0, hot: 0, worn: 0, gain: 0, seed: .3, blood: 1 }; private readonly flip: [number, number, number] = [-9, 42, 0];
  private readonly ball4: Ball4 = { mid: new THREE.Vector3(), turn: new THREE.Quaternion(), size: 1, draw: 0 }; private readonly rips: { dir: THREE.Vector3; at: number }[] = []; private readonly chips: { kind: Kind; long: number; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; ax: THREE.Vector3; w: number; seed: number; lands: number; t0: number }[] = []; private readonly uSpy = { value: null as THREE.Texture | null }; private readonly uThin = { value: new THREE.Vector4() }; private readonly uTip = { value: Array.from({ length: TIPS }, () => new THREE.Vector4()) }; private readonly uRip = { value: Array.from({ length: RIPS }, () => new THREE.Vector4(0, 1, 0, 9)) };
  private seed = 1; private queued: number | null = null; private taken = false; private raised = false; private wet = false; private orders: [THREE.Object3D, number][] = []; private readonly struck = new Set<number>();  private readonly loaded: Promise<void>;

  constructor(parent: THREE.Object3D, readonly host: FilmHost, private readonly pins: MoonPins, private readonly reduced: boolean) {
    this.print = new Print(() => host.view?.direct() === true);
    this.bulb = host.lamp(0xff2a1c, 0, 60, 1.7);
    const g = this.group, T = this.tone; g.name = "blood-moon4"; g.visible = false; parent.add(g); this.frame = framePass(host.camera, T); const post = this.frame.pass.material; post.uniforms.uCap!.value = 5; post.vertexShader = post.vertexShader.replace("vUv = uv + uShake;", "vUv = (uv - .5) * (1. - 2. * max(abs(uShake.x), abs(uShake.y))) + .5 + uShake;"); this.air = new ElementAir(post, "blood", T.grain); // The shared kit has an older blood palette. Set the film's colours on this pass alone.
    (post.uniforms.uAirDark!.value as THREE.Vector3).set(.010, .0005, .0012);
    (post.uniforms.uAirBody!.value as THREE.Vector3).set(.105, .0052, .0068);
    (post.uniforms.uAirHot!.value as THREE.Vector3).set(1.05, .22, .11);
    (post.uniforms.uAirHow!.value as THREE.Vector4).set(.10, .34, 0, .35);
     this.grade = new Grade(post); this.glass = new LensWater(this.frame.pass as unknown as ConstructorParameters<typeof LensWater>[0], T.grain, { reduced }); host.mountPass(this.frame.pass);
    const glow = { body: Array.from({ length: 5 }, () => [.62, .012, .016]), hot: Array.from({ length: 5 }, () => [1.5, .20, .07]) };
    this.floor = new Floor(g, this.print, T.time, T.grain, glow, 17, a => lerp(12.4 * (1 + .13 * Math.sin(a * 2 + 2) + .11 * Math.sin(a * 7)), 4.9, ease((Math.sin(a) - .35) / .45)), 138); this.dark = new Shades(g, 60, 3);
    this.smoke = new Smoke(g, host.camera, T, 4.4); this.film = new Film2(g, T, 4.2); this.tide = new Tide(g, T, 6.9).deep(); this.film.u.uDeep.value = 1; this.fans = new Fans(g, T, 9.1); this.shade = new Shadow(g, T, 3.2); this.blast = new Blast(g, host.camera, T, 5.1); this.haze = new Haze(g, T, 7.8, BASIS); this.ball = new Ball(g, T, 8); this.womb = new Womb4(g, host.camera as THREE.PerspectiveCamera, T, 8); this.seeThrough();
    this.womb.uniforms.uBare = this.uBare; this.womb.uniforms.uPale = this.uPale; this.ropes = new Ropes(g, T, 8.95);
    this.spikes = new Spikes(g, this.womb.caster, this.womb.casterLook, this.womb.uniforms, 8.06); this.womb.spy = this.spikes.spy; this.wakes = new Wakes(g, this.womb.uniforms, 8.9); this.wounds = new Wounds(g, this.womb.uniforms, 4.5); this.fluid = new MoonFluid(g, host.camera, T, 9, 1500, 520, 5200); this.breath = new Vapour(g, T, 9.2, 520); this.cuts = new Cuts(g, T, 14); this.shaft = new Shaft(g, T, 9.6);
    this.flares = new Flares(g); const cold = new THREE.Group(); cold.name = "bm-cold"; g.add(cold); this.glint = new Flares(cold); this.fire = new Sparks(g); this.ash = new Sparks(g); bindTone(T, [g, this.frame.pass.scene]); bindTone(tone([[.004, .006, .012], [.05, .09, .16], [.30, .45, .75], [1.3, 1.7, 2.4], [4.2, 4.6, 5.2]], [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], [1, 1, 1], T.grain), [cold]); this.glint.mesh.material.uniforms.uTime = T.time; this.quiet(); this.bulb.name = "bm-lamp"; g.add(this.bulb);
    this.loaded = pickedSwords(["c064"], host.upload).then(async ({ swords }) => { await Promise.all([this.spikes.loaded, this.womb.loaded]); this.sword = swords[0]!; darkSteel(this.sword, "silver"); this.sword.material.uniforms.uRamp = { value: T.ramp }; this.sword.renderOrder = 15; this.sword.visible = false; g.add(this.sword); bindTone(T, [this.sword]); this.quiet(); this.ready = true; if (this.queued !== null) this.cast(); }).catch(e => { this.error = String(e); console.error("[blood-moon]", e); });
  }
  /** The skin of the moon lets the light of the heart and the shapes of the bones through where it is thin; points press it out; where a bone goes in a ripple runs over it. */
  private seeThrough() {
    const m = this.ball.skin.material, u = m.uniforms, fine = new THREE.SphereGeometry(1, 230, 150), g = this.ball.skin.geometry; g.setAttribute("position", fine.getAttribute("position")); g.setIndex(fine.index); u.tSpy = this.uSpy as THREE.IUniform; u.uThin = this.uThin; u.uTip = this.uTip; u.uRip = this.uRip; const own = `uniform vec4 uTip[${TIPS}], uRip[${RIPS}]; float push(vec3 n) { float s = 0.; for (int i = 0; i < ${TIPS}; i++) { float d = 1. - dot(n, uTip[i].xyz); if (d < .06) s += uTip[i].w * (.75 * exp(-d * 260.) + .25 * exp(-d * 70.)); } return s; } float ring(vec3 n) { float s = 0.; for (int i = 0; i < ${RIPS}; i++) { if (uRip[i].w > .7) continue; float a = acos(clamp(dot(n, uRip[i].xyz), -1., 1.)), d = a - uRip[i].w * 1.7; s += exp(-d * d * 190.) * exp(-uRip[i].w * 4.5) * cos(d * 26.) + .8 * exp(-a * a * 70.) * exp(-uRip[i].w * 9.); } return s; }`;
    const swap = (s: string, a: string, b: string) => { if (!s.includes(a)) throw Error("moon skin: " + a.slice(0, 40)); return s.replace(a, b); };
    m.vertexShader = swap(swap(m.vertexShader, "varying vec3 vW, vN, vD; vec3 at(", own + " varying float vTip; varying vec3 vW, vN, vD; vec3 at("), "+ .012 * uMore.x)", "+ .012 * uMore.x + push(n) + .016 * ring(n))").replace("vD = n; vId", "vTip = push(n); vD = n; vId").replaceAll("* .03", "* .018");
    m.fragmentShader = swap(swap(m.fragmentShader, "varying vec3 vW, vN, vD; uniform vec4 uPit", own.split("float push")[0] + "float ring(vec3 n)" + own.split("float ring(vec3 n)")[1] + " uniform sampler2D tSpy; uniform vec4 uThin; varying float vTip; varying vec3 vW, vN, vD; uniform vec4 uPit"), "// Light of the open heart on what is near it.", /* glsl */ `
        if (uThin.w > .01) { // uThin: 1 / size of the picture, light of the heart, how thin the skin is
          vec2 at9 = gl_FragCoord.xy * uThin.xy, sh = (viewMatrix * vec4(n - n0, 0.)).xy * .0035; vec4 s9 = vec4(0.); for (int i = 0; i < 9; i++) { float a9 = float(i) * 2.399; s9 += texture2D(tSpy, at9 + sh + vec2(cos(a9), sin(a9)) * sqrt(float(i) / 9.) * vec2(.0013, .0023)); } s9 /= 9.;
          float dh = length(cross(v, uCore.xyz - vW)), tight = smoothstep(.0, .05, vTip), thin = clamp(uThin.w * (1. - .28 * clot * (1. - tight)) * smoothstep(.05, .55, nv0) * (.80 + .45 * smoothstep(.35, .62, skein)) + .5 * tight * uThin.w, 0., .92); vec3 fire9 = uThin.z * (vec3(2.1, .40, .10) * exp(-dh * dh * 1.25) + vec3(.98, .021, .0115) * exp(-dh * dh * .085) + vec3(.105, .0024, .0022)); vec3 in9 = fire9 * pow(1. - s9.a, 1.5) + s9.rgb * uThin.z * .55; in9 *= (.68 + .50 * smoothstep(.36, .66, run)) * (1. - .35 * clot); c = mix(c, c * .55 + in9, thin); c += uThin.z * vec3(.80, .030, .013) * pow(tight, 4.) * .35; }
        { float g9 = ring(m); c += vec3(1.3, .085, .028) * max(0., g9) * (.35 + nv0) * .8; }`);
    m.needsUpdate = true;
  }
  get watch() { return this.clock; }
  private readonly low = { value: 0 };
  private readonly now = new THREE.Vector3();
  // Separate pictures use the local eye directly. No callbacks left on the play scene.
  private pictures(renderer: THREE.WebGLRenderer) {
    const camera = this.host.camera;
    this.smoke.half.draw(renderer, camera);
    this.blast.half.draw(renderer, camera);
    this.fluid.draw(renderer, camera);
    this.womb.draw(renderer, camera);
  }
  dispose() {
    this.clear(); this.print.dispose(); this.glass.dispose(); this.womb.dispose();
    this.smoke.half.dispose(); this.blast.half.dispose(); this.fluid.dispose();
    disposeTree([this.smoke.half.scene, this.blast.half.scene, this.fluid.scene, this.womb.caster, this.spikes.spy]);
  }
  prepareWater(renderer: THREE.WebGLRenderer) {
    this.print.ready(renderer); this.glass.prepare(renderer); inkForLow(this.group, this.low);
    const at = this.a.set(0, 0, 0), r = (k: number) => hash(k + .3);
    this.smoke.show(at, { ...this.puff, r: 9, high: 3, gain: 1, light: 1 }); this.blast.show(at, { ...this.burst, now: .1, run: 6, high: 4, hot: 1, gain: 1 }); this.film.show(at, { front: 12, deep: 1, inner: -5, flow: 1, silver: 0, gain: 1 }); this.tide.show(at, { r: 6, high: 3, over: .5, tear: 0, gain: 1, base: .3, now: 0, seed: .3 }); this.fans.show(this.b.set(0, 6, 0), RN, true); this.shade.show(at, 5, .5); this.b.set(0, 6, 0); this.womb.set(this.b, RN); this.womb.bind(r, 20); this.womb.bare({ s: .1, x: -1, mid: this.b, r: RN, power: 1, foot: at, sun: this.sun, sky: this.sky, dry: 0 }); this.spikes.begin(); for (const k of ["horn", "split", "shin", "rib", "thorn", "tusk", "great", "chip0", "chip1", "chip2"] as const) this.spikes.put(k, this.b, this.q.identity(), 2, 1, 1, 1, .2, .3); this.spikes.end(true); this.womb.spyOn = true; this.wakes.begin(); this.wakes.add(this.b, this.c.set(4, 6, 0), .4, .3, at, .1, 0, 1, 1); this.wakes.end(); this.ropes.list.length = 0; this.ropes.list.push({ foe: 0, at: 0, hold: .3, wide: .2, seed: .3, swing: new THREE.Vector3(1, 1, 0), foot: new THREE.Vector3(5, 0, 0) }); this.ropes.show(.2, this.b, 4, 1, true); this.ropes.list.length = 0; this.wounds.clear(); this.wounds.add(0, 0, -1, 1, this.c, 1, r); this.wounds.flush(); this.wounds.show(0, 0);
    this.haze.show(this.b, 5, 1, 1); this.cuts.show(LAST.at + .02, this.b, RN, .3); this.shaft.show(at, 8, 1); this.fluid.clear(); this.fluid.thread(3, 3, -.4, 1, .2, r); this.fluid.drop(-.1, 0, 3, 0, 4, 2, 1, .5, .3, 12, 1, 3); this.fluid.flush(); this.pour(0, true); this.breath.clear(); this.breath.add(-.1, 0, 2, 0, 0, 1, 0, 1, 1, .3, 1, 1); this.breath.flush(); this.breath.show(); this.pictures(renderer); this.clear();
  }
  private hide() { for (const x of [this.ball, this.womb, this.spikes, this.wakes, this.ropes, this.wounds, this.cuts, this.haze, this.tide, this.fans, this.fluid, this.breath, this.shaft, this.smoke, this.film, this.shade, this.blast, this.floor]) x.hide(); this.dark.mesh.visible = false; if (this.sword) this.sword.visible = false; this.bulb.intensity = 0; }
  clear() { this.drops = undefined; this.queued = null; this.active = this.group.visible = this.frame.pass.enabled = false; this.frame.still(); this.frame.pass.material.uniforms.uCast!.value = 0; this.tone.floor.setRGB(1, .56, .33); this.air.off(); this.grade.off(); this.glass.clear(); this.glass.fade(0); this.host.dim(1); this.hide(); this.fire.clear(); this.ash.clear(); this.fluid.clear(); this.breath.clear(); this.wounds.clear(); this.sway.stop(); for (const [o, n] of this.orders) o.renderOrder = n; this.orders = []; this.pulled.clear(); this.ropes.list.length = 0; this.grade.blood(0); this.clock = 0; this.pins.stop(); this.uThin.value.set(0, 0, 0, 0); this.womb.spyOn = false; for (const q of this.uRip.value) q.w = 9; this.taken = this.raised = this.wet = false; }
  private quiet() { this.group.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (!m || Array.isArray(m) || m.blending !== THREE.AdditiveBlending) return; m.blending = THREE.CustomBlending; m.blendSrc = m.premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }); }
  private n(k: number) { return this.reduced ? k >> 1 : k; }

  // ── The one clock ──
  private beat(t: number) { let k = 0; BEATS.forEach((b, i) => { k += [.6, .8, 1][i]! * thump(t - b); }); return k; }
  private full(t: number) { return .30 * ease((t - BEATS[0]) / .40) + .32 * ease((t - BEATS[1]) / .38) + .38 * ease((t - BEATS[2]) / .40); }
  private moon(t: number, out = this.M): number {
    const { P0: P } = this, x = clamp(t / .95), k = 1 - (1 - x) ** 2.2; let near = 0; BEATS.forEach((b, i) => { const z = t - b; if (z > 0) near += [.30, .32, .38][i]! * (1 - Math.exp(-z * 7) * Math.cos(z * 9)); }); near = Math.max(near, 0) * .80 + .20 * ease((t - .75) / 1.9);
    out.set(P.x, lerp(-11, 8.8, k) - (8.8 - HIGH) * near + .10 * Math.sin(t * 1.3), P.z + lerp(-25, -4.8, k ** .9) + 4.8 * near); return lerp(4.5, R, this.full(t)) * (1 + .030 * this.beat(t)) * this.nearer(out, lerp(1, NEAR, ease(t / 1.1)));
  }
  private nearer(p: THREE.Vector3, k: number) { const e = this.host.camera.position; p.sub(e).multiplyScalar(k).add(e); return k; }
  private shove(t: number, out: THREE.Vector3) { out.set(0, 0, 0); CUTS.forEach((c, i) => { const x = t - c.at - c.takes * .45; if (x > 0 && x < .6) out.addScaledVector(c.s, (i === CUTS.length - 1 ? .95 : .30 + .02 * i) * Math.exp(-x * 8) * Math.sin(Math.min(x * 26, 40))); }); return out; }
  private readonly lines = (i: number): readonly [number, number] => { const c = CUTS[i]!, x = this.clock - c.at; return x < 0 ? [-99, 0] : [x > c.takes ? 99 : head(c, this.clock), Math.max(1e-3, x - c.takes * .5)]; };
  /** The ball of bones: it turns like a lock, a click after every beat, stands while it is cut, and turns slowly when it hangs bare. */
  private stand(t: number, B = this.ball4) { const r = this.moon(Math.min(t, GO), B.mid); if (t > GO) this.shove(Math.min(t, TEAR), B.mid).add(this.M1); B.size = t < GO ? r / RN : 1; let a = .30 * Math.min(t, HUSH) + .55 * Math.max(0, Math.min(t, BURST) - TEAR + .05); BEATS.forEach(b => { a += .32 * ease((t - b - .28) / .14); }); B.turn.setFromAxisAngle(W3.set(.32, .93, .16).normalize(), a); B.draw = ease((t - BURST + .13) / .10); return B; }

  /** The bones: first which way each will shoot, then its place in the ball, then where it was torn from. */
  private pack(r: (k: number) => number) {
    const { M1, P } = this, L = this.spikes.list, f = this.host.targets, eye = this.host.camera.position; L.length = 0; this.rips.length = 0; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), B = this.stand(BURST), back = B.turn.clone().invert(), dirs: THREE.Vector3[] = []; let k = 3000;
    const foes: { i: number; x: number; z: number; far: number; mid: number; tier: number }[] = []; for (let i = 0; i < f.size; i++) if (f.alive(i)) { const x = f.x(i), z = f.z(i), b = { mid: f.midY(i), tier: f.tier(i) }; foes.push({ i, x, z, far: Math.hypot(x - P.x, z - P.z), mid: b?.mid ?? .6, tier: b?.tier ?? 0 }); }
    // The ropes: with every heartbeat more foes, never two of one beat side by side.
    { const list = this.ropes.list; list.length = 0; BEATS.forEach((b, i) => { const mine: Rope[] = []; for (const e of foes.filter(q => q.far < 20 && q.tier < 4).map((e, j) => ({ e, o: r(700 + i * 90 + j) + .012 * e.far })).sort((p, q) => p.o - q.o).map(q => q.e)) { if (mine.length >= [9, 13, 17][i]!) break; if (mine.some(q => Math.hypot(q.foot.x - e.x, q.foot.z - e.z) < 1.25)) continue; k += 37; const side = r(k) > .5 ? 1 : -1, d = Math.max(1, e.far); mine.push({ foe: e.i, at: b - .06 + .16 * r(k + 1), hold: .30 + .20 * r(k + 2), wide: .17 + .11 * r(k + 3), seed: r(k + 4), foot: V(e.x, e.mid * 1.1, e.z), swing: V(-(e.z - P.z) / d, 0, (e.x - P.x) / d).multiplyScalar(side * (.8 + 1.8 * r(k + 5))).setY(.6 + 2.0 * r(k + 6)) }); } list.push(...mine); }); }
    const make = (kind: Kind, long: number, thick: number, way: THREE.Vector3, tipAt: number): Spike => { k += 31; const dir = way.clone().applyQuaternion(back).normalize(), roll = new THREE.Quaternion().setFromAxisAngle(Z, TAU * r(k)); dirs.push(dir); const s: Spike = { kind, long, thick, shatter: Infinity, seed: r(k + 1), from: V(), go: 0, home: 1, swing: V(), dir, root: tipAt - long, off: V(), q0: new THREE.Quaternion().setFromUnitVectors(Z, dir).multiply(roll), out: 0, cut: 99, at: .035 * r(k + 2), way: way.clone(), v: 29 + 16 * r(k + 3), end: V(), stand: way.clone(), T: 0, bury: 0, foe: -1, p0: V(), qb: new THREE.Quaternion(), q1: new THREE.Quaternion().setFromUnitVectors(Z, way).multiply(roll), spin: 0, gone: 0, grow: 0, now: long, up: 0, spot: V(), p: V(), q: new THREE.Quaternion(), on: true, past: -1 }; L.push(s); return s; };
    /** Its point goes into the stones at (x, z), or through foe j. */
    const aim = (s: Spike, x: number, z: number, foe: boolean, up: number) => { const at = V(x, 0, z), way = at.clone().sub(M1).normalize(); s.way.copy(way); s.stand.copy(way).setY(way.y * (foe ? .78 : 1.15) - (foe ? .02 + .22 * r(k + 9) : .15 + .25 * r(k + 9))); s.stand.x = s.stand.x * 1.25 + (s.stand.x > 0 ? .20 : -.20) * r(k + 10); s.stand.z = Math.max(-.12, Math.min(.42, s.stand.z)); s.stand.y = Math.min(foe ? -.50 : -.62, s.stand.y); s.stand.normalize(); const all = s.long * (1 + s.grow); s.end.copy(at).addScaledVector(s.stand, all * (foe ? .10 + .05 * r(k + 11) : .17 + .12 * r(k + 11))); if (foe) { s.foe = 1; s.up = Math.min(up, all * .66); s.spot.copy(at).addScaledVector(s.stand, -s.up); } s.T = Math.max(.07, s.end.distanceTo(M1) - s.root - s.long) / s.v; s.q1.setFromUnitVectors(Z, way).multiply(new THREE.Quaternion().setFromAxisAngle(Z, s.seed * TAU)); };
    const MID = ["horn", "split", "tusk", "thorn", "shin", "rib", "horn", "split"] as const, SMALL = ["shin", "thorn", "horn", "tusk", "rib"] as const;
    // Three great bones pass the eye before the field of 45.
    for (const [x, y, z] of [[3.3, .3, -1.2], [-3.6, -.6, -1.0], [.9, 3.0, -2.6]] as const) { const way = V(eye.x + x, eye.y + y, eye.z + z).sub(M1).normalize(), s = make("great", 4.6 + 1.2 * r(k), 1.15, way, 5.2); s.v = 58 + 6 * r(k + 1); s.at = 0; s.off.set(.5 * (r(k + 2) - .5), .5 * (r(k + 3) - .5), .5 * (r(k + 4) - .5)); s.spin = .5; }
    // The film recorded z with the hero at +3. Strike offsets are relative to the blast centre.
    for (const [i, strike] of stakes.entries()) {
      const [, , , length, pierced] = blows[i]!;
      const gx = P.x + strike.x, gz = P.z + strike.z;
      const near = i >= 7 && i < 20, j = i - 7;
      const kind = i < 7 ? "great" : near ? (["horn", "great", "tusk", "horn", "split"] as const)[j % 5]! : MID[Math.floor(r(k + 5) * MID.length)]!;
      const long = i < 7 ? 4.4 : near ? 3.9 + .5 * r(k + 6) : length / 1.12;
      const s = make(kind, long, i < 7 ? 1.25 : near ? .86 + .22 * r(k + 7) : 1.05 + .30 * r(k + 7),
        V(gx, 0, gz).sub(M1).normalize(), i < 7 ? 4.95 : near ? 4.7 + .45 * r(k + 8) : 4.3 + .7 * r(k + 8));
      s.grow = length / long - 1;
      if (i < 7) s.at = .01;
      aim(s, gx, gz, !!pierced, near ? 2.1 + 1.3 * r(k + 13) : 1.1 + .7 * r(k + 13));
      s.T = strike.at - BURST - s.at;
      s.shatter = strike.until;
      if (!pierced) { s.up = Math.min(2.5, length * .45); s.spot.set(gx, 0, gz).addScaledVector(s.stand, -s.up); }
    }
    // Loose splinters fly out without creating extra strikes.
    const best = V(), fill = (n: number, go: (way: THREE.Vector3, i: number) => void) => { for (let i = 0; i < n; i++) { let top = -9; for (let c = 0; c < 14; c++) { k += 3; const y = 2 * r(k) - 1, a = TAU * r(k + 1), q = Math.sqrt(1 - y * y); v0.set(q * Math.cos(a), y, q * Math.sin(a)); let near = 9; for (const d of dirs) near = Math.min(near, 1 - d.dot(v0)); if (near > top) { top = near; best.copy(v0); } } go(best.clone().applyQuaternion(B.turn), i); } }, v0 = V(), loose = (s: Spike) => { const w = s.way; if (w.dot(EYE) < .75) { w.y = w.y * .30 - .02; w.normalize(); } s.q1.setFromUnitVectors(Z, w); s.spin = (r(k + 17) - .5) * 5; };
    fill(30, () => { const s = make(MID[Math.floor(r(k + 5) * MID.length)]!, 2.7 + 1.5 * r(k + 6) ** 1.2, 1.25 + .65 * r(k + 7), best.clone().applyQuaternion(B.turn), 3.9 + 1.2 * r(k + 8)); loose(s); });
    fill(24, () => { const s = make(SMALL[Math.floor(r(k + 5) * SMALL.length)]!, 1.2 + .6 * r(k + 6), 1.7 + .7 * r(k + 7), best.clone().applyQuaternion(B.turn), 2.3 + .9 * r(k + 8)); s.v = 28 + 18 * r(k + 9); loose(s); });
    // Ribs and long bones that lie across and hold them: the weave the light comes through.
    for (let i = 0; i < 12; i++) { k += 19; const y = 1 - 2 * (i + .5) / 12, a = i * 2.39996, q = Math.sqrt(1 - y * y), n = V(q * Math.cos(a), y, q * Math.sin(a)), side = V(r(k) - .5, r(k + 1) - .5, r(k + 2) - .5).cross(n).normalize(), s = make(i % 3 ? "rib" : "shin", 1.7 + .7 * r(k + 3), 1.2, n.clone().applyQuaternion(B.turn), 2.1); const X = n.clone().negate(), Y = V().crossVectors(side, X); s.q0.setFromRotationMatrix(M4.makeBasis(X, Y, side)); s.off.copy(n).multiplyScalar(1.25 + .35 * r(k + 4)).addScaledVector(side, -s.long * .5); s.root = 0; s.dir = n.clone().multiplyScalar(1e-3); s.way.y = s.way.y * .7 - .1; s.way.normalize(); s.spin = 9 * (r(k + 5) - .5); s.v = 20 + 14 * r(k + 6); }
    // Through which cut a point comes; where each was torn from.
    L.forEach((s, i) => { k += 17; const d = s.dir.clone().applyQuaternion(this.stand(GO + .5).turn).normalize(); if (s.long > 1.6 && s.root > 0) CUTS.forEach(c => { if (Math.abs(d.dot(c.n) - c.d) < .115 && s.cut > 50) { s.cut = c.at + c.takes * .6 + .02 + .05 * r(k); s.out = Math.max(0, RN * 1.03 + .40 + .75 * r(k + 1) - s.root - s.long); } }); const wave = i % 7 < 2 ? 0 : i % 7 < 4 ? 1 : 2, mine = this.ropes.list.filter(q => q.at > BEATS[wave]! - .2 && q.at < BEATS[wave]! + .3), a = TAU * r(k + 3), rr = 5 + 12 * r(k + 4); if (mine.length && r(k + 5) < .84) { const q = mine[Math.floor(i / 3 + r(k + 2)) % mine.length]!; s.from.copy(q.foot); s.go = q.at + .03 + .24 * r(k + 8) ** 1.6; s.swing.copy(q.swing).multiplyScalar(.85 + .35 * r(k + 10)); } else { s.from.set(P.x + rr * Math.cos(a), -.4, P.z + .75 * rr * Math.sin(a)); s.go = BEATS[wave]! - .06 + .30 * r(k + 8); s.swing.set(-(s.from.z - P.z), 0, s.from.x - P.x).normalize().multiplyScalar(1.5 + 3 * r(k + 10)).setY(1 + 3.5 * r(k + 11)); } s.home = Math.min(s.go + .54 + .26 * r(k + 9), HUSH + .22); });
    const b2 = this.stand(BURST); for (const s of L) placed(s, b2, BURST, s.p0, s.qb); for (const s of L) if (s.T) s.v = s.end.clone().addScaledVector(s.stand, -s.long * (1 + s.grow)).distanceTo(s.p0) / s.T;
  }

  cast() {
    const seed = 37;
    this.clear(); if (!this.ready) { this.queued = seed; return; } this.seed = seed; const h = this.host, { hero, P0, P, M1 } = this; hero.set(0, 0, 0); P0.set(hero.x, 0, hero.z - AHEAD); P.set(hero.x, 0, hero.z - STRIKES); const r = (k: number) => hash(seed * 17.3 + k * 1.31), v = this.c, w = this.d;
    M1.copy(P0).setY(HIGH); this.nearer(M1, NEAR); this.pack(r); this.womb.set(M1, RN); this.womb.bind(r, this.n(74)); const L = this.spikes.list;
    { const F9 = this.film; for (let i = 0; i < STONES; i++) F9.stone(i, 0, 999, .1); F9.stone(7, hero.x, hero.z, .9); L.filter(s => s.kind === "great" && s.T).slice(0, 6).forEach((s, i) => F9.stone(i, s.end.x, s.end.z, .55)); on(LAST, LAST.to, M1, RN, w); F9.stone(6, w.x, w.z, .6); this.tide.hero(hero.x, hero.z); }
    this.drops = this.prepareDrops(r);
    { const g = this.glass, asp = h.camera.aspect, on9 = (q: THREE.Vector3) => { v.copy(q).project(h.camera); return { x: .5 + v.x * .5, y: .5 + v.y * .5 }; }, me = on9(w.copy(hero).setY(1)); g.start(seed, asp); g.guard([{ x: me.x * asp, y: me.y, r: .085 }]); g.dry(BURST + 1.1); }
    this.sway.start(h.view?.world); this.pins.start(this.spikes.list.filter(s => s.T > 0)); this.active = this.group.visible = true; for (const q of [...(h.view?.actors() ?? []), ...(h.view?.props() ?? [])]) q.traverse(e => { const m = (e as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && !m.transparent) this.orders.push([e, e.renderOrder]); }); h.act(0, hero.x, hero.z - AHEAD); this.update(0);
  }

  // Work in film order. Even at the maximum 1/30 s step this finishes
  // before the first pull. A cancelled cast discards its remaining work.
  private drops?: Generator<void>;
  private *prepareDrops(r: (k: number) => number) {
    const { M1, P0, c: v, d: w } = this, L = this.spikes.list, T0 = (s: Spike) => BURST + s.at + s.T;
    let k = 1;
    // The jerk: blood spurts out of the foe after the rope.
    for (const q of this.ropes.list) { k += 47; w.copy(P0).setY(HIGH).sub(q.foot).normalize(); for (let j = 0; j < this.n(9); j++) { const a = TAU * r(k + j), g = 5 + 8 * r(k + 10 + j); this.fluid.drop(q.at + .05 * r(k + 20 + j), q.foot.x, q.foot.y, q.foot.z, g * w.x + 2.2 * Math.cos(a), g * w.y + 1.5, g * w.z + 2.2 * Math.sin(a), .05 + .12 * r(k + 30 + j) ** 2, r(k + 40 + j), G, .3); } }
    yield;
    // What each bone does where it is torn loose, and where it lands.
    for (const s of L) { k += 41; for (let q = 0; q < 4; q++) { const a = TAU * r(k + q), g = 1 + 3 * r(k + 5 + q); this.fluid.drop(s.go + .02, s.from.x, .15, s.from.z, g * Math.cos(a), 3 + 5 * r(k + 9 + q), g * Math.sin(a), .05 + .07 * r(k + 13 + q), r(k + 17), G, .3); }
      if (!s.T) continue; const at = T0(s), big = s.long * (1 + s.grow) * s.thick, dx = s.way.x, dz = s.way.z, hd = Math.hypot(dx, dz) || 1, gx = s.end.x - s.stand.x * (s.end.y / s.stand.y), gz = s.end.z - s.stand.z * (s.end.y / s.stand.y); this.wounds.add(gx, gz, at, .34 + .19 * big, s.way, s.foe >= 0 ? .9 : .4, q => r(k + 20 + q), s.kind === "great" ? 5 : s.up > 2 ? 4 : s.foe >= 0 ? 2 : 3);
      const n = s.foe >= 0 ? 15 : s.long > 1.6 ? 6 : 3, y0 = s.foe >= 0 ? .7 : .1; for (let q = 0; q < this.n(n); q++) { const a = Math.atan2(dz, dx) + (s.foe >= 0 ? 1.3 : 3) * (r(k + 60 + q) - .5) * 1.6, g = (s.foe >= 0 ? 4 : 2) + 9 * r(k + 80 + q); this.fluid.drop(at + .012 * r(k + 90 + q), gx - dx / hd * (s.foe >= 0 ? .9 : 0), y0, gz - dz / hd * (s.foe >= 0 ? .9 : 0), g * Math.cos(a), 2 + 7.5 * r(k + 100 + q), g * Math.sin(a), (.05 + .16 * r(k + 120 + q) ** 2) * (s.foe >= 0 ? 1.3 : .8), r(k + 140 + q), G, .15 + .5 * r(k + 141 + q)); } if (s.long > 1.6) for (let q = 0; q < 2; q++) this.breath.add(at + .01, gx, .3, gz, dx / hd * 4 + 4 * (r(k + 150 + q) - .5), 2 + 3 * r(k + 152 + q), dz / hd * 4 + 4 * (r(k + 154 + q) - .5), .40 + .35 * r(k + 156 + q), .5 + .5 * big * r(k + 158 + q), r(k + 160 + q), .16, .05); }
    yield;
    // The second burst, spear after spear from the middle outwards: blood and red mist out of each.
    for (const s of L) if (s.T && s.long > 1.6) { k += 43; const at = s.shatter; for (let q = 0; q < this.n(s.foe >= 0 ? 13 : 7); q++) { const a = TAU * r(k + q), g = 3 + 8 * r(k + 14 + q), u = r(k + 28 + q) * .8 * s.long; this.fluid.drop(at + .03 * r(k + 41 + q), s.end.x - s.stand.x * u, Math.max(.1, -s.stand.y * u), s.end.z - s.stand.z * u, g * Math.cos(a) + 5 * s.way.x, 2.5 + 7 * r(k + 55 + q), g * Math.sin(a) + 5 * s.way.z, .05 + .15 * r(k + 69 + q) ** 2, r(k + 83 + q), G, .2); } for (let q = 0; q < 2; q++) this.breath.add(at, s.end.x - s.stand.x * 1.6 * (q + .5), 1.2 + q, s.end.z - s.stand.z * 1.6 * (q + .5), 4 * s.way.x + 3 * (r(k + 97 + q) - .5), 1.5 + 2 * r(k + 99 + q), 4 * s.way.z + 3 * (r(k + 101 + q) - .5), .55 + .3 * r(k + 103 + q), 1.0 + .8 * r(k + 105 + q), r(k + 107 + q), .16, .05); }
    yield;
    // The blood that burst out with them: from the middle, on all sides, and it stays out.
    for (let j = 0; j < this.n(320); j++) { k += 13; const y = 2 * r(k) - 1, a = TAU * r(k + 1), q = Math.sqrt(1 - y * y), g = 11 + 21 * r(k + 2) ** 1.4, R9 = 2.2 + 2.0 * r(k + 3), big = r(k + 4) ** 2.6; v.set(q * Math.cos(a), y * .75, q * Math.sin(a)); if (Math.abs(v.dot(EYE)) > .62 && r(k + 8) < .85) continue; this.fluid.drop(BURST + .03 * r(k + 5), M1.x + v.x * R9, M1.y + v.y * R9, M1.z + v.z * R9, v.x * g, v.y * g + 1.5, v.z * g, .06 + .24 * big, r(k + 6), G, .10 + .25 * r(k + 7)); }
    for (let j = 0; j < this.n(56); j++) { k += 13; const y = 2 * r(k) - 1, a = TAU * r(k + 1), q = Math.sqrt(1 - y * y), g = 8 + 14 * r(k + 2); v.set(q * Math.cos(a), y, q * Math.sin(a)); this.breath.add(BURST + .02 * r(k + 3), M1.x + v.x * 3, M1.y + v.y * 3, M1.z + v.z * 3, v.x * g, v.y * g, v.z * g, .28 + .40 * r(k + 4), 1.0 + 1.6 * r(k + 5), r(k + 6), .08, .30); }
    yield;
    // While it hangs bare blood drips from the points.
    for (let j = 0; j < this.n(130); j++) { k += 9; const s = L[Math.floor(r(k) * L.length)]!, at = TEAR + .10 + .34 * r(k + 1); if (s.root <= 0) continue; const B = this.stand(at); placed(s, B, at, v, this.q); v.addScaledVector(w.copy(Z).applyQuaternion(this.q), s.long * (.35 + .63 * r(k + 2))); if (v.y > M1.y + 1.5) continue; this.fluid.drop(at, v.x, v.y, v.z, .6 * (r(k + 3) - .5), -1 - 3 * r(k + 4), .6 * (r(k + 5) - .5), .05 + .09 * r(k + 6) ** 2, r(k + 7), 40, .3); }
    // Breath: what the cuts drag with them.
    for (let j = 0; j < this.n(70); j++) { k += 9; const x = r(k), c9 = CUTS[Math.floor(r(k + 7) * CUTS.length)]!, go9 = 5 + 7 * r(k + 2); on(c9, lerp(c9.from, c9.to, x), M1, RN, w); this.breath.add(c9.at + c9.takes * x + .02, w.x, w.y, w.z, go9 * c9.s.x, go9 * c9.s.y - .5, go9 * c9.s.z, .35 + .45 * r(k + 4), .5 + .9 * r(k + 5), r(k + 6), .22, .10); } this.breath.flush(); this.fluid.flush(); this.wounds.flush();
    yield;
    // Splinters.
    this.chips.length = 0; for (let j = 0; j < this.n(330); j++) { k += 11; const y = 2 * r(k) - 1, a = TAU * r(k + 1), q = Math.sqrt(1 - y * y), g = 18 + 34 * r(k + 2), d = new THREE.Vector3(q * Math.cos(a), y * .8 - .05, q * Math.sin(a)).normalize(), v9 = d.clone().multiplyScalar(g), p = M1.clone().addScaledVector(d, 2.2 + 1.6 * r(k + 3)), vy = v9.y, lands = (vy + Math.sqrt(vy * vy + 2 * G * p.y)) / G; this.chips.push({ kind: (["chip0", "chip1", "chip2"] as const)[j % 3]!, long: .16 + .55 * r(k + 4) ** 2.2, p, v: v9, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(6 * r(k + 5), 6 * r(k + 6), 0)), ax: new THREE.Vector3(r(k + 7) - .5, r(k + 8) - .5, r(k + 9) - .5).normalize(), w: 10 + 30 * r(k + 10), seed: r(k + 11), lands, t0: 0 }); }
    yield;
    // And the splinters of the second burst: every spear breaks where it stands, from the middle outwards.
    for (const s of L) if (s.T && s.long > 1.6) for (let j = 0; j < this.n(5); j++) { k += 11; const u = (.15 + .16 * j) * s.long, a = TAU * r(k), g = 5 + 9 * r(k + 1), v9 = new THREE.Vector3(g * Math.cos(a) + 5 * s.way.x, 4 + 7 * r(k + 2), g * Math.sin(a) + 5 * s.way.z), p = s.end.clone().addScaledVector(s.stand, -u); p.y = Math.max(.2, p.y); const lands = (v9.y + Math.sqrt(v9.y * v9.y + 2 * G * p.y)) / G; this.chips.push({ kind: (["chip0", "chip1", "chip2"] as const)[j % 3]!, long: .45 + .75 * r(k + 3), p, v: v9, q: new THREE.Quaternion().setFromUnitVectors(Z, s.stand), ax: new THREE.Vector3(r(k + 7) - .5, r(k + 8) - .5, r(k + 9) - .5).normalize(), w: 8 + 18 * r(k + 10), seed: r(k + 11), lands, t0: s.shatter - BURST }); }
    yield;
    const spark = (s: Sparks, n: number, go: (q: number) => readonly number[]) => { for (let j = 0; j < this.n(n); j++) { const e = go(k += 14); s.emit(e[0]!, e[1]!, e[2]!, e[3]!, e[4]!, e[5]!, e[6]!, e[7]!, e[8]!, e[9]!, e[10]!, e[11]!, e[12]!, e[13]!); } };
    spark(this.fire, 420, q => { const x = r(q), g = r(q + 7), c = CUTS[g < .2 ? 0 : g > .74 ? CUTS.length - 1 : 1 + Math.floor((g - .2) / .54 * (CUTS.length - 2))]!, p = on(c, lerp(c.from, c.to, x), M1, RN, w), go = 10 + 16 * r(q + 1); return [c.at + c.takes * x, p.x, p.y, p.z, go * c.s.x + 4 * (r(q + 8) - .5), go * c.s.y + 4 * (r(q + 2) - .5), go * c.s.z + 5 * (r(q + 3) - .5), .20 + .35 * r(q + 4), .014 + .030 * r(q + 5) ** 2, 2.6, 6, .80 + .2 * r(q + 6), .6, .12]; });
    yield;
    spark(this.fire, 300, q => { const y = 2 * r(q) - 1, a = TAU * r(q + 1), n = Math.sqrt(1 - y * y), s = 18 + 40 * r(q + 2); return [BURST + .02 * r(q + 3), M1.x + 2 * n * Math.cos(a), M1.y + 2 * y, M1.z + 2 * n * Math.sin(a), s * n * Math.cos(a), s * y * .8, s * n * Math.sin(a), .30 + .55 * r(q + 4), .020 + .060 * r(q + 5) ** 2.4, 1.6, 10, .55 + .40 * r(q + 6), .6, .14]; });
    yield;
    const landed = L.filter(s => s.T && s.long > 1.6); if (landed.length) spark(this.fire, 330, q => { const s = landed[Math.floor(r(q) * landed.length)]!, a = TAU * r(q + 1), g = 4 + 12 * r(q + 2); return [T0(s) + .02 * r(q + 3), s.end.x, .15, s.end.z, g * Math.cos(a) + 5 * s.way.x, 3 + 11 * r(q + 4), g * Math.sin(a) + 5 * s.way.z, .25 + .45 * r(q + 5), .016 + .040 * r(q + 6) ** 2, 1.6, 16, .42 + .35 * r(q + 7), .8, .12]; });
  }
  private elapsed = 0;
  update(dt: number) {
    this.elapsed = dt;
    if (!this.active) return; const h = this.host, was = this.clock, next = was + dt, r60 = Math.round(next * 60) / 60, t = this.clock = Math.abs(next - r60) < 1e-9 ? r60 : next, passed = (s: number) => was < s && t >= s; if (t >= END) { this.clear(); return; }
    const { hero, P, M, a, b, frame, flares } = this, still = this.reduced ? .45 : 1, post = frame.pass.material.uniforms, beat = this.beat(t), full = this.full(t), x = t - BURST, e = t - WAVE, flash = this.flash(t), seed = this.seed * .37 % 1, lit = ease((t - SILVER) / .6), boom = x < 0 ? 0 : Math.exp(-x * 9); this.tone.time.value = t; frame.pass.enabled = true; frame.still(); flares.begin(); this.glint.begin(); this.hide();
    if (dt > 0 && this.drops?.next().done) this.drops = undefined;
    this.sway.begin();
    this.low.value = h.view?.direct() ? h.view.renderer.toneMappingExposure : 0;
    h.caster(this.now).setY(0);
    this.tide.hero(this.now.x, this.now.z); this.film.stone(7, this.now.x, this.now.z, .9);
    { const v = a.copy(this.now).setY(1.3).project(h.camera); (post.uHero!.value as THREE.Vector3).set(.5 + v.x * .5, .5 + v.y * .5, .045); }
    if (!this.taken && h.view) { this.taken = true; h.dim(1); this.print.take(h.view, h.camera, [this.group.parent, ...h.view.actors(), ...h.view.props()], h.daylight()); } if (!this.raised && t > .05) { this.raised = true; for (const [o] of this.orders) o.renderOrder = 6; }
    // ── Light of the hall, colour of the court ──
    const K = t < TEAR ? lerp(1, .36, ease((t - .05) / .6)) - .08 * full + .05 * beat - .06 * ease((t - HUSH) / .25) + .10 * flash : x < 0 ? lerp(.24, .15, ease((t - TEAR) / .15)) : lerp(.24, .31, ease(x / .7)) + .22 * boom + .36 * lit + .50 * ease((t - 7.9) / 1.0); h.dim(K); post.uDim!.value = Math.max(.12, Math.min(1, K)); post.uCast!.value = 0;
    if (t < SILVER) this.grade.set(P, seed, .985, 0, lerp(31, -7, clamp(.12 * ease(t / .7) + .88 * full)), .30 * (1 - full)); else this.grade.set(P, seed + .4, .985, 0, lerp(-6, 36, ease((t - SILVER) / 1.3)), 0); this.grade.warm(x > -.02 && t < SILVER ? 1 : 0); this.grade.blood(ease((t - .5) / .5) * (1 - lit)); this.uBare.value = x < 0 ? ease((t - TEAR + .02) / .04) : 1 - ease(x / .05); this.uPale.value = x > 0 ? ease(x / .05) : 0; this.grade.ivory(ease((t - HUSH) / .25) * (1 - ease((t - 8.3) / .5))); this.grade.silver(P, lerp(3, 17, ease((t - SILVER) / .8)), .95 * lit * (1 - ease((t - 8.3) / .7)));
    this.air.set(t, .90 / .86 * (t < HUSH ? .16 * ease(t / .8) : x < 0 ? .10 : .16 * fade(x, .3, 1.2)) * still, .08 + (x > 0 ? .16 * Math.exp(-x * 5) : 0), a.copy(P).setY(2.5), h.camera, x > 0 ? 1.1 * (1 - Math.exp(-x * 3)) : 0, 0, this.seed);
    { const k9 = full * (1 - ease((t - TEAR) / .16)); this.grade.grey(lerp(1.02, 1.45, k9), lerp(.985, .66, k9), lerp(1.03, .64, k9)); }
    if (t < TEAR) this.tone.floor.setRGB(1, .14, .09); else if (t < SILVER) { const k9 = x < 0 ? 0 : ease(x / .03) * (1 - ease((x - .1) / .35)); this.tone.floor.setRGB(1, lerp(.13, .46, k9), lerp(.085, .26, k9)); } else this.tone.floor.setRGB(.55, .85, 1.35);

    this.body(t, beat, full, lit); this.steel(t); this.foes(t); this.pour(t); if (!this.drops) this.breath.show(); if (x > 0) this.wounds.show(t, ease((t - BREAK - .22) / .55));
    // ── The flood behind the spears ──
    const run9 = tide(e); if (e > .02 && e < 1.6) { const tear = ease((e - .45) / .60); this.tide.show(P, { r: run9, high: 2.7 * ease(e / .13) * (1 - .55 * ease((e - .22) / .9)), over: Math.min(.55, .10 + .75 * e), tear, gain: 1, base: .30 * (1 - ease(e / .8)), now: e, seed: seed + .11 }); }
    if (e > .02 && t < 8.0) { const out = clamp((e - .22) / .95); this.film.show(P, { front: run9 - .5, deep: ease(e / .2) * (1 - .55 * ease((e - .35) / .9)), inner: lerp(-9, 34, out ** 1.2), flow: 19 * e - 3.0 * e * e, silver: lit, gain: .92 * (1 - ease((t - 7.3) / .4)) }); }
    { const S = this.puff, y = t - BREAK; S.seed = seed + .8; S.under = S.light = 0; if (x > .05 && x < 1.5) { const k9 = clamp(x / 1.5); S.ring = .35; S.wide = 5; S.r = 5 + 13 * (1 - Math.exp(-3 * x)); S.high = 1.6 + 1.0 * k9; S.roll = 3 + 2.5 * k9; S.red = 1; S.worn = .25 + .65 * k9; S.gain = .42 * ease((x - .05) / .12) * (1 - ease((x - .8) / .7)); this.smoke.show(a.copy(P).setY(0), S); } else if (y > .02 && y < 1.6) { const k9 = clamp(y / 1.6); S.ring = .5; S.wide = 5; S.r = 4 + 14 * (1 - Math.exp(-2.4 * y)); S.high = 2.0 + .8 * k9; S.roll = 2 + 3 * k9; S.red = 1; S.worn = .12 + .75 * k9; S.gain = .5 * ease(y / .10) * (1 - ease((y - .9) / .7)); this.smoke.show(a.copy(P).setY(0), S); } }
    // ── Lamps ──
    if (t < TEAR) { this.bulb.color.setRGB(1, .10, .065); this.bulb.position.copy(M); this.bulb.intensity = ((50 + 70 * full + 190 * beat) * (t < STILL ? 1 : .8) + 330 * flash) * ease(t / .8) * still; if (flash > .02) this.bulb.color.setRGB(1, lerp(.10, .80, flash), lerp(.065, .72, flash)); frame.lamp(0, a.copy(M).setY(Math.max(2, M.y - 2)), a, 13, (.20 + .42 * full + .8 * beat) * ease((t - .4) / .6)); }
    else if (x < 0) { const p = this.power(t); this.bulb.color.setRGB(1, .13, .06); this.bulb.position.copy(this.M1); this.bulb.intensity = 90 * p * still; frame.lamp(0, a.copy(this.M1).setY(4), b.copy(a), 12, .25 * p); }
    else { const y = Math.exp(-x * 1.5); this.bulb.color.setRGB(lerp(1, .52, lit), lerp(lerp(.045, .22, boom), .74, lit), lerp(lerp(.030, .10, boom), 1, lit)); this.bulb.position.copy(P).setY(lerp(lerp(3.4, this.M1.y, boom), 15, lit)); this.bulb.intensity = ((300 * boom + 90 * y + 330 * this.throb(t)) * (1 - lit) + 620 * lit * (1 - ease((t - 8.4) / .6))) * still; frame.lamp(1, a.copy(P).setY(3), a, 13, (1.0 * boom + .25 * y) * (1 - lit)); }
    // The flash of the heart as it is let go.
    if (x >= 0 && x < .30) { flares.add(0, this.M1, 15 + 34 * x, .9 * Math.exp(-x * 30)); if (x < .24) { flares.add(0, this.M1, 5.5 + 12 * x, 1.0 * (1 - x / .24)); flares.add(0, this.M1, 2.6 + 6 * x, 1.4 * (1 - x / .24)); } }
    this.ground(t, still, beat, full); this.sway.disc(t < .90 || t > 8.8 || !h.view);
    if (x > .10 && x < 1.5) { this.wet = true; const v = this.c.copy(this.M1).project(h.camera); this.glass.light(.5 + v.x * .5, .5 + v.y * .5, 1.4 * Math.exp(-x * 3)); this.glass.fade((x - .9) / .50); this.glass.update(t); } else if (this.wet && x >= 1.5) { this.wet = false; this.glass.clear(); }
    this.shaft.show(P, 9, lit * (1 - ease((t - 8.2) / .7)));
    // ── The picture itself ──
    if (t < GO) h.act(t < HUSH ? .25 * ease(t / HUSH) : lerp(.25, 1, ease((t - HUSH) / .3)), hero.x, hero.z - AHEAD); if (passed(GO)) h.release(P.x, P.z); BEATS.forEach((z, i) => { if (passed(z)) h.jolt([5, 8, 11][i]!, .24); }); CUTS.forEach((c, i) => { if (passed(c.at + c.takes)) h.jolt(i === CUTS.length - 1 ? 26 : i ? 4 + .5 * i : 7, i === CUTS.length - 1 ? .30 : .12); }); if (passed(BURST)) h.jolt(46, .9); if (passed(BREAK)) h.jolt(18, .5);
    if (!this.reduced && x > 0 && x < .6) { const s = (post.uShake as { value: THREE.Vector2 }).value; frame.jolt(t, 34 * Math.exp(-x * 5)); s.y += 30 / 1080 * Math.exp(-x * 8) * Math.cos(x * 38); }
    this.fire.flush(); this.ash.flush(); flares.end(); this.glint.end();
    if (h.view) this.pictures(h.view.renderer);
  }

  /** Before they burst the spears throb twice with red light. */
  private throb(t: number) { return bell(t, THROB - .22, .06) * .7 + bell(t, THROB, .07) + ease((t - BREAK + .14) / .13) * (1 - ease((t - BREAK - .1) / .4)); }
  private flash(t: number) { let k = 0; CUTS.forEach((c, i) => { const x = t - c.at - c.takes * .4; if (x > 0) k = Math.max(k, (i === CUTS.length - 1 ? 1 : .55) * Math.exp(-x * (i === CUTS.length - 1 ? 14 : 30))); }); return k; }
  /** The heart: it burns as the skin opens, beats once, goes white as all draws together, flashes, and is gone. */
  private power(t: number) { const s = t - TEAR, x = t - BURST; if (s < 0) return 0; if (x >= 0) return 3.4 * Math.exp(-x * 11) + .10 * Math.exp(-x * 1.6) * (1 - ease((x - .9) / .6)); return ease(s / .06) * (1.10 + .35 * Math.exp(-(((s - .17) / .05) ** 2)) + 1.1 * ease((x + .12) / .10)); }
  /** The moon and its bones. */
  private body(t: number, beat: number, full: number, lit: number) {
    const { M, M1, look: o, ball4: B, spikes: S, wakes: K, a, b, c } = this, L = S.list, x = t - BURST, night = x < 0 ? .72 * ease((t - .4) / .6) * (1 - .85 * ease((t - TEAR) / .06)) : 1.05 * ease((x + .01) / .06) + .35 * ease((x - .5) / .5), dead = ease((t - 8.2) / .5); o.r = R; o.flow = t; o.beat = beat; o.t = t; o.heart = .22 + .42 * full + .75 * beat; o.rim = .34 + .26 * full + .34 * beat; o.line = 1; o.gain = 1;
    this.sun.setRGB(lerp(.92 * night, .62, lit), lerp((x < 0 ? .60 : .77) * night, .74, lit), lerp((x < 0 ? .54 : .69) * night, .94, lit)).multiplyScalar(1 - .7 * dead); this.sky.setRGB(lerp(.085 * night, .16, lit), lerp(.020 * night, .21, lit), lerp(.024 * night, .32, lit)).multiplyScalar(1 - .7 * dead); this.stand(t); S.begin(); K.begin();
    if (t < TEAR) { o.r = this.moon(t); if (t > GO) { this.shove(t, M).add(M1); o.heart *= .85; } const tight = ease((t - 1.0) / 1.7), core = this.ball.u.uCore.value, thin = (.12 + .86 * tight) * ease((t - .9) / .5); core.set(M.x, M.y, M.z, 0); this.uSpy.value = this.womb.inside.texture; { const z = this.host.view?.renderer.getDrawingBufferSize(V2) ?? V2.set(1920, 1080); this.uThin.value.set(1 / z.x, 1 / z.y, (.45 + .55 * full + .45 * beat) * (1 - .25 * ease((t - HUSH) / .3)), thin); }
      { const tips = L.filter(s => s.long > 1.6 && s.root > 0 && t > s.home).map(s => { a.copy(s.dir).applyQuaternion(B.turn); return { s, k: a.dot(EYE) }; }).filter(q => q.k > -.15).sort((p, q) => q.s.root + q.s.long - p.s.root - p.s.long); for (let i = 0; i < TIPS; i++) { const q = tips[i], v = this.uTip.value[i]!; if (!q) { v.set(0, 1, 0, 0); continue; } a.copy(q.s.dir).applyQuaternion(B.turn); v.set(a.x, a.y, a.z, t > q.s.cut ? 0 : .085 * tight * clamp((q.s.root + q.s.long - 3.4) / 1.0) * ease((t - q.s.home) / .14) * (1 + .5 * beat)); } }
      this.ball.whole(M, this.tu.identity(), o, this.lines); this.haze.show(M, o.r, (.18 + .34 * full + .30 * beat) * ease(t / .8), 0); this.womb.feed(M, o.r, this.sun, this.sky); this.womb.spyOn = t > .9; for (const q of this.uRip.value) if (q.w < 9) q.w += this.elapsed;
      for (const s of L) { if (!flown(s, B, t)) continue; const far = s.p.distanceTo(M), wasOut = s.past !== 1; if (far < o.r && wasOut && t < s.home + .1) { s.past = 1; if (s.long > 1.3) { let old = 0; this.uRip.value.forEach((q, i) => { if (q.w > this.uRip.value[old]!.w) old = i; }); a.copy(s.p).sub(M).normalize(); this.uRip.value[old]!.set(a.x, a.y, a.z, 0); } } { const u9 = clamp((t - s.go) / (s.home - s.go)); S.put(s.kind, s.p, s.q, s.long * Math.max(.6, B.size) * lerp(.58, 1, ease((u9 - .15) / .75)), s.thick, .30, 0, 0, s.seed); } if (s.long > 1.1 && far > o.r * .9 && t < s.home) { const u = (t - s.go) / (s.home - s.go), d = b.copy(M).sub(s.from).normalize(); c.copy(s.p).addScaledVector(d, -(1.0 + 5.0 * u * u)); c.y = Math.max(.1, c.y); K.add(s.p, c, s.long * .13, s.seed, a.copy(s.swing).multiplyScalar(-.18), .30 * (1 - u), 0, .15, ease(u * 6)); } } this.ropes.show(t, M, o.r, .5 + .5 * full + .7 * beat); S.end(true); K.end(); return; }
    // ── Bare, and let go ──
    this.womb.bare({ s: t - TEAR, x, mid: M1, r: RN, power: this.power(t), foot: this.P, sun: this.sun, sky: this.sky, dry: lit }); M.copy(M1);
    if (x < 0) { for (const s of L) { placed(s, B, t, s.p, s.q); S.put(s.kind, s.p, s.q, s.long, s.thick, .34, .5 * ease((x + .14) / .12), 0, s.seed); } this.haze.show(M1, RN * .74, .50 + .5 * ease((x + .12) / .10), 0); S.end(false); K.end(); return; }
    const throb = this.throb(t); for (const s of L) { s.on = true; const past = shot(s, x); const go = s.v * Math.max(0, x - s.at); if (!s.on) continue; const worn = s.T ? clamp((t - s.shatter) / .30) : 0, hot = past < 0 ? .30 * Math.exp(-x * 5) : throb * .8 + .5 * Math.exp(-past * 7); S.put(s.kind, s.p, s.q, s.now, s.thick, s.v > 55 ? 1.35 : past < 0 ? .36 : .46, hot, worn, s.seed);
      // The second burst: three thick ropes of blood and a flash out of every spear, from the middle outwards.
      { const y2 = t - s.shatter; if (s.T && s.long > 1.6 && y2 > 0 && y2 < .52) { c.copy(s.end).addScaledVector(s.stand, -.45 * s.now); this.flares.add(0, c, 1.5 + .28 * s.now, .40 * Math.exp(-y2 * 20)); for (let q = 0; q < 3; q++) { const a9 = TAU * ((s.seed * 7 + q / 3) % 1), run = (1.8 + s.now * 1.15) * (1 - Math.exp(-y2 * 8)), lag = clamp(y2 / .40); W2.set(Math.cos(a9) + .7 * s.way.x, .35 + .6 * ((s.seed * 13 + q * .37) % 1), Math.sin(a9) + .7 * s.way.z).normalize(); a.copy(c).addScaledVector(W2, run); a.y -= 7 * y2 * y2; b.copy(c).addScaledVector(W2, run * lag * .8); K.add(a, b, .16 + s.now * .055, (s.seed + q * .31) % 1, W1.set(0, -.4 - 2 * y2, 0), clamp(y2 / .44) ** 1.15, 0, 1.1 * Math.exp(-y2 * 5), 1); } } }
      if (x < s.at || worn > 0) continue; const torn = past < 0 ? 0 : past / .34, long = Math.min(go, s.v * (s.long > 5 ? .19 : .13)) * (past < 0 ? 1 : 1 - .5 * clamp(torn)); if (torn >= 1 || long < .3) continue; b.copy(Z).applyQuaternion(s.q); c.copy(s.p).addScaledVector(b, s.long * .30); const wide = s.long * s.thick * (s.long > 5 ? .085 : .100) + .05; a.copy(s.p).addScaledVector(s.way, -long); K.add(c, a, wide, s.seed, W1.set((s.seed - .5) * .16 * long, -.10 * long - (past > 0 ? 3 * past : 0), ((s.seed * 7) % 1 - .5) * .16 * long), clamp(torn), 0, .9 * Math.exp(-x * 5), 1); if (s.long > 1.6 && past < 0) { c.copy(s.p).addScaledVector(b, s.long * 1.06); a.copy(s.p).addScaledVector(b, -s.long * .25); K.add(c, a, s.long * s.thick * .085, s.seed, W1.set(0, 0, 0), 0, 1, Math.exp(-x * 3), .45 * ease((x - s.at) / .04)); } }
    for (const q of this.chips) { const x9 = x - q.t0; if (x9 < 0) continue; const y = Math.min(x9, q.lands), fall = x9 > q.lands ? 1 : 0, drag = (1 - Math.exp(-1.2 * y)) / 1.2; a.copy(q.p).addScaledVector(q.v, drag); a.y = fall ? .05 : Math.max(.05, a.y - .5 * G * y * y); this.q.setFromAxisAngle(q.ax, q.w * y).multiply(q.q); S.put(q.kind, a, this.q, q.long, 1.1, .4, .9 * Math.exp(-x9 * 6), clamp((x9 - q.lands - .10 - q.seed * .35) / .22), q.seed); }
    S.end(false); K.end();
  }
  private pour(t: number, all = false) { if (!all && t < BEATS[0] - .12) return; const x = t - BURST; this.fluid.show({ moon: t >= TEAR ? this.M1 : this.M, r: t >= TEAR ? RN : this.moon(Math.min(t, GO), this.c), upper: this.M1, s: BASIS.s, f: BASIS.f, slide: 0, lamp: x < 0 ? this.c.copy(this.P).setY(3) : this.c.copy(this.M1), power: x < 0 ? .8 : .30 * Math.exp(-x * 6) + .30 * Math.exp(-x) + .08 + .55 * bell(t, BREAK + .24, .22), fall: 0, drain: this.P, threads: all || t < HUSH + .25, bridges: all, gain: 1 - ease((t - 8.6) / .3) }); }
  private ground(t: number, still: number, beat: number, full: number) {
    const { P, M, a, b } = this, dim = this.host.daylight(), x = t - BURST, e = t - WAVE, quiet = 1 - ease((t - HUSH) / .35), back = t - BREAK;
    if (x < .02) { const on9 = ease((t - BEATS[0] + .02) / .25); this.floor.show(P, { dim, heave: (.16 + .42 * full + .40 * beat) * on9 * (.35 + .65 * quiet) * still, loft: (.55 * full + .55 * beat) * on9 * quiet * still, run: .15 + .95 * full + .3 * on9, glow: (.05 + .12 * full + .25 * beat) * on9, seam: (.05 + .10 * full) * on9, lamp: a.copy(M).setY(Math.max(2, M.y - 3)), shine: .35, sun: this.bulb }); }
    else { const open = 1 - Math.exp(-x * 16), mend = clamp((t - MEND) / 1.05), g = this.flip; g[0] = x > .05 ? 1.4 + 40 * (x - .05) : -9; g[2] = 0; this.floor.show(P, { dim, heave: .11 * open * still, crater: .10 * open * still, loft: (.30 * Math.exp(-x * 5.0) + (back > 0 ? .16 * Math.exp(-back * 5) : 0)) * still, run: 1.4, flip: g, shine: .10 + .25 * ease((t - SILVER) / .6), glow: .10 * Math.exp(-x * 2.2) + .14 * this.throb(t) + .16 * fade(t, 7.4, .6), seam: .10 * Math.exp(-x * 1.5) + .14 * this.throb(t) + .20 * fade(t, 7.4, .6), wet: e > .3 ? clamp(.42 * ease((e - .3) / .4) * (1 - ease((t - 7.1) / .8))) : 0, stain: e > .25 ? .10 * ease((e - .25) / .4) * (1 - ease((t - 7.6) / .8)) : 0, lamp: b.copy(P).setY(t > SILVER ? 9 : 3), shore: t < MEND ? 99 : 17 - 20 * mend ** .85, sun: this.bulb }); }
    if (x < 0) { let run = -9, kick = 0; BEATS.forEach((z, i) => { const y = t - z; if (y > 0 && y < .5) { run = 34 - y * 60; kick = -[.18, .26, .36][i]! * fade(y, .25, .25); } }); this.sway.step(P, t, -(.05 + .22 * full + .10 * beat) * quiet * ease(t / .5) * still, 20, run, kick * still); this.dark.show(this.sway, a.copy(M).setY(Math.max(3, M.y)), .85 * ease((t - .5) / .5), 5); }
    else { this.sway.step(P, t, 0, 28, 1 + 42 * x, 1.05 * still, 0, .45, 42); if (x < 1.1) this.dark.show(this.sway, a.copy(this.M1), .9 * fade(x, .2, .8), 4.5); else if (t > SILVER) this.dark.show(this.sway, a.copy(P).setY(14), .55 * ease((t - SILVER) / .6) * (1 - ease((t - 8.3) / .6)), 9); }
  }
  /** The sword as in r3: glint, nine blows, the last stands it in the stones. */
  private steel(t: number) {
    if (t < GLINT) return; const { sword: S, M1, a, b, c, d, frame } = this, m = S.material.uniforms, eye = this.host.camera.position, LONG = 7.6 * NEAR, first = CUTS[0]!, rest = Math.max(0, t - STILL), gone = ease((t - SHAKE - .42) / .45), flick = t > SHAKE ? Math.exp(-(t - SHAKE) * 7) * Math.sin((t - SHAKE) * 34) : 0; if (gone >= 1) return; let hot = 1, i = -1; CUTS.forEach((q, j) => { if (t >= q.at) i = j; });
    if (i < 0) { on(first, first.from - .9 * ease((t - GLINT) / (GO - GLINT)), M1, RN, c); const turn = .60 * (1 - ease((t - GO + .025) / .025)); d.copy(first.s).multiplyScalar(Math.cos(turn)).addScaledVector(a.set(0, .5736, -.8192), Math.sin(turn)).normalize(); hot = .25 * ease((t - GLINT) / .1); }
    else { const q = CUTS[i]!, end = q.at + q.takes, next = CUTS[i + 1]; if (t <= end || !next) { on(q, t <= end ? head(q, t) : q.to, M1, RN, c); heads(q, t <= end ? head(q, t) : q.to, d); } else { const k = (t - end) / (next.at - end), k2 = k * k, k3 = k2 * k, reach = 3.2; on(q, q.to, M1, RN, a).multiplyScalar(2 * k3 - 3 * k2 + 1); on(next, next.from, M1, RN, b).multiplyScalar(3 * k2 - 2 * k3); c.copy(a).add(b).addScaledVector(q.s, reach * (k3 - 2 * k2 + k) * 2).addScaledVector(next.s, reach * (k3 - k2) * 2); heads(q, q.to, a); heads(next, next.from, b); const w = Math.acos(Math.max(-1, Math.min(1, a.dot(b)))), h = ease(k); d.copy(a).multiplyScalar(Math.sin((1 - h) * w) / Math.sin(w)).addScaledVector(b, Math.sin(h * w) / Math.sin(w)).normalize(); hot = .55 + .45 * Math.exp(-(t - end) * 14); }
      if (rest > 0) { hot = Math.exp(-rest * 4); const sway = .055 * Math.exp(-rest * 7) * Math.sin(rest * 55) + .30 * flick; d.applyAxisAngle(a.set(.2, 0, 1).normalize(), sway + .06); } }
    layBlade(S, c, d, LONG, eye); S.scale.set(LONG * .95, LONG, LONG * .95); S.visible = true;
    m.uCold!.value = 1; m.uLit!.value = .2; m.uSurge!.value = .10 + .8 * hot; m.uMelt!.value = .85 * hot; m.uGlow!.value = .8 + .5 * hot; m.uPulse!.value = 0; m.uStill!.value = 0; m.uCool!.value = 0; m.uErode!.value = 0; m.uAsh!.value = gone; m.uAhead!.value = 4; m.uBody!.value = 5; m.uSeed!.value = 1.7;
    const g = bell(t, GLINT + .10, .055) + .35 * bell(t, GO - .03, .03) + .8 * bell(t, LAST.at - .03, .03); if (g > .01) { b.copy(c).addScaledVector(d, LONG * .30); this.glint.add(1, b, 2.6, 1.5 * g, 1, .2); this.glint.add(3, b, 4.0, 1.1 * g, 1, .6); this.glint.add(0, b, 4.5, .5 * g); }
    if (t < GO || t > STILL + .6) return; if (t < BURST) { this.cuts.show(t, M1, RN, this.seed * .37 % 1); this.fans.show(M1, RN, t < TEAR); } const q = CUTS[i]!, x = t - q.at, h = head(q, t); if (x < q.takes + .10) { const k = 2.6 * (1 - clamp((x - q.takes) / .10)); frame.lamp(4, on(q, Math.max(q.from, h - 14), M1, RN, a).setY(2.5), on(q, h, M1, RN, b).setY(2.5), 6, k); on(q, h, M1, RN, b); this.glint.add(0, b, 3.6, .22 * k); }
  }

  /** The foes: held while it feeds; then each is run through, carried back and nailed down; last the spear in it bursts. */
  private foes(t: number) {
    if (t < BURST) this.pull(t);
    else this.pins.hang(t, this.throb(t));
  }
  /** The heartbeat jerks the foe up towards the moon by the rope that comes out of it; when the rope tears off it drops. */
  private pull(t: number) {
    const h = this.host, on = new Map<number, number>(); for (const q of this.ropes.list) { const y = t - q.at; if (y <= 0 || y > q.hold + .30) continue; const up = ease(y / .10) * (.62 + .55 * Math.exp(-Math.max(0, y - .10) * 6)) + .07 * Math.sin(y * 42), k = up * (y > q.hold ? Math.max(0, 1 - ((y - q.hold) / .26) ** 2) : 1); if (k > .01) on.set(q.foe, Math.max(on.get(q.foe) ?? 0, k)); }
    for (const [i, k] of on) { const f = h.targets, tier = f.tier(i), dx = this.M.x - f.x(i), dz = this.M.z - f.z(i), d = Math.hypot(dx, dz) || 1, fresh = !this.pulled.has(i); this.pulled.add(i); this.q2.setFromAxisAngle(this.a.set(dz / d, 0, -dx / d), (tier >= 2 ? .40 : .75) * k); this.limp.set(-dx / d * .45, -.8, -dz / d * .45).multiplyScalar(k); this.pins.pull(i, (tier >= 2 ? .45 : 1.05) * k, this.q2, this.limp, fresh); }
    for (const i of this.pulled) if (!on.has(i)) { this.pulled.delete(i); this.pins.release(i); }
  }
}
const V2 = new THREE.Vector2();
