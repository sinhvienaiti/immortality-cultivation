/** Existing Firefly atlas (ui-hp-fire-strip-v4). Its luminance cuts the flame
 * colour on every skin, anchored behind the 20px health brush. */
const STYLE_ID = "ic-hp-fire-style";
const FRAMES = 30;
const CSS = `
.ic-hpfire-wrap { position: relative; min-width: 0; display: flex; align-items: center; }
.ic-hud__heart .ic-hpfire-wrap { flex: 1; align-self: stretch; }
.ic-hpfire-wrap > .ic-bar { flex: 1; width: 100%; position: relative; z-index: 1; }
.ic-hpfire {
  position:absolute; left:0; right:0; bottom:calc(50% - 10px); aspect-ratio:512 / 148; pointer-events:none;
  transform-origin:50% 100%; transform:scaleY(.78); opacity:var(--hpf,0);
  background:var(--hud-flame);
  --atlas:url("/assets/immortality-cultivation/ui-fx/hp-fire.atlas.webp");
  mask-image:var(--atlas), linear-gradient(90deg, transparent, black 8%, black calc(var(--v,1) * 100% - 4px), transparent calc(var(--v,1) * 100% + 12px));
  mask-mode:luminance,alpha; mask-composite:intersect; mask-repeat:no-repeat;
  mask-size:100% ${FRAMES * 100}%, 100% 100%; mask-position:0 0, 0 0;
  animation:ic-hp-fire-cut 2.5s steps(${FRAMES}, jump-none) infinite;
  visibility:hidden;
}
.ic-hpfire-wrap.is-burning .ic-hpfire {visibility:visible}
.ic-hpfire-wrap.is-burning .ic-bar__fill {animation:ic-hp-beat .83s ease-in-out infinite}
.ic-hpfire-wrap.is-critical .ic-bar__fill {animation-duration:.5s}
@keyframes ic-hp-beat { 0%, 100% { filter: brightness(1); } 18% { filter: brightness(1.55); } 36% { filter: brightness(1.1); } 52% { filter: brightness(1.35); } }
/* Keep the tip centred on the cut even at very low health. */
.ic-hpfire.is-tip {
  right:auto; width:min(64px,100%); aspect-ratio:64 / 55.5;
  left:calc(var(--v,1) * 100%); translate:-50% 0; transform:scaleY(.62);
  mask-image:var(--atlas), radial-gradient(50% 95% at 50% 100%, black 40%, transparent 100%);
  mask-size:300% ${FRAMES * 100}%, 100% 100%;
  animation-name:ic-hp-fire-cut-tip; animation-duration:1.9s; animation-delay:-.6s;
}
.ic-hpfire-wrap.is-critical .ic-hpfire.is-tip {transform:scale(1.2,.78); animation-duration:1.3s}
@keyframes ic-hp-fire-cut { from { mask-position: 0 0, 0 0; } to { mask-position: 0 100%, 0 0; } }
@keyframes ic-hp-fire-cut-tip { from { mask-position: 42% 0, 0 0; } to { mask-position: 42% 100%, 0 0; } }
.ic-hpfire-vignette {
  position: fixed; inset: 0; pointer-events: none; z-index: 30; opacity: 0;
  box-shadow: inset 0 0 180px 20px rgba(190, 18, 0, .42);
}
.ic-hpfire-vignette.is-burning { animation: ic-hp-vig .83s ease-in-out infinite; }
.ic-hpfire-vignette.is-critical { animation-duration: .5s; }
@keyframes ic-hp-vig { 0%, 100% { opacity: calc(.45 * var(--hpf, 0)); } 20% { opacity: var(--hpf, 0); } }
@media (prefers-reduced-motion: reduce) {
  .ic-hpfire-wrap.is-burning .ic-hpfire {animation-duration:5s}
  .ic-hpfire-wrap.is-burning .ic-bar__fill, .ic-hpfire-vignette.is-burning {animation:none}
  .ic-hpfire-vignette.is-burning {opacity:calc(.5 * var(--hpf,0))}
}
html[data-motion=reduce] .ic-hpfire-wrap .ic-hpfire {animation-duration:5s}
html[data-motion=reduce] .ic-hpfire-wrap .ic-bar__fill {animation:none}
`;

export interface HpFire { set(urgency: number, ratio: string): void; dispose(): void }

/** Wraps the bar track in place; the fill keeps its own --v. */
const NONE: HpFire = { set() {}, dispose() {} };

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
  const fire = doc.createElement("div"), tip = doc.createElement("div");
  fire.className = "ic-hpfire is-hot"; tip.className = "ic-hpfire is-tip";
  for (const node of [fire, tip]) node.setAttribute("aria-hidden", "true");
  wrap.append(fire, tip, track);
  const vignette = doc.createElement("div");
  vignette.className = "ic-hpfire-vignette"; vignette.setAttribute("aria-hidden", "true");
  doc.body.append(vignette);
  let burning = false, isCritical = false, lastA = "", lastV = "";
  return {
    dispose() { vignette.remove(); },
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
