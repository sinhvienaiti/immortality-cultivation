import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { subscribeViewSound, type ViewSoundCue } from "../../src/audio/skill-cues";
import { createXiangliuEmergeFx, EMERGE_END_S, EMERGE_PHASES } from "../../src/view/xiangliu-fx/emerge-fx";

const camera = new THREE.PerspectiveCamera(28, 16 / 9, .1, 500);
camera.position.set(0, 30, 40); camera.lookAt(0, 0, 0);
const centre = new THREE.Vector3(3, 0, -20);
const visible = (g: THREE.Group, prefix: string): number => g.children.filter(c => c.visible && c.name.startsWith("emerge-" + prefix)).length;

describe("Xiangliu emergence", () => {
  it("loads only library art and hides outside the rise window", async () => {
    const urls: string[] = [];
    const fx = await createXiangliuEmergeFx("/fx/", async (url) => { urls.push(url); return new THREE.Texture(); });
    expect(urls).toContain("/fx/earth/earth-big-burst.atlas.png");
    expect(urls).toContain("/fx/cloud-puffs/cloud01.png");
    expect(urls).toContain("/fx/thunder/thunder-pillar.atlas.png");
    fx.update(-1, centre, 5.7, camera, 1, false);
    expect(fx.group.visible).toBe(false);
    fx.update(EMERGE_END_S + .1, centre, 5.7, camera, 1, false);
    expect(fx.group.visible).toBe(false);
    expect(fx.shake).toBe(0);
  });

  it("plays the five phases in order on the rise clock", async () => {
    const fx = await createXiangliuEmergeFx("/fx/", async () => new THREE.Texture());
    const at = (age: number) => { fx.update(age, centre, 5.7, camera, 1, false); return fx.group; };
    let g = at(.4); // charge: cracks and rim dust, a rumble, no burst yet
    expect(visible(g, "crack")).toBeGreaterThan(0); expect(visible(g, "dust-creep")).toBeGreaterThan(0);
    expect(visible(g, "earth-burst")).toBe(0); expect(fx.shake).toBeGreaterThan(0);
    g = at(EMERGE_PHASES.release + .1); // release: the earth burst and a stronger kick
    expect(visible(g, "earth-burst")).toBeGreaterThan(0); expect(fx.shake).toBeGreaterThan(.4);
    g = at(1.6); // travel: the column and the rolling ground cloud
    expect(visible(g, "dust-column")).toBeGreaterThan(8); expect(visible(g, "dust-roll")).toBeGreaterThan(8);
    g = at(1.25); // impact: a bolt inside the dust, one breaking out, the flash light
    expect(visible(g, "bolt-inside")).toBeGreaterThan(0); expect(visible(g, "bolt-out")).toBeGreaterThan(0);
    expect(fx.light.intensity).toBeGreaterThan(1);
    g = at(4); // aftermath: sparks, the dust thinning
    expect(visible(g, "sparks")).toBeGreaterThan(0); expect(visible(g, "earth-burst")).toBe(0);
    // every layer stays inside the pit's neighbourhood
    for (const c of g.children) if (c.visible) expect(Math.hypot(c.position.x - centre.x, c.position.z - centre.z)).toBeLessThan(5.7 * 2.6);
  });

  it("halves particles and drops the shake under reduced motion", async () => {
    const fx = await createXiangliuEmergeFx("/fx/", async () => new THREE.Texture());
    fx.update(1.6, centre, 5.7, camera, 1, false);
    const full = visible(fx.group, "dust-column");
    fx.update(1.6, centre, 5.7, camera, 1, true);
    const soft = visible(fx.group, "dust-column");
    expect(soft).toBeLessThan(full); expect(soft).toBeLessThanOrEqual(9);
    fx.update(.85, centre, 5.7, camera, 1, true);
    expect(fx.shake).toBe(0);
  });

  it("sounds once per emergence on the live clock, never on a jump", async () => {
    const cues: ViewSoundCue[] = [];
    const unsubscribe = subscribeViewSound(c => cues.push(c));
    try {
      const fx = await createXiangliuEmergeFx("/fx/", async () => new THREE.Texture());
      fx.update(2.6, centre, 5.7, camera, 1, false); // the hidden warm-up pose
      expect(cues).toEqual([]);
      for (let t = 0; t < EMERGE_END_S; t += 1 / 60) fx.update(t, centre, 5.7, camera, 1, false);
      const phases = cues.map(c => c.kind === "emerge" ? c.phase : "");
      expect(phases.filter(p => p === "rumble")).toHaveLength(1);
      expect(phases.filter(p => p === "burst")).toHaveLength(1);
      expect(phases.filter(p => p === "thunder")).toHaveLength(4);
    } finally { unsubscribe(); }
  });
});
