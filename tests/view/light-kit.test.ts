/** The ported light-sword kit: colours and clock belong to one cast, nothing is global. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { LightCards, meltSeams, SEAMS } from "../../src/view/skills/light-sword/cards";
import { createLightKit, Flares, Inflow, LightBody, OrbitVeil, ShockFront, Sparks, Streak, type LightKit } from "../../src/view/skills/light-sword/kit";
import { createNoise } from "../../src/view/skills/light-sword/noise";
import { Bells, Sheaths, Trails, WheelVeil } from "../../src/view/skills/light-sword/swarm";
import { HEAT, TONES } from "../../src/view/skills/light-sword/tone";

function layers(kit: LightKit) {
  const scene = new THREE.Group(), warp = new THREE.Group();
  new Streak(kit, scene, warp, "sheath", 9); new Streak(kit, scene, warp, "wake", 8); new LightBody(kit, scene); new Inflow(kit, scene, warp); new ShockFront(kit, scene, warp);
  new Flares(kit, scene); new Sparks(kit, scene); new OrbitVeil(kit, scene); new Sheaths(kit, scene, 16, 9); new Trails(kit, scene, warp, 16, 8); new Bells(kit, scene, warp, 4, 11); new WheelVeil(kit, scene, 10);
  meltSeams(kit, new LightCards(kit, scene, "cracks", 2, "normal", [1, 1, 1]), kit.tone.name === "gold" ? "gold" : "galaxy");
  const materials = [scene, warp].flatMap(g => g.children.map(o => (o as THREE.Mesh).material as THREE.ShaderMaterial));
  return { scene, warp, materials };
}

describe("light-sword kit", () => {
  it("draws gold and galaxy in one frame: no ramp or clock is shared, the grain is", () => {
    const noise = createNoise(() => new THREE.DataTexture(new Uint8Array(4), 1, 1)), gold = createLightKit("gold", noise), galaxy = createLightKit("galaxy", noise);
    const a = layers(gold), b = layers(galaxy);
    gold.time.value = 1.5; galaxy.time.value = 9;
    const check = (list: THREE.ShaderMaterial[], kit: LightKit, time: number) => {
      const ramped = list.filter(m => m.uniforms.uRamp);
      expect(ramped.length).toBeGreaterThan(10);
      for (const m of ramped) {
        expect(m.uniforms.uRamp).toBe(kit.tone.ramp);
        expect((m.uniforms.uRamp!.value as THREE.Vector3[]).map(v => v.toArray())).toEqual(TONES[kit.tone.name].ramp);
        if (m.uniforms.uTime) expect(m.uniforms.uTime.value).toBe(time);
        expect(m.uniforms.uNoise!.value).toBe(noise.uniform.value);
      }
    };
    check(a.materials, gold, 1.5); check(b.materials, galaxy, 9);
    expect(a.materials.some(m => b.materials.includes(m))).toBe(false);
    gold.dispose(); expect(a.scene.children.length + a.warp.children.length).toBe(0); expect(b.scene.children.length).toBeGreaterThan(8);
    check(b.materials, galaxy, 9); galaxy.dispose(); noise.dispose();
  });

  it("frees every geometry and material it made, once a cast's kit goes", () => {
    const noise = createNoise(() => new THREE.DataTexture(new Uint8Array(4), 1, 1)), kit = createLightKit("platinum", noise), { scene, warp, materials } = layers(kit), freed = new Set<unknown>();
    const things = new Set<{ addEventListener(type: "dispose", f: () => void): void }>(materials);
    for (const g of [scene, warp]) for (const o of g.children) things.add((o as THREE.Mesh).geometry);
    for (const t of things) t.addEventListener("dispose", () => freed.add(t));
    kit.dispose(); expect(freed.size).toBe(things.size); noise.dispose();
  });

  it("holds the approved tones: the lab's numbers for gold, platinum and the galaxy's deeper blue", () => {
    expect(TONES.gold.ramp).toEqual([[.05, .008, .008], [.52, .085, .03], [1.5, .64, .05], [2.9, 1.74, .34], [4.6, 4, 2.1]]);
    expect(TONES.galaxy.ramp).toEqual([[.011, .008, .05], [.06, .12, .6], [.3, .8, 2], [1.35, 2.1, 3.05], [4.5, 4.35, 4.1]]);
    expect(TONES.galaxy.light).toEqual(TONES.platinum.light); expect(Object.keys(SEAMS)).toEqual(["gold", "galaxy"]);
  });

  const LAB = "/Volumes/SS990TPRO/htdocs/typing-game-review/captures/tu-tien/sword-guard-v17/APPROVED-r1/sword-guard-v17-kit.ts";
  it.skipIf(!existsSync(LAB))("keeps the locked film's shader text word for word", () => {
    const lab = readFileSync(LAB, "utf8"), ours = ["kit", "tone", "refract"].map(f => readFileSync(new URL("../../src/view/skills/light-sword/" + f + ".ts", import.meta.url), "utf8")).join("\n");
    expect(createHash("sha256").update(lab).digest("hex").slice(0, 12)).toBe("96496269a171");
    // Lines of GLSL that make colour; the refraction pass is the one rewritten part (a tint per lamp).
    const lines = (text: string) => new Set(text.split("\n").map(l => l.trim()).filter(l => /gl_FragColor|^float |^vec[234] |^heat |^p \+=|^a \*=/.test(l)));
    const mine = lines(ours), theirs = [...lines(lab.slice(0, lab.indexOf("class RefractPass")))];
    expect(theirs.length).toBeGreaterThan(80); expect(theirs.filter(l => !mine.has(l))).toEqual([]);
    expect(HEAT).toContain("uniform vec3 uRamp[5];");
  });
});
