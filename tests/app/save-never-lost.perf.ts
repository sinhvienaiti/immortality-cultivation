import { describe, expect, it } from "vitest";
import { exportProgress } from "../../src/app/save";
import { loadKey } from "../../src/app/storage";
import { cpuMs, reference, idleMs } from "../perf";
import { key, slots, pack, run, base, memory } from "./save-never-lost-fixture";

describe("xg09", () => {
  it("round-trips current bytes and reads three generations within 5 ms", () => {
    const db = memory();
    for (const k of slots) db.data.set(k, pack({ ...base, paths: run }));
    expect(exportProgress(db.store)).toBe(db.data.get(key));
    const unit = reference();
    const t = cpuMs();
    for (let i = 0; i < 200; i++) loadKey("save", { ...db.store });
    const mean = (cpuMs() - t) / 200;
    console.log("xg09 ms/read", { mean, unit });
    expect(mean / unit).toBeLessThanOrEqual(5 / idleMs);
  });
});
