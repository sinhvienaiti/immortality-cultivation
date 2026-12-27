/** Heaven Bell r15b: how long the bell lives and what its armour is worth. One JSON line a match.
 * ROOT=<game folder> tsx scripts/balance/bell-armour.ts <out.jsonl> <lane> <lanes> <seeds> <skills a,b> [armourHp; 0: the rules' own]
 * Each cast is written as [second of the match, how long it stood (s, call to burst), HP taken at 10, 20, 25, 30, 45, 56 s, a boss on the field]. */
import { appendFileSync } from "node:fs";
const root = process.env.ROOT ?? process.cwd(), [file, lane, lanes, seeds, lasts, armour] = process.argv.slice(2);
const { runSurvival } = await import(root + "/scripts/balance/survival-bot.ts"), data = await import(root + "/src/content/data/heaven-bell.ts");
if (Number(armour) > 0) data.BELL_WALL.armourHp = Number(armour);
const MARKS = [10, 20, 25, 30, 45, 56]; let n = 0;
for (let seed = 1; seed <= Number(seeds); seed++) for (const bot of ["novice", "standard", "fast"]) for (const policy of ["stand", "mobile"]) for (const last of lasts!.split(",")) {
  if (n++ % Number(lanes) !== Number(lane)) continue;
  const casts: number[][] = []; let id = -1, row: number[] | null = null, lost = 0, hp = -1, guard = 0, fight = 0;
  const run = runSurvival({ seed, preset: "balanced", bot, policy, arena: "open", skills: ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", last], iceRain: "lotus", cardPolicy: "greedy-damage" }, (w: any, local: any) => {
    const c = w.skills.forge?.find((c: any) => c.bellGuard); if (w.phase !== "prep") fight++;
    if (c && c.id !== id) { id = c.id; row = [Math.round(w.tick / 60), 60, 0, 0, 0, 0, 0, 0, 0]; casts.push(row); }
    if (c && row) { const age = (w.tick - c.castTick) / 60; if (age < 60) guard++; if (c.wall) { const gone = c.wall.full - c.wall.armour; MARKS.forEach((m, i) => { if (age <= m) row![2 + i] = gone; }); if (c.wall.skip) row[1] = +(60 - c.wall.skip / 60).toFixed(1); } if (w.beasts.list.some((b: any) => b.alive && b.boss)) row[8] = 1; }
    if (hp >= 0 && local.hp < hp) lost += hp - local.hp; hp = local.hp; return false;
  });
  appendFileSync(file!, JSON.stringify({ seed, bot, policy, last, won: run.outcome === "victory", wave: run.endWave, s: Math.round(run.endTick / 60), lost: Math.round(lost), guard: +(guard / Math.max(1, fight)).toFixed(3), casts }) + "\n");
}
