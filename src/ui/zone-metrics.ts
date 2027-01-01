/** CSS px at --ui 1 (1600 × 900): the Bàn Quyết band (its cells are 28–32 px words + name + note, canon §24) and the panels. */
export const ZONE_PX = {
  margin: 12,
  /** Bàn Quyết band height at text scale 100 %: 12 px gap below, 8 + 8 padding, a cell of ~84 px. */
  quyet: 120,
  /** Extra band height per text-scale step above 100 % (the word line grows). */
  quyetPerScale: 40,
  hud: { y: 64, minHeight: 54, cardsY: 184 },
  notices: { width: 260, height: 24 },
  card: { width: 340, height: 230 },
  /** Keep the drawer to the right of slot 5, including at 1280 × 720. */
  drawer: { minWidth: 260, maxWidth: 400, viewWidth: .21 },
  /** The centre top edge contains slot 0 in Camera B. Keep the plaque in the left corner. */
  heart: { x: 8, y: 4, width: 360, height: 56 },
} as const;
