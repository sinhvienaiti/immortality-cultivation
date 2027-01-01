import { lotusPorts } from "../../audio/lotus";
import { retreatClocks } from "../../audio/retreat-clock";

// Like the study stage, defer the swap until the worker has decoded and
// submitted the entire painting. The source is native 1080p even on Retina.
export function mountLakeside(root: HTMLElement, live: boolean, start: number, lotus?: { reduced:boolean }) {
  return mountPainting(root, live, start, lotus);
}

export function mountCourt(root: HTMLElement, reduced: boolean) {
  return mountPainting(root, true, 0, undefined, { reduced });
}

function mountPainting(root: HTMLElement, live: boolean, start: number, lotus?: { reduced:boolean }, court?: { reduced:boolean }) {
  const doc = root.ownerDocument;
  const ui = new URL(import.meta.env.BASE_URL + "assets/immortality-cultivation/ui/", doc.baseURI).href;
  const controller = new AbortController();
  const { signal } = controller;
  let worker: Worker | undefined;
  let timer: number | undefined;
  let fallback = false;
  function stop() {
    doc.defaultView?.clearInterval(timer);
    if (lotus && doc.defaultView) lotusPorts.get(doc.defaultView)?.stop();
    if (!worker) return;
    worker.onmessage = worker.onerror = null;
    worker.terminate();
    worker = undefined;
  }
  async function still() {
    if (fallback || signal.aborted) return;
    fallback = true;
    stop();
    const image = doc.createElement("img");
    image.alt = "";
    image.src = ui + (court ? "moon-court/still.webp" : lotus ? "lotus/still.webp" : "lakeside/still.png");
    // Let the handler release the stage even if decode() never settles.
    const closed = new Promise<void>(resolve => {
      signal.addEventListener("abort", () => resolve(), { once:true });
    });
    try {
      if (!image.decode) { root.replaceChildren(image); return; }
      const decoding = image.decode();
      await (decoding && Promise.race([decoding, closed]));
    } catch { return; }
    if (!signal.aborted) root.replaceChildren(image);
  }
  function begin() {
    const canvas = doc.createElement("canvas");
    const win = doc.defaultView;
    const scale = (lotus || court) && win && Math.min(win.innerWidth, win.innerHeight * 16/9) * win.devicePixelRatio > 1920 ? 2 : 1;
    canvas.width = 1920 * scale;
    canvas.height = 1080 * scale;
    const surface = canvas.transferControlToOffscreen();
    worker = new Worker(new URL("../relief/worker.js", import.meta.url), { type:"module" });
    worker.onerror = still;
    worker.onmessage = ({ data }) => {
      if (lotus && data.cue) {
        if (win) lotusPorts.get(win)?.cue(data.cue);
        return;
      }
      if (!data.ready) return void still();
      root.replaceChildren(canvas);
      if (lotus && win) lotusPorts.get(win)?.start();
      else if (win && !court) {
        const sync = () => worker?.postMessage({ musicStart:retreatClocks.get(win)?.() ?? null });
        sync();
        timer = win.setInterval(sync, 40);
      }
      const visibility = () => worker?.postMessage({ hidden:doc.hidden });
      doc.addEventListener("visibilitychange", visibility, { signal });
      visibility();
    };
    worker.postMessage({ canvas:surface, ui, lakeside:!lotus && !court, lotus, court, start }, [surface]);
  }
  if (live) {
    try { begin(); } catch { void still(); }
  } else void still();
  return () => { controller.abort(); stop(); root.remove(); };
}
