/** Phiếu 647c: chỉ sinh fixture từ nav.ts chưa vá, không ghi đè. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { astar, createNavGrid, findPath, nearestOpen } from "../../src/local/nav";
import { cellAt } from "../../src/sim/field";
import { mmToU } from "../../src/sim/fixed";

const path = "tests/sim/fixtures/nav-647-legacy.json";
if (existsSync(path)) throw new Error("Fixture đã có; không ghi đè");
const source = readFileSync("src/local/nav.ts", "utf8");
if (!source.includes('if (total > 16_384) throw new Error("nav: heap keys hold 14 cell bits, ')) throw new Error("Chỉ sinh từ nav.ts chưa vá");
const grid = createNavGrid(stage);
const result = [[0, 3000, 0, -42000], [-20000, -30000, 18000, -1000], [20000, -40000, -20000, 0]].map(([ax, az, bx, bz]) => {
  const from = { x: mmToU(ax!), z: mmToU(az!) }, to = { x: mmToU(bx!), z: mmToU(bz!) };
  const start = cellAt(grid, from.x, from.z), goal = nearestOpen(grid, to.x, to.z);
  const out = new Int32Array(grid.cols * grid.rows), count = astar(grid, start, goal, out);
  const waypoints = findPath(grid, from, to);
  if (count < 2 || waypoints.length === 0) throw new Error("Fixture phải có đường thật");
  return { from, to, start, goal, cells: [...out.subarray(0, count)], waypoints };
});
const fixture = { ticket: "647c", stageId: stage.id, cols: grid.cols, rows: grid.rows,
  sourceSha256: createHash("sha256").update(source).digest("hex"),
  resultSha256: createHash("sha256").update(JSON.stringify(result)).digest("hex"), result };
writeFileSync(path, JSON.stringify(fixture) + "\n");
writeFileSync("scripts/balance/647-logs/647c-nav-before.ts.txt", source);
console.log(JSON.stringify({ ...fixture, result: result.map(r => ({ cells: r.cells.length, waypoints: r.waypoints.length })) }));
