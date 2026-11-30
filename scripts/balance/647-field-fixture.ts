/** Phiếu 647b: chỉ sinh fixture khi field.ts vẫn còn giới hạn heap cũ. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { createField } from "../../src/sim/field";
import { probeFlow } from "../../tests/sim/field-build-probe";

const path = "tests/sim/fixtures/field-647-legacy.json";
if (existsSync(path)) throw new Error("Fixture đã có; không ghi đè");
const source = readFileSync("src/sim/field.ts", "utf8");
if (!source.includes('if (total >= 16_384) throw new Error("field: heap keys hold 14 cell bits, ')) throw new Error("Chỉ sinh từ field.ts chưa vá");
const field = createField(stage);
const flow = probeFlow(field);
const result = { steps: [...flow.steps], waypoint: [...flow.waypoint], order: flow.order };
if (JSON.stringify([...field.flows.A.steps]) !== JSON.stringify(result.steps)
  || JSON.stringify([...field.flows.A.waypoint]) !== JSON.stringify(result.waypoint)) throw new Error("Bộ dò khác flow thật");
const fixture = {
  ticket: "647b", stageId: stage.id, cols: field.cols, rows: field.rows,
  sourceSha256: createHash("sha256").update(source).digest("hex"),
  resultSha256: createHash("sha256").update(JSON.stringify(result)).digest("hex"),
  result,
};
writeFileSync(path, JSON.stringify(fixture) + "\n");
writeFileSync("scripts/balance/647-logs/647b-field-before.ts.txt", source);
console.log(JSON.stringify({ ...fixture, result: undefined }));
