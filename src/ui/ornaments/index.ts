/**
 * Pictures around the system panels: one `attachOrnaments(screen, panel)` per
 * screen, right after the panel joins its host. They mount when the panel
 * shows and are removed when it hides or leaves the page, so a closed panel
 * costs nothing; the files load on the first open and never hold the panel
 * back. They take no focus, no pointer and no layout space: two clipped,
 * absolute, aria-hidden boxes, one before the panel and one after it (some
 * screens have a third one in the panel, under its content).
 * What stands where: table.ts. How it moves: css.ts.
 */
import { el } from "../skin";
import { ORNAMENT_CSS } from "./css";
import { ORNAMENTS, type Motion, type OrnamentLayer, type OrnamentScreen, type OrnamentSpec } from "./table";

export { ORNAMENTS, type OrnamentScreen } from "./table";

const ART = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/ornaments/";
const STYLE_ID = "ic-ornaments-css";

export interface Edges { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

type Side = "back" | "inside" | "front";
const layersOf = (spec: OrnamentSpec): readonly OrnamentLayer[] => [...spec.back, ...spec.inside ?? [], ...spec.front];

/** The spec with the pictures of this `lead`; null when a layer has none for it. */
export function ornamentFor(spec: OrnamentSpec, lead = ""): OrnamentSpec | null {
  const pick = (item: OrnamentLayer): OrnamentLayer => item.byLead ? { ...item, ...item.byLead[lead]! } : item;
  if (layersOf(spec).some(item => item.byLead && !item.byLead[lead])) return null;
  return { ...spec, back: spec.back.map(pick), front: spec.front.map(pick) };
}

/** The screen's scale for this view and panel; 0: no room, show nothing. */
export function ornamentScale(spec: OrnamentSpec, width: number, height: number, panel: Edges, others: readonly Edges[] = []): number {
  if (panel.right <= panel.left || panel.right - panel.left < (spec.minPanelWidth ?? 0)) return 0;
  const fit = spec.room ? (width * (spec.roomTo ?? 1) - panel.right) / spec.room : width / 1920;
  const own = spec.fitHeight ? (panel.bottom - panel.top - spec.fitHeight[0]) / spec.fitHeight[1] : Infinity;
  const full = Math.max(spec.floor ?? 0, Math.min(height / 1080, fit, own));
  const figure = layersOf(spec).find(item => item.id === spec.figure)!;
  const clear = (scale: number): boolean => {
    const moved = { ...panel, right: panel.right + ornamentShift(spec, scale, width, panel) };
    return (figure.solid ?? [figure.box]).every(box => {
      const f = ornamentBox({ ...figure, box }, scale, width, height, moved);
      return !others.some(o => o.left < f.right && f.left < o.right && o.top < f.bottom && f.top < o.bottom);
    });
  };
  const least = Math.max(spec.hideBelow ?? 0, spec.shrinkTo ? Math.min(full, spec.shrinkTo * Math.min(height / 1080, 1)) : full);
  // Steps of 1/24 of the full size: enough to stop just short of the text.
  for (let scale = full; scale >= least - 1e-6; scale -= full / 24) if (clear(scale)) return scale;
  return 0;
}

/** How far every layer right of the panel moves left, px ≤ 0, so that the figure stands whole inside the screen. */
export function ornamentShift(spec: OrnamentSpec, scale: number, width: number, panel: Edges): number {
  return spec.shift ? Math.round(Math.min(0, width - 8 - (panel.right + spec.shift * scale))) : 0;
}

/** A layer's place in the view, whole pixels. */
export function ornamentBox(item: OrnamentLayer, scale: number, width: number, height: number, panel: Edges): Edges {
  const x = item.ax === "view-left" ? 0 : item.ax === "panel-left" ? panel.left : panel.right;
  const y = item.ay === "view-bottom" ? height : item.ay === "panel-top" ? panel.top : panel.bottom;
  const [dx, dy, w, h] = item.box;
  const left = Math.round(x + dx * scale), top = Math.round(y + dy * scale);
  return { left, top, right: left + Math.round(item.tile ? width + item.tile * scale : w * scale), bottom: top + Math.round(h * scale) };
}

function motionVars(motion: Motion | undefined, item: OrnamentLayer, scale: number): Record<string, string> {
  const px = (v: number): string => (v * scale).toFixed(2) + "px";
  const op = item.opacity ?? 1, r = item.rotate ?? 0;
  const vars: Record<string, string> = { "--o-op": String(op), "--o-r0": r + "deg", "--o-sy": String(item.scaleY ?? 1) };
  if (!motion) return vars;
  vars["--o-t"] = (motion.kind === "breathe" || motion.kind === "float" ? motion.period / 2 : motion.period) + "s";
  if (motion.kind === "breathe" || motion.kind === "twinkle") {
    vars["--o-lo"] = (motion.opacity[0] * op).toFixed(3);
    vars["--o-hi"] = (motion.opacity[1] * op).toFixed(3);
  }
  if (motion.kind === "breathe") {
    if (motion.sway) { vars["--o-sway"] = motion.sway.deg + "deg"; vars["--o-t2"] = motion.sway.period / 2 + "s"; }
    if (motion.spin) vars["--o-t2"] = motion.spin + "s";
  } else if (motion.kind === "float") {
    Object.assign(vars, { "--o-x0": px(motion.x[0]), "--o-x1": px(motion.x[1]), "--o-y0": px(motion.y[0]), "--o-y1": px(motion.y[1]), "--o-r0": motion.rotate[0] + "deg", "--o-r1": motion.rotate[1] + "deg" });
  } else if (motion.kind === "drift") {
    Object.assign(vars, { "--o-x1": px(motion.dx), "--o-y1": px(motion.dy), "--o-r1": r + motion.turn + "deg", "--o-d": motion.delay + "s" });
  } else if (motion.kind === "scroll") {
    const far = px(-(item.tile ?? 0));
    Object.assign(vars, { "--o-x0": motion.dir < 0 ? "0px" : far, "--o-x1": motion.dir < 0 ? far : "0px" });
  } else Object.assign(vars, { "--o-s0": String(motion.scale[0]), "--o-s1": String(motion.scale[1]), "--o-d": motion.delay + "s" });
  return vars;
}

function moveName(motion: Motion): string {
  if (motion.kind === "breathe") return motion.sway ? "sway" : motion.spin ? "spin" : "breathe";
  return motion.kind === "drift" && motion.soft ? "puff" : motion.kind;
}

/** How far the layers right of the panel slide behind it, px ≤ 0: a narrow screen's edge must not cut the figure. */
export function ornamentLean(spec: OrnamentSpec, scale: number, width: number, height: number, panel: Edges): number {
  if (!spec.lean || scale >= height / 1080) return 0;
  const figure = ornamentBox(layersOf(spec).find(item => item.id === spec.figure)!, scale, width, height, panel);
  return -Math.round(Math.min(spec.lean * scale, Math.max(0, figure.right - width)));
}

interface Mounted {
  readonly spec: OrnamentSpec;
  readonly lead: string | undefined;
  readonly boxes: readonly HTMLElement[];
  readonly nodes: readonly (readonly [OrnamentLayer, HTMLElement])[];
  readonly shadow: HTMLElement | null;
  key: string;
}

/** Dresses `panel` whenever it shows and `when()` holds. Returns the detach. */
export function attachOrnaments(screen: OrnamentScreen, panel: HTMLElement, when: () => boolean = () => true): () => void {
  const doc = panel.ownerDocument;
  const view = doc.defaultView;
  const host = panel.parentElement;
  // Node tests drive the panels on a stand-in document: no observers, no ornaments.
  if (!view?.MutationObserver || !host) return () => {};
  const base = ORNAMENTS[screen];
  let live: Mounted | null = null;

  const wareOf = (selector: string): string => panel.querySelector<HTMLImageElement>(selector)?.src ?? "";

  const mount = (spec: OrnamentSpec): Mounted => {
    if (!doc.getElementById(STYLE_ID)) {
      const style = el(doc, "style");
      style.id = STYLE_ID;
      style.textContent = ORNAMENT_CSS;
      doc.head.append(style);
    }
    const nodes: [OrnamentLayer, HTMLElement][] = [];
    const pending: HTMLImageElement[] = [];
    const picture = (src: string): HTMLImageElement => {
      const image = el(doc, "img");
      image.alt = "";
      image.draggable = false;
      if (src) image.src = src;
      pending.push(image);
      return image;
    };
    const build = (side: Side): HTMLElement => {
      const box = el(doc, "div", "ic-orn");
      box.dataset.screen = screen;
      box.dataset.side = side;
      if (spec.dims) box.dataset.dims = "";
      box.setAttribute("aria-hidden", "true");
      if (side !== "inside") box.style.zIndex = String(spec.z[side]);
      const items = spec[side]!;
      for (const item of items) {
        // A tiled strip is a background: its picture is loaded here only to be waited for.
        let node: HTMLElement = picture(item.mirrors ? wareOf(item.mirrors) : ART + item.file + ".webp");
        if (item.tile) {
          node = el(doc, "div");
          node.style.backgroundImage = `url("${ART + item.file}.webp")`;
        } else if (items.some(other => other.on === item.id)) {
          const group = el(doc, "div", "ic-orn__with");
          group.append(node);
          node = group;
        }
        node.dataset.layer = item.id;
        if (item.motion) node.dataset.move = moveName(item.motion);
        (item.on ? nodes.find(([other]) => other.id === item.on)![1] : box).append(node);
        nodes.push([item, node]);
      }
      return box;
    };
    const back = build("back"), front = build("front");
    let shadow: HTMLElement | null = null;
    if (spec.shadow) {
      shadow = el(doc, "div", "ic-orn__shadow");
      shadow.style.boxShadow = spec.shadow;
      back.append(shadow);
    }
    if (spec.scrim) {
      const scrim = el(doc, "div", "ic-orn__scrim");
      scrim.style.background = spec.scrim;
      back.prepend(scrim);
    }
    panel.before(back);
    panel.after(front);
    const boxes = [back, front];
    if (spec.inside) {
      const inside = build("inside");
      panel.append(inside);
      boxes.push(inside);
    }
    // All pictures appear together, once decoded; a missing file leaves only its own gap.
    void Promise.allSettled(pending.map(image => image.decode?.())).then(() => {
      for (const box of boxes) box.dataset.ready = "";
    });
    return { spec, lead: panel.dataset.lead, boxes, nodes, shadow, key: "" };
  };

  const unmount = (): void => {
    for (const box of live?.boxes ?? []) box.remove();
    if (live && base.reach) host.style.removeProperty("--ic-orn-reach");
    if (live && base.keep) host.style.removeProperty("--ic-orn-keep");
    live = null;
  };

  // A card beside the panel can open or close at any time, also while there is no room for the ornaments.
  const beside = new WeakSet<Element>();
  const watchBeside = (): void => {
    if (base.avoid) for (const other of host.querySelectorAll(base.avoid)) if (!beside.has(other)) {
      beside.add(other);
      watch.observe(other, { attributes: true, attributeFilter: ["style", "hidden"] });
    }
  };

  const sync = (): void => {
    if (!panel.isConnected) return detach();
    const lead = panel.dataset.lead, part = base.part ? panel.querySelector<HTMLElement>(base.part) : panel;
    if (panel.closest('[hidden],[aria-hidden="true"]') || !part || !when()) return unmount();
    watchBeside();
    if (live && live.lead !== lead) unmount();
    const spec = live?.spec ?? ornamentFor(base, lead);
    if (!spec) return;
    const frame = host.getBoundingClientRect(), { width, height } = frame;
    if (spec.keep) {
      // css.ts moves the part's left end only outwards when it narrows it, so this decision holds.
      const scale = ornamentScale(spec, width, height, { left: 0, top: 0, right: 1, bottom: 1 });
      const left = part.getBoundingClientRect().left - frame.left, rem = parseFloat(view.getComputedStyle(doc.documentElement).fontSize) || 16;
      if (!scale || width - spec.keep * scale - left < spec.partMin! * rem) return unmount();
      live ??= mount(spec);
      host.style.setProperty("--ic-orn-keep", Math.round(spec.keep * scale) + "px");
      track(part);
    }
    // The panel opens at 98.5 % of its size: take its layout size about the same centre.
    const settled = (seen: number, laid: number): number => Math.abs(laid - seen) < 1 ? seen : laid || seen;
    const settle = (node: HTMLElement): Edges => {
      const shown = node.getBoundingClientRect(), w = settled(shown.width, node.offsetWidth), h = settled(shown.height, node.offsetHeight);
      const left = shown.left + (shown.width - w) / 2 - frame.left, top = shown.top + (shown.height - h) / 2 - frame.top;
      return { left, top, right: left + w, bottom: top + h };
    };
    const place = (r: Edges): Edges => ({ left: r.left - frame.left, top: r.top - frame.top, right: r.right - frame.left, bottom: r.bottom - frame.top });
    const edges = settle(part), avoid = spec.avoid ? [...host.querySelectorAll<HTMLElement>(spec.avoid)].filter(node => !node.closest("[hidden]")) : [];
    const others = avoid.map(node => place(node.getBoundingClientRect())).filter(r => r.right > r.left);
    if (spec.shrinkTo) avoid.forEach(track);
    const scale = ornamentScale(spec, width, height, edges, others);
    if (!scale) return unmount();
    live ??= mount(spec);
    for (const [item, node] of live.nodes) if (item.mirrors) {
      const src = wareOf(item.mirrors), image = node as HTMLImageElement;
      if (src && image.src !== src) image.src = src;
      image.hidden = !src;
    }
    const card = spec.behind ? panel.querySelector<HTMLElement>(spec.behind) : null, hole = card && place(card.getBoundingClientRect());
    if (card) track(card);
    const key = [width, height, scale, edges.left, edges.top, edges.right, edges.bottom, panel.dataset.last !== undefined, hole?.left, hole?.top, hole?.right, hole?.bottom].join("/");
    if (key === live.key) return;
    live.key = key;
    if (spec.reach) host.style.setProperty("--ic-orn-reach", Math.ceil(spec.reach * scale) + "px");
    const shift = ornamentShift(spec, scale, width, edges), stand = { ...edges, right: edges.right + shift };
    const lean = ornamentLean(spec, scale, width, height, edges), under = { ...stand, right: stand.right + lean };
    // The layers in the panel count from their own box, which starts inside the panel's frame.
    const inner = live.boxes[2], outer = inner && part !== panel ? settle(panel) : edges;
    const origin = inner ? { left: outer.left + panel.clientLeft + inner.offsetLeft, top: outer.top + panel.clientTop + inner.offsetTop } : null;
    const seats = new Map<string, Edges>();
    for (const [item, node] of live.nodes) {
      const box = ornamentBox(item, scale, width, height, spec.back.includes(item) ? under : stand);
      const seat = item.on ? seats.get(item.on)! : spec.inside?.includes(item) ? origin : null;
      seats.set(item.id, box);
      const { style } = node;
      style.left = box.left - (seat?.left ?? 0) + "px";
      style.top = box.top - (seat?.top ?? 0) + "px";
      style.width = box.right - box.left + "px";
      style.height = box.bottom - box.top + "px";
      if (item.tuck !== undefined) node.hidden = edges.bottom < height + item.tuck * scale;
      if (item.only) node.hidden = panel.dataset[item.only] === undefined;
      if (item.unshifted) node.hidden = shift < -20 * scale;
      if (item.mask) style.maskImage = item.mask;
      if (item.origin) style.transformOrigin = item.origin;
      if (item.tile) style.backgroundSize = `${(item.tile * scale).toFixed(2)}px 100%`;
      for (const [name, value] of Object.entries(motionVars(item.motion, item, scale))) style.setProperty(name, value);
    }
    if (hole) live.boxes[1]!.style.clipPath = `path(evenodd, "M0 0H${width}V${height}H0ZM${hole.left} ${hole.top}V${hole.bottom}H${hole.right}V${hole.top}Z")`;
    if (live.shadow) Object.assign(live.shadow.style, { left: edges.left + "px", top: edges.top + "px", width: edges.right - edges.left + "px", height: edges.bottom - edges.top + "px" });
  };

  const watch = new view.MutationObserver(sync);
  const sizes = view.ResizeObserver ? new view.ResizeObserver(sync) : null;
  // Parts of the panel come and go with its content: each is watched once.
  const tracked = new WeakSet<Element>();
  function track(node: Element): void {
    if (tracked.has(node)) return;
    tracked.add(node);
    sizes?.observe(node);
  }
  // The last frame of the opening animation settles the panel without a new size.
  const opened = (event: Event): void => { if (event.target === panel) sync(); };
  function detach(): void {
    panel.removeEventListener("animationend", opened);
    watch.disconnect();
    sizes?.disconnect();
    unmount();
  }
  // The content counts too where a layer shows it or lies under it (a Settings tab, the hall's next list).
  const content = !!base.inside || layersOf(base).some(item => item.mirrors);
  watch.observe(panel, { attributes: true, attributeFilter: ["hidden", "style", "data-kind", "data-lead", "data-last"], childList: content, subtree: content });
  panel.addEventListener("animationend", opened);
  watch.observe(host, { childList: true, attributes: true, attributeFilter: ["hidden", "aria-hidden"] });
  // --ic-quyet-top and --ic-text-scale live here: the panel can move without a new size.
  watch.observe(doc.documentElement, { attributes: true, attributeFilter: ["style"] });
  sizes?.observe(panel);
  sizes?.observe(host);
  sync();
  return detach;
}
