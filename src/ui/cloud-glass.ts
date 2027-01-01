// Source: games/.wt-ic-tuong-tac/src/lab/xu66 (approved Cloud Glass, 28 Dec).
import { CLOUD_GLASS_TOKENS } from "./styles/cloud-glass";

// Keep the pointer in the OS compositor. Rasterise the existing silver arrow
// once per size, including its shadow, with the hotspot on the painted tip.
export function installCloudGlass(doc: Document): void {
  const root = doc.documentElement;
  root.classList.add("ic-cloud-glass");
  const view = doc.defaultView;
  if (!view?.Image) return;
  const arrow = new view.Image();
  arrow.onload = () => {
    let previous = 0;
    const resize = () => {
      const size = Math.round(Math.min(56, Math.max(24, 32 * Math.min(view.innerWidth/1920, view.innerHeight/1080))));
      if (size === previous) return;
      previous = size;
      const surface = doc.createElement("canvas");
      surface.width = surface.height = size + 16;
      const ctx = surface.getContext("2d");
      if (!ctx) return;
      ctx.translate(8 + size/2, 8 + size/2);
      ctx.rotate(-Math.PI/6);
      ctx.shadowBlur = 3;
      ctx.shadowOffsetY = 3;
      ctx.shadowColor = CLOUD_GLASS_TOKENS["--cg-cursor-shade"];
      ctx.drawImage(arrow, -size/2, -size/2, size, size);
      root.style.setProperty("--cg-arrow", 'url("' + surface.toDataURL() + '") ' +
        Math.round(8 + size*.29) + ' ' + Math.round(8 + size*.09) + ", auto");
    };
    resize();
    view.addEventListener("resize", resize);
  };
  arrow.src = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/offscreen-arrow/arrow-final-96.v2.png";
}

// Roving selection uses the existing tablist and DOM order. No extra tab stop.
export function slideTab(rail: HTMLElement, index: number, content: HTMLElement) {
  const old = rail.style.getPropertyValue("--cg-index");
  rail.style.setProperty("--cg-index", String(index));
  if (!old || Number(old) === index) return;
  const calm = rail.ownerDocument.documentElement.dataset.motion === "reduce";
  content.getAnimations?.().forEach(animation => animation.cancel());
  content.animate?.([calm ? { opacity: .55 } : { opacity: .4, translate: '0 ' + (index > Number(old) ? 14 : -14) + 'px' },
    { opacity: 1, translate: "0 0" }], { duration: calm ? 120 : 180, easing: "cubic-bezier(.2,.8,.2,1)" });
}

// Only battle owns this bar. The mode selector shares the dialog, not the corners.
export function cloudCorners(bar: HTMLElement): void {
  for (const button of bar.querySelectorAll<HTMLElement>(".kit-qs__corner")) {
    button.classList.add("cg-control", "cg-icon", "cg-hud");
    cloudTip(button);
  }
}

// Use the current label (including mute changes), without adding a tab stop.
export function cloudTip(button: HTMLElement) {
  button.removeAttribute("title");
  const tip = button.ownerDocument.createElement("span");
  tip.className = "cg-tip";
  tip.setAttribute("aria-hidden", "true");
  const show = () => {
    tip.textContent = button.getAttribute("aria-label");
    button.append(tip);
  };
  button.addEventListener("pointerenter", show);
  button.addEventListener("pointerleave", () => tip.remove());
  button.addEventListener("focus", () => { if (button.matches(":focus-visible")) show(); });
  button.addEventListener("blur", () => tip.remove());
  button.addEventListener("click", () => tip.remove());
}
