/**
 * The picker of the four priority slots (owner 22/12/2026): four slot cards,
 * below them every skill of the registry; click a slot, then a skill. A skill
 * that sits in another slot changes places with this one's. Prep only; the app
 * stops the loop while it is open and takes every key through `KeyPanel`
 * (initials, arrows, Enter, Space, Esc; Tab in app.ts), so no letter, item key or Enter
 * reaches the match. The app sends the replayable command and saves the pick
 * after the sim took it (`onPick`). Adding a skill needs no change here.
 */
import type { Presenter } from "../app/contracts";
import type { KeyPanel } from "../app/input-router";
import type { LoadoutV1 } from "../app/skill-loadout";
import { BASE_SKILLS, PRIORITY_SLOTS, SKILL_REGISTRY, skillCooldownMs, visibleSkills } from "../content/data/skill-registry";
import { SOULS, soulCost } from "../content/data/souls";
import { SIM, matchMode, type KeyAction } from "../content/rules";
import type { PrioritySlot, SkillEntry, SkillId, World } from "../content/types";
import { uiScale } from "../kit/ui/tokens";
import { quyetBand, slot4Bounds } from "./screen-zones";
import { el, keyCap, motionReduced, setShown, setText } from "./skin";
import { elements, previewFilm, previewStill, skillDescription, skillElements, type ElementKey, type SkillElements } from "./skill-book";
import { skillRange } from "./skill-range";
import { SlotAura, skillAuraStyle } from "./slot-aura";
import { trackFocus, watchScrollEdges } from "./theme/art-css";

// ── View model (pure) ───────────────────────────────────────────────────────

export interface PickerSkill {
  readonly entry: SkillEntry;
  /** Where it sits now, or null (only in the list). */
  readonly slot: PrioritySlot | null;
  /** Cost in souls, cooldown or energy requirement. */
  readonly cost: string;
  /** Entered by itself and not looked at yet. */
  readonly fresh: boolean;
}
export interface PickerView {
  readonly slots: readonly PickerSkill[];
  readonly skills: readonly PickerSkill[];
  /** "New skill: Myriad Swords, now in slot 5". */
  readonly news: readonly string[];
  readonly warnings: readonly string[];
}

export const PICKER_HINT = "Pick a slot, then a skill.";
export const NO_GUARD = "You have no guard skill.";
export const SHARED_ENERGY = "These skills share one energy bar.";

/** Slot identifiers stay unchanged in commands, saved picks and DOM lookup keys. */
const displaySlot = (slot: PrioritySlot, souls: boolean) => souls ? slot - 1 : slot;
export interface SkillNews { name: string; slot: number }
export function newSkills(save: LoadoutV1, souls: boolean, registry: readonly SkillEntry[] = SKILL_REGISTRY): SkillNews[] {
  return save.unviewed.flatMap(id => {
    const slot = PRIORITY_SLOTS[save.slots.findIndex(s => s.id === id)];
    const entry = registry.find(row => row.id === id);
    return !slot || !entry ? [] : [{ name: entry.def.name, slot: displaySlot(slot, souls) }];
  }).slice(0, 3);
}
export const skillLine = ({ name, slot }: SkillNews) => "New skill: " + name + ", now in slot " + slot;

export function pickerView(save: LoadoutV1, survival: boolean, registry: readonly SkillEntry[] = SKILL_REGISTRY, souls = false): PickerView {
  const row = (entry: SkillEntry): PickerSkill => {
    const at = save.slots.findIndex((slot) => slot.id === entry.id);
    return {
      entry,
      slot: PRIORITY_SLOTS[at] ?? null,
      cost: souls ? soulCost(entry) + " souls"
        : entry.role === "energy" ? "Uses full energy" : "Cooldown " + skillCooldownMs(entry, survival) / 1000 + " s",
      fresh: save.unviewed.includes(entry.id),
    };
  };
  const skills = pickerGroups(registry).flatMap(group => group.entries.map(row));
  const slots = save.slots.map((slot) => skills.find((skill) => skill.entry.id === slot.id)!);
  const count = (role: SkillEntry["role"]): number => slots.filter((skill) => skill.entry.role === role).length;
  return {
    slots, skills, news: newSkills(save, souls, registry).map(skillLine),
    warnings: [...(count("guard") === 0 ? [NO_GUARD] : []), ...(!souls && count("energy") > 1 ? [SHARED_ENERGY] : [])],
  };
}

const roles = { attack: "Attack", guard: "Guard", energy: "Energy" } as const;

/** Newest first in each role, preserving registry order for ties. The headings and arrow keys use the same groups. */
export function pickerGroups(registry: readonly SkillEntry[] = SKILL_REGISTRY) {
  const entries = visibleSkills(registry);
  return (Object.keys(roles) as SkillEntry["role"][]).map(role => ({
    role, entries: entries.filter(entry => entry.role === role).sort((a, b) => b.addedOn.localeCompare(a.addedOn)),
  })).filter(group => group.entries.length);
}

export function pickerColumns(width: number, ui: number, textScale = 1): number {
  // The book side of the panel, less the role column and frame.
  const room = width * .63 - 130 * ui;
  return Math.max(1, Math.min(3, Math.floor(room / Math.max(208, 260 * ui * textScale))));
}

/** Flattened button indices, starting with the four slot cards. A new role always starts a row. */
export function pickerStep(at: number, action: KeyAction, groups: readonly number[], columns: number): number {
  if (at < 0) return 0;
  const rows = [PRIORITY_SLOTS.length];
  for (const count of groups) {
    for (let left = count; left > 0; left -= columns) rows.push(Math.min(left, columns));
  }
  if (action === "arrow-left") return Math.max(0, at - 1);
  if (action === "arrow-right") return Math.min(rows.reduce((sum, n) => sum + n, 0) - 1, at + 1);
  let start = 0;
  for (const [i, length] of rows.entries()) {
    if (at < start + length) {
      const col = at - start;
      const prev = rows[i - 1], next = rows[i + 1];
      if (action === "arrow-down" && next) return start + length + Math.min(col, next - 1);
      if (action === "arrow-up" && prev) return start - prev + Math.min(col, prev - 1);
      break;
    }
    start += length;
  }
  return at;
}

function resultText(id: PrioritySlot, previous: SkillEntry, choice: PickerSkill, souls: boolean): string {
  const slot = displaySlot(id, souls);
  const name = choice.entry.def.name;
  if (choice.slot === id) return name + " is already in slot " + slot + ".";
  if (choice.slot !== null) return "Swapped. " + name + " is in slot " + slot + ". " + previous.def.name + " is in slot " + displaySlot(choice.slot, souls) + ".";
  return name + " replaced " + previous.def.name + " in slot " + slot + ". " + previous.def.name + " stays in the list.";
}

// ── The panel ───────────────────────────────────────────────────────────────

import { paperSheet, type PaperRoute } from "./paper-ink";

export interface SkillLoadoutOptions {
  readonly onMenuSound?: (name: "hover" | "select" | "equip" | "open" | "close" | "sub-tab") => void;
  readonly route?: PaperRoute;
  /** The choice as it stands (app-owned; a new object after each accepted pick). */
  readonly save: () => LoadoutV1;
  /** Sends the pick; false when the sim did not take it. */
  readonly onPick: (slot: PrioritySlot, id: SkillId) => boolean;
  readonly onOpen?: () => void;
  readonly onClose?: () => void;
  readonly registry?: readonly SkillEntry[];
  readonly elements?: SkillElements;
}
export type SkillLoadoutPresenter = Presenter & KeyPanel & { close(): void };

interface SkillCard { readonly entry: SkillEntry; readonly button: HTMLButtonElement; readonly where: HTMLElement; readonly fresh: HTMLElement }
interface SlotCard { readonly number: HTMLElement; readonly slot: PrioritySlot; readonly button: HTMLButtonElement; readonly art: HTMLElement; readonly name: HTMLElement; readonly cost: HTMLElement; readonly fresh: HTMLElement }

export function createSkillLoadout(host: HTMLElement, options: SkillLoadoutOptions): SkillLoadoutPresenter {
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const registry = options.registry ?? SKILL_REGISTRY;

  const trigger = el(doc, "button", "ic-change-skill");
  trigger.type = "button";
  trigger.dataset.tier = "quiet";
  trigger.dataset.keepout = "";
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-expanded", "false");
  trigger.hidden = true;
  const triggerNew = el(doc, "span", "ic-loadout__new", "New");
  triggerNew.hidden = true;
  trigger.append(el(doc, "span", "", "Change skill"), triggerNew);

  const panel = el(doc, "section", "ic-panel ic-loadout");
  panel.id = "ic-loadout";
  const paper = paperSheet(panel, "skills", options.route);
  panel.dataset.keepout = "";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "ic-loadout-title");
  panel.hidden = true;
  trigger.setAttribute("aria-controls", panel.id);
  const title = el(doc, "h2", "ic-loadout__title", "Skills");
  title.id = "ic-loadout-title";
  const slotRow = el(doc, "div", "ic-loadout__slots");
  slotRow.setAttribute("role", "group");
  slotRow.setAttribute("aria-label", "Your four skills");
  const message = el(doc, "p", "ic-loadout__hint", PICKER_HINT);
  message.setAttribute("role", "status");
  const warning = el(doc, "p", "ic-loadout__warning");
  const head = el(doc, "div", "ic-loadout__head");
  const done = el(doc, "button", "ic-loadout__done");
  done.type = "button";
  done.dataset.tier = "secondary";
  done.append(doc.createTextNode("Done "), el(doc, "kbd", "ic-key", keyCap("Escape")));
  head.append(title, message, done);
  const book = el(doc, "div", "ic-loadout__book");
  const filters = el(doc, "div", "ic-loadout__filters");
  filters.setAttribute("role", "group");
  filters.setAttribute("aria-label", "Filter by element");
  const total = el(doc, "span", "ic-loadout__total");
  total.setAttribute("aria-live", "polite");
  const grid = el(doc, "div", "ic-loadout__grid");
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "All skills");
  const body = el(doc, "div", "ic-loadout__body");
  const details = el(doc, "aside", "ic-loadout__details");
  const portrait = el(doc, "img");
  portrait.alt = "";
  const media = el(doc, "div", "ic-loadout__media");
  const still = el(doc, "img", "ic-loadout__still");
  still.alt = "";
  still.width = 480;
  still.height = 270;
  still.hidden = true;
  still.addEventListener("error", () => { still.hidden = true; });
  media.append(still);
  const summary = el(doc, "div", "ic-loadout__summary");
  const caption = el(doc, "div");
  const meta = el(doc, "div", "ic-loadout__line");
  const fresh = el(doc, "span", "ic-loadout__new", "New");
  const role = el(doc, "span", "ic-loadout__role");
  const name = el(doc, "h3");
  const blurb = el(doc, "p");
  const cost = el(doc, "strong");
  const range = el(doc, "span");
  const action = el(doc, "div", "ic-loadout__action");
  action.setAttribute("aria-live", "polite");
  meta.append(role, fresh);
  caption.append(meta, name);
  summary.append(portrait, caption);
  details.append(media, summary, blurb, range, cost, action);
  book.append(filters, grid);
  body.append(book, details);
  const fixed = el(doc, "div", "pi-fixed");
  const sword = BASE_SKILLS.find(entry => entry.id === "ngu-kiem-quyet");
  if (sword) {
    const icon = el(doc, "img");
    icon.src = skillAuraStyle(sword).icon;
    icon.alt = "";
    fixed.append(icon, el(doc, "span", "", "1 · Fixed"), el(doc, "strong", "", sword.def.name));
  }
  slotRow.append(fixed);
  panel.append(head, slotRow, body, warning);
  const categories = options.elements ?? skillElements;

  let world: World | null = null;
  const number = (slot: PrioritySlot) => displaySlot(slot, !!world?.souls);
  let selected: PrioritySlot | null = null;
  let note = "";
  let columns = 3;
  let view: PickerView;
  let previewId: SkillId | undefined;

  // Keep the still in place until the first frame. A quick pass with the
  // arrows should neither open a decoder nor fetch the next movie.
  let movie: HTMLVideoElement | undefined;
  let pending: number | undefined;
  function stopFilm(): void {
    win?.clearTimeout(pending);
    pending = undefined;
    if (!movie) return;
    movie.pause();
    movie.removeAttribute("src");
    movie.load();
    movie.remove();
    movie = undefined;
  }

  function updateFilm(): void {
    stopFilm();
    const src = previewId && previewFilm(previewId);
    if (!win || !src || panel.hidden || motionReduced(doc.documentElement)) return;
    pending = win.setTimeout(() => {
      const clip = el(doc, "video");
      movie = clip;
      clip.muted = true;
      clip.playsInline = true;
      clip.loop = true;
      clip.hidden = true;
      clip.setAttribute("aria-hidden", "true");
      clip.addEventListener("playing", () => { clip.hidden = false; }, { once: true });
      const fallback = () => { if (movie === clip) stopFilm(); };
      clip.addEventListener("error", fallback, { once: true });
      media.append(clip);
      clip.src = src;
      clip.play().catch(fallback);
    }, 100);
  }
  const motion = win?.MutationObserver ? new win.MutationObserver(updateFilm) : null;

  function preview(skill: PickerSkill): void {
    const { entry } = skill;
    if (previewId !== entry.id) {
      previewId = entry.id;
      for (const item of skillCards) item.button.classList.toggle("is-chosen", item.entry.id === entry.id);
      updateFilm();
    }
    const src = skillAuraStyle(entry).icon;
    if (portrait.getAttribute("src") !== src) portrait.src = src;
    const frame = previewStill(entry.id);
    if ((frame ?? null) !== still.getAttribute("src")) {
      if (frame) still.src = frame;
      else still.removeAttribute("src");
      still.hidden = !frame;
    }
    setShown(fresh, skill.fresh);
    const element = categories[entry.id];
    setText(role, roles[entry.role] + (element ? " · " + element : ""));
    setText(name, entry.def.name);
    setText(blurb, skillDescription(entry));
    if (world?.souls) {
      const guard = entry.role === "guard" ? " · " + SOULS.guardCooldownTicks / SIM.tickHz + " s guard cooldown" : "";
      setText(cost, skill.cost + " · " + SOULS.cooldownTicks / SIM.tickHz + " s shared cooldown" + guard);
    } else {
      setText(cost, entry.role === "energy" ? "Uses full energy · No cooldown" : skill.cost + " · No energy cost");
    }
    setText(range, "Range · " + skillRange(entry.def.effect, world));
    const target = selected === null ? undefined : view.slots[selected - 2]!.entry.def.name;
    setText(action, selected === null
      ? (skill.slot ? "Equipped in slot " + number(skill.slot) : "Select a slot to equip this skill.")
      : skill.slot === selected ? "Already in slot " + number(selected)
      : skill.slot ? "Swap slot " + number(skill.slot) + " with " + target + " in slot " + number(selected)
      : "Replace " + target + " in slot " + number(selected));
  }

  function inspect(button: HTMLButtonElement, read: () => PickerSkill): void {
    const show = () => {
      if (!panel.hidden) preview(read());
    };
    button.addEventListener("mouseenter", show);
    button.addEventListener("focus", show);
  }
  let drawn: readonly unknown[] = [];
  let aura: SlotAura | null = null;
  let openedByKey = false;

  const card = (className: string): HTMLButtonElement => {
    const button = el(doc, "button", className);
    button.type = "button";
    button.dataset.tier = "quiet";
    return button;
  };
  const badge = (): HTMLElement => {
    const node = el(doc, "span", "ic-loadout__new", "New");
    node.hidden = true;
    return node;
  };

  const slotCards: readonly SlotCard[] = PRIORITY_SLOTS.map((slot) => {
    const button = card("ic-loadout__slot");
    button.dataset.pickSlot = String(slot);
    const art = el(doc, "span", "ic-loadout__art");
    const copy = el(doc, "span", "ic-loadout__copy");
    const name = el(doc, "strong"), cost = el(doc, "small"), fresh = badge();
    const line = el(doc, "span", "ic-loadout__line");
    const number = el(doc, "span", "ic-loadout__no");
    line.append(number, fresh);
    copy.append(line, name, cost);
    button.append(art, copy);
    inspect(button, () => view.slots[slot - 2]!);
    button.addEventListener("click", (event) => chooseSlot(slot, event.detail === 0));
    slotRow.append(button);
    return { slot, button, art, name, cost, fresh, number };
  });
  const groups = pickerGroups(registry);
  let counts = groups.map(group => group.entries.length);
  // The closed book needs only the equipped trigger. Fetch its catalogue on first open.
  const bookIcons = new Map<HTMLImageElement, string>();
  const skillCards: SkillCard[] = [];
  const sections: HTMLElement[] = [];
  for (const group of groups) {
    const section = el(doc, "div", "ic-loadout__group");
    const heading = el(doc, "h3", "ic-loadout__role", roles[group.role]);
    heading.id = "ic-loadout-" + group.role;
    section.setAttribute("role", "group");
    section.setAttribute("aria-labelledby", heading.id);
    section.append(heading);
    for (const entry of group.entries) {
      const button = card("ic-loadout__skill");
      button.dataset.pickSkill = entry.id;
      const icon = el(doc, "img");
      icon.alt = "";
      icon.decoding = "async";
      bookIcons.set(icon, skillAuraStyle(entry).icon);
      const copy = el(doc, "span", "ic-loadout__copy");
      const where = el(doc, "span", "ic-loadout__where"), fresh = badge();
      const line = el(doc, "span", "ic-loadout__line");
      line.append(where, fresh);
      copy.append(el(doc, "strong", "", entry.def.name), line);
      button.append(icon, copy);
      const index = skillCards.length;
      inspect(button, () => view.skills[index]!);
      button.addEventListener("click", (event) => chooseSkill(view.skills[index]!, event.detail === 0));
      section.append(button);
      skillCards.push({ entry, button, where, fresh });
    }
    sections.push(section);
    grid.append(section);
  }
  // Filter existing cards in place. Their indexes in view.skills never change.
  let visible = skillCards;
  const filterButtons: HTMLButtonElement[] = [];
  const available = elements.filter(key => skillCards.some(item => categories[item.entry.id] === key));
  for (const key of ["all" as const, ...available]) {
    const button = card("ic-loadout__filter");
    button.dataset.element = key;
    const label = key.charAt(0).toUpperCase() + key.slice(1);
    button.setAttribute("aria-label", label);
    button.textContent = label;
    button.addEventListener("click", () => { options.onMenuSound?.("sub-tab"); filterBy(key); });
    filters.append(button);
    filterButtons.push(button);
  }
  const newFilter = card("ic-loadout__filter ic-loadout__recent");
  newFilter.dataset.element = "new";
  const newLabel = badge();
  newLabel.hidden = false;
  newFilter.append(newLabel);
  newFilter.addEventListener("click", () => { options.onMenuSound?.("sub-tab"); filterBy("new"); });
  filterButtons.push(newFilter);
  filters.append(newFilter, total);

  function layoutRows(): void {
    sections.forEach((section, i) => {
      section.hidden = counts[i] === 0;
      section.style.setProperty("--rows", String(Math.ceil(counts[i]! / columns)));
    });
  }

  function filterBy(key: ElementKey | "all" | "new"): void {
    for (const button of filterButtons) button.setAttribute("aria-pressed", String(button.dataset.element === key));
    visible = skillCards.filter((item, index) => {
      item.button.hidden = key === "new" ? !view.skills[index]!.fresh
        : key !== "all" && categories[item.entry.id] !== key;
      return !item.button.hidden;
    });
    counts = groups.map(group => visible.filter(item => item.entry.role === group.role).length);
    layoutRows();
    grid.setAttribute("aria-label", key === "all" ? "All skills" : "Skills · " + key);
    setText(total, visible.length + (visible.length === 1 ? " skill" : " skills"));
    grid.scrollTop = 0;
    const first = visible[0];
    if (first && !panel.hidden) preview(view.skills[skillCards.indexOf(first)]!);
  }

  const buttons = (): readonly HTMLButtonElement[] => [...slotCards.map((item) => item.button), ...visible.map((item) => item.button)];
  const focus = (button: HTMLButtonElement | undefined): void => {
    button?.focus({ preventScroll: true });
    if (button && grid.contains(button)) button.scrollIntoView?.({ block: "nearest", behavior: "instant" });
  };

  function chooseSlot(slot: PrioritySlot, byKey: boolean): void {
    options.onMenuSound?.("select");
    selected = slot;
    note = "";
    draw();
    // Keys go on to the list: the next Enter picks.
    if (byKey) focus((visible.find((item) => item.button.dataset.slot === undefined) ?? visible[0])?.button);
  }
  function chooseSkill(choice: PickerSkill, byKey: boolean): void {
    if (world?.phase !== "prep" || panel.hidden) return;
    if (selected === null) {
      // No slot yet: a skill in use shows its own; any other asks for one.
      options.onMenuSound?.("select");
      selected = choice.slot;
      note = "";
      draw();
      message.classList.toggle("is-asking", selected === null);
      return;
    }
    const slot = selected;
    const before = view.slots[slot - 2]!.entry;
    const accepted = options.onPick(slot, choice.entry.id);
    if (accepted) options.onMenuSound?.("equip");
    note = accepted ? resultText(slot, before, choice, !!world.souls) : "Skill did not change. Try again.";
    draw();
    if (byKey) focus(slotCards.find((item) => item.slot === slot)?.button);
  }

  function draw(): void {
    if (world === null) return;
    const save = options.save();
    fixed.hidden = !!world.souls || !sword;
    const survival = matchMode(world.header ?? {}) === "survival";
    const key = [save, survival, !!world.souls, selected, note];
    if (key.every((value, index) => value === drawn[index]) && drawn.length > 0) return;
    drawn = key;
    view = pickerView(save, survival, registry, !!world.souls);
    const freshCount = view.skills.filter(skill => skill.fresh).length;
    setShown(triggerNew, freshCount > 0);
    setShown(newFilter, freshCount > 0);
    setText(newLabel, "New " + freshCount);
    slotCards.forEach((item, index) => {
      const { entry, cost, fresh } = view.slots[index]!;
      setText(item.number, "Slot " + number(item.slot));
      setText(item.name, entry.def.name);
      setText(item.cost, cost);
      setShown(item.fresh, fresh);
      item.button.setAttribute("aria-pressed", String(item.slot === selected));
      item.button.setAttribute("aria-label", "Slot " + number(item.slot) + ": " + entry.def.name + ". " + cost + (fresh ? ". New" : ""));
      aura?.update(item.slot, entry, false, true);
    });
    skillCards.forEach((item, index) => {
      const { entry, cost, slot, fresh } = view.skills[index]!;
      setText(item.where, slot === null ? "" : "In slot " + number(slot));
      setShown(item.fresh, fresh);
      if (slot === null) delete item.button.dataset.slot;
      else item.button.dataset.slot = String(slot);
      item.button.setAttribute("aria-pressed", String(slot !== null && slot === selected));
      item.button.setAttribute("aria-label", entry.def.name + ". " + roles[entry.role] + ". " + cost + ". " + skillRange(entry.def.effect, world) + (slot === null ? "" : ". In slot " + number(slot)) + (fresh ? ". New" : "") + ". " + skillDescription(entry));
    });
    message.classList.toggle("is-asking", false);
    const hint = selected === null ? PICKER_HINT : "Pick a skill for slot " + number(selected) + ". Use arrows or type the first letter.";
    setText(message, note || (selected === null && view.news.length === 1 ? view.news[0] + ". " : "") + hint);
    if (!panel.hidden) preview(view.skills.find(skill => skill.entry.id === previewId) ?? view.slots[0]!);
    setText(warning, view.warnings.join(" "));
  }

  function place(): void {
    const band = doc.querySelector?.<HTMLElement>("#ic-quyet .ic-bq");
    const cell = band?.querySelector<HTMLElement>('[data-slot="4"]');
    if (!win) return;
    const { innerWidth: w, innerHeight: h } = win;
    const textScale = parseFloat(doc.documentElement.style.getPropertyValue("--ic-text-scale")) || 1;
    const ui = uiScale(w, h);
    const top = band?.getBoundingClientRect().top || h - (band ? quyetBand(w, h, textScale * 100) : 8);
    doc.documentElement.style.setProperty("--ic-quyet-top", top + "px");
    const width = Math.min(w * 0.96, Math.max(1500 * ui, w * 0.84));
    if (cell) {
      const box = cell.getBoundingClientRect();
      trigger.style.maxWidth = Math.min(w - 16, 224 * textScale) + "px";
      const at = slot4Bounds(w, top, box, trigger.offsetHeight, width, ui);
      trigger.style.left = at.center + "px";
      trigger.style.top = at.buttonTop + "px";
    }
    // Keep the same row boundaries for CSS and arrow navigation.
    columns = Math.min(7, Math.max(3, Math.floor(7 * Math.min(1, w / h * 9 / 16))));
    panel.style.setProperty("--loadout-cols", String(columns));
    grid.dataset.columns = String(columns);
    layoutRows();
    if (!panel.hidden && grid.contains(doc.activeElement)) doc.activeElement?.scrollIntoView?.({ block: "nearest" });
  }

  function open(): void {
    if (world?.phase !== "prep" || !panel.hidden) return;
    options.onMenuSound?.("open");
    options.onOpen?.();
    for (const [icon, src] of bookIcons) icon.src = src;
    bookIcons.clear();
    selected = null;
    previewId = undefined;
    note = "";
    drawn = [];
    aura = new SlotAura(doc);
    aura.setReducedMotion(motionReduced(doc.documentElement));
    const save = options.save();
    slotCards.forEach((item, index) => {
      const entry = registry.find((row) => row.id === save.slots[index]!.id);
      if (entry !== undefined) item.art.replaceChildren(aura!.add(item.slot, entry));
    });
    filterBy("all");
    place();
    paper.open();
    panel.hidden = false;
    motion?.observe(doc.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    trigger.setAttribute("aria-expanded", "true");
    draw();
    focus(slotCards[0]?.button);
  }
  function hide(): boolean {
    if (panel.hidden) return false;
    panel.hidden = true;
    paper.close();
    motion?.disconnect();
    stopFilm();
    aura?.dispose();
    aura = null;
    slotCards.forEach((item) => item.art.replaceChildren());
    trigger.setAttribute("aria-expanded", "false");
    return true;
  }
  function close(): void {
    if (!hide()) return;
    // A mouse player's next Enter starts the match; only the keyboard goes back to the button.
    if (openedByKey && !trigger.hidden) trigger.focus();
    else (doc.activeElement as HTMLElement | null)?.blur?.();
    options.onMenuSound?.("close");
    options.onClose?.();
    draw();
  }
  const outside = (event: Event): void => {
    if ((event.target as Element | null)?.closest?.(".kit-qs")) return;
    if (!panel.hidden && !panel.contains(event.target as Node) && !trigger.contains(event.target as Node)) {
      openedByKey = false;
      close();
    }
  };

  trigger.addEventListener("click", (event) => {
    openedByKey = event.detail === 0;
    if (!panel.hidden) return close();
    open();
  });
  done.addEventListener("click", event => {
    if (event.detail) openedByKey = false;
    close();
  });
  doc.addEventListener?.("click", outside, true);
  win?.addEventListener?.("resize", place);
  const observer = win?.ResizeObserver ? new win.ResizeObserver(place) : null;
  const band = doc.querySelector?.<HTMLElement>("#ic-quyet .ic-bq");
  for (const node of [band, band?.querySelector('[data-slot="4"]'), trigger]) if (node) observer?.observe(node);
  trackFocus(trigger);
  trackFocus(panel);
  const unwatch = watchScrollEdges(grid);
  host.append(trigger, panel);

  return {
    close,
    get isOpen() { return !panel.hidden; },
    handleLetter(letter: string): boolean {
      if (panel.hidden) return false;
      const matches = visible.filter(({ entry }) => entry.def.name.toLowerCase().startsWith(letter.toLowerCase()));
      const at = matches.findIndex(item => item.button === doc.activeElement);
      if (matches.length) {
        options.onMenuSound?.("hover");
        focus(matches[(at + 1) % matches.length]!.button);
      }
      return true;
    },
    handleAction(action: KeyAction): boolean {
      if (panel.hidden) return false;
      const active = doc.activeElement as HTMLButtonElement | null;
      if (action === "escape") close();
      else if (action === "enter" || action === "ultimate") {
        if (active !== null && panel.contains(active)) active.click();
        else focus(slotCards[0]?.button);
      } else if (action.startsWith("arrow-")) {
        const list = buttons();
        const filter = filterButtons.indexOf(active!);
        if (filter >= 0) {
          if (action === "arrow-down") focus(visible[0]?.button);
          else if (action === "arrow-up") focus(slotCards[(selected ?? 2) - 2]?.button);
          else focus(filterButtons[filter + (action === "arrow-left" ? -1 : 1)]);
        } else focus(active === done ? list[list.length - 1] : list[pickerStep(list.indexOf(active!), action, counts, columns)]);
      }
      return true;
    },
    onEvents() {},
    frame(next: World): void {
      world = next;
      const prep = next.phase === "prep";
      const entering = trigger.hidden && prep;
      if (trigger.hidden === prep) trigger.hidden = !prep;
      if (!prep) close();
      draw();
      if (entering) place();
    },
    dispose(): void {
      hide();
      observer?.disconnect();
      unwatch?.();
      win?.removeEventListener?.("resize", place);
      doc.removeEventListener?.("click", outside, true);
      world = null;
      trigger.remove();
      panel.remove();
    },
  };
}
