import type { Scene } from "three";

type Phase = "onBeforeRender" | "onAfterRender";
type Render = Scene[Phase];

// The renderer outlives every match. Boss preloads, the camera and skills
// attach in load order but leave in arbitrary order, including during prep.
class RenderGroup {
  readonly first = new Set<Render>();
  readonly last = new Set<Render>();
  constructor(readonly scene: Scene, readonly original: Render) {}

  readonly run: Render = (...args) => {
    for (const fn of this.first) fn(...args);
    this.original.apply(this.scene, args);
    for (const fn of this.last) fn(...args);
  };
}

const groups = new WeakMap<Render, RenderGroup>();

/** Returns an idempotent detacher. Never restore a callback owned by an old view. */
export function hookScene(scene: Scene, phase: Phase, fn: Render, first = false): () => void {
  let group = groups.get(scene[phase]);
  if (!group) {
    group = new RenderGroup(scene, scene[phase]);
    groups.set(group.run, group);
    scene[phase] = group.run;
  }
  const active = first ? group.first : group.last;
  active.add(fn);
  return () => {
    if (!active.delete(fn) || group.first.size || group.last.size) return;
    if (scene[phase] === group.run) scene[phase] = group.original;
  };
}
