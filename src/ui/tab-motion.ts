import type { Backdrop, Frame, Layer } from "./tab-frames";

// Structural ports: the two prototypes live in separate worktrees, never import them here.
interface Relief {
  ready: Promise<unknown>;
  readonly state: string;
  hideActor(hidden: boolean): void;
  draw(seconds: number): void;
  buy?(): void;
  target(element: Element): void;
  close(): void;
}
export type MountRelief = (host: HTMLElement, id: Backdrop, options: {
  manual: true; reduced: false; start: number; wind: boolean;
}) => Relief;

// A shared field is read directly. A dedicated xa319 weather() field advances here.
type Air = { data: Float32Array; update?(time: number, dt: number): void };
export interface Pose {
  pose: Float32Array;
  look: Float32Array;
  hair: Float32Array;
  silk: Float32Array;
  spark: Float32Array;
  step(t: number, dt: number, air: Air, px: number, py: number, calm: boolean): void;
  select(x: number, y: number): void;
  buy(tier: string, ok: boolean): void;
}
export type Plates = Partial<Record<Layer, HTMLImageElement>>;
export interface Motion {
  readonly active?: boolean;
  step(t: number, dt: number): void;
  target(element: Element): void;
  buy?(tier: string, ok: boolean): void;
}
// The stage is the coordinate space for gaze. Mount renderers in the clipped plate only.
export type Cast = (frame: Frame, plates: Plates, stage: HTMLElement, signal: AbortSignal,
  plate: HTMLElement) => Promise<Motion>;

// xa317 relief.js only honours hideActor in manual mode. The stage owns the single clock.
export async function reliefMotion(mount: MountRelief, host: HTMLElement, id: Backdrop,
  switching: boolean, signal: AbortSignal): Promise<Motion | undefined> {
  signal.throwIfAborted();
  const relief = mount(host, id, { manual: true, reduced: false, start: 0, wind: switching });
  signal.addEventListener("abort", () => relief.close(), { once: true });
  await relief.ready;
  signal.throwIfAborted();
  if (relief.state !== "live") return;
  relief.hideActor(true);
  relief.draw(0);
  return {
    get active() { return relief.state === "live"; },
    step(t) { if (relief.state === "live") relief.draw(t); },
    target(element) { if (relief.state === "live") relief.target(element); },
    buy(_tier, ok) { if (ok && relief.state === "live") relief.buy?.(); },
  };
}

// xa319 song.js animate(rig, seed, quiet). A rig owns its anchors and mesh writer.
// No per-figure transform: the writer receives separate eye, hair, silk and breathing channels.
export function figureMotion<R>(
  animate: (rig: R, seed: number, quiet: boolean) => Pose,
  load: (frame: Frame, plates: Plates, signal: AbortSignal, plate: HTMLElement) => Promise<{
    rig: R; seed: number; air: Air; apply(pose: Pose): void; close(): void;
  }>,
): Cast {
  return async (frame, plates, host, signal, plate) => {
    signal.throwIfAborted();
    const actor = await load(frame, plates, signal, plate);
    if (signal.aborted) { actor.close(); throw signal.reason; }
    signal.addEventListener("abort", () => actor.close(), { once: true });
    const pose = animate(actor.rig, actor.seed, false);
    // song.js ignores an aim at time zero. Retain only the latest coordinates,
    // never a reference to a control from the previous tab.
    let started = false;
    let initial: [number, number] | undefined;
    return {
      step(t, dt) {
        actor.air.update?.(t, dt);
        pose.step(t, dt, actor.air, 0, 0, false);
        started = t > 0;
        if (started && initial) {
          pose.select(...initial);
          initial = undefined;
        }
        actor.apply(pose);
      },
      target(element) {
        const box = host.getBoundingClientRect(), rect = element.getBoundingClientRect();
        if (!box.width || !box.height) return;
        const point: [number, number] = [
          (rect.left + rect.width / 2 - box.left) / box.width - .5,
          (rect.top + rect.height / 2 - box.top) / box.height - .5,
        ];
        if (started) pose.select(...point);
        else initial = point;
      },
      buy(tier, ok) { pose.buy(tier, ok); },
    };
  };
}
