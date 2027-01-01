// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale6.ts sha256 afc0d7b4dd26 (26/12/2026, approved r6).
/** Vạn Phong Vân Chưởng r6: r5, and its last pair strikes hard. Everything of r5 runs on its own clock (`e`, see gale6-plan); up to the birth of the pair nothing differs. Then: they hang still while their shadows close on the court and the loose stones tremble; they drop;
 * the court is driven in under them and breaks into slabs, a wave of earth runs out, the cloud is thrown back, stones fly past the eye; they press once more • stress.html?palm=many&gale=6 • 4.
 * r5: r4 with every hand in the open. The wind of a blow is one short low ring beneath the hand; nothing is drawn over a hand after the first 12 ticks of its birth; the palm whose turn it is is the brightest; a palm that has struck goes as one whole.
 * Order on the picture: court, print and shadow (3), ring (3.6), dust (4.4), cloud (5.2), flakes and sparks (6.5), stars (6.86), hands (6.9, 7) • stress.html?palm=many&gale=5 • 4. */
import { Heaps, Sea } from "./gale4-clouds";
import { storm } from "./gale5-storm";
import { Beats } from "./gale5-beats";
import { ReturnWind } from "./gale4-wind";
import * as THREE from "three";
import { type Blow, blows, clamp, COURT, F, film, FIRST, hash, HEAL, HUSH, LAST, OPENS, PAIR, poseAt, soft, WHOLE, BORN, GONE, GONE2 } from "./gale6-plan";
import { AGAIN, DROP, END, event, HANG, HIT, partAt, RUN, sinkAt, STOP } from "./gale6-plan";
import { PairLight } from "./gale6-light";
import { Boulders, openSea } from "./gale6-stones";
import { handForm } from "./gale2-hands";
import { ClearHands, NEAR } from "./gale5-hands";
import { ManyCourt, Thrown } from "./gale6-court";
import { Dust, Ground } from "./gale5-air";

import { SUN10 } from "./wind-cloud-palm-stage";
import { Works } from "./wind-cloud-palm-stage";
import { InkFlash } from "./gale6-ink";
import { gameImages } from "../../../game-assets";
import { FORGE } from "../light-skill-kit";
import { notTheCourt } from "../lab/bare-court";
import { inkForLow } from "../low-ink";
import { closeThought, openThought, type Gesture } from "../thought/actors";
import type { PalmHost } from "./page";
import { shotOf } from "./shot";
const LOOK = { ramp: [[.020, .010, .003], [.150, .078, .020], [.82, .48, .13], [1.95, 1.38, .56], [3.3, 2.9, 2.1]] as const, floor: [1.30, .94, .47] as const, warm: [1.0, .60, .16] as const, hot: [2.5, 1.75, .70] as const, air: "suncloud" };
/** The pair presses the wind through the ground: it breaks out of every print. */
const BURST = PAIR + 62;
export class GalePalms {
  /** The world stands still with the hands for three frames (the lab asks). */ holding = false; private light!: PairLight; private readonly bould = new Boulders(); private readonly swept = new Uint8Array(512); private ran = 0; private ran2 = 0; private readonly part = { value: 0 }; private stood = false;
  readonly GONE = GONE; readonly GONE2 = GONE2; readonly group = new THREE.Group(); readonly audit = { hits: [] as number[][] }; ready = false; error: string | null = null; active = false; clock = 0; readonly works: Works; readonly hero = new THREE.Vector3(); list: Blow[] = [];
  private readonly heaps: Heaps; private readonly near: Heaps; private readonly sea: Sea; 
  private readonly wind:ReturnWind;
  private readonly beats:Beats;
  private torn = 0; private readonly shreds: { p: THREE.Vector3; r: number; seed: number; k: number; turn: number; torn: number }[] = []; private ticks=0; private old = 0; private flash!: InkFlash; private unlay?: () => void; private readonly low = { value: 0 }; private shot = 0; private bowed = false; private owns = false;
  private readonly contact=new THREE.Vector3(0,1,-5);
  private red!: THREE.ShaderMaterial;
   private hands!: ClearHands; private court!: ManyCourt; private marks!: Ground; private readonly puffs: Dust; private readonly slabs: Thrown; private readonly time = { value: 0 };
  private queued: number | null = null; private serial = 0; private spin = 0; private shake = 0; private readonly a = new THREE.Vector3(); private readonly b = new THREE.Vector3(); private readonly b2 = new THREE.Vector3(); private readonly eye = new THREE.Vector3(); private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly s = new THREE.Vector3(); private readonly none = new THREE.Matrix4().makeTranslation(0, -400, 0);
  // ForgeView must sweep the detached tree only after the last hand and render targets arrive.
  readonly loaded: Promise<void>;
  constructor(parent: THREE.Object3D, readonly host: PalmHost, base: string, private readonly reduced: boolean) {
    const g = this.group; g.name = "gale6"; g.visible = false; parent.add(g); this.hero.set(0, 0, 3); const w = this.works = new Works(g, host, base, "palm", LOOK, reduced);
    this.heaps = new Heaps(g, w.kit.vol, SUN10, 180, 5.2); this.near = new Heaps(g, w.kit.vol, SUN10, 90, 9); this.sea = new Sea(g, w.kit.vol, SUN10); openSea(this.sea, this.part);
    // The bulge a palm is born from lies in a slice of depth between the newborn hands and those in the open: it covers the first, never the second.
    { const m = this.near.mesh.material; m.depthTest = true; m.vertexShader = m.vertexShader.replace(/gl_Position = i1\.w > \.004 [^;]*;/, `$& if (i1.w > .004) gl_Position.z = -${NEAR.cloud.toFixed(3)} * gl_Position.w;`); }
    w.sparks.mesh.renderOrder = 6.52; w.motes.mesh.renderOrder = 6.51;
    this.beats=new Beats(g,w.kit.vol.value,reduced);
    this.wind=new ReturnWind(g,base,w.kit.vol,reduced);this.wind.group.children.forEach((o,i)=>{o.renderOrder=6.6+.1*i;}); // beneath the last pair while it goes
     this.puffs = new Dust(g, this.time, SUN10); this.slabs = new Thrown(g);
    this.loaded = Promise.all([w.loaded, handForm(base),this.beats.loaded,this.wind.loaded,gameImages.loadAsync(FORGE + "vfx/palms/cracked-brush-burst-mask.png")]).then(([, form, , , brush]) => { brush.colorSpace = THREE.NoColorSpace; this.flash = new InkFlash(host.eye, brush, (r, target) => this.figures(r, target)); this.flash.enabled = true; this.hands = new ClearHands(g, form, this.time, SUN10);this.court = new ManyCourt(g, form.outline, this.time); this.marks = new Ground(g, form.outline, this.time); this.light = new PairLight(g, form.outline); this.bould.find(g); w.bind(); this.court.dress(); this.hero.set(0, 0, 3); this.plan(); this.court.pair(this.list); inkForLow(g, this.low); this.ready = true; if (this.queued !== null) this.cast(this.queued); }).catch(e => { this.error = String(e); console.error("[gale6]", e); });
  }
  /** The foes and the hero stand in the ink as solid shapes. Low has no picture of its own to draw them into. */
  private figures(r: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget) {
    const { scene, eye, view } = this.host, old = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()).clone(), a = r.getClearAlpha(), auto = r.autoClear; r.setRenderTarget(target); r.setClearColor(0, 0); r.clear();
    if (view && !this.host.low()) {
      const alive = new Set(view.actors()), gone = notTheCourt(scene.children.filter(o => !(o as THREE.Light).isLight && !alive.has(o)), scene, false).filter(o => o.visible), back = scene.background, before = scene.onBeforeRender, after = scene.onAfterRender;
      for (const o of gone) o.visible = false; scene.background = null; scene.onBeforeRender = scene.onAfterRender = () => {}; r.autoClear = false;
      try { r.render(scene, eye); } finally { for (const o of gone) o.visible = true; scene.background = back; scene.onBeforeRender = before; scene.onAfterRender = after; }
    }
    // The golden hands, pure red, by the very mesh of the picture in its own place.
    const mesh = this.hands.mesh, was = mesh.material, path = new Set<THREE.Object3D>(), off: THREE.Object3D[] = [], hide = (o: THREE.Object3D) => { for (const k of o.children) if (path.has(k)) hide(k); else if (k.visible) { k.visible = false; off.push(k); } }, back = scene.background, before = scene.onBeforeRender, after = scene.onAfterRender;
    for (let o: THREE.Object3D | null = mesh; o; o = o.parent) path.add(o); hide(scene); for (const k of [...mesh.children]) if (k.visible) { k.visible = false; off.push(k); } mesh.material = this.red; scene.background = null; scene.onBeforeRender = scene.onAfterRender = () => {}; r.autoClear = false; r.setRenderTarget(target);
    try { r.render(scene, eye); } finally { mesh.material = was; for (const o of off) o.visible = true; scene.background = back; scene.onBeforeRender = before; scene.onAfterRender = after; }
    r.autoClear = auto; r.setClearColor(c, a); r.setRenderTarget(old);
  }
  prepareWater(r: THREE.WebGLRenderer) {
    this.court.start(); this.court.print(r); this.court.stamp(this.list[0]!); this.court.print(r); this.sea.bake(r); const on = this.group.visible; this.group.visible = true; this.beats.prewarm(r, this.list, this.hands.mesh.geometry);
    { const m = this.hands.mesh.material as THREE.ShaderMaterial, red = m.clone(), end = m.fragmentShader.lastIndexOf(" if (uLow > 0.) { float a9"); red.uniforms = m.uniforms; const own = end < 0 ? m.fragmentShader : m.fragmentShader.slice(0, end) + "}"; red.fragmentShader = own.replace("gl_FragColor=vec4(k*alpha,alpha);", "if (alpha < .5) discard; gl_FragColor = vec4(1., 0., 0., 1.);"); red.blending = THREE.NoBlending; if (red.fragmentShader === own) console.error("[gale6] the hand shader has changed"); this.red = red; }
    this.hands.mesh.visible = true; this.flash.prewarm(r); this.unlay ??= this.host.overlay({ draw: gl => this.flash.draw(gl) });
    this.court.start(); this.court.print(r); this.group.visible = on; this.hideAll();
  }
  private show() { this.puffs.mesh.visible = true; this.marks.show(true); }
  private hideAll() {  this.puffs.mesh.visible = false; this.slabs.hide(); this.hands?.hide(); this.marks?.show(false); this.light?.hide(); this.bould.hide(); this.court?.hide(); }
  private plan() { this.list = blows(this.hero); this.wind.plan(this.list);this.beats.plan(this.list);this.marks.plan(this.list); this.puffs.plan(this.list, this.reduced); const pair = this.list.filter(b => b.pair); this.light.plan(pair);
    // The pair has a shadow of its own, and no ring of air: the earth itself runs out.
    const m = this.marks as unknown as { b: THREE.InstancedBufferAttribute; c: THREE.InstancedBufferAttribute }; for (const b of pair) { m.b.setX(b.n, 9e3); m.c.setZ(b.n, 9e3); } m.b.needsUpdate = m.c.needsUpdate = true; }
  clear() { this.holding = false; this.part.value = 0; this.bould.stop(); this.court?.blow(-1, -1, 0, 0, 0); this.flash?.clear(); this.beats.clear();this.queued = null; this.active = this.group.visible = false; this.works.clear(); if (this.shot) { this.host.shot.cancel(this.shot); this.shot = 0; } if (this.bowed) { this.host.court.clear(.8); this.bowed = false; } if (this.owns) { closeThought(this.host.scene); this.owns = false; } this.hideAll(); this.clock = 0; }
  cast(seed = ++this.serial) {
    this.clear(); if (!this.ready) { this.queued = seed; return; } const h = this.host, w = this.works; this.hero.set(0, 0, 3); this.audit.hits.length = 0; this.spin = this.shake = this.old = 0; this.plan(); this.court.pair(this.list); this.court.start(); this.ran = this.ran2 = 0; this.stood = false; this.swept.fill(0); this.slabs.open = false; this.slabs.shiver = 0; this.slabs.start(); this.bould.plan(this.court.rims, this.hero, this.reduced); this.court.dress(); const c = (this.court as unknown as { mesh: THREE.Mesh }).mesh; if (c) c.onBeforeRender = r => this.court.print(r);
    w.inflow(this.a.set(this.hero.x, 1.9, this.hero.z - .5), .05, 80 * F, 300, seed, { r: [3, 15], life: [.28, .5], size: [.03, .09], heat: [.55, .96] });
    for (const b of this.list) { this.a.set(b.x, .5, b.z); w.spray(this.a, b.f1 * F, b.pair ? 160 : b.great ? 26 : 14, seed + b.n * 7, { v: [9, 24], up: [1, 6], life: [.22, b.pair ? .8 : .5], size: [.04, .11], heat: [.5, .85], g: 14, drag: 2.2, curl: .5, stretch: .45, r: b.size * .34 }); }
    w.linger(this.a.set(0, .5, COURT.z), BURST * F, 2.8, 700, seed, { r: 17, y: 1.5, rise: [2, 7], life: [1.0, 2.2], size: [.04, .12], heat: [.55, .95], curl: 1.4, g: -.1, spin: 0 }); this.active = this.group.visible = true; openThought(h.scene, this.gesture); this.owns = true; this.shot = this.reduced ? 0 : h.shot.begin(shotOf(h.camera), 11); this.update(0);
  }
  /** Both palms rise while the clouds gather; then left and right in turn drive the great palms down, and at last both press twice. */
  private readonly gesture: Gesture = (body, f, was, x, z) => {
    const go = FIRST - 10, last = DROP - 2, at = (slot: "k5" | "k6", from: number, to: number) => { if (f >= from && f < to) body.charge(slot, Math.min(1, (f - from) / Math.max(1, to - from - 2)), x, z - 10, 1); if (was < to && f >= to) body.release(slot, x, z - 10); };
    at("k5", 0, go); at("k5", OPENS, last); at("k5", last + 8, HIT + STOP + AGAIN - 4);
  };
  private strike(b: Blow, t: number) {
    this.beats.strike(b);this.court.stamp(b); this.slabs.strike(b, this.reduced); if (b.great) { if (!this.bowed) this.host.court.open(this.a.set(0, 0, COURT.z), this.hero, true); /* bare: this skill breaks the ground itself */ this.host.court.blast(this.a.set(b.x, 0, b.z), b.size * (b.pair ? 1.15 : .75), b.pair ? 1.15 : .8, b.pair ? 26 : 18); this.bowed = true; } this.shake = Math.min(b.pair ? 60 : 30, this.shake * .7 + (b.pair ? 60 : b.great ? 23 : 11)); if (b.pair && b.left) this.bould.start(); // the foes are the rules' to choose and to throw (thought/actors.ts, palms/actors.ts)
    this.audit.hits.push([Math.round(t * 60), +b.x.toFixed(1), +b.z.toFixed(1), +(b.size * .58).toFixed(1), 0]);
  }
  /** The front of the wave runs from the rims: whatever it reaches is thrown. */
  private run(s: number, k: number, was: number) {
    const now = s < 0 ? 0 : .9 + RUN * s, R = this.court.rims; if (s < 0 || was > 24) return was; this.slabs.leap(R, was, now, k);
    return now;
  }
  /** The palm at tick f (its way is in gale5-plan; `real`: the pair's, in gale6-plan). */
  private lay(b: Blow, f: number, real: number) {
    if (f < b.f0 || f - b.f1 > b.hold + (b.pair ? GONE2 : GONE)) return; const { g, come, u, fall, age } = poseAt(b, real, f, this.a, this.q); this.m.compose(this.a, this.q, this.s.setScalar(b.size));
    this.beats.flight(this.m, b, f, u);
    // The cloud it broke out of hangs on behind the wrist: a short torn tail of the storm's own billows, up the way it has come, beneath the hand.
    const n = this.reduced ? 6 : b.pair ? 12 : 10, back = this.b.subVectors(b.from, this.s.set(b.x, .6, b.z)).normalize(), left = 1 - soft((age - b.hold) / (b.pair ? GONE2 : GONE)), loose = 1 - soft((age + 3) / 6);
    for (let i = 0; i < n && left > .02; i++) { const h = (q: number) => hash(b.seed * 5.3 + i * 2.9 + q), cuff = i < 6, far = cuff ? 0 : (i - 5) / (n - 6), k = come * left * (cuff ? 1 : loose); if (k < .02) continue; const p = (this.shreds[this.torn++] ??= { p: new THREE.Vector3(), r: 0, seed: 0, k: 0, turn: 0, torn: 0 });
      // six of them are the cuff the heel goes over into; the others are strung out behind
      p.p.set(cuff ? (i - 2.5) * .070 + .03 * (h(2) - .5) : (i % 3 - 1) * .13 * (1 - .5 * far) + .10 * (h(2) - .5), cuff ? -.02 : .02, .43 + .05 * h(4) + .08 * far).applyMatrix4(this.m).addScaledVector(back, cuff ? 0 : b.size * (.06 + .46 * far * (.25 + .75 * soft(fall * 2.5)))); p.r = b.size * (cuff ? .175 : .155 - .06 * far) * (.85 + .4 * h(5)); p.seed = b.seed + i * 3.3; p.k = k * (1 - .35 * far); p.turn = b.yaw0 + .8 * (h(6) - .5) + f * .012; p.torn = cuff ? .10 : .10 + .5 * far; }
    const gone = clamp((age - b.hold) / (b.pair ? GONE2 : GONE)), beat = age >= 0 ? Math.exp(-age * (b.pair ? .07 : .16)) * (.5 + .5 * b.power) : 0;
    const light = b.pair ? 1 : .80 + .20 * soft((f - b.f1 + 16) / 9); // its turn: from the last quarter second of its fall it is the brightest
    this.hands.lay(this.m, clamp(g * 1.5 + .12), 1 - (1 - gone) ** 1.7, age >= 0 ? 0 : (1 - soft((fall - .55) * 2.2)) * (.30 + .70 * soft(g * 1.4)), beat + (b.pair && age >= 0 ? .7 * Math.exp(-Math.max(0, f - BURST) * .10) * soft((f - BURST + 6) / 6) + (f >= PAIR + AGAIN ? .55 * Math.exp(-(f - PAIR - AGAIN) * .12) : 0) : 0) + .10 * soft(fall * 2) * (age < 0 ? 1 : 0), b.seed, !b.left, light, f - b.f0 < BORN);
  }
  update(dt: number) {
    this.ticks+=dt*60; if (!this.active) return; const was = this.clock, next = was + dt, r = Math.round(next * 60) / 60, real = (this.clock = Math.abs(next - r) < 1e-9 ? r : next) / F, f = event(real), e0 = event(was / F), t = f * F, dt5 = (f - e0) * F, w = this.works, h = this.host, { a } = this, hero = h.caster(this.b2); this.low.value = h.low() ? h.view?.renderer.toneMappingExposure ?? 1 : 0; if (real >= END) { this.clear(); return; } const passed = (k: number) => e0 < k - 1e-6 && f >= k - 1e-6; const s1 = f >= PAIR ? (f - PAIR) * F : -1, s2 = f >= PAIR + AGAIN ? (f - PAIR - AGAIN) * F : -1; this.holding = real > HIT - .5 && real < HIT + STOP - .5 && !this.reduced; w.begin(t); this.time.value = t; this.hideAll(); this.show();
    const held = (1-.72*soft((f-60)/20)) * soft(f / 60) * (1 - soft((f - PAIR) / 20)); if (held > .02) { a.set(hero.x, 1.9, hero.z - .4); w.flares.add(0, a, 2.6 + 1.2 * Math.sin(t * 9) * .3, .30 * held * w.gain); w.flares.add(1, a, .9, .30 * held * w.gain, 1, t); w.frame.lamp(0, a, a, 8, 3.2 * held * w.gain); }
    let struck = 0; for (const b of this.list) { if (passed(b.f1)) this.strike(b, t); if (f >= b.f1) struck++; } if (passed(BURST)) { this.shake = 15; }
    if (passed(PAIR + AGAIN)) this.shake = Math.max(this.shake, 34); this.shake *= Math.exp(-dt5 * 8.5); if (!this.reduced && this.shake > .4 && real < HIT) w.frame.jolt(t, this.shake);
    const hang = soft((real - HANG + 8) / 24) * (real < HIT ? 1 : 0), part = this.part.value = this.reduced ? 0 : partAt(s1); this.slabs.shiver = this.reduced || real >= HIT ? 0 : soft((real - HANG - 2) / 22); this.slabs.open = part > 3;
    this.court.blow(s1, s2, sinkAt(f - PAIR), s1 < 0 ? 0 : Math.exp(-s1 * 3.4) * 1.35 + (s2 < 0 ? 0 : .68 * Math.exp(-s2 * 4.2)), hang); this.ran = this.run(s1 > 0 ? s1 : -1, 1, this.ran); this.ran2 = this.run(s2 > 0 ? s2 : -1, .55, this.ran2); this.bould.update(s1);
    { const { shade, rays, u } = this.light, dive = real < DROP ? 1 - .72 * soft((real - HANG + 14) / (DROP - HANG + 10)) : .28 * (1 - clamp((real - DROP) / (HIT - DROP)) ** 1.6); shade.visible = real > HANG - 14 && real < HIT + 4; u.uHi.value = dive; u.uDark.value = soft((real - HANG + 14) / 22) * (1 - soft((real - HIT) / 4)); rays.visible = s1 >= 0 && s1 < 1.2; u.uHit.value = s1; u.uHit2.value = s2; u.uGain.value = w.gain; }
    const heal = clamp((f - HEAL) / (WHOLE - HEAL)), night = soft((f - 4) / 40) * (1 - soft((f - HEAL - 4) / 90)), hush = soft((f - HUSH) / 14) * (1 - soft((f - PAIR) / 8)), burst = f < BURST ? 0 : soft((f - BURST) / 4), glow = .85 * hush * (.8 + .2 * Math.sin(t * 16)) + burst * (1.25 * Math.exp(-(f - BURST) / 66) + .30) * (1 - soft((f - HEAL + 20) / 70)), calm = soft((f - FIRST + 36) / 36) * (1 - soft((f - BURST + 4) / 24)) * (1 - .35 * soft((f - HUSH) / 20)); w.flares.mesh.renderOrder = f < 80 ? 20 : 6.4;
    this.court.update(heal, glow, -this.spin * .5, 0, this.old += ((struck > this.list.length - 2 ? PAIR * F - .04 : struck > 6 ? this.list[struck - 7]!.f1 * F + .02 : 0) - this.old) * Math.min(1, dt5 * 7), calm * (1 - .55 * soft((f - PAIR) / 6))); this.slabs.update(dt5, heal); 
    this.beats.begin(); this.hands.begin(); this.torn = 0; for (const b of this.list) this.lay(b, f, real); this.hands.end(); if (this.hands.u.uGrey!.value) { this.puffs.mesh.visible = this.marks.ring.visible = false; this.storm(f, dt5, struck, part, hang); } else {
      if(passed(PAIR))this.flash.start(this.contact,this.ticks,this.list);
      this.flash.update(this.ticks,this.reduced);
      this.beats.show(this.list,f,w);for(const k of (this.beats as unknown as{last:{mesh:THREE.Object3D}[]}).last)k.mesh.visible=false;if(s1>=0&&s1<1){this.contact.set(0,1.2,-4);w.frame.lamp(1,this.contact,this.contact,15,(1.5*Math.exp(-s1*4.2)+(s2<0?0:.8*Math.exp(-s2*6)))*w.gain);this.contact.set(0,1,-5);}this.wind.update(f);
      this.storm(f, dt5, struck, part, hang);
    } w.end();
  }
  /** The storm turns, faster with every blow, all but stops in the hush, sags under the last pair and is torn open by the burst. */
  private storm(f: number, dt: number, struck: number, part: number, hang: number) {
    const rest = soft((f - HUSH + 6) / 11) * (1 - soft((f - PAIR + 40) / 14)), k = soft((f - 4) / 55) * (1 - soft((f - PAIR - 182) / 110)), open = .55 * (1 - soft(f / 74)) + .10 * soft((f - PAIR) / 6) * (1 - soft((f - PAIR - 10) / 50)) + .75 * soft((f - PAIR - 96) / 130), sag = soft((f - PAIR + 92) / 44) * (1 - soft((f - PAIR + 6) / 20)), light = soft((f - 30) / 60) * (1 - soft((f - HEAL - 30) / 120));
    this.spin += dt * (.42 + .030 * struck) * (1 - rest * .96) * (this.reduced ? .24 : 1); this.eye.copy(this.host.camera.position);
    storm(this.heaps, this.near, this.list, f, this.spin, k, open + part * .048, sag + .9 * hang, this.eye, this.hero.z, this.reduced, this.shreds.slice(0, this.torn)); const gold = .55 + .75 * soft((f - BURST) / 100) - .33 * soft((f - FIRST + 36) / 36) * (1 - soft((f - PAIR) / 30)); this.heaps.u.uGold.value = this.near.u.uGold.value = gold;
    const { u, mesh } = this.sea; u.uT.value = f * F; u.uSpin.value = (f - 420) / 390 * .06 * (this.reduced ? .3 : 1); u.uK.value = light; u.uGold.value = .4 + soft((f - BURST) / 100); mesh.visible = light > .004; this.court.u.uDay!.value = DAY * light;
  }
  dispose() { this.clear(); this.unlay?.(); this.beats.dispose(); this.flash?.dispose(); this.red?.dispose(); this.court?.dispose(); (this.sea as unknown as { shot: THREE.WebGLRenderTarget }).shot.dispose(); }
}
/** The game's stone is lighter than the lab's: under the storm it is brought down to the film's, so that gold stands on dark stone. */
const DAY = -.30;
