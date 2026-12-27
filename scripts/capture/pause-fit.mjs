import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rmdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { closeProcess, createCapture, key, poll, run } from "./lib/capture-core.mjs";

const root = resolve(import.meta.dirname, "../..");
const reviewRoot = resolve(root, "../../../typing-game-review");
const out = join(reviewRoot, "captures/tu-tien/pause-fit");
const url = "http://127.0.0.1:3029/?mode=heart";
const results = { rows: [], exceptions: [], networkErrors: [] };
const capture = createCapture({
  root, reviewRoot, chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  exceptions: results.exceptions, networkErrors: results.networkErrors,
  launch(command, args, options) {
    return spawn(command, ["--use-mock-keychain", "--password-store=basic",
      "--disable-features=DialMediaRouteProvider", "--mute-audio", ...args], options);
  },
});
const { send, evaluate, waitFor, shot } = capture;
const press = name => key(send, name);
const list = ".ic-menu__list";
const keys = ".ic-menu__keys";

function measure(selector) {
  const panel = document.querySelector(".ic-menu");
  const box = panel.querySelector(selector);
  const items = [...box.querySelectorAll(".ic-menu__item")];
  const item = box.querySelector(".ic-menu__item.is-cursor");
  const rect = item.getBoundingClientRect();
  const clip = box.getBoundingClientRect();
  const frame = panel.getBoundingClientRect();
  const visible = r => r.width > 0 && r.height > 0 && r.top >= 0 && r.left >= 0 &&
    r.right <= innerWidth && r.bottom <= innerHeight;
  const inside = visible(rect);
  const clipOverflowPx = Math.max(0, clip.top - rect.top, rect.bottom - clip.bottom,
    clip.left - rect.left, rect.right - clip.right);
  return {
    width: innerWidth, height: innerHeight, page: panel.querySelector("h2").textContent,
    index: items.indexOf(item), count: items.length, label: item.firstElementChild.textContent,
    rect: rect.toJSON(), clip: clip.toJSON(), inside, clipOverflowPx, panelHeight: frame.height,
    panelFits: frame.height <= innerHeight && visible(frame) &&
      [".ic-menu__title", ".ic-menu__hint"].every(s => visible(panel.querySelector(s).getBoundingClientRect())),
  };
}

async function sweep(selector, width, height, text) {
  for (let index = 0; ; index++) {
    if (index) await press("ArrowDown");
    const row = await evaluate(`(${measure})(${JSON.stringify(selector)})`);
    if (row.index !== index || row.width !== width || row.height !== height) throw Error(JSON.stringify(row));
    results.rows.push({ text, ...row });
    if (index === row.count - 1) break;
  }
}

async function check(width, height, text) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  const labels = await evaluate(`[...document.querySelectorAll('.ic-menu__list .ic-menu__item')].map(b => b.firstElementChild.textContent)`);
  const size = labels.indexOf("Text size");
  const bindings = labels.indexOf("Key bindings");
  if (size < 0 || bindings < 0) throw Error(JSON.stringify(labels));
  for (let i = 0; i < size; i++) await press("ArrowDown");
  const value = () => evaluate("document.querySelector('.ic-menu__list .is-cursor .ic-menu__value').textContent");
  for (let i = 0; i < 3 && await value() !== text + "%"; i++) await press("ArrowRight");
  if (await value() !== text + "%") throw Error("Text size mismatch");
  const scale = await evaluate("Number(getComputedStyle(document.documentElement).getPropertyValue('--ic-text-scale'))");
  if (scale !== text / 100) throw Error("CSS text scale mismatch");
  for (let i = 0; i < size; i++) await press("ArrowUp");
  await evaluate("document.fonts.ready.then(() => true)");
  await sweep(list, width, height, text);
  await shot(join(out, `pause-${width}x${height}-${text}.png`), { format: "png" });
  for (let i = labels.length - 1; i > bindings; i--) await press("ArrowUp");
  await press("Enter");
  await sweep(keys, width, height, text);
  await press("Escape");
  for (let i = bindings; i < labels.length; i++) await press("ArrowDown");
  console.log(width, height, text, results.rows.length);
}

await mkdir(out, { recursive: true });
await writeFile(join(out, "ABOUT.md"), `purpose: Kiểm tra cuộn Pause và Key bindings ở 720p và 1080p, chữ 100% và 150%.
made-by: Codex xn12
doc: docs/codex-queue/xn12-report.md
delete-when: Khi chủ dự án đã duyệt kết quả xn12.
`);
await run("pnpm", ["build"], { cwd: root });
let vite, temp;
try {
  vite = spawn("pnpm", ["exec", "vite", "preview", "--host", "127.0.0.1", "--port", "3029", "--strictPort"],
    { cwd: root, detached: true, stdio: ["ignore", "pipe", "inherit"] });
  let output = "";
  vite.stdout.on("data", chunk => { output += chunk; });
  await poll(() => {
    if (vite.exitCode !== null) throw Error("Preview exited");
    return output.includes("3029");
  }, { label: "Vite preview", timeoutMs: 15000 });
  // capture-core creates and removes its private profile under TMPDIR.
  temp = await mkdtemp("/tmp/prof-pause-fit-");
  const old = process.env.TMPDIR;
  process.env.TMPDIR = temp;
  try { await capture.start(); }
  finally { if (old === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = old; }
  await send("Page.navigate", { url });
  await waitFor("!!document.querySelector('.ic-pace__row')", { timeoutMs: 20000 });
  await evaluate("document.querySelector('.ic-pace__row[data-wpm=\"35\"], .ic-pace__row').click()");
  await waitFor("!!document.querySelector('.ic-hud') && !document.querySelector('.ic-boot')", { timeoutMs: 20000 });
  await press("Shift");
  await press("Escape");
  await waitFor("!!document.querySelector('.ic-menu-veil:not([hidden]) .is-cursor')");
  for (const [width, height] of [[1280, 720], [1920, 1080]]) {
    for (const text of [100, 150]) await check(width, height, text);
  }
  const failures = results.rows.filter(row => !row.inside || !row.panelFits || row.clipOverflowPx >= 1);
  if (failures.length) throw Error(`${failures.length} failed rows`);
} catch (error) {
  results.error = error.message;
  throw error;
} finally {
  try { await capture.cleanup(); }
  finally {
    await closeProcess(vite, true);
    if (temp) await rmdir(temp);
    await writeFile(join(out, "pause-fit.json"), JSON.stringify(results, null, 2));
  }
}
