/**
 * Which pictures dress which system panel, and how each layer moves
 * (docs/work/tasks/ui-panel-ornaments.md; the owner's mix of 22/12/2026).
 * Every number is CSS px at 1920 × 1080: `box` is [x, y, width, height], x and
 * y from the layer's anchor point, all multiplied by the screen's scale.
 * `back` is painted behind the panel, `inside` over its background and under
 * its content, `front` over its rim, first to last.
 * Art: public/assets/immortality-cultivation/ui/ornaments/<file>.webp.
 */
export type OrnamentScreen = "results" | "loss" | "pause" | "shop" | "boss" | "wave" | "settings" | "review" | "hall";
export type AnchorX = "panel-left" | "panel-right" | "view-left";
export type AnchorY = "panel-top" | "panel-bottom" | "view-bottom";
type Pair = readonly [number, number];
type Box = readonly [number, number, number, number];

export type Motion =
  | { readonly kind: "breathe"; readonly opacity: Pair; readonly period: number; readonly sway?: { readonly deg: number; readonly period: number }; readonly spin?: number }
  | { readonly kind: "float"; readonly x: Pair; readonly y: Pair; readonly rotate: Pair; readonly period: number }
  | { readonly kind: "drift"; readonly dx: number; readonly dy: number; readonly turn: number; readonly period: number; readonly delay: number; readonly soft?: boolean }
  | { readonly kind: "scroll"; readonly dir: 1 | -1; readonly period: number }
  | { readonly kind: "twinkle"; readonly opacity: Pair; readonly scale: Pair; readonly period: number; readonly delay: number };

interface Look {
  readonly opacity?: number;
  readonly rotate?: number;
  readonly scaleY?: number;
  readonly origin?: string;
  readonly motion?: Motion;
  /** Tile width: a strip as wide as the screen that repeats the picture. */
  readonly tile?: number;
  /** Id of an earlier layer this one is fixed to (it shares that layer's motion). */
  readonly on?: string;
  /** Shown only while the panel reaches this far down (px from the screen's bottom): it hides the layer's cut end. */
  readonly tuck?: number;
  /** CSS mask: a soft end where the cut-out was cropped or the panel's edge would slice it. */
  readonly mask?: string;
  /** Shows the picture this selector finds in the panel instead of a file. */
  readonly mirrors?: string;
  /** The painted parts of the picture, boxes like `box`: what `avoid` is measured against. Without it, the whole box. */
  readonly solid?: readonly Box[];
  /** Shown only while the figure stands at its written place: moved left (`shift`), it no longer crosses the panel's edge. */
  readonly unshifted?: boolean;
  /** Shown only while the panel carries this data attribute. */
  readonly only?: string;
  /** One picture for each value of the panel's `data-lead`; a value without one shows no ornaments. */
  readonly byLead?: Readonly<Record<string, { readonly file: string; readonly box: Box; readonly solid: readonly Box[] }>>;
}
export interface OrnamentLayer extends Look {
  readonly id: string;
  readonly file: string;
  readonly ax: AnchorX;
  readonly ay: AnchorY;
  readonly box: Box;
}
export interface OrnamentSpec {
  /** Stacking level beside the panel (styles/game-css.ts): `back` under it, `front` with it. */
  readonly z: { readonly back: number | "auto"; readonly front: number | "auto" };
  /** Room right of the panel the figure needs at scale 1, up to the screen edge or `roomTo`; the scale shrinks to fit it. */
  readonly room?: number;
  /** Where the room, not the height, sets the scale: how far the layers right of the panel may slide behind it to keep the figure whole. */
  readonly lean?: number;
  /** How far the figure reaches left of the panel: the notices beside the panel keep off it. */
  readonly reach?: number;
  /** `floor`: scale by the screen, never lower. `hideBelow`: show nothing under this scale. */
  readonly floor?: number;
  readonly hideBelow?: number;
  /** [a, b]: the scale also keeps to (panel height − a) / b. */
  readonly fitHeight?: Pair;
  /** The figure's right end from the panel, at scale 1: where the screen has less room, every layer moves left by the rest. */
  readonly shift?: number;
  /** The layers hang on this part of the panel. */
  readonly part?: string;
  /** Room right of `part`, at scale 1: css.ts ends that part there. Under `partMin` rem of width it keeps its own size, without ornaments. */
  readonly keep?: number;
  readonly partMin?: number;
  readonly minPanelWidth?: number;
  /** Share of the screen's width where `room` ends: the enemy lanes start there. */
  readonly roomTo?: number;
  /** The layer that must not lie over one of `avoid`; if it would, the screen goes without ornaments. With `shrinkTo` it first tries smaller scales, down to that share of the screen's. */
  readonly figure: string;
  readonly avoid?: string;
  /** The layers in front leave this card out, as if they passed behind it: it changes size while the screen is open, and they must not. */
  readonly behind?: string;
  readonly shrinkTo?: number;
  readonly scrim?: string;
  readonly shadow?: string;
  /** Half faded while a mechanism waits for its slot. */
  readonly dims?: boolean;
  readonly back: readonly OrnamentLayer[];
  readonly inside?: readonly OrnamentLayer[];
  readonly front: readonly OrnamentLayer[];
}

const layer = (id: string, file: string, ax: AnchorX, ay: AnchorY, box: Box, look: Look = {}): OrnamentLayer => ({ id, file, ax, ay, box, ...look });
const breathe = (lo: number, hi: number, period: number): Motion => ({ kind: "breathe", opacity: [lo, hi], period });
const float = (x: Pair, y: Pair, rotate: Pair, period: number): Motion => ({ kind: "float", x, y, rotate, period });
const drift = (dx: number, dy: number, turn: number, period: number, delay: number): Motion => ({ kind: "drift", dx, dy, turn, period, delay });
const twinkle = (opacity: Pair, scale: Pair, period: number, delay = 0): Motion => ({ kind: "twinkle", opacity, scale, period, delay });
const mist = (id: string, y: number, height: number, dir: 1 | -1, opacity = 1, file = id): OrnamentLayer =>
  layer(id, file, "view-left", "view-bottom", [0, y, 0, height], { opacity, tile: 1620, motion: { kind: "scroll", dir, period: 150 } });
const barFade = (from: number, to: number): string => `linear-gradient(to bottom, rgba(20,21,24,0) calc(var(--bar-top) - ${from}px), rgb(20,21,24) calc(var(--bar-top) - ${to}px))`;
const fadeIn = (side: "left" | "top", share: number): string => `linear-gradient(to ${side === "left" ? "right" : "bottom"}, transparent, #000 ${share}%)`;

/** The halo behind the head, without its fading ray ends: it keeps off the vitals as the head does. */
const RING: Box = [-82, -96, 156, 156];
/** The beast that leads the wave: its head stands in the halo's ring, small enough to leave the ring in sight on both sides. */
export const CRESTS: NonNullable<OrnamentLayer["byLead"]> = {
  "thiet-giap-tru": { file: "crest-thiet-giap-tru", box: [-63.6, -94.6, 132.9, 171.2], solid: [[-59.2, -93.7, 110.4, 151.4], RING] },
  "nham-vien": { file: "crest-nham-vien", box: [-52.8, -94.6, 111.8, 172], solid: [[-48.4, -93.7, 88.9, 151.4], RING] },
  "thach-thu": { file: "crest-thach-thu", box: [-67.3, -82.6, 140.2, 149.2], solid: [[-63.1, -81.8, 118.1, 127.5], RING] },
  "hoa-nha": { file: "crest-hoa-nha", box: [-61.4, -94.6, 128, 170.3], solid: [[-57, -93.7, 106, 151.4], RING] },
  "phong-lang": { file: "crest-phong-lang", box: [-49.9, -90.2, 105, 162.8], solid: [[-45.6, -89.4, 83.3, 142.8], RING] },
  "lang-dau-dan": { file: "crest-lang-dau-dan", box: [-64.1, -86, 133.4, 155.1], solid: [[-59.9, -85.1, 111.8, 134.3], RING] },
};

export const ORNAMENTS: Readonly<Record<OrnamentScreen, OrnamentSpec>> = {
  /** Victory: the sword cultivator before the moon and the ancient-script ring, one long scarf behind the panel. */
  results: {
    // Under .ic-hud (30), so the wave count stays readable; the scrim covers the skill bar.
    z: { back: 29, front: 55 }, room: 475, lean: 70, hideBelow: .42, figure: "cultivator",
    scrim: barFade(78, 6) + ", linear-gradient(rgba(9,10,12,.54), rgba(9,10,12,.54) 45%, rgba(9,10,12,.74) 78%)",
    shadow: "0 0 26px 4px rgba(0,0,0,.62)",
    back: [
      mist("mist-back", -280, 280, -1),
      layer("moon", "moon", "panel-right", "view-bottom", [-114.4, -1129.5, 736.6, 736.6], { motion: breathe(.9, 1, 7) }),
      // The ring rocks a few degrees: a full turn would stand its script upside down.
      layer("halo", "results-halo", "panel-right", "view-bottom", [-55.1, -1087.8, 618, 640.6], { origin: "50% 50.97%", motion: { kind: "breathe", opacity: [.82, 1], period: 6, sway: { deg: 5, period: 38 } } }),
      layer("cultivator", "results-cultivator", "panel-right", "view-bottom", [-50, -987.9, 594.6, 993.4], { mask: fadeIn("left", 9), origin: "50% 100%", motion: float([0, 0], [0, -2.5], [0, 0], 6.5) }),
      mist("mist-front", -200, 200, 1),
      layer("hem", "mist-hem", "panel-right", "view-bottom", [-166, -164, 800, 164], { opacity: .55, motion: breathe(.75, 1, 9) }),
      layer("scarf-right", "results-scarf-right", "panel-right", "view-bottom", [-508, -355, 609, 209], { tuck: -380, origin: "95.5% 2%", motion: float([0, 0], [-1.2, 1.2], [-.45, .45], 7.5) }),
      layer("scarf-left", "results-scarf-left", "panel-left", "panel-bottom", [-408.5, -406, 543, 248], { mask: fadeIn("left", 34), origin: "100% 78%", motion: float([-1.5, 1.5], [-2.5, 2.5], [-.8, .8], 7.5) }),
      layer("petal-1", "petal-1", "panel-right", "view-bottom", [46.7, -893.4, 15.9, 20], { opacity: .95, rotate: 35, scaleY: .7, motion: drift(-46, 70, -120, 11, 0) }),
      layer("petal-2", "petal-2", "panel-right", "view-bottom", [420.8, -791.3, 19.8, 24], { rotate: 120, scaleY: .8, motion: drift(-55, 84, 140, 12.7, -2.3) }),
      layer("petal-3", "petal-3", "panel-right", "view-bottom", [461.3, -572.3, 6.9, 26], { opacity: .95, rotate: 60, motion: drift(-64, 98, -120, 14.4, -4.6) }),
      layer("petal-4", "petal-4", "panel-right", "view-bottom", [37.5, -668, 14, 17], { opacity: .8, rotate: 200, scaleY: .6, motion: drift(-73, 70, 140, 16.1, -6.9) }),
      layer("petal-5", "petal-2", "panel-right", "view-bottom", [390.2, -937.1, 12.3, 15], { opacity: .8, rotate: 300, scaleY: .7, motion: drift(-46, 84, -120, 17.8, -9.2) }),
      layer("petal-6", "petal-1", "panel-right", "view-bottom", [466.8, -475.2, 22.3, 28], { opacity: .8, rotate: 250, scaleY: .6, motion: drift(-55, 98, 140, 11, -11.5) }),
      layer("petal-7", "petal-1", "panel-right", "view-bottom", [-30.6, -126.5, 14.3, 18], { opacity: .9, rotate: 80, scaleY: .6, motion: drift(-64, 70, -120, 12.7, -13.8) }),
      layer("petal-8", "petal-4", "panel-left", "view-bottom", [-92.3, -569, 15.6, 19], { opacity: .75, rotate: 30, scaleY: .7, motion: drift(-73, 84, 140, 14.4, -16.1) }),
      layer("petal-9", "petal-2", "panel-left", "view-bottom", [-246.2, -401.3, 19.8, 24], { opacity: .75, rotate: 210, scaleY: .7, motion: drift(-46, 98, -120, 16.1, -18.4) }),
      layer("petal-10", "petal-3", "panel-left", "view-bottom", [-60.9, -318.5, 4.8, 18], { opacity: .7, rotate: 140, motion: drift(-55, 70, 140, 17.8, -20.7) }),
      layer("motes-1", "motes-a", "panel-right", "view-bottom", [-17.6, -857.6, 147.6, 59.4], { opacity: .8, motion: breathe(.25, 1, 4.6) }),
      layer("motes-2", "motes-b", "panel-right", "view-bottom", [359.3, -685.6, 142.4, 59.4], { opacity: .9, motion: breathe(.2, 1, 5.9) }),
      layer("motes-3", "motes-c", "panel-right", "view-bottom", [363.7, -446.5, 141.8, 58.2], { opacity: .7, motion: breathe(.25, 1, 5.1) }),
      layer("motes-4", "motes-b", "panel-left", "view-bottom", [-234.7, -637.6, 142.4, 59.4], { opacity: .5, motion: breathe(.1, 1, 6.7) }),
      layer("crown-glint", "glint", "panel-right", "view-bottom", [238, -980.3, 48.5, 42.8], { opacity: .6, motion: twinkle([.25, 1], [.8, 1.1], 5.2) }),
    ],
    front: [
      layer("frame-light", "frame-light", "panel-right", "panel-top", [0, 118, 12, 420], { motion: breathe(.7, 1, 7) }),
      layer("frame-rim", "frame-rim", "panel-right", "panel-top", [-20, 118, 20, 420], { motion: breathe(.6, 1, 7) }),
    ],
  },

  /** Defeat: the broken sword over its embers, before the dimmed script ring. */
  loss: {
    z: { back: 29, front: 55 }, room: 475, lean: 60, hideBelow: .42, figure: "hilt",
    scrim: barFade(215, 121) + ", linear-gradient(rgba(6,6,7,.62), rgba(6,6,7,.62))",
    shadow: "0 0 26px 4px rgba(0,0,0,.62)",
    back: [
      mist("mist-back", -280, 280, -1),
      layer("glow", "loss-glow", "panel-right", "view-bottom", [-178.5, -1199.5, 902.5, 902.5], { motion: breathe(.8, 1, 8) }),
      layer("halo", "results-halo", "panel-right", "view-bottom", [-15.1, -1052.6, 578.3, 599.5], { opacity: .55, origin: "50% 50.97%", motion: { kind: "breathe", opacity: [.75, 1], period: 6.5, sway: { deg: 5, period: 42 } } }),
      layer("halo-shade", "halo-shade", "panel-right", "view-bottom", [-153, -894, 854, 574], { opacity: .8 }),
      layer("ember-light", "loss-ember-light", "panel-right", "view-bottom", [-89, -620, 720, 440], { motion: breathe(.55, 1, 3.4) }),
      layer("tip", "loss-sword-tip", "panel-right", "view-bottom", [206, -414.5, 123, 324], { origin: "50% 100%", motion: float([0, 0], [0, -1.2], [0, 0], 8) }),
      layer("shards-c", "loss-shards-c", "panel-right", "view-bottom", [224.5, -461.5, 78, 79.5], { motion: float([-1.5, 2], [2, -4], [-2, 2.5], 5.3) }),
      layer("shards-b", "loss-shards-b", "panel-right", "view-bottom", [185, -492.5, 147.5, 80.5], { motion: float([2, -2], [3, -5], [2.5, -2], 6.1) }),
      layer("shards-a", "loss-shards-a", "panel-right", "view-bottom", [176.5, -524.5, 107, 68], { motion: float([-2, 1.5], [3, -6], [-2.5, 2.5], 4.8) }),
      layer("hilt", "loss-sword-hilt", "panel-right", "view-bottom", [154.5, -1014, 248.5, 550], { origin: "50% 30%", motion: float([0, 0], [1.5, -5], [-.25, .25], 6.8) }),
      mist("mist-front", -200, 200, 1),
      mist("mist-front-2", -234, 234, -1, .35, "mist-front"),
      layer("hem", "mist-wisp", "panel-right", "view-bottom", [-89, -175, 764, 152], { opacity: .8, motion: breathe(.75, 1, 9) }),
      layer("ember-1", "ember-1", "panel-right", "view-bottom", [183.5, -510.7, 35.6, 37.7], { opacity: .97, motion: drift(-14, -46, -90, 5.6, 0) }),
      layer("ember-2", "ember-2", "panel-right", "view-bottom", [320.1, -539.4, 19.1, 19.5], { opacity: .94, rotate: 67, motion: drift(18, -60, 70, 6.5, -1.37) }),
      layer("ember-3", "ember-3", "panel-right", "view-bottom", [150.2, -613.1, 26.2, 24.4], { opacity: .76, rotate: 134, motion: drift(-24, -74, -90, 7.4, -2.74) }),
      layer("ember-4", "ember-4", "panel-right", "view-bottom", [354.8, -653.1, 23.9, 21.6], { opacity: .65, rotate: 201, motion: drift(10, -88, 70, 8.3, -4.11) }),
      layer("ember-5", "ember-5", "panel-right", "view-bottom", [209.4, -720.7, 20.2, 14.6], { opacity: .57, rotate: 268, motion: drift(26, -46, -90, 9.2, -5.48) }),
      layer("ember-6", "ember-1", "panel-right", "view-bottom", [388.7, -482.2, 20.9, 22.2], { opacity: .89, rotate: 335, motion: drift(-14, -60, 70, 10.1, -6.85) }),
      layer("ember-7", "ember-2", "panel-right", "view-bottom", [125.4, -429.6, 16.2, 16.5], { opacity: .8, rotate: 42, motion: drift(18, -74, -90, 5.6, -8.22) }),
      layer("ember-8", "ember-3", "panel-right", "view-bottom", [282.5, -788.8, 17.5, 16.2], { opacity: .45, rotate: 109, motion: drift(-24, -88, 70, 6.5, -9.59) }),
      layer("ember-9", "ember-4", "panel-right", "view-bottom", [104.5, -757, 12.8, 11.5], { opacity: .39, rotate: 176, motion: drift(10, -46, -90, 7.4, -10.96) }),
      layer("ember-10", "ember-5", "panel-right", "view-bottom", [411.4, -788.7, 20.2, 14.6], { opacity: .38, rotate: 243, motion: drift(26, -60, 70, 8.3, -12.33) }),
      layer("ember-11", "ember-1", "panel-right", "view-bottom", [335.7, -391, 18.8, 20], { opacity: .9, rotate: 310, motion: drift(-14, -74, -90, 9.2, -13.7) }),
      layer("ember-12", "ember-2", "panel-right", "view-bottom", [169.5, -347, 11.8, 12], { opacity: .7, rotate: 17, motion: drift(18, -88, 70, 10.1, -15.07) }),
      layer("ember-13", "ember-3", "panel-right", "view-bottom", [73.6, -547.7, 15.3, 14.2], { opacity: .51, rotate: 84, motion: drift(-24, -46, -90, 5.6, -16.44) }),
      layer("ember-14", "ember-4", "panel-right", "view-bottom", [433.3, -346.1, 11.2, 10.1], { opacity: .6, rotate: 151, motion: drift(10, -60, 70, 6.5, -17.81) }),
      layer("ash-1", "ash-1", "panel-left", "view-bottom", [-217.8, -451.6, 26.6, 19.1], { opacity: .6, rotate: 30, motion: drift(-14, -24, -90, 5.6, 0) }),
      layer("ash-2", "ash-2", "panel-left", "view-bottom", [-307.5, -618.8, 17.5, 16], { opacity: .55, rotate: 206, motion: drift(18, -38, 70, 6.5, -1.37) }),
      layer("ash-3", "ash-1", "panel-left", "view-bottom", [-105.6, -329.7, 22.2, 15.9], { opacity: .55, rotate: 50, motion: drift(-24, -52, -90, 7.4, -2.74) }),
      layer("ash-4", "ash-2", "panel-right", "view-bottom", [-135.6, -184.8, 19.7, 18], { opacity: .6, rotate: 210, motion: drift(-14, -24, -90, 5.6, 0) }),
      layer("ash-5", "ash-1", "panel-right", "view-bottom", [-293.1, -206.5, 14.8, 10.6], { opacity: .5, rotate: 50, motion: drift(18, -38, 70, 6.5, -1.37) }),
    ],
    front: [
      layer("frame-embers", "loss-frame-embers", "panel-right", "view-bottom", [-96, -840, 96, 496], { mask: "linear-gradient(to left, #000 9%, transparent 23%)", motion: breathe(.5, 1, 3.4) }),
      layer("spark-1", "ember-1", "panel-right", "view-bottom", [4, -583.8, 27.2, 28.8], { rotate: 80, motion: drift(-14, -34, -90, 5.6, 0) }),
      layer("spark-2", "ember-3", "panel-right", "view-bottom", [-1, -507.5, 35, 32.5], { rotate: 10, motion: drift(18, -48, 70, 6.5, -1.37) }),
      layer("spark-3", "ember-4", "panel-right", "view-bottom", [8, -455.6, 17.5, 15.8], { rotate: 300, motion: drift(-24, -62, -90, 7.4, -2.74) }),
      layer("spark-4", "ember-5", "panel-right", "view-bottom", [23.2, -423.6, 27, 19.5], { rotate: 84, motion: drift(10, -76, 70, 8.3, -4.11) }),
      layer("spark-5", "ember-1", "panel-right", "view-bottom", [-6, -380.2, 20.9, 22.2], { opacity: .9, rotate: 170, motion: drift(26, -34, -90, 9.2, -5.48) }),
      layer("spark-6", "ember-2", "panel-right", "view-bottom", [17.8, -635.9, 13.2, 13.5], { opacity: .7, rotate: 40, motion: drift(-14, -48, 70, 10.1, -6.85) }),
      layer("spark-7", "ember-3", "panel-right", "view-bottom", [42.3, -552, 24.1, 22.3], { opacity: .8, rotate: 250, motion: drift(18, -62, -90, 5.6, -8.22) }),
    ],
  },

  /** Pause: the beast tamer and his white deer, inside the veil and behind the menu. */
  pause: {
    z: { back: -1, front: 1 }, room: 530, hideBelow: .42, figure: "tamer",
    scrim: barFade(36, 2), shadow: "0 0 26px 4px rgba(0,0,0,.62)",
    back: [
      mist("mist-back", -218, 280, -1, .9),
      layer("moon", "moon", "panel-right", "view-bottom", [-140.3, -1114, 792, 792], { motion: breathe(.88, 1, 8) }),
      layer("cloud", "pause-cloud", "panel-left", "panel-bottom", [-62, -92, 317.5, 174], { opacity: .62, mask: "linear-gradient(to top, transparent 12%, #000 58%)", motion: float([-7, 7], [-3, 3], [0, 0], 9) }),
      layer("tamer", "pause-tamer", "panel-right", "view-bottom", [-59, -895.6, 595.8, 884], { origin: "50% 100%", motion: float([0, 0], [0, -2.5], [0, 0], 7) }),
      mist("mist-front", -200, 200, 1),
      layer("hem", "mist-hem", "panel-right", "view-bottom", [5, -164, 800, 164], { motion: breathe(.75, 1, 9) }),
      layer("petal-1", "petal-1", "panel-right", "view-bottom", [38.1, -857, 15.1, 19], { opacity: .95, rotate: 35, scaleY: .7, motion: drift(-46, 70, -120, 11, 0) }),
      layer("petal-2", "petal-2", "panel-right", "view-bottom", [421.8, -761.3, 19.8, 24], { rotate: 120, scaleY: .8, motion: drift(-55, 84, 140, 12.7, -2.3) }),
      layer("petal-3", "petal-3", "panel-right", "view-bottom", [402.5, -586.3, 6.4, 24], { opacity: .95, rotate: 60, motion: drift(-64, 98, -120, 14.4, -4.6) }),
      layer("petal-4", "petal-4", "panel-right", "view-bottom", [508.5, -478, 14, 17], { opacity: .8, rotate: 200, scaleY: .6, motion: drift(-73, 70, 140, 16.1, -6.9) }),
      layer("petal-5", "petal-1", "panel-right", "view-bottom", [550, -294.2, 23.9, 30], { opacity: .8, rotate: 250, scaleY: .6, motion: drift(-46, 84, -120, 17.8, -9.2) }),
      layer("petal-6", "petal-4", "panel-left", "view-bottom", [-82.9, -528.5, 14.8, 18], { opacity: .75, rotate: 30, scaleY: .7, motion: drift(-55, 98, 140, 11, -11.5) }),
      layer("petal-7", "petal-2", "panel-left", "view-bottom", [-240.4, -450.4, 18.1, 22], { opacity: .75, rotate: 210, scaleY: .7, motion: drift(-64, 70, -120, 12.7, -13.8) }),
      layer("motes-1", "motes-a", "panel-right", "view-bottom", [42.4, -807.6, 147.6, 59.4], { opacity: .7, motion: breathe(.25, 1, 4.6) }),
      layer("motes-2", "motes-b", "panel-right", "view-bottom", [365.3, -665.6, 142.4, 59.4], { opacity: .8, motion: breathe(.2, 1, 5.9) }),
      layer("motes-3", "motes-c", "panel-right", "view-bottom", [389.7, -426.5, 141.8, 58.2], { opacity: .7, motion: breathe(.25, 1, 5.1) }),
    ],
    front: [
      layer("frame-light", "frame-light", "panel-right", "panel-top", [0, 14, 12, 340], { opacity: .8, motion: breathe(.7, 1, 8) }),
      layer("frame-rim", "frame-rim", "panel-right", "panel-top", [-20, 14, 20, 340], { opacity: .8, motion: breathe(.6, 1, 8) }),
    ],
  },

  /** Shop: the golden phoenix mirror rides the panel's upper left corner like a crest and shows the chosen ware in its glass; it ends before the first row of text. */
  shop: {
    z: { back: 33, front: 35 }, floor: .5, minPanelWidth: 240, reach: 132, figure: "mirror", avoid: ".ic-wave", dims: true,
    back: [
      layer("shade", "shop-shade", "panel-left", "panel-top", [-148, -102, 230, 249]),
      layer("halo", "shop-halo", "panel-left", "panel-top", [-143.4, -91.7, 218.7, 220.5], { origin: "50% 51.55%", motion: { kind: "breathe", opacity: [.7, 1], period: 5.5, spin: 200 } }),
      layer("motes", "motes-a", "panel-left", "panel-top", [-150, -26, 96, 38.6], { opacity: .8, motion: breathe(.2, 1, 5) }),
      layer("motes-2", "motes-c", "panel-left", "panel-top", [-112, 92, 92, 37.8], { opacity: .7, motion: breathe(.2, 1, 6.3) }),
    ],
    front: [
      layer("frame-light-low", "frame-light", "panel-left", "panel-top", [0, 60, 6, 220], { motion: breathe(.6, 1, 5.5) }),
      layer("frame-light-top", "frame-light", "panel-left", "panel-top", [102, -76, 6, 158], { rotate: 90, motion: breathe(.6, 1, 5.5) }),
      layer("mirror", "shop-mirror-crest", "panel-left", "panel-top", [-128.8, -82, 173.7, 198]),
      layer("ware", "", "panel-left", "panel-top", [-67, -13, 69, 69], { mirrors: ".ic-shop__detail:not([aria-hidden]) .ic-shop__portrait", opacity: .96 }),
      layer("mirror-glow", "shop-mirror-glow", "panel-left", "panel-top", [-102.3, -51.6, 138.9, 147.3], { opacity: .7, motion: breathe(.25, 1, 5.5) }),
      layer("glint-1", "glint", "panel-left", "panel-top", [-52, -66, 32, 28], { opacity: .85, motion: twinkle([0, 1], [.6, 1], 4.8) }),
      layer("glint-2", "glint", "panel-left", "panel-top", [-106, -16, 26, 23], { opacity: .7, motion: twinkle([0, 1], [.6, 1], 6.1, -2.4) }),
    ],
  },

  /** Boss card: the Wolf King roars from behind it, his mane over the frame. */
  boss: {
    z: { back: "auto", front: "auto" }, room: 216, roomTo: .36, hideBelow: .5, figure: "wolf", avoid: ".ic-shop", dims: true,
    shadow: "0 0 24px 2px rgba(0,0,0,.6)",
    back: [
      layer("shade", "boss-shade", "panel-right", "panel-bottom", [-392, -556, 778.6, 566], { opacity: .78 }),
      layer("wolf", "boss-wolf", "panel-right", "panel-bottom", [-211.1, -477.5, 427.2, 462.7], { origin: "10% 95%", motion: float([0, 2.5], [0, -3], [0, -.35], 4.6) }),
      layer("rim", "boss-rim", "panel-right", "panel-bottom", [-211.1, -477.5, 427.2, 462.7], { on: "wolf", opacity: .8, motion: breathe(.62, 1, 3.4) }),
      layer("breath", "boss-breath", "panel-right", "panel-bottom", [169.2, -288.9, 170, 120], { motion: { kind: "drift", dx: 34, dy: -5, turn: 0, period: 4.6, delay: 0, soft: true } }),
      layer("eye", "boss-eye", "panel-right", "panel-bottom", [54.3, -385.5, 145.6, 139.2], { on: "wolf", motion: twinkle([.8, 1], [.96, 1.1], 4.6) }),
      layer("cloud", "boss-cloud", "panel-right", "panel-bottom", [-84, -178, 388, 176.5], { mask: "linear-gradient(to right, transparent 20%, #000 50%)", motion: float([-6, 6], [-1.5, 1.5], [0, 0], 8) }),
      layer("ember-1", "ember-1", "panel-right", "panel-bottom", [132, -120, 15, 16], { motion: drift(-14, -70, -90, 5.6, 0) }),
      layer("ember-2", "ember-2", "panel-right", "panel-bottom", [178, -168, 11, 11], { opacity: .9, rotate: 67, motion: drift(12, -84, 70, 6.5, -1.4) }),
      layer("ember-3", "ember-3", "panel-right", "panel-bottom", [96, -76, 13, 12], { opacity: .85, rotate: 134, motion: drift(-18, -58, -90, 7.4, -2.7) }),
      layer("ember-4", "ember-4", "panel-right", "panel-bottom", [196, -236, 10, 9], { opacity: .8, rotate: 201, motion: drift(10, -76, 70, 8.3, -4.1) }),
      layer("ember-5", "ember-5", "panel-right", "panel-bottom", [150, -62, 14, 10], { opacity: .85, rotate: 268, motion: drift(16, -92, -90, 9.2, -5.5) }),
    ],
    // The same picture box and motion as the wolf: the tufts lie exactly on him.
    front: [layer("mane", "boss-mane", "panel-right", "panel-bottom", [-211.1, -477.5, 427.2, 462.7], { origin: "10% 95%", motion: float([0, 2.5], [0, -3], [0, -.35], 4.6) })],
  },

  /** Wave card: the head of the beast that leads the wave, a crest on the card's upper right corner. */
  wave: {
    z: { back: "auto", front: "auto" }, floor: .5, figure: "crest", dims: true, shrinkTo: .5,
    avoid: ".ic-hud__heart,.ic-hud__self,.ic-hud__money,.kit-qs__bar,.ic-shop,.ic-shop-handle,.ic-wave__title > *,.ic-notices > *",
    back: [
      // Dense to past the rays: the white slot rings of the field must not show through or beside the halo.
      layer("shade", "wave-shade", "panel-right", "panel-top", [-122, -136, 236, 236]),
      // The last wave burns: a warm glow behind the halo and embers over it.
      layer("last-fire", "loss-ember-light", "panel-right", "panel-top", [-164, -158, 320, 280], { only: "last", mask: "radial-gradient(closest-side, #000 50%, transparent)", motion: breathe(.7, 1, 2.8) }),
      layer("last-glow", "glow-warm", "panel-right", "panel-top", [-164, -178, 320, 320], { only: "last", motion: breathe(.72, 1, 3.6) }),
      layer("halo", "results-halo", "panel-right", "panel-top", [-101.5, -121, 195, 202.1], { origin: "50% 50.97%", mask: "radial-gradient(closest-side at 50% 50.97%, #000 62%, transparent 86%)", motion: { kind: "breathe", opacity: [.85, 1], period: 6, sway: { deg: 4, period: 34 } } }),
      layer("last-ember-1", "ember-1", "panel-right", "panel-top", [48, -30, 21, 22], { only: "last", motion: drift(-10, -62, -90, 4.6, 0) }),
      layer("last-ember-2", "ember-2", "panel-right", "panel-top", [-80, -42, 17, 17], { only: "last", rotate: 67, motion: drift(8, -58, 70, 5.5, -1.4) }),
      layer("last-ember-3", "ember-3", "panel-right", "panel-top", [62, 0, 18, 17], { only: "last", rotate: 134, motion: drift(6, -70, -90, 6.4, -3.1) }),
    ],
    front: [
      layer("frame-light", "frame-light", "panel-right", "panel-top", [0, -12, 5, 120], { motion: breathe(.7, 1, 6) }),
      layer("crest", "", "panel-right", "panel-top", [0, 0, 0, 0], { byLead: CRESTS, origin: "45% 90%", motion: float([0, 0], [0, -2], [-.4, .4], 5.5) }),
    ],
  },

  /** Settings: the armillary sphere over the frame's lower right corner, its star chart faint in the panel. */
  settings: {
    z: { back: "auto", front: "auto" }, fitHeight: [356, 632], shift: 142, hideBelow: .42, figure: "armillary", shrinkTo: .7,
    avoid: ".ic-content > *,.ic-rail > *,.ic-legend > *", behind: ".ic-preview",
    scrim: barFade(78, 6), shadow: "0 0 26px 4px rgba(0,0,0,.62)",
    back: [mist("mist-back", -280, 280, -1), mist("mist-front", -200, 200, 1)],
    inside: [
      // Gold, a tenth smaller about the relic's centre, its lines gone before the picture ends.
      layer("star-chart", "settings-star-chart", "panel-right", "panel-bottom", [-666.5, -619.6, 652.5, 532.8]),
      layer("mist-low", "mist-back", "panel-left", "panel-bottom", [0, -280, 0, 280], { opacity: .42, tile: 1620, motion: { kind: "scroll", dir: -1, period: 150 } }),
    ],
    front: [
      layer("rim-fade", "settings-rim-fade", "panel-right", "panel-bottom", [-16, -592, 18, 570], { unshifted: true }),
      layer("glow", "glow-warm", "panel-right", "panel-bottom", [-544.2, -744.4, 882.9, 872.1], { opacity: .42, motion: breathe(.8, 1, 8) }),
      layer("halo", "settings-halo", "panel-right", "panel-bottom", [-363.9, -593.9, 535.7, 552.2], { opacity: .62, origin: "50.01% 51.96%", motion: { kind: "breathe", opacity: [.8, 1], period: 6.5, spin: 220 } }),
      layer("halo-shade", "halo-shade", "panel-right", "panel-bottom", [-492.5, -443.5, 793, 533], { opacity: .45 }),
      layer("motes-1", "motes-a", "panel-right", "panel-bottom", [-267.5, -507.6, 137.3, 55.2], { opacity: .6, motion: breathe(.22, 1, 4.6) }),
      layer("motes-2", "motes-b", "panel-right", "panel-bottom", [20.3, -519.6, 142.4, 59.4], { opacity: .7, motion: breathe(.22, 1, 5.9) }),
      layer("motes-3", "motes-c", "panel-right", "panel-bottom", [-.3, -178.5, 141.8, 58.2], { opacity: .6, motion: breathe(.22, 1, 5.1) }),
      layer("motes-4", "motes-a", "panel-right", "panel-bottom", [-383.2, -225.9, 128.4, 51.7], { opacity: .55, motion: breathe(.22, 1, 6.7) }),
      layer("armillary", "settings-armillary", "panel-right", "panel-bottom", [-318.6, -501.2, 410.2, 435.8], { solid: [[-300, -500, 370, 420]], motion: float([0, 0], [2, -4], [-.5, .5], 7.6) }),
      layer("core-glow", "settings-core-glow", "panel-right", "panel-bottom", [-246.8, -455.6, 278.8, 289.9], { on: "armillary", motion: breathe(.25, 1, 4.4) }),
      layer("hem", "mist-wisp", "panel-right", "panel-bottom", [-295.6, -161, 473.7, 94.2], { opacity: .75, motion: breathe(.75, 1, 9) }),
      layer("glint-1", "glint", "panel-right", "panel-bottom", [-125.5, -510.9, 48.9, 43.1], { opacity: .7, motion: twinkle([.15, 1], [.6, 1], 5.4) }),
      layer("glint-2", "glint", "panel-right", "panel-bottom", [-3, -395.9, 35.2, 31.1], { opacity: .6, motion: twinkle([.15, 1], [.6, 1], 6.6, -2.1) }),
      layer("glint-3", "glint", "panel-right", "panel-bottom", [-195.1, -194.5, 31.3, 27.6], { opacity: .5, motion: twinkle([.15, 1], [.6, 1], 7.3, -4.2) }),
    ],
  },

  /** Review card: the old immortal unrolls his scroll beside the question. */
  review: {
    // Under .ic-hud (30) and the wave card; the elder in front of the card (.ic-lpanel, 60).
    z: { back: 29, front: 61 }, room: 476, hideBelow: .42, figure: "elder", shrinkTo: .7,
    avoid: ".ic-lpanel__choices > *,.ic-lpanel button,.ic-wave,.ic-shop,.ic-notices > *",
    scrim: "linear-gradient(rgba(0,0,0,.52), rgba(0,0,0,.52))", shadow: "0 0 26px 4px rgba(0,0,0,.62)",
    back: [
      // Gone before the skill bar: its own lower end is a straight cut.
      { ...mist("mist-back", -390, 280, -1, .9), mask: "linear-gradient(#000 38%, transparent 74%)" },
      layer("glow", "glow-warm", "panel-right", "view-bottom", [-233, -1202, 981, 969], { opacity: .96, motion: breathe(.8, 1, 8) }),
      // The bricks of the field must not show through the halo.
      layer("halo-back", "wave-shade", "panel-right", "view-bottom", [-32, -986, 594, 594], { opacity: .8 }),
      // Its top ray ends under the notices.
      layer("halo", "shop-halo", "panel-right", "view-bottom", [-1, -965, 532, 536.6], { opacity: .84, origin: "50.02% 51.55%", motion: { kind: "breathe", opacity: [.84, 1], period: 6.5, spin: 260 } }),
      layer("halo-shade", "halo-shade", "panel-right", "view-bottom", [-162, -863, 854, 574], { opacity: .8 }),
      layer("petal-1", "petal-1", "panel-right", "view-bottom", [50.4, -838.5, 14.3, 18], { opacity: .95, rotate: 35, scaleY: .7, motion: drift(-46, 70, -120, 11, 0) }),
      layer("petal-2", "petal-2", "panel-right", "view-bottom", [498.6, -790.4, 18.1, 22], { rotate: 120, scaleY: .8, motion: drift(-55, 84, 140, 12.7, -2.3) }),
      layer("petal-3", "petal-3", "panel-right", "view-bottom", [520.7, -450.4, 5.8, 22], { opacity: .8, rotate: 60, motion: drift(-64, 98, -120, 14.4, -4.6) }),
      layer("petal-4", "petal-4", "panel-left", "view-bottom", [-113.9, -528.5, 14.8, 18], { opacity: .7, rotate: 30, scaleY: .7, motion: drift(-73, 70, 140, 16.1, -6.9) }),
      layer("petal-5", "petal-2", "panel-left", "view-bottom", [-284.7, -689.4, 16.5, 20], { opacity: .7, rotate: 210, scaleY: .7, motion: drift(-46, 84, -120, 17.8, -9.2) }),
      layer("petal-6", "petal-1", "panel-left", "view-bottom", [546.4, -268.5, 14.3, 18], { opacity: .7, rotate: 250, scaleY: .6, motion: drift(-55, 98, 140, 11, -11.5) }),
      layer("motes-1", "motes-a", "panel-right", "view-bottom", [3.8, -804.9, 128.4, 51.7], { opacity: .8, motion: breathe(.22, 1, 4.6) }),
      layer("motes-2", "motes-b", "panel-right", "view-bottom", [417.3, -638.6, 142.4, 59.4], { opacity: .9, motion: breathe(.22, 1, 5.9) }),
      layer("motes-3", "motes-c", "panel-right", "view-bottom", [421.6, -345.6, 131.9, 54.1], { opacity: .8, motion: breathe(.22, 1, 5.1) }),
    ],
    front: [
      // Only the rim: the answers start 30 px in.
      layer("frame-light", "review-frame-light", "panel-right", "view-bottom", [-139, -709, 139, 323], { mask: "linear-gradient(to left, #000 8%, transparent 19%)", motion: breathe(.55, 1, 5) }),
      layer("elder", "elder", "panel-right", "view-bottom", [-88.3, -836.6, 573.5, 661.1], { solid: [[158, -837, 212, 278], [-28, -546, 510, 258], [-60, -288, 540, 80]], mask: "linear-gradient(#000 82%, transparent 97%)", origin: "50% 100%", motion: float([0, 0], [0, -2.5], [0, 0], 6.8) }),
      layer("scroll-light", "elder-scroll-light", "panel-right", "view-bottom", [-26.3, -598.1, 488.1, 344.9], { on: "elder", opacity: .5, motion: breathe(.2, 1, 5) }),
      // He rises out of a bank of clouds: their curls, not a straight fade, end the robe.
      layer("hem", "mist-wisp", "panel-right", "view-bottom", [-116, -304, 764, 152], { opacity: .7, motion: breathe(.75, 1, 9) }),
      layer("cloud-right", "boss-cloud", "panel-right", "view-bottom", [150, -347, 440, 200.2], { opacity: .92, motion: float([-5, 6], [-1.5, 1.5], [0, 0], 10) }),
      layer("cloud-left", "boss-cloud", "panel-right", "view-bottom", [-92, -330, 400, 182], { opacity: .96, motion: float([6, -5], [1.5, -1.5], [0, 0], 8.5) }),
      layer("hem-2", "mist-wisp", "panel-right", "view-bottom", [-125, -250, 611.2, 121.6], { opacity: .6, motion: breathe(.8, 1, 7.5) }),
    ],
  },

  /** Meditation Hall: the old immortal beside the lessons; everything lies in the hall's frame, under its text. */
  hall: {
    z: { back: "auto", front: "auto" }, hideBelow: .42, figure: "elder", part: ".tt-home .tt-row", keep: 540, partMin: 34,
    back: [],
    inside: [
      mist("mist-back", -300, 280, -1),
      layer("glow", "glow-warm", "panel-right", "view-bottom", [-121.8, -1045.6, 915.6, 904.4], { opacity: .96, motion: breathe(.8, 1, 8) }),
      layer("halo", "results-halo", "panel-right", "view-bottom", [97, -780, 436, 452], { opacity: .86, origin: "50% 50.97%", motion: { kind: "breathe", opacity: [.8, 1], period: 6.5, sway: { deg: 5, period: 40 } } }),
      layer("halo-shade", "halo-shade", "panel-right", "view-bottom", [-23, -690, 732, 492], { opacity: .62 }),
      // Whole, sleeve included: 95 % of the first cut, which the frame trimmed.
      layer("elder", "elder", "panel-right", "view-bottom", [-25, -680.6, 552.2, 636.6], { origin: "50% 100%", motion: float([0, 0], [0, -2.5], [0, 0], 6.8) }),
      layer("scroll-light", "elder-scroll-light", "panel-right", "view-bottom", [34.8, -450.9, 470, 332.1], { on: "elder", opacity: .5, motion: breathe(.2, 1, 5) }),
      mist("mist-front", -242, 200, 1),
      layer("hem", "mist-wisp", "panel-right", "view-bottom", [-139, -190, 802.2, 159.6], { opacity: .8, motion: breathe(.75, 1, 9) }),
      // Clouds over the empty floor under the list.
      layer("cloud-far", "boss-cloud", "panel-left", "view-bottom", [560, -272, 340, 154.7], { opacity: .3, motion: float([8, -8], [-2, 2], [0, 0], 14) }),
      layer("cloud", "boss-cloud", "panel-left", "view-bottom", [96, -262, 470, 213.8], { opacity: .5, motion: float([-9, 9], [-2, 2], [0, 0], 11) }),
      // Starts under the intro, whose lines reach this far right at 150 % text.
      layer("petal-1", "petal-1", "panel-right", "view-bottom", [63.8, -684, 13.5, 17], { opacity: .95, rotate: 35, scaleY: .7, motion: drift(-46, 70, -120, 11, 0) }),
      layer("petal-2", "petal-2", "panel-right", "view-bottom", [483.6, -760.4, 18.1, 22], { rotate: 120, scaleY: .8, motion: drift(-55, 84, 140, 12.7, -2.3) }),
      layer("petal-3", "petal-3", "panel-left", "view-bottom", [911.9, -289.4, 5.3, 20], { opacity: .75, rotate: 60, motion: drift(-64, 98, -120, 14.4, -4.6) }),
      layer("petal-4", "petal-4", "panel-left", "view-bottom", [-102.9, -448.5, 14.8, 18], { opacity: .65, rotate: 30, scaleY: .7, motion: drift(-73, 70, 140, 16.1, -6.9) }),
      layer("petal-5", "petal-2", "panel-left", "view-bottom", [-183.7, -619.4, 16.5, 20], { opacity: .65, rotate: 210, scaleY: .7, motion: drift(-46, 84, -120, 17.8, -9.2) }),
      layer("petal-6", "petal-1", "panel-left", "view-bottom", [427.4, -208.5, 14.3, 18], { opacity: .65, rotate: 250, scaleY: .6, motion: drift(-55, 98, 140, 11, -11.5) }),
      layer("motes-1", "motes-a", "panel-right", "view-bottom", [26.8, -704.9, 128.4, 51.7], { opacity: .8, motion: breathe(.22, 1, 4.6) }),
      layer("motes-2", "motes-b", "panel-right", "view-bottom", [410.3, -628.6, 142.4, 59.4], { opacity: .9, motion: breathe(.22, 1, 5.9) }),
      layer("motes-3", "motes-c", "panel-right", "view-bottom", [-145.4, -245.6, 131.9, 54.1], { opacity: .8, motion: breathe(.22, 1, 5.1) }),
      layer("motes-4", "motes-a", "panel-left", "view-bottom", [-209.2, -304.9, 128.4, 51.7], { opacity: .5, motion: breathe(.22, 1, 6.7) }),
      layer("frame-light", "frame-light", "panel-right", "view-bottom", [0, -670, 12, 300], { opacity: .6, motion: breathe(.6, 1, 6.5) }),
    ],
    front: [],
  },
};
