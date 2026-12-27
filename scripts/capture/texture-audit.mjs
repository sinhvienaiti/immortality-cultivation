/** xn18. Run via heavy.sh --gpu with Vite dev on port 3025. */
import { spawn } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createCapture, key, sleep } from "./lib/capture-core.mjs";

const root = new URL("../..", import.meta.url).pathname;
const reviewRoot = "/Volumes/SS990TPRO/htdocs/typing-game-review";
const out = reviewRoot + "/captures/tu-tien/texture-audit";
const url = "http://127.0.0.1:3025/?mode=heart&q=medium&debug=1&seed=1&review=0&speech=0";
process.env.TMPDIR = "/tmp";
const cap = createCapture({ root, reviewRoot, autoplay: true,
  chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  launch: (file, args, opts) => spawn(file, ["--use-mock-keychain", "--password-store=basic",
    "--disable-features=DialMediaRouteProvider", "--mute-audio", "--use-angle=metal", ...args], opts),
});
function remaining(ms = 20000) {
  if (Date.now() >= deadline) throw Error("Hết thời gian đo");
  return Math.min(ms, deadline - Date.now());
}
const send = (method, params) => cap.send(method, params, true, remaining());
const evaluate = (expr, ms) => cap.evaluate(expr, remaining(ms));

// Same storage convention as perf-full-match. Keep bindings per context, unit and target.
function installMeter() {
  const live = new Map(), contexts = new WeakMap(), proto = WebGL2RenderingContext.prototype;
  const bpp = { 33321:1, 33323:2, 32849:3, 32856:4, 34842:8, 34836:16, 33327:4, 33325:2, 36012:4, 35056:4 };
  let serial = 0;
  for (const method of ["activeTexture","bindTexture","deleteTexture","texStorage2D","texImage2D","compressedTexImage2D","texSubImage2D"]) {
    const original = proto[method];
    proto[method] = function(...a) {
      const result = original.apply(this, a);
      if (!contexts.has(this)) contexts.set(this, { unit:this.TEXTURE0, bound:new Map() });
      const state = contexts.get(this);
      const cube = a[0] >= 34069 && a[0] <= 34074;
      const key = state.unit * 65536 + (cube ? this.TEXTURE_CUBE_MAP : a[0]);
      if (method === "activeTexture") state.unit = a[0];
      else if (method === "bindTexture") state.bound.set(key, a[1]);
      else if (method === "deleteTexture") live.delete(a[0]);
      else {
        const handle = state.bound.get(key);
        if (!handle) return result;
        if (!live.has(handle)) live.set(handle, { id: ++serial, levels:{}, url:"", source:"" });
        const row = live.get(handle);
        const image = a.at(-1);
        if (image && !ArrayBuffer.isView(image) && typeof image === "object") {
          row.source = image.constructor.name;
          row.url = image.currentSrc || image.src || "";
        }
        if (method === "texStorage2D") {
          let w = a[3], h = a[4];
          for (let i = 0; i < a[1]; i++) {
            row.levels[i] = w * h * (bpp[a[2]] ?? 4) * (a[0] === this.TEXTURE_CUBE_MAP ? 6 : 1);
            w = Math.max(1,w >> 1); h = Math.max(1,h >> 1);
          }
        } else if (method !== "texSubImage2D") {
          row.levels[a[0] + "/" + a[1]] = method === "compressedTexImage2D"
            ? a[6]?.byteLength ?? a[6] : (image?.width ?? a[3]) * (image?.height ?? a[4]) * (bpp[a[2]] ?? 4);
        }
        if (method === "texStorage2D" || (method !== "texSubImage2D" && !a[1])) {
          Object.assign(row, { width:image?.width ?? a[3], height:image?.height ?? a[4], internalFormat:a[2] });
        }
      }
      return result;
    };
  }
  window.auditSnapshot = () => {
    const textures = window.__ic.textureAudit();
    if (!textures) throw Error("Debug chưa sẵn sàng");
    const owners = new Map();
    for (const t of textures) for (const handle of t[Symbol.for("ic.textureHandles")]) owners.set(handle, t);
    let glBytes = 0, namedBytes = 0, sceneBytes = 0;
    const modules = {};
    const allocations = Array.from(live, ([handle, { levels, ...row }]) => {
      const t = owners.get(handle);
      const bytes = Object.values(levels).reduce((s,v) => s+v, 0);
      const url = row.url || t?.url || "";
      const path = url.startsWith("http") ? new URL(url).pathname : "";
      const module = t?.module ?? (path ? "upload:" + path.split("/").slice(-3,-1).join("/") : "unmatched:" + (row.source || "storage"));
      glBytes += bytes;
      if (t) sceneBytes += bytes;
      if (t || path) namedBytes += bytes;
      modules[module] = (modules[module] ?? 0) + bytes;
      return { ...row, bytes, mipLevels:Object.keys(levels).length, url, module, name:t?.name || path.split("/").pop() || "", kind:t?.kind ?? "upload" };
    }).sort((a,b) => b.bytes-a.bytes);
    const { quality, gpu, phase, wave, tick } = window.__ic.state();
    return { quality, gpu, phase, wave, tick, glBytes, namedBytes, sceneBytes,
      coverage:glBytes ? namedBytes/glBytes : null, modules, allocations, textures };
  };
}

const results = {};
let deadline = Infinity;
async function wait(expr, limit = deadline) {
  while (Date.now() < limit) {
    if (await evaluate(expr, Math.min(10000, limit-Date.now()+1))) return;
    await sleep(200);
  }
  throw Error("Hết thời gian chờ " + expr);
}
async function sample(label, prepare) {
  deadline = Date.now() + 145000;
  try {
    await prepare();
    results[label] = await evaluate("auditSnapshot()", 10000);
  } catch (e) { results[label] = { failed:e.message }; }
  const { glBytes, coverage, failed } = results[label];
  console.log(label, glBytes, coverage, failed);
  await writeFile(out + "/texture-audit.json", JSON.stringify(results,null,2));
}
async function enter() {
  await wait("window.__ic?.state().paceCard || window.__ic?.ready");
  await evaluate('document.querySelector(\'.ic-pace__row[data-wpm="35"]\')?.click()');
  await wait("window.__ic?.ready");
  await key(send,"Enter");
  await wait('__ic.state().phase === "wave" && !__ic.state().paused');
}
async function survival() {
  await evaluate("window.previousAuditPage = true");
  await send("Page.navigate", { url:url + "&mode=survival&arena=open" });
  await wait('!window.previousAuditPage && location.search.includes("arena=open") && !!window.__ic');
  await enter();
}
const alive = id => `__ic.world().beasts.list.some(b=>b.alive && b.species==="${id}")`;
async function summon(id) {
  const run = () => evaluate(`__ic.summonBoss(13.5,"${id}")`);
  const ok = await run();
  if (id === "tuong-lieu" && (!ok || !await evaluate(alive(id)))) {
    await survival();
    if (!await run()) throw Error("Không gọi được Xiangliu");
  } else if (!ok) throw Error("Không gọi được Taotie");
  await wait(alive(id));
  await sleep(3200);
  if (!await evaluate(alive(id))) throw Error("Boss đã rời trận");
}
function play() {
  const ic = window.__ic, w = ic.world();
  ic.setSpeed(8);
  const timer = setInterval(() => {
    if (w.waves.index >= 3 || ic.state().finished) return clearInterval(timer);
    if (w.cardOffer) ic.send({ type:"card", seat:0, pick:w.cardOffer.pick, choice:"pass" });
    if (w.phase === "prep") return ic.send({ type:"start" });
    const words = w.words.live.filter(t => t.seat === 0 && t.kitSlot >= 0 && !t.jammed);
    const word = words.find(t => t.state === "typing") ?? words.find(t => t.state === "ready");
    const letter = word?.text[word.typed]?.toLowerCase().charCodeAt(0) - 97;
    if (letter >= 0 && letter < 26) {
      const { x,z } = ic.local();
      ic.send({ type:"key", seat:0, letter, ms:Math.round(performance.now()), origin:{x,z}, aim:null });
    }
  }, 35);
}

if (process.argv.includes("--report-only")) {
  Object.assign(results, JSON.parse(await readFile(out + "/texture-audit.json", "utf8")));
} else {
  await mkdir(out, { recursive:true });
  await writeFile(out + "/ABOUT.md", "purpose: Đối chiếu bộ nhớ texture WebGL với scene tại năm mốc Medium.\nmade-by: Codex xn18, 14/12/2026\ndoc: docs/codex-queue/xn18-report.md\ndelete-when: Sau khi chủ dự án chốt ngân sách texture.\n");
  try {
    await cap.start();
    await send("Page.addScriptToEvaluateOnNewDocument", { source:`(${installMeter})()` });
    await sample("menu", async () => {
      await send("Page.navigate", { url });
      await wait("window.__ic?.state().paceCard === true");
    });
    await sample("match", enter);
    await sample("wave3", async () => {
      await evaluate(`(${play})()`);
      await wait('__ic.events().tally["wave-start"] >= 3 && __ic.state().wave >= 3', Date.now()+120000);
    });
    await sample("taotie", async () => { await survival(); await summon("taotie"); });
    await sample("xiangliu", () => summon("tuong-lieu"));
  } finally { await cap.cleanup(); }
}

// Infer containers for ImageBitmap from the game catalog. Keep raw URLs in JSON.
const catalog = new Map();
for (const path of await readdir(root + "/public/assets/immortality-cultivation", { recursive:true })) {
  const name = path.split("/").pop();
  catalog.set(name, catalog.has(name) ? null : path);
}
function asset(row) {
  if (row.module.endsWith("/royal_a3")) return "hero/hero.glb";
  if (row.module.endsWith("/taotie_body")) return "beasts/kings/taotie-a.rig-ours.glb";
  if (row.name.startsWith("magic_sword_3d_model_")) return "hero/sword.glb";
  if (row.module.includes("sword-rain-mass") && row.width === 4096) return catalog.get("ult-metal-sword.nobase.platinum.v1.glb");
  const head = row.module.match(/(head-[0-9]+)-slot[0-9]+-head/);
  return catalog.get(head ? head[1] + ".head.glb" : row.name);
}
function group(module) {
  if (/xiangliu-pit\/head-[0-9]+-slot[0-9]+-(head|tube)/.test(module)) return "Xiangliu · đầu và cổ";
  if (module.startsWith("actors/boss-model-xiangliu/")) return "Xiangliu · hiệu ứng và hố";
  if (module.startsWith("actors/player/hero-a3/")) return "Hero · thân và kiếm";
  if (module.endsWith("/taotie_body")) return "Taotie · thân";
  if (module.startsWith("actors/boss-taotie-approved")) return "Taotie · hiệu ứng trên thân";
  return module.split("/").slice(0, module.startsWith("fx/") ? 2 : 1).join("/");
}

// Preserve multiple allocations of the same asset within a sample, take peak across samples.
const peak = new Map();
const lines = ["# 40 texture lớn nhất trên GPU · Medium", "",
  "Mỗi hàng là một cấp phát GL. Giữ số bản đồng thời, lấy đỉnh qua năm mốc. URL rút gọn theo thư mục assets của game. Chỉ đo Medium nên chưa xác định thay đổi theo tier.",
  "", "| Mốc | Byte GL | Byte có tên | Độ phủ | Ngoài scene chưa rõ nguồn (B) |", "|---|---:|---:|---:|---:|"];
for (const [label, sample] of Object.entries(results)) {
  if (sample.failed) { lines.push(`| ${label} | FAIL | ${sample.failed} | — | — |`); continue; }
  lines.push(`| ${label} | ${sample.glBytes} | ${sample.namedBytes} | ${sample.coverage == null ? "—" : (100*sample.coverage).toFixed(2)+"%"} | ${sample.glBytes-sample.namedBytes} |`);
  const seen = new Map();
  for (const row of sample.allocations) {
    const path = row.url.replace(/^https?:\/\/[^/]+\/assets\/immortality-cultivation\//, "") || asset(row) || "";
    const id = JSON.stringify([path.startsWith("blob:") ? "" : path, row.name, path ? "" : row.module, row.width, row.height, row.internalFormat]);
    const n = (seen.get(id) ?? 0) + 1;
    seen.set(id,n);
    const key = id + "/" + n;
    if (!peak.has(key) || peak.get(key).bytes < row.bytes) peak.set(key, { ...row, label, path });
  }
}
if (results.taotie?.modules) {
  const groups = new Map();
  for (const [module, bytes] of Object.entries(results.taotie.modules)) {
    const name = group(module);
    groups.set(name, (groups.get(name) || 0) + bytes);
  }
  lines.push("", "## Theo nhóm tại mốc Taotie", "",
    "Gộp theo nhánh scene đầu tiên dùng texture. Các URL upload riêng giữ nhóm riêng. Cả hai boss đều có tài nguyên trong bộ nhớ.",
    "", "| Nhóm | Byte GL |", "|---|---:|");
  for (const [name, bytes] of [...groups].sort((a,b) => b[1]-a[1])) lines.push(`| ${name} | ${bytes} |`);
}
lines.push("", "## Theo texture", "",
  "Ảnh nhúng ghi đường dẫn GLB theo module và tên map. Với ImageBitmap mất URL, dùng tên tệp duy nhất trong public nếu có. Dấu — chỉ nguồn chưa rõ hoặc bộ đệm. JSON giữ nguyên URL quan sát được.",
  "", "Đối chiếu bằng handle WebGL, cộng thêm URL lúc upload cho tài nguyên ngoài scene (upload). unmatched là cấp phát chưa ghép được, theo nguồn ảnh hoặc storage. Byte GL tính theo từng mức mip đã cấp phát, không gồm renderbuffer MSAA và chi phí driver.",
  "", "| # | Byte | Kích thước | URL | Module | Tên | Mốc | Đổi theo tier? |", "|---:|---:|---|---|---|---|---|---|");
[...peak.values()].sort((a,b) => b.bytes-a.bytes).slice(0,40).forEach((r,i) => {
  lines.push(`| ${i+1} | ${r.bytes} | ${r.width}×${r.height} | ${r.path || "—"} | ${r.module} | ${r.name || "—"} | ${r.label} | Chưa đo |`);
});
await writeFile(out + "/TOP40.md", lines.join("\n")+"\n");
