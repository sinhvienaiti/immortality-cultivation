import { existsSync } from "node:fs";
import { EventEmitter } from "node:events";
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error Node-only .mjs capture tooling is outside the game TypeScript graph.
import { captureFps, clockSource, createCapture, createStepper, outputDirectory, poll, stepClock } from "../../scripts/capture/lib/capture-core.mjs";

vi.mock("node:fs/promises", async original => {
  const fs = await original<typeof import("node:fs/promises")>();
  return { ...fs, mkdir: vi.fn(fs.mkdir) };
});

const dirs: string[] = [];
afterEach(async () => {
  vi.unstubAllEnvs();
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});
async function temp() { const dir = await mkdtemp(join(tmpdir(), "capture-619-test-")); dirs.push(dir); return dir; }
function timer() {
  let wall = 0, frames = 0;
  return { now: () => wall, pause: async (ms: number) => { wall += ms; },
    advance: async () => { frames++; }, frames: () => frames,
    delay: (ms: number) => { wall += ms; } };
}
interface Clock { step(): { now: number; callbacks: number } }
function page() {
  const window = {} as { __captureClock: Clock; __wsRealNow(): number;
    requestAnimationFrame(cb: (now: number) => void): number; cancelAnimationFrame(id: number): void };
  runInNewContext(clockSource, { window, performance: { now: () => 42 } });
  return window;
}

describe("bounded readiness polling", () => {
  it("accepts a caret on a later frame and returns its committed measurement", async () => {
    const t = timer();
    const caret = { width: 23, height: 12 };
    expect(await poll(() => t.frames() === 2 && caret, { label: "scripture caret", ...t })).toEqual(caret);
    expect(t.frames()).toBe(2);
  });
  it("allows a condition committed on the twelfth frame, then stops without a thirteenth", async () => {
    const t = timer();
    await expect(poll(() => t.frames() === 12, { label: "input commit", ...t })).resolves.toBe(true);
    const stuck = timer();
    await expect(poll(() => false, { label: "scripture caret", ...stuck })).rejects.toThrow("scripture caret after 12 frames / 2000 ms");
    expect(stuck.frames()).toBe(12);
  });
  it("expires at 2000 ms when screenshots make frames slow", async () => {
    const t = timer();
    await expect(poll(() => false, { label: "input commit", ...t,
      advance: async () => { await t.advance(); t.delay(1000); } })).rejects.toThrow("input commit");
    expect(t.frames()).toBe(2); expect(t.now()).toBe(2010);
  });
  it("also bounds real-time-only polling with no virtual advance", async () => {
    const t = timer();
    await expect(poll(() => false, { label: "renderer commit", now: t.now, pause: t.pause })).rejects.toThrow("0 frames / 2000 ms");
    expect(t.now()).toBe(2000); expect(t.frames()).toBe(0);
  });
  it("never steps after a read consumed the remaining deadline", async () => {
    const t = timer();
    await expect(poll(() => { t.delay(2000); return false; }, { label: "DOM read", ...t })).rejects.toThrow("DOM read");
    expect(t.frames()).toBe(0);
  });
  it("rejects bounds exceeding the shared polling ceiling", async () => {
    await expect(poll(() => false, { label: "caret", maxFrames: 241 })).rejects.toThrow("Invalid");
    await expect(poll(() => false, { label: "caret", timeoutMs: 20001 })).rejects.toThrow("Invalid");
  });
});

describe("shared virtual clock and capture sampling", () => {
  it("keeps time frozen until a renderer registers, and preserves its real clock", () => {
    const w = page();
    for (let i = 0; i < 12; i++) expect(w.__captureClock.step()).toEqual({ now: 0, callbacks: 0 });
    const canceled = w.requestAnimationFrame(() => { throw Error("Canceled callback ran"); });
    w.cancelAnimationFrame(canceled);
    expect(w.__captureClock.step()).toEqual({ now: 0, callbacks: 0 });
    expect(w.__wsRealNow()).toBe(42);

  });
  it("waits for delayed registration without spending a virtual frame", async () => {
    const w = page(); let reads = 0;
    const result = await stepClock(async () => {
      if (++reads === 3) w.requestAnimationFrame(() => {});
      return w.__captureClock.step();
    });
    expect(reads).toBe(3); expect(result.now).toBeCloseTo(1000 / 60);
  });
  it("expires renderer registration in real time without screenshots or clock advancement", async () => {
    vi.useFakeTimers();
    try {
      const w = page();
      const result = expect(stepClock(async () => w.__captureClock.step())).rejects.toThrow("renderer to register");
      await vi.advanceTimersByTimeAsync(2000); await result;
      expect(w.__captureClock.step().now).toBe(0);
    } finally { vi.useRealTimers(); }
  });
  it.each([15, 60])("saves %i distinct samples per second without duplicate filenames", async fps => {
    const w = page(); const render = () => { w.requestAnimationFrame(render); }; render();
    const shots: string[] = [], frames: { pageMs: number; pageFrame: number }[] = [];
    let count = 0;
    const stepper = createStepper({ capture: { step: async () => w.__captureClock.step(), shot: async (path: string) => { shots.push(path); } },
      fps, frameDir: () => "frames", filming: () => true, frames, onCount: (n: number) => { count = n; } });
    await stepper.tick(60);
    expect(count).toBe(fps); expect(new Set(shots).size).toBe(fps);
    expect(new Set(frames.map(f => f.pageFrame)).size).toBe(fps); expect(frames.at(-1)!.pageMs).toBeCloseTo(1000);
  });
  it("validates CAPTURE_FPS and retains each caller's default", () => {
    delete process.env.CAPTURE_FPS;
    expect(captureFps(15)).toBe(15); expect(captureFps(60)).toBe(60);
    vi.stubEnv("CAPTURE_FPS", "60"); expect(captureFps(15)).toBe(60);
    vi.stubEnv("CAPTURE_FPS", "59"); expect(() => captureFps(60)).toThrow("divisor");
  });
});

describe("owned output and failure cleanup", () => {
  it.each([true, false])("enables focus immediately after Page/Runtime for headless=%s", async headless => {
    const root = await temp(), messages: { method: string; params: unknown }[] = [];
    const child = Object.assign(new EventEmitter(), {
      exitCode: null as number | null, signalCode: null,
      stderr: new EventEmitter(), stdio: Array.from({ length: 5 }, () => new EventEmitter()),
    });
    Object.assign(child.stdio[3]!, { write: (text: string) => {
      const message = JSON.parse(text.replace(/\0$/, "")); messages.push(message);
      queueMicrotask(() => {
        child.stdio[4]!.emit("data", JSON.stringify({ id: message.id,
          result: message.method === "Target.createTarget" ? { targetId: "target" }
            : message.method === "Target.attachToTarget" ? { sessionId: "session" } : {} }) + "\0");
        if (message.method === "Browser.close") { child.exitCode = 0; child.emit("exit", 0, null); }
      });
    } });
    const capture = createCapture({ root, reviewRoot: join(root, "review"), headless, launch: () => child });
    try {
      await capture.start();
      const page = messages.findIndex(m => m.method === "Page.enable");
      expect(messages.slice(page, page + 3)).toEqual([
        { method: "Page.enable", id: expect.any(Number), params: {}, sessionId: "session" },
        { method: "Runtime.enable", id: expect.any(Number), params: {}, sessionId: "session" },
        { method: "Emulation.setFocusEmulationEnabled", id: expect.any(Number), params: { enabled: true }, sessionId: "session" },
      ]);
    } finally { await capture.cleanup(); }
  });
  it("uses and prints the real output path, and leaves no write probe", async () => {
    const root = await temp(), preferred = join(root, "review", "demo");
    const out = await outputDirectory({ root, preferred, topic: "demo" });
    expect(out).toBe(await realpath(preferred));
    expect(await readdir(out)).toEqual([]);
  });
  it("falls back under game tmp only for an unwritable default review directory", async () => {
    const root = await temp(), preferred = join(root, "review");
    vi.mocked(mkdir).mockRejectedValueOnce(Object.assign(new Error("sandbox blocked review"), { code: "EPERM" }));
    expect(await outputDirectory({ root, preferred, topic: "demo" })).toBe(await realpath(join(root, "tmp/capture/demo")));
    vi.mocked(mkdir).mockRejectedValueOnce(Object.assign(new Error("sandbox blocked explicit path"), { code: "EPERM" }));
    await expect(outputDirectory({ root, preferred, explicit: join(root, "explicit"), topic: "demo" })).rejects.toThrow("explicit path");
  });
  it("removes a Chrome profile after launch fails, even when pruning fails", async () => {
    const root = await temp(), out = join(root, "out"); await mkdir(out);
    const capture = createCapture({ root, reviewRoot: join(root, "review"), chrome: join(root, "missing-chrome") });
    const raw = await capture.createFrames(out, ".frames-");
    await writeFile(join(raw, "keep.txt"), "do not remove unrelated data");
    let profile: string;
    try {
      await expect(capture.start()).rejects.toThrow(/Chrome|ENOENT/);
      profile = capture.profile;
      expect(existsSync(profile)).toBe(true);
    } finally { await expect(capture.cleanup()).rejects.toThrow("Unexpected file"); }
    expect(existsSync(profile!)).toBe(false);
    expect(await readFile(join(raw, "keep.txt"), "utf8")).toBe("do not remove unrelated data");
  });
  it("prunes only its own numeric raw frames and keeps proof outputs", async () => {
    const root = await temp(), out = join(root, "out"); await mkdir(out);
    const capture = createCapture({ root, reviewRoot: join(root, "review") });
    const raw = await capture.createFrames(out, ".frames-");
    await writeFile(join(raw, "000000.jpg"), "raw");
    await writeFile(join(out, "proof.jpg"), "proof");
    await capture.cleanup(); await capture.cleanup();
    expect(existsSync(raw)).toBe(false); expect(existsSync(join(out, "proof.jpg"))).toBe(true);
  });
});
