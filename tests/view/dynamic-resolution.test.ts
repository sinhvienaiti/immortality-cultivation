import { describe, expect, it } from "vitest";
import { DYNAMIC_RES } from "../../src/content/rules";
import { CAST_COST, DynamicResolution, UltraResolution, ultraMaxDpr } from "../../src/view/dynamic-resolution";

const RULE = { ...DYNAMIC_RES, minDpr: 1.25 };
/** Feeds `seconds` of frames at `ms` each; returns how many times the ratio changed. */
const run = (gov: DynamicResolution, ms: number, seconds: number): number => {
  let changes = 0;
  for (let t = 0; t < seconds * 1000; t += ms) if (gov.frame(ms)) changes += 1;
  return changes;
};

describe("dynamic resolution (canon D57)", () => {
  it("starts at 1.5 or the device ceiling", () => {
    expect(new DynamicResolution(RULE, 2).pixelRatio).toBe(1.5);
    expect(new DynamicResolution(RULE, 1.25).pixelRatio).toBe(1.25);
  });

  it("steps down while frames run late, to the floor and no further", () => {
    const gov = new DynamicResolution(RULE, 2);
    run(gov, 1000 / 60, 2); // learn the 60 Hz refresh
    run(gov, 30, 6);
    expect(gov.pixelRatio).toBe(1.25);
  });

  it("counts a frame rate stuck under 60 Hz as late even with no faster frame seen", () => {
    const gov = new DynamicResolution(RULE, 2);
    run(gov, 33, 3);
    expect(gov.pixelRatio).toBeLessThan(1.5);
  });

  it("climbs to the ceiling on clean 60 and 120 Hz frames, one step per 3 clean windows", () => {
    for (const ms of [1000 / 60, 1000 / 120]) {
      const gov = new DynamicResolution(RULE, 2);
      run(gov, ms, 3.2);
      expect(gov.pixelRatio).toBe(1.75);
      run(gov, ms, 3.2);
      expect(gov.pixelRatio).toBe(2);
    }
  });

  it("defers promotions through a cast without pinning an overloaded GPU", () => {
    const gov = new DynamicResolution(RULE, 2);
    for (let i = 0; i < 300; i++) expect(gov.frame(1000 / 60, 1)).toBe(false);
    expect(gov.pixelRatio).toBe(1.5);
    run(gov, 1000 / 60, 1.1);
    expect(gov.pixelRatio).toBe(1.75);
    for (let i = 0; i < 34; i++) gov.frame(30, 1);
    expect(gov.pixelRatio).toBe(1.25);
  });

  it("drops directly on the third >18 ms frame, including across clean-window boundaries", () => {
    const gov = new DynamicResolution(RULE, 2, 2);
    for (let i = 0; i < 54; i++) gov.frame(16);
    for (let i = 0; i < 19; i++) expect(gov.frame(i === 0 || i === 10 ? 19 : 18)).toBe(false);
    expect(gov.frame(18.01)).toBe(true);
    expect(gov.pixelRatio).toBe(1.25);
    expect(run(gov, 33, 1)).toBe(0);
  });

  it("expires a late frame 20 frames back and ignores a pause", () => {
    const gov = new DynamicResolution(RULE, 2, 2);
    gov.frame(19);
    for (let i = 0; i < 18; i++) gov.frame(16);
    gov.frame(19);
    expect(gov.frame(19)).toBe(false);
    expect(gov.frame(800)).toBe(false);
    expect(gov.frame(19)).toBe(true);
  });

  it("applies one combined cost before the first heavy draw and never promotes mid-cast", () => {
    const gov = new DynamicResolution(RULE, 2, 2);
    const ice = CAST_COST["frost-lance"]!, star = CAST_COST["thien-ha-tinh-ha"]!;
    expect(gov.frame(16, ice + star)).toBe(true);
    expect(gov.pixelRatio).toBe(1.25);
    for (let i = 0; i < 600; i++) expect(gov.frame(16, ice)).toBe(false);
    expect(gov.frame(16)).toBe(true);
    expect(gov.pixelRatio).toBe(1.5);
    expect(gov.frame(16, star)).toBe(false);
  });

  it("restarts fresh and combines the current casts without reacting to the old load", () => {
    const gov = new DynamicResolution(RULE, 2, 2);
    gov.frame(22); gov.frame(22);
    expect(gov.frame(16, 0, true)).toBe(true);
    for (let i = 0; i < 600; i++) expect(gov.frame(16, 0, true)).toBe(false);
    expect(gov.pixelRatio).toBe(1.5);
    expect(gov.frame(22, CAST_COST["frost-lance"])).toBe(false);
    const total = CAST_COST["frost-lance"]! + CAST_COST["thien-ha-tinh-ha"]!;
    expect(gov.frame(16, total)).toBe(true);
    expect(gov.pixelRatio).toBe(1.25);
    expect(run(gov, 16, 7.95)).toBe(0);
    expect(run(gov, 16, 1.1)).toBe(1);
  });

  it("does not promote on the warning and can lower before its first wave", () => {
    const gov = new DynamicResolution(RULE, 2);
    for (let i = 0; i < 500; i++) gov.frame(16, 0, true);
    expect(run(gov, 16, 7.9)).toBe(0);
    expect(gov.pixelRatio).toBe(1.5);
    expect(run(gov, 16, 1.1)).toBe(1);
    expect(gov.frame(16, 181, true)).toBe(true);
    expect(gov.pixelRatio).toBe(1.25);
    expect(gov.frame(16, 0, true)).toBe(false);
  });

  it("holds after a drop instead of oscillating", () => {
    const gov = new DynamicResolution(RULE, 2);
    run(gov, 1000 / 60, 1);
    run(gov, 30, 1.2);
    const dropped = gov.pixelRatio;
    run(gov, 1000 / 60, 6); // clean, but inside the 8 s hold
    expect(gov.pixelRatio).toBe(dropped);
    run(gov, 1000 / 60, 6);
    expect(gov.pixelRatio).toBeGreaterThan(dropped);
  });

  it("ignores pauses (hidden tab) and keeps the ratio inside a new ceiling", () => {
    const gov = new DynamicResolution(RULE, 2);
    expect(gov.frame(1000)).toBe(false);
    gov.setMax(1.25);
    expect(gov.pixelRatio).toBe(1.25);
  });
});

describe("Ultra resolution", () => {
  it("limits both axes, preserves fractional DPR and never upsamples", () => {
    expect(ultraMaxDpr(1920, 1080, 3)).toBe(2);
    expect(ultraMaxDpr(1920, 1080, 1.82)).toBe(1.82);
    expect(ultraMaxDpr(2560, 1080, 2)).toBe(1.5);
    expect(ultraMaxDpr(1920, 1800, 2)).toBe(1.2);
    expect(ultraMaxDpr(5120, 2880, 2)).toBe(.75);
    const ultra = new UltraResolution(1);
    for (let i = 0; i < 500; i++) ultra.frame(25);
    expect(ultra.pixelRatio).toBe(1);
    expect(ultra.lowered).toBe(false);
  });

  it("counts only frames over 18 ms, resets at exactly 20% and requires five consecutive seconds", () => {
    const ultra = new UltraResolution(2);
    // 50 frames in exactly one second, ten late or eleven late.
    function window(late: boolean) {
      for (let i = 0; i < 39; i++) ultra.frame(18);
      ultra.frame(late ? 19 : 18);
      for (let i = 0; i < 9; i++) ultra.frame(28);
      return ultra.frame(late ? 27 : 28);
    }
    for (let i = 0; i < 4; i++) window(true);
    window(false);
    for (let i = 0; i < 4; i++) window(true);
    expect(ultra.pixelRatio).toBe(2);
    expect(window(true)).toBe(true);
    expect(ultra.pixelRatio).toBe(1.5);
  });

  it("waits for the first free frame, never promotes and retains the drop on resize", () => {
    const ultra = new UltraResolution(2);
    for (let i = 0; i < 250; i++) ultra.frame(20, 200);
    for (let i = 0; i < 200; i++) ultra.frame(16, 1);
    expect(ultra.pixelRatio).toBe(2);
    expect(ultra.frame(16)).toBe(true);
    for (let i = 0; i < 1000; i++) ultra.frame(16);
    expect(ultra.pixelRatio).toBe(1.5);
    ultra.setMax(1.25);
    expect(ultra.pixelRatio).toBe(1.25);
    ultra.setMax(2);
    expect(ultra.pixelRatio).toBe(1.5);
    expect(ultra.frame(25)).toBe(false);
  });
});
