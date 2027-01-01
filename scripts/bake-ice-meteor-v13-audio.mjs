/**
 * Ice Meteor Rain v13 (owner 22/12/2026): bake the approved lab sound into game takes, and compare the two mixes.
 *   npx tsx scripts/bake-ice-meteor-v13-audio.mjs            bake public/.../sfx/ice-meteor-v13/*.ogg + SOURCES.json
 *   npx tsx scripts/bake-ice-meteor-v13-audio.mjs --wind-long  adds only wind-long-1..3 (the slower lotus rain's wind); every other take stays
 *   npx tsx scripts/bake-ice-meteor-v13-audio.mjs --compare  tmp/audio-compare.json + tmp/ice-meteor-v13-game-mix.ogg
 * No new recording and no synthesis: every sample comes from the 24 shipped ice-meteor-rain takes. The processing is the
 * lab's own code (src/view/skills/ice-meteor-rain-audio.ts, unchanged) run on the small offline Web Audio below, so
 * the reverse, filters, tanh, loops, envelopes, ducks and soft ceiling are the lab's, not a copy of them.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const SR = 48000;
// Files, not pipes: a synchronous ffmpeg on a stdin pipe can hang.
const scratch = mkdtempSync(resolve(tmpdir(), "ice-meteor-v13-")), IN = resolve(scratch, "in"), PCM = resolve(scratch, "out.f32");
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));
const ffmpeg = (input, args, options = {}) => { writeFileSync(IN, input); return spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-nostdin", "-y", "-i", IN, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28, ...options }); };
const encode = (input, args) => { const run = ffmpeg(input, args); if (run.status !== 0) throw Error(run.stderr); };

// ---- A small offline Web Audio: only the nodes the lab graph and RecordedCardAudio use, per the spec's formulas. ----
class Param {
  constructor(ctx, value) { this.ctx = ctx; this.base = value; this.events = []; }
  push(e) { let i = this.events.length; while (i > 0 && this.events[i - 1].t > e.t) i--; this.events.splice(i, 0, e); return this; }
  get value() { return this.at(this.ctx.currentTime); }
  set value(v) { if (this.events.length) this.push({ k: "set", v, t: this.ctx.currentTime }); else this.base = v; }
  setValueAtTime(v, t) { return this.push({ k: "set", v, t }); }
  linearRampToValueAtTime(v, t) { return this.push({ k: "lin", v, t }); }
  setTargetAtTime(v, t, tau) { return this.push({ k: "target", v, t, tau }); }
  cancelScheduledValues(t) { this.events = this.events.filter(e => e.t < t); return this; }
  /** Holds only a ramp or a target in progress. In a flat stretch nothing is inserted, so the next ramp starts at the previous event (spec and Chrome). */
  cancelAndHoldAtTime(t) {
    const v = this.at(t), next = this.events.find(e => e.t > t), last = this.events.findLast(e => e.t <= t);
    this.events = this.events.filter(e => e.t < t || e === last);
    if (next?.k === "lin") this.push({ k: "lin", v, t }); else if (last?.k === "target") this.push({ k: "set", v, t });
    return this;
  }
  at(t) { return this.values(Math.round(t * SR), 1, t)[0]; }
  /** Values from sample `from`; null when the parameter is one constant. */
  values(from, n, exact) {
    const out = new Float32Array(n), ev = this.events;
    let i = 0, v = this.base, t0 = 0, target = null;
    const time = j => exact ?? (from + j) / SR;
    const settle = t => target ? target.v + (target.v0 - target.v) * Math.exp(-(t - target.t) / target.tau) : v;
    for (let j = 0; j < n; j++) {
      const t = time(j);
      while (i < ev.length && ev[i].t <= t + 1e-9) {
        const e = ev[i++];
        if (e.k === "target") target = { ...e, v0: settle(e.t) }; else { v = e.v; target = null; }
        t0 = e.t;
      }
      const next = ev[i];
      out[j] = next?.k === "lin" ? (s => s + (next.v - s) * (t - t0) / Math.max(1e-9, next.t - t0))(target ? settle(t0) : v) : settle(t);
    }
    return out;
  }
  get constant() { return this.events.length === 0; }
}
const empty = () => ({ from: 0, ch: [new Float32Array(0), new Float32Array(0)] });
class Node {
  constructor(ctx) { this.ctx = ctx; this.inputs = []; }
  connect(to) { to.inputs.push(this); return to; }
  disconnect() { /* history is rendered after the run: a finished voice stays silent through its source stop */ }
  input() {
    const parts = this.inputs.map(n => n.out()).filter(s => s.ch[0].length);
    if (!parts.length) return empty();
    if (parts.length === 1) return parts[0];
    const from = Math.min(...parts.map(p => p.from)), end = Math.max(...parts.map(p => p.from + p.ch[0].length));
    const ch = [new Float32Array(end - from), new Float32Array(end - from)];
    for (const p of parts) for (let c = 0; c < 2; c++) for (let i = 0, o = p.from - from; i < p.ch[c].length; i++) ch[c][o + i] += p.ch[c][i];
    return { from, ch };
  }
  out() { return this.memo ??= this.run(this.input()); }
  run(s) { return s; }
}
class Gain extends Node {
  constructor(ctx) { super(ctx); this.gain = new Param(ctx, 1); }
  run(s) {
    const n = s.ch[0].length, g = this.gain.constant ? null : this.gain.values(s.from, n);
    return { from: s.from, ch: s.ch.map(x => x.map((v, i) => v * (g ? g[i] : this.gain.base))) };
  }
}
class Source extends Node {
  constructor(ctx) { super(ctx); this.playbackRate = new Param(ctx, 1); this.loop = false; this.buffer = null; this.end = Infinity; }
  start(when = 0, offset = 0, duration = Infinity) { this.when = Math.max(when, this.ctx.currentTime); this.offset = offset; this.duration = duration; }
  stop(when = this.ctx.currentTime) { this.end = Math.min(this.end, Math.max(when, this.ctx.currentTime)); }
  run() {
    if (this.when === undefined) return empty();
    const from = Math.ceil(this.when * SR - 1e-6), last = Math.min(this.ctx.length ?? Infinity, Math.floor(this.end * SR));
    const len = this.buffer.length, max = Math.max(0, Math.min(last - from, this.loop ? Infinity : Math.ceil(len / Math.max(.2, this.playbackRate.at(this.when)) * 1.5)));
    // Chrome reads the rate once per 128-sample block, at its start.
    const block = Math.floor(from / 128), steps = this.playbackRate.constant ? null : Array.from({ length: Math.ceil(max / 128) + 1 }, (_, q) => this.playbackRate.at((block + q) * 128 / SR));
    const ch = [new Float32Array(max), new Float32Array(max)], src = [0, 1].map(c => this.buffer.getChannelData(Math.min(c, this.buffer.numberOfChannels - 1)));
    let pos = this.offset * SR, used = 0, n = 0;
    for (; n < max; n++) {
      if (used >= this.duration * SR - 1e-6) break;
      if (pos >= len) { if (!this.loop) break; pos -= len; }
      const i = Math.floor(pos), f = pos - i, k = i + 1 < len ? i + 1 : this.loop ? 0 : -1;
      for (let c = 0; c < 2; c++) ch[c][n] = src[c][i] * (1 - f) + (k < 0 ? 0 : src[c][k]) * f;
      const r = steps ? steps[Math.floor((from + n) / 128) - block] : this.playbackRate.base; pos += r; used += r;
    }
    return { from, ch: ch.map(x => x.subarray(0, n)) };
  }
}
class Biquad extends Node {
  constructor(ctx) { super(ctx); this.type = "lowpass"; this.frequency = new Param(ctx, 350); this.Q = new Param(ctx, 1); }
  run(s) {
    const w = 2 * Math.PI * Math.min(this.frequency.base, SR / 2 * .9999) / SR, cos = Math.cos(w), a = Math.sin(w) / (2 * 10 ** (this.Q.base / 20));
    const low = this.type === "lowpass", b1 = (low ? 1 - cos : -(1 + cos)) / (1 + a), b0 = Math.abs(b1) / 2, a1 = -2 * cos / (1 + a), a2 = (1 - a) / (1 + a);
    const n = s.ch[0].length ? s.ch[0].length + SR / 10 : 0;
    return { from: s.from, ch: s.ch.map(x => {
      const y = new Float32Array(n); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < n; i++) { const v = x[i] ?? 0, o = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; }
      return y;
    }) };
  }
}
class Panner extends Node {
  constructor(ctx) { super(ctx); this.pan = new Param(ctx, 0); }
  run(s) {
    const p = this.pan.base, x = (p <= 0 ? p + 1 : p) * Math.PI / 2, l = Math.cos(x), r = Math.sin(x), [L, R] = s.ch;
    return { from: s.from, ch: p <= 0 ? [L.map((v, i) => v + R[i] * l), R.map(v => v * r)] : [L.map(v => v * l), R.map((v, i) => v + L[i] * r)] };
  }
}
class Delay extends Node {
  constructor(ctx) { super(ctx); this.delayTime = new Param(ctx, 0); }
  run(s) { return { from: s.from + Math.round(this.delayTime.base * SR), ch: s.ch }; }
}
/** Chrome's 4x oversampled shaper answers 192 samples late (measured against its own renders of this graph). */
const LATENCY = 192, OS = 4, TAPS = 96, KERNEL = Float64Array.from({ length: TAPS + 1 }, (_, i) => {
  const x = (i - TAPS / 2) / OS, w = .42 - .5 * Math.cos(2 * Math.PI * i / TAPS) + .08 * Math.cos(4 * Math.PI * i / TAPS);
  return (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * w;
});
class Shaper extends Node {
  constructor(ctx) { super(ctx); this.curve = null; this.oversample = "none"; }
  run(s) {
    const curve = this.curve; if (!curve) return s;
    const last = curve.length - 1, map = v => { const p = Math.max(0, Math.min(last, (v + 1) / 2 * last)), i = Math.min(last - 1, Math.floor(p)); return curve[i] + (curve[i + 1] - curve[i]) * (p - i); };
    if (this.oversample === "none") return { from: s.from, ch: s.ch.map(x => x.map(map)) };
    const H = TAPS / 2;
    return { from: s.from + LATENCY, ch: s.ch.map(x => {
      const n = x.length, up = new Float32Array(n * OS), y = new Float32Array(n);
      for (let i = 0; i < up.length; i++) {
        let v = 0; for (let j = Math.ceil((i - H) / OS), end = Math.min(n - 1, Math.floor((i + H) / OS)); j <= end; j++) if (j >= 0) v += x[j] * KERNEL[i - j * OS + H];
        up[i] = map(v);
      }
      for (let i = 0; i < n; i++) { let v = 0; for (let k = -H; k <= H; k++) v += (up[i * OS + k] ?? 0) * KERNEL[k + H]; y[i] = v / OS; }
      return y;
    }) };
  }
}
function fft(re, im, inverse) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len / 2, a = (inverse ? 2 : -2) * Math.PI / len, cos = Float64Array.from({ length: h }, (_, k) => Math.cos(a * k)), sin = Float64Array.from({ length: h }, (_, k) => Math.sin(a * k));
    for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) {
      const p = i + k, q = p + h, x = re[q] * cos[k] - im[q] * sin[k], y = re[q] * sin[k] + im[q] * cos[k];
      re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y;
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
class Convolver extends Node {
  constructor(ctx) { super(ctx); this.buffer = null; }
  run(s) {
    if (!s.ch[0].length || !this.buffer) return empty();
    const ir = [0, 1].map(c => this.buffer.getChannelData(c)), n = s.ch[0].length + ir[0].length - 1, size = 2 ** Math.ceil(Math.log2(n));
    // The spec's equal-power normalization.
    let power = 0; for (const x of ir) for (const v of x) power += v * v;
    const scale = 1 / Math.max(Math.sqrt(power / (2 * ir[0].length)), .000125) * .00125 * 44100 / this.buffer.sampleRate;
    return { from: s.from, ch: s.ch.map((x, c) => {
      const a = new Float64Array(size), ai = new Float64Array(size), b = new Float64Array(size), bi = new Float64Array(size);
      a.set(x); b.set(ir[c]); fft(a, ai); fft(b, bi);
      for (let i = 0; i < size; i++) { const r = a[i] * b[i] - ai[i] * bi[i]; ai[i] = a[i] * bi[i] + ai[i] * b[i]; a[i] = r; }
      fft(a, ai, true); return Float32Array.from({ length: n }, (_, i) => a[i] * scale);
    }) };
  }
}
class Buffer2 {
  constructor(ch, sampleRate = SR) { this.ch = ch; this.sampleRate = sampleRate; this.length = ch[0].length; this.numberOfChannels = ch.length; this.duration = this.length / sampleRate; }
  getChannelData(c) { return this.ch[c]; }
  copyToChannel(x, c) { this.ch[c].set(x); }
}
const decoded = new Map();
export class OfflineContext {
  constructor(channels, length) { this.length = length; this.sampleRate = SR; this.currentTime = 0; this.state = "running"; this.destination = new Node(this); }
  createGain() { return new Gain(this); } createBufferSource() { return new Source(this); } createBiquadFilter() { return new Biquad(this); }
  createConvolver() { return new Convolver(this); } createDelay() { return new Delay(this); } createWaveShaper() { return new Shaper(this); }
  createStereoPanner() { return new Panner(this); } createBuffer(c, n, sr) { return new Buffer2(Array.from({ length: c }, () => new Float32Array(n)), sr); }
  async decodeAudioData(bytes) {
    const key = createHash("sha1").update(new Uint8Array(bytes)).digest("hex");
    if (!decoded.has(key)) {
      encode(new Uint8Array(bytes), ["-f", "f32le", "-ac", "2", "-ar", String(SR), PCM]);
      const raw = readFileSync(PCM);
      const all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
      decoded.set(key, new Buffer2([0, 1].map(c => Float32Array.from({ length: all.length / 2 }, (_, i) => all[i * 2 + c]))));
    }
    return decoded.get(key);
  }
  async resume() {} async close() {}
  async startRendering() {
    const s = this.destination.out(), out = [0, 1].map(() => new Float32Array(this.length));
    for (let c = 0; c < 2; c++) for (let i = 0; i < s.ch[c].length; i++) if (s.from + i >= 0 && s.from + i < this.length) out[c][s.from + i] = s.ch[c][i];
    return new Buffer2(out);
  }
}
globalThis.OfflineAudioContext = OfflineContext;
globalThis.fetch = async url => { const b = await readFile(resolve(root, "public" + url)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };

const { IceMeteorRainAudio, ICE_AUDIO_LAYERS } = await import("../src/view/skills/ice-meteor-rain-audio.ts");
const OUT = "public/assets/immortality-cultivation/audio/sfx/ice-meteor-v13/", COMPONENT = "/assets/immortality-cultivation/audio/sfx/components/ice-meteor-rain/";
const FROM = { releaseBody: "body", releaseLow: "low", swell: "tail", wind: "gather", travelWind: "body" };
const random = seed => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const wavOf = async (audio, seconds, roles) => Buffer.from(await audio.render(seconds, roles), "base64");

/** v13's contact clock after the cast (s): 40 rain contacts, then the finish. The rain table is the lab's, frozen in the content data. */
export async function labStrikes() {
  let rows;
  for (const file of ["src/content/data/frost-lance.ts", "src/lab/ice-meteor-v13.ts"]) {
    const text = await readFile(resolve(root, file), "utf8").catch(() => "");
    rows = [...text.matchAll(/\[\s*(\d+)\s*,\s*([0-3])\s*,\s*([0-5])\s*,\s*([0-2])\s*\]/g)].map(m => m.slice(1).map(Number));
    if (rows.length === 40) break;
  }
  if (rows?.length !== 40) throw Error("v13's 40 rain rows not found");
  let extra = 6;
  const rain = rows.map(([launch, , col], i) => ({ x: Math.round((col - 2.5) * 3800), k: i % 4 === 0 && i < 20 ? i / 4 : extra++, launchTick: launch, hitTick: launch + 48 }));
  return [...rain, { x: 0, k: 5, launchTick: 420, hitTick: 494 }].sort((a, b) => a.k - b.k);
}

/** The lotus rain's contacts after the cast (s) and how much longer than v13's its rain lasts: the wind goes on for as long. */
async function lotusContacts() {
  const { LOTUS_RAIN, FROST_LANCE } = await import("../src/content/data/frost-lance.ts");
  return { hits: [...LOTUS_RAIN.rain.map(([launch]) => launch + LOTUS_RAIN.fallTicks), LOTUS_RAIN.finishTick].map(t => t / 60).sort((a, b) => a - b), hold: (LOTUS_RAIN.finishTick - FROST_LANCE.effect.finishTick) / 60 };
}

async function bake(onlyWind = false) {
  if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("Media must remain ignored");
  const strikes = await labStrikes(), hits = strikes.map(s => s.hitTick / 60).sort((a, b) => a - b);
  const dir = resolve(root, OUT);
  if (!onlyWind) { await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true }); }
  const rand = random(13), manifest = onlyWind ? JSON.parse(await readFile(resolve(dir, "SOURCES.json"), "utf8")).takes : {};
  // One value per layer in each variant, spread evenly over the lab's own random range (pitch ±1.5 semitones, onset 0–15 ms).
  const spread = n => { const a = Array.from({ length: n }, (_, i) => (i + .5) / n); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  /** `layers`: [role, strength]; `ducks`: contacts around it that move the lab's buses while it sounds. */
  const make = async (name, count, layers, { fixed = false, ducks = [], charge = false, hold = 0 } = {}) => {
    const roles = layers.map(([r]) => r), rates = roles.map(() => spread(count)), onsets = roles.map(() => spread(count)), files = [];
    const base = roles.length > 1 ? 0 : ICE_AUDIO_LAYERS[roles[0]].offset, lead = ducks.length ? 1 : 0;
    const seconds = Math.max(...layers.map(([r]) => ICE_AUDIO_LAYERS[r].offset - base + ICE_AUDIO_LAYERS[r].duration)) + hold + (roles.includes("body") || roles.includes("releaseBody") ? LATENCY / SR : 0) + .002;
    for (let v = 0; v < count; v++) {
      const audio = new IceMeteorRainAudio(); audio.record();
      const log = audio.takes(), at = charge ? 0 : lead; // record() empties the log: the takes below are the whole session
      layers.forEach(([role, strength], i) => {
        const spec = ICE_AUDIO_LAYERS[role], rate = fixed ? 1 : 2 ** ((rates[i][v] * 3 - 1.5) / 12), n = (v + i) % 3 + 1;
        log.push({ role, url: COMPONENT + (FROM[role] ?? role) + "-" + n + ".ogg", at: at + spec.offset - base, rate, rateEnd: role === "travel" ? rate * .9 : rate,
          pan: 0, gain: spec.gain * strength, send: 0, duration: spec.duration + hold, cast: 0, sourceOffset: fixed ? 0 : onsets[i][v] * .015, event: 0, priority: "routine" });
      });
      // Unselected takes only drive the lab's ducks and its charge dip; they are never heard.
      const silent = { url: COMPONENT + "head-1.ogg", rate: 1, rateEnd: 1, pan: 0, gain: 0, send: 0, duration: .035, cast: 0, priority: "routine" };
      for (const t of ducks) log.push({ ...silent, role: "head", at: at + t });
      if (charge && !roles.includes("gather")) log.push({ ...silent, role: "gather", at: 0 });
      const wav = await wavOf(audio, at + seconds + 2 * LATENCY / SR, roles), file = name + "-" + (v + 1) + ".ogg", out = resolve(dir, file);
      encode(wav, ["-af", `atrim=start_sample=${Math.round(at * SR) + 2 * LATENCY},asetpts=PTS-STARTPTS`, "-c:a", "libopus", "-b:a", "112k", "-map_metadata", "-1", out]);
      const m = meter(readFileSync(out));
      if (m.truePeakDb > -1) throw Error(`${file}: ${m.truePeakDb} dBTP`);
      files.push({ file, sha256: createHash("sha256").update(await readFile(out)).digest("hex"), bytes: (await stat(out)).size, ...m,
        sources: roles.map((r, i) => ({ role: r, from: "components/ice-meteor-rain/" + (FROM[r] ?? r) + "-" + ((v + i) % 3 + 1) + ".ogg", rate: +(fixed ? 1 : 2 ** ((rates[i][v] * 3 - 1.5) / 12)).toFixed(4) })) });
    }
    manifest[name] = { layers: layers.map(([role, strength]) => ({ role, gain: ICE_AUDIO_LAYERS[role].gain * strength })), seconds: +seconds.toFixed(3), files };
  };
  const release = [["release", 1], ["releaseBody", 1], ["releaseLow", 1]], contact = s => [["head", s], ["body", s], ["low", s]];
  if (!onlyWind) {
  await make("charge", 3, [["gather", 1], ["swell", 1]], { fixed: true, charge: true });
  await make("wind", 3, [["wind", 1]], { fixed: true, charge: true, ducks: hits });
  await make("release", 6, release);
  await make("release-rain", 6, release, { ducks: [-.02, .1] });
  await make("travel", 3, [["travel", .82], ["travelWind", 1]]);
  await make("contact", 9, contact(.9));
  await make("finish", 6, contact(1.12));
  await make("tail", 6, [["tail", .9 * .6]]);
  await make("tail-open", 3, [["tail", .9]], { ducks: [-.055] });
  await make("sweetener", 3, [["sweetener", 1]]);
  }
  const lotus = await lotusContacts();
  await make("wind-long", 3, [["wind", 1]], { fixed: true, charge: true, ducks: lotus.hits, hold: lotus.hold });
  await writeFile(resolve(dir, "SOURCES.json"), JSON.stringify({ by: "scripts/bake-ice-meteor-v13-audio.mjs", chain: "src/view/skills/ice-meteor-rain-audio.ts", rule: "existing recordings only, no synthesis", takes: manifest }, null, 1) + "\n");
  const all = Object.values(manifest).flatMap(m => m.files);
  for (const [k, m] of Object.entries(manifest)) console.log(k.padEnd(13), m.seconds, "s", m.files.map(f => f.truePeakDb + "/" + f.lufsM).join("  "));
  console.log(`${all.length} takes, ${(all.reduce((n, f) => n + f.bytes, 0) / 1e3).toFixed(0)} kB`);
}

// ---- Measures ----
function meter(input) {
  const log = ffmpeg(input, ["-af", "apad=pad_dur=3,ebur128=peak=true:framelog=verbose", "-v", "verbose", "-f", "null", "-"]).stderr;
  return { lufsM: Math.max(...[...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map(m => +m[1])), lufsI: +[...log.matchAll(/I:\s*(-?[\d.]+) LUFS/g)].at(-1)[1], truePeakDb: +[...log.matchAll(/Peak:\s*(-?[\d.]+) dBFS/g)].at(-1)[1] };
}
export const pcm = wav => { const n = (wav.length - 44) / 4; return [0, 1].map(c => Float32Array.from({ length: n }, (_, i) => wav.readInt16LE(44 + (i * 2 + c) * 2) / 32767)); };
const toWav = ch => { const n = ch[0].length, b = Buffer.alloc(44 + n * 4); b.write("RIFF"); b.writeUInt32LE(36 + n * 4, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 4, 40);
  for (let c = 0; c < 2; c++) for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, ch[c][i])) * 32767), 44 + (i * 2 + c) * 2); return b; };
const BANDS = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
/** Mean power per octave band (dBFS), mono energy sum of both channels. */
export function octaves(ch, from = 0, to = ch[0].length / SR) {
  const a = Math.round(from * SR), n = Math.round((to - from) * SR), size = 2 ** Math.ceil(Math.log2(n)), sum = BANDS.map(() => 0);
  for (const x of ch) {
    const re = new Float64Array(size), im = new Float64Array(size); for (let i = 0; i < n; i++) re[i] = x[a + i] ?? 0; fft(re, im);
    for (let i = 1; i < size / 2; i++) { const b = Math.round(Math.log2(i * SR / size / 1000)) + 5; if (b >= 0 && b < 10) sum[b] += 2 * (re[i] ** 2 + im[i] ** 2) / size / n / 2; }
  }
  return sum.map(p => 10 * Math.log10(p + 1e-12));
}
const PHASES = { charge: [0, 1.15], launch: [1.15, 1.95], rain: [1.95, 7.2], finish: [8.2333, 8.6333], aftermath: [8.6333, 11.2] };
const measure = wav => { const ch = pcm(wav); return { ...meter(wav), samplePeakDb: 20 * Math.log10(ch.reduce((m, x) => x.reduce((a, v) => Math.max(a, Math.abs(v)), m), 0)), octaveDb: octaves(ch), phaseDb: Object.fromEntries(Object.entries(PHASES).map(([k, [a, b]]) => [k, octaves(ch, a, b)])) }; };
const power = list => 10 * Math.log10(list.reduce((s, v) => s + 10 ** (v / 10), 0));
const mean = rows => { const avg = xs => xs.reduce((a, b) => a + b, 0) / xs.length, r = v => +v.toFixed(2);
  const one = key => r(avg(rows.map(x => x[key]))), col = get => BANDS.map((_, i) => r(avg(rows.map(x => get(x)[i]))));
  return { lufsI: one("lufsI"), lufsMMax: one("lufsM"), truePeakDb: one("truePeakDb"), samplePeakDb: one("samplePeakDb"), octaveDb: col(x => x.octaveDb),
    phaseRmsDb: Object.fromEntries(Object.keys(PHASES).map(k => [k, r(avg(rows.map(x => power(x.phaseDb[k]))))])), phaseOctaveDb: Object.fromEntries(Object.keys(PHASES).map(k => [k, col(x => x.phaseDb[k])])) }; };

const SECONDS = 12;
/** The lab class itself, driven as the lab drives it: 60 Hz, contacts first, then v13's audioTime(). */
export async function labMix(strikes, seed, pans) {
  const real = Math.random; Math.random = random(seed);
  const audio = new IceMeteorRainAudio(); audio.record(); audio.begin();
  const launched = strikes.filter(s => s.k !== 5).map(s => s.launchTick).sort((a, b) => a - b), lead = [0, 8, 17, 29, 39].map(i => launched[i]), cue = strikes[5].hitTick - 46;
  for (let f = 1; f <= SECONDS * 60; f++) {
    audio.advance(1 / 60);
    for (const s of strikes) if (s.hitTick === f) audio.impact(s.k, pans ? s.x / 1000 : 0);
    let i = 4; while (i > 0 && f < lead[i]) i--;
    audio.update(f < 69 ? f / 60 : f >= cue ? 1.15 + .36 * 5 + (f - cue) / 60 : 1.15 + .36 * i);
  }
  Math.random = real;
  return { wav: await wavOf(audio, SECONDS), takes: audio.takes() };
}
/** The game's own hooks, mixer and RecordedCardAudio, one frame per tick. */
export async function gameMix(strikes, seed) {
  const real = Math.random; Math.random = random(seed);
  const { createSoundHooks, RecordedCardAudio } = await import("../src/audio/hooks.ts");
  const context = new OfflineContext(2, SECONDS * SR), sink = new RecordedCardAudio(() => context, undefined, random(seed)), takes = [];
  sink.onTake = t => takes.push(t);
  sink.preload();
  while (sink.buffers.size < 40 || ![...sink.buffers.keys()].some(k => k.includes("ice-meteor-v13/wind-3"))) await new Promise(r => setTimeout(r, 20));
  await new Promise(r => setTimeout(r, 500));
  const hooks = createSoundHooks({ audio: sink });
  const live = { tick: 0, phase: "wave", seats: [{}] }, world = tick => Object.assign(live, { tick }); // one world per match
  const event = { type: "skill-fx", tick: 0, seat: 0, skill: "frost-lance", stage: "frost-charge", x: 0, z: 0, toX: 0, toZ: 0, count: 41,
    frost: { stage: "frost-charge", castId: 1, castTick: 0, centreX: 0, centreZ: 0, strikes } };
  for (let f = 0; f < SECONDS * 60; f++) {
    context.currentTime = f / 60;
    if (f === 0) hooks.onEvents([event], world(1));
    hooks.frame(world(f + 1), { now: f * 1000 / 60, alpha: 0, dt: 1 / 60, worldDt: 1 / 60, local: {} });
  }
  const stats = { ...hooks.mixer.stats };
  Math.random = real;
  const buffer = await context.startRendering();
  return { wav: toWav(buffer.ch), takes, stats };
}
async function compare() {
  const strikes = (await labStrikes()).map(s => ({ ...s, flower: 0, z: 0, radiusMm: 3100 }));
  const seeds = [1, 2, 3, 4, 5, 6], lab = [], game = []; let last, labLast;
  for (const seed of seeds) {
    labLast = await labMix(strikes, seed, true); lab.push(measure(labLast.wav));
    last = await gameMix(strikes, seed); game.push(measure(last.wav));
  }
  const L = mean(lab), G = mean(game), d = (a, b) => +(b - a).toFixed(2);
  const difference = { lufsI: d(L.lufsI, G.lufsI), lufsMMax: d(L.lufsMMax, G.lufsMMax), truePeakDb: d(L.truePeakDb, G.truePeakDb), octaveDb: L.octaveDb.map((v, i) => d(v, G.octaveDb[i])),
    phaseRmsDb: Object.fromEntries(Object.keys(PHASES).map(k => [k, d(L.phaseRmsDb[k], G.phaseRmsDb[k])])), phaseOctaveDb: Object.fromEntries(Object.keys(PHASES).map(k => [k, L.phaseOctaveDb[k].map((v, i) => d(v, G.phaseOctaveDb[k][i]))])) };
  const result = { method: "same offline Web Audio for both: the unchanged lab class against createSoundHooks + RecordedCardAudio; mean of " + seeds.length + " random seeds, one cast alone, 12 s, levels at 100 %", octaveHz: BANDS, phasesSeconds: PHASES, lab: L, game: G, difference,
    labTakes: labLast.takes.length, gameTakes: last.takes.length, gameMixer: last.stats };
  if (process.argv.includes("--reference")) {
    const file = process.argv[process.argv.indexOf("--reference") + 1];
// The capture tool lowers the approved video's sound by 2.5 dB (volume=-2.5dB); undo it to compare levels.
    const wav = resolve(scratch, "reference.wav");
    execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", file, "-vn", "-af", "volume=2.5dB", "-ac", "2", "-ar", String(SR), "-c:a", "pcm_s16le", "-bitexact", "-map_metadata", "-1", wav]);
    result.approvedVideo = { file, note: "rendered by Chrome for the owner's video, with hit-stop; +2.5 dB undoes the video's trim", ...mean([measure(readFileSync(wav))]) };
  }
  await mkdir(resolve(root, "tmp"), { recursive: true });
  await writeFile(resolve(root, "tmp/audio-compare.json"), JSON.stringify(result, null, 1).replace(/\[\s+([-\d.,\s]+?)\s+\]/g, (_, x) => "[" + x.replace(/\s+/g, " ") + "]") + "\n");
  for (const [name, wav] of [["ice-meteor-v13-game-mix", last.wav], ["ice-meteor-v13-lab-mix", labLast.wav]])
    encode(wav, ["-c:a", "libopus", "-b:a", "160k", resolve(root, "tmp/" + name + ".ogg")]);
  console.log(JSON.stringify({ lab: L, game: G, difference, chrome: result.approvedVideo, mixer: result.gameMixer }, null, 0));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await (process.argv.includes("--compare") ? compare() : bake(process.argv.includes("--wind-long")));
