/** Survival spawn warnings: pooled painted sigils, timed entirely by simulation ticks. */
import * as THREE from "three";
import type { FrameInfo, Presenter } from "../app/contracts";
import { SIM, matchMode } from "../content/rules";
import type { SimEvent, World } from "../content/types";

export const SPAWN_PORTAL = {
  capacity: 24,
  radiusM: 1.2,
  fadeInS: 0.15,
  fadeOutS: 0.3,
  texture: "/assets/immortality-cultivation/fx/presence-kit/sigil-formation.png",
} as const;

export interface SpawnPortalsView extends Presenter {
  readonly group: THREE.Group;
  readonly active: number;
  /** Tick time plus the same interpolation fraction as the actors. No frame allocations. */
  update(tick: number, alpha?: number): void;
}

interface Portal {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  live: boolean;
  start: number;
  at: number;
}

const smooth = (t: number): number => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

/** Loader injection keeps node tests independent of DOM images and WebGL. */
export function createSpawnPortals(parent: THREE.Group, loadTexture: (url: string) => THREE.Texture = url => new THREE.TextureLoader().load(url)): SpawnPortalsView {
  const group = new THREE.Group();
  group.name = "spawn-portals";
  parent.add(group);
  const geometry = new THREE.PlaneGeometry(SPAWN_PORTAL.radiusM * 2, SPAWN_PORTAL.radiusM * 2);
  geometry.rotateX(-Math.PI / 2);
  const pool: Portal[] = [];
  for (let i = 0; i < SPAWN_PORTAL.capacity; i += 1) {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.88, 0.32, 0.66), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    mesh.renderOrder = 2;
    group.add(mesh);
    pool.push({ mesh, live: false, start: 0, at: 0 });
  }
  let texture: THREE.Texture | null = null;
  let cursor = 0;
  let active = 0;

  const prepare = (): void => {
    if (texture !== null) return;
    texture = loadTexture(SPAWN_PORTAL.texture);
    texture.colorSpace = THREE.SRGBColorSpace;
    for (const rec of pool) { rec.mesh.material.map = texture; rec.mesh.material.needsUpdate = true; }
  };

  const update = (tick: number, alpha = 0): void => {
    const now = tick + Math.max(0, Math.min(1, alpha));
    active = 0;
    for (let i = 0; i < pool.length; i += 1) {
      const rec = pool[i]!;
      if (!rec.live) continue;
      const age = (now - rec.start) / SIM.tickHz;
      const after = (now - rec.at) / SIM.tickHz;
      if (after >= SPAWN_PORTAL.fadeOutS) {
        rec.live = rec.mesh.visible = false;
        rec.mesh.material.opacity = 0;
        continue;
      }
      const inAlpha = smooth(age / SPAWN_PORTAL.fadeInS);
      const progress = smooth((now - rec.start) / Math.max(1, rec.at - rec.start));
      rec.mesh.material.opacity = after <= 0 ? inAlpha * (0.45 + 0.45 * progress) : 0.9 * (1 - smooth(after / SPAWN_PORTAL.fadeOutS));
      rec.mesh.rotation.y = age * 0.35;
      rec.mesh.visible = age >= 0;
      active += 1;
    }
  };

  return {
    group,
    get active() { return active; },
    update,
    onEvents(events: readonly SimEvent[], world: World): void {
      if (matchMode(world.header ?? {}) !== "survival") return;
      for (const event of events) {
        if (event.type !== "spawn-portal") continue;
        prepare();
        for (const point of event.points) {
          let rec = pool[cursor]!;
          for (let i = 0; i < pool.length; i += 1) {
            const at = (cursor + i) % pool.length;
            if (!pool[at]!.live) { cursor = at; rec = pool[at]!; break; }
          }
          cursor = (cursor + 1) % pool.length;
          rec.start = event.tick;
          rec.at = event.atTick;
          rec.live = true;
          rec.mesh.position.set(point.x, 0.055, point.z);
          rec.mesh.rotation.y = 0;
          rec.mesh.material.opacity = 0;
          rec.mesh.visible = false;
        }
      }
    },
    frame(world: World, info: FrameInfo): void {
      // Include the first warning's image and map shader in the match's prep warmup.
      if (matchMode(world.header ?? {}) === "survival") prepare();
      update(world.tick, info.alpha);
    },
    dispose(): void {
      group.removeFromParent();
      geometry.dispose();
      for (const rec of pool) rec.mesh.material.dispose();
      texture?.dispose();
    },
  };
}
