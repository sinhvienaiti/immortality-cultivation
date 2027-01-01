import { Group, Texture, TextureLoader } from "three";
import { expect, it, vi } from "vitest";
import type { Renderer3D } from "../../src/view/renderer";
import { createGroundTalismans } from "../../src/view/talisman-ground";
import { TestDocument } from "../ui/word-fx-dom";

it("xg43 never uploads a late talisman texture after leaving the match", () => {
  const pending: (() => void)[] = [];
  const loader = vi.spyOn(TextureLoader.prototype, "load").mockImplementation((_url, done) => {
    const texture = new Texture();
    if (done) pending.push(() => done(texture));
    return texture;
  });
  const doc = Object.assign(new TestDocument(), { querySelector: () => null });
  const initTexture = vi.fn();
  const renderer = { canvas: { ownerDocument: doc }, layers: { fx: new Group() },
    stage: { renderer: { initTexture } } } as unknown as Renderer3D;
  try {
    const panel = createGroundTalismans(renderer, 0, () => false);
    pending.shift()!();
    expect(initTexture).toHaveBeenCalledTimes(1);
    panel.dispose();
    expect(pending.length).toBeGreaterThan(0);
    for (const finish of pending) finish();
    expect(initTexture).toHaveBeenCalledTimes(1);
  } finally { loader.mockRestore(); }
});

it("xg43 lets the first arrival expire when another pickup starts at 1.1 seconds", () => {
  const loader = vi.spyOn(TextureLoader.prototype, "load").mockImplementation(() => new Texture());
  const cell = new TestDocument().createElement("div");
  const doc = Object.assign(cell.ownerDocument, {
    querySelector: (selector: string) => selector === '.ic-pouch-cell[data-pouch-uid="1"]' ? cell : null,
  });
  const renderer = { canvas: { ownerDocument: doc }, layers: { fx: new Group() },
    project(_x: number, _y: number, _z: number, point: { visible: boolean }) { point.visible = true; },
  } as unknown as Renderer3D;
  const panel = createGroundTalismans(renderer, 0, () => false);
  const world = { talismans: { ground: [], pouch: [[{ uid: 1, talisman: "cloudpiercer" },
    { uid: 2, talisman: "sword-ward" }]] } } as unknown as Parameters<typeof panel.frame>[0];
  const collect = (uid: number) => panel.onEvents([{ type: "talisman-pickup", uid, tick: uid * 66, seat: 0 }], world);
  const step = (n: number) => {
    for (let i = 0; i < n; i++) panel.frame(world, { dt: 1/60, worldDt: 1/60 } as Parameters<typeof panel.frame>[1]);
  };
  try {
    collect(1); step(66);
    expect(cell.dataset.arrival).toBe("true");
    collect(2); step(30);
    expect(cell.dataset.arrival).toBeUndefined();
  } finally { panel.dispose(); loader.mockRestore(); }
});
