#!/usr/bin/env bash
# Run from the game directory. Extra arguments go to Vitest (e.g. -t 'skill lifetime loi-long$').
set -eu
cd "$(dirname "$0")/.."
export SKILL_LOG=1
case "${1:-}" in
  compare)
    # Compare the MATRIX records even when the original disposal checks failed.
    shift
    exec node --input-type=module - "$@" <<'NODE'
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
function read(path) {
  const rows = new Map();
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (!line.startsWith("MATRIX ")) continue;
    const [, id, values] = line.split(" ");
    assert(!rows.has(id), id);
    rows.set(id, JSON.parse(values));
  }
  assert(rows.size, "No MATRIX records");
  return rows;
}
const a = read(process.argv[2]), b = read(process.argv[3]);
assert.deepEqual(new Set(a.keys()), new Set(b.keys()));
let frames = 0;
for (const [id, hashes] of a) {
  assert(hashes.length > 0 && hashes.length === b.get(id).length, id);
  hashes.forEach((hash, i) => assert.equal(b.get(id)[i], hash, id + " frame " + (i + 1)));
  frames += hashes.length;
}
console.log(a.size, "skills,", frames, "matching frames");
NODE
    ;;
  profile|matrix) export SKILL_MEASURE="$1"; shift ;;
  count) export SKILL_MEASURE=count; shift; set -- --config tests/view/lifecycle/count.config.ts "$@" ;;
  strict) export SKILL_STRICT=1; shift ;;
  leak) export SKILL_LEAK=1; shift ;;
  *) export SKILL_RUNS=20 ;;
esac
exec /Volumes/SS990TPRO/htdocs/typing-game/.local/bin/heavy.sh --cores=2 \
  node_modules/.bin/vitest run --maxWorkers=2 tests/view/skill-lifecycle.test.ts "$@"
