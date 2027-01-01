#!/usr/bin/env node
// From the game root, repeat capture and encode for batches 1–5 or one stem.
// Blood Moon is a standalone take (capture/encode blood-moon). Still: frame 65.
// Batches resume complete takes. Name a single stem to reshoot it.
// ../../.local/bin/heavy.sh --gpu node scripts/capture/previews-xa230.mjs capture 1
// ../../.local/bin/heavy.sh --cores=2 node scripts/capture/previews-xa230.mjs encode 1
// ../../.local/bin/heavy.sh --gpu node scripts/capture/previews-xa230.mjs check
// Scratch frames and two-pass logs live under .xa230/ until review.
import { execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, copyFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createServer } from "vite";
import { clockSource, createCapture, FOUR, key, sleep } from "./lib/capture-core.mjs";

const root = resolve(import.meta.dirname, "../..");
const reviewRoot = resolve(root, "../../../typing-game-review");
const palm = process.argv[3] === "buddha-palm";
const out = palm ? join(reviewRoot, "captures/tu-tien/xg32") : process.argv[3] === "tempest-palms" ? join(reviewRoot, "owner-review/2026-12-26/tu-tien/van-phong-van-trong-game") : join(reviewRoot, "owner-review/2026-12-25/tu-tien", process.argv[3] === "sword-rain" ? "mua-kiem-trong-game" : process.argv[3] === "one-thought" ? "nhat-niem-trong-game" : "goi-xa234");
const tmp = palm ? out : join(root, ".xa230");
const [mode, group] = process.argv.slice(2);
const films = join(root, "public/assets/immortality-cultivation/ui/slots/icons/xu28/previews");

// [output frame, game tick]. The first twelve frames lead into the loop.
// Keep every hit in shot. Compress long holds more than dives and bursts.
const dragon = [[12, 42], [47, 200], [108, 532], [119, 554], [141, 604], [161, 740]];
const takes = {
  "nhat-tuyen-xuyen-van": ["cloudpiercer", [[12, 12], [72, 72], [102, 132], [161, 313]]],
  "lac-kiem-tran": ["sword-array", [[12, 18], [53, 105], [109, 356], [123, 384], [161, 466]]],
  "nguyet-nhan-lien-hoan": ["crescents", [[12, 22], [105, 301], [161, 413]]],
  "hoi-kiem-ho-than": ["returning-guard", [[12, 38], [35, 177], [45, 211], [76, 475], [86, 509], [119, 767], [140, 818], [161, 912]]],
  "frost-lance": ["ice-lotus", [[12, 46], [85, 413], [114, 494], [141, 551], [161, 653]]],
  "van-kiem": ["myriad-swords", [[12, 24], [92, 280], [110, 315], [143, 381], [161, 450]]],
  "ngu-kiem-giang": ["bladefall", [[12, 16], [67, 147], [102, 205], [136, 273], [161, 400]]],
  "phi-kiem-tran": ["sword-flock", [[12, 28], [50, 215], [66, 254], [117, 537], [142, 588], [161, 649]]],
  "nhat-tuyen-khai-son": ["skycleaver", [[12, 20], [85, 126], [124, 204], [161, 378]]],
  "nguyet-nhan-man-nguyet": ["full-moon", [[12, 18], [108, 345], [161, 451]]],
  "thien-ha-tinh-ha": ["starfall", [[12, 50], [97, 348], [111, 375], [141, 435], [161, 554]]],
  "phan-than": ["mirror-selves", [[12, 24], [60, 120], [161, 322]]],
  "hoa-long": ["ember-dragon", dragon],
  "loi-long": ["thunder-dragon", dragon],
  "thuy-long": ["tide-dragon", dragon],
  "doc-long": ["venom-dragon", dragon],
  "tho-long": ["stone-dragon", dragon],
  "phi-kinh": ["sky-whale", [[12, 72], [53, 208], [100, 426], [112, 456], [140, 509], [161, 630]]],
  "mua-kiem": ["sword-rain", [[12, 48], [31, 108], [50, 156], [72, 241], [86, 299], [100, 363], [112, 413], [132, 504], [148, 593], [161, 677]]],
  "nhu-lai": ["buddha-palm", [[12, 30], [27, 110], [50, 242], [65, 318], [73, 353], [79, 364], [80, 365], [94, 411], [106, 503], [113, 551], [117, 560], [118, 561], [127, 592], [143, 680], [161, 798]]],
  "van-phong-van": ["tempest-palms", [[12, 30], [30, 112], [52, 206], [74, 316], [90, 408], [104, 449], [118, 474], [132, 520], [146, 640], [161, 850]]],
  "nhat-niem": ["one-thought", [[12, 24], [30, 75], [55, 198], [72, 240], [88, 275], [104, 326], [124, 464], [137, 560], [146, 685], [161, 880]]],
  "tram-huyet-nguyet": ["blood-moon", [[12, 36], [47, 156], [83, 247], [96, 276], [114, 316], [131, 392], [145, 426], [161, 521]]],
};
// Bound Chrome memory across navigations. Dragon takes get smaller batches.
const edges = [0, 4, 8, 12, 15, 18];
const batch = Object.entries(takes).filter(([, [name]], index) =>
  (index >= edges[Number(group) - 1] && index < edges[Number(group)]) || name === group);
if (mode !== "check" && !batch.length) throw Error("Choose batch 1–5 or a filename stem");

function ageAt(points, frame) {
  let [start, tick] = [0, 0];
  for (const [end, age] of points) {
    if (frame <= end) return Math.round(tick + (age - tick) * (frame - start) / (end - start));
    [start, tick] = [end, age];
  }
  throw Error("Frame out of range");
}

// xa227: hide only the overlays, only in the capture server.
const overlays = {
  "/view/telegraphs.ts": ["renderer.layers.fx.add(group);", "renderer.layers.fx.add(group); group.visible=false;"],
  "/view/actors.ts": ["healthBars.update(world, view.locate, renderer.camera);", "healthBars.clear();"],
  "/app/app.ts": ["damageNumbers: () => settings.damageNumbers", 'damageNumbers: () => "off"'],
};
const omit = { name: "omit-overlays", enforce: "pre", transform(code, id) {
  for (const [path, [from, to]] of Object.entries(overlays)) {
    if (!id.endsWith(path)) continue;
    if (!code.includes(from)) throw Error("Overlay changed: " + path);
    return code.replace(from, to);
  }
} };

const exceptions = [], networkErrors = [];
const capture = createCapture({ root, reviewRoot, exceptions, networkErrors,
  chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  launch: (cmd, args, options) => spawn(cmd, [...args, "--mute-audio", "--use-mock-keychain",
    "--password-store=basic", "--disable-back-forward-cache", "--disable-features=DialMediaRouteProvider"], options) });
const { send, evaluate: ev } = capture;
const advance = async count => {
  for (let i = 0; i < count; i++) await capture.step(15000);
};
async function wait(expr, virtual = false) {
  for (let i = 0; i < 1200; i++) {
    if (await ev(expr)) return;
    if (virtual) await advance(1);
    else await sleep(30);
  }
  throw Error("Timed out: " + expr);
}

// Adapted from skills3-ingame.mjs: put 36 beasts ahead of the hero and
// use the game's own cast resolution. The camera stays at its playing angle.
async function stage(slot) {
  const [{ resolveCast }, { mToU }, { spawnBeast }, { damageBeast }, { applyCommand }] =
    await Promise.all(["skills", "fixed", "spawn", "combat", "world"].map(n => import("/src/sim/" + n + ".ts")));
  const style = document.createElement("style");
  style.textContent = "body *{visibility:hidden!important;cursor:none!important}body canvas.ic-gl{visibility:visible!important}";
  document.head.append(style);
  const w = __ic.world(), h = w.heroes[0];
  for (const b of w.beasts.list) if (b.alive && !b.boss)
    damageBeast(w, b, b.hp + 1e6, "typed", { seat: 0, source: "slot1", grade: "good", scaled: true });
  w.skills.seats[0].cooldownUntil.fill(0);
  const kind = k => k % 18 === 4 ? "nham-vien" : k % 18 === 11 ? "thiet-giap-tru" :
    k % 18 === 16 ? "hoa-nha" : k % 5 === 2 ? "phong-lang" : "thach-thu";
  window.startCast = () => {
    for (let k = 0; k < 36; k++) {
      const row = k % 10, col = Math.floor(k / 10);
      const x = h.x + Math.round(mToU(1) * ((col - 1.5) * 3.5 + ((k * 7) % 5 - 2) * .5 + (row % 2) * 1.2));
      const z = h.z - Math.round(mToU(1) * (4.5 + row * 2.45 + ((k * 3) % 4) * .35));
      const beast = spawnBeast(w, kind((k * 7 + col) % 90), "A", { wave: w.wave ?? 1, x, z });
      if (beast && k % 2) beast.hp = beast.hpMax = beast.hpMax * 2;
    }
    w.seats[0].chanNguyenPm = 100000;
    const cast = { seat: 0, slot, actionId: 900000 + w.tick * 10 + slot, wordId: "cap", tick: w.tick,
      channel: "typing", quality: "good", origin: { x: h.x, z: h.z }, aim: { x: h.x, z: h.z - mToU(9) },
      state: "held", heldUntil: -1, target: null, node: null };
    if (slot === 5) {
      w.casts.prepared[0] = cast;
      applyCommand(w, { type: "ultimate", seat: 0, origin: cast.origin, aim: null });
      if (w.casts.prepared[0]) throw Error("Ultimate not released");
    } else if (!resolveCast(w, cast)) throw Error("Cast refused");
    const born = w.tick;
    // Mirror Selves needs a follow-up word for the three copies to show their echo.
    let echo = w.seats[0].loadout.skills[slot - 2] === "phan-than";
    window.stepCast = age => {
      for (let i = 0; i < 120 && w.tick - born < age; i++) {
        if (echo && w.tick - born >= 154) {
          echo = false;
          if (!resolveCast(w, { ...cast, actionId: cast.actionId + 1, slot: 1, tick: w.tick }))
            throw Error("Sword Command refused");
        }
        const local = __ic.local();
        if (local) local.hp = local.hpMax;
        h.hp = h.hpMax;
        __captureClock.step();
      }
      return w.tick - born;
    };
    return born;
  };
}

async function record(base) {
  await send("Page.addScriptToEvaluateOnNewDocument", { source: clockSource });
  for (const [id, [name, points]] of batch) {
    if (group !== name && existsSync(join(tmp, name, "0161.jpg"))) continue;
    const four = [...FOUR];
    const energy = ["nhu-lai", "van-phong-van", "mua-kiem", "nhat-niem", "tram-huyet-nguyet", "hoa-long", "loi-long", "thuy-long", "doc-long", "tho-long", "phi-kinh", "thien-ha-tinh-ha"];
    const slot = four.includes(id) ? four.indexOf(id) + 2 : energy.includes(id) ? 5 : 4;
    four[slot - 2] = id;
    console.log("Capture", name, new Date().toISOString());
    await send("Page.navigate", { url: base + "?debug=1&mode=survival&wpm=35&seed=17&q=high&review=0&speech=0&four=" + four });
    await wait("(window.__captureClock?.step(), window.__ic?.ready === true)");
    for (const type of ["mousePressed", "mouseReleased"])
      await send("Input.dispatchMouseEvent", { type, x: 960, y: 540, button: "left", clickCount: 1 });
    await wait("__ic.state().phase === 'prep' && !__ic.state().paused", true);
    await advance(3);
    await wait("(__captureClock.step(), __ic.ready)");
    await sleep(3000);
    await advance(3);
    const state = await ev("({gpu:__ic.state().gpu,q:__ic.state().quality,skills:__ic.world().seats[0].loadout.skills})");
    if (!state.gpu || /swiftshader|llvmpipe|software/i.test(state.gpu) || state.q !== "high" ||
        state.skills.join() !== four.join()) throw Error(JSON.stringify(state));
    await key(send, "Enter");
    await wait("__ic.state().phase === 'wave' && !__ic.state().countdown && !__ic.state().paused", true);
    await ev(`(${stage})(${slot})`);
    await advance(16);
    await ev("startCast()");
    const dest = join(tmp, name);
    await mkdir(dest, { recursive: true });
    for (let i = 0; i < 162; i++) {
      const age = ageAt(points, i), elapsed = await ev(`stepCast(${age})`, 15000);
      if (Math.abs(age - elapsed) > 1) throw Error(`Expected tick ${age}, got ${elapsed}`);
      await capture.shot(join(dest, String(i).padStart(4, "0") + ".jpg"), { quality: 96 });
    }
    console.log("Done", name, state.gpu);
    // Drop the previous match and its WebGL resources before loading the next.
    await send("Page.navigate", { url: "about:blank" });
    await wait("location.href === 'about:blank'");
    await send("HeapProfiler.collectGarbage");
    await sleep(450);
  }
}

async function browser() {
  process.env.TMPDIR = "/tmp";
  const vite = await createServer({ root, cacheDir: join(palm ? join(root, ".xg32") : tmp, "vite"), logLevel: "error",
    plugins: mode === "capture" ? [omit] : [],
    server: { host: "127.0.0.1", port: 32230, strictPort: false, watch: null, hmr: false } });
  let closing;
  const close = () => closing ??= (async () => {
    try { await capture.cleanup(); }
    catch (e) {
      if (e.code !== "ENOTEMPTY" || !capture.profile) throw e;
      await sleep(200);
      await capture.cleanup();
    } finally { await vite.close(); }
  })();
  for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, async () => { await close(); process.exit(130); });
  const timer = setTimeout(async () => { await close(); process.exit(124); }, palm ? 230000 : 280000);
  try {
    await vite.listen();
    await capture.start();
    await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    const base = vite.resolvedUrls.local[0];
    if (mode === "capture") await record(base);
    else await check(base);
    if (exceptions.length || networkErrors.length) throw Error(JSON.stringify({ exceptions, networkErrors }).slice(0, 1600));
  } finally {
    clearTimeout(timer);
    await close();
  }
}
if (mode === "capture" || mode === "check") {
  await browser();
  process.exit(0);
} else if (mode === "encode") await encode();
else throw Error("Choose capture, encode or check");

async function encode() {
  const filter = [
    "[0:v]scale=480:270:flags=lanczos:out_range=tv,setsar=1,format=yuv444p,split[a][b]",
    "[a]trim=start_frame=12:end_frame=162,setpts=PTS-STARTPTS[main]",
    "[b]trim=end_frame=12,setpts=PTS-STARTPTS[head]",
    "[main][head]xfade=transition=fade:duration=0.4:offset=4.6,format=yuv420p[v]",
  ].join(";");
  await mkdir(out, { recursive: true });
  await mkdir(films, { recursive: true });
  for (const [, [name]] of batch) {
    const file = name + ".webm", path = join(tmp, file);
    for (const rate of [605, 580, 545, 510]) {
      for (const pass of [1, 2]) {
        execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-framerate", "30", "-i", join(tmp, name, "%04d.jpg"),
          "-filter_complex", filter, "-map", "[v]", "-frames:v", "150", "-an", "-c:v", "libvpx-vp9",
          "-threads", "2", "-row-mt", "1", "-speed", pass === 1 ? "3" : "1", "-b:v", rate + "k",
          "-g", "150", "-pass", String(pass), "-passlogfile", join(tmp, name),
          ...(pass === 1 ? ["-f", "null", "/dev/null"] : [path])]);
      }
      const { streams, format } = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-count_frames",
        "-show_format", "-show_streams", "-of", "json", path]));
      const [v] = streams;
      if (streams.length !== 1 || v.codec_name !== "vp9" || v.width !== 480 || v.height !== 270 ||
          v.avg_frame_rate !== "30/1" || +v.nb_read_frames !== 150 || +format.duration !== 5) throw Error("Format: " + file);
      if (+format.size >= 400000) {
        if (rate === 510) throw Error("Budget: " + file);
        continue;
      }
      await copyFile(path, join(films, file));
      if (path !== join(out, file)) await copyFile(path, join(out, file));
      if (name === "buddha-palm" || name === "one-thought" || name === "sword-rain") {
        const still = join(films, "../stills/" + name + ".webp");
        execFileSync(process.env.ART_MAGICK ?? "magick", [join(tmp, name, name === "buddha-palm" ? "0061.jpg" : "0112.jpg"),
          "-filter", "Lanczos", "-resize", "480x270", "-quality", "88", still]);
      }
      console.log(name, format.size);
      break;
    }
  }
}

// Use the unmodified game and observe actual resource requests, including
// the initial page load, while switching through the entire visible book.
async function check(base) {
  const requests = "performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname)";
  const movies = requests + ".filter(p=>p.includes('/previews/'))";
  const video = "document.querySelector('.ic-loadout video')";
  const still = "document.querySelector('.ic-loadout__still')";
  const assert = async expr => { if (!await ev(expr)) throw Error(expr); };
  const select = id => ev(`document.querySelector('[data-pick-skill="${id}"]').focus({preventScroll:true})`);
  const reduce = async value => {
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: value ? "reduce" : "no-preference" }] });
    await wait(`document.documentElement.dataset.motion === '${value ? "reduce" : "full"}'`);
  };
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "performance.setResourceTimingBufferSize(12000)" });
  await send("Page.navigate", { url: base + "?mode=heart&debug=1&seed=505&wpm=35&q=medium" });
  await wait("window.__ic?.ready && !document.querySelector('.ic-boot')");
  await key(send, "Shift");
  await wait("!__ic.state().paused && __ic.state().phase==='prep'");
  await sleep(450);
  await assert(`!${requests}.some(p=>p.includes('/stills/')||p.includes('/previews/'))`);
  const rows = await ev(`(async()=>{
    const {visibleSkills}=await import('/src/content/data/skill-registry.ts');
    const {previewStill,previewFilm}=await import('/src/ui/skill-book.ts');
    return visibleSkills().map(({id})=>[id,previewStill(id),previewFilm(id)]);
  })()`);
  const clips = rows.filter(([id]) => id !== "thien-ha-kiem-vu" && id !== "hoa-tu-quyet");
  if (clips.some(([, image, film]) => !image || !film) || new Set(clips.map(r => r[2])).size !== clips.length)
    throw Error("Missing or duplicate film");
  console.log("Before opening: 0 requests.", rows.length, "visible,", clips.length, "filmed");
  await reduce(true);
  await ev("document.querySelector('.ic-change-skill').click()");
  await wait("document.activeElement.matches('[data-pick-slot]')");
  for (const [id, image] of clips) {
    await select(id);
    await wait(`!${video} && !${still}.hidden && ${still}.naturalWidth>0 && ${still}.src.endsWith('${image}')`);
  }
  await select("hoa-tu-quyet");
  await wait(`!${video} && ${still}.hidden`);
  await select("thien-ha-kiem-vu");
  await reduce(false);
  await sleep(250);
  await assert(`!${video} && !${movies}.length`);
  console.log("Reduced motion: stills only. Galaxy Rain and Flame Decree: icons only.");
  const allowed = new Set();
  for (const [id, , film] of clips) {
    allowed.add(film);
    await select(id);
    await wait(`(()=>{const v=${video};return v && !v.hidden && !v.paused && v.src.endsWith('${film}') &&
      v.muted && v.loop && v.playsInline && v.currentTime>0.1 && v.videoWidth===480 && v.videoHeight===270})()`);
    const seen = await ev(movies);
    if (seen.some(path => !allowed.has(path))) throw Error("Early fetch: " + seen);
    console.log(id, new Set(seen).size);
  }
  await wait(`new Set(${movies}).size===${clips.length}`);
  await ev(`window.lastPreview=${video}; lastPreview.currentTime=4.85`);
  await wait("!lastPreview.seeking && lastPreview.currentTime<1 && !lastPreview.paused");
  await key(send, "Escape");
  await sleep(350);
  await assert(`!${video} && lastPreview.paused && !lastPreview.isConnected && !lastPreview.hasAttribute('src')`);
  console.log("Loop and close OK");
}
