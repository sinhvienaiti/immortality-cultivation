/** 604: frameless viewport HUD, assembled exclusively from the ticket's painted sources. */
import type { GradeId, SimEvent, World } from "../content/types";
import { hudWingsLayout } from "./screen-zones";
import type { Rect } from "./screen-zones";
import { paintedImage, place, setImageSource, WINGS_ART } from "./talisman-pouch";
import { HUD_WINGS_CSS } from "./styles/hud-wings-css";

const ICONS = ["flying-sword", "sword-qi-strike", "returning-sword-guard", "falling-sword-array"];
const GRADE_ART: Readonly<Record<GradeId, string>> = {
  "heaven-sent": "grade-gold", mastery: "grade-jade", adept: "grade-blue", novice: "grade-silver", backlash: "grade-silver",
};

/** A clockwise sector clips a duplicate of the painted edge; no generated ring geometry. */
export function cooldownClip(fraction: number): string {
  const end = Math.max(0, Math.min(1, fraction)) * Math.PI * 2;
  const points = ["50% 50%", "50% 0%"];
  for (const [angle, point] of [[Math.PI / 4, "100% 0%"], [3 * Math.PI / 4, "100% 100%"], [5 * Math.PI / 4, "0% 100%"], [7 * Math.PI / 4, "0% 0%"]] as const) {
    if (end >= angle) points.push(point);
  }
  const x = Math.sin(end), y = -Math.cos(end), radius = 50 / Math.max(Math.abs(x), Math.abs(y));
  points.push(`${50 + x * radius}% ${50 + y * radius}%`);
  return `polygon(${points.join(", ")})`;
}

export function createHudWings(root: HTMLElement, cells: readonly HTMLElement[]) {
  const doc = root.ownerDocument;
  if (!doc.getElementById("ic-hud-wings-style")) {
    const style = doc.createElement("style"); style.id = "ic-hud-wings-style"; style.textContent = HUD_WINGS_CSS; doc.head.append(style);
  }
  root.classList.toggle("ic-hud-wings", true);
  const left = paintedImage(doc, "ic-wing-strip", WINGS_ART + "wing-left.png");
  const right = paintedImage(doc, "ic-wing-strip", WINGS_ART + "wing-right.png");
  root.append(left, right);
  const aegis = doc.createElement("span"); aegis.className = "ic-still-mind-badge"; aegis.hidden = true;
  aegis.setAttribute("role", "status");
  const aegisBase = (import.meta.env.BASE_URL.endsWith("/") ? import.meta.env.BASE_URL : import.meta.env.BASE_URL + "/") + "assets/immortality-cultivation/fx/still-mind/";
  const aegisArt = paintedImage(doc, "ic-still-mind-badge-art", aegisBase + "slot-corona.png");
  const aegisNumber = doc.createElement("span");
  aegis.style.cssText = "position:relative;display:inline-flex;width:28px;height:28px;align-items:center;justify-content:center;flex:none;margin-left:6px;color:#def8ee;font-size:14px;line-height:1;vertical-align:middle";
  aegisArt.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;mix-blend-mode:screen;opacity:.75;pointer-events:none";
  aegisNumber.style.cssText = "position:relative;text-shadow:0 1px 3px #000";
  aegis.append(aegisArt, aegisNumber);
  const flashes = new Map<number, number>();
  const pending = new Set<number>();
  const previous = new Map<number, string>();
  const nodes = cells.slice(0, 4).map((cell, i) => {
    cell.classList.toggle("ic-wing-slot", true); cell.dataset.keepout = "";
    const shadow = paintedImage(doc, "ic-wing-shadow", WINGS_ART + "word-haze.png");
    const icon = paintedImage(doc, "ic-wing-icon", WINGS_ART + `jewel-crest-${ICONS[i]}.png`);
    const edge = paintedImage(doc, "ic-wing-edge", WINGS_ART + "slot-edge-round.png");
    const cooldown = paintedImage(doc, "ic-wing-cooldown", WINGS_ART + "slot-edge-round.png");
    const grades = Array.from({ length: 3 }, () => paintedImage(doc, "ic-wing-grade", WINGS_ART + "grade-silver.png"));
    cell.append(shadow, icon, edge, cooldown, ...grades);
    return { cell, icon, edge, cooldown, grades };
  });
  cells[4]!.hidden = true;
  return {
    onEvents(events: readonly SimEvent[], world: World, seat: number): void {
      for (const event of events) {
        if (!("seat" in event) || event.seat !== seat) continue;
        if (event.type === "slot-unlocked" || event.type === "slot-upgraded") pending.add(event.slot);
        else if (event.type === "slot-state") {
          const state = world.talismans?.slotState[seat]?.[event.slot];
          const key = state ? `${state.unlocked}:${state.level}:${state.grades.join(",")}` : "";
          if (previous.has(event.slot) && previous.get(event.slot) !== key) pending.add(event.slot);
        }
      }
    },
    frame(world: World, seat: number, width: number, height: number, now: number, reduced: boolean, cooldowns: readonly number[], hero?: Rect): void {
      const layers = world.talismans ? world.stillMind?.[seat]?.layers ?? 0 : 0;
      const health = doc.querySelector?.<HTMLElement>('.ic-hud__heart[aria-label="Health"]');
      if (health && aegis.parentElement !== health) health.append(aegis);
      aegis.hidden = !health || layers === 0;
      aegis.style.display = aegis.hidden ? "none" : "inline-flex";
      if (aegisNumber.textContent !== String(layers)) aegisNumber.textContent = String(layers);
      aegis.setAttribute("aria-label", `Still Mind Aegis: ${layers} of 3 layers`);
      const layout = hudWingsLayout(width, height);
      root.dataset.reduced = String(reduced);
      // The strips curve down from each outer icon toward the primary slot.
      place(left, { x: width / 2 - 500 * layout.scale, y: height * .66, w: 420 * layout.scale, h: 170 * layout.scale });
      place(right, { x: width / 2 + 80 * layout.scale, y: height * .66, w: 480 * layout.scale, h: 170 * layout.scale });
      const placed: Rect[] = [];
      nodes.forEach((n, i) => {
        const slot = i + 1, state = world.talismans?.slotState[seat]?.[slot];
        const unlocked = !!state?.unlocked, cooling = (cooldowns[i] ?? 0) > 0;
        const base = layout.slots[i]!;
        const icon = i === 0 ? 44 : 34;
        const font = i === 0 ? Math.max(32, 40 * layout.scale) : 30;
        const r = { ...base, icon, font, h: icon + Math.max(68, font * 1.1 + 28) };
        // Search around the hero and earlier slots rather than stacking displaced words.
        const touches = (a: Rect, b: Rect): boolean => a.x < b.x + b.w + 8 && a.x + a.w > b.x - 8 && a.y < b.y + b.h + 8 && a.y + a.h > b.y - 8;
        if (hero) {
          const clear = (a: Rect): boolean => a.x >= 12 && a.y >= 60 && a.x + a.w <= width - 12 && a.y + a.h <= height - 12
            && !touches(a, hero) && placed.every(other => !touches(a, other));
          if (!clear(r)) {
            const positions = [
              { x: base.x, y: hero.y + hero.h + 10 },
              { x: hero.x - r.w - 16, y: base.y },
              { x: hero.x + hero.w + 16, y: base.y },
              { x: base.x, y: hero.y - r.h - 16 },
              ...[.2, .4, .6, .8].flatMap(x => [.88, .6, .42].map(y => ({ x: width * x - r.w / 2, y: height * y - r.h / 2 }))),
            ];
            const at = positions.find(at => clear({ ...r, ...at }));
            if (at) { r.x = at.x; r.y = at.y; }
          }
        }
        placed.push(r);
        place(n.cell, r);
        n.cell.style.setProperty("--icon-size", r.icon + "px");
        n.cell.style.setProperty("--wing-font", r.font + "px");
        n.cell.dataset.unlocked = String(unlocked); n.cell.dataset.cooling = String(cooling);
        n.cell.style.setProperty("--slot-opacity", unlocked ? cooling ? "0.5" : "1" : "0.35");
        n.cooldown.hidden = !unlocked || !cooling;
        n.cooldown.style.setProperty("clip-path", cooldownClip(cooldowns[i] ?? 0));
        if (pending.has(slot) && !reduced) flashes.set(slot, now + 300);
        if (reduced) flashes.delete(slot);
        n.cell.dataset.flash = String(!reduced && (flashes.get(slot) ?? 0) > now);
        previous.set(slot, state ? `${unlocked}:${state.level}:${state.grades.join(",")}` : "");
        n.grades.forEach((g, k) => {
          const grade = state?.grades[k]; g.hidden = !unlocked || k >= (state?.level ?? 0) || !grade;
          g.dataset.grade = grade ?? "";
          g.style.setProperty("left", `calc(50% + ${(k - ((state?.level ?? 0) - 1) / 2) * 12}px - 5px)`);
          if (grade) setImageSource(g, WINGS_ART + GRADE_ART[grade] + ".png");
        });
      });
      pending.clear();
    },
  };
}
