/** npx tsx scripts/scripture/balance.ts: prints the reward table and the three gates of section 5.5. */
import { measure } from "./measure";

const report = measure();
const n = (value: number, digits = 0) => value.toFixed(digits).padStart(7);
console.log("60 s runs, usual WPM = the same typist's own median\n    wpm    acc    net    ink  chest golden");
for (const row of report.table) console.log(n(row.wpm) + n(row.accuracy) + n(row.net, 1) + n(row.ink) + n(row.chest, 2) + n(row.golden, 1));
console.log("\nA. 90 -> 98 % accuracy must beat +10 % speed");
for (const row of report.care) console.log(n(row.wpm) + "  accuracy x" + row.accuracyGain.toFixed(2) + "  speed x" + row.speedGain.toFixed(2) + (row.accuracyGain > row.speedGain ? "  ok" : "  FAIL"));
console.log("\nB. 30 WPM gets at least 60 % of the chest value of 90 WPM");
for (const row of report.fair) console.log(n(row.accuracy) + " % " + row.seconds + " s  share " + row.share.toFixed(2) + (row.share >= 0.6 ? "  ok" : "  FAIL"));
console.log("\nC. mashing pays nothing: most ink " + Math.max(...report.mash.map((run) => run.ink)) + ", best chest " + Math.max(...report.mash.map((run) => run.chest)));
