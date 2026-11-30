// Ticket 269: deterministic audit, one approved attack edit, trims and shared convolution IR.
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync, readdirSync, copyFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { SOUND_TIER, SOUND_TRIM_DB, TIER_TARGET, staticDb } from "../../src/lab/sound-tiers.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
// The worktree has no art-src; never follow a worktree-local media link for writes.
const AUDIO = "/Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation/art-src/lab/audio";
const AUDIT = "/Volumes/SS990TPRO/htdocs/typing-game-review/captures/tu-tien/sound-audit";
const IR = join(AUDIO, "ir/hall-a.wav");
const IR_JSON = join(AUDIO, "ir/hall-a.json");
const FIXTURE = join(ROOT, "tests/lab/fixtures/sound-audit-summary.json");
const args = process.argv.slice(2);
const force = args.includes("--force");
const check = args.includes("--check");
const [command, ...files] = args.filter((a) => !a.startsWith("--"));
if (args.some((a) => a.startsWith("--") && a !== "--force" && a !== "--check")) throw new Error("Unknown flag");
const SR = 48000;
const RT60 = 2.2;
const json = (value, space) => JSON.stringify(value, (_key, v) => typeof v === "number" && !Number.isFinite(v) ? String(v) : v, space);

function run(program, argv, encoding = null) {
  if (command !== "backlog") console.log([program, ...argv].map((v) => /^[\w./:=+,-]+$/.test(v) ? v : `'${v.replaceAll("'", "'\\''")}'`).join(" "));
  const r = spawnSync(program, argv, { encoding, maxBuffer: 1 << 27 });
  if (r.error || r.status !== 0) throw new Error(`${program}: ${r.error?.message ?? r.stderr?.toString().slice(-3000)}`);
  return r;
}
function ffmpeg(argv) {
  return run("ffmpeg", ["-hide_banner", "-nostdin", ...argv]);
}
function audioPath(file) {
  return isAbsolute(file) ? file : existsSync(resolve(file)) ? resolve(file) : join(AUDIO, file);
}
function measure(file) {
  const probe = JSON.parse(run("ffprobe", ["-v", "error", "-show_entries", "stream=sample_rate,channels:format=duration", "-of", "json", file], "utf8").stdout);
  const pcm = ffmpeg(["-v", "error", "-i", file, "-ac", "1", "-ar", "16000", "-f", "f32le", "pipe:1"]).stdout;
  const samples = pcm.length / 4;
  const energy = new Float64Array(samples + 1);
  for (let i = 0; i < samples; i++) {
    const v = pcm.readFloatLE(i * 4);
    energy[i + 1] = energy[i] + v * v;
  }
  const envelope = [];
  for (let start = 0; start + 160 <= samples; start += 16) envelope.push((energy[start + 160] - energy[start]) / 160);
  const peak = envelope.reduce((best, v, i) => v > envelope[best] ? i : best, 0);
  const peakPower = envelope[peak];
  if (!(peakPower > 0)) throw new Error(`Silent or short file: ${file}`);
  const first = envelope.findIndex((v) => v >= peakPower * 0.01);
  let tail40 = peak;
  for (let i = peak; i < envelope.length; i++) if (envelope[i] >= peakPower * 0.0001) tail40 = i;
  const at500 = envelope[peak + 500] ?? 0;
  // Pad the end so ebur128's 400 ms window also sees short and early transients.
  const meter = ffmpeg(["-i", file, "-af", "apad=pad_dur=1,ebur128=peak=true", "-f", "null", "-"]).stderr.toString();
  const moments = [...meter.matchAll(/\bM:\s*(-?[\d.]+)/g)].map((m) => Number(m[1]));
  const peaks = [...meter.matchAll(/Peak:\s*(-?[\d.]+)\s*dBFS/g)];
  if (!moments.length || !peaks.length) throw new Error(`Missing ebur128 measurements: ${file}`);
  return {
    file, duration: samples / 16000, containerDuration: Number(probe.format.duration),
    sampleRate: Number(probe.streams[0].sample_rate), channels: probe.streams[0].channels,
    mMax: Math.max(...moments), tp: Number(peaks.at(-1)[1]),
    tPeak: peak / 1000, atk: peak - first, t40: tail40 - peak,
    at500Db: at500 > 0 ? 10 * Math.log10(at500 / peakPower) : -Infinity,
    onset: Math.max(0, first / 1000 - .003), end: Math.min(samples / 16000, tail40 / 1000 + .05),
    highFraction: spectralFraction(pcm),
  };
}

// Windowed FFT energy above 4 kHz, excluding silence; a selection measurement, not a listening score.
function spectralFraction(pcm) {
  let high = 0, total = 0;
  const n = 512, count = pcm.length / 4;
  for (let start = 0; start + n <= count; start += Math.max(n, Math.floor(count / 24))) {
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = pcm.readFloatLE((start + i) * 4) * (.5 - .5 * Math.cos(2 * Math.PI * i / (n - 1)));
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
      if (i < j) [re[i], re[j]] = [re[j], re[i]];
    }
    for (let size = 2; size <= n; size *= 2) for (let at = 0; at < n; at += size) for (let k = 0; k < size / 2; k++) {
      const a = at + k, b = a + size / 2, angle = -2 * Math.PI * k / size;
      const r = re[b] * Math.cos(angle) - im[b] * Math.sin(angle), v = re[b] * Math.sin(angle) + im[b] * Math.cos(angle);
      re[b] = re[a] - r; im[b] = im[a] - v; re[a] += r; im[a] += v;
    }
    for (let k = 1; k <= n / 2; k++) { const p = re[k] ** 2 + im[k] ** 2; total += p; if (k * 16000 / n >= 4000) high += p; }
  }
  return total ? high / total : 0;
}

/** xa25: measured derivatives of existing recordings only. Never modifies the source takes. */
function backlog() {
  const tsRecord = value => "{\n" + Object.entries(value).map(([k, v]) => "  " + JSON.stringify(k) + ": " + JSON.stringify(v) + ",").join("\n") + "\n}";
  const raw = join(ROOT, "art-src/lab/firefly-sprint-2026-11-05/sound");
  const out = join(ROOT, "public/assets/immortality-cultivation/audio/sfx/backlog");
  const report = { status: "NOT LISTENED — chỉ đo máy, chờ chủ dự án nghe", events: {}, elements: {}, candidates: {} };
  const path = join(out, "SOURCES.json");
  const cached = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : report;
  mkdirSync(out, { recursive: true });
  const save = () => writeFileSync(path, json(report, 2) + "\n");
  const prepared = (id, sources, target, cap) => {
    const old = cached.events[id];
    if (old && old.files.length >= Math.min(3, sources.length) && old.files.every(f => existsSync(join(ROOT, f.file)))) { report.events[id] = old; if (cached.candidates[id]) report.candidates[id] = cached.candidates[id]; return; }
    const candidates = sources.map(source => ({ source, ...measure(source) })).filter(m => m.mMax > -55);
    // Reject near-silent takes; prefer an immediate useful onset and usable spectral energy.
    candidates.sort((a, b) => (a.atk + Math.max(0, a.onset - .1) * 200 - a.highFraction * 10) - (b.atk + Math.max(0, b.onset - .1) * 200 - b.highFraction * 10));
    report.candidates[id] = candidates;
    const entries = candidates.slice(0, 3).map((m, i) => {
      const name = `${id}-${i + 1}.ogg`, dest = join(out, name);
      const length = Math.min(cap, m.end - m.onset), gain = Math.min(target - m.mMax, -1.8 - m.tp);
      const filter = `atrim=start=${m.onset}:duration=${length},asetpts=PTS-STARTPTS,volume=${gain}dB,afade=t=in:d=0.002,afade=t=out:st=${Math.max(0, length - .04)}:d=0.04,aresample=192000,alimiter=limit=0.79:level=false,aresample=48000`;
      ffmpeg(["-v", "error", "-y", "-i", m.source, "-af", filter, "-ac", "1", "-c:a", "libopus", "-b:a", "96k", dest]);
      let measured = measure(dest);
      if (measured.tp > -1.4) {
        const tmp = dest + ".tmp.ogg";
        ffmpeg(["-v", "error", "-y", "-i", dest, "-af", `volume=${-1.8 - measured.tp}dB`, "-c:a", "libopus", "-b:a", "96k", tmp]);
        copyFileSync(tmp, dest); unlinkSync(tmp); measured = measure(dest);
      }
      if (measured.tp > -1) throw Error(`Peak exceeded: ${dest}`);
      return { ...measured, file: relative(ROOT, dest), source: relative(ROOT, m.source), start: m.onset, length, gainDb: gain };
    });
    report.events[id] = { target, files: entries };
    save(); console.log(`backlog: ${id}, ${entries.length} biến thể`);
  };
  const foe = JSON.parse(readFileSync(join(AUDIO, "foes/manifest.json"), "utf8"));
  const foeIds = Object.keys(foe.events).filter(id => !foe.events[id].loop);
  for (const id of foeIds) {
    const e = foe.events[id], dir = join(raw, "tt-sfx-" + e.source.split("/")[0]);
    const sibling = join(raw, "tt-sfx-beast-" + e.source.split("/")[0]);
    const dirs = [...new Set([dir, sibling])].filter(p => existsSync(p));
    const sources = dirs.length ? dirs.flatMap(p => readdirSync(p).filter(f => /^take\d+\.wav$/.test(f)).map(f => join(p, f))) : e.variants.map(v => join(AUDIO, "foes", v.wav));
    prepared("foe-" + id, sources, e.targetMomentaryLufs, e.seconds);
  }
  for (const id of readdirSync(raw).filter(id => /^tt-sfx-(reward|meditation|ui|trib|mech)-/.test(id) || /^tt-sfx-world-(wave-warning|wave-clear|heart-low-pulse|node-off|node-on)$/.test(id)).sort()) {
    const key = id.slice(7), dir = join(raw, id);
    const big = /trib-(lightning-strike|breakthrough|passed)|reward-(rare-drop|dao-fruit-reveal)|meditation-enlighten/.test(key);
    const loop = key.endsWith("loop"), target = big ? -12 : loop ? -27 : key.startsWith("mech") ? -18 : -22;
    prepared(key, readdirSync(dir).filter(f => /^take\d+\.wav$/.test(f)).map(f => join(dir, f)), target, loop ? 4 : big ? 2.5 : key.startsWith("ui") ? .65 : 1.2);
  }
  const manifestPath = join(AUDIO, "manifest.json"), manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const elements = ["water", "thunder", "wind", "ice", "dark", "light", "wood", "earth", "poison", "blood", "void", "star"];
  const fixture = JSON.parse(readFileSync(FIXTURE, "utf8"));
  for (const [id, files] of Object.entries(manifest).filter(([id]) => elements.some(el => id.endsWith("-" + el)))) {
    const phase = id.replace(new RegExp(`-(${elements.join("|")})$`), "");
    const tier = phase === "cast" || phase === "flyby" ? "T2" : phase.startsWith("impact") ? "T3" : phase === "world-climax" ? "T6" : phase.startsWith("world") ? "T5" : "T4";
    let rows = cached.elements[id]?.files;
    if (!rows || !rows.every(f => existsSync(join(AUDIO, id, f.name)))) rows = files.map((name, i) => {
      const original = name.replace(/-xa25(?=\.ogg$)/, ""), source = join(AUDIO, id, original), m = measure(source);
      const length = Math.min(phase === "cast" ? 1.6 : phase === "flyby" ? .75 : phase.startsWith("impact") ? 1 : phase.startsWith("world") ? 3 : 1.4, m.end - m.onset);
      const output = `${String(i + 1).padStart(2, "0")}-xa25.ogg`, dest = join(AUDIO, id, output);
      const gain = Math.min(0, -1.8 - m.tp);
      ffmpeg(["-v", "error", "-y", "-i", source, "-af", `atrim=start=${m.onset}:duration=${length},asetpts=PTS-STARTPTS,volume=${gain}dB,afade=t=in:d=0.002,afade=t=out:st=${Math.max(0, length-.04)}:d=0.04`, "-ac", "1", "-c:a", "libopus", "-b:a", "96k", dest]);
      let measured = measure(dest);
      if (measured.tp > -1.4) {
        const tmp = dest + ".tmp.ogg";
        ffmpeg(["-v", "error", "-y", "-i", dest, "-af", `volume=${-2.2 - measured.tp}dB`, "-c:a", "libopus", "-b:a", "96k", tmp]);
        copyFileSync(tmp, dest); unlinkSync(tmp); measured = measure(dest);
      }
      if (measured.tp > -1) throw Error(`Element peak exceeded: ${dest}`);
      return { name: output, source: relative(ROOT, source), start: m.onset, length, ...measured };
    });
    for (const row of rows) {
      if (row.tierMatched || !["T4", "T5", "T6"].includes(tier)) continue;
      const dest = join(AUDIO, id, row.name);
      for (let pass = 0; pass < 3 && row.mMax < TIER_TARGET[tier] - 1; pass++) {
        const tmp = dest + ".tier.ogg";
        ffmpeg(["-v", "error", "-y", "-i", dest, "-af", `volume=${TIER_TARGET[tier] - row.mMax}dB,aresample=192000,alimiter=limit=0.79:attack=1:release=40:level=false,aresample=48000`, "-c:a", "libopus", "-b:a", "96k", tmp]);
        copyFileSync(tmp, dest); unlinkSync(tmp); Object.assign(row, measure(dest));
      }
      if (row.tp > -1.4) {
        const tmp = dest + ".tier.ogg";
        ffmpeg(["-v", "error", "-y", "-i", dest, "-af", `volume=${-2.2 - row.tp}dB`, "-c:a", "libopus", "-b:a", "96k", tmp]);
        copyFileSync(tmp, dest); unlinkSync(tmp); Object.assign(row, measure(dest));
      }
      row.tierMatched = true;
      if (row.tp > -1) throw Error(`Tier peak exceeded: ${dest}`);
    }
    const mMax = Math.max(...rows.map(m => m.mMax)), tp = Math.max(...rows.map(m => m.tp));
    // Nominal gain of this phase, including its bus and master.
    const nominal = phase === "cast" ? .5 : phase === "flyby" ? .55 : phase.startsWith("impact") ? .9 : phase === "world-climax" ? 1 : .85;
    const staticGain = 20 * Math.log10(nominal * (phase.startsWith("world") ? .85 : .8) * .9);
    const trim = Math.round((Math.min(TIER_TARGET[tier] - mMax, -1 - tp) - staticGain) * 10) / 10;
    report.elements[id] = { tier, trim, mMax, tp, files: rows }; manifest[id] = rows.map(m => m.name);
    const old = fixture.events.findIndex(e => e.id === id), row = { id, mMax, tp };
    if (old >= 0) fixture.events[old] = row; else fixture.events.push(row);
    save(); console.log(`element: ${id}, ${tier}, trim ${trim}`);
  }
  writeFileSync(manifestPath, json(manifest, 1) + "\n");
  writeFileSync(FIXTURE, json(fixture, 2) + "\n");
  const sourcePath = join(AUDIO, "SOURCES.json"), source = JSON.parse(readFileSync(sourcePath, "utf8"));
  source.xa25 = { status: report.status, measurements: relative(ROOT, path), elements: report.elements };
  writeFileSync(sourcePath, json(source, 1) + "\n");
  // Match the trimmed, encoded file, not the uncut source's loudest window.
  for (const [id, event] of Object.entries(report.events)) for (const file of event.files) {
    const delta = Math.min(event.target - file.mMax, -1.8 - file.tp);
    if (Math.abs(delta) < .6 || file.levelMatched) continue;
    const dest = join(ROOT, file.file), tmp = dest + ".level.ogg";
    ffmpeg(["-v", "error", "-y", "-i", dest, "-af", `volume=${delta}dB`, "-c:a", "libopus", "-b:a", "96k", tmp]);
    copyFileSync(tmp, dest); unlinkSync(tmp);
    const m = measure(dest);
    if (m.tp > -1) throw Error(`Encoded peak exceeded: ${dest}`);
    Object.assign(file, { ...m, file: file.file, levelMatched: true, correctionDb: delta });
    console.log(`level: ${id}, ${m.mMax} LUFS-M`);
  }
  for (const event of Object.values(report.events)) for (const file of event.files) {
    file.sha256 = createHash("sha256").update(readFileSync(join(ROOT, file.file))).digest("hex");
    file.sourceSha256 = createHash("sha256").update(readFileSync(join(ROOT, file.source))).digest("hex");
    const prompt = file.source.replace(/\.wav$/, ".prompt.txt");
    if (existsSync(join(ROOT, prompt))) file.promptFile = prompt;
  }
  const tiersPath = join(ROOT, "src/lab/sound-tiers.ts");
  let ts = readFileSync(tiersPath, "utf8").replace(/\n\/\/ xa25 generated[\s\S]*?\/\/ xa25 end\n?/g, "\n");
  const block = `\n// xa25 generated: measured existing recordings; NOT LISTENED.\nObject.assign(SOUND_TIER, ${json(Object.fromEntries(Object.entries(report.elements).map(([id, e]) => [id, e.tier])), 2)});\nObject.assign(SOUND_TRIM_DB, ${json(Object.fromEntries(Object.entries(report.elements).map(([id, e]) => [id, e.trim])), 2)});\nexport const FIREFLY_LEVELS: Readonly<Record<string, readonly [number, number]>> = ${tsRecord(Object.fromEntries(Object.values(report.events).flatMap(e => e.files.map(f => [f.file, [f.mMax, f.tp]]))))};\n// xa25 end\n`;
  ts = ts.replace("export const NOMINAL_GAIN", block + "\nexport const NOMINAL_GAIN");
  // SOUND_TRIM_DB must exist before its generated extension executes.
  const trimsStart = ts.indexOf("export const SOUND_TRIM_DB"), trimsEnd = ts.indexOf("\n};", trimsStart) + 3;
  const trimsText = ts.slice(trimsStart, trimsEnd); ts = ts.slice(0, trimsStart) + ts.slice(trimsEnd);
  ts = ts.replace("// xa25 generated", trimsText + "\n\n// xa25 generated");
  writeFileSync(tiersPath, ts);
  for (const event of Object.values(report.events)) {
    const byLevel = [...event.files].sort((a, b) => b.mMax - a.mMax);
    const consistent = byLevel.filter(f => f.mMax >= byLevel[0].mMax - 3.5);
    event.selected = (consistent.length >= 2 ? consistent : byLevel.slice(0, 2)).map(f => f.file);
  }
  const defs = Object.entries(report.events).map(([id, e]) => {
    const bus = id.startsWith("ui-") || id.startsWith("reward-") || id.startsWith("meditation-") ? "ui" : id.startsWith("foe-telegraph") || /foe-boss-(entrance|phase|summon)/.test(id) ? "warnings" : id.startsWith("mech-") ? "formation" : "enemies";
    return [id, { files: e.files.filter(f => e.selected.includes(f.file)).map(f => "/" + f.file.replace(/^public\//, "")), lengthMs: Math.ceil(Math.max(...e.files.map(f => f.duration)) * 1000), bus, major: /foe-boss-(death|phase|entrance|charge-impact|rend-strike)|trib-lightning/.test(id) }];
  });
  const catalogPath = join(ROOT, "src/audio/catalog.ts");
  let catalog = readFileSync(catalogPath, "utf8").replace(/\n\/\/ xa25 generated[\s\S]*?\/\/ xa25 end\n?/g, "\n");
  catalog += `\n// xa25 generated: file library; absent runtime events stay pending in audio-backlog.\nconst BACKLOG_DEFS = ${tsRecord(Object.fromEntries(defs))} as const;\nexport const BACKLOG_SOUNDS: readonly SoundCard[] = Object.entries(BACKLOG_DEFS).map(([id, e]) => ({\n  id, purpose: "Existing recording " + id, shape: { prepare: "recorded onset", attack: "action contact", body: "recorded material", tail: "recorded decay" },\n  size: e.major ? "huge" : id.startsWith("foe-boss") ? "large" : /^foe-(elite|captain)/.test(id) ? "medium" : "small", lengthMs: e.lengthMs, bus: e.bus, priority: e.major || e.bus === "warnings" || /^foe-(boss|captain)/.test(id) ? 2 : id.startsWith("foe-elite") ? 3 : 5,\n  milestone: "M0a", silent: false, files: e.files, gainDb: e.major ? -3 : id.startsWith("foe-boss") ? -7 : -5,\n}));\nexport const backlogCard = (id: string): SoundCard | undefined => BACKLOG_SOUNDS.find(c => c.id === id);\nexport const backlogMajor = (id: string): boolean => BACKLOG_DEFS[id as keyof typeof BACKLOG_DEFS]?.major ?? false;\n// xa25 end\n`;
  writeFileSync(catalogPath, catalog); save();
  console.log(`${defs.length} cues, ${Object.keys(report.elements).length} element events`);
}
function writable(paths) {
  for (const path of paths) if (existsSync(path) && !force) throw new Error(`Already exists (use --force): ${path}`);
}
function gates(original, edited) {
  const result = {
    duration: edited.duration >= 1,
    tail500: edited.at500Db >= -30,
    momentary: Math.abs(edited.mMax - original.mMax) <= 1.5,
    attack: edited.atk <= 30,
    truePeak: edited.tp <= -1,
  };
  console.log(json({ original, edited, gates: result }, 2));
  if (Object.values(result).some((pass) => !pass)) throw new Error("Attack gates failed");
}
function attack(inputs) {
  if (inputs.length !== 1 || inputs[0] !== "release-k7/03.ogg") throw new Error("This ticket permits attack release-k7/03.ogg only");
  const input = join(AUDIO, inputs[0]);
  const output = join(AUDIO, "release-k7/03a.ogg");
  const manifestPath = join(AUDIO, "manifest.next.json");
  writable([output, manifestPath]);
  const original = measure(input);
  const start = Math.max(0, original.tPeak - 0.030);
  let written = false;
  try {
    ffmpeg([force ? "-y" : "-n", "-i", input, "-ar", "48000", "-af", `atrim=start=${start.toFixed(6)},asetpts=PTS-STARTPTS,afade=t=in:d=0.003`, "-c:a", "libopus", "-b:a", "128k", output]);
    written = true;
    gates(original, measure(output));
  } catch (error) {
    if (written && existsSync(output)) unlinkSync(output);
    throw error;
  }
  const manifest = JSON.parse(readFileSync(join(AUDIO, "manifest.json"), "utf8"));
  manifest["release-k7"] = ["03a.ogg"];
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + "\n", { flag: force ? "w" : "wx" });
  console.log(`attack: start=${start.toFixed(6)}; wrote ${output} and ${manifestPath}`);
}
function trims() {
  const summaryPath = join(AUDIT, "summary-by-event.json");
  const manifestPath = join(AUDIO, "manifest.next.json");
  const summary = JSON.parse(readFileSync(summaryPath, "utf8"));
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const k7 = manifest["release-k7"].map((file) => measure(join(AUDIO, "release-k7", file)));
  if (k7.length !== 1 || manifest["release-k7"][0] !== "03a.ogg") throw new Error("release-k7 must use only 03a.ogg");
  const extra = existsSync(join(ROOT, "public/assets/immortality-cultivation/audio/sfx/backlog/SOURCES.json"))
    ? Object.entries(JSON.parse(readFileSync(join(ROOT, "public/assets/immortality-cultivation/audio/sfx/backlog/SOURCES.json"), "utf8")).elements).map(([id, m]) => ({ id, mMax: m.mMax, tp: m.tp })) : [];
  const events = [...summary, ...extra].map(({ id, mMax, tp }) => id === "release-k7"
    ? { id, mMax: Math.max(...k7.map((m) => m.mMax)), tp: Math.max(...k7.map((m) => m.tp)) }
    : { id, mMax, tp }).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const fixture = {
    source: { audit: summaryPath, releaseK7: { manifest: manifestPath, files: manifest["release-k7"].map((f) => join(AUDIO, "release-k7", f)) } },
    events,
  };
  const bytes = JSON.stringify(fixture, null, 2) + "\n";
  const old = existsSync(FIXTURE) ? readFileSync(FIXTURE, "utf8") : null;
  mkdirSync(dirname(FIXTURE), { recursive: true });
  writeFileSync(FIXTURE, bytes);
  console.log(`fixture: ${old === null ? "created" : old === bytes ? "unchanged" : "changed"}`);
  const byId = new Map(events.map((m) => [m.id, m]));
  let mismatches = 0;
  console.log("| id | tier | mMax | tp | staticDb | trim | playback | capped | shortfall LU | missing |");
  console.log("|---|---|---:|---:|---:|---:|---:|---|---:|---|");
  const generated = {};
  for (const id of Object.keys(SOUND_TIER).sort()) {
    const tier = SOUND_TIER[id];
    const m = byId.get(id);
    const voice = tier === "voice";
    const targetDelta = m && !voice ? TIER_TARGET[tier] - m.mMax : 0;
    const ceilingDelta = m && !voice ? -1 - m.tp : 0;
    const capped = !!m && !voice && ceilingDelta < targetDelta;
    const trim = !m || voice ? 0 : Math.round((Math.min(targetDelta, ceilingDelta) - staticDb(id)) * 10) / 10;
    generated[id] = trim;
    const playback = m ? m.mMax + trim + staticDb(id) : null;
    console.log(`| ${id} | ${tier} | ${m?.mMax ?? "—"} | ${m?.tp ?? "—"} | ${staticDb(id).toFixed(2)} | ${trim.toFixed(1)} | ${playback?.toFixed(2) ?? "—"} | ${capped} | ${(capped ? targetDelta - ceilingDelta : 0).toFixed(1)} | ${!m} |`);
    if (SOUND_TRIM_DB[id] === undefined || Math.abs(SOUND_TRIM_DB[id] - trim) > 0.05) mismatches++;
  }
  for (const id of Object.keys(SOUND_TRIM_DB)) if (!(id in generated)) mismatches++;
  console.log(`SOUND_TRIM_DB = ${JSON.stringify(generated, null, 2)};`);
  if (mismatches) throw new Error(`${mismatches} trim table mismatches; update sound-tiers.ts from the printed table`);
}
function mulberry32(seed) {
  return () => {
    let t = seed += 0x6d2b79f5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeWav() {
  const count = Math.round(2.4 * SR);
  const channels = [new Float64Array(count), new Float64Array(count)];
  let peak = 0;
  channels.forEach((channel, c) => {
    const random = mulberry32(0x7ab1e + c);
    for (let n = 0; n < count; n++) {
      const t = n / SR;
      const noise = 2 * random() - 1;
      const fade = Math.min(1, (count - 1 - n) / (0.05 * SR));
      const v = t < 0.008 ? 0 : noise * Math.exp(-6.91 * t / RT60) * fade;
      channel[n] = v;
      peak = Math.max(peak, Math.abs(v));
    }
  });
  const wav = Buffer.alloc(44 + count * 4);
  wav.write("RIFF", 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(SR, 24); wav.writeUInt32LE(SR * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34);
  wav.write("data", 36); wav.writeUInt32LE(count * 4, 40);
  const scale = 10 ** (-1 / 20) / peak;
  for (let n = 0; n < count; n++) for (let c = 0; c < 2; c++) wav.writeInt16LE(Math.round(channels[c][n] * scale * 32768), 44 + (n * 2 + c) * 2);
  return wav;
}
function readIr() {
  const wav = readFileSync(IR);
  if (wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE") throw new Error("Invalid IR WAV");
  let format, data;
  for (let at = 12; at + 8 <= wav.length;) {
    const name = wav.toString("ascii", at, at + 4);
    const size = wav.readUInt32LE(at + 4);
    if (at + 8 + size > wav.length) throw new Error("Truncated IR WAV");
    if (name === "fmt ") format = wav.subarray(at + 8, at + 8 + size);
    if (name === "data") data = wav.subarray(at + 8, at + 8 + size);
    at += 8 + size + (size % 2);
  }
  if (!format || !data || format.readUInt16LE(0) !== 1 || format.readUInt16LE(2) !== 2 || format.readUInt32LE(4) !== SR || format.readUInt16LE(14) !== 16 || data.length !== 2.4 * SR * 4) throw new Error("IR must be PCM16 stereo, 48 kHz, 2.4 s");
  const count = data.length / 4;
  const channels = [new Float64Array(count), new Float64Array(count)];
  let sum = 0;
  for (let n = 0; n < count; n++) for (let c = 0; c < 2; c++) {
    const v = data.readInt16LE((n * 2 + c) * 2) / 32768;
    channels[c][n] = v;
    sum += v * v;
  }
  let power = Math.sqrt(sum / (count * 2));
  if (!Number.isFinite(power) || power < 0.000125) power = 0.000125;
  const webAudioScale = 0.00125 * 44100 / SR / power;
  // Schroeder integration, least-squares T30 slope over -5 .. -35 dB, both channels' energy.
  const schroeder = new Float64Array(count);
  let total = 0;
  for (let n = count - 1; n >= 0; n--) { total += channels[0][n] ** 2 + channels[1][n] ** 2; schroeder[n] = total; }
  let points = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let n = 0; n < count; n++) {
    const db = 10 * Math.log10(schroeder[n] / total);
    if (db > -5 || db < -35) continue;
    const t = n / SR;
    points++; sx += t; sy += db; sxx += t * t; sxy += t * db;
  }
  const slope = (points * sxy - sx * sy) / (points * sxx - sx * sx);
  const measuredRT60 = -60 / slope;
  if (!Number.isFinite(measuredRT60) || Math.abs(measuredRT60 - RT60) > 0.15) throw new Error(`T30 outside range: ${measuredRT60}`);
  return { channels, webAudioScale, measuredRT60 };
}
function impulseTest(channels, scale) {
  const pcm = ffmpeg(["-v", "error", "-f", "lavfi", "-i", "aevalsrc='if(eq(n,0),1,0)|if(eq(n,0),1,0)':s=48000:d=2.5", "-i", IR,
    "-filter_complex", `[0:a][1:a]afir=irnorm=-1:irgain=1,volume=${scale}`, "-f", "f32le", "pipe:1"]).stdout;
  if (pcm.length !== 2.5 * SR * 8) throw new Error(`Unexpected impulse output length: ${pcm.length}`);
  const results = channels.map((h, c) => {
    let expectedEnergy = 0, actualEnergy = 0, peak = 0;
    const actual = new Float64Array(pcm.length / 8);
    for (const v of h) expectedEnergy += (scale * v) ** 2;
    for (let n = 0; n < actual.length; n++) {
      const v = pcm.readFloatLE((n * 2 + c) * 4);
      actual[n] = v; actualEnergy += v * v; peak = Math.max(peak, Math.abs(v));
    }
    const energyDeltaDb = 10 * Math.log10(actualEnergy / expectedEnergy);
    const onset = actual.findIndex((v) => Math.abs(v) > peak * 0.001);
    const expectedOnset = h.findIndex((v) => v !== 0);
    return { channel: c === 0 ? "left" : "right", energyDeltaDb, onset, expectedOnset, pass: Math.abs(energyDeltaDb) <= 0.1 && onset === expectedOnset && onset === 384 };
  });
  console.log(JSON.stringify({ impulse: results }));
  if (results.some((r) => !r.pass)) throw new Error("afir impulse test failed");
  return results;
}
function ir() {
  if (check) {
    const meta = JSON.parse(readFileSync(IR_JSON, "utf8"));
    const measured = readIr();
    const scaleRelativeError = Math.abs(measured.webAudioScale / meta.webAudioScale - 1);
    const rt60Delta = Math.abs(measured.measuredRT60 - meta.measuredRT60);
    console.log(JSON.stringify({ mode: "check", webAudioScale: measured.webAudioScale, measuredRT60: measured.measuredRT60, scaleRelativeError, rt60Delta }));
    if (!(scaleRelativeError <= 1e-6) || !(rt60Delta <= 0.01)) throw new Error("IR metadata differs from WAV");
    impulseTest(measured.channels, meta.webAudioScale);
    return;
  }
  writable([IR, IR_JSON]);
  mkdirSync(dirname(IR), { recursive: true });
  writeFileSync(IR, makeWav(), { flag: force ? "w" : "wx" });
  const measured = readIr();
  const impulse = impulseTest(measured.channels, measured.webAudioScale);
  const meta = {
    algorithm: "Independent mulberry32 white noise [-1,1), exp(-6.91*t/RT60), first 8 ms zero, final 50 ms linear fade, peak -1 dBFS, round to signed PCM16",
    seeds: [0x7ab1e, 0x7ab1f], sampleRate: SR, channels: 2, duration: 2.4, bits: 16,
    RT60, preDelay: 0.008, fadeOut: 0.05, peakDbFS: -1,
    webAudioScale: measured.webAudioScale, measuredRT60: measured.measuredRT60,
    rt60Method: "Schroeder integrated energy, stereo sum, T30 least-squares -5 to -35 dB, extrapolated to -60 dB",
    normalization: "0.00125 * 44100 / 48000 / max(0.000125, RMS of all stored PCM16 samples / 32768)",
    impulse,
    purpose: "IR is a processor, not a replacement sound; owner listening approval pending. Replace with a recorded CC0 IR when available.",
  };
  writeFileSync(IR_JSON, JSON.stringify(meta, null, 2) + "\n", { flag: force ? "w" : "wx" });
  console.log(JSON.stringify({ mode: "created", webAudioScale: measured.webAudioScale, measuredRT60: measured.measuredRT60 }));
}

try {
  if (check && command !== "ir") throw new Error("--check is only for ir");
  if (command === "measure") {
    if (!files.length) throw new Error("measure requires files");
    const measured = files.map((f) => measure(audioPath(f)));
    measured.forEach((m) => console.log(json(m)));
    const audit = JSON.parse(readFileSync(join(AUDIT, "measurements.json"), "utf8"));
    for (const m of measured) {
      const rel = relative(AUDIO, m.file);
      const old = audit.find((r) => `${r.id}/${r.file}` === rel);
      if (old?.id === "release-k7" && (Math.abs(m.mMax - old.momentaryMaxLUFS) > 0.1000001 || Math.abs(m.tp - old.truePeakDBTP) > 0.1000001)) throw new Error(`Audit reproduction differs by > 0.1: ${rel}`);
    }
    for (const m of measured) if (m.file === join(AUDIO, "release-k7/03a.ogg")) gates(measure(join(AUDIO, "release-k7/03.ogg")), m);
  } else if (command === "backlog") backlog();
  else if (command === "attack") attack(files);
  else if (command === "trims") trims();
  else if (command === "ir") ir();
  else throw new Error("Usage: lab-sound-tiers.mjs measure <file…> | trims | attack release-k7/03.ogg [--force] | ir [--check|--force]");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
