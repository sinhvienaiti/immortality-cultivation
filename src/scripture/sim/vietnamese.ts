/**
 * Vietnamese words as an input method writes them: a letter comes first, its
 * marks later, and the tone may sit on another vowel. Pure. All text is NFC,
 * where every Vietnamese letter is one character.
 */
const TONES = "\u0300\u0301\u0303\u0309\u0323";
/** Mark → the keys that make it: Telex, then VNI. */
const KEYS: Readonly<Record<string, string>> = { "\u0301": "s1", "\u0300": "f2", "\u0309": "r3", "\u0303": "x4", "\u0323": "j5", "\u0302": "aeo6", "\u031b": "w7", "\u0306": "w8", "-": "d9" };

interface Letter { readonly base: string; readonly shape: string; readonly tone: string }

function letterOf(c: string): Letter {
  if (c === "đ") return { base: "d", shape: "-", tone: "" };
  if (c === "Đ") return { base: "D", shape: "-", tone: "" };
  const [base = "", ...marks] = c.normalize("NFD");
  return { base, shape: marks.filter((m) => !TONES.includes(m)).join(""), tone: marks.filter((m) => TONES.includes(m)).join("") };
}
const lettersOf = (word: string): Letter[] => [...word].map(letterOf);
const toneOf = (letters: readonly Letter[]): string => letters.map((l) => l.tone).join("");

const basesOf = (word: string): string => lettersOf(word).map((l) => l.base).join("");

/**
 * Is the letter at `pos` the page's letter, whatever its marks? Marks are
 * judged only when the word is finished: until then an input method may still
 * add, move or swap any of them, and the page cannot know which keys did it.
 */
export function fits(typed: string, target: string, pos: number): boolean {
  const c = typed[pos];
  const aim = target[pos];
  return c !== undefined && aim !== undefined && (c === aim || letterOf(c).base === letterOf(aim).base);
}

/** What made a wrong letter wrong: the letter itself, so marks added to it later are not a second mistake. */
export const baseAt = (word: string, pos: number): string => letterOf(word[pos] ?? "").base;

/** The same word, wherever the input method puts the tone: "hòa" is "hoà". */
export function sameWord(typed: string, target: string): boolean {
  if (typed === target) return true;
  const a = lettersOf(typed);
  const b = lettersOf(target);
  return a.length === b.length && toneOf(a) === toneOf(b) && a.every((l, i) => l.base === b[i]!.base && l.shape === b[i]!.shape);
}

/**
 * An input method also marks the English words of a page ("cô" for "coo",
 * "requét" for "request"). Where the keys that were pressed are the page's
 * own letters, this gives them back; anything else stays as it is.
 */
export function literal(typed: string, target: string): string {
  if (!isPlain(target) || isPlain(typed)) return typed;
  const letters = lettersOf(typed);
  const marks = letters.flatMap((l) => [...l.shape, ...l.tone]);
  const put = (plain: string, left: readonly string[]): string | null => {
    const [mark, ...rest] = left;
    if (mark === undefined) return target.startsWith(plain) ? plain : null;
    for (const key of KEYS[mark] ?? "") for (let i = 1; i <= plain.length; i += 1) {
      const found = put(plain.slice(0, i) + key + plain.slice(i), rest);
      if (found !== null) return found;
    }
    return null;
  };
  return put(letters.map((l) => l.base).join(""), marks) ?? typed;
}

/** Tone keys of Telex and VNI; z and 0 take the tone off. */
const TONE_KEYS: Readonly<Record<string, string>> = { s: "\u0301", f: "\u0300", r: "\u0309", x: "\u0303", j: "\u0323", z: "", 1: "\u0301", 2: "\u0300", 3: "\u0309", 4: "\u0303", 5: "\u0323", 0: "" };
const HAT = "\u0302";
const HORN = "\u031b";
const BREVE = "\u0306";
const MARKED: Readonly<Record<string, string>> = { [HAT]: "aeo", [HORN]: "uo", [BREVE]: "a", "-": "d" };
/** Shape key → the marks it can give. */
const SHAPE_KEYS: Readonly<Record<string, readonly string[]>> = { a: [HAT], e: [HAT], o: [HAT], 6: [HAT], w: [HORN, BREVE], 7: [HORN], 8: [BREVE], d: ["-"], 9: ["-"] };

const write = ({ base, shape, tone }: Letter): string => (shape === "-" ? (base === "D" ? "Đ" : "đ") : (base + shape + tone).normalize("NFC"));

/**
 * The word as far as it is typed, when some or all of its Telex or VNI keys are
 * still in the text: no input method, one that is off, or one that gave up on
 * this order of keys. Marks may come at any time after their letter, so
 * "mootj", "motoj" and "môtj" are all "một". A key that is the page's next
 * letter is that letter; only then can it be a mark.
 */
export function compose(raw: string, target: string): string {
  const aims = lettersOf(target);
  const out: Letter[] = [];
  const put = (at: number, over: Partial<Letter>): void => { out[at] = { ...out[at]!, ...over }; };
  const low = (letter: Letter | undefined): string => letter?.base.toLowerCase() ?? "";

  /** Where the run of letters being typed starts: marks do not reach over a hyphen or a slash. */
  const start = (): number => {
    let from = out.length;
    while (from > 0 && /[a-z]/.test(low(out[from - 1]))) from -= 1;
    return from;
  };
  const tone = (mark: string): boolean => {
    const from = start();
    const vowels = out.flatMap((letter, i) => (i >= from && /[aeiouy]/.test(low(letter)) ? [i] : []));
    const now = vowels.map((i) => out[i]!.tone).join("");
    if (vowels.length === 0 || now === mark) return false;
    const at = vowels.find((i) => (aims[i]?.tone ?? "") !== "") ?? vowels[vowels.length - 1]!;
    for (const i of vowels) put(i, { tone: i === at ? mark : "" });
    return true;
  };
  const shape = (key: string): boolean => {
    const from = start();
    const fitting = out.flatMap((letter, i) => (i < from ? [] : SHAPE_KEYS[key] ?? []).filter((mark) => MARKED[mark]!.includes(low(letter)) && letter.shape !== mark && (!/[aeo]/.test(key) || low(letter) === key)).map((mark) => ({ i, mark })));
    const asked = fitting.filter(({ i, mark }) => aims[i]?.shape === mark);
    // The second w of "uwow" says what the first one already did.
    if (asked.length === 0 && /[w7]/.test(key) && out.some((letter, i) => i > from && letter.shape === HORN && out[i - 1]!.shape === HORN)) return true;
    // One w does both letters of "ươ"; of "sôcôla" each o needs its own key.
    for (const { i, mark } of asked.length === 0 ? fitting.slice(-1) : /[w78]/.test(key) ? asked : asked.slice(-1)) put(i, { shape: mark });
    return fitting.length > 0;
  };

  for (const c of raw) {
    const letter = letterOf(c);
    const key = c.toLowerCase();
    const aim = aims[out.length];
    const stand = STAND_INS[c];
    if (low(letter) !== low(aim)) {
      if (stand !== undefined && aim !== undefined && stand.toLowerCase() === write({ ...aim, base: low(aim), tone: "" })) { out.push(letterOf(stand)); continue; }
      const mark = TONE_KEYS[key];
      if (mark !== undefined ? tone(mark) : shape(key)) continue;
    }
    // One w is enough for "ươ", also before the o.
    const horned = low(letter) === "o" && letter.shape === "" && aim?.shape === HORN && low(out[out.length - 1]) === "u" && out[out.length - 1]!.shape === HORN;
    out.push(horned ? { ...letter, shape: HORN } : letter);
  }
  return out.map(write).join("");
}

/** Telex and VNI keys that change letters instead of writing themselves. */
const MODIFIERS = /[aeodwsfrxjz0-9]/i;
/** Letters an input method writes for a key of another name. */
const STAND_INS: Readonly<Record<string, string>> = { w: "ư", W: "Ư", "]": "ư", "[": "ơ" };

/**
 * An English word of a Vietnamese page, seen through an input method that
 * takes it for Vietnamese: "process" goes by as "procé", then "proces". Each
 * change is one key; where the page's next letter explains the change, that
 * was the key. Give it settled text only, not the steps inside one rewrite.
 */
export class EnglishWord {
  private steps: { readonly raw: string; readonly text: string }[] = [{ raw: "", text: "" }];

  constructor(private readonly target: string) {}

  read(raw: string): string {
    const last = this.steps[this.steps.length - 1]!;
    if (raw === last.raw) return last.text;
    const back = raw.length < last.raw.length ? this.steps.map((step) => step.raw).lastIndexOf(raw) : -1;
    if (back >= 0) {
      this.steps.length = back + 1;
      return this.steps[back]!.text;
    }
    const text = this.guess(raw, last);
    this.steps.push({ raw, text });
    return text;
  }

  private guess(raw: string, last: { readonly raw: string; readonly text: string }): string {
    const { target } = this;
    const key = target[last.text.length];
    if (key !== undefined && target.startsWith(last.text)) {
      const before = basesOf(last.raw);
      const now = basesOf(raw);
      if ((now === before && MODIFIERS.test(key)) || now === before + key || (STAND_INS[key] !== undefined && raw === last.raw + STAND_INS[key])) return last.text + key;
    }
    return target.startsWith(raw) ? raw : raw.startsWith(last.raw) && last.raw !== "" ? last.text + raw.slice(last.raw.length) : literal(raw, target);
  }
}

/** Syllables Vietnamese writes without any mark. One that ends in c, ch, p or t always has a tone, so "set" and "map" are not among them. */
const BARE_SYLLABLE = /^(?:(?:b|ch|d|g|h|kh|l|m|n|ng|nh|p|ph|r|s|t|th|tr|v|x)?(?:a|ai|am|an|ang|anh|ao|au|ay|i|im|in|inh|iu|ia|o|oi|om|on|ong|oa|oai|oan|oang|oanh|oay|oe|u|ui|um|un|ung|ua|uy|uya|uynh|e|em|en|eng|eo)|c(?:a|o|u)(?:i|m|n|ng|nh|o|u|y)?|k(?:h?e(?:m|n|o)?|i(?:m|n|nh|a)?|y)|qu(?:a|ai|an|ang|anh|ay|e|en|y)|(?:gh|ngh)(?:e|em|en|eo|i)|gi(?:a|ai|an|ang|ao|o|u)?|[hlmstv]?y)$/;

/**
 * Which words of a Vietnamese page are English. A plain word that could be
 * Vietnamese too ("so", "hay", "on") is English only between two that are not.
 */
export function englishWords(words: readonly string[]): boolean[] {
  const names = words.map((word) => word.toLowerCase().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ""));
  const sure = names.map((name) => name !== "" && isPlain(name) && !BARE_SYLLABLE.test(name));
  return names.map((name, i) => sure[i]! || (name !== "" && isPlain(name) && sure[i - 1] === true && sure[i + 1] === true && /[a-z]$/i.test(words[i - 1]!) && /[a-z]$/i.test(words[i]!)));
}

export const isPlain = (word: string): boolean => /^[\x20-\x7e]*$/.test(word);

/** What a Vietnamese keyboard can write: plain characters and Vietnamese letters, single spaces. */
export function toVietnameseWords(text: string): string[] {
  const plain = text.normalize("NFKC").replace(/[‘’‛′]/g, "'").replace(/[“”‟″]/g, '"').replace(/\s*[—]\s*/g, " - ").replace(/[‐‑‒–−]/g, "-");
  return [...plain].map((c) => {
    if (/[\x21-\x7e\sđĐ]/.test(c)) return c;
    const { base, shape, tone } = letterOf(c);
    if (!/^[aeiouydAEIOUYD]$/.test(base)) return /^[\x21-\x7e]$/.test(base) ? base : "";
    return [...shape + tone].every((m) => m in KEYS) ? c : base;
  }).join("").normalize("NFC").split(/\s+/).filter((word) => word !== "");
}
