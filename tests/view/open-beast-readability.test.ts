import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { OPEN_ARENA } from "../../src/content/open-arena";
import { ELITES, GENERAL } from "../../src/content/rules";
import { createActors, DEATH_S, drawSize, OPEN_BEAST_SCALE } from "../../src/view/actors";
import type { BossModel } from "../../src/view/boss-model";
import { CLIP, CROWD_LOOKS, createCrowd, OPEN_BEAST_CONTACT_ALPHA, OPEN_BEAST_CONTACT_WIDTH, OPEN_BEAST_DISC_ALPHA, OPEN_BEAST_DISC_RADIUS_M, OPEN_BEAST_DISC_URL, type Crowd, type CrowdInstance } from "../../src/view/crowd";
import type { Renderer3D } from "../../src/view/renderer";
import { createStageView } from "../../src/view/stage";
import { addBeast, makeWorld } from "../sim/combat-fixture";

const renderer = () => ({ layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() } }) as unknown as Renderer3D;
const frame = { dt: 1 / 60, worldDt: 1 / 60, alpha: 1, now: 0 } as FrameInfo;
const shadow = (crowd: Crowd) => crowd.group.getObjectByName("crowd-shadows") as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
const state = (over: Partial<CrowdInstance> = {}): CrowdInstance => ({ x: 0, y: 0, z: -10, heading: 0, clip: CLIP.move, clipTime: 0, flash: 0, squash: 1, dissolve: 0, tint: 0, size: 1, ...over });

describe("634b open-arena beast readability", () => {
  it("scales by gait and elite priority only in open, retaining general and king sizes", () => {
    expect(OPEN_BEAST_SCALE).toEqual({ swarm: 1.7, ordinary: 1.4, elite: 1.25 });
    for (const species of ["thach-thu", "phong-lang", "hoa-nha", "nham-vien", "thiet-giap-tru", "thiet-boi-lang-vuong"] as const) {
      for (const elite of [null, "cuong"] as const) {
        const plain = { species, elite, general: false, boss: species === "thiet-boi-lang-vuong" };
        const base = elite === null ? 1 : ELITES.sizePm / 1000;
        const factor = plain.boss ? 1 : elite !== null ? 1.25 : CROWD_LOOKS[species].gait === "swarm" ? 1.7 : 1.4;
        expect(drawSize(plain, true)).toBeCloseTo(base * factor);
        expect(drawSize(plain, false)).toBe(base);
        expect(drawSize(plain)).toBe(base);
        expect(drawSize({ ...plain, general: true }, true)).toBe(GENERAL.sizePm / 1000);
        expect(drawSize({ ...plain, boss: true }, true)).toBe(base);
      }
    }
    expect(drawSize({ species: "thach-thu", elite: "cuong", general: false }, true)).toBe(1.5625);
  });

  it.each([undefined, "fan", "open"] as const)("forwards the stage's live arena before actors: %s", arena => {
    const world = { ...makeWorld({ mode: "survival", phase: "prep" }).world, arena };
    const b = addBeast(world, "phong-lang");
    const before = JSON.stringify(world);
    const r = renderer(), stage = createStageView(r, world.stage);
    const actors = createActors(r, { hitReactions: false, openArena: () => stage.openArena });
    try {
      stage.frame(world, frame);
      actors.frame(world, frame);
      expect(stage.openArena).toBe(arena === "open");
      const p = { x: 0, y: 0, z: 0 };
      expect(actors.locate(b.slot, b.serial, "top", p)).toBe(true);
      expect(p.y).toBeCloseTo(CROWD_LOOKS[b.species].sizeM[1] * (arena === "open" ? 1.4 : 1) + 0.2);
      expect(shadow(actors.crowd).material.uniforms.uContactOpacity!.value).toBe(arena === "open" ? 0.55 : 0.72);
      expect(JSON.stringify(world)).toBe(before);
    } finally { actors.dispose(); stage.dispose(); }
  });

  it.each([false, true])("applies type-specific size to the actual body and anchors without mutating the sim: %s", open => {
    const { world } = makeWorld();
    const beasts = [
      addBeast(world, "thach-thu", { x: -4 }),
      addBeast(world, "phong-lang", { x: -2 }),
      addBeast(world, "thach-thu", { x: 2, elite: "cuong" }),
      addBeast(world, "lang-dau-dan", { x: 4 }),
    ];
    const before = JSON.stringify(world);
    const actors = createActors(renderer(), { hitReactions: false, openArena: () => open });
    try {
      actors.frame(world, frame);
      const expected = open ? [1.7, 1.4, 1.5625, 1.4] : [1, 1, 1.25, 1.4];
      for (const [i, beast] of beasts.entries()) {
        const p = { x: 0, y: 0, z: 0 };
        expect(actors.locate(beast.slot, beast.serial, "top", p)).toBe(true);
        // Generals use their family's layer.
        const species = beast.general ? "phong-lang" : beast.species;
        expect(p.y).toBeCloseTo(CROWD_LOOKS[species].sizeM[1] * expected[i]! + 0.2);
      }
      expect(JSON.stringify(world)).toBe(before);
    } finally { actors.dispose(); }
  });

  it.each(["procedural", "vat"] as const)("uses one existing rim and updates its arena uniform without recompilation: %s", mode => {
    let open = false;
    const crowd = createCrowd(renderer(), mode, { capacity: 4, models: false, openArena: () => open });
    try {
      crowd.add(1, "phong-lang");
      const name = mode === "vat" ? "crowd-vat-phong-lang" : "crowd-phong-lang";
      const body = crowd.group.getObjectByName(name) as THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshToonMaterial>;
      const toon = THREE.ShaderLib.toon!;
      const shader = { uniforms: {}, vertexShader: toon.vertexShader, fragmentShader: toon.fragmentShader } as THREE.WebGLProgramParametersWithUniforms;
      body.material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      crowd.set(1, state()); crowd.update(0);
      expect(shader.uniforms.uOpenArena!.value).toBe(0);
      const fragment = shader.fragmentShader;
      open = true; crowd.update(0);
      expect(shader.uniforms.uOpenArena!.value).toBe(1);
      expect(shader.fragmentShader).toBe(fragment);
      expect(fragment.match(/float crowdRim =/g)).toHaveLength(1);
      // Existing status tint path remains present beside the warmer plain-body rim.
      expect(fragment).toContain("totalEmissiveRadiance += vTint * vState.w * 0.12");
      open = false; crowd.update(0);
      expect(shader.uniforms.uOpenArena!.value).toBe(0);
    } finally { crowd.dispose(); }
  });

  it("shadows every living species at body size, excludes deaths and removes recycled records", () => {
    const crowd = createCrowd(renderer(), "procedural", { capacity: 16, models: false, openArena: () => true });
    const species = ["thach-thu", "phong-lang", "hoa-nha", "nham-vien", "thiet-giap-tru", "lang-dau-dan", "thiet-boi-lang-vuong"] as const;
    try {
      species.forEach((id, i) => {
        crowd.add(i, id);
        crowd.set(i, state({ x: i * 4, size: 1.2, lift: id === "hoa-nha" ? 2 : 0 }));
      });
      crowd.update(0);
      const mesh = shadow(crowd), data = mesh.geometry.getAttribute("iData"), pos = mesh.geometry.getAttribute("iPos");
      expect(OPEN_BEAST_CONTACT_ALPHA).toBe(0.55);
      expect(OPEN_BEAST_CONTACT_WIDTH).toBe(1.3);
      expect(mesh.material.uniforms.uContactOpacity!.value).toBe(0.55);
      expect(mesh.geometry.instanceCount).toBe(species.length + 1); // Flyer keeps its tether.
      const contacts: number[] = [];
      for (let k = 0; k < mesh.geometry.instanceCount; k++) if (data.getZ(k) === 0) {
        const index = Math.round(pos.getX(k) / 4), look = CROWD_LOOKS[species[index]!];
        contacts.push(index);
        const factor = look.gait === "flyer" ? 0.95 : 1;
        expect(data.getX(k)).toBeCloseTo(Math.max(look.sizeM[0], look.sizeM[2]) * 1.2 * 1.3 * factor, 5);
        expect(data.getY(k)).toBe(1);
      }
      expect(contacts).toEqual([0, 1, 2, 3, 4, 5, 6]);
      crowd.set(1, state({ clip: CLIP.death, dissolve: 0.1 })); crowd.update(0);
      expect(mesh.geometry.instanceCount).toBe(species.length);
      species.forEach((_, i) => crowd.remove(i)); crowd.update(0);
      expect(mesh.geometry.instanceCount).toBe(0);
      crowd.add(1, "phong-lang"); crowd.set(1, state()); crowd.update(0);
      expect(mesh.geometry.instanceCount).toBe(1);
    } finally { crowd.dispose(); }
  });

  it("drops the contact shadow at death while retaining the body's dissolve", () => {
    const { world } = makeWorld();
    const b = addBeast(world, "phong-lang");
    const actors = createActors(renderer(), { hitReactions: false, openArena: () => true });
    try {
      actors.frame(world, frame);
      expect(shadow(actors.crowd).geometry.instanceCount).toBe(1);
      b.alive = false; actors.frame(world, frame);
      expect(actors.drawn).toBe(1);
      expect(shadow(actors.crowd).geometry.instanceCount).toBe(0);
      actors.frame(world, { ...frame, dt: DEATH_S });
      expect(actors.drawn).toBe(0);
      expect(actors.crowd.has(b.serial)).toBe(false);
    } finally { actors.dispose(); }
  });

  it("adds the supplied soft disc only inside the open formation, after its transparent art", () => {
    let open = false;
    const crowd = createCrowd(renderer(), "procedural", { capacity: 8, models: false, openArena: () => open });
    const x = OPEN_ARENA.hero.xMm / 1000, z = OPEN_ARENA.hero.zMm / 1000;
    const places = [
      [x, z], [x + 5.5, z], [x, z - 5.5],
      [x + 5.501, z], [x + 4, z + 4], [0, 0],
    ];
    const kinds = () => {
      const mesh = shadow(crowd), data = mesh.geometry.getAttribute("iData");
      return Array.from({ length: mesh.geometry.instanceCount }, (_, i) => data.getZ(i));
    };
    try {
      expect(OPEN_BEAST_DISC_RADIUS_M).toBe(5.5);
      expect(OPEN_BEAST_DISC_ALPHA).toBe(0.4);
      places.forEach(([px, pz], i) => { crowd.add(i, "phong-lang"); crowd.set(i, state({ x: px!, z: pz!, size: 1.4 })); });
      crowd.update(0);
      const mesh = shadow(crowd);
      expect(kinds()).toEqual([0, 0, 0, 0, 0, 0]);
      expect(mesh.renderOrder).toBe(1);
      expect(mesh.material.uniforms.uOpenDisc!.value).toBeNull();
      expect(mesh.geometry.getAttribute("iData").getX(0)).toBeCloseTo(1.6 * 1.4 * 1.1);
      open = true; crowd.update(0);
      expect(kinds()).toEqual([4, 0, 4, 0, 4, 0, 0, 0, 0]);
      expect(mesh.renderOrder).toBeGreaterThan(3);
      expect(mesh.material.depthTest).toBe(true);
      expect(mesh.material.depthWrite).toBe(false);
      const data = mesh.geometry.getAttribute("iData"), pos = mesh.geometry.getAttribute("iPos");
      for (const i of [0, 2, 4]) {
        expect(data.getY(i)).toBeCloseTo(0.4);
        expect(data.getX(i)).toBeCloseTo(1.6 * 1.4 * 1.3 * 2);
        expect(pos.getY(i)).toBeGreaterThan(0.028); // Hero sigil above formation at 0.012 m.
      }
      // Leaving the disc or dying removes its contrast mark immediately.
      crowd.set(0, state({ x: 6, z }));
      crowd.set(1, state({ x, z, clip: CLIP.death }));
      crowd.update(0);
      expect(kinds().filter(kind => kind === 4)).toHaveLength(1);
      open = false; crowd.update(0);
      expect(kinds().every(kind => kind === 0)).toBe(true);
      expect(mesh.renderOrder).toBe(1);
      expect(mesh.material.uniforms.uContactOpacity!.value).toBe(0.72);
    } finally { crowd.dispose(); }
  });

  it("keeps full flyer and ring capacity on the formation and releases the reused texture", () => {
    const texture = new THREE.Texture();
    const dispose = vi.spyOn(texture, "dispose");
    const load = vi.spyOn(THREE.TextureLoader.prototype, "load").mockReturnValue(texture);
    vi.stubGlobal("document", {});
    const crowd = createCrowd(renderer(), "procedural", { capacity: 4, models: false, openArena: () => true });
    try {
      for (let i = 0; i < 4; i++) {
        crowd.add(i, "hoa-nha");
        crowd.set(i, state({ x: i, z: -18, lift: 2 }));
      }
      crowd.setRings(Array.from({ length: 64 }, () => ({ x: 0, y: 0, z: -18, radius: 1, alpha: 1, colour: "#ffffff" })));
      crowd.update(0); crowd.update(0);
      const mesh = shadow(crowd);
      expect(mesh.geometry.instanceCount).toBe(4 * 3 + 64);
      expect(load).toHaveBeenCalledExactlyOnceWith(OPEN_BEAST_DISC_URL);
      expect(mesh.material.uniforms.uOpenDisc!.value).toBe(texture);
      expect(crowd.drawCalls()).toBe(3); // Bodies, hulls, and the existing single ground batch.
    } finally { crowd.dispose(); load.mockRestore(); vi.unstubAllGlobals(); }
    expect(dispose).toHaveBeenCalledOnce();
  });

  it.each([false, true])("retains only an open king's shadow after the GLB takes its body: %s", async open => {
    const { world } = makeWorld();
    const b = addBeast(world, "thiet-boi-lang-vuong");
    const model = { root: new THREE.Group(), heightM: 3, reachM: 2, pose: vi.fn(), attack: vi.fn(), cancel: vi.fn(), dispose: vi.fn() } as unknown as BossModel;
    const actors = createActors(renderer(), { hitReactions: false, openArena: () => open, loadBoss: async () => model });
    try {
      actors.frame(world, frame); await Promise.resolve(); actors.frame(world, frame);
      expect(model.pose).toHaveBeenCalled();
      expect(shadow(actors.crowd).geometry.instanceCount).toBe(open ? 1 : 0);
      if (open) {
        const body = actors.crowd.group.getObjectByName("crowd-thiet-boi-lang-vuong") as THREE.InstancedMesh;
        const matrix = new THREE.Matrix4(); body.getMatrixAt(0, matrix);
        expect(matrix.elements.slice(0, 12).every(value => value === 0)).toBe(true);
      }
      b.alive = false; actors.frame(world, frame);
      expect(shadow(actors.crowd).geometry.instanceCount).toBe(0);
      actors.frame(world, { ...frame, dt: DEATH_S });
      expect(actors.crowd.has(b.serial)).toBe(false);
    } finally { actors.dispose(); }
  });

  it("retains the legacy flyer's spot/tether and fading shadow, and honors shadows:false", () => {
    for (const shadows of [true, false]) {
      const crowd = createCrowd(renderer(), "procedural", { capacity: 4, models: false, shadows });
      try {
        crowd.add(1, "hoa-nha"); crowd.set(1, state({ clip: CLIP.death, dissolve: 0.25, lift: 2 })); crowd.update(0);
        if (!shadows) { expect(shadow(crowd)).toBeUndefined(); continue; }
        const mesh = shadow(crowd), data = mesh.geometry.getAttribute("iData");
        expect(mesh.material.uniforms.uContactOpacity!.value).toBe(0.72);
        expect(mesh.geometry.instanceCount).toBe(2);
        expect(data.getZ(0)).toBe(1); expect(data.getZ(1)).toBe(2);
        expect(data.getY(0)).toBe(0.75);
      } finally { crowd.dispose(); }
    }
  });

  it("does not load or draw the open contrast disc when shadows are disabled", () => {
    const load = vi.spyOn(THREE.TextureLoader.prototype, "load");
    const crowd = createCrowd(renderer(), "procedural", { capacity: 1, models: false, shadows: false, openArena: () => true });
    try {
      crowd.add(1, "phong-lang"); crowd.set(1, state({ z: -18 })); crowd.update(0);
      expect(shadow(crowd)).toBeUndefined();
      expect(load).not.toHaveBeenCalled();
    } finally { crowd.dispose(); load.mockRestore(); }
  });
});
