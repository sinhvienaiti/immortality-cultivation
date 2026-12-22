/** xa77: one browser, queued Medium/High match and boss traces. */
process.env.OUT ??= "/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-04/tu-tien/perf-spikes";
process.env.QUEUE ??= `${process.env.OUT}/queue.json`;
process.env.TRACE_SECONDS ??= "900";
process.env.DIAG ??= "1";
await import("./perf-full-match.mjs");
