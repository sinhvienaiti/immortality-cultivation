/**
 * Living text: how the letters still to type move while they wait (setting `livingText`).
 * Pure motion first: presentation time in (ms), pose out (em, degrees), the caller's object is reused.
 * `LivingWord` keeps one word's state and settles calm styles in 80 ms. Lively styles change roles immediately.
 * Source: .agents/skills/game-living-text/scripts/living-text.mjs (breath, float, rnd; adapted).
 */
import type { Soul } from "../content/data/word-souls";
import { animate, attenuate, isLively } from "./lively";
import { LivelyInk, type InkFace } from "./lively-ink";
import { LIVING_TEXT_CHOICES, type LivelyKind, type LivingTextSetting, type TypingFxSetting } from "../app/storage";
import { createMotion, pose, type WordMotion } from "./living-words";
import { soulOf } from "./word-soul";

export const LIVING_TEXT_NAMES: Record<LivingTextSetting, string> = {
  still: "Still", drift: "Drift", breath: "Breath", wind: "Wind", heartbeat: "Heartbeat", ripple: "Ripple", ember: "Ember", spirit: "Word spirit",
  hop: "Hop", jelly: "Jelly", dragon: "Dragon", swing: "Swing", spin: "Spin",
  blaze: "Blaze", water: "Ripple water", shock: "Shock", cleave: "Cleave",
};
/** The names Settings offers, in its order. */
export const LIVING_TEXT_OPTIONS = Object.fromEntries(LIVING_TEXT_CHOICES.map(id => [id, LIVING_TEXT_NAMES[id]])) as Record<typeof LIVING_TEXT_CHOICES[number], string>;
export const LIVING = { settleMs: 80, driftEm: .12, nextEm: .03, waitingEm: .16, typing: .5, stepEm: .05, frameMs: 1000 / 60, letters: 8 } as const;

export interface TextPose { x: number; y: number; rot: number; scale: number; light: number; sx: number; sy: number; skew: number; lit: number; dark: number }
export const restPose = (): TextPose => ({ x: 0, y: 0, rot: 0, scale: 1, light: 1, sx: 1, sy: 1, skew: 0, lit: 0, dark: 0 });

const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
/** Stable 0–1 noise for a seed and a channel. */
function rnd(seed: number, k: number): number {
  let n = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(k + 1, 0xc2b2ae35);
  n = Math.imul(n ^ (n >>> 13), 0x27d4eb2f);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}
function rest(out: TextPose): TextPose { out.x = out.y = out.rot = out.skew = out.lit = out.dark = 0; out.scale = out.light = out.sx = out.sy = 1; return out; }

/** The whole word, video 1: 4.5–5 s, slower down than up, a faint sideways wander. Its letters keep their places. */
export function drift(ms: number, seed: number, out: TextPose): TextPose {
  rest(out);
  const p = (ms / (4500 + 500 * rnd(seed, 2)) + rnd(seed, 3)) % 1;
  const k = p < .58 ? p / 1.16 : .5 + (p - .58) / .84;
  out.y = -Math.cos(k * TAU) * .115;
  out.x = Math.sin((ms / 10_700 + rnd(seed, 4)) * TAU) * .03;
  return out;
}

const ease = (p: number) => .5 - .5 * Math.cos(Math.PI * p);
const beatAge = (ms: number, seed: number) => (ms + rnd(seed, 6) * 1320) % 1320;
// A full crest at 28 px and a short compression on release. Each beat still lasts 90 + 220 ms.
function thud(age: number, peak: number): number {
  if (age < 0 || age >= 310) return 0;
  if (age < 90) return peak * ease(age / 90);
  const dip = peak * .35;
  if (age < 245) return peak - (peak + dip) * ease((age - 90) / 155);
  return -dip * (1 - ease((age - 245) / 65));
}

/** Bound displacement radially, including any motion inherited from the word. */
function constrain(p: TextPose, radius: number, bx = 0, by = 0): void {
  const x = p.x + bx, y = p.y + by, d2 = x * x + y * y;
  if (d2 <= radius * radius) return;
  const k = radius / Math.sqrt(d2);
  p.x = x * k - bx;
  p.y = y * k - by;
}

/** Only waiting letters perform. The next letter keeps its size even at a beat's crest. */
export function living(kind: Exclude<LivingTextSetting, "spirit">, ms: number, i: number, n: number, seed: number, next: boolean, out: TextPose, urgent = false): TextPose {
  rest(out);
  if (next) return out;
  if (isLively(kind)) {
    animate(kind, ms / 1000, i, n, out);
    return out;
  }
  if (kind === "breath") {
    const p = (ms / (1900 + 300 * rnd(seed, 6)) - i * .13) * TAU;
    out.y = Math.sin(p) * .08;
    out.rot = Math.cos(p) * 2;
    out.scale = 1 + Math.sin(p + .8) * .02;
  } else if (kind === "wind") {
    // Eight letters take 610 + 7 × 70 = 1100 ms to clear the gust.
    const t = (ms + rnd(seed, 6) * 2600 + 2600 - i * 70) % 2600;
    const gust = t < 220 ? ease(t / 220) : t < 480 ? 1 - 4 / 3 * ease((t - 220) / 260)
      : t < 610 ? (ease((t - 480) / 130) - 1) / 3 : 0;
    const sway = t < 610 ? 0 : 1.5 * Math.sin(TAU * (t - 610) / 1990);
    const tilt = 9 * gust + sway;
    out.rot = tilt;
    // Translate the centre around the baseline. placeHit still sees a centred CSS origin.
    const r = tilt * Math.PI / 180;
    out.x = .10 * gust + .36 * Math.sin(r);
    out.y = -.05 * Math.max(0, gust) + .36 * (1 - Math.cos(r));
  } else if (kind === "heartbeat") {
    const t = beatAge(ms, seed);
    out.scale = 1 + thud(t, urgent ? .17 : .13) + thud(t - 260, urgent ? .09 : .07);
  } else if (kind === "ripple") {
    // Continuous crests, spaced by a fraction of a word and never more than 1.1 s apart.
    const phase = ms / 1100 + rnd(seed, 6) - i / Math.max(5, n);
    out.y = -.12 * ease(2 * phase);
  } else if (kind === "ember") {
    out.y = Math.sin((ms / 1600 + rnd(seed, 13) - i * .085) * TAU) * .07;
  }
  constrain(out, LIVING.waitingEm);
  return out;
}

/** Shared by the words of one seat's bar: who is being typed and when the last key fell. */
export interface LivingBar { start: number; seed: number; key: number; typing: string }
export const createLivingBar = (): LivingBar => ({ start: 0, seed: 0, key: -Infinity, typing: "" });

export interface LivingFrame {
  kind: LivingTextSetting; effects: TypingFxSetting; reduced: boolean; urgent?: boolean;
  /** This cell's key on the bar, the word, how much of it is typed, and whether it waits for keys at all. */
  key: string; text: string; typed: number; active: boolean;
  /** Pausing hint clock (phase of the motion) and the presentation clock (settling). */
  clock: number; now: number;
  /** Optional synchronized playback (development lab). Otherwise stagger by word and cell. */
  phaseMs?: number;
}

/** One word's letters. `letters[i]` and `block` are drawn as they are; everything is allocated once. */
export class LivingWord {
  readonly letters: readonly TextPose[] = Array.from({ length: LIVING.letters }, restPose);
  readonly block = restPose();
  private readonly from: readonly TextPose[] = Array.from({ length: LIVING.letters }, restPose);
  private readonly blockFrom = restPose();
  private readonly raw = restPose();
  private readonly float = restPose();
  private ink?: LivelyInk;
  private readonly transforms: string[] = [];
  private lively?: LivelyKind;
  private phase = 0;
  private cellKey = "";
  private livelyMs = 0;
  private gain = 1;
  private inkNode?: HTMLElement;
  private beatScale = NaN;
  private beatAlpha = NaN;
  private emberPos = NaN;
  private readonly settleAt = new Float64Array(LIVING.letters).fill(-Infinity);
  /** 0 not alive, 1 waiting, 2 next, 3 typed. */
  private readonly roles = new Uint8Array(LIVING.letters);
  private blockAt = -Infinity;
  private blockOn = false;
  private kind: LivingTextSetting = "still";
  private effects: TypingFxSetting = "full";
  private typing = false;
  private urgent = false;
  private previous = NaN;
  private text = "";
  private active = false;
  private seed = 0;
  private soul: Soul = "calm";
  readonly motion: WordMotion;

  constructor(slot = 0) { this.motion = createMotion(slot); }

  wrong(clock: number): void { this.motion.wrongAt = clock; }
  /** Free room beside letter i's ink, em (measured by the caller when the face or the letter changes). */
  room(i: number, em: number): void { if (i < LIVING.letters) this.motion.clearance[i] = em; }

  /** True when the letters now belong to another word. */
  private follow(f: LivingFrame, bar: LivingBar): boolean {
    const m = this.motion, changed = this.text !== f.text;
    if (changed || f.active && !this.active) {
      this.text = f.text;
      let hash = 2166136261;
      for (let i = 0; i < f.text.length; i += 1) hash = Math.imul(hash ^ f.text.charCodeAt(i), 16777619);
      this.seed = hash >>> 0;
      this.soul = soulOf(f.text);
      m.born = f.clock; m.typed = 0; m.wrongAt = -Infinity; m.keys.fill(-Infinity);
    }
    if (changed || this.cellKey !== f.key) {
      this.cellKey = f.key;
      let hash = this.seed;
      for (let i = 0; i < f.key.length; i++) hash = Math.imul(hash ^ f.key.charCodeAt(i), 16777619);
      this.phase = 1350 * rnd(hash, m.slot);
    }
    this.active = f.active;
    for (let i = m.typed; i < f.typed && i < LIVING.letters; i += 1) m.keys[i] = f.clock;
    for (let i = f.typed; i < m.typed && i < LIVING.letters; i += 1) m.keys[i] = -Infinity;
    if (f.typed !== m.typed) m.wrongAt = -Infinity;
    m.typed = f.typed;
    m.barStart = bar.start; m.barSeed = bar.seed; m.barKey = bar.key;
    const other = bar.typing !== "" && bar.typing !== f.key;
    if (other !== m.otherActive) { m.otherActive = other; m.otherAt = f.clock; }
    return changed;
  }

  sample(f: LivingFrame, bar: LivingBar): void {
    const changed = this.follow(f, bar);
    // A change happened somewhere since the last drawn frame: settle from there, so its first frame already moves.
    const last = Number.isNaN(this.previous) ? -Infinity : this.previous;
    const step = LIVING.stepEm * clamp((f.now - this.previous) / LIVING.frameMs || 0, 0, 15);
    this.previous = f.now;
    const alive = f.active && !f.reduced && f.effects !== "off" && f.kind !== "still";
    const calm = f.effects === "soft" ? .5 : 1;
    const typing = f.typed > 0, urgent = alive && !!f.urgent;
    const kind = urgent ? "heartbeat" : f.kind;
    const turned = changed || f.kind !== this.kind || f.effects !== this.effects || typing !== this.typing || urgent !== this.urgent;
    this.typing = typing; this.urgent = urgent;
    this.kind = f.kind; this.effects = f.effects;
    const n = Math.min(f.text.length, LIVING.letters);

    const previousLively = this.lively;
    this.lively = alive && isLively(kind) ? kind : undefined;
    if (this.lively) {
      this.livelyMs = f.clock + (f.phaseMs ?? this.phase);
      this.gain = calm * (typing || this.motion.otherActive ? LIVING.typing : 1);
      rest(this.block);
      for (let i = 0; i < LIVING.letters; i++) {
        const letter = this.letters[i]!;
        if (i <= f.typed || i >= n) rest(letter);
        else {
          living(this.lively, this.livelyMs, i, n, this.seed, false, letter);
          attenuate(letter, this.gain);
        }
      }
      return;
    }
    if (previousLively) {
      // Never interpolate a flipped or airborne glyph into a calm pose or a ward.
      for (const letter of this.letters) rest(letter);
      this.blockOn = false;
      this.roles.fill(0);
    }

    // The wrapper carries only the drift the lead can afford. Waiting letters take the rest.
    const floating = alive && kind === "drift" && !typing;
    if (floating) drift(f.clock, this.seed, this.float); else rest(this.float);
    if (floating !== this.blockOn || turned) { this.blockOn = floating; this.blockAt = last; copy(this.block, this.blockFrom); }
    const bx = this.block.x, by = this.block.y;
    settle(this.block, this.blockFrom, this.float, calm * .25, f.now - this.blockAt, step);
    // A letter rides on its word: both together stay under one step.
    const left = Math.max(0, step - Math.sqrt((this.block.x - bx) ** 2 + (this.block.y - by) ** 2));

    for (let i = 0; i < LIVING.letters; i += 1) {
      const role = !alive || i >= n ? 0 : i < f.typed ? 3 : i === f.typed ? 2 : 1;
      if (role === 0 || role === 3) rest(this.raw);
      else if (kind === "drift") {
        rest(this.raw);
        if (role === 1) { this.raw.x = this.float.x * .75; this.raw.y = this.float.y * .75; }
      } else if (kind === "spirit") {
        const p = pose(this.soul, f.text, i, this.motion, f.clock, this.seed);
        this.raw.x = p.x; this.raw.y = p.y; this.raw.rot = p.rotation; this.raw.scale = p.scale; this.raw.light = p.brightness;
      } else living(kind, f.clock, i, n, this.seed, role === 2, this.raw, urgent);
      if (role !== this.roles[i] || turned) { this.roles[i] = role; this.settleAt[i] = last; copy(this.letters[i]!, this.from[i]!); }
      const gain = typing && role === 1 ? LIVING.typing : 1;
      const letter = this.letters[i]!;
      const prevX = letter.x + bx, prevY = letter.y + by;
      settle(letter, this.from[i]!, this.raw, calm * gain, f.now - this.settleAt[i]!, left);
      // Reserve one step per keystroke so even a crest can become the next letter immediately.
      if (i >= f.typed) {
        const radius = Math.min(LIVING.waitingEm, LIVING.nextEm + (i - f.typed) * LIVING.stepEm);
        if (prevX * prevX + prevY * prevY > radius * radius + 1e-12) {
          // Approach radially on the handoff frame. A tangential move would exceed the step.
          letter.x = prevX - this.block.x;
          letter.y = prevY - this.block.y;
        }
        constrain(letter, radius, this.block.x, this.block.y);
        if (i === f.typed) {
          letter.rot = clamp(letter.rot, -.5, .5);
          letter.scale = 1;
        }
      }
    }
  }

  /** CSSOM normalizes transforms on read, e.g. dropping a zero translateY. Compare our own values. */
  paintTransform(node: HTMLElement, i: number, value: string): void {
    if (this.transforms[i] === value) return;
    this.transforms[i] = value;
    node.style.setProperty("transform", value);
  }

  /** Drive both pseudo-elements from the paused word clock, including in Settings. */
  paintInk(word: HTMLElement, f: LivingFrame, face?: InkFace): void {
    if (this.lively && face) {
      this.ink ??= new LivelyInk(word.ownerDocument, LIVING.letters);
      this.ink.draw(word, f.text, f.typed, face, this.lively, this.livelyMs / 1000, this.gain, this.letters);
    } else this.ink?.clear();
    const on = f.active && !f.reduced && f.effects !== "off" && f.kind !== "still";
    const beat = on && (this.urgent || f.kind === "heartbeat");
    const ember = on && !beat && f.kind === "ember";
    if (word !== this.inkNode) {
      this.inkNode = word;
      this.transforms.length = 0;
      this.beatScale = this.beatAlpha = this.emberPos = NaN;
    }
    if (!beat && !Number.isNaN(this.beatScale)) {
      word.style.removeProperty("--beat-scale");
      word.style.removeProperty("--beat-alpha");
      this.beatScale = this.beatAlpha = NaN;
    }
    if (!ember && !Number.isNaN(this.emberPos)) {
      word.style.removeProperty("--ember-pos");
      this.emberPos = NaN;
    }
    word.classList.toggle("has-beat", beat);
    word.classList.toggle("has-ember", ember);
    if (beat) {
      const p = clamp(beatAge(f.clock, this.seed) / 310);
      const strength = (f.effects === "soft" ? .5 : 1) * (this.typing ? LIVING.typing : 1);
      // A 0.72 em cap expands 0.12 em on each side.
      const scale = round(1 + ease(p) * strength / 3);
      const alpha = round(.8 * strength * Math.min(1, p * 6) * (1 - p));
      if (scale !== this.beatScale) word.style.setProperty("--beat-scale", String(this.beatScale = scale));
      if (alpha !== this.beatAlpha) word.style.setProperty("--beat-alpha", String(this.beatAlpha = alpha));
    } else if (ember) {
      const phase = (f.clock / 1600 + rnd(this.seed, 13)) % 1;
      // Let the orange edge rise a short way from the baseline, then recede.
      const pos = Math.round(100 * ease(2 * phase));
      if (pos !== this.emberPos) word.style.setProperty("--ember-pos", (this.emberPos = pos) + "%");
    }
  }

}

function copy(a: Readonly<TextPose>, b: TextPose): void { b.x = a.x; b.y = a.y; b.rot = a.rot; b.scale = a.scale; b.light = a.light; }

/** Blend from the held pose to the moving target in 80 ms; the place never travels faster than `step`. */
function settle(out: TextPose, from: Readonly<TextPose>, to: Readonly<TextPose>, calm: number, age: number, step: number): void {
  const p = clamp(age / LIVING.settleMs);
  const x = from.x + (to.x * calm - from.x) * p, y = from.y + (to.y * calm - from.y) * p;
  const dx = x - out.x, dy = y - out.y, far = Math.sqrt(dx * dx + dy * dy);
  const k = far > step ? step / far : 1;
  out.x += dx * k; out.y += dy * k;
  if (k === 1) { out.x = x; out.y = y; }
  out.rot = from.rot + (to.rot * calm - from.rot) * p;
  out.scale = from.scale + (1 + (to.scale - 1) * calm - from.scale) * p;
  out.light = from.light + (1 + (to.light - 1) * calm - from.light) * p;
}

const round = (v: number): number => Math.round(v * 1e4) / 1e4;
/** "" at rest, so a still letter keeps the transform it always had. */
export function poseCss(p: Readonly<TextPose>): string {
  const x = round(p.x), y = round(p.y), rot = round(p.rot), scale = round(p.scale);
  const sx = round(p.sx), sy = round(p.sy), skew = round(p.skew);
  if (sx !== 1 || sy !== 1 || skew !== 0) {
    return "translate(" + x + "em, " + y + "em) rotate(" + rot + "deg) matrix(" + sx + ",0," + round(skew * sy) + "," + sy + ",0,0)";
  }
  if (x === 0 && y === 0 && rot === 0 && scale === 1) return "";
  return "translate(" + x + "em, " + y + "em)" + (rot === 0 ? "" : " rotate(" + rot + "deg)") + (scale === 1 ? "" : " scale(" + scale + ")");
}
export function lightCss(p: Readonly<TextPose>): string {
  const light = Math.round(p.light * 50) / 50;
  return light === 1 ? "none" : "brightness(" + light + ")";
}

const rooms = new Map<string, number>();
/** Space from a letter's ink to the nearer edge of its cell, em. Dark outlines may meet; the ink never does. */
export function inkRoom(ctx: CanvasRenderingContext2D | null, font: string, size: number, spacing: number, letter: string): number {
  const key = font + "|" + letter, known = rooms.get(key);
  if (known !== undefined) return known;
  if (!ctx) return .1;
  ctx.font = font;
  const m = ctx.measureText(letter);
  const room = Math.max(0, Math.min(-(m.actualBoundingBoxLeft ?? 0), m.width + spacing - (m.actualBoundingBoxRight ?? m.width))) / size + .02;
  if (rooms.size >= 1024) rooms.clear();
  rooms.set(key, room);
  return room;
}
