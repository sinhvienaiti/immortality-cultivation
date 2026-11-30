/** Phiếu 647b: dừng ngay khi bất biến đổi; không ghi rules, baseline hay golden. */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const ticket = process.argv[2] ?? "647b";
if (!/^647[bc]$/.test(ticket)) throw new Error("Chọn 647b hoặc 647c");
for (const [name, script, args] of [
  ["invariants", "622-verify.ts", []],
  ["golden", "survival-golden.ts", []],
  ["controls", "647-controls.ts", [`647-controls-${ticket}`]],
] as const) {
  console.log(`${ticket}: bắt đầu ${name}`);
  const result = spawnSync(process.execPath, ["--import", "tsx", `scripts/balance/${script}`, ...args], {
    encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
  });
  writeFileSync(`scripts/balance/647-logs/${ticket}-${name}.log`, result.stdout + result.stderr);
  writeFileSync(`scripts/balance/647-logs/${ticket}-${name}.exit`, String(result.status ?? 1) + "\n");
  if (result.error || result.status !== 0) throw result.error ?? new Error(`${name}: mã thoát ${result.status}; xem log, dừng phiếu`);
  console.log(`${ticket}: ${name} ĐẠT`);
}
