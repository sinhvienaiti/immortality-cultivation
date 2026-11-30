import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { createField, type Grid } from "../../src/sim/field";
import { probeFlow } from "./field-build-probe";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/field-647-legacy.json", import.meta.url), "utf8")) as {
  cols: number; rows: number; resultSha256: string;
  result: { steps: number[]; waypoint: number[]; order: number[] };
};

describe("647b field heap radix", () => {
  it("initializes all 68,264 open-arena cells with identical waypoints on two uncached builds", () => {
    const first = createField({ ...stage, arena: "open" });
    const second = createField({ ...stage, arena: "open" });
    expect([first.cols, first.rows, first.blocked.length]).toEqual([322, 212, 68_264]);
    expect(first.flows.A.waypoint).not.toBe(second.flows.A.waypoint);
    expect(Buffer.from(first.flows.A.waypoint.buffer)).toEqual(Buffer.from(second.flows.A.waypoint.buffer));
    expect(Buffer.from(first.flows.A.steps.buffer)).toEqual(Buffer.from(second.flows.A.steps.buffer));
    for (let cell = 0; cell < first.blocked.length; cell += 1) {
      if (first.blocked[cell] === 0) expect(first.flows.A.steps[cell]).toBeGreaterThanOrEqual(0);
    }
  });

  it("matches pre-patch steps, waypoints and heap pop order byte for byte on the legacy stage", () => {
    const field = createField({ ...stage });
    expect([field.cols, field.rows]).toEqual([fixture.cols, fixture.rows]);
    expect(field.blocked.length).toBeLessThan(16_384);
    const probed = probeFlow(field);
    const actual = { steps: [...field.flows.A.steps], waypoint: [...field.flows.A.waypoint], order: probed.order };
    expect([...probed.steps]).toEqual(actual.steps);
    expect([...probed.waypoint]).toEqual(actual.waypoint);
    const bytes = Buffer.from(JSON.stringify(actual));
    expect(bytes.equals(Buffer.from(JSON.stringify(fixture.result)))).toBe(true);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(fixture.resultSha256);
  });

  it("widens at exactly 16,384 cells and preserves cost/cell tie ordering", () => {
    const grid: Grid = { cols: 128, rows: 128, cellU: 30_000, minXU: -1_920_000, minZU: -1_920_000, blocked: new Uint8Array(16_384) };
    const { steps, order } = probeFlow(grid);
    expect(order.length).toBe(16_384);
    expect(order).toEqual([...order].sort((a, b) => steps[a]! - steps[b]! || a - b));
  });

  it("rejects unsafe packed keys before allocating flow arrays", () => {
    const grid: Grid = { cols: 33_554_432, rows: 1, cellU: 30_000, minXU: 0, minZU: 0, blocked: new Uint8Array(0) };
    expect(() => probeFlow(grid)).toThrow("field: heap keys exceed safe integer range");
  });
});
