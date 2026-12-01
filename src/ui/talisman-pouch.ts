/** 604: painted pouch layers; word nodes belong to the existing typing presenter. */
import { TALISMANS } from "../content/data/talismans";
import type { TalismanTier, World } from "../content/types";
import { hudWingsLayout, type Rect } from "./screen-zones";
import { TALISMAN_ART } from "../view/talisman-art";
import { reducedParticleCount, reducedVfx } from "../view/reduced-motion";

export const WINGS_ART = "/assets/immortality-cultivation/ui/hud-wings/";
export const TIER_COLOUR: Readonly<Record<TalismanTier, string>> = { mortal: "#c6d3dc", spirit: "#80bfff", heaven: "#e5bd68" };
export function pouchView(world: World, seat: number) {
  const state = world.talismans;
  return (state?.pouch[seat] ?? []).slice(0, Math.min(4, state?.pouchSize[seat] ?? 3)).map(item => {
    const def = TALISMANS[item.talisman];
    const cooling = world.tick < (def.quick ? state!.quickCooldownUntil : state!.realmCooldownUntil);
    return { ...item, tier: def.tier, art: TALISMAN_ART[def.tier].hud,
      cooling, sealed: item.sealed && item.sealedUntil > world.tick, dim: cooling || item.sealed && item.sealedUntil > world.tick || item.readyPending };
  });
}

export function paintedImage(doc: Document, name: string, src: string): HTMLImageElement {
  const img = doc.createElement("img"); img.className = name; img.setAttribute("src", src); img.alt = ""; img.setAttribute("aria-hidden", "true");
  return img;
}
export function setImageSource(image: HTMLImageElement, src: string): void {
  if (image.getAttribute("src") !== src) image.setAttribute("src", src);
}
export function place(node: HTMLElement, r: { x: number; y: number; w: number; h: number }): void {
  node.style.setProperty("left", r.x + "px"); node.style.setProperty("top", r.y + "px");
  node.style.setProperty("width", r.w + "px"); node.style.setProperty("height", r.h + "px");
}

export function createTalismanPouch(root: HTMLElement, cells: readonly HTMLElement[]) {
  const doc = root.ownerDocument;
  const group = doc.createElement("div"); group.className = "ic-talisman-pouch";
  group.setAttribute("role", "group"); group.setAttribute("aria-label", "Talisman pouch");
  root.append(group);
  const count = doc.createElement("span"); count.className = "ic-pouch-count"; group.append(count);
  const nodes = cells.map(cell => {
    cell.classList.toggle("ic-pouch-cell", true); cell.dataset.keepout = "";
    const halo = paintedImage(doc, "ic-pouch-halo", WINGS_ART + "presence-mortal.png");
    const icon = paintedImage(doc, "ic-pouch-icon", WINGS_ART + "talisman-mortal.v7.png");
    const edge = paintedImage(doc, "ic-pouch-edge", WINGS_ART + "edge-mortal.png");
    const seal = paintedImage(doc, "ic-pouch-seal", WINGS_ART + "edge-sealed.png");
    const wisps = Array.from({ length: 2 }, () => {
      const node = doc.createElement("i"); node.className = "ic-pouch-wisp"; node.setAttribute("aria-hidden", "true"); return node;
    });
    const quantity = doc.createElement("span"); quantity.className = "ic-pouch-quantity"; quantity.textContent = "×1";
    const action = doc.createElement("span"); action.className = "ic-pouch-action"; action.textContent = "Type";
    cell.append(halo, icon, edge, seal, ...wisps, action, quantity); group.append(cell);
    return { cell, halo, icon, edge, seal, wisps, action, quantity };
  });
  return {
    frame(world: World, seat: number, width: number, height: number, reduced: boolean, now: number, hero?: Rect): void {
      const capacity = Math.min(4, world.talismans?.pouchSize[seat] ?? 3);
      const items = pouchView(world, seat), layout = hudWingsLayout(width, height, capacity);
      // Move the complete pouch together only if the drawn hero reaches its row.
      const first = layout.pouch[0]!, last = layout.pouch[capacity - 1]!;
      const overlaps = hero && hero.x < last.x + last.w && hero.x + hero.w > first.x
        && hero.y < first.y + first.h && hero.y + hero.h > first.y;
      const shift = overlaps ? Math.min(0, hero!.y - first.h - 12 - first.y) : 0;
      const countText = `Talismans ${items.length} / ${capacity}`;
      if (count.textContent !== countText) count.textContent = countText;
      count.style.setProperty("left", layout.pouch[0]!.x + "px");
      count.style.setProperty("top", Math.max(0, layout.pouch[0]!.y + shift - 24) + "px");
      nodes.forEach((n, i) => {
        const item = items[i]; n.cell.hidden = i >= capacity;
        place(n.cell, { ...layout.pouch[i]!, y: layout.pouch[i]!.y + shift });
        const size = Math.max(44, 60 * layout.scale);
        const bounds = item?.tier === "heaven" ? 89 : item?.tier === "spirit" ? 86 : 80;
        n.cell.style.setProperty("--pouch-art-size", size * 128 / bounds + "px");
        n.cell.style.setProperty("--pouch-frame", Math.max(64, 88 * layout.scale) + "px");
        n.cell.style.setProperty("--pouch-font", Math.max(18, 22 * layout.scale) + "px");
        n.cell.dataset.pouchUid = item ? String(item.uid) : "";
        n.cell.dataset.tier = item?.tier ?? "mortal";
        n.cell.dataset.sealed = String(!!item?.sealed);
        n.cell.style.setProperty("--pouch-opacity", item?.dim ? "0.35" : item ? "1" : "0.2");
        n.cell.style.setProperty("--tier-color", TIER_COLOUR[item?.tier ?? "mortal"]);
        n.icon.hidden = !item; n.halo.hidden = !item; n.seal.hidden = !item?.sealed;
        n.action.hidden = !item; n.quantity.hidden = !item;
        const label = item ? `${TALISMANS[item.talisman].name}; type ${world.words.live[item.wordIndex]?.text ?? ""}` : "Empty talisman place";
        if (n.cell.getAttribute("aria-label") !== label) n.cell.setAttribute("aria-label", label);
        const phase = (now / 80 * reducedVfx("hudPouch", reduced).speed) % 16, current = Math.floor(phase), blend = phase - current;
        n.wisps.forEach((w, k) => {
          const frame = (current + k) % 16;
          w.hidden = !item || k >= reducedParticleCount(n.wisps.length, reduced) || item.dim;
          w.style.setProperty("background-position", `${frame % 4 * 100 / 3}% ${Math.floor(frame / 4) * 100 / 3}%`);
          w.style.setProperty("--wisp-alpha", String(reduced ? 0.6 : k === 0 ? 1 - blend : blend));
        });
        setImageSource(n.edge, WINGS_ART + `edge-${item?.tier ?? "mortal"}.png`);
        if (item) {
          setImageSource(n.icon, item.art);
          setImageSource(n.halo, WINGS_ART + `presence-${item.tier}.png`);
        }
      });
    },
  };
}
