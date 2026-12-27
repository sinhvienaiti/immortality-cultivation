import { waitForReady } from "../limits";
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import type { Renderer3D } from "../../src/view/renderer";
import { FrostLance } from "../../src/view/skills/frost-lance";

const gate = vi.hoisted(() => {
  let finish!: () => void;
  let finishWarm!: () => void;
  const ready = new Promise<void>(resolve => { finish = resolve; });
  const warming = new Promise<void>(resolve => { finishWarm = resolve; });
  return { ready, finish: () => finish(), finishWarm: () => finishWarm(), warm: vi.fn(() => warming) };
});
vi.mock("../../src/view/skills/frost-lance-parts", () => ({
  createRainLights: () => ({}), createFrostRain: () => ({ ready: gate.ready, warm: gate.warm }),
}));

it("keeps battle readiness pending until the rain's asynchronous assets and GPU warmup finish", async () => {
  const renderer = { quality: "medium", layers: { fx: new THREE.Group() } } as unknown as Renderer3D;
  const frost = new FrostLance(renderer);
  frost.prepare([0]);
  let ready = false;
  const loading = frost.ready().then(() => { ready = true; });
  await Promise.resolve();
  expect(ready).toBe(false); expect(gate.warm).not.toHaveBeenCalled();
  gate.finish();
  await waitForReady(() => expect(gate.warm).toHaveBeenCalledOnce());
  expect(ready).toBe(false);
  gate.finishWarm(); await loading;
  expect(ready).toBe(true); expect(gate.warm).toHaveBeenCalledOnce();
  frost.prepare([0]); await frost.ready();
  expect(gate.warm).toHaveBeenCalledOnce();
});
