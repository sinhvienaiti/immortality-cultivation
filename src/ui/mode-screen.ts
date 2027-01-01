import { PRESET_LABELS } from "./menu";
import type { Preset } from "../content/types";
import { isComposingKey } from "../kit/input";
import { activityStage, selectMode, type ModeId } from "../content/data/stage-m0a";
import { matchRulesHash } from "../content/match-rules";
import { openShortSession, shortLoadout } from "../app/short-session";
import type { MenuSound } from "../audio/catalog";
import type { SaveV2 } from "../app/progress";
import { progressPanels, type ProgressPanel } from "./progress-panels";
import { loadKey, PRESET_IDS } from "../app/storage";
import { el, motionReduced } from "./skin";
import { artUrl, modePaint } from "./mode-paint";
import { destinations, modeRecord, route } from "./mode-map";
import "./mode-screen.css";

type Choice = keyof typeof destinations;
const rules: Record<Choice, string> = {
  survival: "Type for souls. Cast skills.",
  "king-hunt": "Defeat both kings.",
  "daily-trial": "Earn 3 seals in 4 waves.",
  "word-garden": "Recall missed words.",
  "twin-tide": "Good or better: 2 slots.",
  "hidden-paths": "Escape with 2 seals.",
  heart: "Protect the Core.",
};
const wrap = (i: number) => (i % route.length + route.length) % route.length;
const spoken = (id: Choice) => destinations[id].name + (id === "heart" ? "" : `, ${route.indexOf(id) + 1} of ${route.length}`);

export function showModes(host: HTMLElement, save: SaveV2, initial: ModeId, play: (id: ModeId) => void,
  back: (id: ModeId) => void, sound?: (name: MenuSound) => void,
  difficulty?: (preset: Preset) => void, remember?: (id: Choice) => void) {
  const doc = host.ownerDocument;
  const win = doc.defaultView!;
  const panels = progressPanels(doc, () => sound?.("upgrade"));
  const root = el(doc, "main", "ic-modes mode-deck");
  const calm = () => motionReduced(doc.documentElement);
  root.setAttribute("aria-label", "Choose a mode");
  const controls = el(doc, "div", "mode-controls");
  const title = el(doc, "h1", "mode-title");
  title.append(el(doc, "span", "", "Choose a mode"));
  const tabs = el(doc, "div", "mode-tabs cg-tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Game type");
  tabs.setAttribute("aria-keyshortcuts", "Q E ArrowUp ArrowDown");
  const choices = el(doc, "div", "mode-choices");
  choices.id = "mode-choices";
  choices.setAttribute("role", "tabpanel");
  const rail = el(doc, "div", "mode-rail");
  const info = el(doc, "div", "mode-info");
  info.id = "mode-info";
  const goal = el(doc, "span");
  const score = el(doc, "strong");
  info.append(goal, " ", score);
  const keys = el(doc, "div", "mode-keys");
  const preview = el(doc, "section", "mode-preview");
  preview.setAttribute("role", "dialog");
  preview.setAttribute("aria-modal", "true");
  preview.hidden = true;
  const dots = el(doc, "div", "mode-dots");
  dots.setAttribute("role", "group");
  dots.setAttribute("aria-label", "Choose a Survival mode");
  function arrow(direction: number, label: string) {
    const button = el(doc, "button", "mode-arrow");
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-keyshortcuts", direction < 0 ? "ArrowLeft" : "ArrowRight");
    button.onclick = () => move(direction);
    return button;
  }
  choices.append(arrow(-1, "Previous mode"), rail, arrow(1, "Next mode"), dots);
  controls.append(title, tabs, choices, info, keys);
  root.append(controls, preview);
  host.append(root);
  const paintDeck = modePaint(root, controls, calm);
  let poster: HTMLImageElement | undefined;

  let current: keyof typeof destinations = initial === "chapter-1" ? route[0] : initial;
  let last = current === "heart" ? route[0] : current;
  let returnFocus: HTMLElement | null = null;
  const marks = new Map<Choice, HTMLButtonElement>();
  // Inert controls may lose focus before the speed card or Settings opens.
  controls.addEventListener("focusin", event => { returnFocus = event.target as HTMLElement; });
  const records = new Map<Choice, HTMLElement>();
  const levels = new Map<Preset, HTMLButtonElement>();
  let flipping: Animation | undefined;
  function refresh() {
    for (const [id, node] of records) node.textContent = bestFor(id);
    score.textContent = records.get(current)!.textContent;
    const param = new URLSearchParams(win.location.search).get("preset");
    const preset = loadKey("settings").value.preset ?? PRESET_IDS.find(p => p === param) ?? "balanced";
    for (const [key, b] of levels) b.setAttribute("aria-pressed", String(key === preset));
  }
  function resume() {
    refresh();
    (returnFocus && controls.contains(returnFocus) ? returnFocus : marks.get(current)!).focus({ preventScroll: true });
  }
  function launch(id: Choice) {
    if (flipping || controls.inert || root.inert) return;
    const card = marks.get(id)!;
    if (card.disabled) { sound?.("insufficient"); return; }
    releaseArrow();
    if (slides.length) { pendingPlay = true; return; }
    // Zoom inside the button: the shared control style owns its transform.
    const turn = card.querySelector<HTMLElement>(".mode-turn")!;
    if (!turn.animate) return play(id);
    const reduced = calm();
    sound?.("equip");
    const rect = card.getBoundingClientRect();
    const x = win.innerWidth / 2 - rect.left - rect.width / 2;
    poster = paintDeck.launch();
    root.classList.add("mode-leave");
    controls.inert = true;
    flipping = turn.animate(reduced ? [{ opacity:1 }, { opacity:0 }] : [
      { transform:"translateX(0) scale(1)", opacity:1 },
      { transform:`translateX(${x * .65}px) scale(1.32)`, opacity:1, offset:.34 },
      { transform:`translateX(${x}px) scale(2.45)`, opacity:0 },
    ], { duration: reduced ? 250 : 610, easing:"cubic-bezier(.28,.05,.38,1)", fill:"forwards" });
    flipping.onfinish = () => play(id);
  }
  const tabButtons = ["Survival", "Pass Defense"].map((name, i) => {
    const b = el(doc, "button", "mode-tab", name);
    b.setAttribute("role", "tab");
    b.setAttribute("aria-controls", choices.id);
    b.onclick = () => switchGroup(i ? "heart" : last);
    tabs.append(b);
    return b;
  });

  function hint(key: string) {
    const kbd = el(doc, "kbd", "ic-key-hint", key);
    kbd.setAttribute("aria-hidden", "true");
    return kbd;
  }
  tabs.prepend(hint("Q"));
  tabs.append(hint("E"));

  function paint(node: HTMLElement, id: Choice) {
    node.dataset.id = id;
    node.style.setProperty("--painting", 'url("' + artUrl(id) + '")');
  }
  const indicators = route.map(id => {
    const button = el(doc, "button", "mode-dot");
    button.setAttribute("aria-label", spoken(id));
    button.onclick = () => seek(id);
    dots.append(button);
    return button;
  });
  for (const [index, id] of ([...route, "heart"] as const).entries()) {
    const { name } = destinations[id];
    const b = el(doc, "button", "mode-name cg-control");
    b.dataset.id = id;
    b.disabled = selectMode(id).id !== id;
    b.setAttribute("aria-label", spoken(id) + (b.disabled ? " · Locked" : ""));
    if (id !== "heart") b.setAttribute("aria-keyshortcuts", String(index + 1));
    const face = el(doc, "span", "mode-face");
    const crop = el(doc, "span", "mode-crop");
    const art = el(doc, "span", "mode-art");
    // The still stays underneath the shared mesh, including during fast navigation.
    const near = el(doc, "img", "mode-near");
    near.alt = "";
    near.draggable = false;
    near.src = artUrl(id);
    void near.decode?.().catch(() => {});
    art.append(near);
    const record = el(doc, "strong", "mode-record");
    records.set(id, record);
    const nameplate = el(doc, "span", "mode-label");
    nameplate.append(el(doc, "b", "", name), el(doc, "span", "mode-rule", rules[id]));
    crop.append(art, el(doc, "span", "mode-trim"));
    face.append(crop, record, nameplate);
    if (b.disabled) face.append(el(doc, "span", "mode-lock", "Locked"));
    const turn = el(doc, "span", "mode-turn");
    turn.append(face);
    b.append(turn);
    b.onclick = () => {
      if (current === id) launch(id);
      else if (id !== "heart") seek(id);
    };
    rail.append(b);
    marks.set(id, b);
  }
  if (difficulty) {
    for (const pair of [PRESET_IDS.slice(0, 2), PRESET_IDS.slice(2)]) {
      const wing = el(doc, "div", "mode-levels");
      wing.setAttribute("role", "group");
      wing.setAttribute("aria-label", "Difficulty");
      for (const preset of pair) {
        const b = el(doc, "button", "mode-level", PRESET_LABELS[preset]);
        b.onclick = () => { difficulty(preset); refresh(); };
        levels.set(preset, b);
        wing.append(b);
      }
      if (pair[0] === PRESET_IDS[0]) rail.prepend(wing);
      else rail.append(wing);
    }
  }

  function action(key: string, label: string, fn: () => void) {
    const button = el(doc, "button", "mode-action");
    button.append(el(doc, "kbd", "ic-key-hint", key), el(doc, "span", "", label));
    button.setAttribute("aria-keyshortcuts", key === "Esc" ? "Escape" : key);
    button.onclick = fn;
    return button;
  }
  const progress = (page: ProgressPanel) => {
    stopNavigation();
    sound?.("open");
    void panels.show(page, root, () => { sound?.("close"); resume(); });
  };
  keys.append(action("Enter", "Play", () => launch(current)), action("V", "View", view),
    action("G", "Goals", () => progress("goals")), action("R", "Realm", () => progress("realm")),
    action("Esc", "Back", () => { sound?.("close"); back(current); }));
  const close = action("Esc", "Back", hide);
  const caption = el(doc, "h2");
  preview.append(caption, el(doc, "p"), close);

  function bestFor(id: keyof typeof destinations) {
    const book = save.short;
    if (!book || (id !== "daily-trial" && id !== "twin-tide")) return modeRecord(save, id);
    const params = new URLSearchParams(win.location.search);
    const settings = loadKey("settings").value;
    const preset = settings.preset ?? PRESET_IDS.find(p => p === params.get("preset")) ?? "balanced";
    if (id === "twin-tide") {
      const twin = { [preset]: book.twin[preset] ?? 0 };
      return modeRecord({ ...save, short: { ...book, twin } }, id);
    }
    // The daily record is for the challenge a fresh entry would open, including its rules.
    const threshold = params.get("threshold") === "75" ? 75 : 80;
    const a = openShortSession(selectMode(id), Date.now(), book.lastDay, threshold, 0, "preview")?.activity;
    if (a?.id !== "daily-trial" || a.practiceOnly) return "";
    const path = params.get("path");
    const hash = matchRulesHash(activityStage(a), {
      activity: a, loadout: shortLoadout(), fourSkills: true, mode: "survival", arena: "open",
      spawn: "front", iceRain: "lotus", evenHits: 1, hitArea: 1,
      ...(path === "sword" || path === "sigil" ? { path } : {}),
      ...((import.meta.env.DEV || import.meta.env.MODE === "xa212") && params.get("shop") === "2" ? { shop: 2, stock: params.get("stock") === "2" ? 2 : undefined } : {}),
    });
    const key = [a.day, threshold, preset, Number(settings.pacing), hash].join(":");
    const record = book.daily[key];
    return record ? modeRecord({ ...save, short: { ...book, daily: { [key]: record } } }, id) : "";
  }

  // Every queued intent advances just one neighbour. The entering and exiting
  // cards move one pitch even across the last/first boundary.
  const queue: number[] = [];
  let slides: Animation[] = [];
  let coasting = false, moving = false;
  let pendingPlay = false;
  let departing: HTMLButtonElement | undefined;
  function finishStep() {
    if (slides.length) slides[0]!.onfinish = null;
    for (const animation of slides) animation.cancel();
    slides = [];
    if (departing) {
      departing.hidden = true;
      departing.removeAttribute("data-exit");
      departing.removeAttribute("aria-hidden");
      departing = undefined;
    }
  }
  function switchGroup(id: Choice) {
    if (id === current || flipping || pendingPlay) return;
    stopNavigation();
    select(id, id === "heart" ? 1 : -1);
  }
  function seek(id: typeof route[number]) {
    if (current === "heart") return switchGroup(id);
    const target = queue.reduce((index, delta) => index + delta, route.indexOf(current));
    const distance = wrap(route.indexOf(id) - target);
    move(distance > route.length / 2 ? distance - route.length : distance);
  }
  function move(distance: number) {
    if (!distance || current === "heart" || pendingPlay || flipping || root.inert || controls.inert) return;
    for (let i = 0; i < Math.abs(distance); i++) queue.push(Math.sign(distance));
    if (!slides.length) advance();
    else {
      for (const animation of slides) {
        if (animation.effect?.getTiming().duration === 320) animation.updatePlaybackRate(1.8);
      }
    }
  }
  function advance() {
    const direction = queue.shift();
    if (!direction || current === "heart") {
      coasting = moving = false;
      if (pendingPlay) { pendingPlay = false; launch(current); }
      return;
    }
    const next = route[wrap(route.indexOf(current) + direction)]!;
    if (!rail.animate || calm()) {
      select(next, direction);
      advance();
      return;
    }
    const from = new Map<HTMLButtonElement, DOMRect>();
    for (const b of marks.values()) if (!b.hidden) from.set(b, b.getBoundingClientRect());
    select(next, direction);
    const gap = parseFloat(win.getComputedStyle(rail).columnGap);
    for (const b of from.keys()) if (b.hidden) {
      departing = b;
      b.dataset.exit = direction > 0 ? "left" : "right";
      b.setAttribute("aria-hidden", "true");
      b.hidden = false;
    }
    // Queued steps run at one constant speed, so a held key never stops at each
    // card. The last step starts at that speed and settles.
    const rolling = queue.length > 0 || held !== undefined && moving;
    moving = true;
    const duration = rolling ? 200 : 320;
    const easing = rolling ? "linear" : coasting ? "cubic-bezier(.3,.55,.35,1)" : "cubic-bezier(.22,.74,.24,1)";
    coasting = rolling;
    const timing = { duration, easing, fill: "both" } as const;
    for (const b of marks.values()) {
      if (b.hidden) continue;
      const before = from.get(b);
      const after = b.getBoundingClientRect();
      const dx = before ? before.left - after.left : direction * (after.width + gap);
      const scale = before ? `${before.width / after.width} ${before.height / after.height}` : "1";
      const end = b === departing ? -direction * (after.width + gap) : 0;
      slides.push(b.animate([
        { translate: dx + "px", scale }, { translate: end + "px", scale: "1" },
      ], timing));
      // Images cover by height. Counter the frame stretch along the crop axis.
      if (before && before.width !== after.width) {
        const ratio = before.height * after.width / (after.height * before.width);
        const art = b.querySelector<HTMLElement>(".mode-art")!;
        slides.push(art.animate([{ transform: `scaleX(${ratio})` }, { transform: "none" }], timing));
      }
    }
    slides[0]!.onfinish = () => {
      finishStep();
      if (held && !queue.length) queue.push(held === "ArrowRight" ? 1 : -1);
      advance();
    };
  }

  let drag: { pointer: number; x: number; y: number } | undefined;
  rail.onpointerdown = e => {
    if (e.button === 0 && e.isPrimary && current !== "heart") drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY };
  };
  rail.onpointermove = e => {
    if (drag?.pointer !== e.pointerId || !e.buttons || rail.hasPointerCapture(e.pointerId)) return;
    if (Math.abs(e.clientX - drag.x) > 10) rail.setPointerCapture(e.pointerId);
  };
  rail.onpointercancel = rail.onlostpointercapture = () => { drag = undefined; };
  rail.onpointerup = e => {
    if (drag?.pointer !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag = undefined;
    if (Math.abs(dx) > Math.max(32, Math.abs(dy))) {
      move(-Math.sign(dx));
    }
  };
  let wheel = 0, wheelTime = -Infinity;
  controls.addEventListener("wheel", e => {
    if (current === "heart" || e.ctrlKey || controls.inert || root.inert) return;
    e.preventDefault();
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (e.timeStamp - wheelTime > 150 || Math.sign(wheel) !== Math.sign(delta)) wheel = 0;
    wheelTime = e.timeStamp;
    wheel += e.deltaMode ? Math.sign(delta) * 60 : delta;
    if (Math.abs(wheel) >= 60) { move(Math.sign(wheel)); wheel = 0; }
  }, { passive: false });

  function select(id: Choice, step = 0) {
    if (marks.get(id)!.disabled) return;
    if (id !== current) {
      sound?.(id === "heart" || current === "heart" ? "main-tab" : "select");
      remember?.(id);
    }
    current = id;
    if (id !== "heart") last = id;
    const { goal: rule } = destinations[id];
    for (const [key, b] of marks) {
      const slot = key === "heart" ? 0 : wrap(route.indexOf(key) - route.indexOf(last) + 1);
      b.style.order = String(slot);
      b.tabIndex = key === id ? 0 : -1;
      b.hidden = (id === "heart") !== (key === "heart") || slot >= 4;
      b.setAttribute("aria-pressed", String(id === key));
      if (key === id) b.setAttribute("aria-describedby", info.id);
      else b.removeAttribute("aria-describedby");
    }
    indicators.forEach((button, i) => {
      button.setAttribute("aria-current", String(id === route[i]));
    });
    dots.hidden = id === "heart";
    for (const button of choices.querySelectorAll<HTMLElement>(".mode-arrow")) button.hidden = dots.hidden;
    choices.dataset.defense = String(id === "heart");
    choices.setAttribute("aria-label", id === "heart" ? "Pass Defense" : "Survival");
    tabButtons.forEach((b, i) => {
      const active = (id === "heart") === (i === 1);
      b.setAttribute("aria-selected", String(active));
      b.tabIndex = active ? 0 : -1;
    });
    tabs.style.setProperty("--cg-index", id === "heart" ? "1" : "0");
    const card = marks.get(id)!;
    root.dataset.choice = id;
    paintDeck.select(id, card.querySelector("img")!, step);
    goal.textContent = rule;
    score.textContent = records.get(id)!.textContent;
    card.focus({ preventScroll: true });
  }

  function stopNavigation() {
    releaseArrow();
    queue.length = 0;
    coasting = moving = false;
    finishStep();
  }
  function view() {
    stopNavigation();
    sound?.("open");
    const item = destinations[current];
    preview.setAttribute("aria-label", item.name);
    caption.textContent = item.name;
    preview.querySelector("p")!.textContent = item.goal;
    paint(preview, current);
    controls.inert = true;
    preview.hidden = false;
    close.focus({ preventScroll: true });
  }
  function hide() {
    sound?.("close");
    preview.hidden = true;
    preview.style.removeProperty("--painting");
    controls.inert = false;
    resume();
  }
  let held: string | undefined;
  let repeatTimer: number | undefined;
  function releaseArrow() {
    win.clearInterval(repeatTimer);
    held = undefined;
    repeatTimer = undefined;
  }
  function keyUp(e: KeyboardEvent) {
    if (e.key === held) releaseArrow();
  }
  function key(e: KeyboardEvent) {
    if (root.inert || e.defaultPrevented || isComposingKey(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (flipping || pendingPlay) { e.preventDefault(); return; }
    const k = e.key;
    if (e.repeat && k === "Enter") { e.preventDefault(); return; }
    if (!preview.hidden) {
      if (k === "Tab") close.focus();
      else if (k === "Escape" || k.toLowerCase() === "v") { if (!e.repeat) hide(); }
      else return;
    } else if (k === "ArrowUp" || k === "ArrowDown" || /^[qe]$/i.test(k)) { if (!e.repeat) switchGroup(current === "heart" ? last : "heart"); }
    else if (k === "ArrowLeft" || k === "ArrowRight") {
      if (!e.repeat && current !== "heart") {
        releaseArrow();
        const direction = k === "ArrowRight" ? 1 : -1;
        held = k;
        move(direction);
        repeatTimer = win.setInterval(() => {
          if (root.inert || controls.inert || doc.hidden) releaseArrow();
          else if (!slides.length) move(direction);
        }, 200);
      }
    } else if (k === "Escape") { if (!e.repeat) { sound?.("close"); back(current); } }
    else if (k.toLowerCase() === "v") { if (!e.repeat) view(); }
    else if (/^[gr]$/i.test(k)) { if (!e.repeat) progress(k.toLowerCase() === "g" ? "goals" : "realm"); }
    else if (/^[1-6]$/.test(k)) { if (!e.repeat) seek(route[Number(k) - 1]!); }
    else if (k === "Enter" && !doc.activeElement?.closest(".mode-keys, .mode-tabs, .mode-levels, .mode-arrow, .mode-dot, .kit-qs")) {
      launch(current);
    } else return;
    e.preventDefault();
  }
  // Capture prevents the Escape that closed Results from also opening the pace card.
  win.addEventListener("keydown", key, true);
  win.addEventListener("keyup", keyUp, true);
  win.addEventListener("blur", releaseArrow);
  refresh();
  select(current);
  return {
    root,
    get poster() { return poster; },
    get blocked() { return !!flipping || pendingPlay || root.inert || !preview.hidden || panels.busy; },
    resume,
    dispose() {
      releaseArrow();
      win.removeEventListener("keyup", keyUp, true);
      win.removeEventListener("blur", releaseArrow);
      finishStep();
      if (flipping) { flipping.onfinish = null; flipping.cancel(); }
      paintDeck.dispose();
      panels.dispose();
      win.removeEventListener("keydown", key, true);
      root.remove();
    },
  };
}
