import type { Rank, StockId } from "../content/data/shop-ranks";
import { el, motionReduced } from "./skin";

// The films include the item, light and dust. Only the fallback uses the icon.
const cut = { Common: "mem", Rare: "hiem", Epic: "cuc" } satisfies Record<Rank, string>;
const light = {
  "loi-phu-tru": "#6b75ff", "phong-an-vong": "#38ffbd", "loi-hoa-phu": "#e69eff",
  "kim-than-phu": "#6bccff", "hoi-xuan-dan": "#99ff42", "kiem-thung": "#ff6b80",
} satisfies Record<StockId, string>;

export function shopRelic(doc: Document, folder: string) {
  const slot = el(doc, "span", "ic-shop__relic");
  slot.setAttribute("aria-hidden", "true");
  const still = el(doc, "img", "ic-shop__portrait");
  still.alt = "";
  slot.append(still);
  let source = "";
  let movie: HTMLVideoElement | undefined;
  let previous: HTMLCanvasElement | undefined;
  let watch: MutationObserver | undefined;

  function release() {
    const v = movie;
    movie = undefined;
    if (!v) return;
    v.onplaying = v.onerror = null;
    v.pause();
    v.removeAttribute("src");
    v.load();
    v.remove();
    still.hidden = false;
  }

  // Copy a single decoded frame, so the outgoing decoder can stop immediately.
  function freeze(v: HTMLVideoElement) {
    const frame = el(doc, "canvas");
    frame.width = Math.min(v.videoWidth, 512);
    frame.height = Math.round(frame.width * v.videoHeight / v.videoWidth);
    const ctx = frame.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, frame.width, frame.height);
    slot.append(frame);
    previous = frame;
  }

  function clearFrame() {
    previous?.remove();
    previous = undefined;
  }

  function play() {
    clearFrame();
    if (!source || motionReduced(doc.documentElement)) return release();
    if (movie && !movie.hidden && movie.readyState >= 2) freeze(movie);
    release();
    const v = el(doc, "video");
    if (!v.canPlayType("video/mp4")) return clearFrame();
    movie = v;
    v.hidden = v.muted = v.playsInline = v.loop = true;
    v.disablePictureInPicture = true;
    function failed() {
      if (movie === v) release();
    }
    v.onerror = failed;
    v.onplaying = () => {
      if (movie !== v || !v.hidden) return;
      v.hidden = false;
      // Fade over the loaded icon on first open. Never fade up from a blank slot.
      const enter = !previous && v.animate?.([{ opacity: 0 }, { opacity: 1 }], 200);
      if (enter) enter.onfinish = () => { if (movie === v) still.hidden = true; };
      else still.hidden = true;
    };
    slot.insertBefore(v, previous ?? null);
    v.src = source;
    void v.play().catch(failed);
    if (previous) {
      const frame = previous;
      const fade = frame.animate([{ opacity: 1 }, { opacity: 0 }], 200);
      fade.onfinish = () => { if (previous === frame) clearFrame(); };
    }
  }

  function show(id: StockId, icon: string, rank: Rank) {
    // Binding net has no approved film yet. Keep its own illuminated still.
    const next = id === "phong-an-vong" ? "" : folder + "relics/" + id + "-" + cut[rank] + ".mp4";
    if (source === next && still.hasAttribute("src")) return;
    source = next;
    still.src = folder + icon + "-192.webp";
    still.style.setProperty("--relic-light", light[id]);
    if (!watch && doc.defaultView) {
      watch = new doc.defaultView.MutationObserver(play);
      watch.observe(doc.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    }
    play();
  }

  function reset() {
    watch?.disconnect();
    watch = undefined;
    still.removeAttribute("src");
    source = "";
    clearFrame();
    release();
  }
  return { slot, show, reset };
}
