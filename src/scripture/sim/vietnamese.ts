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
