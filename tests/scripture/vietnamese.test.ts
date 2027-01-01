import { describe, expect, it } from "vitest";
import { Engine, letterState, type EngineConfig, type EngineEvent } from "../../src/scripture/sim/engine";
import { EnglishWord, fits, literal, sameWord, toVietnameseWords } from "../../src/scripture/sim/vietnamese";

const make = (words: string, over: Partial<EngineConfig> = {}) =>
  new Engine({ seed: 1, mode: "custom", size: 1, textId: null, usual: null, more: 1, repeat: 1, bonus: 1, words: words.split(" "), vietnamese: true, ...over });
/** What the field reads after each step; " " is a space. */
function write(engine: Engine, steps: readonly string[], start = 0): EngineEvent[] {
  let t = start;
  return steps.flatMap((s) => engine.input(s === " " ? { k: "char", c: " ", t: (t += 100) } : { k: "text", s, t: (t += 100) }));
}
const endOf = (events: readonly EngineEvent[]) => (events.find((event) => event.type === "end") as Extract<EngineEvent, { type: "end" }> | undefined)?.summary;

describe("scripture: Vietnamese words", () => {
  it("judges letters at once and leaves their marks for later", () => {
    for (const typed of ["tieng", "tiêng", "tiềng", "tiếng"]) expect(fits(typed, "tiếng", 2), typed).toBe(true);
    for (const [typed, target] of [["d", "đ"], ["đ", "d"], ["ư", "u"], ["Ơ", "O"]] as const) expect(fits(typed, target, 0), typed).toBe(true);
    for (const [typed, target] of [["o", "ạ"], ["D", "đ"], ["d", "t"], ["", "a"]] as const) expect(fits(typed, target, 0), typed).toBe(false);
  });
  it("takes both places of the tone", () => {
    expect(sameWord("hoà", "hòa")).toBe(true);
    expect(sameWord("thuý", "thúy")).toBe(true);
    expect(sameWord("hoá", "hòa")).toBe(false);
    expect(sameWord("hoa", "hòa")).toBe(false);
    expect(sameWord("Hoà", "hòa")).toBe(false);
  });
  it("gives English words their keys back", () => {
    for (const [typed, target, want] of [["cô", "cookie", "coo"], ["côk", "cookie", "cook"], ["í", "is", "is"], ["requét", "request", "request"], ["hơ", "how", "how"], ["đ", "add", "đ"], ["ađ", "add", "add"], ["h2", "h2", "h2"], ["ê", "view", "ê"], ["ca", "cache", "ca"]] as const) expect(literal(typed, target), typed).toBe(want);
    expect(literal("cô", "cô")).toBe("cô");
  });
  it("keeps Vietnamese letters and nothing a Vietnamese keyboard cannot write", () => {
    expect(toVietnameseWords("Đạo  hữu – “xin chào”… naïve")).toEqual(["Đạo", "hữu", "-", '"xin', 'chào"...', "naive"]);
    expect(toVietnameseWords("tiếng".normalize("NFD"))).toEqual(["tiếng"]);
  });
});

describe("scripture engine: an input method", () => {
  it("Telex by composition: marks on the way are no mistakes", () => {
    const engine = make("tiếng Việt");
    write(engine, ["t", "ti", "tie", "tiê"]);
    expect(letterState(engine.words[0]!, 2, true)).toBe("part");
    write(engine, ["tiên", "tiêng", "tiếng", " "], 1000);
    const run = endOf(write(engine, ["V", "Vi", "Vie", "Viê", "Viêt", "Việt"], 2000))!;
    expect(run).toMatchObject({ words: 2, cleanWords: 2, accuracy: 100, missed: [] });
    // Letters count once, however often a mark rewrote them: 9 letters and a space.
    expect(run.raw).toBeCloseTo(((10 / 5) * 60_000) / run.ms);
  });
  it("UniKey: Backspaces and rewritten letters cost nothing", () => {
    const engine = make("tiếng ta");
    write(engine, ["t", "ti", "tie", "ti", "tiê", "tiên", "tiêng", "tiên", "tiê", "ti", "tiế", "tiến", "tiếng", " "]);
    expect(engine.accuracy).toBe(100);
    expect(engine.cleanWords).toBe(1);
    expect(endOf(write(engine, ["t", "ta"], 5000))!.raw).toBeCloseTo(((8 / 5) * 60_000) / engine.activeMs);
  });
  it("a wrong letter counts once and can be mended", () => {
    const engine = make("bạn bè");
    write(engine, ["b", "bo", "bon", "bo", "b", "ba", "ban", "bạn", " "]);
    expect(engine.correctWords).toBe(1);
    expect(engine.cleanWords).toBe(0);
    // b, o (wrong), n, a, and the space.
    expect(engine.accuracy).toBeCloseTo((4 / 5) * 100);
  });
  it("a missing tone is a wrong word at the space, and it can be reopened", () => {
    const engine = make("bạn bè");
    write(engine, ["b", "ba", "ban", " "]);
    expect(engine.words[0]).toMatchObject({ done: true, correct: false });
    expect(letterState(engine.words[0]!, 1, true)).toBe("no");
    engine.input({ k: "back", t: 1000 });
    expect(engine.index).toBe(0);
    write(engine, ["bạn", " "], 1100);
    expect(engine.correctWords).toBe(1);
  });
  it("stops at the word, ends Expert and Master pages", () => {
    const held = make("bạn bè", { stop: "word" });
    write(held, ["ban", " "]);
    expect([held.index, held.held]).toEqual([0, true]);
    expect(endOf(write(make("bạn bè", { difficulty: "expert" }), ["ban", " "]))).toMatchObject({ failed: true });
    expect(endOf(write(make("bạn bè", { difficulty: "master" }), ["b", "ba", "bá", "bạ", "bạn", " "]))).toBeUndefined();
    expect(endOf(write(make("bạn bè", { difficulty: "master" }), ["ban", " "]))).toMatchObject({ failed: true });
    expect(endOf(write(make("bạn bè", { difficulty: "master" }), ["b", "ba", "bạ", "bạm"]))).toMatchObject({ failed: true });
  });
});

/** Cases of games/monkeytype/docs/CUSTOM_VIETNAMESE_IME_ACCEPTANCE.md, which its own typing page gets wrong. */
describe("scripture engine: no unfair mistakes", () => {
  it.each([
    [["l", "la", "là"], "là"], [["p", "ph", "phe", "phé"], "phé"], [["r", "ra", "ră", "răn", "răng", "rằng"], "rằng"],
    [["n", "ng", "ngu", "nguo", "nguoi", "nguơi", "người", "người"], "người"], [["d", "đ", "đu", "đuo", "đươ", "đươn", "đương", "đường"], "đường"],
    [["a", "ă", "ằ"], "ằ"], [["a", "à", "ằ"], "ằ"], [["o", "ô", "ồ"], "ồ"], [["u", "ư"], "ư"], [["o", "ơ"], "ơ"],
    // EVKey writes "ươ" before it knows the word is "thuở".
    [["t", "th", "thu", "thuo", "thươ", "thuở"], "thuở"],
  ])("%s", (steps, target) => {
    for (const stop of ["off", "letter", "word"] as const) {
      const engine = make(target + " xa", { stop });
      write(engine, [...steps, " "]);
      expect([engine.accuracy, engine.cleanWords, engine.index], stop).toEqual([100, 1, 1]);
    }
  });
  it("every vowel, mark and tone, in both orders and both cases", () => {
    for (const shape of ["a", "ă", "â", "e", "ê", "i", "o", "ô", "ơ", "u", "ư", "y"]) for (const tone of ["", "\u0300", "\u0301", "\u0303", "\u0309", "\u0323"]) for (const up of [false, true]) {
      const c = (text: string) => { const nfc = text.normalize("NFC"); return up ? nfc.toLocaleUpperCase("vi") : nfc; };
      const plain = shape.normalize("NFD")[0]!;
      for (const middle of [shape, plain + tone]) {
        const engine = make("b" + c(shape + tone) + " xa");
        write(engine, ["b", "b" + c(plain), "b" + c(middle), "b" + c(shape + tone), " "]);
        expect([engine.accuracy, engine.correctWords], c(shape + tone)).toEqual([100, 1]);
      }
    }
  });
  it("a wrong tone mended before the space is free; left there it is one mistake", () => {
    const mended = make("tiếng xa");
    write(mended, ["tieng", "tiềng", "tiếng", " "]);
    expect([mended.accuracy, mended.cleanWords]).toEqual([100, 1]);
    const left = make("tiếng xa");
    write(left, ["tieng", "tiềng", " "]);
    expect([left.words[0]!.correct, left.accuracy]).toEqual([false, (5 / 6) * 100]);
  });
  it("a wrong letter is one mistake, whatever marks the input method adds to it", () => {
    const engine = make("bạn xa");
    write(engine, ["b", "bo", "b", "bọ", "b", "bo", "bọ", "bọn"]);
    // b and n right, o wrong once.
    expect(engine.accuracy).toBeCloseTo((2 / 3) * 100);
  });
  it("the last word ends the page only with its tone on", () => {
    const engine = make("quá lớn");
    write(engine, ["quá", " ", "l", "lo", "lơ", "lơn"]);
    expect(engine.ended).toBe(false);
    expect(endOf(write(engine, ["lớn"], 1000))).toMatchObject({ words: 2, accuracy: 100 });
  });
});

describe("scripture: English words through an input method", () => {
  it.each([
    ["process", ["p", "pr", "pro", "proc", "proce", "procé", "proces"]],
    ["processing", ["proce", "procé", "proces", "procesi", "procesin", "procesing"]],
    ["error", ["e", "ẻ", "er", "ero", "eror"]],
    ["address", ["a", "ad", "ađ", "ảđ", "ảđe", "áđe", "ađes"]],
    ["cookie", ["c", "co", "cô", "côk", "côki", "côkie"]],
    ["request", ["r", "re", "req", "requ", "reque", "requé", "requét"]],
    ["window", ["ư", "ưi", "ưin", "ưind", "ưindo", "ưindơ"]],
    ["view", ["v", "vi", "vie", "vieư"]],
    ["good", ["g", "go", "gô", "gôd"]],
    ["software", ["s", "so", "sò", "sòt", "sờt", "sờta", "sởta", "sởtae"]],
    // The method gives up and puts the keys back by itself.
    ["class", ["c", "cl", "cla", "clá", "class"]],
    // No input method at all.
    ["class", ["c", "cl", "cla", "clas", "class"]],
  ])("%s", (target, steps) => {
    const word = new EnglishWord(target);
    expect(steps.map((raw) => word.read(raw)).at(-1)).toBe(target);
  });
  it("Backspace goes back to what was there; a wrong letter stays wrong", () => {
    const word = new EnglishWord("process");
    expect(["proce", "procé", "proc", "proca", "proc", "proce", "procé"].map((raw) => word.read(raw))).toEqual(["proce", "proces", "proc", "proca", "proc", "proce", "proces"]);
  });
});
