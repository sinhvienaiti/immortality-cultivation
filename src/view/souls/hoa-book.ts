// Written by art-src/lab/vfx/soul-fire/blender/pack.py from our own Mantaflow fire. Sizes in metres, cells in texels from the atlas's foot.
export interface FireClip { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly cols: number; readonly frames: number; readonly fps: number; readonly loop: boolean; readonly size: readonly [number, number]; readonly head: readonly [number, number] }
export const FIRE_ATLAS = { wide: 2048, tall: 4248, flow: 0.2 } as const;
/** tho: hovering. bay: flying to the right. chay: a low line of fire. bung: thrown off a body. `head`: where the heart (the line, the chest) is in the picture. */
export const FIRE = {
  tho1: { x: 0, y: 0, w: 128, h: 208, cols: 16, frames: 48, fps: 30, loop: true, size: [1.9, 3.1], head: [0.5, 0.2419] },
  tho2: { x: 0, y: 624, w: 128, h: 208, cols: 16, frames: 48, fps: 30, loop: true, size: [1.9, 3.1], head: [0.5, 0.2419] },
  tho3: { x: 0, y: 1248, w: 128, h: 208, cols: 16, frames: 48, fps: 30, loop: true, size: [1.9, 3.1], head: [0.5, 0.2419] },
  bay1: { x: 0, y: 1872, w: 256, h: 112, cols: 8, frames: 22, fps: 30, loop: true, size: [3.65, 1.6], head: [0.7945, 0.5] },
  bay2: { x: 0, y: 2208, w: 256, h: 112, cols: 8, frames: 22, fps: 30, loop: true, size: [3.65, 1.6], head: [0.7945, 0.5] },
  chay1: { x: 0, y: 2544, w: 252, h: 100, cols: 8, frames: 36, fps: 30, loop: true, size: [4.0, 1.6], head: [0.5, 0.2187] },
  bung1: { x: 0, y: 3044, w: 180, h: 200, cols: 11, frames: 24, fps: 30, loop: false, size: [3.8, 4.2], head: [0.5, 0.3571] },
  bung2: { x: 0, y: 3644, w: 180, h: 200, cols: 11, frames: 24, fps: 30, loop: false, size: [3.8, 4.2], head: [0.5, 0.3571] },
} as const satisfies Record<string, FireClip>;
export type FireName = keyof typeof FIRE;
