/** HP bar burning when health is low (owner 16/12/2026, "Ghép rồi chấm"). The flames are a Firefly Video source layer
 * (art-src/lab/firefly-ui-2026-12-16, take ui-hp-fire-strip-v4), cut above the base line into a 30-frame seamless loop;
 * code only places it along the whole bar, fades the ends, glows the panel and dims it with urgency. */
const STYLE_ID = "ic-hp-fire-style";
const FRAMES = 30;
const CSS = `
.ic-hpfire-wrap { position: relative; min-width: 0; display: flex; align-items: center; }
.ic-hud__heart .ic-hpfire-wrap { flex: 1; align-self: stretch; overflow: hidden; }
.ic-hpfire-wrap > .ic-bar { flex: 1; width: 100%; position: relative; z-index: 1; }
.ic-hpfire {
  position: absolute; left: 0; right: 0; bottom: calc(50% - 4px); aspect-ratio: 512 / 148; pointer-events: none;
  background: url("/assets/immortality-cultivation/ui-fx/hp-fire.atlas.webp") 0 0 / 100% ${FRAMES * 100}% no-repeat;
  transform-origin: 50% 100%; mix-blend-mode: screen; opacity: var(--hpf, 0);
  /* Cut the brown smoke to black (screen drops it) and lift the core toward white-gold. */
  filter: contrast(1.25) brightness(1.45) saturate(1.1);
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent), linear-gradient(0deg, #000 45%, transparent 82%);
  -webkit-mask-composite: source-in; mask-image: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent), linear-gradient(0deg, #000 45%, transparent 82%);
  mask-composite: intersect;
  animation: ic-hp-fire 2.5s steps(${FRAMES}, jump-none) infinite;
  visibility: hidden;
}
.ic-hpfire-wrap.is-burning .ic-hpfire { visibility: visible; }
/* The lost part only smoulders: low, dim, half a beat out of phase. */
.ic-hpfire.is-embers { transform: scaleY(.5); opacity: calc(.85 * var(--hpf, 0)); animation-delay: -1.1s; filter: contrast(1.1) brightness(1.7) saturate(1.2); }
/* The remaining health burns tall and hot. */
/* The remaining health burns tall and hot; its right edge fades over the last few pixels past the health tip. */
.ic-hpfire.is-hot {
  transform: scaleY(.78);
  -webkit-mask-image: linear-gradient(90deg, #000 calc(var(--v, 1) * 100% - 6px), transparent calc(var(--v, 1) * 100% + 10px)), linear-gradient(0deg, #000 45%, transparent 82%);
  mask-image: linear-gradient(90deg, #000 calc(var(--v, 1) * 100% - 6px), transparent calc(var(--v, 1) * 100% + 10px)), linear-gradient(0deg, #000 45%, transparent 82%);
}
.ic-hpfire-wrap.is-burning > .ic-bar { background: #120d0b; }
.ic-hpfire-wrap.is-burning .ic-bar__fill {
  background: linear-gradient(90deg, #8f0e08, #ff3d0f 62%, #ffb43c); box-shadow: inset 0 1px 0 rgba(255, 236, 190, .75), 0 0 6px rgba(255, 80, 20, .8);
  animation: ic-hp-beat 0.83s ease-in-out infinite;
}
.ic-hpfire-wrap.is-critical .ic-bar__fill { animation-duration: .5s; }
@keyframes ic-hp-beat { 0%, 100% { filter: brightness(1); } 18% { filter: brightness(1.55); } 36% { filter: brightness(1.1); } 52% { filter: brightness(1.35); } }
.ic-hud__heart:has(.ic-hpfire-wrap.is-burning) { box-shadow: 0 0 0 1px rgba(255, 106, 26, .55), 0 0 6px 1px rgba(255, 64, 0, .6); }
/* Layout grows while burning: a taller panel and bar give the flames room (judges r7: the bar was too small). */
.ic-hud__heart:has(.ic-hpfire-wrap.is-burning) { height: 74px; animation: ic-hp-glow .83s ease-in-out infinite; }
.ic-hud__heart:has(.ic-hpfire-wrap.is-critical) { animation-duration: .5s; }
@keyframes ic-hp-glow {
  0%, 100% { box-shadow: 0 0 0 1px rgba(255, 106, 26, .5), 0 0 6px 1px rgba(255, 64, 0, .45), inset 0 0 8px rgba(255, 64, 0, .25); }
  20% { box-shadow: 0 0 0 1px rgba(255, 140, 40, .9), 0 0 12px 3px rgba(255, 70, 0, .8), inset 0 0 14px rgba(255, 70, 0, .45); }
}
.ic-hpfire-wrap.is-burning > .ic-bar { height: 12px !important; }
.ic-hud__heart:has(.ic-hpfire-wrap.is-burning) .ic-hud__num { color: #ff7a3a; text-shadow: 0 0 6px rgba(255, 60, 0, .6); }
/* The tip: a fixed-size flame at the health edge, bigger and faster when critical, never shrinking with the bar. */
.ic-hpfire.is-tip {
  right: auto; width: 64px; aspect-ratio: 64 / 55.5; left: clamp(0px, calc(var(--v, 1) * 100% - 34px), calc(100% - 64px));
  background-size: 300% ${FRAMES * 100}%; background-position-x: 42%;
  animation-name: ic-hp-fire-tip; animation-duration: 1.9s; animation-delay: -.6s;
  transform: scaleY(.62); filter: contrast(1.3) brightness(1.6) saturate(1.15);
  -webkit-mask-image: radial-gradient(60% 90% at 50% 100%, #000 55%, transparent 100%); mask-image: radial-gradient(60% 90% at 50% 100%, #000 55%, transparent 100%);
}
.ic-hpfire-wrap.is-critical .ic-hpfire.is-tip { transform: scale(1.2, .78); animation-duration: 1.3s; }
@keyframes ic-hp-fire-tip { from { background-position: 42% 0; } to { background-position: 42% 100%; } }
.ic-hpfire-vignette {
  position: fixed; inset: 0; pointer-events: none; z-index: 30; opacity: 0;
  box-shadow: inset 0 0 180px 20px rgba(190, 18, 0, .42);
}
.ic-hpfire-vignette.is-burning { animation: ic-hp-vig .83s ease-in-out infinite; }
.ic-hpfire-vignette.is-critical { animation-duration: .5s; }
@keyframes ic-hp-vig { 0%, 100% { opacity: calc(.45 * var(--hpf, 0)); } 20% { opacity: var(--hpf, 0); } }
@keyframes ic-hp-fire { from { background-position: 0 0; } to { background-position: 0 100%; } }
@media (prefers-reduced-motion: reduce) { .ic-hpfire { animation-duration: 5s; } .ic-hpfire-wrap .ic-bar__fill, .ic-hud__heart, .ic-hpfire-vignette { animation: none !important; } .ic-hpfire-vignette.is-burning { opacity: calc(.5 * var(--hpf, 0)); } }
html[data-motion=reduce] .ic-hpfire { animation-duration: 5s; }
html[data-motion=reduce] .ic-hpfire-wrap .ic-bar__fill { animation: none !important; }
`;

export interface HpFire { set(urgency: number, ratio: string): void }

/** Wraps the bar track in place; the fill keeps its own --v. */
const NONE: HpFire = { set() {} };

export function attachHpFire(track: HTMLElement): HpFire {
  const doc = track.ownerDocument;
  // Test hosts with a minimal DOM (no replaceWith/head/body) keep the plain bar.
  if (typeof track.replaceWith !== "function" || !doc?.head || !doc.body) return NONE;
  if (!doc.getElementById(STYLE_ID)) {
    const style = doc.createElement("style");
    style.id = STYLE_ID; style.textContent = CSS;
    doc.head.append(style);
  }
  const wrap = doc.createElement("div");
  wrap.className = "ic-hpfire-wrap";
  track.replaceWith(wrap);
  // Behind the track: the bar stays on top and readable, the flames rise from behind it. The remaining health burns
  // hot; the lost part only smoulders, so the flames never read as a full bar.
  const embers = doc.createElement("div"), fire = doc.createElement("div"), tip = doc.createElement("div");
  embers.className = "ic-hpfire is-embers"; fire.className = "ic-hpfire is-hot"; tip.className = "ic-hpfire is-tip";
  for (const node of [embers, fire, tip]) node.setAttribute("aria-hidden", "true");
  wrap.append(embers, fire, tip, track);
  const vignette = doc.createElement("div");
  vignette.className = "ic-hpfire-vignette"; vignette.setAttribute("aria-hidden", "true");
  doc.body.append(vignette);
  let burning = false, isCritical = false, lastA = "", lastV = "";
  return {
    set(urgency, ratio) {
      const on = urgency > 0.02;
      if (on !== burning) { burning = on; wrap.classList.toggle("is-burning", on); vignette.classList.toggle("is-burning", on); }
      const critical = on && Number(ratio) < 0.1;
      if (critical !== isCritical) { isCritical = critical; wrap.classList.toggle("is-critical", critical); vignette.classList.toggle("is-critical", critical); }
      const a = Math.min(1, Math.max(0, urgency)).toFixed(2);
      if (a !== lastA) { lastA = a; wrap.style.setProperty("--hpf", a); vignette.style.setProperty("--hpf", a); }
      if (ratio !== lastV) { lastV = ratio; fire.style.setProperty("--v", ratio); tip.style.setProperty("--v", ratio); }
    },
  };
}
