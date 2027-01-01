import { expect, it } from "vitest";
import { defaultValue, LIVING_TEXTS, LEGACY_LIVING_TEXTS, LIVING_TEXT_CHOICES, loadKey, migrate, saveKey, type LivingTextSetting, type TypingFxSetting } from "../../src/app/storage";
import { SOULS } from "../../src/ui/word-soul";
import { LIVING, LIVING_TEXT_OPTIONS, createLivingBar, drift, living, LivingWord, poseCss, restPose, type LivingFrame } from "../../src/ui/living-text";

const TICK = 1000 / 60;
const letterKinds = LEGACY_LIVING_TEXTS.filter((k): k is Exclude<typeof LEGACY_LIVING_TEXTS[number], "spirit"> => k !== "spirit");
/** Fixed 60 Hz driver. `path` holds each letter's place on screen, block included. */
function rig(kind: LivingTextSetting, text = "spirit", effects: TypingFxSetting = "full") {
  const word = new LivingWord(), bar = createLivingBar();
  const f: LivingFrame = { kind, effects, reduced: false, key: "slot-1", text, typed: 0, active: true, clock: 0, now: 0 };
  let worst = 0, x = new Float64Array(8), y = new Float64Array(8), first = true;
  const step = (frames = 1) => {
    for (let k = 0; k < frames; k++) {
      f.now += TICK; f.clock += TICK; word.sample(f, bar);
      for (let i = 0; i < 8; i++) {
        const px = word.block.x + word.letters[i]!.x, py = word.block.y + word.letters[i]!.y;
        if (!first) worst = Math.max(worst, Math.hypot(px - x[i]!, py - y[i]!));
        x[i] = px; y[i] = py;
      }
      first = false;
    }
  };
  return { word, bar, f, step, worst: () => worst };
}

it("saves every living text, reads old saves as Breath and rejects unknown values", () => {
  const data = new Map<string, string>(), store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); return true; } };
  for (const livingText of LIVING_TEXT_CHOICES) {
    const value = { ...defaultValue("settings"), livingText };
    expect(saveKey("settings", value, 0, store)).toBe(true);
    expect(loadKey("settings", store).value).toEqual(value);
  }
  expect(migrate("settings", JSON.stringify({ v: 1 }))!.livingText).toBe("breath");
  expect(migrate("settings", JSON.stringify({ v: 1, livingText: "dance" }))!.livingText).toBe("breath");
});

it("keeps every style inside its numbers", () => {
  const p = restPose();
  let low = 9, high = -9;
  for (let t = 0; t < 12000; t += TICK) {
    drift(t, 5, p);
    expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(.12);
    expect([p.rot, p.scale]).toEqual([0, 1]);
    low = Math.min(low, p.y); high = Math.max(high, p.y);
  }
  expect(high - low).toBeGreaterThan(.2);
  const limit = { still: [0, 0, 0], drift: [0, 0, 0], breath: [0, .08, 2], wind: [.157, .05, 9], heartbeat: [0, 0, 0], ripple: [0, .12, 0], ember: [0, .07, 0] } as const;
  for (const kind of letterKinds) for (let i = 0; i < 8; i++) for (let t = 0; t < 6000; t += TICK) {
    const [x, y, rot] = limit[kind];
    living(kind, t, i, 8, 31, false, p);
    expect(Math.abs(p.x)).toBeLessThanOrEqual(x + 1e-9); expect(Math.abs(p.y)).toBeLessThanOrEqual(y + 1e-9); expect(Math.abs(p.rot)).toBeLessThanOrEqual(rot + 1e-9);
    expect(p.light).toBe(1);
    expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(.16000001);
    living(kind, t, i, 8, 31, true, p);
    expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(.03);
    expect(Math.abs(p.rot)).toBeLessThanOrEqual(.5);
    expect(p.scale).toBe(1);
  }
});

it("beats twice 260 ms apart, rests for 750 ms and sends a 0.12 em ripple every 1.1 s", () => {
  const p = restPose(), lift: number[] = [];
  for (const urgent of [false, true]) {
    const beat = Array.from({length: 1320}, (_, t) => living("heartbeat", t, 3, 6, 9, false, p, urgent).scale);
    const peaks = beat.flatMap((v, i) => v > 1.001 && v >= beat[(i + 1319) % 1320]! && v > beat[(i + 1) % 1320]! ? [i] : []);
    expect(peaks).toHaveLength(2);
    peaks.sort((a, b) => beat[b]! - beat[a]!);
    expect(peaks.map(i => +beat[i]!.toFixed(3))).toEqual(urgent ? [1.17, 1.09] : [1.13, 1.07]);
    expect((1320 + peaks[1]! - peaks[0]!) % 1320).toBe(260);
    expect(beat.filter(v => v === 1)).toHaveLength(750);
    expect((Math.max(...beat) - Math.min(...beat)) * 28).toBeGreaterThan(4.8);
  }
  for (let t = 0; t < 2400; t++) lift.push(living("ripple", t, 3, 6, 9, false, p).y);
  expect(Math.min(...lift)).toBeCloseTo(-.12, 2);
  const peaks = lift.flatMap((v, i) => v < lift[i-1]! && v <= lift[i+1]! ? [i] : []);
  expect(peaks.length).toBeGreaterThanOrEqual(2);
  expect(peaks[1]! - peaks[0]!).toBe(1100);
  expect(Math.max(...lift)).toBeCloseTo(0, 4);
});

it("sweeps through eight letters in 1.1 seconds with a 3 degree return", () => {
  const p = restPose();
  const turn = (t: number, i: number) => living("wind", t, i, 8, 4, false, p).rot;
  const wave = Array.from({length: 2600}, (_, t) => turn(t, 0));
  const peak = wave.indexOf(Math.max(...wave));
  for (let i = 0; i < 8; i++) {
    expect(turn(peak + i * 70, i)).toBeCloseTo(9, 3);
    expect(turn(peak + i * 70 + 260, i)).toBeCloseTo(-3, 3);
    expect(turn(peak + i * 70 + 2600, i)).toBeCloseTo(9, 3);
  }
});

it("measures peak-to-trough travel per waiting letter at 28px, without entry or solo accents", () => {
  const reach = (kind: LivingTextSetting, text: string) => {
    const r = rig(kind, text);
    r.bar.start = 20000;
    r.step(30);
    const ranges = Array.from({length: text.length}, () => [0,1,2,3].map(() => ({ min: Infinity, max: -Infinity })));
    let px = 0;
    for (let k = 0; k < 360; k++) {
      r.step();
      for (let i = 1; i < text.length; i++) {
        const p = r.word.letters[i]!;
        [p.x + r.word.block.x, p.y + r.word.block.y, p.scale, p.rot * Math.PI / 180 * .72].forEach((v, j) => {
          const a = ranges[i]![j]!;
          a.min = Math.min(v, a.min); a.max = Math.max(v, a.max);
          px = Math.max(px, (a.max - a.min) * 28);
        });
      }
    }
    return px;
  };
  for (const kind of letterKinds) {
    const px = reach(kind, "mountain");
    console.log(kind, px.toFixed(3), "px");
    if (kind === "still") expect(px).toBe(0); else expect(px).toBeGreaterThanOrEqual(3);
  }
  for (const soul of SOULS) {
    const px = reach("spirit", soul);
    console.log("spirit", soul, px.toFixed(3), "px");
    expect.soft(px, soul).toBeGreaterThanOrEqual(["fly","heavy","water","break"].includes(soul) ? 3 : 2);
  }
});

it.each(LEGACY_LIVING_TEXTS)("%s never jumps more than 0.05 em a frame through waiting, typing, Backspace, new words, a rival word and a change of style", kind => {
  let worst = 0;
  for (const text of ["spirit", "fly", "heavy", "water", "break", "mountain", "love", "cold"]) for (let offset = 0; offset < 40; offset += 7) {
    const r = rig(kind, text);
    r.step(60 + offset);
    for (const typed of [1, 2, 3, 2, 1, 0, 1, 2, 3]) { r.f.typed = Math.min(typed, text.length); r.bar.key = r.f.clock; r.step(4); }
    r.f.text = "river"; r.f.typed = 0; r.step(5);
    r.f.text = text; r.step(20 + offset);
    r.bar.typing = "slot-2"; r.step(9); r.bar.typing = ""; r.step(9);
    for (const next of LEGACY_LIVING_TEXTS) { r.f.kind = next; r.step(7 + offset % 5); r.f.kind = kind; r.step(11); }
    r.f.urgent = true; r.step(17); r.f.urgent = false; r.step(7);
    r.f.active = false; r.step(8); r.f.active = true; r.step(30);
    r.f.reduced = true; r.step(12);
    expect(poseCss(r.word.letters[2]!)).toBe("");
    worst = Math.max(worst, r.worst());
  }
  console.log(kind, "largest step, em/frame:", worst.toFixed(4));
  expect(worst).toBeLessThanOrEqual(LIVING.stepEm + 1e-9);
});

it("leaves typed letters still, protects the next letter without stacking the typing gain, and stops the drift once typing starts", () => {
  for (const kind of LEGACY_LIVING_TEXTS) for (const text of ["spirit", "break", "water"]) {
    const r = rig(kind, text);
    const idle = rig(kind, text);
    idle.step(106); r.step(90); r.f.typed = 2; r.step(16);
    for (let k = 0; k < 300; k++) {
      r.step();
      for (const i of [0, 1]) expect(poseCss(r.word.letters[i]!), kind).toBe("");
      const next = r.word.letters[2]!;
      idle.step();
      expect(Math.hypot(next.x, next.y)).toBeLessThanOrEqual(.030001);
      expect(Math.abs(next.rot)).toBeLessThanOrEqual(.5);
      expect(next.scale).toBe(1);
      if (kind !== "spirit" && kind !== "drift" && text.length > 3) {
        for (const prop of ["x","y","rot","scale"] as const)
          expect(r.word.letters[3]![prop]).toBeCloseTo((idle.word.letters[3]![prop] + (prop === "scale" ? 1 : 0)) / 2, 6);
      }
      expect(r.word.block).toEqual(restPose());
    }
  }
});

it("halves the motion in Soft and stands still in Off, Reduced and Still", () => {
  const reach = (kind: LivingTextSetting, effects: TypingFxSetting, reduced = false) => {
    const r = rig(kind, "spirit", effects); r.f.reduced = reduced; r.step(20);
    let far = 0;
    for (let k = 0; k < 900; k++) { r.step(); far = Math.max(far, Math.abs(r.word.letters[3]!.y), Math.abs(r.word.letters[3]!.x), Math.abs(r.word.block.y), Math.abs(r.word.letters[3]!.scale - 1)); }
    return far;
  };
  for (const kind of LEGACY_LIVING_TEXTS) {
    const full = reach(kind, "full");
    if (kind === "still") expect(full).toBe(0); else expect(full).toBeGreaterThan(.02);
    expect(reach(kind, "soft")).toBeCloseTo(full / 2, 3);
    expect(reach(kind, "off")).toBe(0);
    expect(reach(kind, "full", true)).toBe(0);
  }
});

it.each(LIVING_TEXTS)("only live %s guard words take the urgent heartbeat", kind => {
  const r = rig(kind);
  r.f.urgent = true;
  const max = () => {
    let peak = 1;
    for (let i = 0; i < 160; i++) { r.step(); peak = Math.max(peak, r.word.letters[3]!.scale); }
    return peak;
  };
  expect(max()).toBeCloseTo(kind === "still" ? 1 : 1.17, 2);
  r.f.reduced = true; r.step(8); expect(max()).toBe(1);
  r.f.reduced = false; r.f.effects = "off"; r.step(8); expect(max()).toBe(1);
});

it("blends even the distant letters for 80 ms on entering typing and switching to danger", () => {
  const a = rig("breath"), b = rig("breath");
  a.step(37); b.step(37);
  const letter = a.word.letters[5]!, blend = TICK / LIVING.settleMs;
  const before = letter.y;
  a.f.typed = 1;
  a.step(); b.step();
  expect(letter.y).toBeCloseTo(before * (1 - blend) + b.word.letters[5]!.y * .5 * blend, 7);
  a.step(10);
  const waiting = letter.y;
  a.f.urgent = true;
  a.step();
  expect(letter.y).toBeCloseTo(waiting * (1 - blend), 7);
  a.step(5);
  expect(letter.y).toBe(0);
});

it.each(LEGACY_LIVING_TEXTS)("protects the next %s letter including drift on every key frame", kind => {
  const r = rig(kind, "mountain");
  for (let k = 0; k < 600; k++) {
    r.f.typed = Math.floor(k / 13) % 8;
    r.f.urgent = k % 160 > 120;
    r.step();
    const { block, letters } = r.word;
    for (let i = r.f.typed; i < letters.length; i++) {
      const p = letters[i]!, next = i === r.f.typed;
      const distance = Math.hypot(block.x + p.x, block.y + p.y);
      if (distance > (next ? .03 : .16) + 1e-9 || Math.abs(p.rot) > (next ? .5 : 9) || next && p.scale !== 1)
        throw Error([kind, k, i, distance, p.rot, p.scale].join(" "));
    }
  }
  expect(r.worst()).toBeLessThanOrEqual(.05 + 1e-9);
});

it("offers only the approved styles and moves an old choice to Breath", () => {
  expect(Object.keys(LIVING_TEXT_OPTIONS)).toEqual([...LIVING_TEXT_CHOICES]);
  for (const gone of ["drift", "ripple", "heartbeat"]) {
    const raw = JSON.stringify({ ...defaultValue("settings"), livingText: gone });
    expect(migrate("settings", raw)!.livingText).toBe("breath");
  }
});
