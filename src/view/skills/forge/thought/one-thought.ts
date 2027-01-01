// Source: captures/tu-tien/one-thought/r5-src/one-thought.ts sha256 9fc54447e50d (25/12/2026, adapted to the game stage).
/** Nhat Niem ("one thought", r2, 25/12/2026): the hero draws once and time stands still; eight cuts pass through the standing world; the sword hangs over it and takes the light of the cuts; a leaf touches the stone and time runs:
 * all cuts open, the world slides apart, and the sword drives through the middle of it: that blow bursts the world. Then light climbs the blade and leaves with it. r1: captures/tu-tien/one-thought/r1-src. ?time=still, key 4. Clock, cuts and pieces: one-thought-plan.ts; the world as a picture: -world.ts; light: -light.ts; court: -court.ts; the thrust: -strike.ts; what it wrecks: -wreck.ts. */
import * as THREE from "three";
import type { ForgePage } from "../view";
import { onThoughtRim, openThought, closeThought, type Gesture } from "./actors";
import { ONE_THOUGHT_SCALE as scale } from "../../../../content/data/one-thought";
import { Print } from "../earth/earth-ground";
import { inkForLow } from "../low-ink";
import { VoidWorld } from "../space/void-world";
import { decreeRim } from "../decree/rim";
import { gameImages } from "../../../game-assets";
import { bindTone, clamp, ease, hash, pickedSwords, type Sword, tone } from "../light-skill-kit";
import { Stones, Suspended } from "./one-thought-court";
import { finish } from "../finish";
import { Ground, Rolling } from "./one-thought-ground";
import { Sheath, Slashes } from "./one-thought-light";
import { AIM, BACK, besideCut, BURST, CUTS, cutAt, DRAW, EDGE, END, EYE, FALL, GO, GONE, HIT, HOME, inPicture, LONG as GREAT, MARK, MEND, OPEN, type P2, RING, slow, thrustAt, UP_FROM, WAY } from "./one-thought-plan";
import { Thrust } from "./one-thought-strike";
import { BLOWS, GESTURES, going, pose, STEEL, Wake, wield } from "./one-thought-wield";
import { Pieces, toEye, toWorld, WorldPass } from "./one-thought-world";
import { Fog, Pillars, Wrecked } from "./one-thought-wreck";

import { buildNoise } from "../sword-guard-v17-kit";

const LONG = STEEL, X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), W = new THREE.Vector3(), M = new THREE.Matrix4();
/** Laying of the steel (fire-write-sword.ts, approved 25/12): the edge goes ahead along the way, so the blade is never a card. */
function edgeOn(p: THREE.Vector3, d: THREE.Vector3, way: THREE.Vector3, eye: THREE.Vector3): readonly [number, number] { Y.copy(d).negate(); X.copy(eye).sub(p); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y).normalize(); const x = way.dot(X), z = way.dot(Z), lead = z < 0 ? -1 : 1; return [Math.atan2(x * lead, Math.abs(z) + 1e-6), lead]; }
function layTurned(mesh: THREE.Object3D, p: THREE.Vector3, d: THREE.Vector3, length: number, eye: THREE.Vector3, roll: number, stout: number) { Y.copy(d).negate(); X.copy(eye).sub(p); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y).normalize(); W.copy(X).multiplyScalar(Math.cos(roll)).addScaledVector(Z, -Math.sin(roll)); Z.crossVectors(W, Y).normalize(); mesh.quaternion.setFromRotationMatrix(M.makeBasis(W, Y, Z)); mesh.position.copy(p); mesh.scale.set(length * stout, length, length); }
const HEART: P2 = AIM;
/** Ticks after the burst at which each cut throws up its light: the one nearest the blade first. */
const FIRES = (() => { const d = CUTS.map((_, i) => { const [k, off] = besideCut(i, ...AIM), out = Math.max(0, -k, k - 1); return Math.abs(off) + out * 900; }), order = d.map((_, i) => i).sort((a, b) => d[a]! - d[b]!); return CUTS.map((_, i) => 1 + 2.3 * order.indexOf(i)); })();

export class OneThought {
  readonly group = new THREE.Group(); private readonly T = tone([[0.02, 0.02, 0.03], [0.3, 0.22, 0.1], [1.0, 0.72, 0.32], [2.0, 1.6, 0.9], [3.6, 3.2, 2.4]], [[0.01, 0.011, 0.015], [0.065, 0.07, 0.085], [0.24, 0.25, 0.28], [0.74, 0.74, 0.74], [1.5, 1.46, 1.4]], [1, 0.8, 0.5], { value: buildNoise() });
  private readonly pass: WorldPass; private readonly pieces: Pieces; private readonly slashes: Slashes; private readonly sheath: Sheath; private readonly held: Suspended; private readonly stones: Stones; private readonly ground: Ground; private readonly rolling: Rolling; private readonly fog: Fog; private readonly pillars: Pillars; private readonly thrust: Thrust; private readonly wake: Wake; private readonly props = new Wrecked(); private readonly rock: { value: THREE.Texture | null } = { value: null };
  private sword!: Sword; private readonly edge = { value: new THREE.Vector2() }; private readonly lead = { value: 1 }; /** r2: how far from the point the gold has come (0…1.2), how strong; the height below which the steel is in the stone. */ private readonly gold = { value: new THREE.Vector2() }; private readonly floor = { value: 0 }; readonly loaded; private readonly hero = new THREE.Vector3();
  /** The middle of the sheath, the way the blade points in it. */
  private readonly hold = pose(); private readonly at = new THREE.Vector3(); private readonly rest = (() => { const o = wield(0, pose()); return o.hilt.addScaledVector(o.dir, STEEL / 2); })(); private readonly down = wield(0, pose()).dir; private readonly foot = new THREE.Vector3(this.rest.x, 0, this.rest.z); private readonly palm = new THREE.Vector3();
  private readonly p = new THREE.Vector3(); private readonly q = new THREE.Vector3(); private readonly d = new THREE.Vector3(); private readonly d2 = new THREE.Vector3(); private readonly t = new THREE.Vector3(); private readonly dq = new THREE.Quaternion();
  private seed = 0; private serial = 0; clock = 0; private previous = -1; private queued: number | null = null;
  private readonly pivot = new THREE.Vector3();
  private readonly print: Print;
  private readonly world: VoidWorld;
  private readonly low = { value: 0 };
  ready = false; error = ""; active = false;
  static ground() { return Ground.shatter(inPicture(new THREE.Vector3(0, 1, 3))); }
  constructor(parent: THREE.Object3D, readonly host: ForgePage, base: string, private readonly reduced: boolean, fracture = finish(OneThought.ground())) {
    this.world = new VoidWorld(host.scene, parent);
    this.print = new Print(() => !!host.low?.());
    const g = this.group; g.visible = false; parent.add(g); this.pass = new WorldPass(host.camera, this.T.grain); host.mountPass(this.pass); this.pieces = new Pieces(this.pass, this.T.grain, this.rock); const over = this.pass.over;
    this.slashes = new Slashes(over, this.T); this.sheath = new Sheath(over, this.T); { const [x, y] = inPicture(this.foot); this.pass.u.uMid.value.set(x / 1920, 1 - y / 1080); } this.held = new Suspended(g, over, this.T, this.rest); this.stones = new Stones(g, this.rock, this.foot); this.ground = new Ground(g, this.T, this.rock, fracture, this.print, host.camera.position, this.low); this.rolling = new Rolling(g, this.T); this.pillars = new Pillars(this.pass.world, this.T, { value: host.camera.position }); this.fog = new Fog(this.pass.world, this.T, FIRES, this.pass.u.uA, this.pass.u.uB, reduced ? 40 : 84); this.thrust = new Thrust(over, g, this.T); this.wake = new Wake(over, this.T);
    const mineral = gameImages.loadAsync(base + "../../third-party/ambientcg/Rock030/Rock030_2K-JPG_Color.jpg").then((m) => { m.wrapS = m.wrapT = THREE.RepeatWrapping; m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4; host.upload?.(m); this.rock.value = m; }),
      swords = pickedSwords(["c013"], host.upload).then(({ swords: s }) => {
        this.sword = s[0]!; const m = this.sword.material, warmth = "c += ramp(heat) * smoothstep(.12, mix(.55, .78, uReal), heat)", flank = "ridge * (.3 + .22 * e"; if (!m.fragmentShader.includes(warmth) || !m.fragmentShader.includes(flank)) throw Error("one-thought: the steel moved");
        // Moonlit steel: one flank takes the light, the other lies in shade; the leading edge is white gold.
        m.fragmentShader = "uniform vec2 uEdge, uGold; uniform float uLead, uFloor;\n" + m.fragmentShader.replace(warmth, "c = mix(c, vec3(dot(c, vec3(.3, .55, .15))) * vec3(.94, .98, 1.10), .72 * blade); vec3 K = normalize(vec3(-.62, .66, .42)); float key = dot(n, K), flank = smoothstep(-.30, .30, sign(vP.z) * dot(vAZ, K)), lit = mix(1., mix(.16, 1., flank), blade); c = c * mix(.20, mix(1.05, 1.7, blade), smoothstep(-.15, .85, key)) * lit + vec3(.10, .14, .26) * max(0., -n.y) + vec3(1.5, 1.45, 1.35) * pow(max(0., key), 22.) * mix(.25, .7, blade) * lit; float rim1 = blade * smoothstep(uEdge.y, uEdge.y - .25, along); rim1 *= mix(.16, 1., smoothstep(-.35, .35, uLead * sign(vP.z))); c += rim1 * uEdge.x * (.75 + .5 * texture2D(uNoise, vec2(L * 3. - uTime * .7, e * .2)).r) * mix(vec3(.9, .62, .24), vec3(6.0, 5.3, 3.9), smoothstep(.80, .96, e)) * smoothstep(.84, .975, e); if (uGold.y > 0.) { float gk = smoothstep(uGold.x, uGold.x - .16, L) * uGold.y, gn = texture2D(uNoise, vec2(L * 2.2 - uTime * .6, e * .35)).r, side = mix(.42, 1., flank); c = mix(c, c * vec3(1.18, 1.05, .80) + vec3(1.30, .98, .52) * side * side * (.10 + .95 * gn * gn + 1.1 * e * e * e), gk * blade) + vec3(1.6, 1.05, .42) * gk * (1. - blade) * .30 * gn + vec3(5.2, 4.2, 2.4) * exp(-pow((L - uGold.x) / .030, 2.)) * uGold.y * (.35 + gn); } c += ramp(heat) * .3 * smoothstep(.12, .6, heat)").replace(flank, "ridge * (.62 + .22 * e");
        { const low = "if (vY < .012) discard;"; if (!m.fragmentShader.includes(low)) throw Error("one-thought: the steel moved"); m.fragmentShader = m.fragmentShader.replace(low, "if (vY < uFloor + .012) discard;"); } m.uniforms.uGold = this.gold; m.uniforms.uFloor = this.floor; m.uniforms.uLead = this.lead; m.uniforms.uEdge = this.edge; m.uniforms.uBody!.value = 6; this.sword.visible = false; this.sword.renderOrder = 20; over.add(this.sword);
      });
    this.pieces.cut(inPicture(new THREE.Vector3(0, 1, 3)));
    this.loaded = Promise.all([mineral, swords, this.ground.baked]).then(() => { bindTone(this.T, [g, over]); this.stones.start(); this.ready = true; if (this.queued !== null) this.cast(this.queued); }).catch((e) => { this.error = String(e); console.error("[one-thought]", e); });
  }
  private readonly ahead = pose();
  private readonly gesture: Gesture = (body, f, prev, x, z) => {
    if (f > GO) return;
    const frame = this.group.parent!;
    this.pivot.set((x-frame.position.x)/scale, 5.6, (z-frame.position.z)/scale + 2.2);
    const look = (at: number) => wield(Math.max(DRAW + 8, Math.min(GO - 1, at)), this.ahead, this.pivot).heading;
    if (f < DRAW) { body.charge("k5",ease(f/DRAW),x,z-9,1); return; }
    if (prev < DRAW) body.release("k5",x,z-9);
    for (const g of GESTURES) {
      if (f >= g.from && f < g.at) {
        const a = look(g.at + 4);
        body.charge(g.slot,clamp((f-g.from)/(g.at-g.from+1)),x+9*Math.sin(a),z-9*Math.cos(a),1);
        return;
      }
      if (prev < g.at && f >= g.at) {
        const a = look(g.at + 9);
        body.release(g.slot,x+9*Math.sin(a),z-9*Math.cos(a));
        return;
      }
    }
    if (f > GESTURES[0]!.at && f < HOME) {
      const a = look(f+5); body.face(Math.sin(a),-Math.cos(a));
    }
    const tx = frame.position.x + MARK.x*scale, tz = frame.position.z + MARK.z*scale;
    if (f >= HOME && f < GO-4) body.charge("k2",.95*clamp((f-HOME)/(BACK-HOME)),tx,tz,1);
    else if (prev < GO-4 && f >= GO-4) body.release("k2",tx,tz);
  };
  async linkFilm(r: THREE.WebGLRenderer) {
    const saved = r.getRenderTarget();
    let linked;
    try {
      r.setRenderTarget(this.pass.picture);
      linked = [this.pass.near, this.pass.world, this.pass.over].map(scene => r.compileAsync(scene, this.host.camera));
    } finally { r.setRenderTarget(saved); }
    await Promise.all(linked);
  }
  *prepareWater(r: THREE.WebGLRenderer) {
    this.print.ready(r);
    inkForLow(this.group, this.low);
    yield;
    this.pass.warm(r, !!this.host.low?.());
    onThoughtRim.set(this.host.scene, this.warmRim);
  }
  // On restart the hero may attach his rim after scene prewarm. Three keys
  // even the warning sprites by the number of visible point lights.
  private readonly warmRim = () => {
    const { scene, eye, renderer } = this.host;
    if (!renderer || !this.host.low?.()) return;
    const target = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(null);
      renderer.compile(this.group, eye, scene);
      const warnings = scene.getObjectByName("telegraphs");
      if (warnings) renderer.compile(warnings, eye, scene);
    } finally { renderer.setRenderTarget(target); }
  };
  dispose() {
    if (onThoughtRim.get(this.host.scene) === this.warmRim) onThoughtRim.delete(this.host.scene);
    this.print.dispose();
  }
  clear() {
    this.active = this.group.visible = this.pass.enabled = this.pass.take = false;
    this.pieces.hide(); this.slashes.hide(); this.sheath.hide(); this.held.hide(); this.stones.hide();
    this.ground.hide(); this.rolling.hide(); this.fog.hide(); this.pillars.hide(); this.thrust.hide(); this.wake.hide();
    decreeRim(this.host.scene).value.setHex(0);
    this.floor.value = 0; this.gold.value.set(0, 0);
    if (this.sword) this.sword.visible = false;
    closeThought(this.host.scene);
    this.props.stop(); this.world.shut(); this.queued = null; this.previous = -1; this.clock = 0;
    this.host.dim(1);
  }
  cast(seed = ++this.serial) {
    if (!this.ready) { this.queued = seed; return; }
    this.clear(); this.seed = 37;
    const h = this.host;
    if (h.renderer) this.print.take({ renderer: h.renderer, scene: h.scene, eye: h.eye },
      h.camera, [this.group.parent, ...h.alive()], h.daylight());
    openThought(h.scene, this.gesture);
    this.pieces.start();
    this.props.start(this.world.open().map(k => k.rows));
    this.ground.start(); this.rolling.start(); this.thrust.leaves(this.props.crowns);
    this.active = this.group.visible = this.pass.enabled = true;
    this.update(0);
  }
  // The game supplies a fresh play camera on every frame. Match the eye
  // that projected the cuts when the shutter opens, then ease back to play.
  cameraLift(c: THREE.PerspectiveCamera) {
    const f = this.clock * 60;
    const mix = ease(f / DRAW) * (1 - ease((f - FALL) / 80));
    if (mix <= 0) return;
    c.position.lerp(this.p.set(0, EYE.y, EYE.z), mix);
    c.quaternion.slerp(this.dq.setFromAxisAngle(this.p.set(1,0,0), -Math.atan2(EYE.sin,EYE.cos)), mix);
    const m = this.reduced ? 0 : ease((f - DRAW - 3) / 24) * (1 - ease((f - HOME + 2) / 20));
    if (m > 0) {
      this.q.set(0,0,-4.2); this.p.copy(c.position).sub(this.q).normalize();
      const s = Math.sin(((f - DRAW) / (HOME - DRAW)) * 5.2);
      c.position.add(this.t.set(1.9 * s * m, -.9 * m, -1.1 * m));
      this.d.copy(c.position).sub(this.q).normalize();
      c.quaternion.premultiply(this.dq.setFromUnitVectors(this.p, this.d));
    }
  }
  /** r3: he wields it (one-thought-wield.ts): out of its sheath over him, through the eight cuts, up over his shoulder, where it takes the light of the cuts and grows; drawn back; driven in from him. Then it blazes in the stone. */
  private steel(f: number) {
    const { sword, d, d2, host, hold: o } = this, p = this.at, eye = host.camera.position; sword.visible = f < GONE; if (!sword.visible) return;
    const grown = ease((f - HOME - 3) / 19), stout = 1.9; let roll = 0.62, sp = 0, glow = 1.25;
    if (f < GO) {
      wield(f, o, this.pivot); sp = going(f, this.t, this.pivot); const [r, l] = edgeOn(o.hilt, o.dir, this.t, eye), k = ease((sp - 0.15) / 1.1) * (1 - 0.7 * grown); this.lead.value = l; roll = 0.62 + (clamp(Math.abs(r) / 0.95) * 0.95 * Math.sign(r || 1) - 0.62) * k + 0.05 * Math.sin(f / 26);
      if (f < DRAW) { const out = 0.95 * ease((f - 16) / 34) + 0.03 * Math.sin(f * 2.1) * ease((f - 34) / 20); o.hilt.addScaledVector(o.dir, -out); glow = 0.25 + 0.75 * ease((f - 20) / 38); this.lead.value = 1; }
      else glow = 0.75 + 0.6 * clamp(sp / 2.2);
      d.copy(o.dir); p.copy(o.hilt).addScaledVector(d, o.long / 2);
    } else { // driven in, it rings, then stands and blazes; its light climbs and leaves with it
      const s = thrustAt(f), out = f - BURST, ring = out > 0 && !this.reduced ? 0.030 * Math.exp(-out / 9) * Math.sin(out * 2.1) : 0; this.lead.value = 1; d.copy(WAY); if (ring) { this.t.crossVectors(WAY, this.q.set(0, EYE.sin, EYE.cos)).normalize(); d.addScaledVector(this.t, ring).normalize(); } p.copy(MARK).addScaledVector(WAY, s - GREAT / 2); if (ring) p.addScaledVector(this.t, -ring * 4.5); o.long = GREAT; o.hilt.copy(p).addScaledVector(d, -GREAT / 2); o.dir.copy(d);
    }
    const out = f - BURST, blaze = ease((out - 4) / 22), hot = clamp((f - UP_FROM + 3) / 4), thin = 1 - 0.72 * hot; this.sword.material.uniforms.uFill!.value = f < DRAW ? 0.12 * ease((f - 30) / 30) : 0;
    d2.copy(d); layTurned(sword, p, d2, o.long, eye, roll, stout); sword.scale.x *= thin; sword.scale.z *= (1 + 0.34 * grown) * thin;
    const fed = ease((f - HOME - 9) / 17); if (f < HOME) { this.gold.value.set(0, 0); this.edge.value.set(glow, 1.3); this.floor.value = f < DRAW + 8 ? -9 : 0.03; return; }
    this.gold.value.set(1.25 * fed, 0.55 * fed + (f >= GO ? 0.25 : 0) + (out > 0 ? 0.3 * Math.exp(-out / 10) + (0.62 + 0.10 * Math.sin(out / 9)) * blaze : 0) + 0.6 * hot); if (f >= RING) { const c = clamp((f - RING) / (UP_FROM - RING)); this.gold.value.x = 1.25 - 0.85 * (1 - c) * ease((f - RING) / 3); }
    this.edge.value.set(f < GO ? 0.75 + 0.5 * fed : out < 0 ? 1.25 : 1.25 + 0.9 * blaze + hot, 1.3); this.floor.value = out > 0 ? -1.75 * clamp(out / 9) : f >= GO ? 0 : 0.03;
  }
  /** How strongly a blow is being struck (0…1): up while the sword gathers speed, gone some ticks after. */
  private blow(f: number) { let k = 0; for (const b of BLOWS) { const c = CUTS[b.i]!, up = ease((f - b.at + 4) / 4), down = Math.exp(-Math.max(0, f - b.end) / 5); k = Math.max(k, up * down * Math.min(1, 0.45 + 0.5 * c.force)); } return k; }
  /** The light in his palm: it swells before each blow and stays with the thrust. */
  private light(f: number) { const out = f - BURST; return f < DRAW ? 0.75 * ease(f / 44) : f < HOME ? 0.22 + 0.85 * this.blow(f + 4) : f < GO ? 0.3 + 0.65 * ease((f - HOME) / 26) : out < 0 ? 1.15 : f < UP_FROM ? 0.45 + 0.7 * Math.exp(-out / 14) : 0.45 * Math.max(0, 1 - (f - UP_FROM) / 30); }
  update(dt: number) {
    if (!this.active) return; this.clock += dt; const f = this.clock * 60 + 1e-4, { host, pass, T } = this, u = pass.u; if (f >= END) { this.clear(); return; } if (dt > 0 && this.previous < 0) this.previous = 0;
    if (dt <= 0 && this.previous >= 0) return;
    host.caster(this.hero);
    this.pivot.set(this.hero.x, 5.6, this.hero.z + 2.2);
    this.ground.feet.set(this.hero.x, this.hero.z);
    this.world.disc(f < DRAW || f >= MEND + 156);
    this.low.value = host.low?.() ? host.renderer?.toneMappingExposure ?? 1 : 0;
    host.hand(this.palm);
    decreeRim(host.scene).value.setHex(0xffd890).multiplyScalar(
      (f < DRAW ? .35 * ease(f / 40) : .2 + .5 * this.light(f)) * (1 - ease((f - UP_FROM) / 30)));
    T.time.value = f < DRAW ? f / 60 : f < OPEN ? 1 + (f - DRAW) / 600 : 1.2 + (f - OPEN) / 60; u.uTime.value = T.time.value; u.uAlbedo.value = 1;

    // The world's own light: down into the dark for the charge, half up for the silver, back at the end.
    const stop = f >= HIT && f < BURST ? 1 : 0, back = ease((f - FALL - 14) / 92), day = f < DRAW ? 1 - 0.62 * ease(f / 40) : f < BURST ? 0.38 + 0.30 * ease((f - DRAW) / 10) : 0.5 + 0.5 * back; host.dim(day); u.uAlbedo.value = Math.max(0.3, day); u.uDark.value = f < DRAW ? 1 - 0.25 * ease(f / 40) : f < BURST ? 0.75 : (f < BURST + 3 ? 0.75 : 0.72 + 0.28 * back);
    // Silver runs out from the sword as it is drawn; the blast pushes colour back in behind it.
    u.uK.value = f < DRAW ? 0 : 0.97; const out = f - BURST; u.uDrain.value.set(out > 0 ? -12 + 13 * ease(out / 60) + 62 * ease((f - FALL - 6) / 84) : -30, f < DRAW ? 0 : 6 + (f - DRAW) * 6.5); if (f > FALL + 92) u.uK.value = 0; const last2 = out > 0 ? ease((out - 3) / 20) * (1 - ease((f - UP_FROM - 10) / 84)) : 0, stay = out > 0 ? ease((out - 3) / 20) * (1 - ease((f - UP_FROM + 2) / 34)) : 0;
    const w = f / 60 < 1 ? f / 60 : Math.min(1.02, 1 + (f - DRAW) / 180); this.held.update(f, w, day * (f < BURST ? 1.1 : 1), (i) => (f < CUTS[i]!.at ? -9 : cutAt(i, f) + Math.max(0, (f - CUTS[i]!.at - CUTS[i]!.takes) / 30))); this.stones.update(f, w); this.stones.a.visible = false; /* r4: the ground itself breaks */ this.ground.update(f, out > 0 ? 4 * Math.exp(-out / 10) + 4.6 * stay + 1.2 * last2 : 0); if (f >= MEND && !this.reduced) this.ground.holes.forEach((h, i) => { if (i % 3) return; const at = MEND + 60 * (1.15 * (1 - clamp(Math.hypot(h.x - MARK.x, h.z - MARK.z) / 20)) + 0.75); if (this.previous < at && f >= at) this.rolling.puff(f, h.x, h.z, hash(i * 3.3 + 2)); }); this.rolling.update(f, day, -1); this.pillars.update(f, FIRES); this.fog.update(f, day, out > 0 ? 1.5 * Math.exp(-out / 11) + 0.55 * stay + (f > RING ? 0.9 * Math.exp(-(((f - UP_FROM) / 7) ** 2)) : 0) : 0); this.props.update(f, this.reduced);
    this.steel(f); this.slashes.show(f, this.seed); { const g = f < HIT ? f - GO : f < BURST ? HIT - GO : f - BURST + HIT - GO, s = thrustAt(f); this.thrust.update(f, g, s, this.p.copy(this.hold.hilt).addScaledVector(this.hold.dir, this.hold.long), day, this.hold.dir); }
    // The sheath of light over him, empty after the draw, goes out; in the blows the light of the sword reaches from its guard to where the cut is being made; from the thrust on it is the blaze round the great blade.
    const over = f - OPEN, o = this.hold, L = f >= DRAW + 8 ? Math.max(o.light, o.long * 1.04) : 0, sk = f < DRAW ? 0.9 * ease((f - 4) / 34) : 0.5 * Math.exp(-(f - DRAW) / 5);
    if (f >= DRAW + 8 && f < GONE) { const fast = f < GO ? clamp((going(f, this.t, this.pivot) - 0.4) / 1.8) : 0, k = f < HOME ? 0.10 + 0.42 * fast : f < GO ? 0.14 + 0.16 * ease((f - HOME - 9) / 17) + 0.3 * fast * (1 - ease((f - HOME) / 12)) : f < BURST ? 0.85 * ease((f - GO + 2) / 6) + 0.1 : 0.30 + 0.5 * Math.exp(-out / 10) + 0.46 * stay + 0.8 * ease((f - RING) / 12); const long = f < GO ? L : GREAT * 1.06; this.sheath.show(k, -1, f < GO ? 0.25 * fast : f < BURST ? 0.5 : 0.5 * Math.exp(-out / 8) + (0.55 + 0.12 * Math.sin(out / 7)) * stay + 1.1 * ease((f - RING) / 12), this.p.copy(o.hilt).addScaledVector(o.dir, long / 2), this.sword.quaternion, long); this.sheath.low(f >= GO ? 0.02 : 0.05); this.sheath.mesh.renderOrder = 18; /* round the steel, not over it */ }
    else { layTurned(this.sheath.mesh, this.rest, this.d2.copy(this.down), 1, host.camera.position, 0.62, 1); this.sheath.show(sk, f < DRAW ? 0.27 : -1, f < DRAW ? 0.35 * ease((f - 30) / 30) : 0, this.rest, this.sheath.mesh.quaternion, LONG * 1.02); this.sheath.low(-99); this.sheath.mesh.renderOrder = 22; }
    const a = f - DRAW, hit = f - HIT, fl = a >= 0 && a < 12 ? (a < 2 ? 1.5 : 1.5 * Math.exp(-(a - 2) / 2.6)) : hit >= -1 && hit < 12 ? (hit < 3 ? 0.45 + 0.1 * hit : 1.25 * Math.exp(-(hit - 3) / 1.9)) : 0;
    if (a < 13) this.sheath.blaze(fl, this.p.copy(this.rest).addScaledVector(this.down, -2), this.d2.copy(this.down), host.camera.position, 13 + 3 * a, 8); else this.sheath.blaze(fl, this.p.copy(MARK).addScaledVector(WAY, -0.6), this.d2.copy(WAY), host.camera.position, 6.5 + 0.9 * hit, 9 + 1.5 * hit); this.sheath.flash.renderOrder = a < 13 ? 24 : 19; /* the blow flares behind the steel */
    // Light on the paving.
    CUTS.forEach((c, i) => { const A = u.uA.value[i]!, B = u.uB.value[i]!, k = cutAt(i, f), rest = f - c.at - c.takes, on = f >= c.at && f < OPEN ? 1.7 * c.force * (rest < 0 ? 1 : Math.exp(-rest / 6)) + 0.05 : 0, heat = out > 0 ? 0.36 * (1.5 * c.force * this.pillars.lit[i]! + (out > FIRES[i]! ? 0.5 * c.force * Math.exp(-slow(out) / 40) : 0)) : 0; A.w = on + heat; A.z = on && rest < 0 ? Math.max(0, k - 0.35) : 0; B.z = on ? Math.max(0.01, k) : 1; B.w = heat ? 2.6 : 4.2; });
    const away = f < BACK, last = f - UP_FROM, blow = this.blow(f); if (away) u.uSpot.value.set(this.hero.x + 0.9 * Math.sin(o.heading), this.hero.z - 0.9 * Math.cos(o.heading), 0.9 * sk + 2.4 * fl + (f < DRAW ? 0 : 0.16 + 0.75 * blow + 0.45 * ease((f - HOME - 9) / 17)), 5.5 + 2.5 * blow); else u.uSpot.value.set(MARK.x, MARK.z, f < GO ? 0.75 * ease((f - HOME - 9) / 17) : 0.75 + 2.2 * fl + (out > 0 ? 0.9 * Math.exp(-out / 14) - 0.75 * ease(out / 40) + 0.22 * stay + 0.2 * last2 /* r4: the light of the blade lies on the broken stone itself */ : 0) + 1.3 * Math.exp(-((last / 6) ** 2)), out > 0 ? 9 : 5.5);
    if (last > 0 && last < 34) u.uWave.value.set(MARK.x, MARK.z, last * 1.3 + 2, 1.0 * (1 - last / 34)); else u.uWave.value.set(MARK.x, MARK.z, out * 1.8 + 2, out > 0 && out < 26 ? 2.3 * (1 - out / 26) : 0);
    // The world as a picture: taken on the tick of the click, then parted.
    if (this.previous < OPEN && f >= OPEN) pass.take = true; u.uVoid.value = f >= OPEN && f < BURST ? 1 : 0; u.uGlow.value = over >= 0 ? 0.03 + 0.8 * Math.exp(-over / 7) + (f < GO ? 0 : 0.55 * ease((f - GO) / 10)) : 0;
    this.wake.update(f, this.palm, this.light(f), this.pivot); toEye(this.p.copy(MARK).addScaledVector(WAY, -5.5), this.pieces.lamp); this.pieces.u.uLamp.value.set(this.pieces.lamp.x, this.pieces.lamp.y, this.pieces.lamp.z, out > 0 ? 1.6 * Math.exp(-out / 9) + 2.3 * stay + 0.5 * last2 : 0); this.pieces.u.uHot.value = over < 0 ? 0 : 0.42 * last2 + 1.0 * Math.exp(-over / 11) + 0.10 + (f < HIT ? 0.35 * ease((f - GO) / 9) : out < 0 ? 0.8 : 1.0 * Math.exp(-out / 12)); { const k = clamp((f - GO) / 7); this.pieces.u.uFall.value.set(AIM[0] / 1920, 1 - AIM[1] / 1080, 0.012 + 0.03 * k + 0.05 * stop, f < GO ? 0 : 1.3 * k + 0.7 * stop); } this.pieces.u.uFade.value = clamp((f - MEND - 20) / 60); this.pieces.u.uLit.value = f < GO ? 1 : f < BURST ? 1 - 0.52 * ease((f - GO) / 8) : 1 + 0.25 * Math.exp(-out / 5) - 0.4 * Math.exp(-out / 1.2) + 0.55 * ease((f - FALL) / 30);
    const fell = this.pieces.update(f, dt, HEART, this.reduced);
    for (const b of fell) { if (b.s.size > 105) { toWorld(b.p, this.t); this.ground.fell(f, this.t.x, this.t.z, (b.s.size / 960) * 8.2, b.seed); this.rolling.puff(f, this.t.x, this.t.z, b.seed); if (b.s.size > 130) this.rolling.puff(f + 2, this.t.x + 1.6 * (b.seed - 0.5), this.t.z - 1.2 * b.seed, (b.seed * 7) % 1); } if (b.s.size > 60) this.pieces.splinter(f / 60, b.p, b.s.size > 110 ? Math.round(1 + b.s.size / 90) : 0, Math.min(2.6, b.s.size / 75), 5.5, b.s.c, 0.35, b.seed * 90); }
    if (this.previous < BURST && f >= BURST) for (let i = 0; i < CUTS.length; i++) for (let j = 0; j < 7; j++) { const c = CUTS[i]!, k = 0.18 + 0.1 * j, x = c.a[0] + (c.b[0] - c.a[0]) * k, y = c.a[1] + (c.b[1] - c.a[1]) * k; this.t.set(((x / 960 - 1) / 2.256064) * 40, ((1 - y / 540) / 4.010781) * 40, -40); this.pieces.splinter(f / 60, this.t, 3, 0.7 + 0.9 * hash(i * 7 + j), 21, [x, y], 1, i * 13 + j); }
    if (this.previous < EDGE && f >= EDGE) for (let j = 0; j < 16; j++) { const w = (j / 16) * 6.283, x = 960 + 900 * Math.cos(w), y = 520 + 470 * Math.sin(w); this.t.set(((x / 960 - 1) / 2.256064) * 40, ((1 - y / 540) / 4.010781) * 40, -40); this.pieces.splinter(f / 60, this.t, 5, 1.9, 12, [x, y], 0.8, 200 + j); }
    const second = f - EDGE, amp = this.reduced ? 0 : over >= 0 && over < 14 ? 8 * (1 - over / 14) : f >= HIT - 4 && f < HIT ? 4 : f >= HIT && f < BURST ? (f < HIT + 1 ? 14 : 3) : second >= 0 && second < 22 ? 19 * (1 - second / 22) ** 1.3 : out >= 0 && out < 26 ? 30 * (1 - out / 26) ** 1.3 : 0, n = Math.floor(f); u.uShake.value.set(((hash(n * 1.7) - 0.5) * 2 * amp) / 1920, ((hash(n * 2.9 + 4) - 0.5) * 2 * amp) / 1080);
    this.previous = f;
  }
}
