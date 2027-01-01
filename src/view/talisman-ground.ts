/** xa19: read-only ground reconciliation, painted presence and pooled HUD flights. */
import * as THREE from "three";
import { reducedParticleCount, reducedVfx } from "./reduced-motion";
import type { FrameInfo, Presenter, ScreenPoint } from "../app/contracts";
import { TALISMANS } from "../content/data/talismans";
import type { SimEvent, TalismanTier, World } from "../content/types";
import { uToM } from "../sim/fixed";
import { PresenceKit, presenceKitBaseUrl, type PresenceState } from "./presence-kit";
import type { Renderer3D } from "./renderer";
import { TALISMAN_ART, TALISMAN_GLINT, TALISMAN_TINT } from "./talisman-art";
import { TalismanLight, TalismanLightArt } from "./talisman-light";

const TIERS = ["mortal", "spirit", "heaven"] as const;
const COLOURS = { mortal: "#7fe6b4", spirit: "#79baff", heaven: "#f4c768" };
const FLIGHT_S = 1;
const BODY_HEIGHT_PX = [90, 96, 92] as const;
// Alpha bounds plus a three-pixel margin; UV cropping keeps the approved pixels unchanged.
const ART_PX = 512;
const BOUNDS = [[4, 4, 506, 505], [50, 38, 412, 436], [102, 38, 308, 436]] as const;
interface Drop { x: number; z: number; tier: TalismanTier }

/** Accelerate along the painted trail, then answer at the receiving pouch. */
function pickupAt(t: number, sx: number, sy: number, tx: number, ty: number, out: { x: number; y: number }): void {
  const k = Math.max(0, Math.min(1, t)), e = k * k, u = 1 - e;
  out.x = u * u * sx + 2 * u * e * (sx + tx) / 2 + e * e * tx;
  out.y = u * u * sy + 2 * u * e * (Math.min(sy, ty) - 110) + e * e * ty;
}

export function createGroundTalismans(renderer: Renderer3D, seat: number, reduced: () => boolean): Presenter {
  const doc = renderer.canvas.ownerDocument;
  const loader = new THREE.TextureLoader();
  // The pool changes maps by rarity later; warm every owned scroll while prep tracks its image loads.
  let disposed = false;
  const upload = (texture: THREE.Texture): void => { if (!disposed) renderer.stage?.renderer?.initTexture?.(texture); };
  const textures = TIERS.map((tier, i) => {
    const texture = loader.load(TALISMAN_ART[tier].ground, upload); texture.colorSpace = THREE.SRGBColorSpace;
    const [x, y, width, height] = BOUNDS[i]!;
    texture.offset.set(x / ART_PX, (ART_PX - y - height) / ART_PX);
    texture.repeat.set(width / ART_PX, height / ART_PX);
    return texture;
  });
  const glint = loader.load(TALISMAN_GLINT, upload); glint.colorSpace = THREE.SRGBColorSpace;
  const lightArt = new TalismanLightArt(upload);
  const plane = new THREE.PlaneGeometry(1, 1);
  const cameraPoint = new THREE.Vector3();
  const drops = new Map<number, Drop>();
  const screen: ScreenPoint = { x: 0, y: 0, visible: false };
  const point = { x: 0, y: 0 };
  const layer = doc.createElement("div");
  layer.className = "ic-talisman-flights";
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:38;overflow:hidden";
  (doc.querySelector(".ic-overlay") ?? renderer.canvas.parentElement)?.append(layer);
  const flights = Array.from({ length: 8 }, () => {
    const node = doc.createElement("img"); node.alt = ""; node.hidden = true;
    node.style.cssText = "position:absolute;left:0;top:0;width:58px;height:58px;object-fit:contain;will-change:transform;pointer-events:none";
    const trail = Array.from({ length: 9 }, () => {
      const image = doc.createElement("img"); image.alt = ""; image.hidden = true; image.src = TALISMAN_GLINT;
      image.style.cssText = "position:absolute;left:0;top:0;width:24px;height:24px;object-fit:contain;mix-blend-mode:screen;pointer-events:none";
      layer.append(image); return image;
    });
    layer.append(node);
    return { node, trail, uid: -1, age: FLIGHT_S, sx: 0, sy: 0, tx: 0, ty: 0 };
  });
  // Keep the pool's dispose listeners off Three's module-wide Sprite quad.
  let spriteGeometry: THREE.BufferGeometry | undefined;
  const records = Array.from({ length: 3 }, () => {
    const root = new THREE.Group(); root.name = "ground-talisman"; root.visible = false;
    const presence = new PresenceKit(root, presenceKitBaseUrl(), .55);
    // Items have their own alpha silhouette; the hero-sized dark backing is unnecessary here.
    const backing = presence.group.getObjectByName("presence-kit-backing");
    if (backing) backing.visible = false;
    const light = presence.group.getObjectByName("presence-kit-rim");
    if (light) light.visible = false;
    const material = new THREE.SpriteMaterial({ map: textures[0], transparent: true, depthWrite: false, toneMapped: false });
    const rimMaterial = material.clone(); rimMaterial.blending = THREE.AdditiveBlending;
    const rim = new THREE.Sprite(rimMaterial); rim.scale.set(2.9, 2.9, 1); rim.renderOrder = 5;
    const body = new THREE.Sprite(material); body.scale.set(2.7, 2.7, 1); body.renderOrder = 6;
    rim.geometry = body.geometry = spriteGeometry ??= body.geometry.clone();
    body.center.set(.5, 0); rim.center.set(.5, 0);
    const ringTexture = loader.load(presenceKitBaseUrl() + "sigil-formation.png");
    ringTexture.colorSpace = THREE.SRGBColorSpace;
    const ring = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: ringTexture,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: .5 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .045; ring.renderOrder = 4; root.add(ring);
    const motes = Array.from({ length: 11 }, () => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glint, transparent: true,
        depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      sprite.geometry = body.geometry;
      sprite.center.set(.72, .48); sprite.scale.setScalar(.6); sprite.renderOrder = 7; root.add(sprite); return sprite;
    });
    root.add(rim, body); renderer.layers.fx.add(root);
    const glow = new TalismanLight(renderer.layers.fx, lightArt);
    const state: { -readonly [K in keyof PresenceState]: PresenceState[K] } = {
      typing01: .3, release: false, element: null, arena: true, tint: TALISMAN_TINT.mortal,
    };
    return { root, presence, body, rim, motes, glow, ring, ringTexture, state, uid: -1 };
  });
  let time = 0;

  function clearArrival(uid: number): void {
    const cell = doc.querySelector<HTMLElement>(`.ic-pouch-cell[data-pouch-uid="${uid}"]`);
    if (cell) { delete cell.dataset.incoming; delete cell.dataset.arrival; }
  }

  function launch(uid: number, world: World): void {
    if (reduced()) return;
    const drop = drops.get(uid);
    const item = world.talismans?.pouch[seat]?.find(item => item.uid === uid);
    if (!item) return;
    const hero = world.heroes?.[seat];
    renderer.project(drop?.x ?? uToM(hero?.x ?? 0), 1.15, drop?.z ?? uToM(hero?.z ?? 0), screen);
    if (!screen.visible) return;
    const flight = flights.find(f => f.uid === uid) ?? flights.find(f => f.uid < 0) ?? flights[0]!;
    if (flight.uid >= 0) clearArrival(flight.uid);
    const tier = drop?.tier ?? TALISMANS[item.talisman].tier;
    flight.uid = uid; flight.age = 0; flight.sx = screen.x; flight.sy = screen.y;
    flight.tx = screen.x; flight.ty = screen.y;
    flight.node.src = TALISMAN_ART[tier].hud;
    flight.node.style.filter = `drop-shadow(0 0 6px ${COLOURS[tier]})`;
    for (const image of flight.trail) image.style.filter = `drop-shadow(0 0 4px ${COLOURS[tier]})`;
  }

  return {
    onEvents(events: readonly SimEvent[], world: World): void {
      for (const event of events) {
        if (event.type === "talisman-drop") drops.set(event.uid, { x: event.x, z: event.z, tier: event.tier });
        else if (event.type === "talisman-pickup") {
          if (event.seat === seat) launch(event.uid, world);
          drops.delete(event.uid);
        } else if (event.type === "talisman-expire" || event.type === "talisman-replaced") drops.delete(event.uid);
      }
    },
    frame(world: World, info: FrameInfo): void {
      const soft = reduced();
      time += info.worldDt * reducedVfx("groundTalisman", soft).speed;
      const ground = world.talismans?.ground ?? [];
      for (const rec of records) if (!ground.some(item => item.uid === rec.uid)) { rec.uid = -1; rec.root.visible = false; rec.glow.release(); }
      for (const item of ground) {
        const rec = records.find(r => r.uid === item.uid) ?? records.find(r => r.uid < 0 && !r.glow.busy) ?? records.find(r => r.uid < 0);
        if (!rec) continue;
        const tier = TALISMANS[item.talisman].tier, rank = TIERS.indexOf(tier);
        const x = uToM(item.x), z = uToM(item.z);
        const cached = drops.get(item.uid);
        if (cached) { cached.x = x; cached.z = z; cached.tier = tier; }
        else drops.set(item.uid, { x, z, tier });
        rec.uid = item.uid; rec.root.visible = true; rec.root.position.set(x, 0, z);
        rec.state.reduced = soft; rec.state.typing01 = .35 + rank * .3; rec.state.tint = TALISMAN_TINT[tier];
        rec.presence.group.scale.setScalar(1.65 + rank * .25);
        rec.presence.update(info.worldDt, rec.state);
        const blink = !soft && world.tick >= item.blinkFromTick ? .6 + .4 * Math.sin(time * 7) ** 2 : 1;
        const tint = item.blocked ? "#bd5e62" : COLOURS[tier];
        rec.body.material.map = textures[rank]!; rec.rim.material.map = textures[rank]!;
        // Allow for the paintings’ soft alpha margins: the visible bodies read at 70–90 px.
        cameraPoint.set(x, 1.5, z).applyMatrix4(renderer.camera.matrixWorldInverse);
        const height = BODY_HEIGHT_PX[rank]! * 2 * Math.max(1, -cameraPoint.z) / (1080 * renderer.camera.projectionMatrix.elements[5]!);
        const width = height * BOUNDS[rank]![2] / BOUNDS[rank]![3];
        rec.body.scale.set(width, height, 1); rec.rim.scale.set(width * 1.09, height * 1.09, 1);
        rec.body.material.opacity = blink;
        rec.rim.material.color.set(tint); rec.rim.material.opacity = (.3 + .1 * rank) * blink;
        // The bottom of the painted scroll floats 0.3 m above the ground.
        const y = .3 + (soft ? 0 : .05 * Math.sin(time * 1.8 + item.uid));
        rec.body.position.y = rec.rim.position.y = y;
        rec.body.material.rotation = rec.rim.material.rotation = soft ? 0 : .12 * Math.sin(time * .55 + item.uid);
        // Once the item flies to its keeper the light stays behind and melts over the ring's place.
        if (item.magnetSeat === undefined) rec.glow.show(item.uid, x, z, tier); else rec.glow.release();
        rec.glow.update(info.worldDt, renderer.camera, blink, soft);
        rec.ring.visible = rank === 2;
        rec.ring.scale.setScalar(5.2);
        rec.ring.rotation.z = soft ? 0 : time * .12;
        rec.ring.material.color.set(tint); rec.ring.material.opacity = .45 * blink;
        rec.motes.forEach((mote, i) => {
          const a = time * .65 + i * 2.399 + item.uid;
          const r = .9 + rank * .2;
          mote.visible = i < reducedParticleCount(5 + rank * 3, soft);
          mote.position.set(Math.cos(a) * r, .3 + ((time * .45 + i * .29) % (2.1 + rank * .45)), Math.sin(a) * r);
          mote.material.color.set(tint);
          const life = (time * .45 + i * .29) % (2.1 + rank * .45) / (2.1 + rank * .45);
          mote.material.opacity = blink * (soft ? .35 : Math.sin(life * Math.PI) * (.5 + .2 * Math.sin(time * 2 + i) ** 2));
        });
      }
      for (const rec of records) if (rec.uid < 0) rec.glow.update(info.worldDt, renderer.camera, 1, soft);
      for (const uid of drops.keys()) if (!ground.some(item => item.uid === uid)) drops.delete(uid);
      for (const f of flights) {
        f.age += info.dt;
        if (f.uid >= 0 && f.age >= FLIGHT_S + .45) {
          clearArrival(f.uid);
          f.uid = -1;
        }
        const cell = f.uid < 0 || f.age > FLIGHT_S + .5 ? null : doc.querySelector<HTMLElement>(`.ic-pouch-cell[data-pouch-uid="${f.uid}"]`);
        if (cell) {
          cell.dataset.incoming = String(f.age < FLIGHT_S && !soft);
          cell.dataset.arrival = String(f.age >= FLIGHT_S - .1 && f.age < FLIGHT_S + .45 && !soft);
        }
        const live = f.age < FLIGHT_S && !soft;
        f.node.hidden = !live;
        if (live) {
          const target = doc.querySelector<HTMLElement>(`.ic-pouch-cell[data-pouch-uid="${f.uid}"] .ic-pouch-icon`);
          const box = target?.getBoundingClientRect();
          if (box && box.width > 0) { f.tx = box.x + box.width / 2; f.ty = box.y + box.height / 2; }
          pickupAt(f.age / FLIGHT_S, f.sx, f.sy, f.tx, f.ty, point);
          const scale = 1 - .25 * f.age / FLIGHT_S;
          f.node.style.transform = `translate(${point.x - 29}px,${point.y - 29}px) rotate(${Math.sin(f.age / FLIGHT_S * Math.PI) * -18}deg) scale(${scale})`;
          f.node.style.opacity = String(Math.min(1, (FLIGHT_S - f.age) / .1));
        }
        f.trail.forEach((image, i) => {
          const age = f.age - (i + 1) * .026;
          image.hidden = !live || age < 0;
          if (image.hidden) return;
          pickupAt(age / FLIGHT_S, f.sx, f.sy, f.tx, f.ty, point);
          image.style.transform = `translate(${point.x - 12}px,${point.y - 12}px) scale(${1 - i * .07})`;
          image.style.opacity = String((1 - i / 10) * .65);
        });
      }
    },
    dispose(): void {
      disposed = true;
      layer.remove(); drops.clear();
      for (const rec of records) {
        rec.presence.dispose(); rec.root.removeFromParent();
        rec.body.material.dispose(); rec.rim.material.dispose();
        rec.glow.dispose();
        rec.ring.material.dispose(); rec.ringTexture.dispose();
        for (const mote of rec.motes) mote.material.dispose();
      }
      spriteGeometry?.dispose();
      plane.dispose(); lightArt.dispose();
      for (const texture of [...textures, glint]) texture.dispose();
    },
  };
}
