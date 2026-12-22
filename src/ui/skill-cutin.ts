import { GRADES, TALISMANS } from "../content/data/talismans";
import type { GradeId, TalismanId } from "../content/types";
import { dress, node, picture, type RealmAssets } from "./realm/assets";
import { layoutCutin, placeBox, REALM_FINISH_MS, REALM_BACKLASH_MS } from "./realm/layout";
import { CUTIN_Z, installRealmOverlayCss } from "./styles/realm-overlay-css";
/** Measured on each approved 1920 × 1080 image; same points drive exported PNG alpha. */
export const CUTIN_BANDS = {
  cloudpiercer: [[0, 448], [1920, 168], [1920, 683], [0, 921]],
  "swordfall-formation": [[0, 448], [1920, 168], [1920, 683], [0, 921]],
  "crescent-barrage": [[0, 447], [1920, 168], [1920, 677], [0, 914]],
  "celestial-sword-rain": [[0, 448], [1920, 168], [1920, 683], [0, 921]],
} as const;
export function cutinClip(id: keyof typeof CUTIN_BANDS): string {
  return `polygon(${CUTIN_BANDS[id].map(([x, y]) => `${x / 1920 * 100}% ${y / 1080 * 100}%`).join(", ")})`;
}
export const CUTIN_IMAGES: Readonly<Partial<Record<TalismanId, string>>> = {
  cloudpiercer: "cutin-cloudpiercer.v2-try2.png",
  "swordfall-formation": "cutin-swordfall-formation.v2-try1.png",
  "crescent-barrage": "cutin-crescent-barrage.v2-try1.png",
  "celestial-sword-rain": "cutin-celestial-sword-rain.v2-try1.png",
};
export interface CutinRequest { readonly talisman: TalismanId; readonly quick: boolean; readonly grade: GradeId; readonly sealMs?: number }
export function createSkillCutin(host: HTMLElement, options: { readonly assets: RealmAssets; reduced(): boolean; realmOpen?(): boolean }) {
  const doc = host.ownerDocument, root = node(doc, "div", "cutin");
  installRealmOverlayCss(doc);
  const restoreRealm = () => {
    if (!doc.body) return;
    if (options.realmOpen?.()) doc.body.dataset.realm = "open";
    else delete doc.body.dataset.realm;
  };
  Object.assign(root.style, { position: "fixed", inset: "0", zIndex: String(CUTIN_Z), display: "grid", placeItems: "center", pointerEvents: "none", fontFamily: "'Cormorant Garamond', Georgia, serif", backgroundColor: "var(--th-cutin-veil-long)", backdropFilter: "blur(12px)" });
  root.hidden = true; host.append(root);
  let until = 0, started = 0, duration = 0, long = false;
  return {
    get isOpen() { return !root.hidden; },
    show(request: CutinRequest, now: number): void {
      root.replaceChildren(); root.hidden = false; if (doc.body) doc.body.dataset.realm = "cutin";
      root.dataset.motion = options.reduced() ? "fade" : "slide";
      const image = CUTIN_IMAGES[request.talisman], grade = GRADES[request.grade];
      long = !!image && !request.quick && (request.grade === "heaven-sent" || request.grade === "mastery");
      const backlash = request.grade === "backlash";
      root.dataset.presentation = long ? "cutin" : backlash ? "backlash" : "finish";
      root.style.backgroundColor = long ? "var(--th-cutin-veil-long)" : "var(--th-cutin-veil-short)";
      root.style.backdropFilter = long ? "blur(12px)" : "none";
      duration = long ? grade.cutInMs : backlash ? REALM_BACKLASH_MS : REALM_FINISH_MS; started = now; until = now + duration;
      if (long) {
        const art = node(doc, "img", "cutin-art") as HTMLImageElement;
        art.setAttribute("src", `/assets/immortality-cultivation/ui/cutins/${image}`); art.alt = "";
        Object.assign(art.style, { position: "absolute", objectFit: "contain", clipPath: cutinClip(request.talisman as keyof typeof CUTIN_BANDS) }); root.append(art);
      }
      if (backlash) {
        const rim = node(doc, "div", "backlash-rim");
        Object.assign(rim.style, { position: "absolute", inset: "0", borderStyle: "solid", borderWidth: "24px", borderImageSource: `url("${options.assets.url("backlash-rim")}")`, borderImageSlice: "30%", borderImageWidth: "1", filter: "sepia(1) saturate(4) hue-rotate(320deg)", opacity: ".6", pointerEvents: "none" });
        root.append(rim);
      } else if (!long) {
        const corona = picture(doc, options.assets, "slot-corona", "finish-corona");
        Object.assign(corona.style, { position: "absolute", objectFit: "contain", mixBlendMode: "screen", opacity: ".4" }); root.append(corona);
      }
      if (!long) {
        const seconds = request.sealMs !== undefined && Number.isFinite(request.sealMs) && request.sealMs > 0 ? ` · ${Math.ceil(request.sealMs / 1000)} s` : "";
        const label = node(doc, "div", "finish-label", backlash ? `Backlash · sealed${seconds}` : `${grade.name} · ${TALISMANS[request.talisman].name}`);
        dress(label, options.assets, "label-plaque");
        Object.assign(label.style, { position: "absolute", display: "grid", placeItems: "center", borderWidth: "12px", color: "var(--th-realm-metric-ivory)", textShadow: "0 1px 2px var(--th-cutin-shadow)", whiteSpace: "nowrap", fontWeight: "700" }); root.append(label);
      }
      const badge = node(doc, "div", "grade-badge", grade.name);
      Object.assign(badge.style, { backgroundImage: `url("${options.assets.url("grade-badge")}")`, backgroundSize: "100% 100%", backgroundRepeat: "no-repeat" });
      Object.assign(badge.style, { position: "absolute", display: "grid", placeItems: "center", boxSizing: "border-box", whiteSpace: "nowrap", fontWeight: "700", color: request.grade === "backlash" ? "var(--th-realm-metric-cinnabar)" : "var(--th-realm-metric-gold)", textShadow: "0 2px 6px var(--th-cutin-badge-shadow)" });
      root.append(badge);
      this.frame(now);
    },
    frame(now: number): void {
      if (root.hidden) return;
      if (now >= until) { root.hidden = true; restoreRealm(); return; }
      const elapsed = Math.max(0, now - started), opacity = Math.min(1, elapsed / 100, (until - now) / 100);
      root.style.opacity = String(opacity);
      const reduced = options.reduced(); root.dataset.motion = reduced ? "fade" : "slide";
      const art = root.querySelector<HTMLElement>('[data-role="cutin-art"]');
      const layout = layoutCutin(doc.defaultView?.innerWidth ?? 1920, doc.defaultView?.innerHeight ?? 1080);
      if (art) placeBox(art, layout.band);
      const badge = root.querySelector<HTMLElement>('[data-role="grade-badge"]');
      if (badge) {
        const box = long ? layout.badge : { ...layout.badge, x: ((doc.defaultView?.innerWidth ?? 1920) - layout.badge.w) / 2, y: ((doc.defaultView?.innerHeight ?? 1080) - layout.badge.h) / 2 };
        placeBox(badge, box);
        if (!long) {
          const w = Math.min(190, layout.band.w * .12), h = w * 244 / 272;
          Object.assign(box, { w, h, x: ((doc.defaultView?.innerWidth ?? 1920) - w) / 2, y: ((doc.defaultView?.innerHeight ?? 1080) - h) / 2 - 30 });
          placeBox(badge, box);
          badge.style.transform = reduced || root.dataset.presentation === "backlash" ? "none" : `scale(${.85 + .15 * Math.min(1, elapsed / 350)})`;
          const corona = root.querySelector<HTMLElement>('[data-role="finish-corona"]');
          if (corona) {
            placeBox(corona, { x: box.x - box.w * .25, y: box.y + box.h / 2 - box.w * .75, w: box.w * 1.5, h: box.w * 1.5 });
            corona.style.opacity = String(.4 * Math.min(1, (until - now) / 250));
          }
          const label = root.querySelector<HTMLElement>('[data-role="finish-label"]');
          if (label) {
            const width = Math.min(layout.band.w * .8, Math.max(330, (label.textContent?.length ?? 1) * 13 + 48));
            placeBox(label, { x: ((doc.defaultView?.innerWidth ?? 1920) - width) / 2, y: box.y + box.h + 12, w: width, h: 56 });
            label.style.fontSize = `${Math.min(26, (width - 32) / Math.max(1, label.textContent?.length ?? 1) / .56)}px`;
          }
        }
        badge.style.fontSize = `${Math.min(36, box.w * .7 / Math.max(1, badge.textContent?.length ?? 1) / .56)}px`;
      }
      if (art) art.style.transform = reduced ? "none" : `translateX(${Math.max(0, 1 - elapsed / Math.min(220, duration)) * -12}%)`;
      const rim = root.querySelector<HTMLElement>('[data-role="backlash-rim"]');
      if (rim) rim.style.opacity = String(.6 * Math.max(0, 1 - elapsed / REALM_BACKLASH_MS));
    },
    reset(): void { root.hidden = true; root.replaceChildren(); restoreRealm(); },
    dispose(): void { root.remove(); restoreRealm(); },
  };
}
