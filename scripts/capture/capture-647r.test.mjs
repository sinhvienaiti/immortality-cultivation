import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "../../node_modules/typescript/lib/typescript.js";
import { captureUrl, ensureCaptureBuild, navigateCapture, prepareCapture, waitForCaptureReady } from "./capture-preflight.mjs";

const root = new URL("../../", import.meta.url);
const parse = async file => ts.createSourceFile(file, await readFile(new URL(file, root), "utf8"), ts.ScriptTarget.Latest, true);
const app = await parse("src/app/app.ts");
const callbacks = [];
function visit(node) {
  if (ts.isPropertyAssignment(node) && node.name.getText(app) === "frame" && ts.isArrowFunction(node.initializer)) callbacks.push(node.initializer);
  ts.forEachChild(node, visit);
}
visit(app);
assert.equal(callbacks.length, 1, "test must execute the actual __ic.frame callback");
const compile = code => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
const openContext = { exports: {} };
runInNewContext(compile((await parse("src/content/open-arena.ts")).getText()), openContext);
const OPEN_ARENA = openContext.exports.OPEN_ARENA;
const debug = await parse("src/app/debug.ts");
// Execute just the measured callback and its real report helper, without booting the app.
const inside = debug.statements.find(n => ts.isVariableStatement(n) && n.declarationList.declarations.some(d => d.name.getText(debug) === "inside"));
const frameReportNode = debug.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === "frameReport");
assert.ok(inside && frameReportNode);
const frameReport = runInNewContext(compile(`${inside.getText(debug)}\n${frameReportNode.getText(debug).replace(/^export /, "")}\nframeReport;`), { FLY_DRAW_M: 3 });
const plain = value => JSON.parse(JSON.stringify(value));

function frameFixture(arena = "open") {
  const world = { arena, stage: { field: { minXMm: -20000, maxXMm: 20000, minZMm: -25000, maxZMm: 5000,
    gates: [{ id: "A", at: { xMm: -20000, zMm: -25000 } }], skyEntries: [{ xMm: 0, zMm: -25000 }] } },
    beasts: { list: [{ alive: true, slot: 0, serial: 1, species: "wolf" }, { alive: false, slot: 1, serial: 2 }] } };
  const local = { x: 4.12345 * 60000, z: -20.23456 * 60000 };
  const actors = { locate(_slot, _serial, part, out) { Object.assign(out, { x: 130, y: part === "top" ? 2 : 0, z: -20 }); return true; } };
  const renderer = { project(x, y, z, out) { Object.assign(out, { x: 960 + x * 10 + .04, y: 500 + z * 10 - y * 10 + .04, visible: true }); } };
  const context = { match: { runner: { world, local }, scene: { actors } }, view: { innerWidth: 1920, innerHeight: 1080 },
    settings: { textScale: 1 }, quyetBand: () => 200, debugTools: { frameReport }, renderer, OPEN_ARENA, uToM: u => u / 60000 };
  const frame = runInNewContext(compile(`(${callbacks[0].getText(app)})`), context);
  return { frame, context, world, local, renderer, actors };
}

test("open frame reports the moving hero, fixed formation and full front band; preserves beast measurements", () => {
  const { frame, world, local, renderer, actors } = frameFixture();
  const before = JSON.stringify({ world, local });
  const report = plain(frame());
  assert.deepEqual(report.points, {
    hero: { x: 1001.3, y: 297.7 }, formation: { x: 960, y: 320 },
    "front-nw": { x: 155.9, y: 40 }, "front-ne": { x: 1764.2, y: 40 },
    "front-sw": { x: 155.9, y: 55 }, "front-se": { x: 1764.2, y: 55 },
  });
  assert.deepEqual(report.outside, []);
  assert.equal(report.beasts, 1);
  assert.deepEqual(report.beastsOut, plain(frameReport(renderer, actors, world, 1920, 1080, 880).beastsOut));
  assert.equal(report.beastsOut.length, 1);
  assert.equal(JSON.stringify({ world, local }), before, "debug measurement must be read-only");
  local.x += 60000;
  const moved = plain(frame());
  assert.equal(moved.points.hero.x, 1011.3);
  assert.deepEqual(moved.points.formation, report.points.formation);
});

test("open frame recomputes outside from its own landmarks using the Bàn Quyết band", () => {
  const { frame, renderer } = frameFixture();
  renderer.project = (x, _y, z, out) => Object.assign(out, { x: 960 + x * 20, y: 500 + z * 15 });
  assert.deepEqual(plain(frame().outside), ["front-nw", "front-ne", "front-sw", "front-se"]);
  renderer.project = (_x, _y, _z, out) => Object.assign(out, { x: 1920, y: 880 });
  assert.deepEqual(plain(frame().outside), [], "viewport and band boundaries are inclusive");
  renderer.project = (_x, _y, _z, out) => Object.assign(out, { x: 1920, y: 880.1 });
  assert.equal(frame().outside.length, 6, "points below the typing band must be outside");
});

test("fan and legacy frames retain the existing landmarks and beast report", () => {
  for (const arena of ["fan", undefined]) {
    const { frame, world, renderer, actors } = frameFixture(arena);
    world.arena = arena;
    assert.deepEqual(plain(frame()), plain(frameReport(renderer, actors, world, 1920, 1080, 880)));
    assert.ok(frame().points["gate-A"] && frame().points.heart);
  }
});

test("frame remains null before a match exists", () => {
  const { frame, context } = frameFixture(); context.match = null;
  assert.equal(frame(), null);
});

async function buildFixture(t, { missing = false, stale = false } = {}) {
  const dir = await mkdtemp(join(tmpdir(), "capture-647r-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const src = join(dir, "src"), nested = join(src, "nested"), dist = join(dir, "dist");
  await mkdir(nested, { recursive: true }); await mkdir(dist);
  const source = join(nested, "app.ts"), index = join(dist, "index.html");
  await writeFile(source, "source");
  const base = Date.now() - 60000, sourceMs = base + 2000, freshMs = base + 4000;
  for (const path of [src, nested, source]) await utimes(path, sourceMs / 1000, sourceMs / 1000);
  async function stampBuild(ms = freshMs) { await writeFile(index, "built"); await utimes(index, ms / 1000, ms / 1000); }
  if (!missing) await stampBuild(stale ? base : freshMs);
  return { dir, index, source, sourceMs, freshMs, stampBuild };
}

test("fresh dist skips build and run.json records the actual build time and debug URL", async t => {
  const f = await buildFixture(t);
  const url = captureUrl("http://127.0.0.1:3008/?arena=open&debug=0");
  assert.equal(url.searchParams.get("arena"), "open"); assert.equal(url.searchParams.get("debug"), "1");
  const build = await prepareCapture({ root: f.dir, out: f.dir, url, build: () => assert.fail("fresh dist must not rebuild") });
  const metadata = JSON.parse(await readFile(join(f.dir, "run.json"), "utf8"));
  assert.equal(build.rebuilt, false);
  assert.equal(metadata.build.builtAt, new Date(f.freshMs).toISOString());
  assert.equal(metadata.url, url.href);
});

test("stale and missing dist rebuild once before use", async t => {
  for (const options of [{ stale: true }, { missing: true }]) {
    const f = await buildFixture(t, options); let builds = 0;
    const result = await ensureCaptureBuild(f.dir, { build: async () => { builds++; await f.stampBuild(); } });
    assert.equal(builds, 1); assert.equal(result.rebuilt, true);
    assert.equal(result.builtAt, new Date(f.freshMs).toISOString());
  }
});

test("failed builds and concurrent source edits stop capture", async t => {
  const f = await buildFixture(t, { stale: true });
  await assert.rejects(ensureCaptureBuild(f.dir, { build: async () => { throw new Error("build failed"); } }), /build failed/);
  await assert.rejects(ensureCaptureBuild(f.dir, { build: async () => {} }), /older than src/);
  await assert.rejects(ensureCaptureBuild(f.dir, { build: async () => {
    await f.stampBuild(); await utimes(f.source, (f.freshMs + 1000) / 1000, (f.freshMs + 1000) / 1000);
  } }), /older than src/);
});

test("missing debug API fails after 30 real seconds, including slow evaluation", async () => {
  let time = 0, reads = 0;
  await assert.rejects(waitForCaptureReady({ evaluate: async (expression, timeout) => {
    assert.equal(expression, "window.__ic?.ready === true"); assert.ok(timeout <= 30000 && timeout > 0); reads++; return false;
  } }, { now: () => time, pause: async ms => { time += ms; } }), /not ready within 30 s/);
  assert.equal(time, 30000); assert.equal(reads, 300);
  time = 0;
  await assert.rejects(waitForCaptureReady({ evaluate: async (_expression, timeout) => { time += timeout; throw new Error("CDP timeout"); } },
    { now: () => time, pause: async ms => { time += ms; } }), /not ready within 30 s/);
  assert.equal(time, 30000);
});

test("ready wait tolerates navigation context turnover and supports the lab API", async () => {
  for (const api of ["__ic", "__wsLab"]) {
    let reads = 0, time = 0;
    await waitForCaptureReady({ evaluate: async expression => {
      assert.equal(expression, `window.${api}?.ready === true`);
      if (++reads === 1) throw new Error("Execution context was destroyed");
      return reads === 3;
    } }, { api, now: () => time, pause: async ms => { time += ms; } });
    assert.equal(time, 200);
  }
});

test("navigation clears old readiness, bypasses cache and forces debug before waiting", async () => {
  const calls = [];
  await navigateCapture({
    evaluate: async expression => { calls.push(expression); return true; },
    send: async (method, params) => { calls.push({ method, params }); return {}; },
  }, "http://127.0.0.1:3008/?arena=open");
  assert.deepEqual(calls, ["window.__ic = undefined", { method: "Network.setCacheDisabled", params: { cacheDisabled: true } },
    { method: "Page.navigate", params: { url: "http://127.0.0.1:3008/?arena=open&debug=1" } }, "window.__ic?.ready === true"]);
});
