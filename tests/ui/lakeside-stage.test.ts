import { createRequire } from "node:module";
import { setImmediate as tick } from "node:timers/promises";
import { expect, it, vi } from "vitest";
import { lotusPorts } from "../../src/audio/lotus";
import { mountLakeside } from "../../src/ui/portrait/lakeside-stage";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");

for (const scene of ["lotus", "lakeside"]) {
  const lotus = scene === "lotus" ? { reduced: true } : undefined;
  it.each(["resolve", "reject"])("releases the " + scene + " error handler on close before a late %s", async outcome => {
    const { window: win } = new JSDOM("<main><button>Continue</button></main>", { url: "https://example.test/" });
    const doc: Document = win.document;
    const old = doc.createElement("div"), current = doc.createElement("div");
    const button = doc.querySelector("button")!;
    const sound = { start: vi.fn(), stop: vi.fn(), cue: vi.fn() };
    lotusPorts.set(win, sound);
    let finish!: () => void, fail!: () => void;
    const pending = new Promise<void>((resolve, reject) => { finish = resolve; fail = reject; });
    win.HTMLImageElement.prototype.decode = () => pending;
    win.HTMLCanvasElement.prototype.transferControlToOffscreen = () => ({});
    vi.stubGlobal("AbortController", win.AbortController);
    let live = 0, finished = false;
    vi.stubGlobal("Worker", class {
      onerror!: (event: Event) => unknown;
      onmessage!: (event: { data: { ready: boolean } }) => void;
      constructor() { live++; }
      postMessage(msg: { canvas?: unknown }) {
        if (!msg.canvas) return;
        if (old.isConnected) {
          // Observe the handler's lifetime without relying on garbage collection.
          void Promise.resolve(this.onerror(new win.Event("error"))).then(() => { finished = true; });
        } else this.onmessage({ data: { ready: true } });
      }
      terminate() { live--; }
    });
    try {
      doc.body.append(old);
      const close = mountLakeside(old, true, 0, lotus);
      await tick();
      expect(finished).toBe(false);
      expect(live).toBe(0);
      close();
      doc.body.append(current);
      const release = mountLakeside(current, true, 0, lotus);
      button.focus();
      await tick();
      const canvas = current.firstChild;
      expect(canvas?.nodeName).toBe("CANVAS");
      expect(finished).toBe(true);
      if (outcome === "resolve") finish(); else fail();
      await tick();
      expect(old.firstChild).toBeNull();
      expect(current.firstChild).toBe(canvas);
      expect(doc.activeElement).toBe(button);
      expect(sound.start).toHaveBeenCalledTimes(lotus ? 1 : 0);
      expect(sound.stop).toHaveBeenCalledTimes(lotus ? 2 : 0);
      expect(live).toBe(1);
      release();
      expect(live).toBe(0);
    } finally {
      finish();
      lotusPorts.delete(win);
      win.close();
      vi.unstubAllGlobals();
    }
  });

  it("shows the decoded " + scene + " still while the stage remains open", async () => {
    const { window: win } = new JSDOM("<main></main>", { url: "https://example.test/" });
    const root: HTMLElement = win.document.querySelector("main");
    let finish!: () => void;
    win.HTMLImageElement.prototype.decode = () => new Promise<void>(resolve => { finish = resolve; });
    const close = mountLakeside(root, !!lotus, 0, lotus);
    try {
      expect(root.firstChild).toBeNull();
      finish();
      await tick();
      expect(root.querySelector("img")?.src).toContain(lotus ? "/lotus/still.webp" : "/lakeside/still.png");
    } finally {
      close();
      win.close();
    }
  });
}
