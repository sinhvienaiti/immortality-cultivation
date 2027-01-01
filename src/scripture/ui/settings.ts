/** The choice panel (Esc): what to type, how it looks, what is worn. A native dialog keeps the keyboard inside. */
import { lookOf, type LookKind } from "../data/treasures";
import { loadCatalog, loadLessons, PASSAGE_LEVELS, WORD_LEVELS, type Catalog, type Lesson, type Shelf, type ShelfKind } from "../data/load";
import { CUSTOM, FLEE, SIZES } from "../rules";
import { toWords } from "../sim/texts";
import { toVietnameseWords } from "../sim/vietnamese";
import { TYPING_FX_INTENSITIES, TYPING_FX_INTENSITY_NAMES, TYPING_FX_STYLE_NAMES, TYPING_FX_STYLES } from "../../kit/feedback/typing-fx/settings";
import { practiceOf, practicesOf, READ_RATES, ROWS, TEXT_SIZES, VOLUMES, type Options, type Practice, type Save } from "../store";
import { button, el, setText } from "./dom";
import { MODE_NAMES } from "./quick";
import type { KeySounds } from "./sound";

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

let group = 0;
function choice<T extends string | number>(label: string, items: readonly (readonly [T, string])[], value: T, pick: (value: T) => void): HTMLElement {
  const name = "sa-choice-" + (group += 1);
  return el("fieldset", "sa-choice", el("legend", "", label), ...items.map(([id, text]) => {
    const input = el("input");
    input.type = "radio";
    input.name = name;
    input.value = String(id);
    input.checked = id === value;
    input.addEventListener("change", () => pick(id));
    return el("label", "", input, el("span", "", text));
  }));
}
/** Things that are on or off, each by itself. */
function toggles(label: string, items: readonly (readonly [string, boolean, (on: boolean) => void])[]): HTMLElement {
  return el("fieldset", "sa-choice", el("legend", "", label), ...items.map(([text, on, pick]) => {
    const input = el("input");
    input.type = "checkbox";
    input.checked = on;
    input.addEventListener("change", () => pick(input.checked));
    return el("label", "", input, el("span", "", text));
  }));
}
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
  return el("label", "sa-level", el("span", "", label), select);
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
  return el("label", "sa-level", el("span", "", label), input, el("span", "sa-quiet", min + "–" + max));
}

/** The player's own text: pasting is welcome here, and only here. */
function ownText(save: Save, changed: () => void): HTMLElement {
  const area = el("textarea");
  area.rows = 6;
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
  return el("label", "sa-own", el("span", "", "My text"), area, count);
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
  return el("label", "sa-level", el("span", "", "Key sound"), select);
}

const LOOKS: readonly (readonly [LookKind, string])[] = [["ink", "Ink"], ["caret", "Caret"], ["aura", "Light"], ["title", "Title"]];

const PRACTICE_NAMES: Record<Practice, readonly [string, string]> = {
  copy: ["Copy", ""],
  recall: ["Recall", "Only the meaning is shown. Write the English word; → shows a letter."],
  listen: ["Listen", "Each word is spoken. Write what you hear; ← says it again, → shows a letter."],
  cloze: ["Fill the gaps", "Some words are missing. Their meaning is the clue; → shows a letter."],
  order: ["Order the words", "Put each sentence together from its words."],
};
const TABS = ["Page", "Rules", "Learning", "Sound", "Screen", "Look"] as const;
type Tab = (typeof TABS)[number];
const hint = (text: string) => el("p", "sa-quiet sa-hintline", text);

const SHELF_NAMES: Record<ShelfKind, string> = { topic: "Topic", type: "Word type", grammar: "Grammar" };

export class SettingsPanel {
  readonly dialog = el("dialog", "sa-settings");
  private catalog: Catalog | null = null;
  private lessons: readonly Lesson[] = [];
  private tab: Tab = "Page";

  constructor(private readonly actions: SettingsActions) {
    this.dialog.setAttribute("aria-label", "Settings");
    this.dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      // What is still being edited commits on blur.
      (document.activeElement as HTMLElement | null)?.blur();
      actions.close(false);
    });
    this.dialog.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.target instanceof HTMLButtonElement || (event.target instanceof HTMLTextAreaElement && !event.ctrlKey)) return;
      event.preventDefault();
      // A number still being edited commits on blur.
      (document.activeElement as HTMLElement | null)?.blur();
      this.start();
    });
  }

  get open(): boolean { return this.dialog.open; }

  show(save: Save): void {
    this.tab = "Page";
    this.render(save);
    if (!this.dialog.open) this.dialog.showModal();
    this.dialog.querySelector<HTMLInputElement>("input:checked")?.focus({ preventScroll: true });
    void Promise.all([loadCatalog(), loadLessons()]).then(([catalog, lessons]) => {
      if (!this.open || (catalog === this.catalog && lessons === this.lessons)) return;
      this.catalog = catalog;
      this.lessons = lessons;
      // Only while nothing is being written here.
      if (!(document.activeElement instanceof HTMLTextAreaElement)) this.render(save, true);
    });
  }
  hide(): void { this.dialog.close(); }

  private start(): void {
    const area = this.dialog.querySelector("textarea");
    // Accents count as letters here: an empty English page is caught when it starts.
    if (area !== null && toVietnameseWords(area.value).length === 0) return area.focus();
    this.actions.close(true);
  }

  /** `focus`: put the keyboard back on the control it was on. */
  private render(save: Save, focus = false): void {
    const { options } = save;
    const at = focus ? this.controls().indexOf(document.activeElement as HTMLElement) : -1;
    const top = this.dialog.querySelector(".sa-pane:not([hidden])")?.scrollTop ?? 0;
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
      choice("Language", [["en", "English"], ["vi", "Vietnamese"]] as const, options.textLanguage, (textLanguage) => set({ textLanguage }, true)),
      ownText(save, () => this.actions.changed()),
    ] : options.mode === "passage" ? [level("Passage level", PASSAGE_LEVELS, options.passageLevel, (passageLevel) => set({ passageLevel }))]
      : options.mode === "zen" ? [el("p", "sa-quiet", "An empty page. Nothing is marked wrong and speed earns nothing; each new word pays its letters.")]
        : options.mode === "everyday" ? [
          lesson === undefined ? null : shelf("Lesson", this.lessons.map((item) => ({ id: String(item.id), label: item.id + ". " + item.title, group: "" })), String(lesson.id), (id) => set({ lesson: Number(id) }, true)),
          passage,
        ] : source();
    const vietnamese = options.mode === "everyday" || (options.mode === "custom" && options.textLanguage === "vi");
    const size = options.mode === "time" ? choice("Seconds", SIZES.time.map((n) => [n, String(n)] as const), options.time, (time) => set({ time }))
      : options.mode === "words" ? choice("Words", SIZES.words.map((n) => [n, String(n)] as const), options.words, (words) => set({ words }))
        : null;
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
      ];
    const panes: Record<Tab, readonly (Node | string | null)[]> = {
      Page: [
        choice("Mode", MODE_NAMES.filter(([id]) => id !== "everyday" || this.lessons.length > 0), options.mode, (mode) => set({ mode }, true)),
        size, ...text,
        size === null || practice !== "copy" ? null : toggles("With", [["Punctuation", options.punctuation, (punctuation) => set({ punctuation })], ["Numbers", options.numbers, (numbers) => set({ numbers })]]),
        practices.length < 2 ? null : choice("Practice", practices.map((id) => [id, PRACTICE_NAMES[id][0]] as const), practice, (next) => set({ practice: next }, true)),
        practice === "copy" ? null : hint(PRACTICE_NAMES[practice][1]),
        options.mode === "review" ? hint("Words you slipped on, and words due in your learning record. A full page of them pays 25% more ink.") : null,
      ],
      Rules: [
        ...rules,
        toggles("Also", [["Blind: mistakes show only at the end", options.blind, (blind) => set({ blind })], ["Special page after every three", options.specials, (specials) => set({ specials })]]),
      ],
      Learning: [
        choice("Meaning", [["always", "Under the line"], ["hold", "Hold Ctrl or point"], ["off", "Off"]] as const, options.meaning, (meaning) => set({ meaning })),
        choice("Read aloud", [["off", "Off"], ["word", "Each word"], ["meaning", "Word and meaning"], ["page", "The page"]] as const, options.read, (read) => set({ read }, true)),
        choice("Reading speed", READ_RATES.map((n) => [n, n === 1 ? "Normal" : n < 1 ? "Slow" : "Fast"] as const), options.readRate, (readRate) => set({ readRate })),
        choice("Reading volume", VOLUMES.map((n) => [n, n + "%"] as const), options.readVolume, (readVolume) => set({ readVolume })),
      ],
      Sound: sounds.choices.length < 2 ? [hint("The key sounds are not on this server, so the page is silent.")] : [
        soundChoice(sounds, options.sound, (sound) => { options.sound = sound; this.actions.heard(); }),
        choice("Key volume", VOLUMES.map((n) => [n, n + "%"] as const), options.volume, (volume) => { options.volume = volume; this.actions.heard(); }),
      ],
      Screen: [
        toggles("While typing", [
          ["Speed", options.liveSpeed, (liveSpeed) => set({ liveSpeed })],
          ["Accuracy", options.liveAccuracy, (liveAccuracy) => set({ liveAccuracy })],
          ["Keyboard", options.keyboard, (keyboard) => set({ keyboard })],
          ["Swordsman", options.swordsman, (swordsman) => set({ swordsman }, true)],
        ]),
        options.swordsman ? choice("You run as", [["swordsman", "The swordsman"], ["bandit", "The bandit"]] as const, options.role, (role) => set({ role }, true)) : null,
        options.swordsman && options.role === "bandit" ? choice("The swordsman runs at", [[0, "My usual speed"], [1, "A speed I set"]] as const, options.hunter === 0 ? 0 : 1, (own) => set({ hunter: own === 0 ? 0 : 40 }, true)) : null,
        options.swordsman && options.role === "bandit" && options.hunter > 0 ? level("His speed, WPM", FLEE.wpm[1], options.hunter, (hunter) => set({ hunter }), FLEE.wpm[0]) : null,
        options.swordsman && options.role === "bandit" ? hint("You carry the lady off and the swordsman comes after you. Type fast to stay ahead. A wrong key trips you, and if you stop, he does not. Nothing stands in your way.") : null,
        options.swordsman && options.role === "swordsman" ? toggles("The chase", [["Monsters, traps and the gourd", options.chase, (chase) => set({ chase }, true)]]) : null,
        options.swordsman && options.role === "swordsman" && options.chase ? hint("Type faster than usual to catch the bandit and win the lady back. " + "A yellow word has a monster or a trap at it. Type it right to cut the monster down or to jump the trap. A wrong key at a monster costs a second of a time page, three at most; at a trap it throws you back. Some traps are hidden: watch the road. When the gourd is full, tap Ctrl to drink and run faster.") : null,
        options.swordsman && options.motion === "system" ? el("p", "sa-quiet sa-hintline sa-motion-hint", "In Look, set Motion to Full to animate the swordsman.") : null,
        choice("Rows", ROWS.map((n) => [n, n === 1 ? "One" : "Three"] as const), options.rows, (rows) => set({ rows })),
        choice("Pace caret", [["off", "Off"], ["usual", "My usual speed"], ["best", "My best"]] as const, options.pace, (pace) => set({ pace }, true)),
        options.pace === "off" ? null : hint("A second, pale caret runs ahead at that speed. It needs one finished page of the same kind."),
        toggles("Caret", [["Glides from letter to letter", options.glide, (glide) => set({ glide })]]),
      ],
      Look: [
        choice("Light", [["day", "Day"], ["night", "Night"], ["system", "As system"]] as const, options.theme, (theme) => set({ theme })),
        choice("Line font", [["clean", "Clean"], ["book", "Book"], ["typewriter", "Typewriter"]] as const, options.font, (font) => set({ font })),
        choice("Text size", TEXT_SIZES.map((n) => [n, n + "%"] as const), options.textSize, (textSize) => set({ textSize })),
        choice("Letter effect", TYPING_FX_STYLES.map((id) => [id, TYPING_FX_STYLE_NAMES[id]] as const), options.effect, (effect) => set({ effect })),
        choice("Effect strength", TYPING_FX_INTENSITIES.map((id) => [id, TYPING_FX_INTENSITY_NAMES[id]] as const), options.strength, (strength) => set({ strength })),
        choice("Motion", [["system", "As system"], ["full", "Full"], ["reduce", "Reduced"]] as const, options.motion, (motion) => set({ motion }, true)),
        ...LOOKS.flatMap(([kind, label]) => {
          const owned = save.owned.map(lookOf).filter((look) => look?.kind === kind);
          return owned.length < 2 ? [] : [choice(label, owned.map((look) => [look!.id, look!.name] as const), save.worn[kind], (id) => this.actions.worn(kind, id))];
        }),
      ],
    };
    const tabs = TABS.map((name) => {
      const tab = button("sa-tab", name, () => this.turn(name));
      tab.setAttribute("role", "tab");
      tab.dataset.tab = name;
      return tab;
    });
    const list = el("div", "sa-tabs", ...tabs);
    list.setAttribute("role", "tablist");
    list.setAttribute("aria-orientation", "vertical");
    list.addEventListener("keydown", (event) => {
      const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
      if (step === 0) return;
      event.preventDefault();
      const next = (TABS.indexOf(this.tab) + step + TABS.length) % TABS.length;
      this.turn(TABS[next]!);
      tabs[next]!.focus();
    });
    this.dialog.replaceChildren(
      el("h2", "", "Settings"),
      list,
      ...TABS.map((name) => {
        const pane = el("section", "sa-pane", ...panes[name].filter((part) => part !== null && part !== ""));
        pane.dataset.tab = name;
        pane.setAttribute("role", "tabpanel");
        pane.setAttribute("aria-label", name);
        return pane;
      }),
      el("div", "sa-actions", button("sa-main", "Start", () => this.start()), button("", "Back", () => this.actions.close(false)),
        button("sa-quiet-button", "History", () => this.actions.history()), button("sa-quiet-button", "Game settings", () => this.actions.gameSettings()), button("sa-quiet-button", "Leave", () => this.actions.exit())),
    );
    this.turn(this.tab);
    this.dialog.querySelector(".sa-pane:not([hidden])")!.scrollTop = top;
    if (at >= 0) {
      const controls = this.controls();
      controls[Math.min(at, controls.length - 1)]?.focus({ preventScroll: true });
    }
    // Whatever had the keyboard is gone: without this, Enter and the arrows would go nowhere.
    if (this.dialog.open && !this.dialog.contains(document.activeElement)) this.dialog.querySelector<HTMLElement>(".sa-pane:not([hidden]) input:checked, .sa-main")?.focus({ preventScroll: true });
  }

  private mistakes(options: Options, set: (change: Partial<Options>, again?: boolean) => void): HTMLElement {
    return el("div", "", choice("Mistakes count", [["all", "Every one"], ["once", "Once per letter"], ["forgive", "Only if left wrong"]] as const, options.mistakes, (mistakes) => set({ mistakes }, true)),
      options.mistakes === "all" ? null : hint("This is for the accuracy you see. The ink is still settled by every mistake."));
  }

  /** Shows one tab; the others keep their state. */
  private turn(tab: Tab): void {
    this.tab = tab;
    for (const node of this.dialog.querySelectorAll<HTMLElement>("[data-tab]")) {
      const on = node.dataset.tab === tab;
      if (node.classList.contains("sa-pane")) node.hidden = !on;
      else { node.setAttribute("aria-selected", String(on)); node.tabIndex = on ? 0 : -1; }
    }
  }

  private controls(): HTMLElement[] { return [...this.dialog.querySelectorAll<HTMLElement>(".sa-pane:not([hidden]) :is(input, select, textarea)")]; }
}
