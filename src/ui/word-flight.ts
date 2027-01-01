import { WORD_FX, type WordDirection, type WordParticle } from "./word-fx";
import type { Rect } from "./screen-zones";
import { WORD_GLINT_COLOR, WORD_GLINT_URL } from "./styles/word-fx-css";
import { TYPING_PALETTE } from "./palette";
import { wordInkCache, type WordInk } from "./word-style";
import { dissolveArt, dissolveHue, letterImages, tintedLetterImage } from "./word-fx-images";
import { wordStyleFinishes, wordStyleFinishSize } from "./word-style-finish";
import { LETTER_EFFECT_MODULES, type LetterEffect } from "./word-fx-effect";
import { isDissolve, prepareDissolve, dissolveRun, drawDissolve, type DissolveGlyph, type DissolveRun } from "./word-fx-butterfly";
import { isStrike } from "./letter-strike";
import type { LetterEffectSetting, LetterTattooSetting, WordStyleSetting, TypingFxSetting } from "../app/storage";

/** Disjoint visible rectangles: overlapping keepouts cannot reopen a hole in the clip. */
export function wordFlightRegions(width: number, height: number, keepouts: readonly Rect[]): Rect[] {
  let regions: Rect[] = [{ x: 0, y: 0, w: width, h: height }];
  for (const keep of keepouts) {
    const next: Rect[] = [];
    for (const r of regions) {
      const x0 = Math.max(r.x, keep.x - 4), x1 = Math.min(r.x + r.w, keep.x + keep.w + 4);
      const y0 = Math.max(r.y, keep.y - 4), y1 = Math.min(r.y + r.h, keep.y + keep.h + 4);
      if (x1 <= x0 || y1 <= y0) { next.push(r); continue; }
      if (y0 > r.y) next.push({ x: r.x, y: r.y, w: r.w, h: y0 - r.y });
      if (y1 < r.y + r.h) next.push({ x: r.x, y: y1, w: r.w, h: r.y + r.h - y1 });
      if (x0 > r.x) next.push({ x: r.x, y: y0, w: x0 - r.x, h: y1 - y0 });
      if (x1 < r.x + r.w) next.push({ x: x1, y: y0, w: r.x + r.w - x1, h: y1 - y0 });
    }
    regions = next;
  }
  return regions;
}

export interface WordRelease {
  readonly seat: number;
  readonly key: string;
  readonly generation: number;
  readonly actionId: number;
  readonly text: string;
  readonly letterIndex?: number;
  readonly complete?: boolean;
  readonly direction: WordDirection;
}

const clamp = (n: number): number => Math.max(0, Math.min(1, n));

/** Immutable outgoing clock; it never retains a live WordFx or a DOM node. */
export class WordDeparture {
  readonly release: Readonly<WordRelease>;
  constructor(release: WordRelease, readonly startedAt: number, readonly seed = Math.random()) {
    this.release = Object.freeze({ ...release });
    Object.freeze(this);
  }
  get text(): string { return this.release.text; }
  phase(now: number): "flash" | "depart" | "gone" {
    return now - this.startedAt < WORD_FX.flashMs ? "flash" : this.leaving(now) ? "depart" : "gone";
  }
  leaving(now: number): boolean { return now - this.startedAt < WORD_FX.exitMs; }
  flash(now: number): number { return 1 - clamp((now - this.startedAt) / WORD_FX.flashMs); }

  travel(index: number, now: number, reduced: boolean, maxDrop = Infinity): WordParticle {
    const p = clamp((now - this.startedAt - WORD_FX.flashMs) / (WORD_FX.exitMs - WORD_FX.flashMs));
    const offset = this.text.length > 1 ? index / (this.text.length - 1) : .5;
    const t = this.release.direction === "attack" ? Math.min(1, p / .6) : p;
    const q = 1 - (1 - t) * (1 - t);
    const fade = clamp((p - .55) / .45);
    const opacity = 1 - fade * fade * (3 - 2 * fade);
    let x = (offset - .5) * (36 * q + 24 * Math.sin(t * Math.PI));
    let y = -(80 + 30 * offset) * q;
    if (this.release.direction === "defence") {
      const fall = Math.min(1, p / .7);
      const drop = Math.min(50 + 30 * offset, Math.max(0, maxDrop));
      const rebound = Math.min(12, drop * .24);
      y = drop * fall * fall - (p > .7 ? rebound * Math.sin((p - .7) / .3 * Math.PI) : 0);
      x = (offset - .5) * 22 * q;
    }
    return { x: reduced ? 0 : x, y: reduced ? 0 : y, turn: reduced ? 0 : (offset - .5) * 20 * q, opacity };
  }

  moteTravel(index: number, now: number, reduced: boolean, maxDrop = Infinity): WordParticle & { scale: number } {
    const p = clamp((now - this.startedAt - WORD_FX.flashMs) / (WORD_FX.exitMs - WORD_FX.flashMs));
    const appear = clamp((now - this.startedAt - WORD_FX.flashMs - index * 10) / 70);
    const glyph = Math.round(index / (WORD_FX.motes - 1) * (this.text.length - 1));
    const opacity = !reduced && this.leaving(now) ? Math.sin(appear * Math.PI / 2) * WORD_FX.moteOpacity * this.travel(glyph, now, false, maxDrop).opacity : 0;
    const trail = this.travel(glyph, now - 24 - (index % 3) * 22, false, maxDrop);
    const x = trail.x + (index % 2 ? 1 : -1) * (4 + p * 8);
    const y = trail.y + (this.release.direction === "attack" ? 1 : -1) * (6 + index * 2);
    return { x, y, turn: 0, opacity, scale: 1 + (1 - p) * .3 };
  }

  mote(index: number, now: number, reduced: boolean): { opacity: number; transform: string } {
    const { x, y, opacity, scale } = this.moteTravel(index, now, reduced);
    return { opacity, transform: reduced ? "none" : `translate(${x}px, ${y}px) scale(${scale})` };
  }
}

interface Glyph { readonly text: string; readonly x: number; readonly y: number; readonly radius: number; readonly lit: WordInk | null; readonly done: WordInk | null; readonly dissolve?: DissolveGlyph }
interface Snapshot {
  readonly release: Readonly<WordRelease>;
  readonly rect: Readonly<Rect>;
  readonly font: string;
  readonly effect: LetterEffect;
  readonly wordStyle: WordStyleSetting;
  readonly spriteScale: number;
  readonly glyphs: readonly Glyph[];
  readonly finish?: {readonly image: HTMLCanvasElement;readonly x:number;readonly y:number;readonly w:number;readonly h:number};
}
interface FlightSlot {
  snapshot: Snapshot | null;
  clock: WordDeparture | null;
  completedAt: number;
  reducedAt: number | null;
  bornReduced: boolean;
  runs: readonly DissolveRun[];
  order: number;
}

const FINISH_MS = 600;
const NO_KEEPOUTS: readonly Rect[] = [];
const inFlight = (slot: FlightSlot) => slot.clock !== null;
const EDGE = 4;
const inside = (value: number, radius: number, extent: number): number => Math.max(EDGE + radius, Math.min(extent - EDGE - radius, value));
const sameRelease = (a: WordRelease, b: WordRelease): boolean => a.seat === b.seat && a.key === b.key && a.generation === b.generation && a.actionId === b.actionId;

/** Fixed shared letter pool. Overflow replaces the oldest letter immediately. */
export function createWordFlight(host: HTMLElement, effects: () => TypingFxSetting = () => "full", choice: () => LetterEffectSetting = () => "fly-up", wordStyle: () => WordStyleSetting = () => "classic", onDeparture?: (effect: LetterEffectSetting) => void, tattoo: () => LetterTattooSetting = () => "none") {
  const doc = host.ownerDocument;
  const canvas = doc.createElement("canvas");
  canvas.className = "ic-word-flight";
  canvas.setAttribute("aria-hidden", "true");
  host.append(canvas);
  const ctx = canvas.getContext("2d");
  const slots: FlightSlot[] = Array.from({ length: WORD_FX.flights }, () => ({ snapshot: null, clock: null, completedAt: Infinity, reducedAt: null, bornReduced: false, runs: [], order: 0 }));
  const protectedLetters = new Map<string, { generation: number; text: string; typed: number; box: DOMRect | undefined }>();
  let order = 0;
  const plainGlyphs = new Map<string, HTMLCanvasElement>();
  let glint: HTMLCanvasElement | null = null;
  const images = ctx ? letterImages(doc) : null;
  if (ctx) dissolveArt(doc, wordStyle());
  const finishes = ctx ? wordStyleFinishes(doc) : null;
  let disposed = false;
  let dirty = false;
  let surfaceWidth = 0, surfaceHeight = 0, viewportWidth = 0, viewportHeight = 0, surfaceDpr = 0;
  let surfaceX = 0, surfaceY = 0;
  if (ctx) {
    const image = doc.createElement("img");
    image.onload = () => {
      if (disposed) return;
      const tint = doc.createElement("canvas");
      tint.width = tint.height = 32;
      const ink = tint.getContext("2d");
      if (!ink) return;
      ink.drawImage(image, 0, 0, 32, 32);
      ink.globalCompositeOperation = "source-in";
      ink.fillStyle = WORD_GLINT_COLOR;
      ink.fillRect(0, 0, 32, 32);
      glint = tint;
    };
    image.crossOrigin = "anonymous";
    image.src = WORD_GLINT_URL;
  }

  const start = (slot: FlightSlot, snapshot: Snapshot, now: number, reduced: boolean): void => {
    slot.completedAt = Infinity;
    slot.snapshot = snapshot;
    slot.clock = new WordDeparture(snapshot.release, now);
    slot.reducedAt = reduced ? now : null;
    slot.bornReduced = reduced;
    slot.runs = isDissolve(snapshot.effect.id) && !reduced ? snapshot.glyphs.map(g => dissolveRun(g.dissolve?.points ?? [], snapshot.effect.id as "petals" | "butterflies", slot.clock!.seed)) : [];
  };
  function hasRelease(key: string): boolean {
    for (const slot of slots) if (slot.snapshot?.release.key === key) return true;
    return false;
  }
  const endsAt = (slot: FlightSlot): number => Math.min(slot.completedAt + FINISH_MS,
    slot.clock!.startedAt + (slot.snapshot?.effect.duration ?? WORD_FX.exitMs),
    slot.reducedAt === null ? Infinity : slot.reducedAt + WORD_FX.reducedMs);
  const advance = (now: number, reduced: boolean): void => {
    reduced ||= effects() === "off";
    for (const slot of slots) {
      if (!slot.clock) continue;
      if (reduced && slot.reducedAt === null) slot.reducedAt = now;
      if (now >= endsAt(slot)) { slot.snapshot = null; slot.clock = null; }
    }
  };

  return {
    /** Cache a single next-letter box per cell, shared by all its outgoing generations. */
    protect(key: string, generation: number, text: string, typed: number, next?: HTMLElement): void {
      const entry = protectedLetters.get(key);
      if (!entry || (generation === entry.generation && typed === entry.typed && text === entry.text)) return;
      entry.generation = generation; entry.text = text; entry.typed = typed;
      entry.box = next?.getBoundingClientRect();
    },
    capture(release: WordRelease, word: HTMLElement, letters: readonly HTMLElement[], now: number, reduced = false): void {
      const chosen = choice();
      if (disposed || !release.text || effects() === "off" || isStrike(chosen)) return;
      advance(now, reduced);
      if (slots.some(slot => slot.snapshot && sameRelease(slot.snapshot.release, release))) return;
      const style = doc.defaultView!.getComputedStyle(word);
      const font = `${style.fontWeight || "700"} ${style.fontSize} ${style.fontFamily}`;
      if (ctx) ctx.font = font;
      const bounds = word.getBoundingClientRect();
      const rect = Object.freeze({ x: bounds.left, y: bounds.top, w: bounds.width, h: bounds.height });
      const chars = Array.from(release.text);
      const matching = letters.length === chars.length;
      const spacing = parseFloat(style.letterSpacing) || 0;
      const widths = chars.map(char => (ctx?.measureText(char).width ?? 16) + spacing);
      let x = rect.x + (rect.w - widths.reduce((sum, width) => sum + width, 0)) / 2;
      const effect = LETTER_EFFECT_MODULES[chosen];
      const glyphs = chars.map((text, i): Glyph => {
        const r = matching ? letters[i]!.getBoundingClientRect() : { left: x, top: rect.y, width: widths[i]!, height: rect.h };
        x += widths[i]!;
        const lit = wordInkCache.get(text, wordStyle(), parseFloat(style.fontSize), "lit", tattoo(), release.letterIndex ?? i);
        const done = wordInkCache.get(text, wordStyle(), parseFloat(style.fontSize), "done", tattoo(), release.letterIndex ?? i);
        let dissolve: DissolveGlyph | undefined;
        if (ctx && "getImageData" in ctx && isDissolve(effect.id) && !reduced) {
          let tile = lit ? { img: lit.image as CanvasImageSource, w: lit.width, h: lit.height } : null;
          if (!tile) {
            const key = font + ":" + text;
            let image = plainGlyphs.get(key);
            if (!image) {
              image = doc.createElement("canvas"); image.width = Math.ceil(widths[i]! + 16); image.height = Math.ceil(parseFloat(style.fontSize) * 1.7);
              const ink = image.getContext("2d")!; ink.font = font; ink.textAlign = "center"; ink.textBaseline = "middle";
              ink.fillStyle = TYPING_PALETTE["gold-imperial"]; ink.fillText(text, image.width / 2, image.height / 2);
              if (plainGlyphs.size >= 256) plainGlyphs.delete(plainGlyphs.keys().next().value!);
              plainGlyphs.set(key, image);
            }
            tile = { img: image, w: image.width, h: image.height };
          }
          dissolve = prepareDissolve(doc, tile, effect.id, dissolveHue(wordStyle()));
        }
        return Object.freeze({ text, x: r.left + r.width / 2, y: r.top + r.height / 2, radius: Math.hypot(r.width, r.height) / 2, lit, done, dissolve });
      });
      const finishImage=release.complete?finishes?.get(wordStyle()):undefined;
      const finishSize=wordStyleFinishSize(wordStyle(),parseFloat(style.fontSize));
      const finish=finishImage?Object.freeze({image:finishImage,x:rect.x+rect.w+3,y:rect.y+(rect.h-finishSize.h)/2,...finishSize}):undefined;
      const snapshot: Snapshot = Object.freeze({ release: Object.freeze({ ...release }), rect, font, effect, wordStyle: wordStyle(), spriteScale: Math.max(24, Math.min(48, parseFloat(style.fontSize) * 1.15)) / 36, glyphs: Object.freeze(glyphs),finish });
      const free = slots.find(slot => !slot.clock);
      const slot = free ?? slots.reduce((oldest, candidate) => candidate.order < oldest.order ? candidate : oldest);
      slot.order = ++order;
      start(slot, snapshot, now, reduced);
      if (isDissolve(chosen)) {
        if (!protectedLetters.has(release.key)) protectedLetters.set(release.key, { generation: -1, text: "", typed: -1, box: undefined });
        if (release.complete) for (const part of slots) {
          const prev = part.snapshot?.release;
          if (prev && prev.seat === release.seat && prev.key === release.key && prev.generation === release.generation && isDissolve(part.snapshot!.effect.id))
            part.completedAt = Math.min(part.completedAt, now);
        }
      }
      onDeparture?.(snapshot.effect.id);
    },
    cancel(key: string, generation: number, from: number): void {
      for (const slot of slots) if (slot.snapshot?.release.key === key && slot.snapshot.release.generation === generation && (slot.snapshot.release.letterIndex ?? -1) >= from) {
        slot.snapshot = null; slot.clock = null;
      }
    },
    /** An outgoing copy owns its letter only until the selected flight ends. */
    ownsLetter(key: string, generation: number, index: number, now: number): boolean {
      for (const slot of slots) {
        const release = slot.snapshot?.release;
        if (release?.key === key && release.generation === generation && release.letterIndex === index && now < endsAt(slot)) return true;
      }
      return false;
    },
    has(key: string, now: number, reduced = false): boolean {
      advance(now, reduced);
      return hasRelease(key);
    },
    paint(now: number, reduced: boolean, keepouts?: () => readonly Rect[]): void {
      advance(now, reduced);
      const layer = isDissolve(choice()) && doc.documentElement.dataset.wordContrast !== "high" ? "44" : "46";
      if (canvas.style.getPropertyValue("z-index") !== layer) canvas.style.setProperty("z-index", layer);
      for (const key of protectedLetters.keys()) {
        if (!hasRelease(key)) protectedLetters.delete(key);
      }
      if (!ctx) return;
      const active = slots.some(inFlight);
      if (!active && !dirty) return;
      const width = doc.defaultView!.innerWidth, height = doc.defaultView!.innerHeight;
      const dpr = Math.min(2, doc.defaultView!.devicePixelRatio || 1);
      if (active) {
        // Keep the same viewport-space drawing and clipping, but raster only the flights' envelope.
        // Travel is bounded by 60 px sideways, 114 px up and 80 px down, including all eight motes.
        let x0 = width, y0 = height, x1 = 0, y1 = 0;
        for (const slot of slots) {
          const snapshot = slot.snapshot;
          if (!slot.clock || !snapshot) continue;
          if(snapshot.finish){const f=snapshot.finish;x0=Math.min(x0,f.x-2);x1=Math.max(x1,f.x+f.w+2);y0=Math.min(y0,f.y-2);y1=Math.max(y1,f.y+f.h+2);}
          const centre = snapshot.rect.x + snapshot.rect.w / 2;
          for (const glyph of snapshot.glyphs) {
            const radius = Math.max(glyph.radius * 1.1, WORD_FX.motePx * .65) + 2;
            const sideways = 60 + Math.abs(glyph.x - centre) * .09;
            x0 = Math.min(x0, inside(glyph.x - sideways, radius, width) - radius);
            x1 = Math.max(x1, inside(glyph.x + sideways, radius, width) + radius);
            y0 = Math.min(y0, inside(glyph.y - 114, radius, height) - radius);
            y1 = Math.max(y1, inside(glyph.y + 80, radius, height) + radius);
          }
        }
        surfaceX = Math.floor(x0 * dpr) / dpr; surfaceY = Math.floor(y0 * dpr) / dpr;
        const neededWidth = Math.max(1, Math.ceil((x1 - surfaceX) / 64) * 64);
        const neededHeight = Math.max(1, Math.ceil((y1 - surfaceY) / 64) * 64);
        const resized = viewportWidth !== width || viewportHeight !== height || surfaceDpr !== dpr;
        // Grow in tiles, then reuse the backing store across releases instead of reallocating each frame.
        surfaceWidth = resized ? neededWidth : Math.max(surfaceWidth, neededWidth);
        surfaceHeight = resized ? neededHeight : Math.max(surfaceHeight, neededHeight);
        viewportWidth = width; viewportHeight = height; surfaceDpr = dpr;
        if (canvas.width !== Math.ceil(surfaceWidth * dpr) || canvas.height !== Math.ceil(surfaceHeight * dpr)) {
          canvas.width = Math.ceil(surfaceWidth * dpr); canvas.height = Math.ceil(surfaceHeight * dpr);
        }
        // Preserve the original viewport canvas' compositor scale, including fractional DPR rounding.
        const pixelX = width / Math.round(width * dpr), pixelY = height / Math.round(height * dpr);
        canvas.style.setProperty("inset", "auto");
        canvas.style.setProperty("left", surfaceX * dpr * pixelX + "px"); canvas.style.setProperty("top", surfaceY * dpr * pixelY + "px");
        canvas.style.setProperty("width", canvas.width * pixelX + "px"); canvas.style.setProperty("height", canvas.height * pixelY + "px");
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, -surfaceX * dpr, -surfaceY * dpr);
      dirty = active;
      if (!active) return;
      ctx.save();
      ctx.beginPath();
      for (const r of wordFlightRegions(width, height, keepouts?.() ?? NO_KEEPOUTS)) ctx.rect(r.x, r.y, r.w, r.h);
      ctx.clip();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const slot of slots) {
        const snapshot = slot.snapshot, fx = slot.clock;
        if (!snapshot || !fx) continue;
        const poseTime = slot.reducedAt ?? now;
        const fade = (1 - clamp((now - slot.completedAt) / FINISH_MS)) *
          (slot.reducedAt === null ? 1 : 1 - clamp((now - slot.reducedAt) / WORD_FX.reducedMs));
        const flash = !slot.bornReduced && snapshot.effect.id === "fly-up" && fx.phase(poseTime) === "flash";
        const pulse = flash ? Math.sin(clamp((poseTime - fx.startedAt) / WORD_FX.flashMs) * Math.PI) : 0;
        ctx.font = snapshot.font;
        if(snapshot.finish){
          const f=snapshot.finish,age=poseTime-fx.startedAt;
          ctx.save();ctx.globalAlpha=Math.max(0,1-age/240)*fade;ctx.drawImage(f.image,f.x,f.y,f.w,f.h);ctx.restore();
        }
        ctx.fillStyle = flash ? TYPING_PALETTE["gold-radiance"] : TYPING_PALETTE["gold-imperial"];
        for (let i = 0; i < snapshot.glyphs.length; i += 1) {
          const glyph = snapshot.glyphs[i]!;
          if (isDissolve(snapshot.effect.id) && glyph.dissolve && slot.reducedAt === null) {
            drawDissolve(ctx, doc, snapshot.effect.id, glyph.dissolve, slot.runs[i]!, now - fx.startedAt, glyph.x, glyph.y, glyph.dissolve.tile.h / 1.7, height / 1080, fade, snapshot.wordStyle, protectedLetters.get(snapshot.release.key)?.box);
            continue;
          }
          const stationary = slot.bornReduced || (isDissolve(snapshot.effect.id) && slot.reducedAt !== null);
          const motion = stationary ? { x: 0, y: 0, turn: 0, opacity: 1 } : snapshot.effect.glyph(fx, i, poseTime, height - EDGE - glyph.y - glyph.radius);
          const centre = snapshot.rect.x + snapshot.rect.w / 2;
          const x = glyph.x + motion.x + (glyph.x - centre) * .09 * pulse;
          const y = glyph.y + motion.y - 4 * pulse;
          ctx.save();
          ctx.globalAlpha = (stationary ? 1 : motion.opacity) * fade;
          ctx.translate(inside(x, glyph.radius * (1 + .09 * pulse), width), inside(y, glyph.radius, height));
          ctx.rotate(motion.turn * Math.PI / 180);
          if (flash) ctx.scale(1 + .09 * pulse, 1);
          const tile = poseTime - fx.startedAt < 40 ? glyph.lit : glyph.done;
          if (tile) ctx.drawImage(tile.image, -tile.width / 2, -tile.height / 2, tile.width, tile.height);
          else ctx.fillText(glyph.text, 0, 0);
          ctx.restore();
        }
        if (slot.reducedAt === null && !flash && !isDissolve(snapshot.effect.id)) for (let i = 0; i < snapshot.effect.count; i += effects() === "soft" ? 2 : 1) {
          const glyph = snapshot.glyphs[Math.round(i / Math.max(1,snapshot.effect.count - 1) * (snapshot.glyphs.length - 1))];
          if (!glyph) continue;
          const mote = snapshot.effect.mote(fx, i, poseTime, height - EDGE - glyph.y - glyph.radius);
          if (mote.opacity <= 0) continue;
          const record = images?.get(mote.sprite);
          const image = snapshot.effect.id === "fly-up" ? glint : record?.ready ? record.source : null;
          if (!image) continue;
          ctx.globalAlpha = mote.opacity * fade;
          const painted = isDissolve(snapshot.effect.id);
          const size = WORD_FX.motePx * mote.scale * (painted ? snapshot.spriteScale : 1);
          const x = inside(glyph.x + mote.x, size / 2, width) - size / 2, y = inside(glyph.y + mote.y, size / 2, height) - size / 2;
          if (mote.sprite === "ember" && record) {
            const w = record.width / 8, h = record.height / 8, frame = mote.frame ?? 0;
            ctx.drawImage(image, frame % 8 * w, Math.floor(frame / 8) * h, w, h, x, y + size * .21875, size, size * .5625);
          } else if (painted) {
            ctx.save();
            ctx.translate(x + size / 2, y + size / 2);
            ctx.rotate(mote.turn * Math.PI / 180);
            ctx.scale(mote.scaleX ?? 1, 1);
            const mix = mote.mix ?? 0;
            ctx.globalAlpha = mote.opacity * fade * (1 - mix);
            ctx.drawImage(tintedLetterImage(doc, mote.sprite, snapshot.wordStyle) ?? image, -size / 2, -size / 2, size, size);
            if (mote.alternate) {
              const alternate = tintedLetterImage(doc, mote.alternate, snapshot.wordStyle);
              if (alternate) { ctx.globalAlpha = mote.opacity * fade * mix; ctx.drawImage(alternate, -size / 2, -size / 2, size, size); }
            }
            ctx.restore();
          } else ctx.drawImage(image, x, y, size, size);
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    },
    dispose(): void {
      disposed = true;
      for (const slot of slots) { slot.snapshot = null; slot.clock = null; }
      protectedLetters.clear();
      plainGlyphs.clear();
      glint = null;
      canvas.remove();
    },
  };
}
