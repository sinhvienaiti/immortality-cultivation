import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";
import { afterEach, expect, it } from "vitest";

const exec = promisify(execFile), dirs: string[] = [];
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }); });

async function fixture(badLine = false) {
  const dir = await mkdtemp(join(tmpdir(), "xa77-trace-test-")); dirs.push(dir);
  const frames = [[10, 10, 1], [50, 40, 38], [101, 51, 49], [134, 33, 1]];
  await writeFile(join(dir, "perf-test.json"), JSON.stringify({ medium: { label: "test", quality: "medium", scenario: "match", frames,
    glStalls: [], uploads: [], shaders: [], marks: [{ name: "cast", at: 45 }],
    longTasks: [{ at: 45, ms: 51 }], chunks: [{ url: "model.glb", at: 35, ms: 20 }] } }));
  const events = [
    { args: { detail: { now: 100, started: 100 } }, name: "xa37-trace-sync", ts: 1000000, pid: 1, tid: 1, ph: "I" },
    { args: {}, name: "MinorGC", ts: 1040000, dur: 2000, pid: 1, tid: 1, ph: "X" },
    { args: {}, name: "RunTask", ts: 1045000, dur: 51000, pid: 1, tid: 1, ph: "X" },
    { args: {}, name: "end", ts: 1200000, pid: 1, tid: 1, ph: "I" },
  ];
  const text = '{"traceEvents":[\n' + events.map(e => JSON.stringify(e)).join(',\n') + (badLine ? ',\n{"args":broken}' : '') + '\n]}';
  await writeFile(join(dir, "trace-test-medium-match.json.gz"), gzipSync(text));
  return dir;
}

it("correlates every >33 ms frame, including startup, and keeps exact 33 ms out", async () => {
  const dir = await fixture();
  await exec(process.execPath, [resolve("scripts/capture/perf-stalls.mjs"), join(dir, "perf-test.json"), "medium", "33"]);
  const report = JSON.parse(await readFile(join(dir, "stalls-test-medium.json"), "utf8"));
  expect(report.stalls.map((r: { ms: number }) => r.ms)).toEqual([40, 51]);
  expect(report.stalls[0].gc[0].name).toBe("MinorGC");
  expect(report.stalls[1].longTasks).toHaveLength(1);
  expect(report.stalls[1].assets[0].url).toBe("model.glb");
  expect(report.stalls.every((r: { covered: boolean }) => r.covered)).toBe(true);
  expect(report.malformedLines).toBe(0);
});

it("rejects corrupted trace evidence unless partial recovery is explicitly requested", async () => {
  const dir = await fixture(true);
  const args = [resolve("scripts/capture/perf-stalls.mjs"), join(dir, "perf-test.json"), "medium", "33"];
  await expect(exec(process.execPath, args, { env: { ...process.env, ALLOW_PARTIAL_TRACE: "0" } })).rejects.toThrow();
  await exec(process.execPath, args, { env: { ...process.env, ALLOW_PARTIAL_TRACE: "1" } });
  const report = JSON.parse(await readFile(join(dir, "stalls-test-medium.json"), "utf8"));
  expect(report.malformedLines).toBe(1);
});
