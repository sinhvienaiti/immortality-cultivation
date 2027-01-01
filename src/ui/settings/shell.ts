import type { PaperRoute } from "../paper-ink";
import { slideTab } from "../cloud-glass";
import { QUICK_PREVIEW_THROTTLE_MS, type QuickSettingsOptions, type QuickValue } from "../../kit/ui/quick-settings";
import { createKeyedThrottle } from "../../kit/ui/quick-settings/logic";
import { bindingsFor } from "../../app/input-router";
import { CALM, LIVELY, WORD_ELEMENTS, type SettingsV1, type LetterEffectSetting } from "../../app/storage";
import type { Preset } from "../../content/types";
import { keyLegend, menuIcon } from "../key-legend";
import { el, keyCap } from "../skin";
import { rankMark, RANKS } from "../theme/rank";
import { watchScrollEdges } from "../theme/art-css";
import { ACTION_LABELS, ControlsModel, keyFor, type Keymap } from "./model";
import { cycle, difficulty, rows, TABS, type Row, type Tab } from "./rows";
import { wordPreview } from "./preview";

export interface GameOptions extends QuickSettingsOptions {
  route?: PaperRoute;
  readSettings?: () => SettingsV1;
  souls?: () => boolean;
  onKeys?: (map: Keymap) => void;
  onPace?: () => void;
  paceWpm?: () => number | undefined;
  onDifficulty?: (preset: Preset) => void;
  onBack?: () => void;
  onLetterDeparture?: (effect: LetterEffectSetting) => void;
}

export function mountShell(host: HTMLElement, options: GameOptions, initial: Tab, fromPause: boolean,
  mountTheme: (box: HTMLElement) => void, refresh: () => void, leave: () => void) {
  const doc = host.ownerDocument;
  const root = el(doc,"div","ic-settings");
  const rail = el(doc,"div","ic-rail cg-tabs");
  rail.setAttribute("role","tablist");
  rail.setAttribute("aria-orientation","horizontal");
  const content = el(doc,"div","ic-content");
  content.setAttribute("role","tabpanel");
  content.id = "ic-settings-content";
  const card = el(doc,"aside","ic-preview");
  const status = el(doc,"div","ic-menu__hint");
  status.setAttribute("role","status");
  const legend = el(doc,"div","ic-legend");
  root.append(rail,content,card,status,legend);
  host.append(root);
  const unwatch = watchScrollEdges(content);
  const read = () => options.readSettings?.();
  const map = () => read()?.keymap ?? {};
  const live = (typeof options.context === "function" ? options.context() : options.context) !== "title";
  const audio = createKeyedThrottle(group=>options.onPreview?.(group), QUICK_PREVIEW_THROTTLE_MS);
  const keys = new ControlsModel(()=>({keymap:map()}), keymap=>{ options.onKeys?.(keymap); refresh(); }, options.souls?.());
  let preview: ReturnType<typeof wordPreview> | undefined;
  let tab = initial;
  let list: Row | undefined;
  const tabs = Object.keys(TABS) as Tab[];
  const value = (id: string) => {
    const settings = read();
    if (id === "preset") return settings?.preset ?? "balanced";
    if (id === "motion") return settings?.motion ?? "system";
    if (id === "quality" && settings) return settings.quality ?? "";
    return options.getValues()[id] ?? settings?.[id as keyof SettingsV1] ?? "";
  };
  function describe(row: Row, choice?: string) {
    preview?.stop();
    const current = choice ?? String(value(row.id));
    const info = row.id === "wordElement" && live && options.souls?.() ? row.description + " Starts next battle." :
      row.id === "preset" ? difficulty[current] :
      row.id === "pronunciation" && Object.values(map()).includes("Slash") ? "Hear each completed word." : row.description;
    card.replaceChildren(el(doc,"h3","",row.choices?.[current] ?? row.label), el(doc,"div","",info));
    if (row.id === "wordElement") card.lastElementChild!.id = "ic-element-description";
    const settings = read();
    if (tab === "accessibility") {
      const ranks = el(doc,"div","ic-ranks");
      ranks.append(...RANKS.map(rank => rankMark(doc, rank)));
      card.append(el(doc,"p","ic-ranks-title","Petals show rank"), ranks);
    }
    if (settings && ["wordStyle","letterEffect","wordElement","livingText","letterTattoo","typingFx"].includes(row.id)) {
      preview ??= wordPreview(host.closest<HTMLElement>(".kit-qs__dialog") ?? host, settings, options.onLetterDeparture);
      if (row.id === "wordElement") {
        const wordElement = WORD_ELEMENTS.find(element => element === current) ?? "random";
        void preview.showElement(card, { ...settings, wordElement });
      } else preview.show(card,{...settings,[row.id]:current});
    }
    keyLegend(legend, keys.remapping ? "bind" : list ? "list" : "row", map());
  }
  const controls = () => [...content.querySelectorAll<HTMLInputElement | HTMLButtonElement>("button,input")].filter(e=>!e.disabled);
  function focus(index: number) {
    const items = controls();
    items[(index + items.length) % items.length]?.focus({preventScroll:true});
  }
  function change(row: Row, next: QuickValue) {
    if (row.id === "preset") {
      if (live) leave();
      options.onDifficulty?.(next as Preset);
    } else options.onChange(row.id,next);
    refresh();
    if (tab === "audio" && row.id !== "pronunciation") audio.call(row.id.startsWith("keyboard") ? "keyboard" : row.id === "muted" ? "master" : row.id);
  }
  function returnTo(row: Row) {
    list = undefined;
    draw();
    content.querySelector<HTMLElement>('[data-setting="'+row.id+'"]')?.focus();
  }
  function button(row: Row, label: string, action: () => void, choice?: string) {
    const b = el(doc,"button","ic-setting pi-control pi-row cg-choice");
    b.dataset.tier = "quiet";
    b.append(el(doc,"span","",label));
    if (row.id === "wordElement") b.setAttribute("aria-describedby", "ic-element-description");
    b.onclick = action;
    b.onfocus = () => describe(row,choice);
    content.append(b);
    return b;
  }
  function showList(row: Row) {
    list = row;
    content.replaceChildren(el(doc,"h3","",row.label));
    const choices = Object.keys(row.choices!);
    const selected = String(value(row.id));
    for (const choice of choices) {
      if (row.id === "livingText") {
        if (choice === CALM[0]) content.append(el(doc,"h3","","Calm"));
        if (choice === LIVELY[0]) content.append(el(doc,"h3","","Lively"));
      }
      const b = button(row,row.choices![choice]!,()=>{
        if (selected !== choice) change(row,choice);
        if (root.isConnected) returnTo(row);
      },choice);
      b.setAttribute("aria-pressed",String(selected === choice));
      b.dataset.choice = choice;
    }
    focus(Math.max(0,choices.indexOf(selected)));
  }
  function drawKeys(row: Row) {
    const group = el(doc,"div","ic-bindings");
    group.dataset.setting = row.id;
    [...keys.actions, null].forEach((action,i)=>{
      const label = action === "escape" ? "Unlock, pause" : action ? ACTION_LABELS[action] : "Reset to defaults";
      const b = button(row,label,()=>{
        keys.keyCursor = i;
        keys.handleAction("enter",performance.now());
        status.textContent = keys.remapping ? "" : keys.hint;
        if (keys.remapping) {
          b.focus();
          b.dataset.target = "true";
          keyLegend(legend,"bind",map());
        } else { draw(); focus(i); }
      });
      b.onfocus = () => {
        if (keys.keyCursor !== i) { keys.handleAction("escape",0); status.textContent = ""; }
        keys.keyCursor = i;
        describe({...row,label,description:action === "escape" ? "Escape cannot be changed." : action ? row.description : "Restore the original keys for all commands."});
      };
      if (action) b.append(el(doc,"kbd","",keyCap(keyFor(action,map()))));
      else b.dataset.tier = "secondary";
      if (action === "escape") { b.setAttribute("aria-disabled","true"); b.prepend(menuIcon(doc,"state-lock")); }
      group.append(b);
    });
    content.append(group);
  }
  function drawRow(row: Row) {
    if (row.section) content.append(el(doc,"h3","",row.section));
    if (row.id === "keymap") return drawKeys(row);
    if (row.id === "skin") {
      const box = el(doc,"div","ic-theme-box");
      box.dataset.setting = row.id;
      mountTheme(box);
      box.addEventListener("focusin", () => describe(row));
      content.append(box);
      return;
    }
    const current = value(row.id);
    if (row.kind === "range") {
      const line = el(doc,"label","ic-setting pi-control pi-row cg-choice");
      line.classList.add("cg-range");
      line.dataset.tier = "quiet";
      line.dataset.setting = row.id;
      const input = el(doc,"input");
      input.type = "range";
      input.dataset.tier = "quiet";
      input.value = String(current);
      const output = el(doc,"span");
      const paint = () => {
        output.textContent = input.value+"%";
        input.style.setProperty("--fill",output.textContent);
      };
      paint();
      input.oninput = () => { paint(); change(row,input.valueAsNumber); };
      input.onfocus = () => describe(row);
      line.append(el(doc,"span","",row.label),input,output);
      content.append(line);
      return;
    }
    const b = button(row,row.label,()=>{
      if (row.choices) showList(row);
      else if (row.kind === "toggle") {
        // Keep the switch mounted so its thumb can travel without losing focus.
        change(row, b.getAttribute("aria-checked") !== "true");
        b.setAttribute("aria-checked", String(value(row.id)));
        b.focus({preventScroll:true});
      }
      else if (options.onPace) { leave(); options.onPace(); }
    });
    b.dataset.setting = row.id;
    if (row.kind === "toggle") {
      b.classList.add("cg-toggle");
      b.setAttribute("role","switch");
      b.setAttribute("aria-checked",String(current));
      b.append(el(doc,"span","ic-switch"));
    } else if (row.choices) {
      b.append(el(doc,"strong","",row.choices[String(current)] ?? "Auto"));
      if (row.id === "preset" && live) b.append(el(doc,"small","","Changes restart the run"));
    } else if (row.id === "pace") {
      const wpm = options.paceWpm?.();
      b.append(el(doc,"strong","",wpm ? Math.round(wpm) + " WPM" : "Not set"));
      if (!options.onPace) {
        b.setAttribute("aria-disabled","true");
        b.append(el(doc,"small","","During play only"));
      }
    }
  }
  function draw() {
    content.replaceChildren();
    content.scrollTop = 0;
    rows[tab].forEach(drawRow);
    content.setAttribute("aria-labelledby","ic-tab-"+tab);
    for (const item of rail.children) item.setAttribute("aria-selected",String(item.id === "ic-tab-"+tab));
  }
  function activate(next: Tab) {
    keys.handleAction("escape",0);
    status.textContent = "";
    slideTab(rail, tabs.indexOf(next), content);
    tab = next;
    list = undefined;
    draw();
    describe(rows[tab][0]!);
    keyLegend(legend,fromPause ? "railBack" : "rail",map());
  }
  function select(next: Tab) {
    rail.querySelector<HTMLElement>("#ic-tab-"+next)!.focus({preventScroll:true});
    activate(next);
  }
  for (const id of tabs) {
    const b = el(doc,"button","ic-tab pi-control cg-tab");
    b.dataset.tier = "quiet";
    b.id = "ic-tab-"+id;
    b.setAttribute("role","tab");
    b.setAttribute("aria-controls",content.id);
    b.textContent = TABS[id];
    // Keep the original accessible name and panel id.
    if (id === "typing") b.setAttribute("aria-label", "Typing");
    b.onclick = () => select(id);
    b.onfocus = () => keyLegend(legend,fromPause ? "railBack" : "rail",map());
    rail.append(b);
  }
  root.addEventListener("focusout",event=>{
    if (keys.remapping && (event.target as HTMLElement).dataset.target) {
      keys.bindKey("Escape");
      delete (event.target as HTMLElement).dataset.target;
      status.textContent = "";
      keyLegend(legend,"row",map());
    }
  });
  content.addEventListener("focusin",event=>{
    const target = event.target as HTMLElement;
    (target.closest("label") ?? target).scrollIntoView?.({block:"nearest"});
  });
  root.addEventListener("keydown",event=>{
    const target = event.target as HTMLElement;
    if (keys.remapping) {
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      keys.bindKey(event.code);
      status.textContent = keys.hint;
      if (!keys.remapping) { draw(); focus(keys.keyCursor); }
      return;
    }
    const command = bindingsFor(map()).get(event.code);
    if (!command || !(command.startsWith("arrow-") || command === "enter")) {
      if (event.code === "Enter" || event.code.startsWith("Arrow")) event.preventDefault();
      return;
    }
    const step = command === "arrow-down" || command === "arrow-right" ? 1 : -1;
    const vertical = command === "arrow-up" || command === "arrow-down";
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (rail.contains(target)) {
      event.preventDefault();
      const i = [...rail.children].indexOf(target);
      if (command === "enter" || (command === "arrow-right" && tabs[i] === tab)) {
        activate(tabs[i]!); focus(0);
      } else select(tabs[(i+step+tabs.length)%tabs.length]!);
    } else if (vertical) {
      event.preventDefault();
      focus(controls().findIndex(el=>el===target)+step);
    } else if (command === "enter") {
      event.preventDefault();
      if (!event.repeat) target.click();
    } else if (!list) {
      const row = rows[tab].find(r=>r.id===target.closest<HTMLElement>("[data-setting]")?.dataset.setting);
      if (!row || row.id === "skin") return;
      event.preventDefault();
      if (row.kind === "toggle") target.click();
      else if (row.kind === "range") {
        const slider = target as HTMLInputElement;
        slider.value = String(slider.valueAsNumber + step*10);
        slider.dispatchEvent(new doc.defaultView!.Event("input"));
      } else if (row.choices && !(live && row.id === "preset")) {
        change(row,cycle(row,String(value(row.id)),step));
        returnTo(row);
      }
    }
  },true);
  select(initial);
  return {
    get tab() { return tab; }, select,
    back() {
      if (keys.remapping) {
        keys.bindKey("Escape"); status.textContent = ""; draw(); focus(keys.keyCursor);
      } else if (list) returnTo(list);
      else return false;
      return true;
    },
    dispose() { unwatch?.(); preview?.dispose(); audio.cancel(); },
  };
}
