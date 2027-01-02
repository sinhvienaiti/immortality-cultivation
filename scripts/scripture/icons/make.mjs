/** The sign sheet for the menus: four overlapping pieces of the drawn picture (o0…o3.png, 1000 px wide together, 500 px apart)
 *  become one mask, 5 x 5 cells, each sign centred and of one size.
 *  node scripts/scripture/icons/make.mjs <folder of pieces> public/assets/scripture/icons.png */
import { read, save } from "../swordsman/atlas.mjs";

const [, , from, to] = process.argv;
const pieces = [0, 1, 2, 3].map((i) => read(from + "/o" + i + ".png"));
const SIDE = 1000, CELL = 128, FILL = 112;
/** Ink at a point of the whole picture, 0 to 1. */
const ink = (x, y) => {
  if (x < 0 || y < 0 || x >= SIDE || y >= SIDE) return 0;
  const right = x >= 500, low = y >= 500, p = pieces[(low ? 2 : 0) + (right ? 1 : 0)];
  const light = p.pixels[((y - (low ? 500 : 0)) * p.w + x - (right ? 500 : 0)) * p.n];
  // The paper is not quite white.
  return Math.min(1, Math.max(0, (225 - light) / 190));
};
const out = Buffer.alloc((CELL * 5) ** 2 * 4, 255);
for (let y = 0; y < CELL * 5; y++) for (let x = 0; x < CELL * 5; x++) out[(y * CELL * 5 + x) * 4 + 3] = 0;
for (let cell = 0; cell < 25; cell++) {
  const cx = (cell % 5) * 200, cy = Math.floor(cell / 5) * 200;
  let [l, t, r, b] = [SIDE, SIDE, 0, 0];
  for (let y = cy; y < cy + 200; y++) for (let x = cx; x < cx + 200; x++) if (ink(x, y) > 0.4) { l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); }
  // Edge to edge, a wide sign would look smaller than a square one: size goes by both sides.
  const k = Math.min(FILL / Math.max(r - l, b - t), (FILL * 0.94) / Math.sqrt((r - l) * (b - t)));
  console.log(cell, r - l, b - t, k.toFixed(2));
  const [mx, my] = [(l + r) / 2, (t + b) / 2];
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
    let sum = 0;
    // A 4 x 4 mean of straight samples between pixels.
    for (let n = 0; n < 16; n++) {
      const u = mx + (x + ((n % 4) + 0.5) / 4 - CELL / 2) / k - 0.5, v = my + (y + (Math.floor(n / 4) + 0.5) / 4 - CELL / 2) / k - 0.5;
      const fu = u - Math.floor(u), fv = v - Math.floor(v), i = Math.floor(u), j = Math.floor(v);
      sum += (ink(i, j) * (1 - fu) + ink(i + 1, j) * fu) * (1 - fv) + (ink(i, j + 1) * (1 - fu) + ink(i + 1, j + 1) * fu) * fv;
    }
    out[((Math.floor(cell / 5) * CELL + y) * CELL * 5 + (cell % 5) * CELL + x) * 4 + 3] = Math.round((sum / 16) * 255);
  }
}
save(to, CELL * 5, CELL * 5, out);
