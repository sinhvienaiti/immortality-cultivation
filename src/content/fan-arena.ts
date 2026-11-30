/** 602: native millimetres from fan-v1/layout-0.85R.json (measured z minus 10 450 mm). */
export const FAN_ARENA = {
  apex: { xMm: 0, zMm: -18_000 },
  halfAngleDeg: 60,
  radiusMm: 23_127,
  rearMarginMm: 500,
  // tan(60°) as an integer ratio; no runtime trigonometry.
  wall: { across: 866_025, forward: 500_000 },
  spawnWeight: { arc: 2, wall: 1 },
  spawns: {
    arc: [
      { xMm: -20029, zMm: -29563 },
      { xMm: -15730, zMm: -34953 },
      { xMm: -10034, zMm: -38837 },
      { xMm: -3447, zMm: -40869 },
      { xMm: 3447, zMm: -40869 },
      { xMm: 10034, zMm: -38837 },
      { xMm: 15730, zMm: -34953 },
      { xMm: 20029, zMm: -29563 },
    ],
    left: [
      { xMm: -5007, zMm: -20891 },
      { xMm: -10014, zMm: -23782 },
      { xMm: -15021, zMm: -26673 },
    ],
    right: [
      { xMm: 5007, zMm: -20891 },
      { xMm: 10014, zMm: -23782 },
      { xMm: 15021, zMm: -26673 },
    ],
  },
} as const;
