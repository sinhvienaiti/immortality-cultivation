/** What a letter does when it is typed: the kit's effect styles, drawn on one canvas behind the line, and a short pop of the letter itself. */
import { DEFAULT_PALETTE, FxCanvas, mixHex } from "../../kit/feedback/typing-fx/draw";
import { comboParticles, comboSize, INTENSITY, levelFor, PRIORITY, wordPriority, type IntensityLevel } from "../../kit/feedback/typing-fx/intensity";
import { ParticlePool } from "../../kit/feedback/typing-fx/pool";
import type { TypingFxIntensity, TypingFxStyle } from "../../kit/feedback/typing-fx/settings";
import { STYLES, type SpawnCtx, type StyleRecipe } from "../../kit/feedback/typing-fx/styles";
import type { EngineEvent } from "../sim/engine";
import { el } from "./dom";
import type { LineView } from "./line";

const MAX_LETTERS = 64;
interface Beat { readonly at: number; readonly owner: number; readonly x: number; readonly y: number; readonly glyph: number; readonly chain: number; phase: number }

export class LetterEffects {
  readonly canvas = el("canvas", "sa-fx");
  private readonly fx = new FxCanvas(this.canvas);
  private readonly pool = new ParticlePool(INTENSITY.ultra.cap);
  private recipe: StyleRecipe = STYLES.rune;
  private level: IntensityLevel = INTENSITY.normal;
  private still = false;
  private beats: Beat[] = [];
  private serial = 0;
  private frame = 0;
  /** Canvas px around the line, its font size, the word whose letters a trace follows. */
  private bleed = 0;
  private size = 32;
  private font = "";
  private traced = -1;
  private set = 0;
  private readonly offsets = new Float32Array(MAX_LETTERS);

  constructor(private readonly line: LineView) { this.canvas.setAttribute("aria-hidden", "true"); }

  choose(style: TypingFxStyle, strength: TypingFxIntensity, still: boolean): void {
    this.recipe = STYLES[style];
    this.still = still;
    this.level = levelFor(strength, still);
    this.pool.cap = this.level.cap;
    if (this.pool.cap === 0) this.clear();
  }

  /** After a layout or another look: where the line is, how big, and the colours in use (read from the page's own styles). */
  fit(): void {
    this.clear();
    const { root } = this.line;
    const style = getComputedStyle(root);
    this.size = parseFloat(style.fontSize);
    this.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
    this.bleed = Math.round(this.size);
    this.canvas.style.left = root.offsetLeft - this.bleed + "px";
    this.canvas.style.top = root.offsetTop - this.bleed + "px";
    this.fx.resize(root.offsetWidth + 2 * this.bleed, root.offsetHeight + 2 * this.bleed, devicePixelRatio);
    const color = (name: string, spare: string) => { const value = style.getPropertyValue(name).trim(); return /^#[0-9a-f]{6}$/i.test(value) ? value : spare; };
    const accent = color("--typed", DEFAULT_PALETTE.accent);
    this.fx.setPalette({ ...DEFAULT_PALETTE, accent, hot: mixHex(accent, color("--ground", "#ffffff"), 0.35), ink: color("--ink", DEFAULT_PALETTE.ink), warn: color("--wrong", DEFAULT_PALETTE.warn), gold: color("--gold", DEFAULT_PALETTE.gold) });
  }

  clear(): void {
    this.pool.clear();
    this.beats = [];
    this.traced = -1;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.fx.draw(this.pool, 0, this.still);
  }

  /** The rows moved up by `px`, or a tape to the left by `side`: what is in the air goes with them. */
  lift(px: number, side = 0): void {
    for (let i = 0; i < this.pool.count; i += 1) { this.pool.y[i]! -= px; this.pool.x[i]! -= side; }
    this.beats = this.beats.map((beat) => ({ ...beat, y: beat.y - px, x: beat.x - side }));
    this.traced = -1;
  }

  on(event: EngineEvent, chain: number): void {
    if (!this.level.fx) return;
    const now = performance.now();
    if (event.type === "key") this.key(event.word, event.pos, event.ok, chain, now);
    else if (event.type === "word" && event.correct) this.word(event.word, event.clean, chain, now);
    if (this.frame === 0 && (this.pool.count > 0 || this.beats.length > 0)) this.frame = requestAnimationFrame((t) => this.step(t));
  }

  private key(word: number, pos: number, ok: boolean, chain: number, now: number): void {
    const at = this.line.spot(word, pos);
    if (at === null) return;
    const { motion } = this.level;
    if (motion > 0) at.node.animate(ok
      ? [{ transform: `translateY(${-0.07 * motion}em) scale(${1 + 0.14 * motion})` }, { transform: "none" }]
      : [{ transform: `translateX(${-0.07 * motion}em)` }, { transform: `translateX(${0.07 * motion}em)` }, { transform: "none" }], { duration: ok ? 150 : 130, easing: "cubic-bezier(.2,.9,.3,1)" });
    if (this.pool.cap === 0) return;
    this.trace(word);
    this.serial += 1;
    const beat: Beat = { at: now, owner: this.serial, x: at.x + this.bleed, y: at.y + this.bleed, glyph: this.set * MAX_LETTERS + Math.min(MAX_LETTERS - 1, pos), chain, phase: 0 };
    if (ok) { this.beats.push(beat); this.phases(beat, now); }
    else this.recipe.spawnWrong(this.context(beat, now));
  }

  private word(word: number, clean: boolean, chain: number, now: number): void {
    const xs = this.line.centres(word);
    if (this.pool.cap === 0 || xs === null) return;
    const left = xs.x[0]!;
    const right = xs.x[xs.x.length - 1]!;
    const cx = (left + right) / 2;
    const len = Math.min(MAX_LETTERS, xs.x.length);
    for (let i = 0; i < len; i += 1) this.offsets[i] = xs.x[i]! - cx;
    const prio = wordPriority(clean, chain);
    this.serial += 1;
    this.recipe.spawnRelease({ pool: this.pool, owner: this.serial, prio, gold: prio >= PRIORITY.milestone, cx: cx + this.bleed, cy: xs.y + this.bleed, rowW: right - left + this.size * 0.6, h: this.size, len, sx: this.offsets, now, mult: this.level.particles, still: this.still, random: Math.random });
  }

  /** Gives the canvas the letters of `word`, for styles that draw along them. */
  private trace(word: number): void {
    if (this.traced === word) return;
    const at = this.line.centres(word);
    if (at === null) return;
    this.traced = word;
    this.set ^= 1;
    this.fx.setGlyphs(this.set, at.text, Float32Array.from(at.x, (x) => x + this.bleed), at.y + this.bleed + 0.35 * this.size, this.font);
  }

  private context(beat: Beat, now: number): SpawnCtx {
    return { pool: this.pool, owner: beat.owner, prio: PRIORITY.key, x: beat.x, y: beat.y, h: this.size, glyph: beat.glyph, now, mult: this.level.particles * comboParticles(beat.chain), size: comboSize(beat.chain), still: this.still, random: Math.random, light: () => {}, key: 0, tier: 0 };
  }

  private phases(beat: Beat, now: number): void {
    const { phases } = this.recipe;
    while (beat.phase < phases.length && now - beat.at >= phases[beat.phase]!) {
      this.recipe.spawnKey(beat.phase, this.context(beat, beat.at + phases[beat.phase]!));
      beat.phase += 1;
    }
  }

  private step(now: number): void {
    for (const beat of this.beats) this.phases(beat, now);
    this.beats = this.beats.filter((beat) => beat.phase < this.recipe.phases.length);
    this.pool.expire(now);
    this.fx.draw(this.pool, now, this.still);
    this.frame = this.pool.count > 0 || this.beats.length > 0 ? requestAnimationFrame((t) => this.step(t)) : 0;
  }
}
