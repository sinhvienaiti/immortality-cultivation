// node scripts/bake-film-sounds.mjs <meteor-fall | void-sword | heaven-bell | earthsplitter | tidebreaker | fire-sea | blood-moon | flame-decree | one-thought | sword-rain | tempest-palms>: the sounds of a film from the lab's own record of the round the owner passed: every sound it asked for, with its second, file, level,
// rate and length. Writes the takes as Opus and src/audio/<short>-takes.json (takes and marks). No synthesis.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url)), review = resolve(root, "../../../typing-game-review/captures/tu-tien"), film = process.argv[2], out = resolve(root, "public/assets/immortality-cultivation/audio/sfx/" + film);
/** [skill, the film's record, frames before the cast, tick of the great blow, before this tick so many dB softer (the lab mixed the charge 2–3 LU under the blow; xs01 and the dragons
 * in the game keep 5–9 between them: art-src/lab/audio-xs01/PHA.md), the whole film so many dB softer so that its blow is as loud as theirs in the game (−8 to −10 LUFS-M), optional skip function, optional [tail tick, tail trim in dB]]. */
const { short, rows: FILMS } = {
  "meteor-fall": { short: "meteor", rows: [["thien-thach", "meteor-fall/r14-takes.json", 17, 546, 170, -1, -7.5]] },
  "void-sword": { short: "void", rows: [["kiem-khong", "space-sword/CHU-DU-AN-DUYET-r19-src/r19-takes.json", 6, 354, 150, -1, -5]] },
  // 18 frames before cast. The lab recorded the attack of the burst one tick ahead of the picture.
  "heaven-bell": { short: "bell", rows: [["chuong-ho-the", "heaven-bell-r14/aa-takes.json", 18, 366, 365, -9, 0, null, [380, -6]]] },
  "earthsplitter": { short: "earth", rows: [["kiem-tho", "element-gather/r3/k2/earth-takes.json", 18, 240, 240, -12, -2.25, null, [274, -11]]] },
  "tidebreaker": { short: "water", rows: [["kiem-thuy", null, 0, 145, 145, -9, -5.75, null, [220, -7.5]]] },
  // Fire Sea r10: four contact layers at film frame 197, one tick before the flash.
  "fire-sea": { short: "fire-sea", rows: [["hoa-hai", "fire-sea-r10/F-takes.json", 18, 180, 179, -10, 1.6, null, [197, -8]]] },
  "blood-moon": { short: "blood-moon", rows: [["tram-huyet-nguyet", "blood-sword/bloodmoon-takes.json", 18, 276, 274, -7.3, -2.7, null, [280, -3.3]]] },
  // r5: keep the four cuts and four eruptions at their relative film levels.
  "flame-decree": { short: "flame-decree", rows: [["hoa-tu-quyet", "fire-write-r5/g1-takes.json", 18, 345, 72, -3, -1.65]] },
  // r5: retain each landing tick without playing all 22 rubble layers at once.
  "one-thought": { short: "one-thought", rows: [["nhat-niem", "one-thought/j5-takes.json", 18, 275, 59, -3, -2.5, skipRubble]] },
  // Sword Rain r6a: film frame 18 is the cast, frame 415 the plunge.
  "sword-rain": { short: "sword-rain", rows: [["mua-kiem", "sword-storm/r6a-takes.json", 18, 397, 142, -3, -4]] },
  // r6 uses real time. The pair lands at 448, not at 430 on the old camera clock.
  "tempest-palms": { short: "tempest-palms", rows: [["van-phong-van", "van-phong-chuong-DUYET-r6-src/movie-takes.json", 18, 448, 93, -3, -4]] },
}[film];
/** Foes and bosses of the lab's court, never the skill's. */
const FOREIGN = /elite-reveal-aura|boss-entrance-roar|beast-wolf|beast-crow|impact-flesh/;
const S = "firefly-sprint-2026-11-05/sound/tt-sfx-", lab = resolve(root, "art-src/lab"), BUS = { world: .85, combat: .8 };
if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("Media must remain ignored");
const db = v => 20 * Math.log10(v), lin = v => 10 ** (v / 20);
const meter = file => {
  const log = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "apad=pad_dur=0.5,ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  return { loud: Math.max(...[...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map(m => +m[1])), peak: +[...log.matchAll(/Peak:\s*(-?[\d.]+) dBFS/g)].at(-1)[1] };
};
// Keep the 97 recorded onsets. Slowed bells otherwise ring for up to 16 seconds each,
// crowding the fist and returning pearl out of the mixer. Seconds here are at playback speed.
function bellTail(tick, url) {
  if (tick < 180) return 1.2;
  if (tick < 312) return .8;
  if (tick < 365) return (363 - tick) / 60;
  // Let the bronze ring through the rain of fragments, but release the three impact voices.
  if (tick < 386) return /whoosh|boss-phase|ult-climax/.test(url) ? .85 : 3.3;
  if (tick <= 441) return /ult-preverb|cutin-bell/.test(url) ? 1.5 : .18;
  return 3.4;
}
// Earth r11: leave room for the closing dome and the four burst voices on a 16-voice mixer.
function earthTail(tick) {
  if (tick < 133) return Math.min(2.4, (137 - tick) / 60);
  if (tick < 240) return (234 - tick) / 60;
  if (tick < 274) return .92;
  if (tick < 308) return 1.4;
  return 3.8;
}
// No take log for round 19. Keep water-sword.ts:296 (file, cast second, LUFS-M, rate)
// and the lab's world calibration here so a bake needs neither a lab checkout nor the film.
async function waterTakes() {
  const { STROKE, MEETS, CALL, RAISE, GO, HIT, BLOW, TURN, AFTER, FADE } = await import("../src/content/data/water-clock.ts");
  const sounds = [
    ["tt-sfx-metal-flying-sword-launch/take4.wav", .02, -20, .62],
    ["tt-sfx-ult-release-instant/take2.wav", STROKE, -20, .8],
    ["tt-sfx-whoosh-heavy/take4.wav", .30, -17, .55],
    ["tt-sfx-water-pillar/take1.wav", .42, -17, .72],
    ["tt-sfx-water-hit-heavy/take1.wav", .92, -18, .82],
    ["tt-sfx-water-ring-burst/take1.wav", 1.04, -18, .74],
    ["tt-sfx-water-big-burst/take1.wav", MEETS - .04, -17, .74],
    ["tt-sfx-water-tail/take1.wav", MEETS + .10, -19, .80],
    ["tt-sfx-ult-preverb-swell/take1.wav", CALL, -21, .62],
    ["tt-sfx-ult-climax-boom/take4.wav", CALL + .12, -24, .55],
    ["tt-sfx-ult-climax-boom/take4.wav", 1.54, -23, .60],
    ["tt-sfx-reverse-shimmer/take1.wav", RAISE - .30, -24, 1.7],
    ["tt-sfx-metal-flying-sword-launch/take4.wav", GO, -16, 1.15],
    ["tt-sfx-twin-deep-boom/take1.wav", HIT, -6, .72],
    ["tt-sfx-twin-sub-hit/take3.wav", HIT, -8, .70],
    ["tt-sfx-boss-charge-impact/take1.wav", HIT, -10, .74],
    ["tt-sfx-metal-sword-hit/take2.wav", HIT, -17, .62],
    ["tt-sfx-water-hit-heavy/take2.wav", HIT, -11, .80],
    ["tt-sfx-water-big-burst/take1.wav", HIT + .06, -12, .78],
    ["tt-sfx-water-pillar/take1.wav", BLOW + .08, -16, .8],
    ["tt-sfx-whoosh-heavy/take4.wav", TURN - .05, -14, .6],
    ["tt-sfx-water-big-burst/take1.wav", TURN + .22, -10, .62],
    ["tt-sfx-ult-climax-boom/take4.wav", TURN + .24, -13, .70],
    ["tt-sfx-water-pillar/take1.wav", TURN + .30, -14, .60],
    ["tt-sfx-water-hit-heavy/take1.wav", 4.42, -13, .74],
    ["tt-sfx-whoosh-heavy/take4.wav", 4.40, -15, .5],
    ["tt-sfx-water-tail/take1.wav", 4.55, -15, .80],
    ["tt-sfx-water-ring-burst/take1.wav", AFTER[0], -17, .80],
    ["tt-sfx-water-wave/take2.wav", 4.95, -21, 1], // Water spilling over the rim.
    ["tt-sfx-water-ring-burst/take1.wav", AFTER[1], -21, .95],
    ["tt-sfx-water-tail/take1.wav", 5.9, -19, 1.05],
    ["tt-sfx-ult-preverb-swell/take1.wav", FADE - .1, -25, 1.3],
  ];
  // sound-tiers.ts:277, fireflyGain(file, lufs, "world"). The lab leaves unmeasured takes at unity.
  const levels = {
    "tt-sfx-metal-flying-sword-launch/take4.wav": [-6.1, 0.1],
    "tt-sfx-ult-release-instant/take2.wav": [-5.8, 0],
    "tt-sfx-whoosh-heavy/take4.wav": [-6.8, 0],
    "tt-sfx-ult-preverb-swell/take1.wav": [-7, 0],
    "tt-sfx-ult-climax-boom/take4.wav": [-6.4, 0],
    "tt-sfx-twin-deep-boom/take1.wav": [-7.8, -1.2],
  };
  return sounds.map(([file, at, lufs, rate]) => {
    const level = levels[file];
    const gain = level ? lin(Math.min(lufs - level[0], -1 - level[1]) - db(BUS.world * .9)) : 1;
    return { url: "/" + file, at, rate, gain: gain * BUS.world, send: .3 / BUS.world, fade: [4.2 / rate, 1 / rate] };
  });
}
// Clear the current for the thrust, then leave space for the wall and its two smaller waves.
function waterTail(tick) {
  if (tick < 141) return Math.min(1.65, (145 - tick) / 60);
  if (tick < 220) return 1.45;
  if (tick < 295) return 1.15;
  return 2.6;
}
// Fire Sea r10. Keep the charge continuous, clear the floor before the vent,
// then leave room for every drop on the 16-voice mixer.
function fireSeaTail(tick, url) {
  if (tick < 172) return Math.min(tick === 0 ? 2.65 : 1.05, (172 - tick) / 60);
  if (tick < 197) return 1.35;
  if (tick < 286) return Math.min(1.25, (285 - tick) / 60);
  if (tick < 351) return 1.05;
  if (tick <= 404 && /fire-crackle|impact-stone/.test(url)) return .13;
  return 1.4;
}
// Blood Moon r4. Silence before the crack, then keep all eleven landings
// alongside the four burst layers and the wave on the 16-voice mixer.
function bloodMoonTail(tick) {
  if (tick < 274) return Math.min(tick === 3 ? 3.2 : tick < 169 ? .58 : .30, (258 - tick) / 60);
  if (tick < 280) return 1.25;
  if (tick < 310) return tick === 295 ? 1.1 : .25;
  if (tick < 393) return .72;
  if (tick < 412) return .65;
  return 2.2;
}
// Leave room for the four eruptions and the final wave on the 16-voice mixer.
// Only shorten overlapping tails. Keep every recorded onset and its gain.
function decreeTail(tick) {
  if (tick >= 202 && tick < 291) return (290 - tick) / 60;
  if (tick === 291) return .84;
  if (tick === 301) return 1.1;
  return Infinity;
}
function skipRubble({ tick, url }) {
  if (tick === 524) return !url.includes("enemy-shield-shatter");
  if (tick === 523) return url.includes("enemy-shield-shatter") || url.includes("rock-impact/take7");
  return tick === 527 && url.includes("beast-ape-rock-impact");
}
// Clear space for the thrust and falling stone on a 16-voice mixer.
function thoughtTail(tick) {
  if (tick < 239) return 1.6;
  if (tick < 271) return (274 - tick) / 60;
  if (tick < 274) return .3;
  if (tick === 274) return .48;
  if (tick < 278) return .65;
  if (tick === 283 || tick === 291 || tick === 302) return .55;
  if (tick >= 451 && tick < 504) return .75;
  return Infinity;
}
// Make room for each new gust and the simultaneous stakes. Keep every onset.
function rainTail(tick, url) {
  if (tick < 94) return 2.4;
  if (tick < 128) return .85;
  if (tick < 239) return Math.min(.85, (248 - tick) / 60);
  if (tick < 284) return .78;
  if (tick < 318) return .55;
  if (tick < 389) return (386 - tick) / 60;
  if (tick === 397 && url.startsWith("kiem-sword-stake")) return .42;
  if (tick >= 529) return (723 - tick) / 60;
  return Infinity;
}
// Give the wind room under the barrage on 16 voices. Only the first pair's
// contact tails recede before the second press. Keep the travelling earth wave.
function palmsTail(tick) {
  if (tick < 76 || tick === 90 || tick === 210) return (354 - tick) / 60;
  if (tick < 345) return Math.min(.48, (365 - tick) / 60);
  if (tick === 366) return (406 - tick) / 60;
  if (tick === 447 || tick === 448) return .165;
  if (tick === 468) return .15;
  return Infinity;
}
// XS02: dB relative to the film mix above. Keep the stone attack and let the low layers subside first.
function trimDb(tick, url) {
  if (film === "tempest-palms") {
    if (tick === 451 || tick === 468) return -8;
    if (tick === 447) return 2.5;
    if (tick === 448) return url.startsWith("twin-") ? -1 : 7;
    if (tick === 478) return 1.5;
    return tick >= 482 ? -4 : 0;
  }
  if (film === "sword-rain") {
    // Leave the thunder below the plunge, and the standing flames below both.
    if (tick < 293) return tick >= 239 ? -2 : 0;
    if (tick < 389) return -7.5;
    return tick < 427 ? -5.8 : -10;
  }
  if (film === "fire-sea") {
    // Keep the hearth beneath the eruption, especially the two loud ember beds.
    if (url.startsWith("twin-ember-crackle")) return -6;
    return tick === 286 ? 2 : 0;
  }
  if (film === "meteor-fall") {
    if (tick < 174) return -3.8;
    if (tick < 546) return -2.5;
    if (tick === 546) return url.startsWith("earth-") ? -6 : -4.5;
    if (tick === 547) return -5.5;
    if (tick === 548) return -1.5;
    if (tick === 550) return 0;
    return -7;
  }
  if (film !== "void-sword") return 0;
  // The launch and the stake precede contact. The crack and thunder carry the thrust.
  if (tick < 154) return -7.2;
  if (tick === 154) return -20;
  if (tick < 165) return -10;
  if (tick === 165) return -8;
  if (tick === 166) return -3;
  if (tick === 167) return -1;
  if (tick < 354 || tick >= 360) return -7;
  if (url.startsWith("thunder-hit-")) return 3;
  if (url.startsWith("ult-climax-") || url.startsWith("void-pillar")) return -4.5;
  return -1;
}
// [end, fade length] in source seconds. The same short bass takes also play under the rising rocks.
const meteorCuts = { "ult-climax-boom/take4": [.61, .33], "twin-deep-boom/take5": [.49, .29], "earth-big-burst/take2": [.79, .48] };
const files = new Map(), marks = {};
/** `use`: linear level, seconds of the file from `start`, its fade. */
const want = (url, start, use) => { const key = url + "@" + start.toFixed(2); if (!files.has(key)) files.set(key, { url, start, uses: [] }); files.get(key).uses.push(use); return key; };
for (const [skill, record, lead, great, until, softer, whole, skip, tail] of FILMS) {
  const log = film === "tidebreaker" ? await waterTakes() : JSON.parse(await readFile(resolve(review, record), "utf8"));
  const takes = Object.values(log).filter(t => t.url && !FOREIGN.test(t.url)).map(t => ({ ...t, tick: Math.max(0, Math.round(t.at * 60) - lead) })).filter(t => !skip?.(t));
  // Alternate two neighbouring crackles from the same recording for the dense shower.
  // Keep all drop times and pitches, with at most four repeats per sample in 100 ms.
  let drop = 0;
  marks[skill] = takes.map(t => {
    const url = t.url.split("/tt-sfx-")[1].replace(".wav", ""), world = [.1, .2, .25, .3, .34, .21].some(s => Math.abs(t.send * BUS.world - s) < 1e-3);
    const original = t.gain / (world ? BUS.world : BUS.combat) * lin(whole + (t.tick < until ? softer : tail && t.tick >= tail[0] ? tail[1] : 0));
    const level = original * lin(trimDb(t.tick, url)), rate = t.rate ?? 1;
    const span = t.fade ? t.fade[0] + t.fade[1] : Infinity;
    const limit = film === "heaven-bell" ? bellTail(t.tick, url) : film === "earthsplitter" ? earthTail(t.tick) : film === "tidebreaker" ? waterTail(t.tick) : film === "fire-sea" ? fireSeaTail(t.tick, url) : film === "blood-moon" ? bloodMoonTail(t.tick) : film === "flame-decree" ? decreeTail(t.tick) : film === "one-thought" ? thoughtTail(t.tick) : film === "sword-rain" ? rainTail(t.tick, url) : film === "tempest-palms" ? palmsTail(t.tick) : Infinity;
    let end = Math.min(span, limit) < Infinity ? Math.min(span, limit) * rate : undefined;
    let over = (limit < span ? Math.min(.18, limit / 4) : t.fade?.[1] ?? 0) * rate;
    if (film === "meteor-fall" && meteorCuts[url]) [end, over] = meteorCuts[url];
    if (film === "void-sword" && t.tick < 154 && (end ?? Infinity) > (154 - t.tick) / 60 * rate) {
      end = (154 - t.tick) / 60 * rate;
      over = .14 * rate;
    }
    // Keep the original major flags for ducking.
    const start = film === "fire-sea" && t.tick >= 351 && t.tick <= 400 && url.startsWith("fire-crackle-") && drop++ % 2 ? .15 : t.from ?? 0;
    return { tick: t.tick, key: want(url, start, { level, end, over }), level, rate, end, major: Math.abs(t.tick - great) <= 3 && original > .3 };
  }).sort((a, b) => a.tick - b.tick);
}
await mkdir(out, { recursive: true });
const done = {}, sources = {}, taken = new Set(); let bytes = 0;
for (const [key, f] of files) {
  const file = resolve(lab, S + f.url + ".wav"), whole = meter(file), full = +execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }) - f.start;
  let name = f.name ?? f.url.replace("/take", "-"); if (taken.has(name)) name += "-b"; taken.add(name); const dest = resolve(out, name + ".ogg");
  // As loud as its loudest use allows; quieter uses carry the rest in their marks.
  const loudest = Math.max(...f.uses.map(u => u.level)), gain = Math.min(db(loudest), -1.5 - whole.peak), long = f.uses.reduce((a, b) => (b.end ?? full) > (a.end ?? full) ? b : a), end = Math.min(full, long.end ?? full), over = Math.max(.03, long.end === undefined || long.end > full ? .03 : long.over);
  // Fix the Ogg serial for byte-identical re-bakes.
  const encode = down => { execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", file, "-af", `atrim=start=${f.start},asetpts=PTS-STARTPTS,volume=${gain - down}dB,afade=t=out:st=${Math.max(0, end - over)}:d=${over},atrim=end=${end}`, "-ar", "48000", "-ac", "1", "-c:a", "libopus", "-b:a", "96k", "-fflags", "+bitexact", dest]); return meter(dest); };
  let down = 0, made = encode(0); while (made.peak > -1 && down < 4) made = encode(down += .5); if (made.peak > -1) throw Error(`${name}: ${made.peak} dBTP`);
  // `short`: what the ceiling took from the film's level; its marks ask for it back, at most 6 dB.
  done[key] = { name, end, level: lin(gain) }; sources[name] = { source: S + f.url + ".wav", from: f.start, gainDb: +gain.toFixed(2), downDb: down, lufsM: made.loud, truePeakDb: made.peak, seconds: +end.toFixed(3) }; bytes += (await stat(dest)).size;
}
for (const [skill, rows] of Object.entries(marks)) marks[skill] = rows.map(({ tick, key, level, rate, end, major }) => {
  const f = done[key];
  // Shared takes have different tails. Never round the last slash past tick 258.
  const cut = film === "blood-moon" && end !== undefined ? Math.floor(end * 1e6) / 1e6
    : end !== undefined && end < f.end - .05 ? +end.toFixed(2) : null;
  return [tick, f.name, +Math.min(2, level / f.level).toFixed(3), +rate.toFixed(3), major ? 1 : 0, ...(cut ? [cut] : [])];
});
await writeFile(resolve(out, "SOURCES.json"), JSON.stringify(sources, null, 2) + "\n");
await writeFile(resolve(root, `src/audio/${short}-takes.json`), JSON.stringify({ takes: Object.fromEntries(Object.entries(sources).map(([id, row]) => [id, [Math.round(row.seconds * 1000), row.downDb]])), marks: marks[FILMS[0][0]] }).replace(/\],\[/g, "],\n[") + "\n");
console.log(`${film}: ${files.size} takes, ${(bytes / 1e6).toFixed(2)} MB; marks ${Object.entries(marks).map(([k, v]) => k + " " + v.length).join(", ")}`);
