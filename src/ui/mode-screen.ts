import type { ModeId } from "../content/data/stage-m0a";
import type { SaveV2 } from "../app/progress";
import { progressPanels, type ProgressPanel } from "./progress-panels";
import { loadKey } from "../app/storage";
import { el } from "./skin";
import { sceneRoot } from "./theme/paintings";
import { destinations, modeRecord, route } from "./mode-map";
import "./mode-screen.css";

const art = sceneRoot + "modes/";
const image = (file: string) => 'url("' + art + file + '.webp")';

export function soulTrialUrl(href:string) {
  const url=new URL(href);
  if(url.searchParams.get("souls")==="1") url.searchParams.delete("souls");
  else url.searchParams.set("souls","1");
  return url;
}

export function showModes(host: HTMLElement, save: SaveV2, initial: ModeId, play: (id: ModeId) => void,
  back: (id: ModeId) => void) {
  const doc = host.ownerDocument;
  const win = doc.defaultView!;
  let tone: HTMLAudioElement | undefined;
  const panels = progressPanels(doc, () => {
    const settings = loadKey("settings").value;
    if (settings.muted) return;
    tone = el(doc, "audio");
    tone.src = sceneRoot + "../../audio/sfx/backlog/ui-skill-ready-1.ogg";
    tone.volume = settings.master * settings.ui / 10000;
    void tone.play().catch(() => {});
  });
  const root = el(doc, "main", "ic-modes");
  root.setAttribute("aria-label", "Choose a mode");
  const frame = el(doc, "div", "mode-frame");
  const camera = el(doc, "div", "mode-camera");
  camera.setAttribute("aria-hidden", "true");
  const controls = el(doc, "div", "mode-controls");
  const title = el(doc, "h1", "mode-title", "Choose a mode");
  title.append(el(doc, "span"));
  const tabs = el(doc, "div", "mode-tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Game type");
  tabs.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown");
  const choices = el(doc, "div", "mode-choices");
  choices.id = "mode-choices";
  choices.setAttribute("role", "tabpanel");
  const info = el(doc, "div", "mode-info");
  info.id = "mode-info";
  info.setAttribute("role", "status");
  info.setAttribute("aria-atomic", "true");
  const owner = el(doc, "b");
  const goal = el(doc, "span");
  const score = el(doc, "strong");
  info.append(owner, " · ", goal, score);
  const keys = el(doc, "div", "mode-keys");
  const preview = el(doc, "section", "mode-preview");
  preview.setAttribute("role", "dialog");
  preview.setAttribute("aria-modal", "true");
  preview.hidden = true;
  root.style.setProperty("--map", image("mountains"));
  root.style.setProperty("--line", image("line"));
  root.style.setProperty("--tab", image("tab"));
  camera.append(el(doc, "div", "mode-cloud"), el(doc, "div", "mode-cloud near"));
  const footer = el(doc, "footer", "mode-footer");
  footer.append(info, keys);
  controls.append(title, tabs, choices, footer);
  frame.append(camera, controls);
  root.append(frame, preview);
  host.append(root);

  let current: keyof typeof destinations = initial === "chapter-1" ? route[0] : initial;
  let last = current === "heart" ? route[0] : current;
  let returnFocus: HTMLElement | null = null;
  const marks = new Map<ModeId, HTMLButtonElement>();
  const mist = new Map<ModeId, HTMLElement>();
  const tabButtons = ["Survival", "Pass Defense"].map((name, i) => {
    const b = el(doc, "button", "", name);
    b.setAttribute("role", "tab");
    b.setAttribute("aria-controls", choices.id);
    b.onclick = () => select(i ? "heart" : last);
    tabs.append(b);
    return b;
  });

  function position(node: HTMLElement, [x, y]: [number, number]) {
    node.style.left = x + "%";
    node.style.top = y + "%";
  }
  for (const id of [...route, "heart"] as const) {
    const { name, mark, label, peak } = destinations[id];
    const b = el(doc, "button", "mode-name");
    b.dataset.id = id;
    if (id !== "heart") b.setAttribute("aria-keyshortcuts", String(route.indexOf(id) + 1));
    position(b, label);
    if (mark) {
      const icon = el(doc, "i");
      icon.style.maskImage = image(mark);
      b.append(icon);
    }
    if (peak) {
      const cloud = el(doc, "div", "mode-mist");
      cloud.dataset.id = id;
      position(cloud, peak);
      camera.append(cloud);
      mist.set(id, cloud);
      // The painting and its caption are one pointer target. Keep one accessible button.
      const spot = el(doc, "div", "mode-spot");
      spot.dataset.peak = id;
      position(spot, peak);
      spot.onpointermove = e => { if (e.pointerType === "mouse" && current !== id) select(id); };
      spot.onclick = () => play(id);
      choices.append(spot);
    }
    b.append(el(doc, "span", "", name));
    b.onpointermove = e => { if (e.pointerType === "mouse" && current !== id) select(id); };
    b.onfocus = () => { if (current !== id) select(id); };
    b.onclick = () => play(id);
    choices.append(b);
    marks.set(id, b);
  }

  function action(key: string, label: string, fn: () => void) {
    const button = el(doc, "button", "mode-action");
    button.append(el(doc, "kbd", "", key), el(doc, "span", "", label));
    button.setAttribute("aria-keyshortcuts", key === "Esc" ? "Escape" : key);
    button.onclick = fn;
    return button;
  }
  const progress = (page: ProgressPanel) => {
    void panels.show(page, root, () => select(current));
  };
  keys.append(action("Enter", "Play", () => play(current)), action("V", "View", view),
    action("G", "Goals", () => progress("goals")), action("R", "Realm", () => progress("realm")),
    action("Esc", "Back", () => back(current)));
  const trial = import.meta.env.DEV ? action("T", "Soul words · trial", toggleTrial) : null;
  function toggleTrial() {
    if (!trial || current !== "survival") return;
    const url = soulTrialUrl(win.location.href);
    win.history.replaceState(win.history.state, "", url);
    trial.setAttribute("aria-checked", String(url.searchParams.get("souls") === "1"));
  }
  if (trial) {
    trial.classList.add("mode-souls");
    trial.setAttribute("role", "switch");
    trial.setAttribute("aria-checked", String(new URLSearchParams(win.location?.search).get("souls") === "1"));
    controls.append(trial);
  }
  const close = action("Esc", "Back", hide);
  const caption = el(doc, "h2");
  preview.append(caption, el(doc, "p"), close);

  function select(id: keyof typeof destinations) {
    current = id;
    if (trial) trial.hidden = id !== "survival";
    if (id !== "heart") last = id;
    const { name, goal: rule, peak } = destinations[id];
    for (const [key, b] of marks) {
      b.hidden = (id === "heart") !== (key === "heart");
      b.setAttribute("aria-pressed", String(id === key));
      if (key === id) b.setAttribute("aria-describedby", info.id);
      else b.removeAttribute("aria-describedby");
    }
    for (const [key, layer] of mist) layer.dataset.tone = !peak ? "clear" : key === id ? "warm" : "pale";
    choices.dataset.defense = String(id === "heart");
    choices.setAttribute("aria-label", id === "heart" ? "Pass Defense" : "Survival");
    tabButtons.forEach((b, i) => {
      const active = (id === "heart") === (i === 1);
      b.setAttribute("aria-selected", String(active));
      b.tabIndex = active ? 0 : -1;
    });
    // Scaling about the subject anchors it. At 2.5% the largest shift is 0.925%.
    const [x, y] = peak ?? [50, 50];
    camera.style.transform = peak ? 'translate(' + (50 - x) * .025 + '%, ' + (50 - y) * .025 + '%) scale(1.025)' : "none";
    owner.dataset.id = id;
    owner.textContent = name;
    goal.textContent = rule;
    score.textContent = modeRecord(save, id);
    marks.get(id)!.focus({ preventScroll: true });
  }

  function view() {
    const item = destinations[current];
    preview.setAttribute("aria-label", item.name);
    caption.textContent = item.name;
    preview.querySelector("p")!.textContent = item.goal;
    const full = el(doc, "img");
    full.alt = "";
    full.src = art + (item.peak ? current : "mountains") + ".webp";
    preview.prepend(full);
    returnFocus = doc.activeElement as HTMLElement;
    controls.inert = true;
    preview.hidden = false;
    close.focus({ preventScroll: true });
  }
  function hide() {
    preview.hidden = true;
    preview.querySelector("img")?.remove();
    controls.inert = false;
    (returnFocus && controls.contains(returnFocus) ? returnFocus : marks.get(current)!).focus({ preventScroll: true });
  }
  function key(e: KeyboardEvent) {
    if (root.inert || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (!preview.hidden) {
      if (k === "Tab") close.focus();
      else if (k === "Escape" || k.toLowerCase() === "v") { if (!e.repeat) hide(); }
      else return;
    } else if (k === "ArrowUp" || k === "ArrowDown") select(current === "heart" ? last : "heart");
    else if (k === "ArrowLeft" || k === "ArrowRight") {
      if (current !== "heart") select(route[(route.indexOf(current) + (k === "ArrowRight" ? 1 : -1) + route.length) % route.length]!);
    } else if (k === "Escape") { if (!e.repeat) back(current); }
    else if (k.toLowerCase() === "v") { if (!e.repeat) view(); }
    else if (/^[gr]$/i.test(k)) { if (!e.repeat) progress(k.toLowerCase() === "g" ? "goals" : "realm"); }
    else if (/^[1-6]$/.test(k)) select(route[Number(k) - 1]!);
    else if (trial && !trial.hidden && k.toLowerCase() === "t") { if (!e.repeat) toggleTrial(); }
    else if (trial && doc.activeElement === trial && k === "Enter") { if (!e.repeat) toggleTrial(); }
    else if (k === "Enter" && (e.repeat || !doc.activeElement?.closest(".mode-keys, .mode-tabs, .kit-qs"))) {
      if (!e.repeat) play(current);
    } else return;
    e.preventDefault();
  }
  // Capture prevents the Escape that closed Results from also opening the pace card.
  win.addEventListener("keydown", key, true);
  select(current);
  return {
    root,
    get blocked() { return root.inert || !preview.hidden || panels.busy; },
    resume: () => select(current),
    dispose() {
      panels.dispose();
      tone?.pause();
      win.removeEventListener("keydown", key, true);
      preview.querySelector("img")?.remove();
      root.remove();
    },
  };
}
