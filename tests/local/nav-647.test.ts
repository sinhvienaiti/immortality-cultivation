import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { PointU } from "../../src/content/types";
import { astar, createNavGrid, findPath } from "../../src/local/nav";
import { cellAt, type Grid } from "../../src/sim/field";
import { mmToU } from "../../src/sim/fixed";

const fixture = JSON.parse(readFileSync(new URL("../sim/fixtures/nav-647-legacy.json", import.meta.url), "utf8")) as {
  cols: number; rows: number; resultSha256: string;
  result: { from: PointU; to: PointU; start: number; goal: number; cells: number[]; waypoints: PointU[] }[];
};
const pathCells = (grid: Grid, start: number, goal: number): number[] => {
  const out = new Int32Array(grid.cols * grid.rows);
  return [...out.subarray(0, astar(grid, start, goal, out))];
};

describe("647c nav heap radix", () => {
  it("finds identical paths twice on all 68,264 D66 cells, across grid-size changes", () => {
    const from = { x: mmToU(-80000), z: mmToU(-70000) }, to = { x: mmToU(80000), z: mmToU(34000) };
    const first = createNavGrid({ ...stage, arena: "open" });
    expect([first.cols, first.rows, first.blocked.length]).toEqual([322, 212, 68_264]);
    const start = cellAt(first, from.x, from.z), goal = cellAt(first, to.x, to.z);
    const cells = pathCells(first, start, goal), waypoints = findPath(first, from, to);
    expect(cells.length).toBeGreaterThan(2);
    expect(cells[0]).toBe(start); expect(cells.at(-1)).toBe(goal);
    expect(waypoints.at(-1)).toEqual(to);
    pathCells(createNavGrid(stage), fixture.result[0]!.start, fixture.result[0]!.goal);
    const second = createNavGrid({ ...stage, arena: "open" });
    expect(second.blocked).not.toBe(first.blocked);
    expect(Buffer.from(JSON.stringify(pathCells(second, start, goal)))).toEqual(Buffer.from(JSON.stringify(cells)));
    expect(findPath(second, from, to)).toEqual(waypoints);
  });

  it("matches pre-patch A* cells and pulled waypoints byte for byte on the legacy stage", () => {
    const grid = createNavGrid(stage);
    expect([grid.cols, grid.rows]).toEqual([fixture.cols, fixture.rows]);
    expect(grid.blocked.length).toBeLessThan(16_384);
    const result = fixture.result.map(({ cells: _cells, waypoints: _waypoints, ...query }) => ({
      ...query, cells: pathCells(grid, query.start, query.goal), waypoints: findPath(grid, query.from, query.to),
    }));
    const bytes = Buffer.from(JSON.stringify(result));
    expect(bytes.equals(Buffer.from(JSON.stringify(fixture.result)))).toBe(true);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(fixture.resultSha256);
  });

  it.each([128, 129])("finds a path at and just above the legacy cell limit: 128 × %i", rows => {
    const grid: Grid = { cols: 128, rows, cellU: 30_000, minXU: 0, minZU: 0, blocked: new Uint8Array(128 * rows) };
    const path = pathCells(grid, 0, grid.blocked.length - 1);
    expect(path[0]).toBe(0); expect(path.at(-1)).toBe(grid.blocked.length - 1);
    expect(path.length).toBe(rows);
    expect(pathCells(grid, 0, grid.blocked.length - 1)).toEqual(path);
  });

  it("rejects unsafe packed keys before allocating navigation arrays", () => {
    const grid: Grid = { cols: 4_194_304, rows: 1, cellU: 30_000, minXU: 0, minZU: 0, blocked: new Uint8Array(0) };
    expect(() => astar(grid, 0, 1, new Int32Array(0))).toThrow("nav: heap keys exceed safe integer range");
  });
});
