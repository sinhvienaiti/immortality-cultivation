// The page's flags, first tier, header Chớp floor and frame loop (M0A_PLAN §6.9, canon §20.1, §6.5, §23.2).
import { describe, expect, it } from "vitest";
import { createReplayHeader, optionsFromUrl, resolvePreset, lowerTier, overBudget, tierForGpu, type MatchRequest } from "../../src/app/app";
import { createLoop, MAX_STEPS, TICK_S } from "../../src/app/loop";
import { saveNewWords } from "../../src/app/save";
import { loadKey, type KeyStore } from "../../src/app/storage";
import type { StageDef } from "../../src/content/types";

describe("URL flags (M0A_PLAN §6.9)", () => {
  it("prefers saved difficulty over URL, then defaults to Balanced", () => {
    expect(resolvePreset("challenge", "relax")).toBe("challenge");
    expect(resolvePreset(null, "learn")).toBe("learn");
    expect(resolvePreset(null, undefined)).toBe("balanced");
  });

  it("reads ?q ?seed ?preset ?prelearn ?review ?speech ?guard ?tam ?debug; unknown values are ignored", () => {
    const options = optionsFromUrl("?q=medium&seed=1234&preset=relax&prelearn=0&review=0&speech=0&guard=ward&tam=tich-kiem&debug=1", false);
    expect(options).toMatchObject({ quality: "medium", seed: 1234, preset: "relax", review: false, speech: false, guard: "ward", tamPhap: "tich-kiem", debug: false });
    const plain = optionsFromUrl("?q=ultra&seed=-4&preset=hard&guard=x", false);
    expect(plain).toMatchObject({ quality: "ultra", seed: undefined, preset: undefined, review: true, speech: true, guard: undefined, debug: false });
  });

  it("keeps the two measurement flags independent and off by default", () => {
    for (const dev of [true, false]) {
      expect(optionsFromUrl("?q=bad", dev).quality).toBeUndefined();
      for (const search of ["", "?msaa=4&macHigh=1"]) {
        expect(optionsFromUrl(search, dev).msaa).toBeUndefined();
        expect(optionsFromUrl(search, dev).macHigh).toBeUndefined();
      }
      const options = optionsFromUrl("?q=high&msaa=2&macHigh=0", dev);
      expect(options.quality).toBe("high");
      expect(options.msaa).toBe(dev ? 2 : undefined);
      expect(options.macHigh).toBe(dev ? false : undefined);
    }
  });

  it("xa136: the slot-4 panel art is on by default; ?slot4Art=0 turns it off, ?slot4Art=1 keeps it on", () => {
    expect(optionsFromUrl("", false).slot4Art).toBe(true);
    expect(optionsFromUrl("?slot4Art=1", true).slot4Art).toBe(true);
    expect(optionsFromUrl("?slot4Art=0", false).slot4Art).toBe(true);
    expect(optionsFromUrl("?slot4Art=0", true).slot4Art).toBe(false);
  });

  it("ignores development overrides without changing the selected match", () => {
    const normal = "?mode=survival&arena=open&q=high&seed=42";
    const overrides = "&debug=1&liveCap=123&shop=2&stock=2&macHigh=0&msaa=2&slot4Art=0&pauseArt=1&btnArt=1&boss=taotie";
    expect(optionsFromUrl(normal + overrides, false)).toEqual(optionsFromUrl(normal, false));
    expect(optionsFromUrl(normal + overrides, true)).toMatchObject({ debug: true, liveCap: 123,
      shop: 2, stock: 2, macHigh: false, msaa: 2, slot4Art: false, pauseArt: true, btnArt: true });
  });

  it("?speed=N only in dev builds, held in 0.25–16 (rules unchanged)", () => {
    expect(optionsFromUrl("?speed=4", false).speed).toBeUndefined();
    expect(optionsFromUrl("?speed=4", true).speed).toBe(4);
    expect(optionsFromUrl("?speed=99", true).speed).toBe(16);
    expect(optionsFromUrl("?speed=0.1", true).speed).toBe(0.25);
    expect(optionsFromUrl("?speed=abc", true).speed).toBeUndefined();
  });

  it.each([false, true])("liveCap requires both scenario tools and debug=1 (dev=%s)", dev => {
    for (const cap of [90, 150, 200, 300, 400, 500, 1, 2000]) {
      const options = optionsFromUrl(`?debug=1&liveCap=${cap}`, dev);
      expect(options.debug).toBe(dev);
      expect(options.liveCap).toBe(dev ? cap : undefined);
      expect(optionsFromUrl(`?liveCap=${cap}`, dev)).not.toHaveProperty("liveCap");
      expect(optionsFromUrl(`?debug=0&liveCap=${cap}`, dev)).not.toHaveProperty("liveCap");
    }
    for (const value of ["", " ", "0", "-1", "1.5", "2001", "Infinity", "NaN", "abc"]) {
      expect(optionsFromUrl(`?debug=1&liveCap=${value}`, dev)).not.toHaveProperty("liveCap");
    }
    expect(optionsFromUrl("", dev)).not.toHaveProperty("liveCap");
    expect(optionsFromUrl("?debug=1", dev)).not.toHaveProperty("liveCap");
  });

  it.each([false, true])("defaults survival to open/front and keeps arena/spawn overrides (dev=%s)", dev => {
    for (const search of ["?mode=survival", "?mode=survival&arena=open", "?mode=survival&arena=unknown&spawn=unknown"]) {
      expect(optionsFromUrl(search, dev)).toMatchObject({ mode: "survival", arena: "open", spawn: "front" });
    }
    expect(optionsFromUrl("?mode=survival&spawn=front", dev).spawn).toBe("front");
    expect(optionsFromUrl("?mode=survival&spawn=ring", dev)).toMatchObject({ arena: "open", spawn: "ring" });
    const fan = optionsFromUrl("?mode=survival&arena=fan&spawn=ring", dev);
    expect(fan.arena).toBe("fan");
    expect(fan).not.toHaveProperty("spawn");
    for (const search of ["", "?arena=open&spawn=ring", "?mode=heart&arena=open&spawn=front", "?mode=waves&arena=fan&spawn=ring"]) {
      const options = optionsFromUrl(search, dev);
      expect(options.mode).toBeUndefined();
      expect(options).not.toHaveProperty("arena");
      expect(options).not.toHaveProperty("spawn");
    }
  });

  it("reads ?skills=talisman only alongside ?mode=survival", () => {
    for (const dev of [false, true]) {
      expect(optionsFromUrl("?mode=survival&skills=talisman", dev)).toMatchObject({ mode: "survival", skillMode: "talisman" });
      for (const search of ["", "?skills=talisman", "?mode=heart&skills=talisman", "?mode=x&skills=talisman", "?mode=survival", "?mode=survival&skills=slots", "?mode=survival&skills=x", "?mode=survival&skills=Talisman"]) {
        expect(optionsFromUrl(search, dev).skillMode).toBeUndefined();
      }
    }
  });
});

describe("first tier by GPU (canon §20.1)", () => {
  it("High on a discrete GPU, Medium on Apple, Low otherwise and on software renderers", () => {
    expect(tierForGpu("ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 Ti Laptop GPU (0x000025A0) Direct3D11 vs_5_0 ps_5_0, D3D11)")).toBe("high");
    expect(tierForGpu("ANGLE (AMD, AMD Radeon RX 6600 Direct3D11 vs_5_0 ps_5_0)")).toBe("high");
    expect(tierForGpu("ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version)")).toBe("high");
    expect(tierForGpu("ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0)")).toBe("low");
    expect(tierForGpu("ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0)")).toBe("low");
    expect(tierForGpu("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)")).toBe("low");
    expect(tierForGpu("")).toBe("low");
  });

  it("promotes M2+ and M1 Pro/Max/Ultra unless macHigh is off", () => {
    for (const chip of ["Apple M2", "Apple M4", "APPLE M10", "Apple M1 Pro", "Apple M1 Max", "Apple M1 Ultra"]) {
      expect(tierForGpu(chip, false)).toBe("medium");
      expect(tierForGpu("ANGLE (Apple, ANGLE Metal Renderer: " + chip + ", Unspecified Version)")).toBe("high");
    }
    for (const chip of ["Apple M1", "Apple GPU", "Apple A17 Pro"]) expect(tierForGpu(chip)).toBe("medium");
    expect(tierForGpu("Intel UHD")).toBe("low");
  });

  it("only suggests a lower tier once frames drop regularly or the CPU part runs over the tier's p95 budget", () => {
    const smooth = Array.from({ length: 300 }, () => 16.7);
    const cpuOk = Array.from({ length: 300 }, () => 3);
    expect(overBudget("high", smooth, cpuOk)).toBe(false);
    expect(overBudget("high", smooth.slice(0, 30), cpuOk)).toBe(false);
    const dropping = smooth.map((value, index) => (index % 10 === 0 ? 33.4 : value));
    expect(overBudget("high", dropping, cpuOk)).toBe(true);
    expect(lowerTier("high")).toBe("medium");
    expect(lowerTier("medium")).toBe("low");
    expect(lowerTier("ultra")).toBe("high");
    expect(overBudget("ultra", dropping, cpuOk)).toBe(false);
    expect(overBudget("ultra", dropping, cpuOk, 9999)).toBe(false);
    expect(overBudget("ultra", dropping, cpuOk, 10000)).toBe(true);
    expect(overBudget("ultra", smooth, cpuOk, 10000)).toBe(false);
    expect(overBudget("high", smooth, cpuOk.map(() => 9))).toBe(true);
  });
});

describe("replay header (canon §23.2, §6.5)", () => {
  const request: MatchRequest = {
    seed: 3, stage: { id: "m0a-thanh-thach-ai" } as StageDef, preset: "balanced", pacing: true, loadout: { guard: "ward", tamPhap: "kiem-tam" },
    profile: { e: 35, a: 950, cv: 250 }, records: [], level: 1, dueCount: 0, nowMs: 0,
  };
  it("writes the Chớp floor into the seat when the app gives one, after kPm", () => {
    const header = createReplayHeader({ ...request, flashEX1000: 31_250 }, [], 8, 1000, "0badc0de");
    expect(header.seats).toEqual([{ seat: 0, profile: { e: 35, a: 950, cv: 250 }, kPm: 1000, flashEX1000: 31_250 }]);
    expect(Object.keys(header.seats[0]!)).toEqual(["seat", "profile", "kPm", "flashEX1000"]);
    expect(Object.keys(createReplayHeader(request, [], 8, 1000, "0badc0de").seats[0]!)).toEqual(["seat", "profile", "kPm"]);
  });
});

describe("save: .newwords on every take", () => {
  it("writes the ledger snapshot; entries older than 20 minutes drop", () => {
    const data = new Map<string, string>();
    const store: KeyStore = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => (data.set(key, value), true) };
    const now = 50 * 60_000;
    expect(saveNewWords({ v: 1, entries: [{ wordId: "old", firstSeenMs: now - 21 * 60_000, channel: "slot4" }, { wordId: "river", firstSeenMs: now - 60_000, channel: "learn-ahead" }] }, now, store)).toBe(true);
    expect(loadKey("newwords", store).value.entries.map((entry) => entry.wordId)).toEqual(["river"]);
  });
});

describe("frame loop", () => {
  function manual() {
    let pending: ((now: number) => void) | null = null;
    return {
      scheduler: { request: (callback: (now: number) => void) => ((pending = callback), 1), cancel: () => (pending = null) },
      run(now: number) {
        const callback = pending;
        pending = null;
        callback?.(now);
      },
    };
  }

  it("steps by the view's world clock (hit stop) times the dev speed, never past the cap; paused, it only draws", () => {
    const frames = manual();
    let steps = 0;
    let stop = false;
    let speed = 1;
    const seen: number[] = [];
    const loop = createLoop(
      { step: () => (steps += 1), frame: (timing) => seen.push(timing.worldDt), worldDt: (dt) => (stop ? 0 : dt), speed: () => speed },
      { scheduler: frames.scheduler },
    );
    loop.start();
    frames.run(0);
    // 0.06 s: 3.6 ticks → 3 steps, 0.6 of a tick carried.
    frames.run(60);
    expect(steps).toBe(3);
    // A hit stop: the world stands still, the frame still draws.
    stop = true;
    frames.run(120);
    expect(steps).toBe(3);
    expect(seen[seen.length - 1]).toBe(0);
    // Dev speed 4: 0.05 s → 0.2 s of world, 12 more steps.
    stop = false;
    speed = 4;
    frames.run(170);
    expect(steps).toBe(15);
    expect(TICK_S).toBeCloseTo(1 / 60);
    loop.setPaused(true);
    frames.run(220);
    expect(steps).toBe(15);
    expect(seen.length).toBe(5);
    // 0.1 s × 16 = 96 ticks asked; the cap is MAX_STEPS × 16 = 80.
    speed = 16;
    loop.setPaused(false);
    frames.run(320);
    expect(steps).toBe(15 + MAX_STEPS * 16);
    loop.stop();
  });
});

describe("dash removed (owner 23/11)", () => {
  it("?guard=dash is ignored", () => {
    expect(optionsFromUrl("?guard=dash", false).guard).toBeUndefined();
  });
});
