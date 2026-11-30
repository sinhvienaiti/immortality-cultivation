import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { BeastState, FeedbackTier, HitSource, LocalState, SimEvent, World } from "../../src/content/types";
import { createActors, DEATH_S, drawSize, HIT_ATTACK_S, HIT_FLASH_MAX, HIT_FLASH_S, HIT_LEAN_MAX, HIT_TINT } from "../../src/view/actors";
import { BEAST_MOTE_CAPACITY, BEAST_MOTE_MIN_M, createBeastMotes } from "../../src/view/beast-motes";
import { CROWD_LOOKS } from "../../src/view/crowd";
import { placeCamera, VIEW, type Renderer3D } from "../../src/view/renderer";

function renderer(): Renderer3D {
  return { layers: { actors: new THREE.Group(), ground: new THREE.Group(), fx: new THREE.Group() } } as unknown as Renderer3D;
}
function beast(slot = 0, over: Partial<BeastState> = {}): BeastState {
  return { slot, serial: slot + 100, alive: true, freed: false, species: "phong-lang", tier: "small", elite: null,
    general: false, boss: false, cluster: -1, x: 0, z: -600_000, y: 0, mode: "walk", seal: -1,
    posture: null, hardUntil: -1, slows: [], ...over } as BeastState;
}
function hit(b: BeastState, source: HitSource = "auto", tier: FeedbackTier = 5): SimEvent {
  return { tick: 1, type: "hit", beast: { slot: b.slot, serial: b.serial }, source, tier, x: 0, z: -10, amount: 1, damageType: "physical" } as SimEvent;
}
function death(b: BeastState, by: HitSource = "slot2", tier: FeedbackTier = 3): SimEvent {
  return { tick: 1, type: "death", beast: { slot: b.slot, serial: b.serial }, species: b.species,
    by, x: 0, z: -10, cluster: -1, clusterDone: false, tier };
}
function fixture(reduced = false, enabled = true, over: Partial<BeastState> = {}) {
  const r = renderer();
  const texture = new THREE.Texture();
  const actors = createActors(r, { capacity: 100, reduced: () => reduced, hitReactions: enabled, moteTexture: texture, loadBoss: () => new Promise(() => {}) });
  const b = beast(0, over);
  const w = { tick: 1, beasts: { list: [b] } } as unknown as World;
  const info = { dt: 0, worldDt: 0, alpha: 1, now: 0, local: {} as LocalState } satisfies FrameInfo;
  const record = { flash: 0, knockX: 0, knockZ: 0, squash: 1, dissolve: 0, lift: 0 };
  const write = actors.crowd.set.bind(actors.crowd);
  vi.spyOn(actors.crowd, "set").mockImplementation((id, s) => {
    record.flash = s.flash; record.knockX = s.knockX ?? 0; record.knockZ = s.knockZ ?? 0;
    record.squash = s.squash; record.dissolve = s.dissolve; record.lift = s.lift ?? 0;
    write(id, s);
  });
  const probe = new Float32Array(4);
  let time = 0;
  function frame(t: number) {
    info.dt = info.worldDt = t - time;
    time = t; info.now = t * 1000;
    actors.frame(w, info);
    actors.crowd.readHit(b.serial, probe);
  }
  frame(0);
  return { r, texture, actors, b, w, record, probe, frame,
    send(source: HitSource = "auto", tier: FeedbackTier = 5) { actors.onEvents([hit(b, source, tier)], w); },
    frost() { actors.onEvents([{ tick: 1, type: "skill-fx", seat: 0, skill: "frost-lance", stage: "frost-hit", x: 0, z: 0,
      toX: 0, toZ: -10, count: 1, frost: { castId: 1, castTick: 0, launchTick: 0, impactTick: 1, radiusMm: 5000,
        beast: { slot: b.slot, serial: b.serial }, holdTicks: 20 } }], w); },
    kill(by: HitSource = "slot2", tier: FeedbackTier = 3) { b.alive = false; actors.onEvents([death(b, by, tier)], w); },
    dispose() { actors.dispose(); texture.dispose(); },
  };
}

describe("beast hit reactions (view only)", () => {
  it("xa7 v4: tosses Frost victims 0.8 m and lands within 0.42 s, including same-hit deaths, without moving the sim", () => {
    for (const killed of [false, true]) {
      const f = fixture();
      const sim = { x: f.b.x, y: f.b.y, z: f.b.z };
      f.send("slot4");
      if (killed) f.kill("slot4");
      f.frost(); f.frame(0);
      expect(f.record.lift).toBe(0);
      f.frame(0.045); expect(f.record.lift).toBeGreaterThan(0.5);
      f.frame(0.12); expect(f.record.lift).toBeCloseTo(0.8, 9);
      f.frame(0.27); expect(f.record.lift).toBeCloseTo(0.4, 9);
      f.frame(0.42); expect(f.record.lift).toBe(0);
      expect({ x: f.b.x, y: f.b.y, z: f.b.z }).toEqual(sim);
      f.dispose();
    }
  });

  it("keeps Frost lift disabled under reduced motion and the previous-reaction control", () => {
    for (const [reduced, enabled] of [[true, true], [false, false]] as const) {
      const f = fixture(reduced, enabled); f.frost(); f.frame(0.09);
      expect(f.record.lift).toBe(0);
      f.kill("slot4"); f.frost(); f.frame(0.18); expect(f.record.lift).toBe(0);
      f.dispose();
    }
  });

  it("has all ten HitSource colours with linear RGB channels <= 0.9", () => {
    expect(Object.keys(HIT_TINT).sort()).toEqual(["auto", "slot1", "slot2", "slot4", "slot5", "seal", "cleanse", "mechanism", "consumable", "formation"].sort());
    for (const rgb of Object.values(HIT_TINT)) for (const channel of rgb) {
      expect(channel).toBeGreaterThanOrEqual(0); expect(channel).toBeLessThanOrEqual(0.9);
    }
  });

  it("peaks within 60 ms, springs home by 280 ms, scales by body/tier and weights elite/general motion", () => {
    const f = fixture(); f.send();
    f.frame(0); expect(f.record.knockZ).toBeCloseTo(0, 9); expect(f.probe[3]).toBe(0);
    f.frame(HIT_ATTACK_S);
    expect(f.record.knockZ).toBeCloseTo(-0.85, 6);
    expect(f.record.squash).toBeCloseTo(0.72, 6);
    expect(f.probe[3]).toBeCloseTo(HIT_LEAN_MAX, 6);
    f.frame(0.155); expect(f.record.knockZ).toBeGreaterThan(0); // Small spring overshoot.
    f.frame(0.28); expect(f.record.knockZ).toBeCloseTo(0, 9); expect(f.probe[3]).toBe(0);
    expect(f.record.squash).toBe(1);
    f.dispose();
    for (const over of [{ elite: "cuong" }, { general: true }, { boss: true, species: "thiet-boi-lang-vuong", tier: "boss" }] as const) {
      // The real boss loader is intentionally kept dormant for this crowd-placeholder test.
      const g = fixture(false, true, over);
      g.send(); g.frame(HIT_ATTACK_S);
      expect(Math.abs(g.record.knockZ)).toBeCloseTo(CROWD_LOOKS[g.b.species].sizeM[1] * drawSize(g.b) * 0.5, 6);
      expect(Math.abs(g.probe[3]!)).toBeLessThanOrEqual(HIT_LEAN_MAX / 2 + 1e-7);
      g.dispose();
    }
    const low = fixture(); low.send("auto", 0); low.frame(HIT_ATTACK_S);
    expect(Math.abs(low.record.knockZ)).toBeCloseTo(0.85 * 0.74, 6);
    expect(low.probe[3]).toBeCloseTo(HIT_LEAN_MAX / 6, 6); low.dispose();
  });

  it("throttles ten auto hits in 0.1 s to one start; accepts again at 0.12 s", () => {
    const f = fixture(); f.send(); f.frame(0);
    for (let k = 1; k < 10; k += 1) {
      const t = k / 100;
      f.frame(t); f.send(); f.frame(t);
      expect(f.record.flash).toBeCloseTo(HIT_FLASH_MAX * (1 - t / HIT_FLASH_S), 6);
    }
    f.frame(0.12); f.send("slot2"); f.frame(0.12);
    expect(f.record.flash).toBeCloseTo(HIT_FLASH_MAX);
    expect(Array.from(f.probe.slice(0, 3))).toEqual(HIT_TINT.slot2.map(Math.fround));
    f.dispose();
  });

  it("drops slot1 tint, lean and kit restarts for 0.15 s; other-source and slot1 gates are independent", () => {
    const f = fixture(); f.send("slot1"); f.frame(0);
    expect(f.record.flash).toBeLessThanOrEqual(0.45);
    for (let k = 1; k <= 14; k += 1) {
      const t = k / 100; f.frame(t); f.send("slot1"); f.frame(t);
      expect(f.record.flash).toBeCloseTo(HIT_FLASH_MAX * 0.45 * Math.max(0, 1 - t / HIT_FLASH_S), 6);
      expect(f.probe[3]).toBeLessThanOrEqual(HIT_LEAN_MAX + 1e-7);
    }
    expect(Array.from(f.probe.slice(0, 3))).toEqual(HIT_TINT.slot1.map(c => Math.fround(c * 0.45)));
    f.frame(0.15); f.send("slot1"); f.frame(0.15);
    expect(f.record.flash).toBeCloseTo(HIT_FLASH_MAX * 0.45);
    f.send("auto"); f.frame(0.15); expect(f.record.flash).toBeCloseTo(HIT_FLASH_MAX);
    f.frame(0.30); f.send("auto"); f.frame(0.30);
    f.frame(0.31); const before = f.record.flash; f.send("slot1"); f.frame(0.31);
    expect(f.record.flash).toBeCloseTo(before); // max, not a sum or a weaker replacement.
    f.dispose();
  });

  it("keeps reduced motion still, and hitReactions:false matches the old kit reaction/death path", () => {
    const f = fixture(true); f.send(); f.frame(0.045);
    expect(f.record.knockX).toBe(0); expect(f.record.knockZ).toBeCloseTo(0, 9); expect(f.probe[3]).toBe(0);
    f.kill(); f.frame(0.1); expect(f.record.squash).toBe(1); expect(f.probe[3]).toBe(0);
    f.frame(0.35); expect(f.actors.drawn).toBe(0); f.dispose();
    const old = fixture(false, false); old.send(); old.frame(0);
    expect(old.record.flash).toBe(1); expect(old.probe[0]).toBe(-1); expect(old.probe[3]).toBe(0);
    expect(old.r.layers.actors.getObjectByName("beast-death-motes")).toBeUndefined();
    old.kill(); old.frame(0.02);
    expect(old.record.knockZ).toBe(0); expect(old.record.squash).toBe(1);
    expect(old.record.flash).toBeGreaterThan(0.55); old.dispose();
  });

  it("stays continuous for 600 seeded random 8-40 ms frames outside accepted flash starts", () => {
    const f = fixture(); let seed = 565; let now = 0; let lastStart = -1e9;
    function rand() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; }
    for (let k = 0; k < 600; k += 1) {
      const before = f.record.flash;
      now += 0.008 + rand() * 0.032;
      f.frame(now);
      let started = false;
      if (rand() < 0.6) {
        started = now - lastStart >= 0.12 - 1e-9;
        if (started) lastStart = now;
        f.send(); f.frame(now);
      }
      if (!started) expect(Math.abs(f.record.flash - before)).toBeLessThanOrEqual(0.2);
    }
    f.dispose();
  });

  it("samples flash at 50 ms and lean at 100 ms identically at 60 and 144 fps", () => {
    function samples(fps: number) {
      const f = fixture(); f.send();
      for (let i = 1; i / fps < 0.05; i += 1) f.frame(i / fps);
      f.frame(0.05); const flash = f.record.flash;
      for (let t = 0.05 + 1 / fps; t < 0.1; t += 1 / fps) f.frame(t);
      f.frame(0.1); const lean = f.probe[3]!; f.dispose(); return [flash, lean];
    }
    const a = samples(60), b = samples(144);
    for (let i = 0; i < a.length; i += 1) expect(Math.abs(a[i]! - b[i]!)).toBeLessThanOrEqual(0.02);
  });

  it("projects a strong kick past 4 px for a 20 px silhouette and mote art past 6 px at the survival camera", () => {
    const camera = new THREE.PerspectiveCamera(VIEW.fovDeg, 1280 / 720, VIEW.near, VIEW.far);
    placeCamera(camera, VIEW.tiltDeg, VIEW.distanceM, 0, -10);
    const screen = (x: number, y: number, z: number) => {
      const p = new THREE.Vector3(x, y, z).project(camera);
      return new THREE.Vector2((p.x + 1) * 640, (1 - p.y) * 360);
    };
    const f = fixture(); f.send(); f.frame(HIT_ATTACK_S);
    const kick = Math.abs(f.record.knockZ);
    const low = fixture(); low.send("auto", 0); low.frame(HIT_ATTACK_S);
    const lowKick = Math.abs(low.record.knockZ); low.dispose();
    const [w, h, d] = CROWD_LOOKS["phong-lang"].sizeM;
    let minKick = Infinity, minLowKick = Infinity, minMote = Infinity;
    for (const x of [-15, 0, 15]) for (const z of [-30, -10, 5]) {
      let top = Infinity, bottom = -Infinity;
      for (let bits = 0; bits < 8; bits += 1) {
        const p = screen(x + (bits & 1 ? w / 2 : -w / 2), bits & 2 ? h : 0, z + (bits & 4 ? d / 2 : -d / 2));
        top = Math.min(top, p.y); bottom = Math.max(bottom, p.y);
      }
      const bodyPx = bottom - top;
      const offsetPx = screen(x, h / 2, z).distanceTo(screen(x, h / 2, z - kick));
      // Normalize the complete body bounds (height AND depth), not just its vertical spine, to 20 px.
      minKick = Math.min(minKick, offsetPx * 20 / bodyPx);
      minLowKick = Math.min(minLowKick, screen(x, h / 2, z).distanceTo(screen(x, h / 2, z - lowKick)) * 20 / bodyPx);
      const half = BEAST_MOTE_MIN_M * 0.8 / 2; // Smallest shader scale, at birth.
      // star_07's alpha >= 0.1 bounds measure 343/512 of the art's width (ImageMagick).
      const artPx = screen(x - half, h * 0.4, z).distanceTo(screen(x + half, h * 0.4, z)) * 343 / 512;
      minMote = Math.min(minMote, artPx);
    }
    expect(minKick).toBeGreaterThanOrEqual(4);
    expect(minLowKick).toBeGreaterThanOrEqual(4);
    expect(minMote).toBeGreaterThanOrEqual(6);
    console.info(`565b projection 1280x720: 20px body T0/T5 kick >= ${minLowKick.toFixed(3)}/${minKick.toFixed(3)} px; mote alpha>=0.1 bounds >= ${minMote.toFixed(3)} px`);
    f.dispose();
  });
});

describe("death collapse and textured motes", () => {
  it("fades the brighter death flash within 0.2 per 8-40 ms frame, with bounded tint in both motion settings", () => {
    for (const reduced of [false, true]) {
      const f = fixture(reduced); f.kill(); f.frame(0);
      let seed = 565, now = 0, before = f.record.flash;
      expect(before).toBeLessThanOrEqual(0.9);
      while (f.actors.drawn > 0) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        now += 0.008 + seed / 2 ** 32 * 0.032;
        f.frame(now);
        expect(Math.abs(f.record.flash - before)).toBeLessThanOrEqual(0.2);
        for (let c = 0; c < 3; c += 1) {
          expect(f.probe[c]!).toBeGreaterThanOrEqual(0);
          expect(f.probe[c]!).toBeLessThanOrEqual(0.9);
        }
        before = f.record.flash;
      }
      f.dispose();
    }
  });

  it("collapses in the first 35%, dissolves by DEATH_S, and uses death.by for 6-10 secondary motes", () => {
    const f = fixture(); f.send("slot4"); f.frame(0.04);
    const startKick = f.record.knockZ, startLean = f.probe[3], startSquash = f.record.squash;
    f.kill("slot2", 4); f.frame(0.04);
    expect(f.record.knockZ).toBeCloseTo(startKick, 6);
    expect(f.probe[3]).toBeCloseTo(startLean!, 6);
    expect(f.record.squash).toBeCloseTo(startSquash, 6);
    const mesh = f.r.layers.actors.getObjectByName("beast-death-motes") as THREE.InstancedMesh;
    expect(mesh).toBeInstanceOf(THREE.InstancedMesh);
    const births = mesh.geometry.getAttribute("iSpawn");
    let spawned = 0;
    for (let k = 0; k < births.count; k += 1) if (births.getW(k) >= 0) spawned += 1;
    expect(spawned).toBe(11); // Ten motes and one faint ground halo, in the same draw.
    const kinds = mesh.geometry.getAttribute("iKind");
    expect(Array.from(kinds.array).filter(k => k === 1)).toHaveLength(1);
    expect(births.getY(10)).toBeCloseTo(0.035);
    const tint = mesh.geometry.getAttribute("iTint");
    expect([tint.getX(0), tint.getY(0), tint.getZ(0)]).toEqual(HIT_TINT.slot2.map(Math.fround));
    for (let k = 0; k < spawned; k += 1) for (let c = 0; c < 3; c += 1) expect(tint.array[k * 4 + c]).toBeLessThanOrEqual(0.9);
    f.frame(0.13); const mid = f.record.squash; expect(mid).toBeLessThan(1);
    f.frame(0.25); expect(f.record.squash).toBeCloseTo(0.32); expect(f.record.squash).toBeLessThan(mid);
    expect(f.probe[3]).toBeGreaterThan(1); // Visible fall, in the last knock-back direction.
    expect(f.record.knockZ).toBeLessThan(0);
    expect(f.record.dissolve).toBeCloseTo(0.21 / DEATH_S);
    f.frame(0.65); expect(f.actors.drawn).toBe(0);
    f.frame(0.85); expect(mesh.visible).toBe(false); f.dispose();
  });

  it("falls back to the last hit tint, then ivory for an unknown death source", () => {
    for (const last of [undefined, "slot4"] as const) {
      const f = fixture(); if (last) f.send(last);
      f.b.alive = false;
      f.actors.onEvents([{ ...death(f.b), by: "unknown" } as unknown as SimEvent], f.w);
      const mesh = f.r.layers.actors.getObjectByName("beast-death-motes") as THREE.InstancedMesh;
      const rgb = mesh.geometry.getAttribute("iTint");
      expect([rgb.getX(0), rgb.getY(0), rgb.getZ(0)]).toEqual(HIT_TINT[last ?? "auto"].map(Math.fround)); f.dispose();
    }
  });

  it("uses at most two reduced-motion motes, with no collapse", () => {
    const f = fixture(true); f.kill(); f.frame(0.02);
    const mesh = f.r.layers.actors.getObjectByName("beast-death-motes") as THREE.InstancedMesh;
    const births = mesh.geometry.getAttribute("iSpawn"); let n = 0;
    for (let k = 0; k < births.count; k += 1) if (births.getW(k) >= 0) n += 1;
    expect(n).toBe(2); expect(f.record.squash).toBe(1); expect(f.probe[3]).toBe(0); f.dispose();
  });

  it("emits six to ten motes plus one softer halo, with 0.5-0.8 s lifetimes", () => {
    for (const tier of [0, 1, 2, 3, 4, 5] as const) {
      const f = fixture(); f.kill("slot2", tier);
      const mesh = f.r.layers.actors.getObjectByName("beast-death-motes") as THREE.InstancedMesh;
      const birth = mesh.geometry.getAttribute("iSpawn"), drift = mesh.geometry.getAttribute("iDrift"), kind = mesh.geometry.getAttribute("iKind"), tint = mesh.geometry.getAttribute("iTint");
      let motes = 0, halos = 0;
      for (let i = 0; i < birth.count; i += 1) if (birth.getW(i) >= 0) {
        if (kind.getX(i) > 0) { halos += 1; expect(drift.getY(i)).toBe(0); }
        else { motes += 1; expect(drift.getY(i)).toBeGreaterThan(0); expect(tint.getW(i)).toBeGreaterThanOrEqual(BEAST_MOTE_MIN_M - 1e-7); }
        expect(drift.getW(i)).toBeGreaterThanOrEqual(0.5);
        expect(drift.getW(i)).toBeLessThanOrEqual(0.8 + 1e-7);
      }
      expect(motes).toBe(6 + Math.min(4, tier)); expect(halos).toBe(1);
      f.frame(0.8); expect(mesh.visible).toBe(false); f.dispose();
    }
  });

  it("overwrites oldest slots in one fixed InstancedMesh, expires within 0.9 s, and allocates no new instances/buffers", () => {
    const texture = new THREE.Texture(); const pool = createBeastMotes({ texture, haloTexture: texture });
    const mesh = pool.object3d; const geometry = mesh.geometry; const material = mesh.material;
    const matrix = mesh.instanceMatrix; const starts = geometry.getAttribute("iSpawn");
    const drift = geometry.getAttribute("iDrift"); const tint = geometry.getAttribute("iTint");
    const objectBefore = new THREE.Object3D(); const geometryBefore = new THREE.BufferGeometry(); const materialBefore = new THREE.Material();
    for (let i = 0; i < 50; i += 1) { pool.update(i / 100); pool.spawn(i, 1, 0, HIT_TINT.slot2, 8); }
    pool.update(0.49);
    expect(pool.spawned).toBe(450); expect(pool.active).toBe(BEAST_MOTE_CAPACITY);
    // Eight motes plus one halo: spawn 256 overwrote slot zero at t=0.28.
    expect(starts.getW(0)).toBeCloseTo(0.28, 6);
    expect(mesh.count).toBe(BEAST_MOTE_CAPACITY); expect(mesh.geometry).toBe(geometry); expect(mesh.material).toBe(material);
    expect(mesh.instanceMatrix).toBe(matrix); expect(geometry.getAttribute("iSpawn")).toBe(starts);
    expect(geometry.getAttribute("iDrift")).toBe(drift); expect(geometry.getAttribute("iTint")).toBe(tint);
    const objectAfter = new THREE.Object3D(); const geometryAfter = new THREE.BufferGeometry(); const materialAfter = new THREE.Material();
    expect(objectAfter.id - objectBefore.id).toBe(1); expect(geometryAfter.id - geometryBefore.id).toBe(1); expect(materialAfter.id - materialBefore.id).toBe(1);
    pool.update(1.39); expect(pool.active).toBe(0); expect(mesh.visible).toBe(false);
    pool.dispose(); texture.dispose();
    geometryBefore.dispose(); geometryAfter.dispose(); materialBefore.dispose(); materialAfter.dispose();
  });

  it("leaves the crowd draw-call count unchanged and adds exactly one mote InstancedMesh", () => {
    const old = fixture(false, false), next = fixture();
    expect(next.actors.crowd.drawCalls()).toBe(old.actors.crowd.drawCalls());
    const extra = next.r.layers.actors.children.filter(o => o.name === "beast-death-motes");
    expect(extra).toHaveLength(1); expect(extra[0]).toBeInstanceOf(THREE.InstancedMesh);
    old.dispose(); next.dispose();
  });
});

it("reports median actors.frame CPU for 100 beasts / 30 hits per frame, without timing assertions", () => {
  function bench(enabled: boolean) {
    const r = renderer(), texture = new THREE.Texture();
    const actors = createActors(r, { capacity: 100, hitReactions: enabled, moteTexture: texture });
    const list = Array.from({ length: 100 }, (_, i) => beast(i, { x: (i % 10 - 5) * 60_000, z: -(5 + Math.floor(i / 10)) * 60_000 }));
    const w = { tick: 1, beasts: { list } } as unknown as World;
    const info = { now: 0, dt: 1 / 60, worldDt: 1 / 60, alpha: 1, local: {} as LocalState } satisfies FrameInfo;
    const events = list.slice(0, 30).map(b => hit(b));
    const timings = new Float64Array(200);
    actors.frame(w, info);
    const meshes = actors.crowd.group.children.filter(o => o instanceof THREE.InstancedMesh) as THREE.InstancedMesh[];
    const buffers = meshes.map(o => [o.instanceMatrix, o.geometry.getAttribute("aHit"), o.geometry.getAttribute("aState")]);
    const objectBefore = new THREE.Object3D(), geometryBefore = new THREE.BufferGeometry(), materialBefore = new THREE.Material();
    for (let i = 0; i < 220; i += 1) {
      info.now = (i + 1) * 1000 / 60;
      actors.onEvents(events, w);
      const start = performance.now(); actors.frame(w, info); const elapsed = performance.now() - start;
      if (i >= 20) timings[i - 20] = elapsed;
    }
    const objectAfter = new THREE.Object3D(), geometryAfter = new THREE.BufferGeometry(), materialAfter = new THREE.Material();
    expect(objectAfter.id - objectBefore.id).toBe(1); expect(geometryAfter.id - geometryBefore.id).toBe(1); expect(materialAfter.id - materialBefore.id).toBe(1);
    for (let i = 0; i < meshes.length; i += 1) {
      expect(meshes[i]!.instanceMatrix).toBe(buffers[i]![0]);
      expect(meshes[i]!.geometry.getAttribute("aHit")).toBe(buffers[i]![1]);
      expect(meshes[i]!.geometry.getAttribute("aState")).toBe(buffers[i]![2]);
    }
    timings.sort(); const median = (timings[99]! + timings[100]!) / 2;
    actors.dispose(); texture.dispose(); geometryBefore.dispose(); geometryAfter.dispose(); materialBefore.dispose(); materialAfter.dispose();
    return median;
  }
  const before = bench(false), after = bench(true);
  console.info(`565 CPU actors.frame: false=${before.toFixed(4)} ms; true=${after.toFixed(4)} ms; delta=${(after - before).toFixed(4)} ms; 20 warmup / 200 samples`);
});
