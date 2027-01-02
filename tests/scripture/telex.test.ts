import { describe, expect, it } from "vitest";
import { Engine } from "../../src/scripture/sim/engine";
import { TECH } from "../../src/scripture/data/tech";
import { compose, englishWords, fits, sameWord } from "../../src/scripture/sim/vietnamese";

const RHYMES = ("a ac ach ai am an ang anh ao ap at au ay ăc ăm ăn ăng ăp ăt âc âm ân âng âp ât âu ây e ec em en eng eo ep et ê êch êm ên ênh êp êt êu i ich im in inh ip it iu ia iêc iêm iên iêng iêp iêt iêu "
  + "o oc oi om on ong op ot oa oac oach oai oam oan oang oanh oat oay oăc oăm oăn oăng oăt oe oen oeo oet oong ô ôc ôi ôm ôn ông ôp ôt ơ ơi ơm ơn ơp ơt u uc ui um un ung up ut ua uân uâng uât uây uê uêch uênh uôc uôi uôm uôn uông uôt uơ uy uya uych uynh uyên uyêt uyt uyu ư ưc ưi ưng ưt ưu ưa ươc ươi ươm ươn ương ươp ươt ươu y yêm yên yêng yêt yêu").split(" ");
const TONES = ["", "\u0300", "\u0301", "\u0303", "\u0309", "\u0323"];
const STYLES = [
  { "\u0301": "s", "\u0300": "f", "\u0309": "r", "\u0303": "x", "\u0323": "j", "\u031b": "w", "\u0306": "w", "-": "d" },
  { "\u0301": "1", "\u0300": "2", "\u0309": "3", "\u0303": "4", "\u0323": "5", "\u0302": "6", "\u031b": "7", "\u0306": "8", "-": "9" },
] as const;
const split = (c: string) => (c === "đ" ? ["d", "-"] : [...c.normalize("NFD")]);
const toned = (rhyme: string, tone: string): string => {
  const at = Math.max([...rhyme].map((c) => split(c).length > 1).lastIndexOf(true), 0) || [...rhyme].findIndex((c) => /[aeo]/.test(c));
  const i = at < 0 ? 0 : at;
  return (rhyme.slice(0, i) + rhyme[i]! + tone + rhyme.slice(i + 1)).normalize("NFC");
};

/** Every order the keys of a word can come in: letters in turn, each mark any time after its letter. */
function orders(word: string, style: (typeof STYLES)[number]): string[] {
  const letters = [...word].map(split);
  const marks = letters.flatMap(([base, ...rest], i) => rest.map((m) => ({ key: (style as Record<string, string>)[m] ?? base!, after: i })));
  // One w writes both halves of "ươ".
  if (/[ưừứữửự][ơờớỡởợ]/.test(word)) marks.splice(marks.findIndex((m) => /[w7]/.test(m.key)), 1);
  let all: { key: string; letter: number }[][] = [letters.map(([base], letter) => ({ key: base!, letter }))];
  for (const { key, after } of marks) all = all.flatMap((keys) => keys.flatMap((_, at) => (keys.findIndex((k) => k.letter === after) <= at ? [[...keys.slice(0, at + 1), { key, letter: -1 }, ...keys.slice(at + 1)]] : [])));
  return [...new Set(all.map((keys) => keys.map((k) => k.key).join("")))];
}

describe("scripture: Telex and VNI keys in any order", () => {
  it.each([
    ["một", ["mootj", "moojt", "mojot", "motoj", "motjo", "mojto", "mot65", "mot56", "mo6t5", "môtj", "mộtt".slice(0, 3)]],
    ["nhất", ["nhaats", "nhaast", "nhatas", "nhatsa", "nhâts"]], ["mục", ["mucj", "mujc"]], ["đọc", ["ddocj", "docjd", "dojcd", "đocj"]],
    ["được", ["dduowcj", "duocwjd", "duwocjd", "dduwowcj", "đưocj"]], ["thuở", ["thuowr", "thuorw", "thuởr".slice(0, 4)]], ["như", ["nhuw", "nhw"]],
    ["rượu", ["ruwowuj", "ruouwj", "ruoujww", "ruou775"]], ["sôcôla", ["soocoola", "socolaoo"]], ["trong/dưới", ["trong/duwowsi", "trong/duoiws"]],
    ["hoà", ["hoaf", "hofa"]], ["mì-chính", ["mif-chinhs", "mìf".slice(0, 2) + "-chinsh"]], ["Đạo", ["DDaoj", "Ddaoj", "Daojd"]], ["vậy,", ["vaayj,", "vayaj,"]],
  ] as const)("%s", (word, typed) => {
    for (const keys of typed) expect(sameWord(compose(keys, word), word), keys).toBe(true);
  });

  it("every rhyme, tone and order, whole or with the start already written", () => {
    const wrong: string[] = [];
    let tried = 0;
    for (const rhyme of RHYMES) for (const [t, tone] of TONES.entries()) for (const onset of t % 2 === 0 ? ["đ", "x"] : ["tr"]) {
      const word = onset + toned(rhyme, tone);
      for (const style of STYLES) for (const keys of orders(word, style)) {
        tried += 1;
        for (let n = 1; n <= keys.length; n += 1) {
          const now = compose(keys.slice(0, n), word);
          // Nothing on the way is a mistake, and the rest may follow what an input method has written.
          if (![...now].every((_, pos) => fits(now, word, pos)) || !sameWord(compose(now + keys.slice(n), word), word)) { wrong.push(word + " " + keys + " " + n + " " + now); break; }
        }
      }
    }
    expect(tried).toBeGreaterThan(20_000);
    expect(wrong.slice(0, 20), wrong.length + " of " + tried).toEqual([]);
  });

  it("another word's keys never pass", () => {
    const words = RHYMES.flatMap((rhyme) => TONES.map((tone) => "b" + toned(rhyme, tone)));
    const keys = words.map((word) => orders(word, STYLES[0])[0]!);
    // "boong" is both the keys of "bông" and a word of its own.
    const twin = (word: string) => /^bo?[oòóỏõọôồốổỗộ]o?ng$/.test(word);
    const passed = words.filter((word) => !twin(word)).flatMap((word) => keys.flatMap((k, j) => (k[1] === split(word[1]!)[0] && words[j] !== word && !sameWord(words[j]!, word) && sameWord(compose(k, word), word) ? [word + " by " + k] : [])));
    expect(passed.slice(0, 20), String(passed.length)).toEqual([]);
  });

  it("a wrong key stays wrong, a forgotten or wrong tone fails at the space", () => {
    for (const keys of ["mot", "moot", "moots", "motj", "mootojj", "mat", "mootjn"]) expect(sameWord(compose(keys, "một"), "một"), keys).toBe(false);
    expect(compose("mootsj", "một")).toBe("một");
  });

  it("the page counts no mistake and the word is clean", () => {
    const engine = new Engine({ seed: 1, mode: "custom", size: 1, textId: null, usual: null, more: 1, repeat: 1, bonus: 1, words: ["một", "xa"], vietnamese: true });
    for (let n = 1; n <= 5; n += 1) engine.input({ k: "text", s: compose("motoj".slice(0, n), "một"), t: n * 100 });
    engine.input({ k: "char", c: " ", t: 700 });
    expect([engine.accuracy, engine.cleanWords, engine.index]).toEqual([100, 1, 1]);
  });
});

describe("scripture: the English words of a Vietnamese page", () => {
  const english = (text: string) => { const words = text.split(" "); return words.filter((_, i) => englishWords(words)[i]); };
  it("finds them, and leaves Vietnamese words without marks alone", () => {
    expect(english("Khi không có cache, một request sẽ tạo layout, truy vấn route và git log")).toEqual(["cache,", "request", "layout,", "route", "git", "log"]);
    expect(english("so sánh hai trang danh sang bên kia, hay do tin nhanh trong khi xem quanh hoa xoan")).toEqual([]);
    expect(english("set map hit chain root")).toEqual(["set", "map", "hit", "chain", "root"]);
  });
  it("a word of both languages is English only between two English ones", () => {
    expect(english("nhấn add to cart rồi so request với on")).toEqual(["add", "to", "cart", "request"]);
    expect(english("request, so cache")).toEqual(["request,", "cache"]);
  });
  it("the words of the trade are whole", () => {
    expect(TECH.size).toBeGreaterThan(75);
    for (const [key, entry] of TECH) expect([key, /^[a-z-]+$/.test(key), /^\/[^/]+\/$/.test(entry.ipa), entry.vi !== ""]).toEqual([key, true, true, true]);
  });
});
