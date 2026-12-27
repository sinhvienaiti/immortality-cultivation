/** Tempest Palms r6, 60 ticks per second from cast. PAIR and AGAIN are on the r5 clock. */
export const FIRST = 116, OPENS = 188, HUSH = 354, HANG = 406, DROP = 434;
export const PAIR = 430, HIT = 448, STOP = 3, LATE = HIT + STOP - PAIR, AGAIN = 27;
export const WAVE = 470, PRESS = PAIR + AGAIN + LATE, END = 834 + LATE;
export const COURT_Z = -5, PAIR_X = 14.7;

// gale5-plan ROWS with the lab hero at (0, 3). Metres at contact, yaw in radians.
export const BLOWS = [
  { tick: 116, x: -7, z: -7, size: 13.057365981, yaw: -0.36, great: true },
  { tick: 147, x: 8, z: -6, size: 12.920684933, yaw: 0.3, great: true },
  { tick: 178, x: 0, z: -10, size: 14.033507297, yaw: -0.28, great: true },
  { tick: 188, x: -11.7, z: 0, size: 11.609889445, yaw: -0.08, great: false },
  { tick: 197, x: 1.6, z: -4.5, size: 12.136405765, yaw: 0.06, great: false },
  { tick: 206, x: -14, z: -12, size: 12.840116408, yaw: -0.37, great: true },
  { tick: 216, x: 7.3, z: -1.7, size: 11.896737043, yaw: 0.34, great: false },
  { tick: 225, x: -5.6, z: -3.9, size: 12.480005409, yaw: -0.4, great: false },
  { tick: 234, x: 9.7, z: -11.6, size: 13.426095882, yaw: 0.5, great: false },
  { tick: 243, x: -13.9, z: 0, size: 12.038561084, yaw: -0.29, great: false },
  { tick: 252, x: 13.6, z: 0, size: 11.373266013, yaw: 0.42, great: true },
  { tick: 261, x: -8.8, z: -12, size: 13.766343119, yaw: -0.3, great: false },
  { tick: 271, x: 3.1, z: -6.2, size: 13.191148652, yaw: 0.21, great: false },
  { tick: 280, x: -6.8, z: 0, size: 12.274767393, yaw: -0.07, great: false },
  { tick: 289, x: 12.9, z: -11.2, size: 13.582600775, yaw: 0.46, great: false },
  { tick: 298, x: -1.2, z: -12, size: 13.777686182, yaw: -0.5, great: true },
  { tick: 307, x: 9, z: 0, size: 11.489253141, yaw: 0.36, great: false },
  { tick: 316, x: -8.9, z: -9, size: 13.339007246, yaw: -0.17, great: false },
  { tick: 326, x: 5, z: -10, size: 13.507449737, yaw: 0.26, great: false },
  { tick: 335, x: -14, z: -3, size: 12.106611111, yaw: -0.45, great: false },
  { tick: 344, x: 13.4, z: -4.5, size: 12.237427161, yaw: 0.5, great: true },
] as const;
