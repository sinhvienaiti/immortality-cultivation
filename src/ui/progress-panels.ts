import { isComposingKey } from "../kit/input";
import { paperSheet, paperKey } from "./paper-ink";
import { renderWordBook } from "./word-book";
import type { WordBookEntry } from "../app/learning";
import { cultivationStatus } from "../app/cultivation-progress";
import { goalBoard, goalTotals, type GoalPlan } from "../app/goals";
import type { SaveV2 } from "../app/progress";
import { classicPlan, exitRewards, progressReady } from "../app/progress-screens";
import { COLLECTIONS, type Keepsake } from "../app/reward-catalog";
import { loadKey } from "../app/storage";
import { el, motionReduced } from "./skin";
import { sceneRoot } from "./theme/paintings";
import { createWordPreview, installWordStyles } from "./word-style";
import { wordPreview } from "./settings/preview";
import "./progress-panels.css";

export type ProgressPanel = "goals" | "realm";
const art = sceneRoot + "progress/";
const url = (name: string) => 'url("' + art + name + '.webp")';
function image(doc: Document, src: string) {
  const img = el(doc, "img", "pb-icon");
  img.alt = "";
  img.src = src;
  return img;
}

function place(frame: HTMLElement, node: HTMLElement, y: number) {
  node.classList.add("pb-line");
  node.style.top = y + "%";
  frame.append(node);
  return node;
}

function goals(frame: HTMLElement, save: SaveV2, plan: GoalPlan) {
  const doc = frame.ownerDocument;
  const board = goalBoard(save.goals, plan);
  const totals = goalTotals(save.goals, plan);
  for (const daily of [true, false]) {
    place(frame, el(doc, "h2", "pb-group", daily ? "Today" : "This week"), daily ? 17 : 48);
    (daily ? board.daily : board.weekly).forEach((g, i) => {
      const row = el(doc, "div", "pb-goal");
      const name = el(doc, "strong", "", g.name);
      const count = el(doc, "b", "pb-number", g.value + " / " + g.min);
      const track = el(doc, "span", "pb-track");
      track.style.setProperty("--value", 100 * g.value / g.min + "%");
      track.setAttribute("aria-hidden", "true");
      const description = el(doc, "span", "pb-description", g.description);
      row.tabIndex = 0;
      row.append(name, count, track, description);
      if (g.done) {
        row.classList.add("earned");
        const check = el(doc, "span", "pb-check", "Done");
        check.setAttribute("aria-label", "Completed");
        row.append(check);
      }
      place(frame, row, (daily ? 23 : 54) + 8 * i);
    });
    const prize = el(doc, "div", "pb-prize");
    const earned = daily ? totals.daily >= 1 : totals.weekly >= 2;
    prize.classList.toggle("earned", earned);
    prize.append(el(doc, "span", "", (earned ? "Earned: " : daily ? "Finish any 1: " : "Finish any 2: ") +
      (daily ? "Practice Mark" : "Three Ways")));
    place(frame, prize, daily ? 40 : 79);
  }
  const achievements = el(doc, "h2", "pb-achievements", "Achievements");
  achievements.append(el(doc, "b", "pb-number", totals.achieved + " / " + totals.total));
  place(frame, achievements, 88);
}

// x, y and soft mask radii in the approved painting, followed by the label anchor.
const stages = [
  [17.86,79.7, 8,13, 17.9,62.5], [57.85,54.56, 6.6,8, 57.9,47.5],
  [77.16,53.51, 4.9,7.7, 77.3,47.5], [85.16,46.1, 6,10.7, 85.2,32.5],
  [65.81,37.17, 6.5,8.7, 66,28], [72.54,24.01, 5.1,5.7, 72.5,19.5],
  [83.71,20.9, 9.3,15.7, 73.5,7],
] as const;

function realm(frame: HTMLElement, save: SaveV2, night: boolean, promoted: boolean) {
  const doc = frame.ownerDocument;
  const status = cultivationStatus(save);
  const { rank, current, complete, ready } = status;
  place(frame, el(doc, "h2", "pb-name", rank.name), 14);
  place(frame, el(doc, "div", "pb-period", rank.period), 21);
  const amount = el(doc, "div", "pb-cultivation");
  amount.append(el(doc, "b", "pb-number", current + " / "), el(doc, "b", "pb-number earned", String(rank.cost)), " cultivation");
  place(frame, amount, 28);
  place(frame, el(doc, "div", "pb-left", complete ? "All realms complete" : ready ? "Ready for Tribulation" :
    rank.cost - current + " to go"), 33.8);
  if (!complete) place(frame, el(doc, "div", "pb-next", "Next title: " + rank.title), 39);
  stages.forEach(([cx, cy, rx, ry, lx, ly], i) => {
    if (i > status.realm) return;
    const x = night && i === 2 ? 77.12 : cx;
    const y = night && i === 1 ? 54.3 : night && i === 2 ? 54.56 : cy;
    const active = !complete && i === status.realm;
    const light = el(doc, "div", "pb-light");
    light.style.cssText = 'left:' + (x-rx) + '%;top:' + (y-ry) + '%;width:' + rx*2 + '%;height:' + ry*2 +
      '%;background-size:' + 5000/rx + '% ' + 5000/ry + '%;background-position:' +
      (x-rx)*100/(100-rx*2) + '% ' + (y-ry)*100/(100-ry*2) + '%';
    light.style.opacity = active || complete ? "1" : ".55";
    light.setAttribute("aria-hidden", "true");
    frame.append(light);
    if (!active) return;
    light.append(el(doc, "div", "pb-halo"));
    if (promoted) light.classList.add("pb-promoted");
    const label = el(doc, "span", "pb-here", "You are here");
    label.style.left = lx + "%";
    label.style.top = ly + "%";
    frame.append(label);
  });
}

const kinds = { look: "Word look", title: "Title", frame: "Frame", page: "Page" };
function rewards(frame: HTMLElement, items: Keepsake[], cleanups: (() => void)[]) {
  const doc = frame.ownerDocument;
  const list = el(doc, "div", "pb-list");
  list.id = "pb-rewards";
  list.setAttribute("role", "list");
  list.setAttribute("aria-label", "New rewards");
  frame.append(list);
  const reasons = new Map<HTMLElement, string>();
  function add(item: Keepsake) {
    const entry = el(doc, "div", "pb-item");
    entry.setAttribute("role", "listitem");
    const sample = el(doc, "div", "pb-sample");
    const text = el(doc, "div");
    const reason = el(doc, "p", "", item.reason);
    reasons.set(reason, item.reason);
    text.append(el(doc, "h2", "", item.name), el(doc, "span", "", kinds[item.kind]), reason);
    if (item.look || item.image) entry.append(sample);
    entry.append(text);
    list.append(entry);
    if (item.look) {
      installWordStyles(doc);
      const word = COLLECTIONS.find(c => item.id === "set-" + c.id)?.words[0];
      sample.setAttribute("role", "img");
      sample.setAttribute("aria-label", "Preview: " + (word || "blade"));
      if (item.look.letterEffect && !word) {
        const settings = { ...loadKey("settings").value, ...item.look };
        sample.append(createWordPreview(doc, settings.wordStyle, settings.letterTattoo));
        let preview: ReturnType<typeof wordPreview> | undefined;
        const visible = new IntersectionObserver(([entry]) => {
          if (!sample.isConnected) return;
          if (!entry || entry.intersectionRatio < .9) { preview?.stop(); return; }
          if (!preview) {
            preview = wordPreview(frame.parentElement!, settings);
            sample.replaceChildren();
            preview.show(sample, settings, true);
          }
        }, { root: list, threshold: .9 });
        visible.observe(sample);
        cleanups.push(() => { visible.disconnect(); preview?.dispose(); });
      } else sample.append(createWordPreview(doc, item.look.wordStyle ?? "classic", item.look.letterTattoo, word));
    } else if (item.image) sample.append(image(doc, sceneRoot + "../cutins/" + item.image));
  }
  function fit() {
    for (const [p, full] of reasons) if (p.textContent !== full) p.textContent = full;
    const overflow = [...reasons].filter(([p]) =>
      p.scrollHeight > 2 * parseFloat(doc.defaultView!.getComputedStyle(p).lineHeight) + 1);
    for (const [p, full] of overflow) p.textContent = full.replace(/ You did this in \d+ battles\.$/, "");
  }
  let maxScroll = 0;
  function syncList() {
    // Compare the native scroll position with the last fitted range, before replacing it.
    const oldMax = maxScroll;
    maxScroll = list.scrollHeight - list.clientHeight;
    if (oldMax > 0 && maxScroll > oldMax && Math.abs(list.scrollTop - oldMax) <= 1) {
      list.scrollTop = maxScroll;
    }
    const scrollable = maxScroll > 0;
    list.tabIndex = scrollable ? 0 : -1;
    if (!scrollable && doc.activeElement === list) {
      frame.querySelector<HTMLButtonElement>(".pb-action")?.focus({ preventScroll: true });
    }
  }
  items.slice(0, 3).forEach(add);
  const observer = new ResizeObserver(() => { fit(); syncList(); });
  observer.observe(list);
  // Font metrics can change the content height without resizing the list.
  doc.fonts?.addEventListener("loadingdone", syncList);
  cleanups.push(() => {
    observer.disconnect();
    doc.fonts?.removeEventListener("loadingdone", syncList);
  });
  if (items.length <= 3) return;
  const more = el(doc, "button", "pb-more", "+" + (items.length - 3) + " more");
  more.setAttribute("aria-controls", list.id);
  more.onclick = () => {
    list.classList.add("expanded");
    items.slice(3).forEach(add);
    maxScroll = 0; // Expansion targets the fourth item, even from the previous end.
    fit();
    syncList();
    more.remove();
    list.focus();
    list.scrollTop += list.children[3]!.getBoundingClientRect().top - list.getBoundingClientRect().top;
  };
  place(frame, more, 77.5);
}

const previous = new WeakMap<Document, number>();
export function progressPanels(doc: Document, cue?: () => void, composing?: () => boolean) {
  const win = doc.defaultView!;
  let cancel: (() => void) | undefined;
  let goBack: (() => void) | undefined;
  void progressReady().then(() => {
    if (!previous.has(doc)) previous.set(doc, cultivationStatus(loadKey("save").value).realm);
  });
  const key = (e: KeyboardEvent) => {
    if (!cancel) return;
    e.stopImmediatePropagation();
    if (composing?.() || isComposingKey(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    const root = doc.querySelector<HTMLDialogElement>("dialog.ic-progress");
    if (root && paperKey(root, e)) { e.preventDefault(); return; }
    if (e.key === "Tab") {
      e.preventDefault();
      if (!root) return;
      const stops = [...root.querySelectorAll<HTMLElement>("button:not([disabled]):not([tabindex='-1']),[tabindex='0']")];
      const index = stops.findIndex(node => node === doc.activeElement);
      stops[(index + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus({ preventScroll: root.dataset.page !== "words" });
      return;
    }
    if ((e.key === "Enter" || e.key === " ") && e.target instanceof HTMLButtonElement && root?.contains(e.target)) {
      e.preventDefault();
      if (!e.repeat) e.target.click();
      return;
    }
    const rewards = root?.dataset.page === "rewards";
    if (e.key === "Escape" || (rewards && e.key === "Enter")) {
      e.preventDefault();
      if (!e.repeat) goBack?.();
    } else if (!["Enter"," ","ArrowDown","ArrowUp","PageUp","PageDown","Home","End"].includes(e.key)) e.preventDefault();
  };
  win.addEventListener("keydown", key, true);

  async function show(page: ProgressPanel | "words" | "rewards", under: HTMLElement, resume: () => void,
    plan?: GoalPlan, pending?: Promise<Keepsake[]>,
    words?: { entries: readonly WordBookEntry[]; speak: (text: string) => void }) {
    if (cancel) return;
    const cleanups: (() => void)[] = [];
    const dialog = el(doc, "dialog", "ic-progress");
    dialog.dataset.page = page;
    const frame = el(doc, "div", "pb-frame");
    const title = el(doc, "h1", "pb-title", page === "words" ? "Word book" : page[0]!.toUpperCase() + page.slice(1));
    title.id = "pb-title";
    const close = () => {
      if (cancel !== close) return;
      cancel = goBack = undefined;
      for (const cleanup of cleanups) cleanup();
      if (dialog.open) dialog.close();
      dialog.remove();
      under.inert = false;
    };
    cancel = close;
    if (!pending) goBack = () => { close(); resume(); };
    under.inert = true;
    const items = pending ? await exitRewards(pending) : await progressReady();
    if (cancel !== close) return;
    if (!under.isConnected) return close();
    if (pending && !items?.length) { close(); resume(); return; }
    const night = doc.documentElement.dataset.family === "demon";
    const painting = page === "realm" ? night ? "night" : "day" : page;
    dialog.style.setProperty("--painting", url(painting));
    dialog.style.setProperty("--brush", 'url("' + sceneRoot + 'brush.webp")');
    dialog.style.setProperty("--rule", 'url("' + sceneRoot + 'modes/line.webp")');
    dialog.setAttribute("aria-labelledby", title.id);
    dialog.setAttribute("aria-modal", "true");
    dialog.classList.toggle("still", motionReduced(doc.documentElement));
    const paper = paperSheet(dialog, page, next => {
      if (next === "results" && words) return () => goBack?.();
      if (next === "goals" || next === "realm" || (next === "words" && words)) return () => {
        close();
        void show(next, under, resume, plan, undefined, words);
      };
      return "Unavailable";
    });
    paper.open();
    cleanups.push(paper.close);
    // Keep the individual realm markers on the shared mountain scene.
    dialog.append(frame);
    place(frame, title, page === "goals" ? 8 : page === "realm" ? 6.4 : 11.5);
    const save = loadKey("save").value;
    if (page === "goals") goals(frame, save, plan ?? classicPlan(save));
    if (page === "realm") {
      frame.style.setProperty("--lit", url(painting + "-lit"));
      const index = cultivationStatus(save).realm;
      const promoted = index > previous.get(doc)!;
      previous.set(doc, index);
      realm(frame, save, night, promoted);
      if (promoted) cue?.();
    }
    if (page === "words" && words) {
      const list = el(doc, "div", "pi-words");
      renderWordBook(list, words.entries, words.speak);
      frame.append(list);
    }
    if (items) rewards(frame, items, cleanups);
    const action = el(doc, "button", "pb-action");
    action.append(el(doc, "kbd", "", items ? "Enter" : "Esc"), items ? "Continue" : "Back");
    action.onclick = () => { if (cancel === close) { close(); resume(); } };
    goBack = () => action.click();
    dialog.oncancel = e => { e.preventDefault(); action.click(); };
    place(frame, action, items ? 84 : page === "realm" ? 93 : 94.5);
    action.autofocus = true;
    doc.body.append(dialog);
    dialog.showModal();
  }
  return {
    show, get busy() { return !!cancel; },
    dispose() { cancel?.(); win.removeEventListener("keydown", key, true); },
  };
}
