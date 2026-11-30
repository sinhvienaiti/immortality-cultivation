export type XiangliuElement = "fire" | "shadow" | "venom" | "ash";

export const HEAD_ELEMENT: Readonly<Record<string, XiangliuElement>> = {
  "head-1": "fire", "head-2": "fire", "head-3": "shadow",
  "head-4": "venom", "head-5": "fire", "head-6": "fire",
  "head-7": "ash", "head-8": "venom", "head-9": "fire",
};

export interface BlastBook {
  readonly file: string;
  readonly cols: number;
  readonly rows: number;
  readonly frames: number;
  readonly fps: number;
  readonly start: number;
  readonly speed: number;
  readonly fill: number;
  readonly blend: "normal" | "additive";
  readonly pivot: { readonly x: number; readonly y: number };
}

/** Approved Xiangliu atlases; pivots match the source JSON's top-left coordinates. */
export const BLAST_BOOK: Readonly<Record<XiangliuElement, BlastBook>> = {
  fire: { file: "blast/blast-fire", cols: 8, rows: 8, frames: 36, fps: 12, start: 6, speed: 1.3, fill: 1.35, blend: "normal", pivot: { x: .5086, y: .5046 } },
  venom: { file: "blast/blast-venom", cols: 8, rows: 8, frames: 36, fps: 12, start: 0, speed: 1.4, fill: 1, blend: "additive", pivot: { x: .4959, y: .4944 } },
  shadow: { file: "blast/blast-shadow", cols: 8, rows: 8, frames: 40, fps: 8, start: 0, speed: 2.5, fill: 1, blend: "additive", pivot: { x: .5018, y: .4822 } },
  ash: { file: "blast/blast-ash", cols: 8, rows: 4, frames: 26, fps: 12, start: 0, speed: 1, fill: 1.35, blend: "normal", pivot: { x: .5206, y: .5134 } },
};

export function blastScaleFor(radiusM: number, small: boolean): number {
  return 2 * radiusM * 1.15 * (small ? .45 : 1);
}
