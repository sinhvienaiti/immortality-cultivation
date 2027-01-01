// Like the study stage, defer the swap until the worker has decoded and
// submitted the entire painting. The source is native 1080p even on Retina.
export function mountReeds(root: HTMLElement, live: boolean, start: number) {
  const doc = root.ownerDocument;
  const ui = new URL(import.meta.env.BASE_URL + "assets/immortality-cultivation/ui/", doc.baseURI).href;
  const controller = new AbortController();
  const { signal } = controller;
  let worker: Worker | undefined;
  function stop() {
    if (!worker) return;
    worker.onmessage = worker.onerror = null;
    worker.terminate();
    worker = undefined;
  }
  async function still() {
    stop();
    const image = doc.createElement("img");
    image.alt = "";
    image.src = ui + "reeds/still.webp";
    try { await image.decode?.(); } catch { return; }
    if (!signal.aborted) root.replaceChildren(image);
  }
  function begin() {
    const canvas = doc.createElement("canvas");
    canvas.width = 1920;
    canvas.height = 1080;
    const surface = canvas.transferControlToOffscreen();
    worker = new Worker(new URL("../relief/worker.js", import.meta.url), { type:"module" });
    worker.onerror = still;
    worker.onmessage = ({ data }) => {
      if (!data.ready) return void still();
      root.replaceChildren(canvas);
      const visibility = () => worker?.postMessage({ hidden:doc.hidden });
      doc.addEventListener("visibilitychange", visibility, { signal });
      visibility();
    };
    worker.postMessage({ canvas:surface, ui, reeds:true, start }, [surface]);
  }
  if (live) {
    try { begin(); } catch { void still(); }
  } else void still();
  return () => { controller.abort(); stop(); root.remove(); };
}
