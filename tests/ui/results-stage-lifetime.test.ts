import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { createLocal } from "../../src/local";
import { bindPaperStage } from "../../src/ui/paper-stage";
import { createResults } from "../../src/ui/results";
import { makeWorld } from "../sim/combat-fixture";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");

it("stops watching the body for the retired Results sheet when replay replaces the match", async () => {
  const { window: win } = new JSDOM("<main></main>", { url: "https://example.test/", pretendToBeVisual: true });
  const doc: Document = win.document;
  const host = doc.querySelector("main")!;
  const deliveries = vi.fn();
  const Observer: typeof MutationObserver = win.MutationObserver;
  vi.stubGlobal("MutationObserver", class extends Observer {
    constructor(cb: MutationCallback) {
      super((records, observer) => {
        if (records.some(r => r.type === "childList")) deliveries();
        cb(records, observer);
      });
    }
  });
  const play = vi.fn();
  const stage = bindPaperStage(doc, play, () => "low");
  const { world } = makeWorld({ mode: "survival" });
  const results = createResults(host, { onAgain: () => results.dispose() });
  const settle = () => new Promise<void>(resolve => setImmediate(resolve));
  try {
    results.show("retreat");
    results.frame(world, { local: createLocal(0, world.stage, 1000) } as FrameInfo);
    await settle();
    expect(host.querySelector(".pi-stage")).not.toBeNull();
    expect(deliveries).toHaveBeenCalled();
    expect(play).toHaveBeenCalledWith("retreat");
    expect(results.revealing).toBe(false);
    expect(host.querySelector(".pi-stage img[src$='lakeside/still.png']")).not.toBeNull();
    results.handleAction("enter");
    await settle();
    expect(host.querySelector(".ic-results")).toBeNull();
    deliveries.mockClear();
    host.append(doc.createElement("span"));
    await settle();
    expect(deliveries).not.toHaveBeenCalled();
  } finally {
    results.dispose();
    stage.dispose();
    vi.unstubAllGlobals();
    win.close();
  }
});

it("keeps the victory portrait in reduced motion and drops it on defeat or retreat", async () => {
  const { window: win } = new JSDOM("<main></main>", { url: "https://example.test/", pretendToBeVisual: true });
  const doc: Document = win.document;
  doc.documentElement.dataset.motion = "reduce";
  const host = doc.querySelector("main")!;
  const stage = bindPaperStage(doc, () => {}, () => "high");
  const { world } = makeWorld({ mode: "survival" });
  const results = createResults(host);
  try {
    for (const outcome of ["victory", "defeat", "victory", "retreat"] as const) {
      results.show(outcome);
      results.frame(world, { local: createLocal(0, world.stage, 1000) } as FrameInfo);
      await Promise.resolve();
      const still = host.querySelector(".pi-stage img[src$='moon-court/still.webp']");
      expect(!!still).toBe(outcome === "victory");
      if (outcome === "defeat") {
        await Promise.resolve();
        expect(host.querySelector(".pi-npc")).toBeNull();
        expect(host.querySelector(".pi-stage img[src$='reeds/still.webp']")).not.toBeNull();
        expect(results.revealing).toBe(false);
      } else if (outcome === "retreat") {
        await Promise.resolve();
        expect(host.querySelector(".pi-stage img[src$='lakeside/still.png']")).not.toBeNull();
        expect(results.revealing).toBe(false);
      }
      expect(host.querySelector(".pi-stage canvas")).toBeNull();
      results.hide();
      await Promise.resolve();
      expect(host.querySelector(".pi-stage")).toBeNull();
    }
  } finally {
    results.dispose();
    stage.dispose();
    win.close();
  }
});
