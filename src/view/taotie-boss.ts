/** Approved Taotie A rig, Xiangliu pit art and painted library components.
 * VFX_STANDARD / SKILL_VFX_RECIPE §§6,9: charge, caster release, inward travel, contact, aftermath.
 * Geometry only places art. Remote vortex, three lobbed bronze blocks and a 3.5 m golden beam; sim owns every contact.
 */
import * as THREE from "three";
import type { World } from "../content/types";
import { TAOTIE } from "../content/data/taotie";
import { emitViewSound } from "../audio/skill-cues";
import { loadBossModel, type BossModel } from "./boss-model";
import { createFormation, FORMATION_ROOT } from "./fx/formation";
import { SpritePool, smooth01 } from "./skills/fxkit";
import { createPolarRingGeometry, createRibbonStrip } from "./xiangliu-fx/kit";
import type { Renderer3D } from "./renderer";
import { createTaotieDevourFx } from "./taotie-devour";
import { taotieArt, taotieAtlas } from "./taotie-art";
import { taotieCauldron } from "./taotie-cauldron";

const FX = "/assets/immortality-cultivation/fx/xiangliu/";
const BRONZE = new THREE.Color("#ffad52");
export interface TaotieModel extends BossModel { observe(world: World): void }
export async function loadTaotieModel(renderer: Renderer3D, reduced: () => boolean = () => false): Promise<TaotieModel> {
  let observed: World | null = null;
  const body = await loadBossModel("taotie", TAOTIE.heightMm);
  body.root.name = "boss-taotie-approved-31-bones";
  const bodySource = body.root.children[0]!;
  let bronzeMaterial: THREE.Material | THREE.Material[] | undefined;
  body.root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && mesh.name !== "boss-outline") bronzeMaterial ??= mesh.material;
  });
  const sockets = { mouth: bodySource.getObjectByName("FX_MOUTH")!, cauldron: bodySource.getObjectByName("FX_CAULDRON")!, hand: bodySource.getObjectByName("hand_r")! };
  if (!sockets.mouth || !sockets.cauldron || !sockets.hand || !bronzeMaterial) throw new Error("Taotie rig is missing its sockets/material");
  body.root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(bodySource), extent = bounds.getSize(new THREE.Vector3());
  const formationRadius = Math.max(extent.x, extent.z) / 2 + 3;
  // Light only the warm ornament already painted into the approved body texture.
  const veinCharge = { value: 0 }, veinMaterials = new Set<THREE.Material>();
  bodySource.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.name === "boss-outline") return;
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (veinMaterials.has(mat)) continue;
      veinMaterials.add(mat);
      const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
      mat.onBeforeCompile = (shader, renderer) => {
        before.call(mat, shader, renderer); shader.uniforms.uTaotieCharge = veinCharge;
        shader.fragmentShader = "uniform float uTaotieCharge;\n" + shader.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float bronze = smoothstep(.06,.22,diffuseColor.r-max(diffuseColor.g*.96,diffuseColor.b*1.25))*smoothstep(.12,.46,diffuseColor.r);
          totalEmissiveRadiance += vec3(1.4,.58,.08)*bronze*uTaotieCharge;`);
      };
      mat.customProgramCacheKey = () => key + "-taotie-charge-veins";
      mat.needsUpdate = true;
    }
  });
  const loader = new THREE.TextureLoader();
  const loadedTextures: THREE.Texture[] = []; let loadFailed = false;
  const textures = await Promise.all([
    FORMATION_ROOT + "sigils/earth/earth-hex.png", FORMATION_ROOT + "sigils/earth/earth-crack.png",
    FORMATION_ROOT + "ice-ult/glint.png", FORMATION_ROOT + "ice-ult/dust.png",
    FX + "xm11/bite-band-ash.png", FX + "xm11/blast-ash.png", FX + "metal-ult/impact-crack-b-glow.png",
    "/assets/immortality-cultivation/beasts/kings/xiangliu/lava-pit.png",
    FX + "earth/earth-ground-impact.atlas.png", FX + "orb/earth-orb-loop.atlas.png", FX + "orb/earth-impact.atlas.png",
    FX + "light/light-column-loop-w2.atlas.png", FX + "fire/strip-fire-sheath-flow-w2.atlas.png",
    FX + "blast/blast-ash.atlas.png", FX + "earth/earth-ring-burst-v2.atlas.png", FX + "earth/earth-release.atlas.png", FX + "blast/blast-fire.atlas.png",
  ].map(async file => { const t = await loader.loadAsync(file); t.name = file; t.colorSpace = THREE.SRGBColorSpace;
    if (loadFailed) t.dispose(); else loadedTextures.push(t);
    return t;
  })).catch(error => { loadFailed = true; loadedTextures.forEach(t => t.dispose()); body.dispose(); throw error; });
  const [hex, crack, glint, dust, band, blast, groundCrack, pitArt, debris, orbArt, impactArt, columnBook, flowBook, ashBook, waveBook, releaseBook, fireBook] = textures as THREE.Texture[];
  // Every entry is loaded by the fixed list above.
  if (!hex || !crack || !glint || !dust || !band || !blast || !groundCrack || !columnBook || !flowBook || !pitArt || !debris || !orbArt || !impactArt || !ashBook || !waveBook || !releaseBook || !fireBook) throw new Error("Incomplete Taotie art");
  const devour = createTaotieDevourFx(renderer, body.root, { hex, crack, band, glint, veins: groundCrack, ashBook, releaseBook, orbArt, columnBook, flowBook }, sockets, reduced);
  band.wrapS = THREE.RepeatWrapping;
  for (const t of [debris, orbArt, impactArt, columnBook, flowBook, ashBook, waveBook, releaseBook, fireBook]) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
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
  const cauldron = new THREE.Vector3(), jaw = new THREE.Vector3();
  const anchor = (socket: THREE.Object3D, out: THREE.Vector3): void => { socket.getWorldPosition(out); body.root.worldToLocal(out); };
  const mouth = card(glint, new THREE.Color(6, 5.4, 3.6));
  const sourceWave = card(waveBook, BRONZE.clone().multiplyScalar(2.2)); taotieAtlas(sourceWave.mat, 8, 4, 32);
  const chargeHalo = card(orbArt, BRONZE.clone().multiplyScalar(1.8)); taotieAtlas(chargeHalo.mat, 8, 8, 48);
  const mouthRelease = card(releaseBook, BRONZE.clone().multiplyScalar(5)); taotieAtlas(mouthRelease.mat, 8, 4, 32);
  const inhaleBook = card(orbArt, BRONZE.clone().multiplyScalar(3)); taotieAtlas(inhaleBook.mat, 8, 8, 48);
  mouth.mat.depthTest = false; mouthRelease.mat.depthTest = false; inhaleBook.mat.depthTest = false;
  const throatOrb = card(orbArt, BRONZE.clone().multiplyScalar(3.4)); taotieAtlas(throatOrb.mat, 8, 8, 48); throatOrb.mat.depthTest = false;
  const mouthImpact = card(fireBook, new THREE.Color(1.5, 1, .45), false, false); taotieAtlas(mouthImpact.mat, 8, 8, 36); mouthImpact.mat.uniforms.rgba!.value = 1;
  const furnace = card(hex, BRONZE.clone().multiplyScalar(2.3), true);
  furnace.mesh.position.copy(cauldron);
  const vortex = Array.from({ length: 4 }, (_, n) => {
    const c = card(n < 2 ? n ? hex : crack : waveBook, (BRONZE).clone().multiplyScalar(n ? 1.5 : 1.1), true);
    if (n >= 2) taotieAtlas(c.mat, 8, 4, 32);
    return c;
  });
  const rings = Array.from({ length: 3 }, (_, n) => {
    const geom = createPolarRingGeometry(.42, 1, 128, 5, .24, .78);
    const layers = [BRONZE.clone().multiplyScalar(3.6), BRONZE.clone().multiplyScalar(2.8), new THREE.Color("#635039")].map((colour, i) => {
      const mat = material(band, colour, i !== 2), mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(0, .16 + i * .12, TAOTIE.stompForwardMm / 1000); mesh.renderOrder = 7; group.add(mesh);
      mesh.name = `taotie-ground-wave-${n + 1}-${i}`; return { mesh, mat };
    });
    return { geom, layers };
  });
  const impacts = Array.from({ length: 3 }, (_, n) => ({
    scar: card(crack, BRONZE.clone().multiplyScalar(1.7), true),
    char: card(crack, new THREE.Color("#37251b"), true, false),
    eruption: card(blast, BRONZE.clone().multiplyScalar(2.2), true),
    shadow: card(blast, new THREE.Color("#39311b"), true, false),
    core: card(glint, BRONZE.clone().multiplyScalar(7)),
    burst: (() => { const c = card(fireBook, new THREE.Color(1.45, 1.12, .72), true, false); c.mat.uniforms.keepColour!.value = 1; taotieAtlas(c.mat, 8, 8, 36); c.mat.uniforms.rgba!.value = 1; return c; })(),
    smoke: (() => { const c = card(ashBook, new THREE.Color("#b59063"), false, false); taotieAtlas(c.mat, 8, 4, 26); c.mat.uniforms.rgba!.value = 1; return c; })(),
    column: (() => { const c = card(columnBook, new THREE.Color(3.8, 2.5, .7)); taotieAtlas(c.mat, 8, 8, 48); return c; })(),
    rise: (() => { const c = card(impactArt, BRONZE.clone().multiplyScalar(4)); taotieAtlas(c.mat, 8, 4, 32); return c; })(),
    wave: (() => { const c = card(waveBook, BRONZE.clone().multiplyScalar(3), true); taotieAtlas(c.mat, 8, 4, 32); return c; })(),
    rocks: Array.from({ length: 10 }, (_, k) => { const c = card(debris, new THREE.Color(1.1, .8, .5), false, false);
      taotieAtlas(c.mat, 8, 4, 32); c.mat.uniforms.keepColour!.value = 1;
      // Isolate the painted upper cluster from the atlas's rocky circumference.
      c.mat.uniforms.crop!.value.set(.32, .67, .36, .25); c.mat.uniforms.frame!.value = 10 + k % 6; return c; }),
  }));
  // Three complete trails: hot streak, bronze flow and a dark textured envelope per lob.
  const streams = Array.from({ length: 9 }, (_, i) => {
    const role = Math.floor(i / 3), mat = material(role === 0 ? columnBook : band,
      role === 0 ? new THREE.Color(5.5, 4.7, 3.2) : role === 1 ? new THREE.Color(2.2, .95, .18) : new THREE.Color("#9a541f"), role !== 2);
    if (role === 0) { taotieAtlas(mat, 8, 8, 48); mat.uniforms.rotate!.value = 1; }
    mat.uniforms.band!.value = 1;
    const strip = createRibbonStrip(48, mat); strip.mesh.renderOrder = role === 2 ? 6 : 10; group.add(strip.mesh); return { strip, mat, role };
  });
  // The flight bodies, sheaths and shadows all sample approved library art.
  const cauldronGeometry = taotieCauldron(bodySource);
  const projectileModels = Array.from({ length: 3 }, () => {
    const model = new THREE.Mesh(cauldronGeometry, bronzeMaterial); model.name = "taotie-lobbed-bronze-cauldron";
    model.visible = false; group.add(model); return model;
  });
  const launchTimes = [-Infinity, -Infinity, -Infinity], origins = Array.from({ length: 3 }, () => new THREE.Vector3());
  const beamGround = card(blast, BRONZE.clone().multiplyScalar(.7), true);
  const projectiles = Array.from({ length: 3 }, () => ({
    body: (() => { const c = card(orbArt, BRONZE.clone().multiplyScalar(2.6)); taotieAtlas(c.mat, 8, 8, 48); return c; })(),
    shell: card(glint, new THREE.Color(6, 5.4, 3.6)),
    rim: (() => { const c = card(orbArt, BRONZE.clone().multiplyScalar(2)); taotieAtlas(c.mat, 8, 8, 48); return c; })(),
    release: (() => { const c = card(releaseBook, BRONZE.clone().multiplyScalar(3.5)); taotieAtlas(c.mat, 8, 4, 32); return c; })(),
    shadow: card(blast, BRONZE.clone().multiplyScalar(.75), true),
  }));
  const sparks = new SpritePool(2200, glint, "add", "camera", 10, { pull: 0, fadeIn: .025 });
  const dusts = new SpritePool(450, dust, "ink", "camera", 8, { pull: 0, fadeIn: .05 });
  group.add(sparks.mesh, dusts.mesh);
  const cameraPos = new THREE.Vector3(), cameraQ = new THREE.Quaternion(), invRoot = new THREE.Quaternion(), localQ = new THREE.Quaternion();
  const worldPoint = new THREE.Vector3(), velocity = new THREE.Vector3(), point = new THREE.Vector3(), target = new THREE.Vector3();
  let clock = 0, t0 = -Infinity, charge = 0, kind: string = TAOTIE.pull, active = false, slot = -1, released = false, lastRing = -1;
  const lockedTarget = new THREE.Vector3(), destination = new THREE.Vector3(), flightPoint = new THREE.Vector3();
  let aimX = 0, aimZ = 0, heading = 0, emitClock = 0, lightClock = 0, shake = 0, flash = 0, dim = 0;
  const cue = (phase: "charge" | "launch" | "impact" | "bite-release", final = false) => emitViewSound({ kind: "boss", phase, element: "earth", final });
  function pulse(position: THREE.Vector3, strength = 12): void { body.root.localToWorld(worldPoint.copy(position)); renderer.stage.flash(worldPoint, "#ffc366", strength); }
  function billboard(mesh: THREE.Mesh): void { mesh.quaternion.copy(invRoot).multiply(cameraQ); }
  function particles(at: THREE.Vector3, inward: boolean): void {
    for (let n = 0; n < (reduced() ? 6 : 18); n++) {
      const a = n * 2.399963 + clock * 2, r = inward ? 4 + n % 5 : .8;
      point.set(at.x + Math.sin(a) * r, at.y + .3 + n % 4 * .25, at.z + Math.cos(a) * r);
      target.copy(at); body.root.localToWorld(point); body.root.localToWorld(target);
      velocity.subVectors(target, point).multiplyScalar(inward ? 2 : -5);
      const spark = sparks.spec.reset(); spark.x = point.x; spark.y = point.y; spark.z = point.z;
      spark.vx = velocity.x; spark.vy = inward ? velocity.y : 1 + n % 3; spark.vz = velocity.z;
      spark.life = inward ? .44 : .65; spark.size0 = n % 5 ? .22 : .5; spark.size1 = .02;
      spark.r = 3.1; spark.g = 1.8; spark.b = .35; spark.a = .85; spark.stretch = .035; sparks.emit();
      if (n % 4 === 0) {
        const d = dusts.spec.reset(); d.x = point.x; d.y = point.y; d.z = point.z;
        d.vx = velocity.x * .4; d.vy = .5; d.vz = velocity.z * .4; d.life = .85;
        d.size0 = .6; d.size1 = 1.6; d.r = .25; d.g = .19; d.b = .08; d.a = .25; dusts.emit();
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
    if (!/^(open-formation-disc|presence-kit-(sigil|wisp|backing)|still-mind-(lotus-pad|halo))$/.test(o.name)) return;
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
  const contact = new THREE.Vector3();
  let lastPhase = 0, lastMeal = -1;
  return {
    observe(world): void {
      observed = world;
      const meal = world.boss.taotie?.empoweredAt ?? -1;
      if ((world.boss.phase === 3 && lastPhase !== 3) || (meal >= 0 && meal !== lastMeal)) {
        body.animator.roar(); active = false; for (const f of formations) f.close(clock, .3);
      }
      lastPhase = world.boss.phase; lastMeal = meal;
    },
    root: body.root, animator: body.animator, heightM: body.heightM, reachM: body.reachM, deathS: body.deathS,
    hit(): void { body.hit?.(); },
    release(def): void {
      if (!active || def !== kind) return;
      body.release?.(def); t0 = clock - charge;
    },
    attack(seconds, def = TAOTIE.pull, x, z): void {
      if (!TAOTIE.sequence.includes(def as typeof TAOTIE.sequence[number])) return;
      body.cancel(); body.attack(seconds, def); launchTimes.fill(-Infinity);
      for (const f of formations) f.close(clock, .15);
      slot = (slot + 1) % 2; formations[slot]!.open(clock, Math.min(.75, seconds * .6));
      t0 = clock; charge = seconds; kind = def; aimX = x ?? body.root.position.x; aimZ = z ?? body.root.position.z + 1;
      active = true; released = false; lastRing = -1; cue("charge");
    },
    cancel(): void { body.cancel(); active = false; shake = flash = 0; for (const f of formations) f.close(clock, .3); },
    pose(instance, dt, speed): void {
      clock += Math.max(0, dt); lightClock += Math.max(0, dt);
      if ((instance.dissolve ?? 0) > 0) { active = false; for (const f of formations) f.close(clock, .2); }
      if (active && Math.abs(aimX - instance.x) + Math.abs(aimZ - instance.z) > .01) heading = Math.atan2(aimX - instance.x, aimZ - instance.z); else heading = instance.heading;
      body.pose({ ...instance, heading }, dt, speed); body.root.updateMatrixWorld(true);
      anchor(sockets.cauldron, cauldron); anchor(sockets.mouth, jaw);
      renderer.camera.getWorldQuaternion(cameraQ); body.root.getWorldQuaternion(invRoot).invert(); localQ.copy(invRoot).multiply(cameraQ);
      renderer.camera.getWorldPosition(cameraPos); body.root.worldToLocal(cameraPos);
      const age = clock - t0, waiting = body.animator.waitingForStrike;
      const after = waiting ? -Math.max(.001, charge - age) : age - charge, charging = active && waiting;
      const stomp = kind === TAOTIE.stomp, beam = kind === TAOTIE.cone;
      const flightS = TAOTIE.flightMs / 1000, staggerS = TAOTIE.lobStaggerMs / 1000;
      const end = stomp ? flightS + 2 * staggerS + TAOTIE.waveMs / 1000 : beam ? flightS + TAOTIE.swallowMs / 1000 : TAOTIE.pullMs / 1000;
      if (active && after > end + 1.5) active = false;
      lockedTarget.set(aimX, 0, aimZ); body.root.worldToLocal(lockedTarget);
      const devouring = observed?.telegraphs.active.some(t => t.def === TAOTIE.devour || t.def === TAOTIE.devourTravel) ?? false;
      dim += ((active || devouring ? 1 : 0) - dim) * (1 - Math.exp(-dt * 8));
      const q = smooth01(age / Math.max(.01, charge));
      const sink = beam ? jaw : cauldron;
      for (const marker of body.animator.takeMarkers()) {
        const n = marker === "release" ? 0 : marker === "release_2" ? 1 : marker === "release_3" ? 2 : -1;
        if (n >= 0 && active) { launchTimes[n] = after; origins[n]!.copy(cauldron); }
      }
      flash = active && after >= 0 ? Math.exp(-after * 35) : 0;
      shake = flash * .16;
      if (active && after >= 0 && !released) {
        released = true; cue(beam ? "bite-release" : "launch"); pulse(sink, 14);
        formations[slot]!.pulse(clock); formations[slot]!.close(clock, .55);
      }
      for (const f of formations) f.sample(clock, charging ? .55 + q * .85 : .5);
      veinCharge.value = active ? charging ? .15 + q * 1.3 : Math.exp(-Math.max(0, after) * 4) : devouring ? .8 : 0;
      if (charging && lightClock >= .08) { pulse(sink, 12 + 28 * q); lightClock = 0; }
      const chargeStage = Math.floor(Math.min(.999, q) * 3), stepQ = (chargeStage + smooth01((q * 3 - chargeStage) / .3)) / 3;
      const throat = charging ? .1 + stepQ * .9 : after >= 0 ? Math.exp(-after * 8) : 0;
      mouth.mesh.visible = active && (charging || after < .4);
      mouth.mesh.position.copy(sink); billboard(mouth.mesh);
      mouth.mesh.scale.setScalar(1.5 + throat * 4); mouth.mat.uniforms.alpha!.value = throat;
      throatOrb.mesh.visible = active && charging;
      throatOrb.mesh.position.copy(sink); billboard(throatOrb.mesh); throatOrb.mesh.scale.setScalar(2.5 + stepQ * 8);
      throatOrb.mat.uniforms.frame!.value = clock * 24 % 47; throatOrb.mat.uniforms.alpha!.value = .12 + q * .9;
      chargeHalo.mesh.visible = active && charging; chargeHalo.mesh.position.copy(sink); billboard(chargeHalo.mesh);
      chargeHalo.mesh.scale.setScalar(6 + q * 10); chargeHalo.mesh.rotateZ(-clock * .5);
      chargeHalo.mat.uniforms.frame!.value = clock * 24 % 47; chargeHalo.mat.uniforms.alpha!.value = .08 + q * .18;
      sourceWave.mesh.visible = active && after >= 0 && after < .35;
      sourceWave.mesh.position.copy(sink); billboard(sourceWave.mesh); sourceWave.mesh.scale.setScalar((3 + Math.max(0, after) * 12) / .52);
      sourceWave.mat.uniforms.frame!.value = Math.max(0, after) * 65; sourceWave.mat.uniforms.alpha!.value = .8 * (1 - smooth01(after / .35));
      furnace.mesh.visible = active && !beam && charging; furnace.mesh.scale.setScalar(3.8 + q * 1.2); furnace.mesh.rotation.z = clock * .45;
      furnace.mesh.position.copy(cauldron);
      furnace.mat.uniforms.alpha!.value = q * .75;
      mouthRelease.mesh.visible = active && after >= 0 && after < .55;
      mouthRelease.mesh.position.copy(sink); billboard(mouthRelease.mesh); mouthRelease.mesh.scale.setScalar(8 + Math.max(0, after) * 8);
      mouthRelease.mat.uniforms.frame!.value = Math.max(0, after) * 55; mouthRelease.mat.uniforms.alpha!.value = 1 - smooth01(after / .55);
      inhaleBook.mesh.visible = false; mouthImpact.mesh.visible = false;
      const vacuum = active && !stomp && !beam && after >= 0 && after < TAOTIE.pullMs / 1000;
      for (let i = 0; i < vortex.length; i++) {
        const c = vortex[i]!, power = smooth01(after / .045) * (1 - smooth01((after - .38) / .15));
        c.mesh.visible = vacuum; c.mesh.position.copy(lockedTarget); c.mesh.position.y = .12 + (i < 2 ? i * .15 : .05);
        c.mesh.rotation.z = clock * (i % 2 ? -1.7 : 1.2) + i * .7;
        c.mesh.scale.setScalar((i < 2 ? 16 - i * 3 : 16 / .52 * (i === 2 ? 1 : .75)) * (1 - Math.max(0, after) * .18));
        c.mat.uniforms.alpha!.value = power * (i < 2 ? .8 : .5); if (i >= 2) c.mat.uniforms.frame!.value = Math.min(31, Math.max(0, after) * 40);
      }
      for (let n = 0; n < projectiles.length; n++) {
        const p = projectiles[n]!, flyAge = after - launchTimes[n]!, u = Math.max(0, Math.min(1, flyAge / flightS));
        destination.copy(lockedTarget);
        if (stomp) {
          destination.set(aimX + TAOTIE.lobOffsetsMm[n]![0] / 1000, 0, aimZ + TAOTIE.lobOffsetsMm[n]![1] / 1000);
          body.root.worldToLocal(destination);
        }
        const live = active && after >= 0 && (stomp ? flyAge >= 0 && flyAge < flightS : beam ? n === 0 && after < flightS : n === 0 && after < .18);
        const v = stomp ? u : Math.min(1, after / (beam ? flightS : .18));
        flightPoint.copy(stomp ? origins[n]! : sink).lerp(destination, v); flightPoint.y += stomp ? Math.sin(v * Math.PI) * (10 + n * 2) : .6;
        if (stomp) flightPoint.x += Math.sin(v * Math.PI) * (n - 1) * 4;
        for (const c of [p.body, p.shell, p.rim]) { c.mesh.visible = live; c.mesh.position.copy(flightPoint); billboard(c.mesh); }
        const mini = projectileModels[n]!; mini.visible = live && stomp; mini.position.copy(flightPoint);
        mini.scale.setScalar(1.5); mini.rotation.set(Math.sin(v * Math.PI) * .3, clock * 2 + n * 2, Math.sin(v * Math.PI * 2) * .2);
        p.body.mesh.scale.setScalar(stomp ? 7.5 : beam ? 4.5 : 3.5);
        p.body.mat.uniforms.frame!.value = clock * 30 % 47; p.body.mat.uniforms.alpha!.value = live ? stomp ? .65 : 1 : 0;
        p.shell.mesh.scale.setScalar(stomp ? 1.4 : 2.4); p.shell.mat.uniforms.alpha!.value = live ? .85 : 0;
        p.rim.mesh.scale.setScalar(stomp ? 10 : 7); p.rim.mat.uniforms.frame!.value = clock * 24 % 47;
        p.rim.mat.uniforms.alpha!.value = live ? .18 : 0;
        p.release.mesh.visible = active && stomp && flyAge >= 0 && flyAge < .24;
        p.release.mesh.position.copy(origins[n]!); billboard(p.release.mesh); p.release.mesh.scale.setScalar(8 + Math.max(0, flyAge) * 12);
        p.release.mat.uniforms.frame!.value = Math.max(0, flyAge) * 75;
        p.release.mat.uniforms.alpha!.value = 1 - smooth01(flyAge / .24);
        p.shadow.mesh.visible = live; p.shadow.mesh.position.copy(flightPoint); p.shadow.mesh.position.y = .1;
        p.shadow.mesh.scale.setScalar(stomp ? 8 : 6); p.shadow.mat.uniforms.alpha!.value = live ? .75 : 0;
        if (live && lightClock >= .08) pulse(p.shadow.mesh.position, 18);
        if (live && emitClock >= 1 / 30) particles(flightPoint, false);
      }
      beamGround.mesh.visible = active && beam && after >= 0 && after < end;
      beamGround.mesh.position.copy(sink).lerp(lockedTarget, .5); beamGround.mesh.position.y = .09;
      beamGround.mesh.scale.set(5.5, sink.distanceTo(lockedTarget), 1); beamGround.mesh.rotation.z = Math.atan2(lockedTarget.x - sink.x, lockedTarget.z - sink.z);
      beamGround.mat.uniforms.alpha!.value = .3 * (1 - smooth01((after - .9) / .2));
      // A thick straight devour beam with inward scrolling veins; the lob trails follow their real arcs.
      for (let i = 0; i < streams.length; i++) {
        const { strip, mat, role } = streams[i]!;
        const n = stomp ? i % 3 : 0, launch = stomp ? launchTimes[n]! : 0;
        const u = Math.max(0, Math.min(1, (after - launch) / flightS));
        const live = active && after >= launch && (stomp ? after < launch + flightS : beam ? [0, 3, 4, 5, 6].includes(i) && after < end : after < TAOTIE.pullMs / 1000);
        strip.mesh.visible = live;
        if (!live) continue;
        destination.copy(lockedTarget);
        if (stomp) { destination.set(aimX + TAOTIE.lobOffsetsMm[n]![0] / 1000, 0, aimZ + TAOTIE.lobOffsetsMm[n]![1] / 1000); body.root.worldToLocal(destination); }
        const front = stomp || beam ? u : Math.min(1, after / .18);
        const tail = stomp ? Math.max(0, front - .55) : 0;
        strip.set((s, out) => {
          if (!stomp && !beam) {
            const turn = i / streams.length * Math.PI * 2 + s * 5.8 - clock * 11;
            const r = (1 - s) * TAOTIE.radiusMm / 1000;
            return out.set(lockedTarget.x + Math.cos(turn) * r, .22 + Math.sin(s * Math.PI) * (1 + i % 3 * .45), lockedTarget.z + Math.sin(turn) * r);
          }
          const t = front + (tail - front) * s;
          out.copy(stomp ? origins[n]! : sink).lerp(destination, t);
          out.y += stomp ? Math.sin(t * Math.PI) * (10 + n * 2) : .4;
          if (stomp) out.x += Math.sin(t * Math.PI) * (n - 1) * 4;
          if (role === 1 && (stomp || i !== 3)) {
            const a = s * 18 - clock * 19 + i * 2.1, r = Math.sin(s * Math.PI) * (beam ? 1.4 : .9);
            out.x += Math.cos(a) * r; out.y += Math.sin(a) * r;
          }
          return out;
        }, s => (beam ? role === 0 ? 3.4 : role === 2 ? 7 : i === 3 ? 6.4 : 2.8 : stomp ? role === 0 ? 1.8 : role === 1 ? 4.8 : 5.5 : role === 0 ? .8 : role === 1 ? 2.5 : 2.8) * (1 - s * (stomp ? .6 : .02)), cameraPos);
        mat.uniforms.frame!.value = clock * 30 % 47;
        mat.uniforms.alpha!.value = (role === 2 ? .36 : role === 0 ? .95 : .65) * (beam ? 1 - smooth01((after - .9) / .2) : 1);
        mat.uniforms.scroll!.value = clock * (beam ? -3.6 : 2.5);
      }
      if (lightClock >= .08) lightClock = 0;
      for (let n = 0; n < rings.length; n++) {
        const impactAt = stomp ? flightS + n * staggerS : beam ? flightS : TAOTIE.pullMs / 1000;
        const waveAge = after - impactAt, live = active && (stomp || n === 0) && waveAge >= 0 && waveAge < 1.5;
        const radiusM = stomp ? TAOTIE.waveRadiusMm / 1000 : beam ? 1.75 : TAOTIE.radiusMm / 1000;
        contact.copy(lockedTarget);
        if (stomp) { contact.set(aimX + TAOTIE.lobOffsetsMm[n]![0] / 1000, 0, aimZ + TAOTIE.lobOffsetsMm[n]![1] / 1000); body.root.worldToLocal(contact); }
        const radius = radiusM * Math.min(1, Math.max(0, waveAge / .65));
        const gain = stomp ? 1 : .9;
        if (live && lastRing < n) { lastRing = n; cue("impact", beam || n === 2); pulse(contact, stomp ? 18 : 26); }
        // Flash owns the first three frames; broad layers begin after it.
        const pop = live && waveAge < .05 ? 1 : 0, bodyAge = waveAge - .05;
        const bodyGain = live && bodyAge >= 0 ? 1 - smooth01((bodyAge - .8) / .65) : 0;
        shake = Math.max(shake, live ? .35 * (1 - smooth01(waveAge / .3)) : 0);
        for (let i = 0; i < rings[n]!.layers.length; i++) {
          const layer = rings[n]!.layers[i]!;
          layer.mesh.visible = live && bodyAge >= 0 && waveAge < .8; layer.mesh.position.copy(contact); layer.mesh.position.y = .13 + i * .1;
          layer.mesh.scale.setScalar(radius * (i === 2 ? .92 : 1)); layer.mesh.rotation.y = clock * (i % 2 ? -.5 : .3);
          layer.mat.uniforms.alpha!.value = live ? smooth01(waveAge / .035) * (1 - smooth01((waveAge - .55) / .25)) * (i === 1 ? 1 : .7) : 0;
          layer.mat.uniforms.scroll!.value = -clock * .8;
        }
        const impact = impacts[n]!;
        for (const c of [impact.eruption, impact.shadow, impact.scar, impact.char, impact.burst, impact.wave]) { c.mesh.visible = live; c.mesh.position.copy(contact); }
        impact.char.mesh.position.y = .052; impact.shadow.mesh.position.y = .055; impact.scar.mesh.position.y = .075; impact.eruption.mesh.position.y = .13; impact.burst.mesh.position.y = .17; impact.wave.mesh.position.y = .2;
        impact.eruption.mesh.scale.setScalar(radiusM * 2); impact.shadow.mesh.scale.copy(impact.eruption.mesh.scale);
        impact.eruption.mat.uniforms.alpha!.value = live ? Math.exp(-Math.max(0, bodyAge) * 4) * bodyGain * .7 : 0;
        impact.shadow.mat.uniforms.alpha!.value = live ? .18 * (1 - smooth01(waveAge / 1.3)) : 0;
        impact.char.mesh.scale.setScalar(radiusM * 2); impact.char.mesh.rotation.z = n * 1.8;
        impact.char.mat.uniforms.alpha!.value = bodyGain * .45;
        impact.scar.mesh.scale.setScalar(radiusM * 2); impact.scar.mesh.rotation.z = n * 1.8;
        impact.scar.mat.uniforms.alpha!.value = bodyGain * .9;
        impact.core.mesh.visible = live && pop > .03; impact.core.mesh.position.copy(contact); impact.core.mesh.position.y = 1;
        billboard(impact.core.mesh); impact.core.mesh.scale.setScalar(stomp ? 4 : beam ? 3 : 7); impact.core.mat.uniforms.alpha!.value = pop;
        impact.burst.mesh.scale.setScalar(radiusM * 2 * 1.35 * 1.15); impact.burst.mesh.rotation.set(-Math.PI / 2, 0, n * 1.8);
        impact.burst.mat.uniforms.frame!.value = 6 + Math.max(0, bodyAge) * 12 * 1.3;
        impact.burst.mat.uniforms.alpha!.value = bodyGain * .95;
        impact.wave.mesh.visible = live && bodyAge >= 0 && waveAge < .8;
        impact.wave.mesh.scale.setScalar((radiusM * 2 / .52) * Math.min(1, Math.max(.05, waveAge / .65)));
        impact.wave.mat.uniforms.frame!.value = Math.max(0, waveAge) * 40; impact.wave.mat.uniforms.alpha!.value = gain * 1.5 * (1 - smooth01((waveAge - .55) / .25));
        impact.rise.mesh.visible = live && bodyAge >= 0 && waveAge < .8; impact.rise.mesh.position.copy(contact); impact.rise.mesh.position.y = 1.5;
        billboard(impact.rise.mesh); impact.rise.mesh.scale.setScalar(stomp ? 13 : beam ? 10 : 19);
        impact.smoke.mesh.visible = live && bodyAge >= .05; impact.smoke.mesh.position.copy(contact); impact.smoke.mesh.position.y = stomp ? 1.8 : 3;
        billboard(impact.smoke.mesh); impact.smoke.mesh.scale.setScalar(stomp ? 12 : beam ? 10 : 20);
        impact.smoke.mat.uniforms.frame!.value = Math.max(0, bodyAge - .05) * 16;
        impact.smoke.mat.uniforms.alpha!.value = bodyGain * .45;
        impact.column.mesh.visible = live && bodyAge >= 0 && bodyAge < .35;
        impact.column.mesh.position.copy(contact); impact.column.mesh.position.y = stomp ? 3 : 5; billboard(impact.column.mesh);
        impact.column.mesh.scale.set(stomp ? 4 : 5, stomp ? 10 : 15, 1);
        impact.column.mat.uniforms.frame!.value = Math.max(0, bodyAge) * 40;
        impact.column.mat.uniforms.alpha!.value = .85 * (1 - smooth01(bodyAge / .35));
        impact.rise.mat.uniforms.frame!.value = Math.max(0, waveAge) * 40; impact.rise.mat.uniforms.alpha!.value = .85 * (1 - smooth01((waveAge - .5) / .3));
        for (let k = 0; k < impact.rocks.length; k++) {
          const c = impact.rocks[k]!, a = k / impact.rocks.length * Math.PI * 2 + n;
          c.mesh.visible = live && bodyAge >= .033 && waveAge < .9;
          c.mesh.position.set(contact.x + Math.sin(a) * radius, .4 + Math.sin(Math.min(1, Math.max(0, waveAge)) * Math.PI) * 2, contact.z + Math.cos(a) * radius);
          billboard(c.mesh); c.mesh.rotateZ(k * .7 + waveAge * (k % 2 ? 3 : -3)); c.mesh.scale.set(stomp ? 1.8 : 3.2, stomp ? 1.25 : 2.2, 1);
          c.mat.uniforms.alpha!.value = .95 * (1 - smooth01((waveAge - .6) / .3));
        }
      }
      emitClock += dt;
      if (active && beam && after >= 0 && after < end && emitClock >= 1 / 30) {
        for (let n = 0; n < (reduced() ? 4 : 14); n++) {
          const u = (n + .5) / 14, a = n * 2.4 + clock * 4;
          point.copy(sink).lerp(lockedTarget, u); point.x += Math.cos(a) * 1.3; point.y += Math.sin(a) * 1.3;
          target.copy(sink); body.root.localToWorld(point); body.root.localToWorld(target);
          velocity.subVectors(target, point).multiplyScalar(2.5);
          const s = sparks.spec.reset(); s.x = point.x; s.y = point.y; s.z = point.z; s.vx = velocity.x; s.vy = velocity.y; s.vz = velocity.z;
          s.life = .4; s.size0 = .26; s.size1 = .06; s.r = 3; s.g = 1.8; s.b = .3; s.a = .9; s.stretch = .04; sparks.emit();
        }
      }
      if (active && emitClock >= 1 / 30) { if (vacuum) { particles(lockedTarget, true); particles(lockedTarget, true); } else if (charging) particles(sink, true); emitClock %= 1 / 30; }
      sparks.update(dt); dusts.update(dt);
      if (reduced()) shake = 0;
      devour.sample((instance.dissolve ?? 0) > 0 ? null : observed, dt);
    },
    dispose(): void {
      active = false; shake = flash = dim = 0; body.root.visible = false; devour.dispose();
      if (scene.onBeforeRender === ownBefore) scene.onBeforeRender = before;
      if (scene.onAfterRender === ownAfter) scene.onAfterRender = afterRender;
      restores.forEach(restore => restore()); observed = null; group.removeFromParent(); formations.forEach(f => f.dispose()); rings.forEach(r => r.geom.dispose()); streams.forEach(s => s.strip.dispose());
      sparks.clear(); dusts.clear(); sparks.mesh.geometry.dispose(); (sparks.mesh.material as THREE.Material).dispose(); dusts.mesh.geometry.dispose(); (dusts.mesh.material as THREE.Material).dispose();
      geo.dispose(); cauldronGeometry.dispose(); materials.forEach(m => m.dispose()); textures.forEach(t => t.dispose()); body.dispose();
    },
  };
}
