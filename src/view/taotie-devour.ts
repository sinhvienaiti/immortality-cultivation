/** xa34 / VFX_STANDARD: painted bronze glyphs, release, thick inward stream, mouth flash, empowered veins.
 * Have: earth-crack/hex, ash bite-band, glint/dust, metal impact crack. No new media or ground warning.
 * The sim's two telegraphs own all timings; this presenter never removes or disables a mechanism.
 */
import * as THREE from "three";
import type { World } from "../content/types";
import { TAOTIE } from "../content/data/taotie";
import { SIM } from "../content/rules";
import { uToM } from "../sim/fixed";
import { slotPoint } from "../sim/mechanisms";
import { emitViewSound } from "../audio/skill-cues";
import { SpritePool, smooth01 } from "./skills/fxkit";
import { createRibbonStrip } from "./xiangliu-fx/kit";
import type { Renderer3D } from "./renderer";
import { taotieArt, taotieAtlas } from "./taotie-art";
import { taotieMealProgress, taotieMealLift } from "./taotie-motion";

export function createTaotieDevourFx(renderer: Renderer3D, root: THREE.Group,
  art: { hex: THREE.Texture; crack: THREE.Texture; band: THREE.Texture; glint: THREE.Texture; veins: THREE.Texture; ashBook: THREE.Texture; releaseBook: THREE.Texture; orbArt: THREE.Texture; columnBook: THREE.Texture; flowBook: THREE.Texture },
  sockets: { mouth: THREE.Object3D; cauldron: THREE.Object3D }, reduced: () => boolean, signal?: AbortSignal) {
  const group = new THREE.Group(); group.name = "taotie-mechanism-devour"; group.visible = false;
  const detach = () => { signal?.removeEventListener("abort", detach); group.removeFromParent(); };
  if (!signal?.aborted) {
    renderer.scene.add(group);
    signal?.addEventListener("abort", detach, { once: true });
  }
  const geo = new THREE.PlaneGeometry(1, 1), materials: THREE.ShaderMaterial[] = [];
  function material(texture: THREE.Texture, colour: string, strength = 1) {
    const mat = taotieArt(texture, new THREE.Color(colour).multiplyScalar(strength));
    materials.push(mat); return mat;
  }
  function card(texture: THREE.Texture, colour: string, strength: number) {
    const mat = material(texture, colour, strength), mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false; mesh.renderOrder = 9; group.add(mesh); return { mesh, mat };
  }
  const glyphs = Array.from({ length: 3 }, (_, i) => { const c = card(i === 1 ? art.hex : art.crack, i === 1 ? "#60b993" : "#ffbd52", i ? 1.5 : 2.8); c.mat.depthTest = false; return c; });
  const mouth = card(art.glint, "#ffb444", 3.6), release = card(art.releaseBook, "#ffb43b", 4);
  taotieAtlas(release.mat, 8, 4, 32);
  const chargeOrb = card(art.orbArt, "#ffad3c", 2.6); chargeOrb.mat.depthTest = false; taotieAtlas(chargeOrb.mat, 8, 8, 48);
  const swallow = card(art.ashBook, "#ffcb76", 1.8); taotieAtlas(swallow.mat, 8, 4, 26); swallow.mat.blending = THREE.NormalBlending; swallow.mat.uniforms.rgba!.value = 1;
  const swallowRays = card(art.releaseBook, "#ffc257", 5); taotieAtlas(swallowRays.mat, 8, 4, 32);
  mouth.mat.depthTest = false; mouth.mesh.renderOrder = 15;
  const veins = card(art.veins, "#ffc05a", 2.5), halo = card(art.hex, "#ffc05a", 1.3);
  const cards = [...glyphs, mouth, release, chargeOrb, swallow, swallowRays, veins, halo];
  const streams = Array.from({ length: 5 }, (_, i) => {
    const mat = material(i === 0 ? art.columnBook : i < 4 ? art.flowBook : art.band,
      i === 0 ? "#fff6df" : "#ffac52", i === 0 ? 4 : i < 4 ? 2.5 : .7);
    if (i < 4) { taotieAtlas(mat, 8, 8, 48); mat.uniforms.rotate!.value = 1; }
    else { mat.blending = THREE.NormalBlending; mat.uniforms.rgba!.value = 2; }
    mat.uniforms.band!.value = 1;
    mat.depthTest = false;
    const strip = createRibbonStrip(48, mat); strip.mesh.renderOrder = 8; group.add(strip.mesh); return { strip, mat };
  });
  const motes = new SpritePool(360, art.glint, "add", "camera", 10, { pull: 0, fadeIn: .015 }); group.add(motes.mesh);
  const source = new THREE.Vector3(), end = new THREE.Vector3(), moving = new THREE.Vector3(), camera = new THREE.Vector3(), p = new THREE.Vector3();
  let lastCharge = -1, lastTravel = -1, lastEmpowered = -1, clock = 0, emission = 0, lastWorld: World | null = null;
  const sound = (phase: "charge" | "launch" | "impact") => emitViewSound({ kind: "boss", phase, element: "earth", final: phase === "impact" });
  return {
    sample(world: World | null, dt: number): void {
      if (lastWorld !== world) { lastWorld = world; lastCharge = lastTravel = lastEmpowered = -1; motes.clear(); }
      clock += dt; group.visible = root.visible && world !== null;
      for (const c of cards) c.mesh.visible = false;
      for (const s of streams) s.strip.mesh.visible = false;
      if (!world || !group.visible) { motes.clear(); return; }
      const state = world.boss.taotie, boss = world.boss.beast && world.beasts.list[world.boss.beast.slot];
      if (!boss?.alive || boss.species !== "taotie" || boss.serial !== state?.serial) {
        motes.clear(); return;
      }
      sockets.mouth.getWorldPosition(end);
      const t = world.telegraphs.active.find(t => (t.def === TAOTIE.devour || t.def === TAOTIE.devourTravel) && t.source?.serial === boss.serial);
      const hitAge = state.empoweredAt < 0 ? Infinity : (world.tick - state.empoweredAt) / SIM.tickHz;
      if (state.empoweredAt >= 0 && state.empoweredAt !== lastEmpowered) {
        lastEmpowered = state.empoweredAt; sound("impact"); renderer.stage.flash(end, "#ffc65a", 22);
      }
      const flash = Math.exp(-hitAge * 32), aftermath = (1 - smooth01(hitAge / 1.3)) * .35;
      const soften = reduced();
      sockets.cauldron.getWorldPosition(p);
      for (const c of [veins, halo]) {
        c.mesh.visible = world.boss.phase === 3; c.mesh.position.copy(p); c.mesh.quaternion.copy(renderer.camera.quaternion);
        c.mesh.scale.setScalar(c === veins ? 5 : 8); c.mesh.rotateZ(clock * (c === veins ? -.16 : .12));
        c.mat.uniforms.alpha!.value = .16 + state.meals * .035 + flash * (soften ? .15 : .4);
      }
      renderer.camera.getWorldPosition(camera);
      if (t?.taotieMechanism) {
        const flight = t.def === TAOTIE.devourTravel;
        const at = flight ? t.from : slotPoint(world, t.taotieMechanism.slot);
        source.set(uToM(at.x), .7, uToM(at.z));
        const travel = (world.tick - t.startTick) / Math.max(1, t.strikeTick - t.startTick);
        const u = flight ? taotieMealProgress(travel) : smooth01(travel);
        moving.lerpVectors(source, end, flight ? u : 0); moving.y += flight ? taotieMealLift(travel, soften) : u * .5;
        if (!flight && lastCharge !== t.id) { lastCharge = t.id; sound("charge"); }
        if (flight && lastTravel !== t.id) { lastTravel = t.id; sound("launch"); renderer.stage.flash(source, "#f2bc61", 8); }
        for (let i = 0; i < glyphs.length; i++) {
          const c = glyphs[i]!; c.mesh.visible = true;
          c.mesh.position.copy(moving); c.mesh.position.y += .9 + i * .15;
          c.mesh.quaternion.copy(renderer.camera.quaternion);
          c.mesh.rotateZ((soften ? 0 : clock * (i % 2 ? -.8 : 1.1)) + i * .7);
          c.mesh.scale.setScalar((7.5 - i * 1.2) * (flight ? 1 - u * .7 : .75 + u * .25));
          c.mat.uniforms.alpha!.value = flight ? .65 * (1 - u * .8) : .25 + u * .5;
        }
        release.mesh.visible = flight && u < .35; release.mesh.position.copy(source); release.mesh.quaternion.copy(renderer.camera.quaternion);
        release.mesh.scale.setScalar(3 + u * 8); release.mat.uniforms.alpha!.value = 1 - smooth01(u / .35);
        for (let i = 0; i < streams.length; i++) {
          const { strip, mat } = streams[i]!; strip.mesh.visible = flight;
          if (!flight) continue;
          strip.set((s, out) => {
            out.lerpVectors(end, moving, s);
            const wave = Math.sin(s * Math.PI) * (soften ? .1 : i === 0 || i === 4 ? 0 : 1.2), turn = s * 7 - clock * 10 + i * 2.1;
            out.x += Math.cos(turn) * wave; out.y += Math.sin(turn) * wave; return out;
          }, s => (i === 0 ? 3 : i === 4 ? 6 : 4.2) * (.6 + Math.sin(s * Math.PI) * .4), camera);
          mat.uniforms.frame!.value = clock * 30 % 47;
          mat.uniforms.alpha!.value = (i === 4 ? .4 : i === 0 ? 1 : .7) * (1 - smooth01((u - .85) / .15)); mat.uniforms.scroll!.value = clock * 3.6;
        }
        emission += dt;
        if (emission >= 1 / 30) {
          emission %= 1 / 30;
          for (let i = 0; i < (soften ? 3 : 12); i++) {
            const a = clock * 6 + i * 2.39996, r = flight ? .8 : 1.4 + i % 3 * .3;
            p.copy(moving); p.x += Math.cos(a) * r; p.z += Math.sin(a) * r; p.y += .4;
            const s = motes.spec.reset(); s.x = p.x; s.y = p.y; s.z = p.z;
            s.vx = flight ? (end.x - p.x) / .3 : -Math.sin(a) * 2; s.vy = flight ? (end.y - p.y) / .3 : 1.8; s.vz = flight ? (end.z - p.z) / .3 : Math.cos(a) * 2;
            s.life = flight ? .3 : .55; s.size0 = i % 4 ? .12 : .3; s.size1 = .025;
            s.r = 3.2; s.g = 1.7; s.b = .25; s.a = .8; motes.emit();
          }
        }
        mouth.mat.uniforms.alpha!.value = flight ? .7 + u * .4 : .2 + u * .6;
        chargeOrb.mesh.visible = true; chargeOrb.mesh.position.copy(end); chargeOrb.mesh.quaternion.copy(renderer.camera.quaternion);
        chargeOrb.mesh.scale.setScalar(3.5 + u * 3); chargeOrb.mat.uniforms.frame!.value = clock * 24 % 47; chargeOrb.mat.uniforms.alpha!.value = .25 + u * .5;
        release.mat.uniforms.frame!.value = Math.min(31, travel * .8 * 44);
      }
      mouth.mesh.visible = !!t || hitAge < 1.3; mouth.mesh.position.copy(end); mouth.mesh.quaternion.copy(renderer.camera.quaternion);
      mouth.mesh.scale.setScalar(5 + flash * (soften ? 1 : 4.5));
      swallow.mesh.visible = hitAge >= .033 && hitAge < 1.6;
      swallow.mesh.position.copy(end); swallow.mesh.quaternion.copy(renderer.camera.quaternion); swallow.mesh.scale.setScalar(16);
      swallow.mat.uniforms.frame!.value = Math.max(0, hitAge - .033) * 16;
      swallow.mat.uniforms.alpha!.value = 1 - smooth01((hitAge - 1.25) / .35);
      swallowRays.mesh.visible = hitAge >= 0 && hitAge < .7; swallowRays.mesh.position.copy(end); swallowRays.mesh.quaternion.copy(renderer.camera.quaternion);
      swallowRays.mesh.scale.setScalar(14 + Math.min(1, hitAge) * 8); swallowRays.mat.uniforms.frame!.value = hitAge * 44; swallowRays.mat.uniforms.alpha!.value = 1 - smooth01((hitAge - .4) / .3); if (!t) mouth.mat.uniforms.alpha!.value = flash * (soften ? .4 : 1) + aftermath;
      motes.update(dt);
    },
    clear(): void { motes.clear(); group.visible = false; },
    dispose(): void { detach(); motes.clear(); motes.mesh.geometry.dispose(); (motes.mesh.material as THREE.Material).dispose(); streams.forEach(s => s.strip.dispose()); geo.dispose(); materials.forEach(m => m.dispose()); },
  };
}
