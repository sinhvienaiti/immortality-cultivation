/** The choice panel (Esc): what to type, how it looks, what is worn. A native dialog keeps the keyboard inside. */
import { lookOf, type LookKind } from "../data/treasures";
import { loadCatalog, loadLessons, PASSAGE_LEVELS, WORD_LEVELS, type Catalog, type Lesson, type Shelf, type ShelfKind } from "../data/load";
import { CUSTOM, FLEE, FLOOR, OWN_SIZE, PACE_WPM, SIZES } from "../rules";
import { toWords } from "../sim/texts";
import { toVietnameseWords } from "../sim/vietnamese";
import { TYPING_FX_INTENSITIES, TYPING_FX_INTENSITY_NAMES, TYPING_FX_STYLE_NAMES, TYPING_FX_STYLES } from "../../kit/feedback/typing-fx/settings";
import { COLORS, fontName, freshSave, optionsText, practiceOf, practicesOf, READ_RATES, ROWS, SCENERIES, takeOptions, TEXT_SIZES, THEMES, VOLUMES, type Options, type OwnColors, type Practice, type Save, type ThemeId } from "../store";
import { button, el, setText } from "./dom";
import { signed, type IconName } from "./icons";
import { swatch } from "./picker";
import { MODE_NAMES } from "./quick";
import { NOTES } from "./notes";
import type { KeySounds } from "./sound";
import { contrast, FONT_NAMES, themeName, themeOf, wear } from "./themes";

export interface SettingsActions {
  /** A change that needs no new run is applied at once. */
  changed(): void;
  readonly sounds: KeySounds;
  /** Another key sound or volume: save it and let it be heard. */
  heard(): void;
  worn(kind: LookKind, id: string): void;
  close(start: boolean): void;
  history(): void;
  gameSettings(): void;
  exit(): void;
}

/** A name with its sentence on the left, what can be picked on the right. */
const about = (label: string, note = NOTES[label] ?? "") => {
  const name = el("strong", "", label);
  // The legend says it already.
  name.setAttribute("aria-hidden", "true");
  return el("div", "sa-about", name, note === "" ? null : el("span", "", note));
};
/** Buttons of one width: as many in a row as their words allow. Many of them, or long ones, take a row under the name. */
function picks(texts: readonly string[], nodes: readonly HTMLElement[]): HTMLElement {
  const longest = Math.max(...texts.map((text) => text.length));
  const n = nodes.length;
  // The right column holds all but the long lists: two lines of it at most.
  const wide = n > 6 || (n > 4 && longest > 10) || (n === 4 && longest > 17) || (n === 3 && longest > 14);
  const room = wide ? (longest <= 10 ? 7 : longest <= 20 ? 5 : 4) : longest <= 6 ? 5 : longest <= 10 ? 4 : longest <= 14 ? 3 : longest <= 24 ? 2 : 1;
  const row = el("div", "sa-picks" + (wide ? " sa-many" : ""), ...nodes);
  // Full rows where they can be had, and no lonely button on the last one.
  const even = [room, room - 1, room - 2, room - 3].find((cols) => cols > 1 && n % cols === 0);
  row.style.setProperty("--picks", String(n <= room ? n : even ?? (n % room === 1 && room > 2 ? room - 1 : room)));
  row.style.setProperty("--few", String(n === 2 || n === 4 || longest > 11 ? 2 : 3));
  return row;
}
let group = 0;
function radios<T extends string | number>(ids: readonly T[], value: T, pick: (value: T) => void, face: (id: T, at: number) => HTMLElement): HTMLElement[] {
  const name = "sa-choice-" + (group += 1);
  return ids.map((id, at) => {
    const input = el("input");
    input.type = "radio";
    input.name = name;
    input.value = String(id);
    input.checked = id === value;
    input.addEventListener("change", () => pick(id));
    return el("label", "", input, face(id, at));
  });
}
const entry = (label: string, ...rest: HTMLElement[]) => el("fieldset", "sa-choice" + (rest[0]!.matches(".sa-many, .sa-themes") ? " sa-whole" : ""), el("legend", "sa-spoken", label), about(label), ...rest);
function choice<T extends string | number>(label: string, items: readonly (readonly [T, string])[], value: T, pick: (value: T) => void): HTMLElement {
  const texts = items.map(([, text]) => text);
  return entry(label, picks(texts, radios(items.map(([id]) => id), value, pick, (_, at) => el("span", "", texts[at]!))));
}
/** Things that are on or off, each by itself. */
/** One thing that is there or not. */
const onOff = (label: string, on: boolean, pick: (on: boolean) => void) => choice(label, [["off", "Off"], ["on", "On"]] as const, on ? "on" : "off", (id) => pick(id === "on"));

function toggles(label: string, items: readonly (readonly [string, boolean, (on: boolean) => void])[]): HTMLElement {
  return entry(label, picks(items.map(([text]) => text), items.map(([text, on, pick]) => {
    const input = el("input");
    input.type = "checkbox";
    input.checked = on;
    input.addEventListener("change", () => pick(input.checked));
    return el("label", "", input, el("span", "", text));
  })));
}
function field(label: string, ...rest: Node[]): HTMLLabelElement { return el("label", "sa-level", about(label), el("div", "sa-field-box", ...rest)); }
function shelf(label: string, items: readonly Shelf[], value: string, pick: (id: string) => void): HTMLElement {
  const select = el("select");
  const groups = new Map<string, HTMLElement>([["", select]]);
  for (const item of items) {
    let group = groups.get(item.group);
    if (group === undefined) {
      const made = el("optgroup");
      made.label = item.group;
      groups.set(item.group, group = made);
      select.append(made);
    }
    const option = el("option", "", item.label);
    option.value = item.id;
    group.append(option);
  }
  select.value = value;
  select.addEventListener("change", () => pick(select.value));
  return field(label, select);
}
function level(label: string, max: number, value: number, pick: (value: number) => void, min = 1): HTMLLabelElement {
  const input = el("input");
  input.type = "number";
  input.min = String(min);
  input.max = String(max);
  input.value = String(value);
  input.addEventListener("change", () => {
    const next = Math.min(max, Math.max(min, Math.round(Number(input.value) || min)));
    input.value = String(next);
    pick(next);
  });
  return field(label, input, el("span", "sa-quiet", min + "–" + max));
}

/** Every theme as a strip of its own ground, its name in its own accent. */
function themes(options: Options, pick: (theme: ThemeId) => void): HTMLElement {
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const cards = radios(THEMES, options.theme, pick, (id) => {
    const card = el("span", "sa-theme", el("b", "", themeName(id)), swatch());
    wear(card, themeOf({ theme: id, colors: options.colors }, dark));
    return card;
  });
  return entry("Theme", el("div", "sa-themes", ...cards));
}
const COLOR_NAMES: Record<keyof OwnColors, string> = { ground: "Background", ink: "Word in hand", later: "Words to come", typed: "Written", wrong: "Mistakes", accent: "Buttons, caret" };
function ownColors(options: Options, pick: (colors: OwnColors) => void): HTMLElement {
  const note = el("p", "sa-quiet sa-hintline");
  note.setAttribute("role", "status");
  const tell = () => {
    const pale = COLORS.filter((key) => key !== "ground" && contrast(options.colors[key], options.colors.ground) < 3);
    setText(note, pale.length === 0 ? "" : "Hard to read on this background: " + pale.map((key) => COLOR_NAMES[key].toLowerCase()).join("; ") + ".");
  };
  const box = entry("My six colours", el("div", "sa-colors", ...COLORS.map((key) => {
    const input = el("input");
    input.type = "color";
    input.value = options.colors[key];
    input.addEventListener("input", () => { pick({ ...options.colors, [key]: input.value }); tell(); });
    return el("label", "", input, el("span", "", COLOR_NAMES[key]));
  })), note);
  tell();
  return box;
}
function fonts(value: Options["font"], pick: (font: Options["font"]) => void): HTMLElement {
  const ids = Object.keys(FONT_NAMES) as Options["font"][];
  return entry("Font", picks(ids.map((id) => FONT_NAMES[id]), radios(ids, value, pick, (id) => {
    const face = el("span", "sa-face", FONT_NAMES[id]);
    face.dataset.font = id;
    return face;
  })));
}
function ownFont(value: string, pick: (name: string) => void): HTMLElement {
  const input = el("input", "sa-font-name");
  input.type = "text";
  input.value = value;
  input.placeholder = "Comic Sans MS";
  input.spellcheck = false;
  input.addEventListener("change", () => { input.value = fontName(input.value); pick(input.value); });
  return field("Font name", input);
}

/** The player's own text: pasting is welcome here, and only here. `beside`: what else is chosen for it. */
function ownText(save: Save, changed: () => void, ...beside: HTMLElement[]): HTMLElement {
  const area = el("textarea", "sa-own-text");
  area.rows = 14;
  area.maxLength = CUSTOM.chars;
  area.value = save.text;
  area.spellcheck = false;
  const vietnamese = save.options.textLanguage === "vi";
  area.placeholder = vietnamese ? "Write or paste Vietnamese text" : "Write or paste English text";
  const count = el("span", "sa-quiet");
  const tell = () => {
    const words = (vietnamese ? toVietnameseWords(area.value) : toWords(area.value)).length;
    const accents = !vietnamese && /[đĐ]|\p{M}/u.test(area.value.normalize("NFD"));
    setText(count, (words > CUSTOM.words ? "The first " + CUSTOM.words + " of " + words : words) + (words === 1 ? " word" : " words") + (accents ? " · accents are taken off; choose Vietnamese to keep them" : ""));
  };
  area.addEventListener("input", tell);
  area.addEventListener("change", () => { save.text = area.value; changed(); });
  tell();
  const file = el("input");
  file.type = "file";
  file.accept = ".txt,.md,text/plain";
  file.hidden = true;
  file.addEventListener("change", () => {
    void file.files?.[0]?.text().then((text) => { area.value = text.slice(0, CUSTOM.chars); tell(); save.text = area.value; changed(); });
    file.value = "";
  });
  return el("div", "sa-own sa-desk", el("label", "", el("span", "sa-spoken", "My text"), area),
    el("div", "", ...beside, el("div", "sa-backup", button("", "Open a text file", () => file.click()), button("", "Clear", () => { area.value = ""; tell(); save.text = ""; changed(); area.focus(); })), file, count));
}

function soundChoice(sounds: KeySounds, saved: string | null, pick: (id: string) => void): HTMLElement {
  const select = el("select");
  const groups = new Map<string, HTMLOptGroupElement>();
  for (const choice of sounds.choices) {
    const option = el("option", "", choice.label);
    option.value = choice.value;
    if (choice.family === undefined) { select.append(option); continue; }
    let group = groups.get(choice.family);
    if (group === undefined) {
      groups.set(choice.family, group = el("optgroup"));
      group.label = choice.family;
      select.append(group);
    }
    group.append(option);
  }
  select.value = sounds.chosen(saved);
  select.addEventListener("change", () => pick(select.value));
  return field("Key sound", select);
}

const LOOKS: readonly (readonly [LookKind, string])[] = [["ink", "Ink"], ["caret", "Caret shape"], ["aura", "Light"], ["title", "Title"]];

const PRACTICE_NAMES: Record<Practice, readonly [string, string]> = {
  copy: ["Copy", ""],
  recall: ["Recall", "Only the meaning is shown. Write the English word; → shows a letter."],
  listen: ["Listen", "Each word is spoken. Write what you hear; ← says it again, → shows a letter."],
  cloze: ["Fill the gaps", "Some words are missing. Their meaning is the clue; → shows a letter."],
  order: ["Order the words", "Put each sentence together from its words."],
};
const TABS = ["Page", "Rules", "Chase", "Learning", "Sound", "Theme", "Text", "Screen", "Backup"] as const;
export type Tab = (typeof TABS)[number];
const sign = (tab: Tab) => tab.toLowerCase() as IconName;
/** The coloured words of the chase, each in its own colour. */
const wordKey = () => el("div", "sa-wordkey", el("p", "sa-quiet sa-hintline", "Type faster than usual to catch the bandit and win the lady back. Three kinds of word are coloured:"),
  el("dl", "", ...([
    ["sa-foe", "red", "A monster. Type it right to cut it down. A wrong key costs a second of a time page."],
    ["sa-trap", "violet", "A trap. Type it right to jump it. A wrong key throws you back. Some traps are hidden."],
    ["sa-golden", "gold", "A chest, or a present from the lady. Type it with no mistake to pick it up."],
  ] as const).flatMap(([name, word, text]) => [el("dt", "", el("span", "sa-word " + name, word)), el("dd", "sa-quiet", text)])),
  el("p", "sa-quiet sa-hintline", "When the gourd is full, tap Ctrl to drink and run faster."));
const hint = (text: string) => el("p", "sa-quiet sa-hintline", text);

/** The usual sizes, and one of the player's own. `again`: the panel changes; not after a number, whose change comes with the click on the next button. */
function sizes(label: string, kind: keyof typeof OWN_SIZE, value: number, pick: (value: number, again: boolean) => void): HTMLElement[] {
  const usual: readonly number[] = SIZES[kind];
  const own = !usual.includes(value);
  const [min, max] = OWN_SIZE[kind];
  return [
    choice(label, [...usual.map((n) => [n, String(n)] as const), [0, "My own"] as const], own ? 0 : value, (n) => pick(n === 0 ? (kind === "time" ? 45 : 75) : n, true)),
    ...(own ? [level("My own", max, value, (n) => pick(n, false), min)] : []),
  ];
}
/** A limit that is off until the player asks for one. */
function floor(label: string, unit: string, [min, max]: readonly [number, number], first: number, value: number, pick: (value: number, again: boolean) => void): HTMLElement[] {
  return [
    choice(label, [[0, "Off"], [1, "End the page below"]] as const, value === 0 ? 0 : 1, (on) => pick(on === 0 ? 0 : first, true)),
    ...(value === 0 ? [] : [level(unit, max, value, (n) => pick(n, false), min)]),
  ];
}

/** Keeps the choices as text, takes them back, or starts over. Pages, ink and looks are never touched. */
function backup(save: Save, news: string, changed: (news: string) => void): HTMLElement[] {
  const area = el("textarea");
  area.rows = 4;
  area.spellcheck = false;
  area.placeholder = "Paste settings here";
  const told = el("span", "sa-quiet", news);
  told.setAttribute("role", "status");
  const copy = button("", "Copy my settings", () => {
    const text = optionsText(save);
    const byHand = () => { area.value = text; area.select(); setText(told, "Copy the text from the box."); };
    // There is no clipboard on a page without HTTPS.
    if (navigator.clipboard === undefined) return byHand();
    navigator.clipboard.writeText(text).then(() => setText(told, "Copied."), byHand);
  });
  const take = button("", "Use pasted settings", () => {
    if (takeOptions(save, area.value)) return changed("These settings are in use now.");
    setText(told, "These are not Scripture Ascent settings.");
    area.focus();
  });
  let asked = false;
  const reset = button("", "Reset all settings", () => {
    if (!asked) { asked = true; setText(reset, "Press again to reset"); return; }
    Object.assign(save.options, freshSave().options);
    changed("Every setting is back to its first choice.");
  });
  return [el("p", "sa-note", "Only settings are kept here. Your pages, ink, looks and text stay as they are."), el("label", "sa-own", el("span", "", "Settings as text"), area, told), el("div", "sa-backup", copy, take, reset)];
}

const SHELF_NAMES: Record<ShelfKind, string> = { topic: "Topic", type: "Word type", grammar: "Grammar" };

/** One page over the whole screen: every setting under the name of its part, and a row of names that leads to each. */
export class SettingsPanel {
  /** Where the last jump ended. */
  private led = -9;
  readonly dialog = el("dialog", "sa-settings sa-wide");
  private catalog: Catalog | null = null;
  private lessons: readonly Lesson[] = [];
  private tab: Tab = "Page";
  /** What the Backup tab has just done; told once, in the panel drawn after it. */
  private news = "";
  private readonly search = el("input", "sa-search");
  private readonly none = el("p", "sa-quiet", "No setting by that name.");

  constructor(private readonly actions: SettingsActions) {
    this.dialog.setAttribute("aria-label", "Settings");
    this.search.type = "search";
    this.search.placeholder = "Find a setting";
    this.search.setAttribute("aria-label", "Find a setting");
    this.search.addEventListener("input", () => this.find());
    // The jump to a part the player named is no reading on.
    this.dialog.addEventListener("scroll", () => { if (Math.abs(this.dialog.scrollTop - this.led) > 2) { this.led = -9; this.mark(); } }, { passive: true });
    this.dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      // What is still being edited commits on blur.
      (document.activeElement as HTMLElement | null)?.blur();
      actions.close(false);
    });
    this.dialog.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.target === this.search || event.target instanceof HTMLButtonElement || (event.target instanceof HTMLTextAreaElement && !event.ctrlKey)) return;
      event.preventDefault();
      // A number still being edited commits on blur.
      (document.activeElement as HTMLElement | null)?.blur();
      this.start();
    });
  }

  get open(): boolean { return this.dialog.open; }

  show(save: Save, tab: Tab = "Page"): void {
    this.search.value = "";
    this.render(save);
    if (!this.dialog.open) this.dialog.showModal();
    this.dialog.querySelector<HTMLInputElement>(".sa-pane[data-tab=" + tab + "] input:checked")?.focus({ preventScroll: true });
    this.turn(tab);
    void Promise.all([loadCatalog(), loadLessons()]).then(([catalog, lessons]) => {
      if (!this.open || (catalog === this.catalog && lessons === this.lessons)) return;
      this.catalog = catalog;
      this.lessons = lessons;
      // Only while nothing is being written here.
      if (!(document.activeElement instanceof HTMLTextAreaElement) && this.search.value === "") this.render(save, true);
    });
  }
  hide(): void { this.dialog.close(); }

  private start(): void {
    // The backup's box is a textarea too, and nearly always empty.
    const area = this.dialog.querySelector<HTMLTextAreaElement>(".sa-own-text");
    // Accents count as letters here: an empty English page is caught when it starts.
    if (area !== null && toVietnameseWords(area.value).length === 0) return area.focus();
    this.actions.close(true);
  }

  /** `focus`: put the keyboard back on the control it was on. */
  private render(save: Save, focus = false): void {
    const { options } = save;
    const at = focus ? this.controls().indexOf(document.activeElement as HTMLElement) : -1;
    const top = this.dialog.scrollTop;
    const set = (change: Partial<Options>, again = false) => {
      Object.assign(options, change);
      this.actions.changed();
      if (again) this.render(save, true);
    };
    /** Where random words come from. */
    const source = () => {
      const { catalog } = this;
      const kind = options.source;
      return [
        catalog === null ? null : choice("Words from", [["level", "Level"], ["topic", "Topic"], ["type", "Word type"], ["grammar", "Grammar"]] as const, kind, (next) => set({ source: next }, true)),
        kind === "level" || catalog === null ? level("Word level", WORD_LEVELS, options.wordLevel, (wordLevel) => set({ wordLevel })) : shelf(SHELF_NAMES[kind], catalog[kind], options[kind], (id) => set({ [kind]: id })),
      ];
    };
    const lesson = this.lessons.find((item) => item.id === options.lesson) ?? this.lessons[0];
    const passage = lesson === undefined ? null : level("Part", lesson.passages, Math.min(lesson.passages, (save.lessons[lesson.id] ?? 0) + 1), (n) => { save.lessons[lesson.id] = n - 1; set({}); });
    const text = options.mode === "custom" ? [
      ownText(save, () => this.actions.changed(),
        choice("Language", [["en", "English"], ["vi", "Vietnamese"]] as const, options.textLanguage, (textLanguage) => set({ textLanguage }, true)),
        choice("Order", [["written", "As written"], ["shuffled", "Shuffled"]] as const, options.order, (order) => set({ order }))),
    ] : options.mode === "passage" ? [level("Passage level", PASSAGE_LEVELS, options.passageLevel, (passageLevel) => set({ passageLevel }))]
      : options.mode === "zen" ? [el("p", "sa-quiet", "An empty page. Nothing is marked wrong and speed earns nothing; each new word pays its letters.")]
        : options.mode === "everyday" ? [
          lesson === undefined ? null : shelf("Lesson", this.lessons.map((item) => ({ id: String(item.id), label: item.id + ". " + item.title, group: "" })), String(lesson.id), (id) => set({ lesson: Number(id) }, true)),
          passage,
        ] : source();
    const vietnamese = options.mode === "everyday" || (options.mode === "custom" && options.textLanguage === "vi");
    const size = options.mode === "time" ? sizes("Seconds", "time", options.time, (time, again) => set({ time }, again))
      : options.mode === "words" ? sizes("Words", "words", options.words, (words, again) => set({ words }, again))
        : null;
    const bandit = options.role === "bandit";
    const { sounds } = this.actions;
    const practices = practicesOf(options.mode);
    const practice = practiceOf(options) ?? "copy";
    const rules = options.mode === "zen" ? [hint("An empty page has no rules: nothing on it can be wrong.")]
      : practice !== "copy" ? [hint("Where words have to be found, the page stops at a wrong letter and never ends early."), this.mistakes(options, set)] : [
        choice("Stop at a mistake", [["off", "Off"], ["letter", "At the letter"], ["word", "At the word"]] as const, options.stop, (stop) => set({ stop }, true)),
        vietnamese && options.stop === "letter" ? hint("On a Vietnamese page the input method writes first, so it stops at the word.") : "",
        options.stop === "letter" && !vietnamese ? choice("Then go on with", [["retype", "The right key"], ["back", "Backspace first"]] as const, options.fix, (fix) => set({ fix })) : "",
        this.mistakes(options, set),
        choice("Difficulty", [["normal", "Normal"], ["expert", "Expert"], ["master", "Master"]] as const, options.difficulty, (difficulty) => set({ difficulty }, true)),
        options.difficulty === "normal" ? "" : hint(options.difficulty === "expert" ? "The page ends at the first wrong word." : "The page ends at the first wrong key."),
        choice("Backspace", [["word", "To a slip"], ["here", "This word"], ["off", "Off"]] as const, options.erase, (erase) => set({ erase })),
        vietnamese ? "" : onOff("Strict space", options.strict, (strict) => set({ strict })),
        vietnamese || options.mode === "time" || options.stop !== "off" ? "" : onOff("End on the last word", options.quickEnd, (quickEnd) => set({ quickEnd })),
        vietnamese ? "" : onOff("Clear a wrong word", options.wipe, (wipe) => set({ wipe })),
        ...floor("Lowest speed", "WPM", FLOOR.wpm, 30, options.minWpm, (minWpm, again) => set({ minWpm }, again)),
        ...floor("Lowest word speed", "WPM", FLOOR.wpm, 30, options.minBurst, (minBurst, again) => set({ minBurst }, again)),
        ...floor("Lowest accuracy", "Percent", FLOOR.accuracy, 90, options.minAccuracy, (minAccuracy, again) => set({ minAccuracy }, again)),
      ];
    const panes: Record<Tab, readonly (Node | string | null)[]> = {
      Page: [
        choice("Mode", MODE_NAMES.filter(([id]) => id !== "everyday" || this.lessons.length > 0), options.mode, (mode) => set({ mode }, true)),
        ...(size ?? []), ...text,
        size === null || practice !== "copy" ? null : toggles("With", [["Punctuation", options.punctuation, (punctuation) => set({ punctuation })], ["Numbers", options.numbers, (numbers) => set({ numbers })]]),
        options.mode === "zen" || vietnamese || practice !== "copy" ? null : choice("Letters", [["written", "As written"], ["lower", "small"], ["upper", "CAPITALS"]] as const, options.letters, (letters) => set({ letters })),
        practices.length < 2 ? null : choice("Practice", practices.map((id) => [id, PRACTICE_NAMES[id][0]] as const), practice, (next) => set({ practice: next }, true)),
        practice === "copy" ? null : hint(PRACTICE_NAMES[practice][1]),
        options.mode === "review" ? hint("Words you slipped on, and words due in your learning record. A full page of them pays 25% more ink.") : null,
      ],
      Rules: [
        choice("Quick restart", [["off", "Off"], ["esc", "Esc"], ["tab", "Tab"], ["enter", "Enter"]] as const, options.quick, (quick) => set({ quick })),
        ...rules,
        vietnamese ? null : onOff("Opposite Shift", options.oppositeShift, (oppositeShift) => set({ oppositeShift })),
        onOff("Blind", options.blind, (blind) => set({ blind })),
        onOff("Special pages", options.specials, (specials) => set({ specials })),
      ],
      Chase: [
        onOff("Swordsman", options.swordsman, (swordsman) => set({ swordsman }, true)),
        ...(!options.swordsman ? [] : [
          choice("You run as", [["swordsman", "The swordsman"], ["bandit", "The bandit"]] as const, options.role, (role) => set({ role }, true)),
          bandit ? choice("The swordsman runs at", [[0, "My usual speed"], [1, "A speed I set"]] as const, options.hunter === 0 ? 0 : 1, (own) => set({ hunter: own === 0 ? 0 : 40 }, true)) : null,
          bandit && options.hunter > 0 ? level("His speed, WPM", FLEE.wpm[1], options.hunter, (hunter) => set({ hunter }), FLEE.wpm[0]) : null,
          bandit ? hint("You carry the lady off and the swordsman comes after you. Type fast to stay ahead. A wrong key trips you, and if you stop, he does not. Nothing stands in your way.") : onOff("The chase", options.chase, (chase) => set({ chase }, true)),
          !bandit && options.chase ? wordKey() : null,
          bandit || options.chase ? choice("Chatter", [["off", "Off"], ["some", "Now and then"], ["often", "Often"]] as const, options.talk, (talk) => set({ talk })) : null,
          options.motion === "system" ? el("p", "sa-quiet sa-hintline sa-motion-hint", "In Screen, set Motion to Full to animate the swordsman.") : null,
          choice("Place", [["change", "New after each page"], ["pine", "Dark pines"], ["town", "Cloud market"], ["wisteria", "Wisteria garden"], ["rice", "Rice village"], ["palace", "Moonlit palace"], ["city", "Lantern city"], ["ghost", "Hollow village"]] as const, options.place, (place) => set({ place })),
          choice("Behind the words", [["plain", "Plain"], ["clear", "See-through"], ["mist", "Open"]] as const, options.backdrop, (backdrop) => set({ backdrop })),
          choice("Scenery", SCENERIES.map((n) => [n, n === 100 ? "Full" : n === 70 ? "Dimmed" : "Faint"] as const), options.scenery, (scenery) => set({ scenery })),
        ]),
      ],
      Learning: [
        choice("Meaning", [["always", "Always"], ["hold", "On demand"], ["off", "Off"]] as const, options.meaning, (meaning) => set({ meaning })),
        choice("Read aloud", [["off", "Off"], ["word", "Each word"], ["meaning", "Word and meaning"], ["page", "The page"]] as const, options.read, (read) => set({ read }, true)),
        choice("Reading speed", READ_RATES.map((n) => [n, n === 1 ? "Normal" : n < 1 ? "Slow" : "Fast"] as const), options.readRate, (readRate) => set({ readRate })),
        choice("Reading volume", VOLUMES.map((n) => [n, n + "%"] as const), options.readVolume, (readVolume) => set({ readVolume })),
      ],
      Sound: sounds.choices.length < 2 ? [hint("The key sounds are not on this server, so the page is silent.")] : [
        soundChoice(sounds, options.sound, (sound) => { options.sound = sound; this.actions.heard(); }),
        choice("Key volume", VOLUMES.map((n) => [n, n + "%"] as const), options.volume, (volume) => { options.volume = volume; this.actions.heard(); }),
        choice("Mistake sound", [["soft", "Softer key"], ["any", "As any key"], ["none", "Silent"]] as const, options.slip, (slip) => set({ slip })),
      ],
      Screen: [
        toggles("While typing", [
          ["Left to go", options.showLeft, (showLeft) => set({ showLeft }, true)],
          ["Speed", options.liveSpeed, (liveSpeed) => set({ liveSpeed })],
          ["Accuracy", options.liveAccuracy, (liveAccuracy) => set({ liveAccuracy })],
          ["Score", options.showScore, (showScore) => set({ showScore })],
          ["Flow", options.showFlow, (showFlow) => set({ showFlow })],
          ["Ink", options.showInk, (showInk) => set({ showInk })],
          ["Next goal", options.showGoal, (showGoal) => set({ showGoal })],
        ]),
        onOff("Word speed", options.wordSpeed, (wordSpeed) => set({ wordSpeed })),
        choice("Number size", [["small", "Small"], ["large", "Large"]] as const, options.numberSize, (numberSize) => set({ numberSize })),
        !options.showLeft ? null : choice("Left to go as", [["number", "Number"], ["bar", "Bar"], ["both", "Both"], ["flash", "Flash"]] as const, options.leftStyle, (leftStyle) => set({ leftStyle })),
        toggles("Help", [
          ["Keyboard", options.keyboard, (keyboard) => set({ keyboard })],
          ["Key hints", options.hints, (hints) => set({ hints })],
          ["Caps Lock", options.caps, (caps) => set({ caps })],
        ]),
        ...(options.keyboard ? [
          choice("Keyboard lights", [["next", "Next key"], ["press", "Pressed key"], ["off", "Nothing"]] as const, options.keyLight, (keyLight) => set({ keyLight })),
          choice("Keyboard letters", [["lower", "abc"], ["upper", "ABC"]] as const, options.keyCase, (keyCase) => set({ keyCase })),
          choice("Keyboard size", [["small", "Small"], ["normal", "Normal"], ["large", "Large"]] as const, options.keySize, (keySize) => set({ keySize })),
          choice("Keyboard rows", [["stagger", "Staggered"], ["grid", "Straight"], ["split", "Split"]] as const, options.keyShape, (keyShape) => set({ keyShape })),
        ] : []),
        choice("Time warning", [[0, "Off"], [3, "3 s"], [5, "5 s"], [10, "10 s"]] as const, options.warn, (warn) => set({ warn })),
        onOff("Away reminder", options.away, (away) => set({ away })),
        choice("Speed in", [["wpm", "WPM"], ["cpm", "CPM"], ["wps", "WPS"], ["cps", "CPS"], ["wph", "WPH"]] as const, options.unit, (unit) => set({ unit })),
        onOff("Two decimals", options.decimals, (decimals) => set({ decimals })),
        choice("Motion", [["system", "As system"], ["full", "Full"], ["reduce", "Reduced"]] as const, options.motion, (motion) => set({ motion }, true)),
      ],
      Theme: [
        themes(options, (theme) => set({ theme }, true)),
        options.theme === "own" ? ownColors(options, (colors) => set({ colors })) : null,
        choice("Change of theme", [["off", "Never"], ["any", "Any"], ["night", "Dark"], ["day", "Light"]] as const, options.shuffle, (shuffle) => set({ shuffle })),
        onOff("Swap colours", options.swap, (swap) => set({ swap })),
        ...LOOKS.flatMap(([kind, label]) => {
          const owned = save.owned.map(lookOf).filter((look) => look?.kind === kind);
          return owned.length < 2 || (kind === "ink" && (options.theme === "own" || options.swap)) || (kind === "caret" && options.caret !== "bar") ? [] : [choice(label, owned.map((look) => [look!.id, look!.name] as const), save.worn[kind], (id) => this.actions.worn(kind, id))];
        }),
      ],
      Text: [
        fonts(options.font, (font) => set({ font }, true)),
        options.font === "own" ? ownFont(options.fontName, (fontName) => set({ fontName })) : null,
        choice("Weight", [["light", "Light"], ["medium", "Medium"], ["bold", "Bold"]] as const, options.weight, (weight) => set({ weight })),
        choice("Text size", TEXT_SIZES.map((n) => [n, n + "%"] as const), options.textSize, (textSize) => set({ textSize })),
        choice("Letter effect", TYPING_FX_STYLES.map((id) => [id, TYPING_FX_STYLE_NAMES[id]] as const), options.effect, (effect) => set({ effect })),
        choice("Effect strength", TYPING_FX_INTENSITIES.map((id) => [id, TYPING_FX_INTENSITY_NAMES[id]] as const), options.strength, (strength) => set({ strength })),
        choice("Rows", ROWS.map((n) => [n, n === "all" ? "Full" : n === 1 ? "One" : "Three"] as const), options.rows, (rows) => set({ rows })),
        choice("Row change", [["smooth", "Smooth"], ["jump", "Jump"]] as const, options.lift, (lift) => set({ lift })),
        choice("Tape", [["off", "Off"], ["letter", "By letter"], ["word", "By word"]] as const, options.tape, (tape) => set({ tape })),
        choice("Line width", [["narrow", "Narrow"], ["normal", "Normal"], ["wide", "Wide"]] as const, options.width, (width) => set({ width })),
        choice("Stands out", [["off", "Nothing"], ["letter", "Letter"], ["word", "This word"], ["next", "Word + 1"], ["two", "Word + 2"], ["three", "Word + 3"]] as const, options.highlight, (highlight) => set({ highlight })),
        choice("Written words", [["shown", "Stay"], ["faded", "Fade"], ["hidden", "Vanish"], ["dots", "Dots"]] as const, options.done, (done) => set({ done })),
        onOff("Extra letters", options.extra, (extra) => set({ extra })),
        choice("Wrong letters", [["mark", "Marked"], ["below", "Below"], ["instead", "Instead"], ["both", "Both"]] as const, options.typos, (typos) => set({ typos })),
        choice("Caret", [["bar", "Bar"], ["block", "Block"], ["frame", "Frame"], ["under", "Underline"], ["off", "None"]] as const, options.caret, (caret) => set({ caret }, true)),
        choice("Caret motion", [["off", "Jumps"], ["fast", "Fast"], ["normal", "Smooth"], ["slow", "Slow"]] as const, options.glide, (glide) => set({ glide })),
        choice("Pace caret", [["off", "Off"], ["usual", "My usual"], ["best", "My best"], ["last", "Last page"], ["own", "I set it"]] as const, options.pace, (pace) => set({ pace }, true)),
        options.pace === "own" ? level("Pace, WPM", PACE_WPM[1], options.paceWpm, (paceWpm) => set({ paceWpm }), PACE_WPM[0]) : options.pace === "off" ? null : hint("It needs one finished page of the same kind."),
        onOff("Pace when repeating", options.paceRepeat, (paceRepeat) => set({ paceRepeat }, true)),
        options.pace === "off" && !options.paceRepeat ? null : choice("Pace shape", [["same", "As the caret"], ["bar", "Bar"], ["block", "Block"], ["frame", "Frame"], ["under", "Underline"]] as const, options.paceShape, (paceShape) => set({ paceShape })),
      ],
      Backup: backup(save, this.news, (news) => { this.news = news; set({}, true); }),
    };
    this.news = "";
    const names = el("nav", "sa-tabs", ...TABS.map((name) => {
      const tab = signed(sign(name), button("sa-tab", name, () => this.turn(name)));
      tab.dataset.tab = name;
      return tab;
    }));
    names.setAttribute("aria-label", "Parts of the settings");
    this.dialog.replaceChildren(
      el("header", "sa-head",
        el("div", "", el("h2", "", "Settings"), el("div", "sa-actions", button("sa-quiet-button", "Back", () => this.actions.close(false)), button("sa-main", "Start", () => this.start()))),
        names),
      el("div", "sa-panes", signed("search", el("label", "sa-find", this.search)), ...TABS.map((name) => {
        const pane = el("section", "sa-pane", signed(sign(name), el("h3", "", name)), ...panes[name].filter((part) => part !== null && part !== ""));
        pane.dataset.tab = name;
        pane.setAttribute("aria-label", name);
        return pane;
      }), this.none),
      el("footer", "sa-more", button("sa-quiet-button", "History", () => this.actions.history()), button("sa-quiet-button", "Game settings", () => this.actions.gameSettings()), button("sa-quiet-button", "Leave", () => this.actions.exit())),
    );
    this.find();
    this.dialog.scrollTop = top;
    this.mark();
    if (at >= 0) {
      const controls = this.controls();
      controls[Math.min(at, controls.length - 1)]?.focus({ preventScroll: true });
    }
    // Whatever had the keyboard is gone: without this, Enter and the arrows would go nowhere.
    if (this.dialog.open && !this.dialog.contains(document.activeElement)) this.dialog.querySelector<HTMLElement>(".sa-pane:not([hidden]) input:checked, .sa-main")?.focus({ preventScroll: true });
  }

  private mistakes(options: Options, set: (change: Partial<Options>, again?: boolean) => void): HTMLElement {
    return el("div", "", choice("Mistakes count", [["all", "Every one"], ["once", "Once a letter"], ["forgive", "If left wrong"]] as const, options.mistakes, (mistakes) => set({ mistakes }, true)),
      options.mistakes === "all" ? null : hint("This is for the accuracy you see. The ink is still settled by every mistake."));
  }

  /** Brings one part under the row of names. */
  private turn(tab: Tab): void {
    if (this.search.value !== "") { this.search.value = ""; this.find(); }
    const pane = this.dialog.querySelector<HTMLElement>(".sa-pane[data-tab=" + tab + "]")!;
    this.dialog.scrollTop = tab === TABS[0] ? 0 : pane.offsetTop - this.dialog.querySelector<HTMLElement>(".sa-head")!.offsetHeight;
    this.led = this.dialog.scrollTop;
    this.mark(tab);
  }

  /** Tells which part is being read. At the page's end the last ones never reach the top: `chosen` says which was asked for. */
  private mark(chosen?: Tab): void {
    const line = this.dialog.scrollTop + this.dialog.clientHeight * 0.4;
    const panes = [...this.dialog.querySelectorAll<HTMLElement>(".sa-pane:not([hidden])")];
    const tab = chosen ?? panes.filter((pane) => pane.offsetTop <= line).at(-1)?.dataset.tab;
    if (tab === this.tab && chosen === undefined) return;
    this.tab = tab as Tab;
    for (const node of this.dialog.querySelectorAll<HTMLElement>(".sa-tab")) {
      const on = node.dataset.tab === tab;
      node.setAttribute("aria-current", String(on));
      // On a phone the names are one row to swipe.
      if (on) node.parentElement!.scrollLeft = node.offsetLeft - node.parentElement!.offsetLeft - 40;
    }
  }

  /** Leaves only the settings whose words hold what is looked for. */
  private find(): void {
    const wish = this.search.value.trim().toLowerCase();
    const panes = [...this.dialog.querySelectorAll<HTMLElement>(".sa-pane")];
    const found = (text: string | null) => text !== null && text.toLowerCase().includes(wish);
    for (const pane of panes) {
      const parts = [...pane.children].slice(1) as HTMLElement[];
      for (const part of parts) part.hidden = wish !== "" && !found(pane.dataset.tab!) && !found(part.textContent);
      pane.hidden = parts.every((part) => part.hidden);
    }
    this.none.hidden = panes.some((pane) => !pane.hidden);
  }

  private controls(): HTMLElement[] { return [...this.dialog.querySelectorAll<HTMLElement>(".sa-pane:not([hidden]) :is(input, select, textarea)")]; }
}
