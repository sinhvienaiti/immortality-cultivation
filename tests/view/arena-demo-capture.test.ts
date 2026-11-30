import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { stepStillMind } from "../../src/sim/still-mind";
import { setup } from "../sim/realm-fixture";
import { describe, expect, it } from "vitest";
// @ts-expect-error Node-only .mjs capture tooling is outside the game TypeScript graph.
import { navigateCapture } from "../../scripts/capture/capture-preflight.mjs";

const source = readFileSync("scripts/capture/arena-demo.mjs", "utf8");
const file = ts.createSourceFile("arena-demo.mjs", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const functionSource = (name: string) => file.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name)!.getText(file);

describe("615b arena capture synchronization", () => {
  it("dismisses the veil before rendering empty prep and never sends Enter before its shot", async () => {
    const events: string[] = [];
    const writes: string[] = [];
    let paused = true;
    const ctx = {
      out: "out", join: (...parts: string[]) => parts.join("/"),
      send: async (method: string) => { events.push(method); if (method === "Input.dispatchMouseEvent") paused = false; },
      sleep: async () => { expect(paused).toBe(false); events.push("sleep"); },
      tick: async () => { expect(paused).toBe(false); events.push("render"); },
      evaluate: async (expression: string) => expression.includes("__ic.state()") ? { paused, phase: "prep", live: 0 } : {},
      shot: async (path: string) => { expect(paused).toBe(false); events.push("shot"); writes.push(path); },
      writeFile: async (path: string) => { writes.push(path); },
    };
    await runInNewContext(`${functionSource("dismissVeil")}\n${functionSource("capturePreWave")}\ncapturePreWave()`, ctx);
    expect(events).toEqual(["Page.bringToFront", "Input.dispatchMouseEvent", "Input.dispatchMouseEvent", "sleep", "render", "shot"]);
    expect(writes).toEqual(["out/arena-pre-wave.jpg", "out/formation-measure.json"]);
  });

  it.each([
    { paused: true, phase: "prep", live: 0 },
    { paused: false, phase: "wave", live: 1 },
  ])("rejects a paused or populated pre-wave frame: %j", async state => {
    let captured = false;
    const ctx = {
      dismissVeil: async () => {}, sleep: async () => {}, tick: async () => {},
      evaluate: async () => state, shot: async () => { captured = true; },
    };
    await expect(runInNewContext(`${functionSource("capturePreWave")}\ncapturePreWave()`, ctx)).rejects.toThrow("unpaused empty prep");
    expect(captured).toBe(false);
  });

  it("benchmarks active waves before tick 1200 using real rAF and preserves each arena URL", async () => {
    for (const arena of ["legacy", "open"]) {
      const benchUrl = new URL("http://localhost:3018/?mode=survival&seed=603&debug=1");
      if (arena === "open") benchUrl.searchParams.set("arena", "open");
      const order: string[] = [], waits: string[] = [], writes: { path: string; result: { url: string; medianMs: number; p95Ms: number } }[] = [];
      const state = { paused: false, phase: "wave", live: 2, wave: 1, tick: 60, gpu: "Apple M4" };
      const api = { ready: true, state: () => ({ ...state }) };
      const window = { __ic: api };
      const navigations: string[] = [];
      const ctx = {
        window, out: "out", summary: [], console: { log: () => {} },
        join: (...parts: string[]) => parts.join("/"),
        send: async (method: string, params: { url?: string }) => {
          if (method === "Page.navigate") {
            expect(window.__ic).toBeUndefined();
            expect(params.url).toBe(benchUrl.href);
            navigations.push(params.url!);
            window.__ic = api;
          }
          return {};
        },
        dismissVeil: async () => { order.push("dismiss"); }, key: async (key: string) => { order.push(key); },
        realUntil: async (expression: string, timeoutMs?: number) => {
          waits.push(expression);
          if (expression.includes("phase")) {
            expect(timeoutMs).toBeGreaterThanOrEqual(90000);
            expect(order).toEqual(["dismiss", "Enter"]);
            expect(runInNewContext(expression, { window })).toBe(true);
          }
        },
        sleep: async () => {},
        evaluate: async (expression: string) => {
          if (expression.startsWith("new Promise")) {
            let now = 0;
            // Execute the actual sampler without a browser or virtual performance clock.
            const result = await runInNewContext(expression, { requestAnimationFrame: (cb: (n: number) => void) => {
              now += 16; state.tick++; cb(now);
            } });
            return result;
          }
          if (expression.includes("navigator")) return { dpr: 1 };
          return runInNewContext(expression, { window });
        },
        writeFile: async (path: string, json: string) => { writes.push({ path, result: JSON.parse(json) }); },
      };
      const capture = { send: ctx.send, evaluate: ctx.evaluate };
      const fn = runInNewContext(`${functionSource("frameBench")}\nframeBench`, { ...ctx, capture, navigateCapture });
      const result = await fn(benchUrl, arena);
      expect(result.samples).toBe(300); expect(result.medianMs).toBe(16); expect(result.p95Ms).toBe(16);
      expect(waits.some(w => w.includes("live > 0"))).toBe(true);
      expect(waits.every(w => !w.includes("startedAt") && !w.includes("1200"))).toBe(true);
      expect(writes[0]!.path).toBe(`out/frame-bench-${arena}.json`);
      expect(writes[0]!.result.url).toBe(benchUrl.href);
      expect(navigations).toEqual([benchUrl.href]);
    }
  });
});


it("632 capture settles tier 3, then records the existing sim's pulse without changing rules", async () => {
  const base = setup(), world = { ...base, header: { ...base.header, devTools: true } };
  let pulses = 0, encoded = false;
  const shots: { path: string; tick: number }[] = [];
  const context = {
    window: { __ic: {
      world: () => world, state: () => ({ tick: world.tick }), events: () => ({ tally: { "still-mind": pulses } }),
    } },
    out: "out", frameDir: "frames", frame: 0, filming: false, CAPTURE_FPS: 60,
    summary: [] as { pulseEvents: number }[], exceptions: [], networkErrors: [],
    join: (...parts: string[]) => parts.join("/"), sleep: async () => {},
    console: { log: () => {} }, stepper: { resetPageFrame: () => {} },
    evaluate: async (expression: string): Promise<unknown> => runInNewContext(expression, context),
    tick: async (count: number) => {
      for (let i = 0; i < count; i++) {
        world.tick++; stepStillMind(world);
        for (const event of world.events.drain()) if (event.type === "still-mind" && event.stage === "pulse") pulses++;
        if (context.filming) context.frame++;
      }
    },
    shot: async (path: string) => { shots.push({ path, tick: world.tick }); },
    capture: { encode: async (options: { name: string; fps: number }) => {
      expect(options.name).toBe("still-mind-pulse-1080p60.mp4"); expect(options.fps).toBe(60); encoded = true;
    } },
  };
  await runInNewContext(`${functionSource("captureStillMind")}\ncaptureStillMind()`, context);
  expect(shots.map(shot => shot.path)).toEqual(["out/still-mind-tier3.jpg", "out/still-mind-pulse.jpg"]);
  expect(shots[0]!.tick).toBe(47); expect(shots[1]!.tick).toBe(107);
  expect(context.summary[0]!.pulseEvents).toBe(1); expect(context.frame).toBe(120); expect(encoded).toBe(true);
});
