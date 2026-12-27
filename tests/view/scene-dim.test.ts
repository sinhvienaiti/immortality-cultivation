/** The one writer of the world's light: overlaps, exact returns, no `visible` toggles (skills3-ingame B7). */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { SceneDim, SKILL_GRADE, type DimHost } from "../../src/view/scene-dim";
import { SkillLamps } from "../../src/view/skill-lamps";
import { ScreenFx, type ScreenFxHost } from "../../src/view/screen-fx";
import { SwordFxBridge } from "../../src/view/skills/sword-fx-bridge";
import { SWORD_LIGHT } from "../../src/view/skills/sword-material";

function host() {
  const ground = new THREE.Group(), actors = new THREE.Group(), scatter = new THREE.Group(), player = new THREE.Group(), kit = new THREE.Group();
  const prop = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(.8, .6, .4) }));
  const disc = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ opacity: .9, transparent: true }));
  const warm = new THREE.PointLight(0xffce78, 3), teal = new THREE.PointLight(0x65c8bc, 2), rim = new THREE.PointLight(0x99bbee, .18);
  const array = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { uAmt: { value: 1 } } }));
  scatter.name = "open-scatter"; disc.name = "open-formation-disc"; warm.name = "open-ward-warm"; teal.name = "open-ward-teal";
  player.name = "player"; kit.name = "fx-presence-kit"; rim.name = "presence-kit-rim";
  scatter.add(prop); ground.add(scatter, disc, warm, teal); kit.add(rim, array); player.add(kit); actors.add(player);
  const scene = new THREE.Scene();
  scene.environmentIntensity = .8; scene.background = new THREE.Color(.3, .5, .7); scene.fog = new THREE.Fog(new THREE.Color(.2, .3, .4));
  const stage = { hemisphere: new THREE.HemisphereLight(1, 1, 1.55), keyLight: new THREE.DirectionalLight(1, 2.1), rimLights: [new THREE.DirectionalLight(1, .7)],
    bloom: { strength: .55, radius: .4 }, renderer: { toneMappingExposure: 1 } };
  const lights = [warm, teal, rim];
  const read = () => ({ lamps: [stage.hemisphere.intensity, stage.keyLight.intensity, stage.rimLights[0]!.intensity, scene.environmentIntensity],
    grade: [stage.renderer.toneMappingExposure, stage.bloom.strength, stage.bloom.radius], prop: prop.material.color.toArray(),
    sky: (scene.background as THREE.Color).toArray(), fog: scene.fog!.color.toArray(), ward: lights.map(l => l.color.toArray()), disc: disc.material.opacity, sword: SWORD_LIGHT.value });
  return { host: { stage, scene, layers: { ground, actors } } as unknown as DimHost, stage, scene, prop, disc, array, lights, read };
}

describe("SceneDim", () => {
  it("photographs the bare field once at full light, then restores both casts even on a failed draw", () => {
    const h = host(), rest = h.read(), dim = new SceneDim(h.host), lamps = new SkillLamps();
    const at = new THREE.Vector3(), white = new THREE.Color();
    lamps.set("storm", 0, at, white, 8);
    lamps.set("void", 0, at, white, 4);
    dim.ask("storm", { light: .58, props: .58, sky: .58, ward: .58, grade: .924 });
    dim.ask("void", { light: .2, props: .2, sky: .2, ward: .2, grade: 1 });
    const both = h.read();
    const take = () => {
      expect(h.read()).toEqual(rest);
      expect(dim.levels.light).toBe(1);
      expect(lamps.lights.map(l => l.intensity)).toEqual([0, 4, 0, 0]);
    };
    dim.withDaylight(take, lamps.others("void"));
    expect(h.read()).toEqual(both);
    expect(() => dim.withDaylight(() => { take(); throw Error("draw"); }, lamps.others("void"))).toThrow("draw");
    expect(lamps.lights.map(l => l.intensity)).toEqual([8, 4, 0, 0]);
    expect(h.read()).toEqual(both);
    dim.drop("void");
    expect(dim.levels.light).toBe(.58);
    dim.drop("storm");
    expect(h.read()).toEqual(rest);
    lamps.dispose();
  });

  it("grade 0 is exactly the game's exposure, bloom strength and radius, before, during and after a dimming", () => {
    const h = host(), dim = new SceneDim(h.host);
    dim.frame(); expect(h.read().grade).toEqual([1, .55, .4]);
    dim.ask("ward", { light: .19, props: .19 }); dim.frame(); expect(h.read().grade).toEqual([1, .55, .4]);
    dim.ask("ward", { light: .19, grade: 1 });
    h.read().grade.forEach((v, i) => expect(v).toBeCloseTo([SKILL_GRADE.exposure, SKILL_GRADE.strength, SKILL_GRADE.radius][i]!, 12));
    for (const grade of [.37, .81, .1, 0]) dim.ask("ward", { light: 1, grade });
    expect(h.read().grade).toEqual([1, .55, .4]);
  });

  it("takes the darkest level of two skills and gives back the other's when one ends, then the world exactly", () => {
    const h = host(), rest = h.read(), dim = new SceneDim(h.host);
    dim.ask("galaxy", { light: .17, props: .061, sky: .04, grade: 1 });
    dim.ask("ice", { light: .55, props: .55, sky: .55, grade: .5 });
    expect(dim.levels).toMatchObject({ light: .17, props: .061, sky: .04, grade: 1 });
    for (let i = 0; i < 50; i++) dim.frame(); // never compounds
    expect(h.stage.keyLight.intensity).toBeCloseTo(2.1 * .17, 12);
    expect(h.prop.material.color.r).toBeCloseTo(.8 * .061, 12);
    dim.drop("galaxy"); dim.frame();
    expect(h.stage.keyLight.intensity).toBeCloseTo(2.1 * .55, 12);
    expect(h.prop.material.color.g).toBeCloseTo(.6 * .55, 12);
    expect((h.scene.background as THREE.Color).b).toBeCloseTo(.7 * .55, 12);
    expect(h.scene.fog!.color.r).toBeCloseTo(.2 * .55, 12);
    expect(h.stage.renderer.toneMappingExposure).toBeCloseTo((1 + SKILL_GRADE.exposure) / 2, 12);
    dim.drop("ice"); expect(h.read()).toEqual(rest);
    dim.ask("a", { light: .2, sky: .1, props: .3, grade: .4, ward: .02 }); dim.clear(); expect(h.read()).toEqual(rest);
  });

  it("scales the idle ward without hiding a lamp: a light that goes relinks every lit material", () => {
    const h = host(), rest = h.read(), dim = new SceneDim(h.host);
    dim.ask("bridge", { light: 1, ward: .06 });
    for (let i = 0; i < 4; i++) { h.array.material.uniforms.uAmt!.value = .5; dim.frame(); expect(h.array.material.uniforms.uAmt!.value).toBeCloseTo(.03, 12); }
    expect(h.lights.every(l => l.visible)).toBe(true); expect(h.disc.visible).toBe(true);
    expect(h.lights.map(l => l.intensity)).toEqual([3, 2, .18]); // its presenter's own number
    expect(h.lights[0]!.color.r).toBeCloseTo(rest.ward[0]![0]! * .06, 12);
    expect(h.disc.material.opacity).toBeCloseTo(.9 * .06, 12); expect(h.disc.userData.ward).toEqual({ opacity: .9, level: .06 });
    expect(h.read().lamps).toEqual(rest.lamps);
    dim.drop("bridge"); expect(h.read()).toEqual(rest); expect(h.disc.userData.ward).toBeUndefined();
  });

  it("dims what is built while the world is dark, and works on hosts with nothing", () => {
    const h = host(), dim = new SceneDim(h.host), late = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    dim.ask("x", { light: .5, props: .5 }); h.prop.parent!.add(late); dim.frame();
    expect(late.material.color.r).toBe(.5); dim.clear(); expect(late.material.color.r).toBe(1);
    const empty = new SceneDim({}); empty.ask("x", { light: .2, props: .2, sky: .2, grade: 1, ward: 0 }); empty.frame(); empty.clear();
    expect(SWORD_LIGHT.value).toBe(1);
  });

  it("the bridge gives the ice rain the numbers it had before SceneDim, with the grade off", () => {
    const h = host(), b = Object.create(SwordFxBridge.prototype) as SwordFxBridge, sent: number[] = [];
    const common = { composer: { passes: [], insertPass() {}, removePass() {}, addPass() {} }, composerOn: () => true, addOverlay: () => () => undefined, drawActorMask() {} };
    const old = new ScreenFx({ ...common, worldLight: (k: number) => sent.push(k) } as unknown as ScreenFxHost);
    const screen = new ScreenFx({ ...common, worldLight: (k: number) => (b as unknown as { worldLight(k: number): void }).worldLight(k) } as unknown as ScreenFxHost);
    const camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400); camera.position.set(0, 60, 40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const attach = (screenFx: ScreenFx, to: SwordFxBridge, renderer: unknown) => Object.assign(to, { screen: screenFx, enabled: true, renderer });
    attach(screen, b, { ...(h.host as object), camera });
    const plain = Object.create(SwordFxBridge.prototype) as SwordFxBridge; attach(old, plain, { ...(h.host as object), camera });
    const base = [1.55, 2.1, .7, .8], uniforms = (s: ScreenFx) => Object.entries((s as unknown as { pass: { uniforms: Record<string, { value: unknown }> } }).pass.uniforms).filter(([, u]) => typeof u.value === "number").map(([k, u]) => [k, u.value]);
    for (const one of [b, plain]) one.darkenWorld(.2, 628 / 60);
    for (let i = 0; i < 700; i++) {
      if (i === 300) for (const one of [b, plain]) one.holdWorldDark(.45);
      if (i === 640) for (const one of [b, plain]) one.holdWorldDark(0);
      b.fadeWorld(1 / 60); plain.fadeWorld(1 / 60);
      const k = sent.at(-1) ?? 1;
      h.read().lamps.forEach((v, n) => expect(v).toBeCloseTo(base[n]! * k, 12));
      expect(h.read().sword).toBeCloseTo(k === 1 ? 1 : 1 / Math.max(.3, k), 12);
      expect(uniforms(screen)).toEqual(uniforms(old));
      expect(h.read().grade).toEqual([1, .55, .4]);
    }
    expect(Math.min(...sent)).toBeLessThan(.6); expect(h.read().lamps).toEqual(base);
  });
});
