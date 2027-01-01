// Only the glyph is painted. The original text node still owns layout, selection and departures.
import type { LivelyKind } from "../app/storage";
import type { TextPose } from "./living-text";
import { split } from "./lively";
import type { Element } from "../view/souls/element";

export interface InkFace { element?: Element; font: string; em: number; base: number; spacing: number; epoch?: number; review?: boolean }

const colours: Record<LivelyKind, readonly [string, string]> = {
  hop: ["#fff3c4", "#ffb13d"], jelly: ["#e9ffe9", "#5fdc8a"], dragon: ["#e6fff8", "#37cdb4"],
  swing: ["#fff0f6", "#ff7fae"], spin: ["#fffdf0", "#ffd34f"], blaze: ["#ff5a1c", "#fff2b0"],
  water: ["#f0fdff", "#4cc3f5"], shock: ["#ffffff", "#a982ff"], cleave: ["#ffffff", "#b9c7da"],
};
const blaze = ["#ff8126", "#fff3bd"], frost = ["#ffffff", "#7cc9ff"];
const ca = Math.cos(-.42), sa = Math.sin(-.42);
const cutX = -.17 * ca - .05 * sa, cutY = -.17 * sa + .05 * ca;

/** Cache sin/cos of the spatial part of each scanline once per size, shared by the word. */
class Rows {
  readonly step: number;
  readonly height: number;
  readonly data: Float64Array;

  constructor(readonly em: number, readonly fire: boolean) {
    this.step = em > 60 ? 1 : .5;
    this.height = Math.ceil(2.2 * em);
    this.data = new Float64Array(5 * this.height / this.step);
    for (let y = 0, j = 0; y < this.height; y += this.step) {
      const up = (.66 * this.height - y) / em, k = fire ? Math.max(0, up) ** 1.35 : 1;
      const a = up * (fire ? -5.2 : 7), b = up * (fire ? -8 : 13);
      this.data[j++] = k;
      this.data[j++] = k * Math.cos(a); this.data[j++] = k * Math.sin(a);
      this.data[j++] = k * Math.cos(b); this.data[j++] = k * Math.sin(b);
    }
  }

  draw(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, density: number, t: number, i: number, gain: number, first: number, end: number): void {
    const { data, em, height: h, fire, step } = this;
    const a = fire ? t * 9 + i * 1.7 : t * 5 + i * .7, b = fire ? t * 15.3 + i * 2.9 : -t * 7.5;
    const ax = em * gain * (fire ? .20 : .058), bx = em * gain * (fire ? .10 : .02);
    const s1 = ax * Math.sin(a), c1 = ax * Math.cos(a), s2 = bx * Math.sin(b), c2 = bx * Math.cos(b);
    const dy = em * gain * (fire ? -.13 * (1 + Math.sin(t * 7.3 + i * 2.1)) : .035 * Math.sin(t * 2.6 - i * .8));
    const pinch = fire ? .11 * gain * (1 + Math.sin(t * 8.1 + i)) : 0;
    const overlap = fire ? 1.4 * Math.max(1, em / 60) : .6;
    ctx.clearRect(0, 0, h, h);
    for (let y = first, j = 5 * first / step; y < end; y += step) {
      const k = data[j++]!;
      const dx = s1 * data[j++]! + c1 * data[j++]! + s2 * data[j++]! + c2 * data[j++]!;
      const narrow = h * pinch * k;
      ctx.drawImage(src, 0, y * density, h * density, (step + .6) * density, dx + narrow / 2, y + dy * k, h - narrow, step + overlap);
    }
  }
}

function layer(doc: Document): HTMLCanvasElement {
  const node = doc.createElement("canvas");
  node.className = "ic-lively-ink";
  node.setAttribute("aria-hidden", "true");
  return node;
}

function clip(node: HTMLCanvasElement, value: string): void {
  if (value) node.style.setProperty("clip-path", value);
  else {
    node.style.removeProperty("clip-path");
    node.style.removeProperty("transform");
  }
}

/** At most two canvases per waiting letter. The source doubles as Cleave's lower half. */
class Glyph {
  private readonly top: HTMLCanvasElement;
  private readonly source: HTMLCanvasElement;
  private host?: HTMLElement;
  private kind?: LivelyKind;
  private letter = "";
  private font = "";
  private epoch?: number;
  private size = 0;
  /** Page size of the square picture, px, and its pixels per page px: as sharp as the letters beside it. */
  private box = 0;
  private white = false;
  private density = 1;
  private baseline = 0;
  private spacing = 0;
  private at = NaN;
  private gain = NaN;
  private shade = NaN;
  private opening = NaN;
  private first = 0;
  private end = 0;

  constructor(doc: Document) {
    this.top = layer(doc);
    this.source = layer(doc);
  }

  clear(): void {
    if (!this.host) return;
    this.top.remove();
    this.source.remove();
    this.host.classList.toggle("ic-lively", false);
    this.host.style.removeProperty("transform-origin");
    this.host = undefined;
  }

  private prepare(host: HTMLElement, letter: string, face: InkFace, kind: LivelyKind): void {
    const { em, font, spacing, base, epoch } = face, h = Math.ceil(em * 2.2);
    const cut = kind === "cleave";
    const density = Math.min(2, host.ownerDocument.defaultView?.devicePixelRatio || 1);
    // A connected canvas can synchronously resolve style on font assignment
    // and on the first drawImage. Prepare a new Classic letter off the page.
    const detached = face.element && face.element !== "jade";
    if (detached && this.host) this.clear();
    const attach = this.host !== host;
    const white = face.element === "thunder" && kind === "shock";
    const resized = this.size !== em || this.density !== density || this.white !== white;
    this.white = white;
    const reposition = resized || this.spacing !== spacing || this.baseline !== base;
    if (attach) {
      this.clear();
      this.host = host;
      host.classList.toggle("ic-lively", true);
      if (!detached) host.append(this.top);
    }
    if (reposition) {
      for (const node of [this.top, this.source]) {
        if (resized) {
          const pixels = Math.round(h * density);
          node.width = pixels;
          node.height = white && node === this.source ? pixels * 2 : pixels;
          node.style.setProperty("width", h + "px");
          node.style.setProperty("height", h + "px");
          node.getContext("2d")?.setTransform(density, 0, 0, density, 0, 0);
        }
        node.style.setProperty("left", "calc(50% - " + spacing / 2 + "px)");
        node.style.setProperty("top", "calc(50% + " + base + "px)");
      }
    }
    if (attach || reposition)
      host.style.setProperty("transform-origin", "calc(50% - " + spacing / 2 + "px) calc(50% + " + base + "px)");
    if (cut && (resized || this.kind !== "cleave")) {
      // Inverse rotation of the horizontal cut at -0.30 em, about the baseline.
      const left = (.66 * h + (-.30 * em - sa * h / 2) / ca) + "px";
      const right = (.66 * h + (-.30 * em + sa * h / 2) / ca) + "px";
      const seam = "0 " + left + ",100% " + right;
      clip(this.top, "polygon(0 0,100% 0,100% " + right + ",0 " + left + ")");
      clip(this.source, "polygon(" + seam + ",100% 100%,0 100%)");
    }
    if (cut) {
      if (!detached && (attach || this.kind !== "cleave")) host.append(this.source);
    } else if (this.kind === "cleave") {
      this.source.remove();
      clip(this.top, ""); clip(this.source, "");
    }
    this.kind = kind; this.letter = letter; this.font = font; this.epoch = epoch;
    this.size = em; this.box = h; this.density = density; this.baseline = base; this.spacing = spacing;
    if (this.kind !== "cleave") this.opening = NaN;
    this.at = this.shade = NaN;
    const g = this.source.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, h, white ? h * 2 : h);
    g.font = font; g.textAlign = "center"; g.lineJoin = "round";
    g.strokeStyle = face.review ? "#1b2550" : "#17110c"; g.lineWidth = em * (face.review ? .085 : .15);
    g.strokeText(letter, h / 2, h * .66);
    const fill = g.createLinearGradient(0, h * .66 - .7 * em, 0, h * .66 + .05 * em);
    const palette = face.element === "fire" && kind === "blaze" ? blaze :
      face.element === "ice" && kind === "cleave" ? frost : colours[kind];
    fill.addColorStop(0, palette[0]!); fill.addColorStop(1, palette[1]!);
    g.fillStyle = fill;
    g.fillText(letter, h / 2, h * .66);
    // Shock changes opacity every frame. Cache the white fill in the second
    // cell of the detached source to avoid resolving text on a live canvas.
    if (white) {
      g.fillStyle = "#fff";
      g.fillText(letter, h / 2, h * .66 + this.source.width / density);
    }
    // Keep the original scan grid. Skip only transparent margins beyond ink, round stroke and sampling bleed.
    this.first = 0; this.end = h;
    if ((kind === "blaze" || kind === "water") && g.measureText) {
      const m = g.measureText(letter), pad = .075 * em + 3;
      if (Number.isFinite(m.actualBoundingBoxAscent) && Number.isFinite(m.actualBoundingBoxDescent)) {
        this.first = Math.max(0, Math.floor(h * .66 - m.actualBoundingBoxAscent - pad));
        this.end = Math.min(h, Math.ceil(h * .66 + m.actualBoundingBoxDescent + pad));
      }
    }
  }

  draw(host: HTMLElement, letter: string, face: InkFace, kind: LivelyKind, t: number, i: number, n: number,
    gain: number, p: TextPose, rows?: Rows): void {
    const prepare = this.host !== host || this.kind !== kind || this.letter !== letter || this.font !== face.font ||
        this.epoch !== face.epoch || this.density !== Math.min(2, host.ownerDocument.defaultView?.devicePixelRatio || 1) || this.size !== face.em || this.baseline !== face.base || this.spacing !== face.spacing;
    if (prepare) this.prepare(host, letter, face, kind);
    this.paint(letter, face, kind, t, i, n, gain, p, rows);
    if (prepare && face.element && face.element !== "jade") {
      host.append(this.top);
      if (kind === "cleave") host.append(this.source);
    }
  }

  private paint(letter: string, face: InkFace, kind: LivelyKind, t: number, i: number, n: number,
    gain: number, p: TextPose, rows?: Rows): void {
    if (kind === "cleave") {
      const opening = split(t, i, n) * gain;
      if (opening !== this.opening) {
        this.opening = opening;
        const x = cutX * opening, y = cutY * opening;
        this.top.style.setProperty("transform", "translate(" + -x + "em," + -y + "em)");
        this.source.style.setProperty("transform", "translate(" + x + "em," + y + "em)");
      }
    }
    if (rows) {
      if (this.at === t && this.gain === gain) return;
      this.at = t; this.gain = gain;
      const ctx = this.top.getContext("2d");
      if (ctx) rows.draw(ctx, this.source, this.density, t, i, gain, this.first, this.end);
      return;
    }
    const shade = p.lit - p.dark;
    if (shade === this.shade) return;
    this.shade = shade;
    const g = this.top.getContext("2d"), h = this.box;
    if (!g) return;
    g.clearRect(0, 0, h, h);
    const px = this.source.width;
    if (this.white) g.drawImage(this.source, 0, 0, px, px, 0, 0, h, h);
    else g.drawImage(this.source, 0, 0, h, h);
    if (shade > 0) {
      g.globalAlpha = shade;
      if (this.white) g.drawImage(this.source, 0, px, px, px, 0, 0, h, h);
      else {
        g.font = face.font; g.textAlign = "center"; g.fillStyle = "#fff";
        g.fillText(letter, h / 2, h * .66);
      }
    } else if (shade < 0) {
      g.globalCompositeOperation = "source-atop"; g.globalAlpha = -shade; g.fillStyle = "#140c06";
      g.fillRect(0, 0, h, h);
      g.globalCompositeOperation = "source-over";
    }
    g.globalAlpha = 1;
  }
}

export class LivelyInk {
  private readonly glyphs: Glyph[];
  private rows?: Rows;
  private visible = false;
  constructor(doc: Document, capacity: number) {
    this.glyphs = Array.from({ length: capacity }, () => new Glyph(doc));
  }

  clear(): void {
    if (!this.visible) return;
    for (const glyph of this.glyphs) glyph.clear();
    this.visible = false;
  }

  draw(word: HTMLElement, text: string, typed: number, face: InkFace, kind: LivelyKind, t: number,
    gain: number, poses: readonly TextPose[]): void {
    this.visible = true;
    const warp = kind === "blaze" || kind === "water";
    if (warp && (this.rows?.em !== face.em || this.rows.fire !== (kind === "blaze")))
      this.rows = new Rows(face.em, kind === "blaze");
    for (let i = 0; i < this.glyphs.length; i++) {
      const node = word.children[i] as HTMLElement | undefined, glyph = this.glyphs[i]!;
      if (!node || i <= typed || i >= text.length) glyph.clear();
      else glyph.draw(node, text[i]!, face, kind, t, i, text.length, gain, poses[i]!, warp ? this.rows : undefined);
    }
  }
}
