/** Summarize captured frames without dropping isolated spikes or attributing GL waits to GC. */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const folder = process.argv[2];
if (!folder) throw Error("Expected evidence folder");
const lines = ["# Số đo xa77", "", "Thời gian tính từ đầu phép đo; gồm đầu và cuối trận. >50 ms sau 3 giây được ghi riêng. Các lượt boss là fixture gọi boss, không thay thế trận đầy đủ.", "",
  "| Lượt | Mức/cảnh | Quái tối đa | p95 ms | >33 ms | >50 ms | >50 ms sau 3 s | Tệ nhất ms |", "|---|---|---:|---:|---:|---:|---:|---:|"];
const details = [];
const endings = ["", "## Chuyển sang kết quả", "", "Cửa sổ ±1 giây quanh dấu kết thúc; thời gian chuẩn bị là mốc ready tính từ navigation, gồm cả nạp asset.", "",
  "| Lượt | Cảnh | Kết quả | Khung tệ nhất ms | Compile/link | Ready ms |", "|---|---|---|---:|---:|---:|"];
for (const label of ["baseline", "before", "after", "final", "delivery", "release"]) {
  let report;
  try { report = JSON.parse(await readFile(join(folder, `perf-${label}.json`), "utf8")); }
  catch (error) { if (error.code === "ENOENT") continue; throw error; }
  for (const [key, run] of Object.entries(report)) {
    const end = run.activeMatch.finishedAt ?? Infinity;
    const frames = run.frames.filter(f => f[0] <= end && f[1] > 0);
    const slow = frames.filter(f => f[1] > 33);
    lines.push(`| ${label} | ${key} | ${run.maxLive} | ${run.activeMatch.frameMs.p95.toFixed(1)} | ${slow.length} | ${frames.filter(f => f[1] > 50).length} | ${frames.filter(f => f[0] > 3000 && f[1] > 50).length} | ${run.activeMatch.frameMs.worst.toFixed(1)} |`);
    const nearEnd = run.frames.filter(f => Math.abs(f[0] - end) < 1000);
    endings.push(`| ${label} | ${key} | ${run.final.outcome ?? "chưa kết thúc"} | ${nearEnd.reduce((max, f) => Math.max(max, f[1]), 0).toFixed(1)} | ${run.shaders.filter(s => Math.abs(s.at - end) < 1000).length} | ${run.initialReadyMs.toFixed(0)} |`);
    let trace;
    try { trace = JSON.parse(await readFile(join(folder, `stalls-${label}-${key}.json`), "utf8")); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    details.push(`\n## ${label} / ${key}\n`, `Trace: ${trace ? `${trace.coverageStart.toFixed(1)}–${trace.coverageEnd.toFixed(1)} ms; ${trace.malformedLines} dòng lỗi; ngưỡng ${trace.threshold} ms.` : "Chưa đối chiếu trace."}`,
      "", "| Giây | Khung ms | Pha/sóng | GL chậm | Compile/link | Asset | Long task ms | GC trong trace |", "|---:|---:|---|---|---|---|---|---|");
    for (const f of slow) {
      const from = f[0] - f[1], to = f[0];
      const overlaps = x => x.at < to && x.at + (x.ms ?? 0) >= from;
      const phase = run.marks.filter(m => m.at <= to && m.name === "phase").at(-1)?.phase ?? "chuẩn bị";
      const wave = run.marks.filter(m => m.at <= to && m.name === "wave").at(-1)?.wave ?? 0;
      const gl = run.glStalls.filter(overlaps).map(g => `${g.name} ${g.ms.toFixed(1)}`).join("; ");
      const row = trace?.stalls.find(r => r.at === to);
      const gc = row?.covered ? row.gc.map(g => `${g.name} ${g.overlapMs.toFixed(1)}`).join("; ") || "0" : "chưa phủ";
      const tasks = (run.longTasks ?? []).filter(overlaps).map(t => t.ms.toFixed(1)).join(", ") || "0";
      details.push(`| ${(to / 1000).toFixed(3)} | ${f[1].toFixed(1)} | ${phase}/${wave} | ${gl || "—"} | ${run.shaders.filter(overlaps).length} | ${run.chunks.filter(overlaps).length} | ${tasks} | ${gc} |`);
    }
  }
}
await writeFile(join(folder, "MEASUREMENTS.md"), [...lines, ...endings, ...details, ""].join("\n"));
