/** The choice panel (Esc): what to type, how it looks, what is worn. A native dialog keeps the keyboard inside. */
import { lookOf, type LookKind } from "../data/treasures";
import { PASSAGE_LEVELS, WORD_LEVELS } from "../data/load";
import { CUSTOM, SIZES } from "../rules";
import { toWords } from "../sim/texts";
import { TEXT_SIZES, VOLUMES, type Options, type Save } from "../store";
import { button, el, setText } from "./dom";
import type { KeySounds } from "./sound";

export interface SettingsActions {
  /** A change that needs no new run is applied at once. */
  changed(): void;
  readonly sounds: KeySounds;
  /** Another key sound or volume: save it and let it be heard. */
  heard(): void;
  worn(kind: LookKind, id: string): void;
  close(start: boolean): void;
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
function level(label: string, max: number, value: number, pick: (value: number) => void): HTMLElement {
  const input = el("input");
  input.type = "number";
  input.min = "1";
  input.max = String(max);
  input.value = String(value);
  input.addEventListener("change", () => {
    const next = Math.min(max, Math.max(1, Math.round(Number(input.value) || 1)));
    input.value = String(next);
    pick(next);
  });
  return el("label", "sa-level", el("span", "", label), input, el("span", "sa-quiet", "1–" + max));
}

/** The player's own text: pasting is welcome here, and only here. */
function ownText(save: Save, changed: () => void): HTMLElement {
  const area = el("textarea");
  area.rows = 6;
  area.maxLength = CUSTOM.chars;
  area.value = save.text;
  area.spellcheck = false;
  area.placeholder = "Write or paste English text";
  const count = el("span", "sa-quiet");
  const tell = () => {
    const words = toWords(area.value).length;
    const accents = /[đĐ]|\p{M}/u.test(area.value.normalize("NFD"));
    setText(count, (words > CUSTOM.words ? "The first " + CUSTOM.words + " of " + words : words) + (words === 1 ? " word" : " words") + (accents ? " · accents are taken off: this page types plain English letters" : ""));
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

export class SettingsPanel {
  readonly dialog = el("dialog", "sa-settings");

  constructor(private readonly actions: SettingsActions) {
    this.dialog.setAttribute("aria-label", "Choose a page");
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
    this.render(save);
    if (!this.dialog.open) this.dialog.showModal();
    this.dialog.querySelector<HTMLInputElement>("input:checked")?.focus();
  }
  hide(): void { this.dialog.close(); }

  private start(): void {
    const area = this.dialog.querySelector("textarea");
    if (area !== null && toWords(area.value).length === 0) return area.focus();
    this.actions.close(true);
  }

  private render(save: Save): void {
    const { options } = save;
    const set = (change: Partial<Options>, again = false) => {
      Object.assign(options, change);
      this.actions.changed();
      if (again) {
        this.render(save);
        this.dialog.querySelector<HTMLInputElement>("input:checked")?.focus();
      }
    };
    const size = options.mode === "time" ? choice("Seconds", SIZES.time.map((n) => [n, String(n)] as const), options.time, (time) => set({ time }))
      : options.mode === "words" ? choice("Words", SIZES.words.map((n) => [n, String(n)] as const), options.words, (words) => set({ words }))
        : null;
    const start = button("sa-main", "Start", () => this.start());
    const { sounds } = this.actions;
    this.dialog.replaceChildren(
      el("h2", "", "Choose a page"),
      choice("Mode", [["time", "Time"], ["words", "Words"], ["passage", "Passage"], ["custom", "My text"], ["review", "Review"]] as const, options.mode, (mode) => set({ mode }, true)),
      size ?? "",
      options.mode === "custom" ? ownText(save, () => this.actions.changed()) : options.mode === "passage" ? level("Passage level", PASSAGE_LEVELS, options.passageLevel, (passageLevel) => set({ passageLevel })) : level("Word level", WORD_LEVELS, options.wordLevel, (wordLevel) => set({ wordLevel })),
      options.mode === "review" ? el("p", "sa-quiet", "Words you slipped on, and words due in your learning record. A full page of them pays 25% more ink.") : "",
      el("hr"),
      choice("Meaning", [["always", "Under the line"], ["hold", "Hold Ctrl or point"], ["off", "Off"]] as const, options.meaning, (meaning) => set({ meaning })),
      ...(sounds.choices.length < 2 ? [] : [
        soundChoice(sounds, options.sound, (sound) => { options.sound = sound; this.actions.heard(); }),
        choice("Key volume", VOLUMES.map((n) => [n, n + "%"] as const), options.volume, (volume) => { options.volume = volume; this.actions.heard(); }),
      ]),
      choice("Text size", TEXT_SIZES.map((n) => [n, n + "%"] as const), options.textSize, (textSize) => set({ textSize })),
      choice("Motion", [["system", "As system"], ["full", "Full"], ["reduce", "Reduced"]] as const, options.motion, (motion) => set({ motion })),
      ...LOOKS.flatMap(([kind, label]) => {
        const owned = save.owned.map(lookOf).filter((look) => look?.kind === kind);
        return owned.length < 2 ? [] : [choice(label, owned.map((look) => [look!.id, look!.name] as const), save.worn[kind], (id) => this.actions.worn(kind, id))];
      }),
      el("div", "sa-actions", start, button("", "Back", () => this.actions.close(false)),
        button("sa-quiet-button", "Game settings", () => this.actions.gameSettings()), button("sa-quiet-button", "Leave", () => this.actions.exit())),
    );
  }
}
