import { openPaperStage } from "./paper-stage";
import { editingText } from "../app/input-router";
import { isComposingKey } from "../kit/input/keys";
import { el } from "./skin";

const ui = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/";
const labels = { shop:"Shop", skills:"Skills", goals:"Goals", realm:"Realm", settings:"Settings", character:"Character", pause:"Pause", results:"Results", words:"Word book" };
type Page = keyof typeof labels;
export type Sheet = keyof typeof scenes;
type Backdrop = 1 | 2 | 3 | 4 | 5 | 6;
const scenes = { character:3, shop:1, settings:4, pause:4, skills:3, goals:6, realm:6, words:6, results:6, rewards:6, pace:6 } as const;
export type PaperRoute = (page: Page) => string | (() => void);
export interface Crest {
  name: "ky-lan" | "thao-thiet" | "bach-trach" | "cuu-vi-ho";
  corner: "tl" | "tr" | "bl" | "br";
  size: number;
  opacity: number;
}

export const fox: Crest = { name:"cuu-vi-ho", corner:"tl", size:126, opacity:.88 };
const guardian: Crest = { name:"ky-lan", corner:"tr", size:96, opacity:.87 };
const gate: Crest = { name:"thao-thiet", corner:"tl", size:118, opacity:.88 };
const reward: Crest = { name:"bach-trach", corner:"tl", size:128, opacity:.93 };

function backdrop(doc: Document, id: Backdrop) {
  return ui + "backdrops/nen-" + id + "-" + ((doc.defaultView?.innerWidth ?? 0) > 1920 ? 2560 : 1920) + ".webp";
}

const selectionArt = [ui + "scenes/brush-shop.webp", ui + "popup-brush/panel-parchment.webp"];

// Let the browser cache the decoded sources. Never retain Image objects in a match.
export function preparePaper(doc: Document) {
  const Image = doc.defaultView?.Image;
  if (!Image) return;
  for (const file of selectionArt) {
    const img = new Image();
    img.src = file;
    void img.decode?.().catch(() => {});
  }
  void doc.fonts?.load("600 48px PaperTitle").catch(() => {});
}

export function paperCorners(host: HTMLElement, small = false, crest: Crest = small ? guardian : gate) {
  const doc = host.ownerDocument;
  const frame = el(doc, "div", "pi-corners");
  frame.setAttribute("aria-hidden", "true");
  const source = ui + "corner-clouds/" + (small ? "khinh-van-" : "tuong-van-");
  for (const corner of ["tl","tr","bl","br"]) {
    const cloud = el(doc, "i");
    cloud.dataset.corner = corner;
    cloud.style.backgroundImage = 'url("' + source + corner + '.webp")';
    frame.append(cloud);
  }
  function stamp(mark: Crest) {
    const seal = el(doc, "i", "pi-crest");
    seal.dataset.beast = mark.name;
    seal.dataset.place = mark.corner;
    seal.style.setProperty("--foil", 'url("' + ui + 'crests/' + mark.name + '.webp")');
    seal.style.setProperty("--span", String(mark.size));
    seal.style.opacity = String(mark.opacity);
    frame.append(seal);
  }
  stamp(crest);
  if (!small && crest === gate) stamp(guardian);
  host.append(frame);
  return frame;
}

const refreshers = new WeakMap<HTMLElement, () => void>();

export function refreshPaperMenus(host: HTMLElement) {
  for (const nav of host.querySelectorAll<HTMLElement>(".pi-nav")) refreshers.get(nav)?.();
}

// Q/E are alternative access keys. Keep the host's existing Tab sequence intact.
export function paperMenu(host: HTMLElement, page: Page, route: PaperRoute) {
  const doc = host.ownerDocument;
  const nav = el(doc, "nav", "pi-nav");
  nav.setAttribute("aria-label", "Game menu");
  const note = el(doc, "span", "pi-note");
  note.setAttribute("role", "status");
  let pages: Page[];
  const visiblePages = () => (Object.keys(labels) as Page[]).filter(id => {
    if (id === "character" && page !== id && typeof route(id) !== "function") return false;
    if (["results","words","goals","realm"].includes(page)) {
      return id === page || ((id === "goals" || id === "realm" || id === "results" || id === "words" || id === "settings") && typeof route(id) === "function");
    }
    return id !== "words" && id !== "results" && (id !== "pause" || page === id || typeof route(id) === "function");
  });
  const visit = (id: Page) => {
    const go = route(id);
    if (typeof go === "string") note.textContent = go;
    else go();
  };
  function cycle(dir: number) {
    for (let i = 1; i < pages.length; i++) {
      const next = pages[(pages.indexOf(page) + dir*i + pages.length) % pages.length]!;
      if (typeof route(next) === "function") return visit(next);
    }
    note.textContent = "No other pages available right now.";
  }
  function button(label: string, use: () => void) {
    const b = el(doc, "button", "pi-link", label);
    b.type = "button";
    b.dataset.tier = "quiet";
    b.tabIndex = -1;
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => { note.textContent = ""; use(); };
    return b;
  }
  function key(letter: string, dir: number) {
    const b = button(letter, () => cycle(dir));
    b.classList.add("ic-key-hint");
    b.setAttribute("aria-keyshortcuts", letter);
    b.setAttribute("aria-label", dir < 0 ? "Previous page" : "Next page");
    nav.append(b);
  }
  const links = new Map<Page, HTMLButtonElement>();
  function refresh() {
    pages = visiblePages();
    note.textContent = "";
    for (const [id, link] of links) {
      if (!pages.includes(id)) {
        link.remove();
        links.delete(id);
      }
    }
    // Reuse mounted buttons so a lock change never resets keyboard focus.
    let previous = nav.firstElementChild!;
    for (const id of pages) {
      let b = links.get(id);
      if (!b) {
        b = button(labels[id], () => { if (id !== page) visit(id); });
        b.dataset.page = id;
        links.set(id, b);
        previous.after(b);
      }
      previous = b;
      if (id === page) {
        b.setAttribute("aria-current", "page");
        continue;
      }
      const why = route(id);
      if (typeof why === "string") {
        b.setAttribute("aria-disabled","true");
        b.setAttribute("aria-description",why);
        b.onmouseenter = () => { note.textContent = why; };
        b.onmouseleave = () => { note.textContent = ""; };
      } else {
        b.removeAttribute("aria-disabled");
        b.removeAttribute("aria-description");
        b.onmouseenter = b.onmouseleave = null;
      }
    }
  }
  key("Q", -1);
  key("E", 1);
  nav.onmouseleave = () => { note.textContent = ""; };
  nav.append(note);
  refreshers.set(nav, refresh);
  refresh();
  host.append(nav);
  return nav;
}

export function paperKey(host: HTMLElement, event: KeyboardEvent) {
  if (editingText(event) || event.metaKey || event.altKey || event.ctrlKey || isComposingKey(event) || !/^Key[QE]$/.test(event.code)) return false;
  if (event.key && event.key.toUpperCase() !== event.code.slice(-1)) return false;
  const key = host.querySelector<HTMLButtonElement>('.pi-nav [aria-keyshortcuts="'+event.code.slice(-1)+'"]');
  if (!key) return false;
  if (!event.repeat) key.click();
  return true;
}

export function paperSheet(host: HTMLElement, page: Sheet, route?: PaperRoute, id: Backdrop = scenes[page]) {
  const doc = host.ownerDocument;
  host.classList.toggle("pi-sheet", true);
  host.dataset.paper = page;
  host.dataset.ink = id >= 5 ? "dark" : "light";
  const frame = page === "pause" ? host.querySelector<HTMLElement>(".ic-menu")! : host;
  let clouds: HTMLElement | undefined, nav: HTMLElement | undefined;
  let unstage: (() => void) | undefined;
  function close() {
    unstage?.();
    unstage = undefined;
    delete host.dataset.waitingForInk;
    clouds?.remove();
    clouds = undefined;
    nav?.remove();
    nav = undefined;
    host.style.removeProperty("--pi-scene");
  }
  function open() {
    if (clouds) return;
    unstage = openPaperStage(host, page, id, backdrop(doc, id));
    const small = page === "pause" || host.classList.contains("ic-slot4-choice");
    const victory = page === "rewards" || (page === "results" && host.dataset.scene === "win");
    clouds = paperCorners(frame, small, victory ? reward : page === "character" ? fox : undefined);
    // A fast defeat can arrive while the first frame is still fetching art.
    // Keep the normal ink until both parts of the inverted selection are usable.
    const Image = doc.defaultView?.Image;
    if (page === "results" && Image?.prototype.decode) {
      const frameAtOpen = clouds;
      host.dataset.waitingForInk = "true";
      void Promise.all(selectionArt.map(src => {
        const image = new Image();
        image.src = src;
        return image.decode();
      })).then(() => {
        if (clouds === frameAtOpen) delete host.dataset.waitingForInk;
      }, () => { /* Leave the plain ink readable if a file is unavailable. */ });
    }
    if (route && page !== "rewards" && page !== "pace") nav = paperMenu(host, page, route);
  }
  return { open, close };
}
