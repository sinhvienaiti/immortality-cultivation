import { expect, it } from "vitest";
import { LIVELY, LEGACY_LIVING_TEXTS, type LivelyKind, type LivingTextSetting } from "../../src/app/storage";
import { createLivingBar, LivingWord, poseCss, restPose, type LivingFrame } from "../../src/ui/living-text";
import { TestDocument, type TestNode } from "./word-fx-dom";

// Independent transcription of S in mau.html: radians and positive up until the comparison.
const tau = Math.PI * 2;
const mod = (x: number, p: number) => ((x % p) + p) % p;
const spring = (x: number, f: number, d: number) => x < 0 ? 0 : Math.exp(-x * d) * Math.sin(tau * f * x);
function ease(a: number, b: number, x: number) {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
}
function reference(kind: LivelyKind, i: number, n: number, t: number) {
  let x = 0, y = 0, r = 0, sx = 1, sy = 1, sk = 0, lit = 0, dark = 0;
  if (kind === "hop") {
    const u = mod(t - i * .13, n * .13 + .62);
    if (u < .14) {
      const k = ease(0, .14, u);
      sy = 1 - .30 * k; sx = 1 + .20 * k;
    } else if (u < .52) {
      const k = (u - .14) / .38, v = 1 - 2 * k;
      y = .62 * 4 * k * (1 - k); sy = 1 + .26 * Math.abs(v); sx = 1 - .15 * Math.abs(v);
      r = .16 * Math.sin(k * tau) * (i % 2 ? 1 : -1);
    } else {
      const q = spring(u - .52 + .06, 3.4, 7);
      sy = 1 - .38 * q; sx = 1 + .26 * q;
    }
  } else if (kind === "jelly") {
    const hit = 1 + mod(Math.floor(t / 1.45) * 3, n - 1), u = mod(t, 1.45) - Math.abs(i - hit) * .09;
    const a = 1 / (1 + .45 * Math.abs(i - hit)), q = spring(u, 2.7, 2.7) * a;
    sx = 1 + .34 * q; sy = 1 - .32 * q; sk = .42 * spring(u - .05, 2.2, 2.6) * a;
  } else if (kind === "dragon") {
    const h = t * 3.1 - i * .95;
    y = .25 * Math.sin(h) * (i === 1 ? .75 : 1); r = .36 * Math.cos(h);
    sx = 1 + .06 * Math.sin(h); x = .05 * Math.cos(h);
  } else if (kind === "swing") {
    const h = .34 * Math.sin(t * 3 - i * .7) * (i === 1 ? .7 : 1);
    x = Math.sin(h) * .34; y = 1 - Math.cos(h); r = h;
  } else if (kind === "spin") {
    const k = Math.min(1, mod(t - i * .17, n * .17 + .55) / .62);
    const c = Math.cos((k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2) * tau);
    sx = Math.sign(c || 1) * Math.max(.14, Math.abs(c)); y = .16 * Math.sin(k * Math.PI);
    dark = c < 0 ? .45 : .16 * (1 - Math.abs(c));
  } else if (kind === "shock") {
    const u = mod(t, 1.5) - i * .055;
    if (u >= 0 && u < .3) {
      const s = Math.floor(u * 38) + i * 7, a = 1 - u / .42;
      const j = (k: number) => { const v = Math.sin(s * 12.9 + k * 78.2) * 43758.5; return v - Math.floor(v) - .5; };
      x = .15 * j(1) * a; y = .17 * j(2) * a + .07 * a; r = .42 * j(3) * a;
      sy = 1 + .30 * a; sx = 1 - .17 * a; lit = a;
    } else if (u >= .3) {
      const q = spring(u - .3, 2.6, 5.5);
      sy = 1 - .30 * q; sx = 1 + .20 * q;
    }
  }
  return { x, y: -y, rot: r * (kind === "swing" ? -180 : 180) / Math.PI, sx, sy, skew: -sk, lit, dark };
}

const noop = () => {};
const palette: Record<LivelyKind, string> = {
  hop: "#fff3c4 #ffb13d", jelly: "#e9ffe9 #5fdc8a", dragon: "#e6fff8 #37cdb4",
  swing: "#fff0f6 #ff7fae", spin: "#fffdf0 #ffd34f", blaze: "#ff5a1c #fff2b0",
  water: "#f0fdff #4cc3f5", shock: "#ffffff #a982ff", cleave: "#ffffff #b9c7da",
};
class Context {
  clearRect = noop; fillText = noop; strokeText = noop; fillRect = noop;
  scale = 1;
  setTransform(k: number) { this.scale = k; }
  stops: string[] = [];
  createLinearGradient() { return this; }
  addColorStop(i: number, colour: string) { this.stops[i] = colour; }
  draws = 0;
  checksum = 0;
  drawImage(_src: unknown, _x: number, _y: number, _w: number, _h: number, x: number, y: number, w: number, h: number) {
    this.draws++;
    if (w) this.checksum += x + y + w + h;
  }
}

function rig(kind: LivingTextSetting, em = 34, text = "spirit", slot = 0, verify = false) {
  const doc = new TestDocument(), node = doc.createElement("span"), word = new LivingWord(slot), bar = createLivingBar();
  const f: LivingFrame = { kind, effects: "full", reduced: false, key: "slot-" + slot, active: true, typed: 0, text, phaseMs: 0, now: 0, clock: 0 };
  const face = { font: "700 " + em + "px W", em, spacing: .09 * em, base: .36 * em };
  const ctx = new Context(), create = doc.createElement.bind(doc);
  let writes = 0, worst = 0, peak = 0;
  doc.createElement = tag => {
    const child = create(tag);
    const set = child.style.setProperty.bind(child.style);
    child.style.setProperty = (name, value) => { writes++; set(name, value); };
    if (tag === "canvas") child.getContext = () => ctx as unknown as null;
    return child;
  };
  for (const ch of text) {
    const glyph = doc.createElement("span");
    glyph.textContent = ch; node.append(glyph);
  }
  const h = Math.ceil(em * 2.2), step = em > 60 ? 1 : .5;
  if (verify && (kind === "water" || kind === "blaze")) {
    ctx.drawImage = (_src, _x, yy, width, height, x, y, w, dh) => {
      const i = f.typed + 1 + Math.floor(ctx.draws * step / h), row = (ctx.draws++ * step) % h;
      const up = (h * .66 - row) / em, t = f.clock / 1000;
      let ox = 0, oy = 0, sq = 1;
      if (kind === "blaze") {
        const k = Math.max(0, up) ** 1.35;
        ox = k * (.20 * Math.sin(t * 9 - up * 5.2 + i * 1.7) + .10 * Math.sin(t * 15.3 - up * 8 + i * 2.9));
        oy = -k * (.13 + .13 * Math.sin(t * 7.3 + i * 2.1));
        sq = 1 - .22 * k * (.5 + .5 * Math.sin(t * 8.1 + i));
      } else {
        ox = .058 * Math.sin(up * 7 + t * 5 + i * .7) + .02 * Math.sin(up * 13 - t * 7.5);
        oy = .035 * Math.sin(t * 2.6 - i * .8);
      }
      const gain = (f.effects === "soft" ? .5 : 1) * (f.typed || bar.typing ? .5 : 1);
      const dx = (x + w / 2 - h / 2) / em, dy = (y - row) / em;
      worst = Math.max(worst, Math.abs(yy - row), Math.abs(width - h), Math.abs(height - step - .6),
        Math.abs(dx - ox * gain), Math.abs(dy - oy * gain), Math.abs(w / h - 1 - (sq - 1) * gain),
        Math.abs(dh - step - (kind === "blaze" ? 1.4 * Math.max(1, em / 60) : .6)));
      if (up > 0 && up < .65) peak = Math.max(peak, Math.abs(dx), Math.abs(dy));
    };
  }
  function frame(ms: number) {
    f.now = f.clock = ms;
    ctx.draws = writes = 0;
    word.sample(f, bar);
    word.paintInk(node as unknown as HTMLElement, f, face);
    for (let i = 0; i < text.length; i++) {
      word.paintTransform(node.children[i]! as unknown as HTMLElement, i, poseCss(word.letters[i]!) || "none");
    }
  }
  return { doc, node, word, bar, f, frame, ctx, writes: () => writes, worst: () => worst, peak: () => peak };
}

// Read the transform actually sent to the letter. CSS applies the scale before the shear.
function transformError(node: TestNode, ref: ReturnType<typeof reference>) {
  const css = node.style.getPropertyValue("transform");
  const pos = /translate\(([^,]+)em, ([^)]+)em\)/.exec(css);
  const rot = /rotate\(([^)]+)deg\)/.exec(css);
  const matrix = /matrix\(([^)]+)\)/.exec(css)?.[1]?.split(",").map(Number);
  const sy = matrix?.[3] ?? 1;
  return Math.max(Math.abs(Number(pos?.[1] ?? 0) - ref.x), Math.abs(Number(pos?.[2] ?? 0) - ref.y),
    Math.abs(Number(rot?.[1] ?? 0) - ref.rot), Math.abs((matrix?.[0] ?? 1) - ref.sx),
    Math.abs(sy - ref.sy), Math.abs((matrix?.[2] ?? 0) / sy - ref.skew));
}

function half(node: TestNode) {
  expect(node.style.getPropertyValue("clip-path")).toContain("polygon(");
  const match = /^translate\((.+)em,(.+)em\)$/.exec(node.style.getPropertyValue("transform"))!;
  return [Number(match[1]), Number(match[2])] as const;
}

it.each(LIVELY)("%s matches the approved six seconds at 60 Hz, with a fixed lead and visible signature", kind => {
  const scan = kind === "water" || kind === "blaze";
  for (const em of scan ? [34, 118] : [34]) {
    const r = rig(kind, em, "spirit", 0, true);
    let worst = 0, peak = 0;
    for (let frame = 0; frame < 360; frame++) {
      r.frame(frame * 1000 / 60);
      const t = r.f.clock / 1000;
      expect(r.node.textContent).toBe("spirit");
      expect(r.word.letters[0]).toEqual(restPose());
      expect(r.node.children[0]!.children).toHaveLength(0);
      if (scan) expect(r.ctx.draws).toBe(5 * Math.ceil(em * 2.2) / (em > 60 ? 1 : .5));
      for (let i = 1; i < 6; i++) {
        const p = r.word.letters[i]!, ref = reference(kind, i, 6, t);
        for (const key of ["x","y","sx","sy","skew","rot","lit","dark"] as const)
          worst = Math.max(worst, Math.abs(p[key] - ref[key]));
        if (p.y < -.65 || p.y > .3 || Math.abs(p.x) > .3 || Math.abs(p.sx) < .14) throw Error(kind + " exceeds bounds");
        worst = Math.max(worst, transformError(r.node.children[i]!, ref));
        const parts = r.node.children[i]!.children;
        if (parts.length !== (kind === "cleave" ? 2 : 1) || parts.some(el => el.getAttribute("aria-hidden") !== "true")) throw Error("glyph copy");
        if (kind === "cleave") {
          const u = mod(t - i * .12, 6 * .12 + .75);
          const open = u < .5 ? ease(0, .06, u) * (1 - ease(.24, .5, u)) : 0;
          for (const d of [-1, 1]) {
            const [x,y] = half(parts[d < 0 ? 0 : 1]!);
            const sh = -.17 * open * d, gap = .05 * open * d;
            worst = Math.max(worst, Math.abs(x - Math.cos(-.42) * sh + Math.sin(-.42) * gap),
              Math.abs(y - Math.sin(-.42) * sh - Math.cos(-.42) * gap));
            peak = Math.max(peak, Math.abs(x));
          }
        } else if (!scan) {
          const feature = kind === "hop" ? -p.y : kind === "jelly" ? Math.abs(p.skew) : kind === "dragon" ? Math.abs(p.y)
            : kind === "swing" ? Math.abs(p.rot) / 100 : kind === "spin" ? -p.sx : p.sy - 1;
          if (feature > peak) { peak = feature; expect(poseCss(p)).not.toBe(""); }
        }
      }
    }
    console.log(kind, em, "max error", Math.max(worst, r.worst()));
    expect(r.ctx.stops.join(" ")).toBe(palette[kind]);
    expect(Math.max(worst, r.worst())).toBeLessThanOrEqual(.01);
    expect(scan ? r.peak() : peak).toBeGreaterThan(scan ? .065 : .12);
    if (scan) {
      r.f.effects = "soft"; r.frame(456);
      r.bar.typing = "slot-1"; r.frame(555);
      r.f.typed = 1; r.bar.typing = r.f.key; r.frame(654);
      expect(r.worst()).toBeLessThanOrEqual(.01);
    }
  }
});

it.each(LIVELY)("%s halves once for either typing state, stacks Soft and stops immediately", kind => {
  const a = rig(kind), b = rig(kind);
  for (let k = 0; k < 180; k++) {
    const other = k % 2 === 0;
    b.bar.typing = other ? "slot-2" : b.f.key;
    b.f.typed = other ? 0 : 1;
    b.f.effects = k % 3 ? "full" : "soft";
    a.frame(k * 17); b.frame(k * 17);
    const gain = k % 3 ? .5 : .25;
    expect(b.word.letters[b.f.typed]).toEqual(restPose());
    expect(b.node.children[b.f.typed]!.children).toHaveLength(0);
    if (!other) expect(b.node.children[0]!.children).toHaveLength(0);
    const p = a.word.letters[3]!, q = b.word.letters[3]!;
    for (const key of ["x","y","rot","skew"] as const) expect(q[key]).toBeCloseTo(p[key] * gain, 6);
    expect(Math.abs(q.sx)).toBeCloseTo(1 + (Math.abs(p.sx) - 1) * gain, 6);
    expect(q.sy).toBeCloseTo(1 + (p.sy - 1) * gain, 6);
    if (kind === "cleave") expect(half(b.node.children[3]!.children[0]!)[0]).toBeCloseTo(half(a.node.children[3]!.children[0]!)[0] * gain, 6);
  }
  b.f.effects = "off"; b.frame(3300);
  expect(b.word.letters.every(p => poseCss(p) === "")).toBe(true);
  expect(b.node.children.every(el => !el.children.length)).toBe(true);
  b.f.effects = "full"; b.f.reduced = true; b.frame(3310);
  expect(b.node.children.every(el => !el.children.length)).toBe(true);
});

it("changes between every old and new style without carrying ink, transforms or nodes", () => {
  const r = rig("still");
  let t = 0;
  for (const old of LEGACY_LIVING_TEXTS) for (const kind of LIVELY) {
    r.f.kind = old; r.frame(t += 100);
    r.f.kind = kind; r.frame(t += 100);
    expect(r.node.textContent).toBe("spirit");
    expect(r.node.children[2]!.classList.contains("ic-lively")).toBe(true);
    expect(r.word.block).toEqual(restPose());
    for (const key of ["--beat-scale", "--beat-alpha", "--ember-pos"]) expect(r.node.style.getPropertyValue(key)).toBe("");
    r.frame(t);
    expect(r.writes()).toBe(0);
    r.f.kind = old; r.frame(t += 100);
    expect(r.node.textContent).toBe("spirit");
    for (const el of r.node.children) {
      expect(el.children).toHaveLength(0);
      expect(el.classList.contains("ic-lively")).toBe(false);
      expect(el.style.getPropertyValue("transform-origin")).toBe("");
    }
    for (const p of r.word.letters) expect([p.sx, p.sy, p.skew, p.lit, p.dark]).toEqual([1, 1, 0, 0, 0]);
  }
});

it("reuses both halves, removes the seam on direct changes and never duplicates the original text", () => {
  const r = rig("cleave");
  r.frame(320);
  const created = r.doc.created;
  for (const kind of LIVELY) {
    r.f.kind = "cleave"; r.frame(320);
    r.f.kind = kind; r.frame(390);
    expect(r.doc.created).toBe(created);
    expect(r.node.textContent).toBe("spirit");
    for (const letter of r.node.children.slice(1)) {
      expect(letter.children).toHaveLength(kind === "cleave" ? 2 : 1);
      if (kind !== "cleave") {
        expect(letter.children[0]!.style.getPropertyValue("clip-path")).toBe("");
        expect(letter.children[0]!.style.getPropertyValue("transform")).toBe("");
      }
    }
  }
});

it("draws two pixels per page pixel on a retina screen, at the same size on the page", () => {
  const h = Math.ceil(34 * 2.2);
  for (const [ratio, density] of [[1, 1], [2, 2], [3, 2]] as const) {
    const r = rig("water");
    Object.assign((r.node.ownerDocument as unknown as TestDocument).defaultView, { devicePixelRatio: ratio });
    const rows: number[][] = [];
    r.ctx.drawImage = (_src, _x, y, w, _h, dx, _dy, dw) => { rows.push([y, w, dx, dw]); };
    r.frame(1000);
    const canvas = r.node.children[1]!.children[0]! as unknown as HTMLCanvasElement;
    expect(canvas.width).toBe(h * density);
    expect(canvas.style.getPropertyValue("width")).toBe(h + "px");
    expect(r.ctx.scale).toBe(density);
    expect(rows[2]!.slice(0, 2)).toEqual([density, h * density]);
    expect(rows[2]![3]).toBe(h);
  }
});

it("staggers even the same word in two different cells", () => {
  const a = rig("dragon"), b = rig("dragon", 34, "spirit", 1);
  a.f.phaseMs = b.f.phaseMs = undefined;
  a.frame(1000); b.frame(1000);
  expect(a.word.letters[2]).not.toEqual(b.word.letters[2]);
});

it.each(LIVELY)("%s samples and paints 12 × 8 letters in 0.4 ms per frame on the fake DOM", kind => {
  const words = Array.from({ length: 12 }, (_, i) => rig(kind, 34, "mountain", i));
  for (const r of words) r.f.phaseMs = undefined;
  let t = 0, writes = 0;
  function run() {
    writes = 0;
    const start = performance.now();
    for (let k = 0; k < 180; k++) {
      t += 1000 / 60;
      for (const r of words) { r.frame(t); writes += r.writes(); }
    }
    return (performance.now() - start) / 180;
  }
  run();
  const created = words.map(r => r.doc.created);
  const times = Array.from({ length: 7 }, run).sort((a, b) => a - b);
  expect(words.map(r => r.doc.created)).toEqual(created);
  console.log(kind, times[3]!.toFixed(4), "ms/frame (median)", (writes / 180).toFixed(1), "style writes/frame");
  // The fastest pass: a busy machine slows some passes down, never speeds one up.
  expect(times[0]).toBeLessThanOrEqual(.4);
});
