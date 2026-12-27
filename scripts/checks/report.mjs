import { writeFileSync } from "node:fs";

// Vitest 3's JSON reporter drops unhandled errors, even when Vitest exits 1.
// Keep this summary separate from any reporter/outputFile selected by the caller.
export default class CheckReport {
  onTestRunEnd(modules, unhandled, reason) {
    let passed = 0, skipped = 0, incomplete = reason === "interrupted";
    const failures = [];
    for (const file of modules) {
      const state = file.state();
      if (state === "queued" || state === "pending") incomplete = true;
      let error = file.errors()[0];
      for (const test of file.children.allTests()) {
        const result = test.result();
        if (result.state === "passed") passed++;
        if (result.state === "skipped") skipped++;
        if (result.state === "pending" && state !== "failed") incomplete = true;
        if (result.state === "failed") error ??= result.errors[0];
      }
      if (state === "failed" || error) {
        for (const suite of file.children.allSuites()) error ??= suite.errors()[0];
        failures.push([file.moduleId, error?.message || error?.stack]);
      }
    }
    for (const error of unhandled) {
      failures.push([error.VITEST_TEST_PATH, [error.type, error.message || error.stack || String(error)].filter(Boolean).join(": ")]);
    }
    writeFileSync(process.env.IC_CHECK_REPORT, JSON.stringify({ passed, skipped, incomplete, failures, reason }));
  }
}
