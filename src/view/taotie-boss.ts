/** xa32: the existing bronze rig at 2.7x v1, Xiangliu pit art and painted library components.
 * VFX_STANDARD / SKILL_VFX_RECIPE §§6,9: charge, caster release, inward travel, contact, aftermath.
 * Geometry only places art. Metres match the deterministic 8 m pull / 8.5 m waves / 60-degree cone.
 */
import * as THREE from "three";
import type { World } from "../content/types";
import { uToM } from "../sim/fixed";
import { TAOTIE } from "../content/data/taotie";
import { emitViewSound } from "../audio/skill-cues";
import { loadBossModel, type BossModel } from "./boss-model";
import { createFormation, FORMATION_ROOT } from "./fx/formation";
import { SpritePool, lifeFade, smooth01 } from "./skills/fxkit";
import { createPolarRingGeometry, createRibbonStrip } from "./xiangliu-fx/kit";
import type { Renderer3D } from "./renderer";
import { createTaotieDevourFx } from "./taotie-devour";
import { taotieArt, taotieAtlas } from "./taotie-art";

const FX = "/assets/immortality-cultivation/fx/xiangliu/";
const BRONZE = new THREE.Color("#ffc15a"), JADE = new THREE.Color("#5bba83");
export interface TaotieModel extends BossModel { observe(world: World): void }
export async function loadTaotieModel(renderer: Renderer3D, reduced: () => boolean = () => false): Promise<TaotieModel> {
  let observed: World | null = null;
  const body = await loadBossModel("taotie", TAOTIE.heightMm);
  body.root.name = "boss-taotie-temporary-existing-53-bones";
  const bodySource = body.root.children[0]!;
  // Preserve the source's silhouette and +Z jaw axis; never scale the root containing metre-sized effects.
  bodySource.scale.x *= 1.15;
  const bronzeMaterials: THREE.MeshStandardMaterial[] = [];
  body.root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.name === "boss-outline") return;
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
      if (!bronzeMaterials.includes(mat)) bronzeMaterials.push(mat);
      mat.color.set("#b6c3a3"); mat.metalness = .42; mat.roughness = .38;
      mat.emissive.set("#8c692a"); mat.emissiveIntensity = .18;
    }
  });
  body.root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(bodySource), extent = bounds.getSize(new THREE.Vector3());
  const formationRadius = Math.hypot(extent.x, extent.z) / 2 + 2;
  const loader = new THREE.TextureLoader();
  const loadedTextures: THREE.Texture[] = []; let loadFailed = false;
  const textures = await Promise.all([
    FORMATION_ROOT + "sigils/earth/earth-hex.png", FORMATION_ROOT + "sigils/earth/earth-crack.png",
    FORMATION_ROOT + "ice-ult/glint.png", FORMATION_ROOT + "ice-ult/dust.png",
    FX + "xm11/bite-band-ash.png", FX + "xm11/blast-ash.png", FX + "metal-ult/impact-crack-b-glow.png",
    "/assets/immortality-cultivation/beasts/kings/xiangliu/lava-pit.png",
    FX + "earth/earth-ground-impact.atlas.png", FX + "orb/earth-orb-loop.atlas.png", FX + "orb/earth-impact.atlas.png",
    FX + "blast/blast-ash.atlas.png", FX + "earth/earth-ring-burst-v2.atlas.png", FX + "earth/earth-release.atlas.png", FX + "blast/blast-fire.atlas.png",
  ].map(async file => { const t = await loader.loadAsync(file); t.name = file; t.colorSpace = THREE.SRGBColorSpace;
    if (loadFailed) t.dispose(); else loadedTextures.push(t);
    return t;
  })).catch(error => { loadFailed = true; loadedTextures.forEach(t => t.dispose()); body.dispose(); throw error; });
  const [hex, crack, glint, dust, band, blast, groundCrack, pitArt, debris, orbArt, impactArt, ashBook, waveBook, releaseBook, fireBook] = textures as THREE.Texture[];
  // Every entry is loaded by the fixed list above.
  if (!hex || !crack || !glint || !dust || !band || !blast || !groundCrack || !pitArt || !debris || !orbArt || !impactArt || !ashBook || !waveBook || !releaseBook || !fireBook) throw new Error("Incomplete Taotie art");
  const devour = createTaotieDevourFx(renderer, body.root, { hex, crack, band, glint, veins: groundCrack, ashBook, releaseBook, orbArt }, bronzeMaterials, reduced);
  band.wrapS = THREE.RepeatWrapping;
  for (const t of [debris, orbArt, impactArt, ashBook, waveBook, releaseBook, fireBook]) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  const group = new THREE.Group(); group.name = "taotie-painted-vfx"; body.root.add(group);
  const geo = new THREE.PlaneGeometry(1, 1), materials: THREE.Material[] = [];
  function material(texture: THREE.Texture, tint: THREE.Color, additive = true): THREE.ShaderMaterial {
    const mat = taotieArt(texture, tint, additive); materials.push(mat); return mat;
  }
  function card(texture: THREE.Texture, tint: THREE.Color, ground = false, add = true) {
    const mat = material(texture, tint, add), mesh = new THREE.Mesh(geo, mat); group.add(mesh);
    if (ground) mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false; mesh.renderOrder = 6;
    return { mesh, mat };
  }
  // Bronze-graded Xiangliu pit: the original rock and fissure painting stays intact.
  const pitMat = new THREE.MeshStandardMaterial({ map: pitArt, color: "#927b49", transparent: true, depthWrite: false, roughness: .9 });
  pitMat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      float hot=smoothstep(.12,.38,sampledDiffuseColor.r-max(sampledDiffuseColor.g*.85,sampledDiffuseColor.b*1.2));
      float l=dot(sampledDiffuseColor.rgb,vec3(.3,.5,.2));
      diffuseColor.rgb=mix(sampledDiffuseColor.rgb*vec3(.8,.87,.67),vec3(.65,.34,.06)*l,hot);
      diffuseColor.a*=.72;`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(.75,.34,.04)*hot*.5;");
  };
  pitMat.customProgramCacheKey = () => "taotie-bronze-xiangliu-pit"; materials.push(pitMat);
  const pit = new THREE.Mesh(geo, pitMat); pit.rotation.x = -Math.PI / 2; pit.position.y = .025;
  pit.scale.setScalar(formationRadius * 1.8); pit.renderOrder = 2; pit.name = "taotie-bronze-xiangliu-pit"; group.add(pit);
  const formations = Array.from({ length: 2 }, () => {
    const f = createFormation({ element: "earth", radiusM: formationRadius, tint: "#e8bb64", audioEnemy: true, preloadElements: ["earth"], layers: [
      { id: "arcs", image: FORMATION_ROOT + "sigils/earth/earth-arcs.png", rotation: -.55, ratio: 1, intensity: 1.1, cap: 2, alpha: .85, order: 4 },
      { id: "grid", image: FORMATION_ROOT + "sigils/earth/earth-hex.png", rotation: -.25, ratio: .82, intensity: .9, cap: 1.5, alpha: .8, order: 5 },
      { id: "core", image: FORMATION_ROOT + "sigils/earth/earth-crack.png", rotation: .55, ratio: .64, intensity: 1, cap: 2.3, alpha: .85, order: 6 },
      { id: "ring", image: FORMATION_ROOT + "earth/earth-ring-burst", flipbook: true, rotation: .8, ratio: 1.12, intensity: .5, cap: .9, order: 7 },
    ] });
    f.group.position.y = .045; group.add(f.group); return f;
  });
  await Promise.all(formations.map(f => f.ready));
  for (const f of formations) f.setLook("earth", "#c99c35");
  const cauldron = new THREE.Vector3(0, body.heightM * .89, -.7);
  const jaw = new THREE.Vector3(0, body.heightM * .625, TAOTIE.mouthForwardMm / 1000);
  const mouth = card(glint, BRONZE.clone().multiplyScalar(6));
  const mouthRelease = card(releaseBook, BRONZE.clone().multiplyScalar(5)); taotieAtlas(mouthRelease.mat, 8, 4, 32);
  const inhaleBook = card(orbArt, BRONZE.clone().multiplyScalar(3)); taotieAtlas(inhaleBook.mat, 8, 8, 48);
  mouth.mat.depthTest = false; mouthRelease.mat.depthTest = false; inhaleBook.mat.depthTest = false;
  const throatOrb = card(orbArt, BRONZE.clone().multiplyScalar(4)); taotieAtlas(throatOrb.mat, 8, 8, 48); throatOrb.mat.depthTest = false;
  const mouthImpact = card(fireBook, new THREE.Color(1.5, 1, .45), false, false); taotieAtlas(mouthImpact.mat, 8, 8, 36); mouthImpact.mat.uniforms.rgba!.value = 1;
  const furnace = card(hex, BRONZE.clone().multiplyScalar(2.3), true);
  furnace.mesh.position.copy(cauldron);
  const vortex = Array.from({ length: 4 }, (_, n) => card(n % 2 ? hex : crack, (n % 2 ? BRONZE : JADE).clone().multiplyScalar(n ? .8 : 1.2), true));
  const rings = Array.from({ length: 3 }, (_, n) => {
    const geom = createPolarRingGeometry(.6, 1, 128, 5, .24, .78);
    const layers = [BRONZE.clone().multiplyScalar(3.6), BRONZE.clone().multiplyScalar(5.5), JADE.clone().multiplyScalar(1.2)].map((colour, i) => {
      const mat = material(band, colour, i !== 2), mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(0, .16 + i * .12, TAOTIE.stompForwardMm / 1000); mesh.renderOrder = 7; group.add(mesh);
      mesh.name = `taotie-ground-wave-${n + 1}-${i}`; return { mesh, mat };
    });
    return { geom, layers };
  });
  const impacts = Array.from({ length: 3 }, (_, n) => ({
    scar: card(groundCrack, BRONZE.clone().multiplyScalar(1.4), true),
    eruption: card(blast, BRONZE.clone().multiplyScalar(2.2), true),
    shadow: card(blast, new THREE.Color("#39311b"), true, false),
    core: card(glint, BRONZE.clone().multiplyScalar(7)),
    burst: (() => { const c = card(n === 2 ? fireBook : ashBook, new THREE.Color(1.7, 1.1, .5), true, false); taotieAtlas(c.mat, 8, n === 2 ? 8 : 4, n === 2 ? 36 : 26); c.mat.uniforms.rgba!.value = 1; return c; })(),
    rise: (() => { const c = card(impactArt, BRONZE.clone().multiplyScalar(4)); taotieAtlas(c.mat, 8, 4, 32); return c; })(),
    wave: (() => { const c = card(waveBook, BRONZE.clone().multiplyScalar(3), true); taotieAtlas(c.mat, 8, 4, 32); return c; })(),
    rocks: Array.from({ length: 7 }, () => { const c = card(debris, new THREE.Color("#d4a974"), false, false); taotieAtlas(c.mat, 8, 4, 32); return c; }),
  }));
  const streams = Array.from({ length: 5 }, (_, i) => {
    const mat = material(band, (i % 3 ? BRONZE : JADE).clone().multiplyScalar(i % 3 ? 2.8 : .85));
    mat.uniforms.band!.value = 1; mat.depthTest = false;
    const strip = createRibbonStrip(40, mat); strip.mesh.renderOrder = 10; group.add(strip.mesh); return { strip, mat };
  });
  // A rounded 60-degree volume, apex at the jaw. Its painted surface flows continuously inward.
  const coneGeo = new THREE.BufferGeometry(), vertices: number[] = [], uvs: number[] = [], indices: number[] = [];
  const ROWS = 24, COLS = 24;
  for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) {
    const s = r / ROWS, a = (c / COLS - .5) * Math.PI / 3, z = s * 12;
    vertices.push(Math.tan(a) * z, jaw.y * (1 - s) + Math.sin(c / COLS * Math.PI) * s * 2, jaw.z + z);
    uvs.push(1 - s, c / COLS);
    if (r < ROWS && c < COLS) { const k = r * (COLS + 1) + c; indices.push(k, k + 1, k + COLS + 1, k + 1, k + COLS + 2, k + COLS + 1); }
  }
  coneGeo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3)); coneGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); coneGeo.setIndex(indices); coneGeo.computeVertexNormals();
  const coneMat = material(band, BRONZE.clone().multiplyScalar(2.1)), cone = new THREE.Mesh(coneGeo, coneMat); group.add(cone);
  const sparks = new SpritePool(1400, glint, "add", "camera", 10, { pull: 0, fadeIn: .025 });
  const dusts = new SpritePool(450, dust, "ink", "camera", 8, { pull: 0, fadeIn: .05 });
  group.add(sparks.mesh, dusts.mesh);
  const cameraPos = new THREE.Vector3(), cameraQ = new THREE.Quaternion(), invRoot = new THREE.Quaternion(), localQ = new THREE.Quaternion();
  const worldPoint = new THREE.Vector3(), velocity = new THREE.Vector3(), point = new THREE.Vector3(), target = new THREE.Vector3();
  let clock = 0, t0 = -Infinity, charge = 0, kind: string = TAOTIE.pull, active = false, slot = -1, released = false, ingested = false, lastRing = -1;
  let aimX = 0, aimZ = 0, heading = 0, emitClock = 0, shake = 0, flash = 0, dim = 0;
  const cue = (phase: "charge" | "launch" | "impact" | "bite-release", final = false) => emitViewSound({ kind: "boss", phase, element: "earth", final });
  function pulse(position: THREE.Vector3, strength = 12): void { body.root.localToWorld(worldPoint.copy(position)); renderer.stage.flash(worldPoint, "#ffc366", strength); }
  function billboard(mesh: THREE.Mesh): void { mesh.quaternion.copy(invRoot).multiply(cameraQ); }
  function particles(coneAttack: boolean, pull: boolean): void {
    target.copy(coneAttack ? jaw : cauldron); body.root.localToWorld(target);
    for (let n = 0; n < 28; n++) {
      const a = coneAttack ? (n / 27 - .5) * Math.PI / 3 : n * 2.399963 + clock * 2;
      const r = pull ? 8 : coneAttack ? 5 + (n % 8) : 2 + (n % 5);
      point.set(Math.sin(a) * r, .4 + (n % 4) * .4, (coneAttack ? jaw.z : 0) + Math.cos(a) * r);
      body.root.localToWorld(point);
      const swallow = coneAttack ? observed?.telegraphs.active.find(t => t.def === "taotie-swallow") : undefined;
      if (swallow?.taotieVictims?.length) {
        const ref = swallow.taotieVictims[n % swallow.taotieVictims.length]!;
        const victim = observed!.beasts.list[ref.slot];
        if (victim?.serial === ref.serial && victim.alive) {
          const u = smooth01((observed!.tick - swallow.startTick) / Math.max(1, swallow.strikeTick - swallow.startTick));
          point.set(uToM(victim.x) + Math.sin(a) * .35, .5 + u * 8, uToM(victim.z) + Math.cos(a) * .35);
        }
      }
      const inhale = pull || coneAttack, life = inhale ? .5 : .8;
      velocity.subVectors(target, point).multiplyScalar(inhale ? 1 / life : -1.5);
      const s = sparks.spec.reset(); s.x = point.x; s.y = point.y; s.z = point.z;
      s.vx = velocity.x; s.vy = inhale ? velocity.y : 5; s.vz = velocity.z;
      s.life = life; s.size0 = n % 6 ? .2 : .45; s.size1 = .03;
      s.r = 3.4; s.g = 1.7; s.b = .22; s.a = .9; s.stretch = .07; sparks.emit();
      if (n % 4 === 0) {
        const d = dusts.spec.reset(); d.x = point.x; d.y = point.y; d.z = point.z;
        d.vx = velocity.x; d.vy = inhale ? velocity.y : 2.5; d.vz = velocity.z; d.life = life;
        d.size0 = 1; d.size1 = .05; d.r = .24; d.g = .19; d.b = .09; d.a = .3; dusts.emit();
      }
    }
  }
  // Borrow the game's camera only during render, restoring it for projection/input and all other presenters.
  const scene = renderer.scene, before = scene.onBeforeRender, afterRender = scene.onAfterRender;
  const savedPos = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(); let savedFov = 28, shaken = false;
  scene.onBeforeRender = function(...args) {
    before.apply(this, args);
    if (!body.root.visible || shake <= 0) return;
    const camera = renderer.camera; savedPos.copy(camera.position); savedFov = camera.fov; shaken = true;
    right.set(1, 0, 0).applyQuaternion(camera.quaternion); up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    camera.position.addScaledVector(right, Math.sin(clock * 58) * shake).addScaledVector(up, Math.sin(clock * 47) * shake * .65);
    camera.fov -= flash * 1.2; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  };
  scene.onAfterRender = function(...args) {
    afterRender.apply(this, args);
    if (!shaken) return;
    renderer.camera.position.copy(savedPos); renderer.camera.fov = savedFov; renderer.camera.updateProjectionMatrix(); renderer.camera.updateMatrixWorld(true); shaken = false;
  };
  const ownBefore = scene.onBeforeRender, ownAfter = scene.onAfterRender;
  const restores: (()=>void)[] = [];
  renderer.scene.traverse(o => {
    if (!/^(open-formation-disc|presence-kit-(sigil|wisp)|still-mind-(lotus-pad|halo))$/.test(o.name)) return;
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const before = mesh.onBeforeRender, afterRender = mesh.onAfterRender;
    let oldOpacity = 1; const saved = new Map<string,number>();
    mesh.onBeforeRender = function(...args) {
      before.apply(this,args); const mat = args[4]; oldOpacity=mat.opacity;
      if (mat instanceof THREE.ShaderMaterial) {
        for(const name of ['uAmt','uAlpha','uFlare']) if(mat.uniforms[name]) {saved.set(name,mat.uniforms[name]!.value);mat.uniforms[name]!.value*=1-dim*.98;}
        mat.uniformsNeedUpdate=true;
      } else mat.opacity=oldOpacity*(1-dim*.96);
    };
    mesh.onAfterRender = function(...args) {
      const mat=args[4];mat.opacity=oldOpacity;
      if(mat instanceof THREE.ShaderMaterial){for(const [name,v] of saved)mat.uniforms[name]!.value=v;saved.clear();mat.uniformsNeedUpdate=true;}
      afterRender.apply(this,args);
    };
    const ownedBefore = mesh.onBeforeRender, ownedAfter = mesh.onAfterRender;
    restores.push(()=>{if(mesh.onBeforeRender===ownedBefore)mesh.onBeforeRender=before;if(mesh.onAfterRender===ownedAfter)mesh.onAfterRender=afterRender;});
  });
  const bodyY = bodySource.position.y, contact = new THREE.Vector3(0, .2, TAOTIE.stompForwardMm / 1000);
  return {
    observe(world): void { observed = world; },
    root: body.root, animator: body.animator, heightM: body.heightM, reachM: body.reachM,
    attack(seconds, def = TAOTIE.pull, x, z): void {
      if (!TAOTIE.sequence.includes(def as typeof TAOTIE.sequence[number])) return;
      body.cancel(); body.attack(seconds);
      for (const f of formations) f.close(clock, .15);
      slot = (slot + 1) % 2; formations[slot]!.open(clock, Math.min(.75, seconds * .6));
      t0 = clock; charge = seconds; kind = def; aimX = x ?? body.root.position.x; aimZ = z ?? body.root.position.z + 1;
      active = true; released = false; ingested = false; lastRing = -1; cue("charge");
    },
    cancel(): void { body.cancel(); active = false; shake = flash = 0; for (const f of formations) f.close(clock, .3); },
    pose(instance, dt, speed): void {
      clock += Math.max(0, dt);
      if (active && (instance.dissolve ?? 0) > 0) { body.cancel(); active = false; for (const f of formations) f.close(clock, .2); }
      if (active && Math.abs(aimX - instance.x) + Math.abs(aimZ - instance.z) > .01) heading = Math.atan2(aimX - instance.x, aimZ - instance.z); else heading = instance.heading;
      body.pose({ ...instance, heading }, dt, speed); body.root.updateMatrixWorld(true);
      renderer.camera.getWorldQuaternion(cameraQ); body.root.getWorldQuaternion(invRoot).invert(); localQ.copy(invRoot).multiply(cameraQ);
      renderer.camera.getWorldPosition(cameraPos); body.root.worldToLocal(cameraPos);
      const age = clock - t0, after = age - charge, charging = active && after < 0;
      const end = kind === TAOTIE.stomp ? 1.95 : kind === TAOTIE.cone ? .8 : .5;
      if (active && after > end + 1.3) active = false;
      const devouring = observed?.telegraphs.active.some(t => t.def === TAOTIE.devour || t.def === TAOTIE.devourTravel) ?? false;
      dim += ((active || devouring ? 1 : 0) - dim) * (1 - Math.exp(-dt * 8));
      const q = smooth01(age / Math.max(.01, charge)), fade = active ? lifeFade(Math.max(0, after) / (end + 1.2)) : 0;
      flash = active && after >= 0 ? Math.exp(-after * 35) : 0;
      if (active && after >= 0 && !released) {
        released = true; cue(kind === TAOTIE.cone ? "bite-release" : "launch");
        if (kind !== TAOTIE.stomp) pulse(kind === TAOTIE.pull ? cauldron : jaw, 8);
        formations[slot]!.pulse(clock); formations[slot]!.close(clock, .5);
      }
      if (active && kind !== TAOTIE.stomp && after >= end && !ingested) {
        ingested = true; cue("impact", kind === TAOTIE.cone); pulse(kind === TAOTIE.pull ? cauldron : jaw, 24);
      }
      for (const f of formations) f.sample(clock, charging ? .35 + q * .65 : 1);
      const throat = charging && kind === TAOTIE.cone ? smooth01((after + .75) / .75) : charging ? q * .7 : fade * .3 + flash;
      mouth.mesh.visible = active && (kind !== TAOTIE.stomp || charging);
      mouth.mesh.position.copy(kind === TAOTIE.pull ? cauldron : jaw); billboard(mouth.mesh);
      mouth.mesh.scale.setScalar(1.2 + throat * 2.6 + flash * 2); mouth.mat.uniforms.alpha!.value = throat;
      throatOrb.mesh.visible = active && (kind === TAOTIE.cone || kind === TAOTIE.pull) && after > -.8 && after < .9;
      throatOrb.mesh.position.copy(kind === TAOTIE.pull ? cauldron : jaw); billboard(throatOrb.mesh); throatOrb.mesh.scale.setScalar(3.2 + throat * 3.8);
      throatOrb.mat.uniforms.frame!.value = (clock * 24) % 47; throatOrb.mat.uniforms.alpha!.value = throatOrb.mesh.visible ? Math.max(throat, after >= 0 ? .8 : 0) : 0;
      furnace.mesh.visible = active && kind === TAOTIE.pull; furnace.mesh.scale.setScalar(3.8 + q * 1.2); furnace.mesh.rotation.z = clock * .45;
      furnace.mat.uniforms.alpha!.value = charging ? .3 + q * .55 : fade * .5;
      const vacuum = active && kind === TAOTIE.pull && after < .85;
      for (let i = 0; i < vortex.length; i++) {
        const c = vortex[i]!, power = charging ? smooth01(age / .65) : 1 - smooth01(after / .85);
        c.mesh.visible = vacuum; c.mesh.position.set(0, cauldron.y + .2 + i * .42, cauldron.z);
        c.mesh.rotation.z = clock * (i % 2 ? -1.2 : .8) + i * .7;
        c.mesh.scale.setScalar((16 - i * 2.5) * (.5 + .5 * power)); c.mat.uniforms.alpha!.value = power * (i ? .48 : .7);
      }
      const inhale = active && (kind === TAOTIE.pull || kind === TAOTIE.cone) && after > -.75 && after < end;
      cone.visible = inhale && kind === TAOTIE.cone && after >= 0;
      coneMat.uniforms.alpha!.value = cone.visible ? .065 * (1 - smooth01((after - .5) / .3)) : 0; coneMat.uniforms.scroll!.value = -clock * 1.8;
      for (let i = 0; i < streams.length; i++) {
        const { strip, mat } = streams[i]!; strip.mesh.visible = inhale;
        if (!inhale) continue;
        const conical = kind === TAOTIE.cone, power = after < 0 ? smooth01((after + .75) / .75) : 1 - smooth01((after - end * .65) / (end * .35));
        const a = conical ? (i / (streams.length - 1) - .5) * Math.PI / 3 : i / streams.length * Math.PI * 2;
        const sink = conical ? jaw : cauldron;
        strip.set((s, out) => {
          const turn = a + (conical ? Math.sin(s * 5 + clock * 3) * .035 : s * 2.2 + clock * .5);
          const gather = after < 0 ? 1 : 1 - (conical ? .95 : .3125) * smooth01(after / end);
          const r = (conical ? s * 12 / Math.cos(a) : s * 8) * gather;
          return out.set(Math.sin(turn) * r, sink.y * (1 - s) + .35 * s + Math.sin(s * Math.PI) * (conical ? 1 : 8), sink.z * (1 - s) + Math.cos(turn) * r + (conical ? jaw.z * s : 0));
        }, s => (1.8 + s * (conical ? 1.4 : 2)) * power, cameraPos);
        mat.uniforms.alpha!.value = power * 1.35; mat.uniforms.scroll!.value = clock * 3.6;
      }
      const sink = kind === TAOTIE.pull ? cauldron : jaw;
      mouthRelease.mesh.visible = active && kind !== TAOTIE.stomp && after >= 0 && after < .7;
      mouthRelease.mesh.position.copy(sink); billboard(mouthRelease.mesh); mouthRelease.mesh.scale.setScalar(10 + Math.max(0, after) * 10);
      mouthRelease.mat.uniforms.frame!.value = Math.max(0, after) * 44; mouthRelease.mat.uniforms.alpha!.value = 1 - smooth01((after - .35) / .35);
      inhaleBook.mesh.visible = inhale;
      inhaleBook.mesh.position.copy(sink); billboard(inhaleBook.mesh); inhaleBook.mesh.scale.setScalar(5 + q * 3);
      inhaleBook.mat.uniforms.frame!.value = clock * 24 % 47; inhaleBook.mat.uniforms.alpha!.value = inhale ? .8 : 0;
      const mealAge = after - end;
      mouthImpact.mesh.visible = active && kind !== TAOTIE.stomp && mealAge >= .033 && mealAge < 1.3;
      mouthImpact.mesh.position.copy(sink); billboard(mouthImpact.mesh); mouthImpact.mesh.scale.setScalar(15);
      mouthImpact.mat.uniforms.frame!.value = 6 + Math.max(0, mealAge - .033) * 22;
      mouthImpact.mat.uniforms.alpha!.value = 1 - smooth01((mealAge - .8) / .5);
      const stomp = active && kind === TAOTIE.stomp && after >= 0;
      shake = flash * (kind === TAOTIE.stomp ? 0 : .18);
      for (let n = 0; n < rings.length; n++) {
        const waveAge = after - n * TAOTIE.waveMs / 1000, u = waveAge / (TAOTIE.waveMs / 1000), live = stomp && u >= 0 && waveAge < 1.65;
        const gain = .65 + n * .22, radius = Math.min(1, Math.max(0, u)) * TAOTIE.waveRadiusMm / 1000;
        for (let i = 0; i < rings[n]!.layers.length; i++) {
          const layer = rings[n]!.layers[i]!; layer.mesh.visible = live && waveAge < .74;
          layer.mesh.scale.setScalar(radius * (i === 1 ? 1 : i === 2 ? 1.45 : 1.9)); layer.mesh.rotation.y = clock * (i % 2 ? -.5 : .3);
          layer.mat.uniforms.alpha!.value = live ? gain * smooth01(waveAge / .035) * (1 - smooth01((waveAge - .56) / .18)) * (i === 1 ? .9 : .65) : 0;
          layer.mat.uniforms.scroll!.value = -clock * .7;
        }
        const impact = impacts[n]!;
        if (live && lastRing < n) { lastRing = n; cue("impact", n === 2); pulse(contact, 12 + n * 7); formations[slot]!.pulse(clock); }
        const pop = live ? Math.exp(-Math.max(0, waveAge) * 34) * gain : 0;
        shake = Math.max(shake, live ? (.28 + n * .19) * (1 - smooth01(waveAge / .43)) : 0);
        for (const c of [impact.eruption, impact.shadow, impact.scar]) { c.mesh.visible = live; c.mesh.position.copy(contact); }
        impact.shadow.mesh.position.y = .055; impact.scar.mesh.position.y = .075; impact.eruption.mesh.position.y = .13;
        impact.eruption.mesh.scale.setScalar((7 + radius * 1.8) * gain); impact.shadow.mesh.scale.copy(impact.eruption.mesh.scale);
        impact.eruption.mat.uniforms.alpha!.value = live ? gain * Math.exp(-waveAge * 3.5) * .4 : 0;
        impact.shadow.mat.uniforms.alpha!.value = live ? .32 * (1 - smooth01(waveAge / 1.1)) : 0;
        impact.scar.mesh.scale.setScalar(Math.max(0, radius) * 2); impact.scar.mesh.rotation.z = n * 1.8;
        impact.scar.mat.uniforms.alpha!.value = live ? .7 * gain * (1 - smooth01((waveAge - .55) / .65)) : 0;
        impact.core.mesh.visible = pop > .03; impact.core.mesh.position.copy(contact); impact.core.mesh.position.y = 1;
        billboard(impact.core.mesh); impact.core.mesh.scale.setScalar(4 + n * 1.5 + Math.max(0, waveAge) * 30); impact.core.mat.uniforms.alpha!.value = pop;
        // Same ash flipbook and alpha convention as Xiangliu, tinted bronze. Its painted fill reaches 8.5 m.
        impact.burst.mesh.visible = live && waveAge >= .033 && waveAge < 1.6;
        impact.burst.mesh.position.copy(contact); impact.burst.mesh.position.y = .19 + n * .018;
        const blastSize = TAOTIE.waveRadiusMm / 1000 * 2 * 1.15 * 1.35;
        impact.burst.mesh.scale.setScalar(blastSize);
        impact.burst.mat.uniforms.frame!.value = (n === 2 ? 6 : 0) + Math.max(0, waveAge - .033) * (n === 2 ? 18 : 16);
        impact.burst.mat.uniforms.alpha!.value = 1 - smooth01((waveAge - 1.25) / .35);
        impact.wave.mesh.visible = live && waveAge > .05 && waveAge < .8;
        impact.wave.mesh.position.copy(contact); impact.wave.mesh.position.y = .26 + n * .02;
        // The library ring occupies about 52% of its cell; compensate so its visible diameter is 17 m.
        impact.wave.mesh.scale.setScalar((17 / .52) * (.3 + .7 * smooth01(waveAge / .65)));
        impact.wave.mat.uniforms.frame!.value = Math.max(0, waveAge - .05) * 40;
        impact.wave.mat.uniforms.alpha!.value = gain * (1 - smooth01((waveAge - .6) / .2));
        impact.rise.mesh.visible = live && waveAge > .05 && waveAge < .8;
        impact.rise.mesh.position.copy(contact); impact.rise.mesh.position.y = 3.5;
        billboard(impact.rise.mesh); impact.rise.mesh.scale.setScalar(14 + n * 2);
        impact.rise.mat.uniforms.frame!.value = Math.max(0, waveAge - .05) * 40;
        impact.rise.mat.uniforms.alpha!.value = gain * (1 - smooth01((waveAge - .5) / .3));
        for (let k = 0; k < impact.rocks.length; k++) {
          const c = impact.rocks[k]!, a = k / impact.rocks.length * Math.PI * 2 + n;
          c.mesh.visible = live && waveAge > .04 && waveAge < 1;
          c.mesh.position.set(Math.sin(a) * radius * 1.6, .4 + Math.sin(Math.min(1, Math.max(0, waveAge)) * Math.PI) * (2 + n), contact.z + Math.cos(a) * radius * 1.6);
          billboard(c.mesh); c.mesh.scale.setScalar(4 + n * .6);
          c.mat.uniforms.frame!.value = Math.min(31, Math.max(0, waveAge * 32)); c.mat.uniforms.alpha!.value = .85 * (1 - smooth01((waveAge - .7) / .3));
        }
      }
      emitClock += dt;
      if (active && emitClock >= 1 / 30 && (inhale || stomp)) { emitClock %= 1 / 30; particles(kind === TAOTIE.cone, kind === TAOTIE.pull); }
      sparks.update(dt); dusts.update(dt);
      if (reduced()) shake = 0;
      bodySource.position.y = bodyY + (charging ? -q * .45 : stomp && after < 1.95 ? -.5 * Math.exp(-(after % .65) * 18) + .2 * Math.sin(Math.min(.4, after % .65) / .4 * Math.PI) : 0);
      devour.sample((instance.dissolve ?? 0) > 0 ? null : observed, dt);
    },
    dispose(): void {
      active = false; shake = flash = dim = 0; body.root.visible = false; devour.dispose();
      if (scene.onBeforeRender === ownBefore) scene.onBeforeRender = before;
      if (scene.onAfterRender === ownAfter) scene.onAfterRender = afterRender;
      restores.forEach(restore => restore()); observed = null; group.removeFromParent(); formations.forEach(f => f.dispose()); rings.forEach(r => r.geom.dispose()); streams.forEach(s => s.strip.dispose());
      sparks.clear(); dusts.clear(); sparks.mesh.geometry.dispose(); (sparks.mesh.material as THREE.Material).dispose(); dusts.mesh.geometry.dispose(); (dusts.mesh.material as THREE.Material).dispose();
      coneGeo.dispose(); geo.dispose(); materials.forEach(m => m.dispose()); textures.forEach(t => t.dispose()); body.dispose();
    },
  };
}
