import type { TypingHintClock, WordIdleHints } from "./typing-hints";
import { MotionBlend } from "./typing-hints";
import type { TypingFxSetting } from "../app/storage";

/** Painted ingredients only; UX7a can replace this table without changing the recipe. */
const base = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/typing-fx/";
export const TYPING_FX_ART = {
  halo: base + "circle_02.png", ray: base + "star_07.png",
  error: base + "circle_05.png", mark: base + "trace_06.png",
  cursor: base + "circle_02.png", glint: base + "glint.png",
} as const;
export const TYPING_FX = { halos: 2, rays: 12, echoes: 4, haloMs: 140, replaceMs: 40, rayMs: 180, errorMs: 190, reducedMs: 180, echoMs: 260 } as const;
const clamp = (p: number): number => Math.max(0, Math.min(1, p));
interface Particle { index: number; opacity: number; size: number; scale: number; x: number; y: number; turn: number; text: string }
interface Halo { index: number; at: number; fadeAt: number; fadeAlpha: number; pendingIndex: number; pendingAt: number }
interface Ray { index: number; at: number; size: number; angle: number }
interface Echo { index: number; at: number; text: string }
const haloAlpha = (age: number): number => age < 0 ? 0 : .38 * (age < 28 ? age / 28 : 1 - clamp((age - 28) / (TYPING_FX.haloMs - 28)));

/** Fixed records are independent of glyph DOM and never affect input or scoring. */
export class TypingFxSprites {
  readonly halos: Halo[] = Array.from({ length: TYPING_FX.halos }, () => ({ index: -1, at: -Infinity, fadeAt: Infinity, fadeAlpha: 0, pendingIndex: -1, pendingAt: Infinity }));
  readonly rays: Ray[] = Array.from({ length: TYPING_FX.rays }, () => ({ index: -1, at: -Infinity, size: 14, angle: 0 }));
  readonly echoes: Echo[] = Array.from({ length: TYPING_FX.echoes }, () => ({ index: -1, at: -Infinity, text: "" }));
  private errorIndex = -1;
  private errorAt = -Infinity;
  private lastCorrectAt = -Infinity;
  private sequence = 0;
  private effects: TypingFxSetting = "full";
  private softRays = 0;
  private readonly motion = new MotionBlend();

  setEffects(effects: TypingFxSetting): void {
    if (effects === this.effects) return;
    this.effects = effects;
    this.softRays = 0;
    this.clear();
  }

  clearError(): void {
    this.errorIndex = -1; this.errorAt = -Infinity;
    for (const echo of this.echoes) { echo.at = -Infinity; echo.text = ""; }
  }

  clear(): void {
    this.clearError();
    this.motion.reset();
    for (const halo of this.halos) { halo.at = -Infinity; halo.pendingAt = Infinity; halo.fadeAt = Infinity; }
    for (const ray of this.rays) ray.at = -Infinity;
    // Keep cadence across consecutive words in the same cell.
  }

  private advance(halo: Halo, now: number): void {
    if (now < halo.pendingAt || halo.pendingAt === Infinity) return;
    halo.index = halo.pendingIndex; halo.at = halo.pendingAt;
    halo.fadeAt = Infinity; halo.pendingAt = Infinity;
  }

  correct(index: number, now: number): void {
    this.clearError();
    if (this.effects === "off") return;
    for (const halo of this.halos) this.advance(halo, now);
    const haloLimit = this.effects === "soft" ? TYPING_FX.halos / 2 : TYPING_FX.halos;
    const free = this.halos.find((halo, i) => i < haloLimit && now - halo.at >= TYPING_FX.haloMs && halo.pendingAt === Infinity);
    const halo = free ?? this.halos.reduce((oldest, candidate, i) => i < haloLimit && candidate.at < oldest.at ? candidate : oldest);
    if (free) {
      halo.index = index; halo.at = now; halo.fadeAt = Infinity; halo.pendingAt = Infinity;
    } else {
      // A new arrival never adds a third halo or extends an eviction already in progress.
      if (halo.fadeAt === Infinity) {
        halo.fadeAt = now; halo.fadeAlpha = haloAlpha(now - halo.at);
        halo.pendingAt = Math.min(now + TYPING_FX.replaceMs, halo.at + TYPING_FX.haloMs);
      }
      halo.pendingIndex = index;
    }
    const fast = now - this.lastCorrectAt <= 100;
    let count = (fast ? 1 : 2) + this.sequence % 2;
    if (this.effects === "soft") {
      const budget = count + this.softRays;
      count = Math.floor(budget / 2); this.softRays = budget % 2;
    }
    const rayLimit = this.effects === "soft" ? TYPING_FX.rays / 2 : TYPING_FX.rays;
    this.lastCorrectAt = now;
    for (let i = 0; i < count; i += 1) {
      const ray = this.rays.find((p, i) => i < rayLimit && now - p.at >= TYPING_FX.rayMs) ?? this.rays.reduce((a, b, i) => i < rayLimit && b.at < a.at ? b : a);
      ray.index = index; ray.at = now; ray.size = 14 + (this.sequence + i) % 4 * 2;
      ray.angle = (-150 + i * 120 + this.sequence % 3 * 15) * Math.PI / 180;
    }
    this.sequence += 1;
  }

  wrong(index: number, text: string, now: number): void {
    if (this.effects === "off") return;
    if (this.errorIndex === index && text) {
      const limit = this.effects === "soft" ? TYPING_FX.echoes / 2 : TYPING_FX.echoes;
      const echo = this.echoes.find((p, i) => i < limit && now - p.at >= TYPING_FX.echoMs) ?? this.echoes.reduce((a, b, i) => i < limit && b.at < a.at ? b : a);
      echo.index = index; echo.text = text; echo.at = now;
    }
    this.errorIndex = index; this.errorAt = now;
  }

  halo(slot: number, now: number, reduced: boolean): Particle {
    const halo = this.halos[slot]!; this.advance(halo, now);
    const alpha = halo.fadeAt === Infinity ? haloAlpha(now - halo.at) : halo.fadeAlpha * (1 - clamp((now - halo.fadeAt) / (halo.pendingAt - halo.fadeAt)));
    const motion = this.motion.sample(reduced, now);
    return { index: halo.index, opacity: this.effects === "off" || this.effects === "soft" && slot >= TYPING_FX.halos / 2 ? 0 : alpha * motion, size: 64, scale: 1, x: 0, y: 0, turn: 0, text: "" };
  }

  ray(slot: number, now: number, reduced: boolean): Particle {
    const ray = this.rays[slot]!, age = now - ray.at, p = clamp(age / TYPING_FX.rayMs);
    const opacity = age < 0 || !Number.isFinite(age) ? 0 : .28 * Math.min(1, age / 12) * (1 - p) ** 2;
    const distance = 8 + 18 * p;
    const motion = this.motion.sample(reduced, now);
    return { index: ray.index, opacity: this.effects === "off" || this.effects === "soft" && slot >= TYPING_FX.rays / 2 ? 0 : opacity * motion, size: ray.size, scale: 1 - .2 * p,
      x: Math.cos(ray.angle) * distance, y: Math.sin(ray.angle) * distance, turn: ray.angle * 180 / Math.PI, text: "" };
  }

  error(now: number, reduced: boolean): Particle {
    const motion = this.motion.sample(reduced, now);
    const p = clamp((now - this.errorAt) / (TYPING_FX.reducedMs + (TYPING_FX.errorMs - TYPING_FX.reducedMs) * motion));
    return { index: this.errorIndex, opacity: this.effects === "off" ? 0 : .38 * (1 - p) * (this.effects === "soft" ? .5 : 1), size: 48, scale: 1 + (-.35 + .5 * p) * motion, x: 0, y: 0, turn: 0, text: "" };
  }

  mark(now: number, reduced: boolean): Particle {
    return { ...this.error(now, reduced), size: 18, scale: 1 };
  }

  echo(slot: number, now: number, reduced: boolean): Particle {
    const echo = this.echoes[slot]!, p = clamp((now - echo.at) / TYPING_FX.echoMs);
    const motion = this.motion.sample(reduced, now);
    return { index: echo.index, opacity: this.effects === "off" || this.effects === "soft" && slot >= TYPING_FX.echoes / 2 ? 0 : .38 * (1 - p) * motion, size: 0, scale: 1, x: p === 0 ? 0 : -8 * p, y: p === 0 ? 0 : -18 * p, turn: 0, text: echo.text };
  }
}

export interface TypingFxNodes { readonly node: HTMLElement; readonly kind: "halo" | "ray" | "error" | "mark" | "echo"; readonly slot: number; readonly text?: Text }

export function createTypingFxNodes(root: HTMLElement): TypingFxNodes[] {
  const nodes: TypingFxNodes[] = [];
  for (const [kind, count] of [["halo", TYPING_FX.halos], ["ray", TYPING_FX.rays], ["error", 1], ["mark", 1], ["echo", TYPING_FX.echoes]] as const) {
    for (let slot = 0; slot < count; slot += 1) {
      const node = root.ownerDocument.createElement("i");
      node.className = "ic-typing-fx ic-typing-fx--" + kind;
      node.setAttribute("aria-hidden", "true");
      node.style.setProperty("opacity", "0");
      const text = kind === "echo" ? root.ownerDocument.createTextNode("") : undefined;
      if (text) node.append(text);
      root.append(node); nodes.push({ node, kind, slot, text });
    }
  }
  return nodes;
}

export function drawTypingFx(nodes: readonly TypingFxNodes[], fx: TypingFxSprites, word: HTMLElement, letters: readonly HTMLElement[], now: number, reduced: boolean): void {
  for (const { node, kind, slot, text } of nodes) {
    const p = kind === "halo" ? fx.halo(slot, now, reduced) : kind === "ray" ? fx.ray(slot, now, reduced) :
      kind === "echo" ? fx.echo(slot, now, reduced) : fx[kind](now, reduced);
    const glyph = letters[p.index];
    node.style.setProperty("opacity", String(glyph ? p.opacity : 0));
    if (!glyph || p.opacity <= 0) continue;
    // Layout offsets exclude the core's scale/recoil, keeping the painted layers at its anchor.
    node.style.setProperty("left", (word.offsetLeft + glyph.offsetLeft + glyph.offsetWidth / 2) + "px");
    node.style.setProperty("top", (word.offsetTop + glyph.offsetTop + glyph.offsetHeight * (kind === "mark" ? 1 : .5) + (kind === "mark" ? 5 : 0)) + "px");
    node.style.setProperty("transform", `translate(-50%, -50%) translate(${p.x}px, ${p.y}px) rotate(${p.turn}deg) scale(${p.scale})`);
    if (p.size) { node.style.setProperty("width", p.size + "px"); node.style.setProperty("height", (kind === "mark" ? 8 : p.size) + "px"); }
    if (kind === "echo") node.style.setProperty("font-size", word.style.fontSize);
    if (text && text.nodeValue !== p.text) text.nodeValue = p.text;
  }
}

export interface TypingIdleNodes {
  readonly cursor: HTMLElement; readonly hint: HTMLElement;
  readonly clip: HTMLElement; readonly sweep: HTMLElement;
}

/** One set per word cell, allocated beside the 588 sprite pool. */
export function createTypingIdleNodes(root: HTMLElement): TypingIdleNodes {
  const make = (kind: string, parent = root): HTMLElement => {
    const node = root.ownerDocument.createElement("i");
    node.className = "ic-typing-idle ic-typing-idle--" + kind;
    node.setAttribute("aria-hidden", "true");
    node.style.setProperty("opacity", "0");
    parent.append(node); return node;
  };
  const cursor = make("cursor"), hint = make("hint"), clip = make("clip"), sweep = make("sweep", clip);
  return { cursor, hint, clip, sweep };
}

export function drawTypingIdle(nodes: TypingIdleNodes, idle: WordIdleHints, clock: TypingHintClock, word: HTMLElement, letters: readonly HTMLElement[], typed: number, reduced: boolean, effects: TypingFxSetting = "full", insertion = false): void {
  const next = letters[typed];
  if (!next || effects === "off") {
    for (const node of [nodes.cursor, nodes.hint, nodes.sweep]) node.style.setProperty("opacity", "0");
    return;
  }
  const left = word.offsetLeft + next.offsetLeft, top = word.offsetTop + next.offsetTop;
  nodes.cursor.dataset.wordStyle=word.dataset.wordStyle??"classic";
  const cursor = idle.cursor(insertion ? left-3 : left + next.offsetWidth / 2, clock, reduced);
  nodes.cursor.style.setProperty("left", (insertion ? left-3 : cursor.x) + "px");
  nodes.cursor.style.setProperty("top", (top + (insertion ? next.offsetHeight/2 : next.offsetHeight+5)) + "px");
  nodes.cursor.style.setProperty("opacity", String(insertion && cursor.alpha>0 ? Math.max(.85,cursor.alpha) : cursor.alpha));
  nodes.cursor.style.setProperty("transform", `translate(-50%, -50%) translateY(${insertion?0:cursor.y}px)`);
  nodes.hint.style.setProperty("left", (left + next.offsetWidth / 2) + "px");
  nodes.hint.style.setProperty("top", (top + next.offsetHeight / 2) + "px");
  nodes.hint.style.setProperty("opacity", String(.35 * idle.warm(clock) * (effects === "soft" ? .5 : 1)));
  const last = letters[letters.length - 1]!;
  const width = Math.max(0, last.offsetLeft + last.offsetWidth - next.offsetLeft);
  nodes.clip.style.setProperty("left", left + "px");
  nodes.clip.style.setProperty("top", word.offsetTop + "px");
  nodes.clip.style.setProperty("width", width + "px");
  nodes.clip.style.setProperty("height", word.offsetHeight + "px");
  nodes.clip.style.setProperty("opacity", "1");
  const sweep = idle.sweep(clock, reduced);
  nodes.sweep.style.setProperty("opacity", String(sweep.alpha));
  nodes.sweep.style.setProperty("transform", `translateX(${-32 + (width + 64) * sweep.progress}px)`);
}
