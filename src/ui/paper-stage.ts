import { mountStudy } from "./portrait/study-stage";
import { mountReeds } from "./portrait/reeds-stage";
import { mountLakeside, mountCourt } from "./portrait/lakeside-stage";
import { seatFor, seatFrame } from "./portrait/seat-frame";
import { rigFor, stillPortrait } from "./portrait/cast";
import { cast } from "./npc-layout";
import { mountNpc } from "./npc";
import type { AmbienceScreen } from "../audio/screen-ambience";
import type { Sheet } from "./paper-ink";
import { motionReduced } from "./skin";
import { frameFor, type Backdrop } from "./tab-frames";

type Page = { sheet: Sheet; host: HTMLElement; name: AmbienceScreen | null; id: Backdrop; still: string };
const stages = new WeakMap<Document, ReturnType<typeof createTabStage>>();

// Adapt xg73 to paperSheet. Keep only descriptors for covered dialogs. The
// incoming scene replaces the previous one, including on rapid Q/E navigation.
function createTabStage(doc: Document, play: (name: AmbienceScreen | null) => void, quality: () => string | null) {
  const stack: Page[] = [];
  let visible: Page | undefined, live = false, scheduled = false;
  let release: (() => void) | undefined;
  function sync() {
    scheduled = false;
    for (let i = stack.length - 1; i >= 0; --i) {
      if (!stack[i]!.host.isConnected) stack.splice(i, 1);
    }
    const page = stack.at(-1);
    const animate = quality() !== "low" && !motionReduced(doc.documentElement);
    if (visible === page && live === animate) return;
    release?.();
    release = undefined;
    visible = page;
    live = animate;
    play(page?.name ?? null);
    if (page) release = scene(page, live);
  }
  function refresh() {
    if (!scheduled) { scheduled = true; queueMicrotask(sync); }
  }
  const observer = typeof MutationObserver === "undefined" ? null : new MutationObserver(() => {
    if (visible && !visible.host.isConnected) refresh();
  });
  const motion = typeof MutationObserver === "undefined" ? null : new MutationObserver(refresh);
  motion?.observe(doc.documentElement, { attributes:true, attributeFilter:["data-motion"] });
  return {
    refresh,
    open(page: Page) {
      stack.push(page);
      observer?.observe(doc.body, { childList:true, subtree:true });
      refresh();
      return () => {
        const index = stack.indexOf(page);
        if (index >= 0) stack.splice(index, 1);
        if (!stack.length) observer?.disconnect();
        refresh();
      };
    },
    dispose() {
      observer?.disconnect();
      motion?.disconnect();
      stack.length = 0;
      sync();
    },
  };
}

export function bindPaperStage(doc: Document, play: (name: AmbienceScreen | null) => void, quality: () => string | null) {
  stages.get(doc)?.dispose();
  const stage = createTabStage(doc, play, quality);
  stages.set(doc, stage);
  return { refresh:stage.refresh, dispose() {
    if (stages.get(doc) === stage) stages.delete(doc);
    stage.dispose();
  } };
}

export function openPaperStage(host: HTMLElement, page: Sheet, id: Backdrop, still: string) {
  const name = page === "results" ? (id === 5 ? "victory" : id === 2 ? "defeat" : "retreat")
    : page === "words" || page === "pace" || page === "rewards" ? null : page;
  const stage = stages.get(host.ownerDocument);
  if (stage) return stage.open({ sheet:page, host, name, id, still });
  host.style.setProperty("--pi-scene", 'url("' + still + '")');
}

function scene({ sheet, host, name, id, still }: Page, live: boolean) {
  const doc = host.ownerDocument;
  const root = doc.createElement("div");
  root.className = "pi-stage";
  root.setAttribute("aria-hidden", "true");
  if (sheet === "character" || (sheet === "results" && host.dataset.scene === "win")) {
    host.append(root);
    return mountCourt(root, !live);
  }
  if (sheet === "rewards") {
    host.append(root);
    return mountLakeside(root, true, 0, { reduced:!live });
  }
  if (sheet === "results" && host.dataset.scene === "lose") {
    host.append(root);
    return mountReeds(root, live && host.dataset.stillLoss !== "true", Number(host.dataset.lossStart));
  }
  if (name === "retreat") {
    host.append(root);
    return mountLakeside(root, live && host.dataset.stillLake !== "true", Number(host.dataset.lakeStart));
  }
  const tab = sheet === "pace" || sheet === "pause" || sheet === "realm" || sheet === "settings" ? sheet
    : name === "shop" ? name : null;
  if (tab && tab !== "shop") root.dataset.actor = cast[tab];
  else if (name && name !== "settings") root.dataset.actor = frameFor(name).actor;
  host.append(root);
  if (sheet === "words") return mountStudy(root, live);
  const rig = rigFor(sheet);
  const controller = new AbortController();
  const { signal } = controller;
  let worker: Worker | undefined;
  const ui = new URL(import.meta.env.BASE_URL + "assets/immortality-cultivation/ui/", doc.baseURI).href;
  const seat=seatFor(sheet);
  let box=[0,0,0,0], ready=false;
  const frame=seat && seatFrame(host,seat,ui,next=>{
    box=next;
    if (ready) worker?.postMessage({box});
  });
  function stop() {
    ready=false;
    controller.abort();
    if (worker) {
      worker.onmessage = worker.onerror = null;
      worker.terminate();
    }
    worker = undefined;
    root.replaceChildren();
    root.style.removeProperty("background-image");
  }
  function fallback() {
    stop();
    host.dataset.stageStill = "";
    frame?.fallback();
    if (rig) root.append(stillPortrait(doc,ui,rig));
    root.style.setProperty("background-image", 'url("' + still + '")');
  }
  function start() {
    const canvas = doc.createElement("canvas");
    const compact = sheet==="pause" || sheet==="pace";
    const backdropWidth = sheet==="pause" ? 640 : 704;
    canvas.width = compact ? backdropWidth : 1920;
    canvas.height = compact ? backdropWidth*9/16 : 1080;
    const surface = canvas.transferControlToOffscreen();
    worker = new Worker(new URL("./relief/worker.js", import.meta.url), { type:"module" });
    worker.onerror = fallback;
    worker.onmessage = ({ data }) => {
      if (!worker) return;
      if (!data.ready) return fallback();
      root.style.background = "none";
      root.append(canvas);
      if (frame) {
        ready=true;
        worker.postMessage({box});
        frame.ready();
      }
      const visibility = () => worker?.postMessage({ hidden: doc.hidden });
      visibility();
      doc.addEventListener("visibilitychange", visibility, { signal });
      host.addEventListener("pointermove", e => worker?.postMessage({
        x:e.clientX / innerWidth, y:e.clientY / innerHeight, dx:e.movementX, dy:e.movementY,
      }), { signal, passive:true });
      host.addEventListener("focusin", e => {
        const rect = (e.target as Element).getBoundingClientRect();
        worker?.postMessage({ focus:true, x:(rect.x + rect.width/2)/innerWidth, y:(rect.y + rect.height/2)/innerHeight });
      }, { signal });
    };
    const aspect = () => innerWidth / innerHeight;
    if (rig) doc.defaultView?.addEventListener("resize", () => worker?.postMessage({aspect:aspect()}), {signal});
    worker.postMessage({ canvas:surface, ui, id, rig, seat, box, compact, aspect:rig ? aspect() : undefined, small:navigator.hardwareConcurrency <= 4 }, [surface]);
  }
  if (live) {
    try { start(); } catch { fallback(); }
  } else fallback();
  const closeNpc = tab && !seat ? mountNpc(host, tab, live) : undefined;
  return () => { closeNpc?.(); frame?.close(); stop(); root.remove(); delete host.dataset.stageStill; };
}
