/** Correlate every >50 ms frame with its complete CDP trace and timed GL submissions. */
import { readFile, writeFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { createGunzip, gunzipSync } from "node:zlib";

const [reportPath, key, thresholdArg] = process.argv.slice(2);
const threshold = Number(thresholdArg ?? 50);
if (!Number.isFinite(threshold) || threshold <= 0) throw Error("Invalid frame threshold");
if (!reportPath || !key) throw Error("Usage: node scripts/capture/perf-stalls.mjs <perf-label.json> <quality[-scenario]> [threshold-ms]");
const folder = dirname(reportPath);
let report = JSON.parse(await readFile(reportPath, "utf8"))[key];
if (report?.samples?.file && !Array.isArray(report.frames)) {
  report = JSON.parse(gunzipSync(await readFile(join(folder, report.samples.file))).toString("utf8"))[key];
}
if (!Array.isArray(report?.frames)) throw Error(`Missing raw frames: ${key}`);
const tracePath = join(folder, `trace-${report.label}-${report.quality}-${report.scenario}.json.gz`);
// CDP emits one event per line. Stream long matches rather than holding millions of spans in RAM.
let malformedLines = 0;
async function* traceEvents() {
  const input = createReadStream(tracePath), unzip = createGunzip();
  const lines = createInterface({ input: input.pipe(unzip), crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (!line.startsWith('{"args"')) continue;
      const metadata = line.indexOf('],"metadata":');
      const event = metadata < 0 ? line : line.slice(0, metadata);
      try { yield JSON.parse(event.endsWith(",") ? event.slice(0, -1) : event); }
      catch (error) { if (process.env.ALLOW_PARTIAL_TRACE !== "1") throw error; malformedLines++; }
    }
  } finally { lines.close(); input.destroy(); unzip.destroy(); }
}
let sync;
for await (const event of traceEvents()) if (event.name === "xa37-trace-sync") { sync = event; break; }
if (!sync) throw Error("Trace has no xa37-trace-sync clock anchor");
let detail = sync.args?.data?.detail ?? sync.args?.detail;
if (typeof detail === "string") detail = JSON.parse(detail);
if (!Number.isFinite(detail?.now) || !Number.isFinite(detail?.started)) throw Error(`Invalid clock anchor: ${JSON.stringify(sync)}`);
const origin = sync.ts - (detail.now - detail.started) * 1000;
const coverageStart = (sync.ts - origin) / 1000;
const windows = report.frames.filter(f => f[1] > threshold).map(f => [origin + (f[0] - f[1]) * 1000, origin + f[0] * 1000]);
const spans = [], gpuSpans = [];
const requests = new Map();
let coverageEnd = 0;
for await (const event of traceEvents()) {
  if (event.pid === sync.pid && event.tid === sync.tid) coverageEnd = Math.max(coverageEnd, (event.ts - origin) / 1000);
  // Resource timing's default 250-entry page buffer can fill during preparation.
  // Trace requests remain authoritative for loads started during this capture.
  if (event.pid === sync.pid && event.name === "ResourceSendRequest") {
    const data = event.args?.data;
    if (data?.requestId) requests.set(data.requestId, { url: data.url, at: (event.ts - origin) / 1000, ms: null });
  }
  if (event.pid === sync.pid && event.name === "ResourceFinish") {
    const request = requests.get(event.args?.data?.requestId);
    if (request) request.ms = (event.ts - origin) / 1000 - request.at;
  }
  if (event.ph !== "X" || !event.dur || !windows.some(([start, end]) => event.ts < end && event.ts + event.dur > start)) continue;
  if (event.pid === sync.pid && event.tid === sync.tid) spans.push(event);
  else if (event.cat?.includes("gpu") && event.dur > 1000) gpuSpans.push(event);
}
const rows = [];
for (let i = 1; i < report.frames.length; i++) {
  const frame = report.frames[i];
  if (frame[1] <= threshold) continue;
  const from = frame[0] - frame[1], to = frame[0];
  const start = origin + from * 1000, end = origin + to * 1000;
  const overlap = e => e.ts < end && e.ts + e.dur > start;
  const active = spans.filter(overlap);
  const clippedMs = e => (Math.min(end, e.ts + e.dur) - Math.max(start, e.ts)) / 1000;
  const slice = e => ({ name: e.name, at: (e.ts - origin) / 1000, ms: e.dur / 1000, overlapMs: clippedMs(e), args: e.args });
  rows.push({ index: i, at: to, ms: frame[1], cpuMs: report.frames[i - 1][2], previous: report.frames[i - 1], frame,
    gl: report.glStalls.filter(g => g.at < to && g.at + g.ms > from),
    uploads: report.uploads.filter(g => g.at < to && g.at + g.ms > from),
    shaders: report.shaders.filter(g => g.at >= from && g.at < to),
    main: active.sort((a, b) => clippedMs(b) - clippedMs(a)).slice(0, 12).map(slice),
    gc: active.filter(e => /GC|Garbage|Scavenge/i.test(e.name) && e.dur > 500).map(slice),
    gpu: gpuSpans.filter(overlap).sort((a, b) => clippedMs(b) - clippedMs(a)).slice(0, 12).map(slice),
    covered: from >= coverageStart && to <= coverageEnd,
    longTasks: (report.longTasks ?? []).filter(g => g.at < to && g.at + g.ms > from),
    traceAssets: [...requests.values()].filter(g => g.at < to && (g.ms === null ? coverageEnd : g.at + g.ms) > from),
    assets: (report.chunks ?? []).filter(g => g.at < to && g.at + g.ms > from),
    nearbyMarks: report.marks.filter(m => Math.abs(m.at - to) < 1000),
  });
}
const result = { threshold, malformedLines, tracePath, origin, coverageStart, coverageEnd, pid: sync.pid, tid: sync.tid, frames: report.frames.length, stalls: rows };
const path = join(folder, `stalls-${report.label}-${key}.json`);
await writeFile(path, JSON.stringify(result, null, 2));
console.log(JSON.stringify({ path, frames: result.frames, stalls: rows.map(r => ({ at: r.at, ms: r.ms, cpuMs: r.cpuMs,
  gl: r.gl.map(g => ({ name: g.name, ms: g.ms })), gc: r.gc.map(g => ({ name: g.name, ms: g.ms })),
  main: r.main.slice(0, 5).map(g => ({ name: g.name, ms: g.ms })) })) }, null, 2));
