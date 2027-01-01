/** Prep-only slot 4 selection of matches without four slots (talisman mode, older loadouts; ui/skill-loadout.ts has the rest). The app sends the same replayable loadout command as other loadout choices. */
import { paperSheet } from "./paper-ink";
import type { CommandSink, Presenter } from "../app/contracts";
import { skillById, skillIn } from "../content/data/skill-registry";
import type { Slot4Choice, World } from "../content/types";
import { uiScale } from "../kit/ui/tokens";
import { keyFor } from "./settings/model";
import { keyCap } from "./skin";
import { trackFocus } from "./theme/art-css";
import { quyetBand, slot4Bounds } from "./screen-zones";
import { skillAuraStyle } from "./slot-aura";

export const SLOT4_CHOICES: readonly Slot4Choice[] = ["lac-kiem-tran", "nguyet-nhan-lien-hoan", "frost-lance"];

export function createSlot4Choice(host: HTMLElement, send: CommandSink, seat = 0, options?: { keymap?: () => Readonly<Record<string, string>>; art?: boolean; onOpen?: () => void }): Presenter & { readonly isOpen:boolean; close():void } {
  const art = options?.art === true;
  const doc = host.ownerDocument;
  const panel = doc.createElement("fieldset");
  if (art) panel.dataset.themeArt = "panel";
  panel.className = "ic-panel ic-slot4-choice" + (art ? " slot4-art" : "");
  const paper = paperSheet(panel, "skills");
  const trigger = doc.createElement("button");
  trigger.className = "ic-change-skill";
  trigger.type = "button";
  trigger.dataset.keepout = panel.dataset.keepout = "";
  trigger.dataset.tier = "quiet";
  panel.id = "ic-slot4-options";
  trigger.setAttribute("aria-controls", panel.id);
  trigger.setAttribute("aria-expanded", "false");
  trigger.hidden = true;
  trigger.textContent = "Change skill";
  trackFocus(trigger);
  trackFocus(panel);
  const win = doc.defaultView;
  const band = doc.querySelector?.<HTMLElement>("#ic-quyet .ic-bq");
  const slot = band?.querySelector<HTMLElement>('[data-slot="4"]');
  function place(): void {
    if (!win || !band || !slot) return;
    const { innerWidth:w, innerHeight:h } = win;
    const scale = parseFloat(doc.documentElement.style.getPropertyValue("--ic-text-scale")) || 1;
    const top = band.getBoundingClientRect().top || h - quyetBand(w,h,scale * 100);
    doc.documentElement.style.setProperty("--ic-quyet-top", top + "px");
    const cell = slot.getBoundingClientRect();
    trigger.style.width = Math.max(0, Math.min(224, cell.width - 10)) + "px";
    const pos = slot4Bounds(w, top, cell, trigger.offsetHeight, panel.offsetWidth, uiScale(w,h));
    trigger.style.left = pos.center + "px";
    trigger.style.top = pos.buttonTop + "px";
    panel.style.left = pos.panelLeft + "px";
    panel.style.bottom = h - pos.panelBottom + "px";
  }
  const observer = win?.ResizeObserver ? new win.ResizeObserver(place) : null;
  for (const node of [band,slot,trigger,panel]) if (node) observer?.observe(node);
  win?.addEventListener?.("resize",place);
  function close(): void {
    if (panel.hidden) return;
    panel.hidden = true;
    paper.close();
    trigger.setAttribute("aria-expanded","false");
    if (!trigger.hidden) trigger.focus?.();
  }
  function outside(event: Event): void {
    if ((event.target as Element | null)?.closest?.(".kit-qs")) return;
    if (!panel.hidden && !panel.contains(event.target as Node) && !trigger.contains(event.target as Node)) close();
  }
  doc.addEventListener?.("click", outside, true);
  const legend = doc.createElement("legend");
  legend.textContent = "Slot 4";
  panel.append(legend);
  let current: World | null = null;
  const updateKeys: (() => void)[] = [];
  let displayedMap: Readonly<Record<string, string>> | undefined;
  function syncKeys() {
    const map = options?.keymap?.();
    if (map === displayedMap && !panel.hidden) return;
    displayedMap = map;
    updateKeys.forEach(update => update());
  }
  let previousChoice: Slot4Choice | undefined;
  const buttons = SLOT4_CHOICES.map((choice, index) => {
    const { def } = skillById(choice);
    const button = doc.createElement("button");
    button.type = "button";
    button.dataset.tier = "quiet";
    const key = doc.createElement("kbd");
    const copy = doc.createElement("span");
    const name = doc.createElement("strong");
    const cooldown = doc.createElement("small");
    const seconds = def.cooldownMs / 1000;
    name.textContent = def.name;
    cooldown.textContent = "Base cooldown " + seconds + " s";
    copy.append(name, cooldown);
    updateKeys.push(() => {
      const action = (["item-1", "item-2", "item-3"] as const)[index]!;
      key.textContent = keyCap(keyFor(action, displayedMap ?? {}));
      button.setAttribute("aria-label", def.name + ", base cooldown " + seconds + " seconds, key " + key.textContent);
    });
    const icon = doc.createElement("img");
    icon.src = skillAuraStyle(choice).icon;
    icon.alt = "";
    icon.width = icon.height = 42;
    button.append(key, icon, copy);
    button.addEventListener("click", () => {
      if (current?.phase !== "prep" || panel.hidden) return;
      const loadout = current.seats[seat]?.loadout;
      if (loadout === undefined) return;
      send({ type: "loadout", seat, guard: loadout.guard, tamPhap: loadout.tamPhap, slot4: choice });
      close();
    });
    if (art) {
      const card = doc.createElement("span");
      card.className = "slot4-card";
      card.append(button);
      panel.append(card);
    } else panel.append(button);
    return button;
  });
  panel.addEventListener("keydown", event => {
    if (event.code !== "Tab" || event.ctrlKey || event.metaKey || event.altKey) return;
    const current = buttons.findIndex(button => button === doc.activeElement);
    event.preventDefault();
    buttons[(current + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
  });
  trigger.addEventListener("click", () => {
    if (current?.phase !== "prep") return;
    if (!panel.hidden) return close();
    options?.onOpen?.();
    syncKeys();
    paper.open();
    panel.hidden = false;
    trigger.setAttribute("aria-expanded","true");
    place();
    buttons.find(b => b.getAttribute("aria-pressed") === "true")?.focus?.();
  });
  host.append(trigger, panel);
  panel.hidden = true;
  return {
    close,
    get isOpen() { return !panel.hidden; },
    onEvents() {},
    frame(world): void {
      current = world;
      const entering = trigger.hidden && world.phase === "prep";
      if (trigger.hidden !== (world.phase !== "prep")) trigger.hidden = world.phase !== "prep";
      if (trigger.hidden) close();
      if (!panel.hidden) syncKeys();
      if (entering) place();
      const choice = skillIn(world.seats[seat]?.loadout ?? {}, 4).id as Slot4Choice;
      if (choice === previousChoice) return;
      previousChoice = choice;
      buttons.forEach((button, index) => {
        const chosen = SLOT4_CHOICES[index] === choice;
        button.setAttribute("aria-pressed", String(chosen));
      });
    },
    dispose(): void {
      observer?.disconnect();
      win?.removeEventListener?.("resize",place);
      doc.removeEventListener?.("click",outside,true);
      current = null; trigger.remove(); panel.remove();
    },
  };
}
