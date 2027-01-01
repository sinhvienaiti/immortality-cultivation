// Paper stage owns visibility and audio. The lake never shares a context with battle.
const tails = new WeakMap<HTMLElement, () => void>();

export function mountLake(host: HTMLElement, layer: HTMLElement, live: boolean) {
  tails.get(host)?.();
  const doc = host.ownerDocument;
  const folder = new URL(import.meta.env.BASE_URL + "assets/immortality-cultivation/ui/scenes/moon-lake/", doc.baseURI).href;
  const canvas = doc.createElement("canvas");
  const events = new AbortController();
  const { signal } = events;
  let worker: Worker | undefined, timeout = 0;
  function stop() {
    events.abort();
    clearTimeout(timeout);
    tails.delete(host);
    if (worker) {
      worker.onmessage = worker.onerror = null;
      worker.terminate();
      worker = undefined;
    }
    canvas.remove();
  }
  function still() {
    stop();
    layer.style.backgroundImage = 'url("' + folder + 'still.webp")';
  }
  function start() {
    canvas.width = 1920;
    canvas.height = 1080;
    canvas.setAttribute("aria-hidden", "true");
    const surface = canvas.transferControlToOffscreen();
    worker = new Worker(new URL("./worker.ts", import.meta.url), {type:"module"});
    worker.onerror = still;
    worker.onmessage = ({data}) => {
      if (data === "ready") layer.append(canvas);
      else still();
    };
    worker.postMessage({surface, folder, hidden:doc.hidden}, [surface]);
    const inspect = () => worker?.postMessage({reading:host.classList.contains("ch-reading")});
    inspect();
    host.addEventListener("character-inspect", inspect, {signal});
    host.addEventListener("pointermove", event => worker?.postMessage({
      x:1 - 2 * event.clientX / innerWidth, y:1 - 2 * event.clientY / innerHeight,
      scale: Math.min(1, 1920 / innerWidth, 1080 / innerHeight),
    }), {signal, passive:true});
    doc.addEventListener("visibilitychange", () => worker?.postMessage({hidden:doc.hidden}), {signal});
  }
  if (live) {
    try { start(); } catch { still(); }
  } else still();
  return () => {
    layer.remove();
    layer.style.removeProperty("background-image");
    if (!worker || !host.hidden || !host.parentElement || doc.hidden || !canvas.parentElement) return stop();
    // Carry just the canvas across the tab change. Never retain a second lake.
    events.abort();
    worker.onmessage = worker.onerror = stop;
    worker.postMessage({leaving:true});
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:201;pointer-events:none";
    host.parentElement.append(canvas);
    canvas.animate([{opacity:.75},{opacity:0}], {duration:250,fill:"forwards"});
    tails.set(host, stop);
    timeout = window.setTimeout(stop, 250);
  };
}
