/** Heaven Bell for a minute: whole survival matches with and without it, on the rules of the tree ROOT names. ROOT=<game folder> tsx scripts/balance/bell-minute.ts [seeds] */
const root = process.env.ROOT ?? process.cwd(), seeds = Number(process.argv[2] ?? 4);
const { runSurvival } = await import(root + "/scripts/balance/survival-bot.ts");
const { bellGuards } = await import(root + "/src/sim/wards.ts");
const A = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance"];
for (const policy of ["stand", "mobile"]) for (const last of ["chuong-ho-the", "kiem-khong"]) {
  const rows: { wave: number; won: boolean; s: number; casts: number; guard: number; hurt: number; seconds: number }[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    let casts = 0, guard = 0, fight = 0, hurt = 0, hp = -1;
    const run = runSurvival({ seed, preset: "balanced", bot: "standard", policy, arena: "open", skills: [...A, last], iceRain: "lotus", cardPolicy: "greedy-damage" }, (w: any, local: any) => {
      for (const e of w.events.lastTick()) if (e.type === "skill-fx" && e.skill === last && e.forge?.stage === "forge-cast" && e.forge.echo === undefined) casts++;
      if (w.phase !== "prep") fight++; if (bellGuards(w, 0)) guard++;
      if (hp >= 0 && local.hp < hp) hurt += hp - local.hp; hp = local.hp; return false;
    });
    rows.push({ wave: run.endWave, won: run.outcome === "victory", s: run.endTick / 60, casts, guard: guard / Math.max(1, fight), hurt, seconds: fight / 60 });
  }
  const mean = (f: (r: (typeof rows)[number]) => number) => (rows.reduce((a, r) => a + f(r), 0) / rows.length).toFixed(2);
  console.log(JSON.stringify({ policy, skill: last, won: rows.filter(r => r.won).length + "/" + rows.length, wave: mean(r => r.wave), seconds: mean(r => r.s), casts: mean(r => r.casts), guarded: mean(r => r.guard), hpLost: mean(r => r.hurt), waves: rows.map(r => r.wave).join(",") }));
}
