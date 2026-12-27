import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir, open, realpath, readdir, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";

export const sleep = ms => new Promise(done => setTimeout(done, ms));
export function captureFps(fallback) {
  const fps = Number(process.env.CAPTURE_FPS ?? fallback);
  if (!Number.isInteger(fps) || fps < 1 || fps > 60 || 60 % fps) throw new Error("CAPTURE_FPS must be an integer divisor of 60 (1–60)");
  return fps;
}

/** What `?four=` starts with here: the game's own default (src/content/data/skill-registry.ts). */
export const FOUR = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "van-kiem"];
/**
 * Page code: asks the match in prep for `skill`, and stops the script when the match does not take it. Four-slot
 * matches take `skills` (FOUR, with the skill in ô 4 unless it is there already); talisman ones the older `slot4`.
 */
export const takeSkill = (skill = "frost-lance", guard = "ward") => {
  const skills = FOUR.includes(skill) ? FOUR : FOUR.map((id, i) => i === 2 ? skill : id);
  return `(()=>{const held=()=>__ic.world().seats[0].loadout,four=held().skills!==undefined,want=${JSON.stringify(skills)};
    const sent=__ic.send({type:'loadout',seat:0,guard:${JSON.stringify(guard)},tamPhap:'kiem-tam',...(four?{skills:want}:{slot4:${JSON.stringify(skill)}})});
    if(!sent||(four?held().skills.join()!==want.join():held().slot4!==${JSON.stringify(skill)}))throw Error('loadout refused: '+JSON.stringify([sent,__ic.state().phase,held()]));return true;})()`;
};

// Serialize this function into each page, before the renderer loads.
export function installClock() {
  let now = 0, serial = 0;
  const callbacks = new Map();
  window.__wsRealNow = performance.now.bind(performance);
  Object.defineProperty(performance, "now", { value: () => now });
  window.requestAnimationFrame = cb => { callbacks.set(++serial, cb); return serial; };
  window.cancelAnimationFrame = id => callbacks.delete(id);
  window.__captureClock = { step() {
    if (!callbacks.size) return { now, callbacks: 0 };
    now += 1000 / 60;
    const batch = [...callbacks.values()]; callbacks.clear();
    for (const cb of batch) cb(now);
    return { now, callbacks: batch.length };
  } };
}
export const clockSource = `(${installClock.toString()})();`;

export async function key(send, key) {
  await send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key === " " ? "Space" : key, ...(key.length === 1 ? { text: key } : {}) });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key });
}

export async function waitForItem({ waitFor }, expectedIndex, finalItem) {
  return waitFor(`(() => {
    const state = window.__ic.trialState();
    if (state.typedIndex === ${expectedIndex}) return state;
    const badge = document.querySelector('[data-role="cutin"]');
    return ${finalItem} && !state.open && badge && !badge.hidden;
  })()`, { label: `input to commit item ${expectedIndex} (final=${finalItem})`, maxFrames: 60, timeoutMs: 10000 });
}

// Realm input may become available after the sim exposes its trial sheet.
export async function waitForItemReady({ waitFor }, index) {
  return waitFor(`(() => {
    const trial = window.__ic.trialState(), game = window.__ic.state();
    const realm = document.querySelector('[data-role="realm"]');
    if (!trial.open || trial.typedIndex !== ${index} || !realm || realm.hidden || realm.dataset.submitted !== 'false') return false;
    if (game.paused || game.countdown || game.paceCard || game.menu || game.veil !== 'none' || document.hidden) return false;
    return trial;
  })()`, { label: `realm item ${index + 1} ready for input`, maxFrames: 240, timeoutMs: 20000 });
}

export function trialAnswers(sheet) {
  // The current shared interpreter auto-commits choices only on the full word.
  return sheet.kind === "scripture" ? [sheet.items.map(i => i.answer).join(" ")] : sheet.items.map(i => i.answer);
}

export async function typeTrialItem({ waitFor, typeText }, { answer, index, expectedIndex, finalItem, interval, midway }) {
  await waitForItemReady({ waitFor }, index);
  await typeText(answer, interval, midway);
  return waitForItem({ waitFor }, expectedIndex, finalItem);
}

export async function still({ send, waitFor, out, shot, sheets, frame, write = writeFile }, label) {
  const path = join(out, `proof-${sheets.length + 1}-${label}.jpg`);
  if (label === "scripture-typing") {
    const caret = await waitFor(`(() => {
      const n = document.querySelector('[data-role="realm"] [data-role="caret"]');
      if (!n || n.closest('[data-role="realm"]').hidden) return false;
      const r = n.getBoundingClientRect(), g = n.parentElement.getBoundingClientRect();
      if (!n.complete || !n.naturalWidth || r.width <= 0 || r.height <= 0 || g.width <= 0) return false;
      return { x: r.x, y: r.y, width: r.width, height: r.height, nextGlyphWidth: g.width,
        opacity: Number(getComputedStyle(n).opacity), viewport: { width: innerWidth, height: innerHeight } };
    })()`, { label: "visible decoded scripture caret with nonzero glyph bounds" });
    const x = Math.max(0, Math.floor(caret.x) - 16), y = Math.max(0, Math.floor(caret.y) - 64);
    const clip = { x, y, width: Math.min(1920 - x, Math.ceil(caret.width) + 32), height: Math.min(1080 - y, Math.ceil(caret.height) + 80), scale: 1 };
    const crop = await send("Page.captureScreenshot", { format: "jpeg", quality: 95, captureBeyondViewport: false, clip });
    await write(join(out, "caret-1080p-actual.jpg"), Buffer.from(crop.data, "base64"));
    await write(join(out, "caret-1080p.json"), JSON.stringify({ ...caret, clip, frame }, null, 2) + "\n");
    if (Math.abs(caret.width - caret.nextGlyphWidth) > .1 || caret.height < 10 || caret.opacity < .8) throw new Error(`Caret size/opacity failed: ${JSON.stringify(caret)}`);
  }
  await shot(path); sheets.push({ path, label, frame });
}

export function meanLightness(rgb, mask) {
  const values = mask.map(index => {
    const channels = [rgb[index * 3], rgb[index * 3 + 1], rgb[index * 3 + 2]].map(v => {
      v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    });
    const Y = .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
    return Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : 24389 / 27 * Y;
  });
  if (!values.length || !Number.isFinite(values[0])) throw new Error("Glyph mask has no usable capture pixels");
  return { meanL: values.reduce((sum, v) => sum + v, 0) / values.length, pixels: values.length };
}

// The same deadline covers predicate reads, sleeps and renderer registration.
export async function poll(read, { label, advance, maxFrames = 12, timeoutMs = 2000,
  now = () => performance.now(), pause = sleep } = {}) {
  if (!label || maxFrames < 0 || maxFrames > 240 || timeoutMs <= 0 || timeoutMs > 20000) throw new Error("Invalid bounded poll options");
  const deadline = now() + timeoutMs;
  let frames = 0, last;
  while (true) {
    if (now() > deadline) break;
    try { last = await read(Math.max(1, deadline - now())); }
    catch (error) { throw new Error(`While waiting for ${label}: ${error.message}`, { cause: error }); }
    if (last && now() <= deadline) return last;
    if (now() >= deadline || (advance && frames === maxFrames)) break;
    if (advance) {
      try { await advance(Math.max(1, deadline - now())); frames++; }
      catch (error) { throw new Error(`While waiting for ${label}: ${error.message}`, { cause: error }); }
    }
    if (now() >= deadline) break;
    await pause(Math.min(10, deadline - now()));
  }
  throw new Error(`Timed out waiting for ${label} after ${frames} frames / ${timeoutMs} ms; last=${JSON.stringify(last)}`);
}

export async function stepClock(evaluate, timeoutMs = 2000) {
  return poll(async remaining => {
    const clock = await evaluate("window.__captureClock?.step()", remaining);
    return clock?.callbacks > 0 ? clock : false;
  }, { label: "renderer to register a virtual rAF callback", timeoutMs });
}

export function createStepper({ capture, fps, frameDir, filming, frames, onCount }) {
  let pageFrame = 0, frame = 0;
  return {
    resetPageFrame() { pageFrame = 0; },
    async tick(count = 1, timeoutMs = 2000) {
      for (let n = 0; n < count; n++) {
        const deadline = performance.now() + timeoutMs;
        const clock = await capture.step(timeoutMs);
        pageFrame++;
        if (filming() && pageFrame % (60 / fps) === 0) {
          const stamp = performance.now();
          await capture.shot(join(frameDir(), `${String(frame).padStart(6, "0")}.jpg`), { timeoutMs: Math.max(1, deadline - performance.now()) });
          frames.push({ frame, videoMs: frame * 1000 / fps, pageFrame, pageMs: clock.now, captureWallMs: stamp });
          onCount(++frame);
        }
      }
    },
  };
}

export async function run(command, args, { cwd } = {}) {
  const child = spawn(command, args, { cwd, stdio: ["ignore", "ignore", "pipe"] });
  let error = "";
  child.stderr.on("data", data => { error = (error + data).slice(-5000); });
  const code = await new Promise((done, reject) => { child.once("error", reject); child.once("exit", done); });
  if (code !== 0) throw new Error(`${command} exited ${code}: ${error}`);
}

export async function outputDirectory({ root, preferred, explicit = process.env.OUT_DIR, topic }) {
  async function writable(dir) {
    await mkdir(dir, { recursive: true });
    const probe = await mkdtemp(join(dir, ".write-probe-"));
    try { const file = await open(join(probe, "probe"), "wx"); await file.close(); }
    finally { await rm(probe, { recursive: true, force: true }); }
    return realpath(dir);
  }
  let out;
  try { out = await writable(resolve(explicit ?? preferred)); }
  catch (error) {
    if (explicit || !["EPERM", "EACCES", "EROFS"].includes(error.code)) throw error;
    out = await writable(join(root, "tmp", "capture", topic));
    console.warn(`Review directory is not writable (${error.code}); using game tmp.`);
  }
  console.log(`OUT_DIR=${out}`);
  return out;
}

export async function closeProcess(child, group = false) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const kill = signal => {
    try { if (group) process.kill(-child.pid, signal); else child.kill(signal); }
    catch (error) { if (error.code !== "ESRCH") throw error; }
  };
  const wait = ms => Promise.race([once(child, "exit").catch(() => undefined), sleep(ms)]);
  kill("SIGTERM"); await wait(1500);
  if (child.exitCode === null && child.signalCode === null) { kill("SIGKILL"); await wait(1000); }
  if (child.exitCode === null && child.signalCode === null) throw new Error("Capture child did not stop");
}

export function createCapture({ root, reviewRoot, chrome, headless = true, autoplay = false,
  exceptions = [], networkErrors = [], launch = spawn }) {
  let browser, profile, frameDir, session, serial = 0, buffer = "", ended = false, browserError = "";
  const pending = new Map();
  const settle = message => { for (const done of pending.values()) done({ error: { message } }); pending.clear(); };
  const send = (method, params = {}, useSession = true, timeoutMs = 20000) => new Promise((done, reject) => {
    if (!browser || ended) { reject(new Error(`Chrome unavailable: ${browserError}`)); return; }
    const id = ++serial;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout waiting for ${method}: ${browserError}`)); }, timeoutMs);
    pending.set(id, m => { clearTimeout(timer); m.error ? reject(new Error(`${method}: ${m.error.message}`)) : done(m.result); });
    browser.stdio[3].write(JSON.stringify({ id, method, params, ...(useSession && session ? { sessionId: session } : {}) }) + "\0", error => {
      if (error) { const callback = pending.get(id); pending.delete(id); callback?.({ error }); }
    });
  });
  const evaluate = async (expression, timeoutMs) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true }, true, timeoutMs);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result?.value;
  };
  const waitFor = (expression, options = {}) => poll(remaining => evaluate(expression, remaining), {
    label: expression, ...options,
    ...(options.advance ? { advance: typeof options.advance === "function" ? options.advance : remaining => stepClock(evaluate, remaining) } : {}),
  });
  const shot = async (file, { format = "jpeg", quality = 80, clip, timeoutMs = 20000 } = {}) => {
    const deadline = performance.now() + timeoutMs;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await send("Page.captureScreenshot", { format, ...(format === "jpeg" ? { quality, optimizeForSpeed: true } : {}), captureBeyondViewport: false, ...(clip ? { clip } : {}) }, true, Math.max(1, deadline - performance.now()));
        await writeFile(file, Buffer.from(r.data, "base64")); return;
      } catch (error) { if (attempt === 1 || performance.now() + 100 >= deadline) throw error; await sleep(100); }
    }
  };
  const cleanup = async () => {
    // Profile cleanup must still happen if Chrome.close or frame pruning fails.
    try {
      if (browser && !ended) { try { await send("Browser.close", {}, false, 1500); } catch { /* Close at the OS level below. */ } }
      await closeProcess(browser);
    } finally {
      settle("Browser closed");
      try { if (profile) { await rm(profile, { recursive: true, force: true }); profile = undefined; } }
      finally {
        if (frameDir) {
          const owned = frameDir;
          if (await realpath(owned) !== owned) throw new Error("Raw-frame directory changed identity");
          if (owned.startsWith(resolve(reviewRoot) + sep)) {
            const args = [resolve(root, "../../tools/capture-prune/prune.mjs"), owned, "--min-age-min", "0", "--review-root", reviewRoot];
            await run(process.execPath, args); await run(process.execPath, [...args, "--apply"]);
          } else {
            // Local fallback: dispose only numeric frames in this run's private directory.
            // The repository-wide pruner intentionally refuses game directories.
            const names = await readdir(owned);
            if (names.some(name => !/^\d{6}\.(jpg|png)$/.test(name))) throw new Error(`Unexpected file in raw-frame directory: ${owned}`);
            console.log(`PRUNE preview: ${names.length} owned raw frames in ${owned}`);
            for (const name of names) await rm(join(owned, name));
            console.log(`PRUNE applied: ${names.length} owned raw frames`);
          }
          // Do not recursively remove files the pruner kept.
          for (const name of await readdir(owned)) if (/^\.pruned-.*\.txt$/.test(name)) await rm(join(owned, name));
          await rmdir(owned); frameDir = undefined;
        }
      }
    }
  };
  return {
    send, evaluate, waitFor, shot, step: timeout => stepClock(evaluate, timeout), cleanup,
    get browserError() { return browserError; }, get profile() { return profile; },
    async createFrames(out, prefix) { frameDir = await mkdtemp(join(out, prefix)); frameDir = await realpath(frameDir); return frameDir; },
    async start() {
      profile = await mkdtemp(join(tmpdir(), "capture-619-chrome-"));
      browser = launch(chrome, [ ...(headless ? ["--headless=new"] : []), "--remote-debugging-pipe", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", ...(autoplay ? ["--autoplay-policy=no-user-gesture-required"] : []), "--hide-scrollbars", "--window-size=1920,1080", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
      browser.stderr.on("data", data => { browserError = (browserError + data).slice(-5000); });
      browser.once("error", error => { browserError += error.message; ended = true; settle(`Chrome launch failed: ${browserError}`); });
      browser.once("exit", (code, signal) => { ended = true; browserError += ` exit=${code} signal=${signal}`; settle(`Chrome exited: ${browserError}`); });
      browser.stdio[4].on("data", data => {
        buffer += data.toString(); let at;
        while ((at = buffer.indexOf("\0")) >= 0) {
          const text = buffer.slice(0, at); buffer = buffer.slice(at + 1); if (!text) continue;
          const m = JSON.parse(text);
          if (m.id) { const done = pending.get(m.id); pending.delete(m.id); done?.(m); }
          else if (m.method === "Runtime.exceptionThrown") exceptions.push(m.params.exceptionDetails);
          else if (m.method === "Network.loadingFailed" && !m.params.canceled) networkErrors.push(m.params.errorText);
          else if (m.method === "Network.responseReceived" && m.params.response.status >= 400 && !m.params.response.url.endsWith("/favicon.ico")) networkErrors.push(`${m.params.response.status} ${m.params.response.url}`);
        }
      });
      const target = await send("Target.createTarget", { url: "about:blank" }, false);
      session = (await send("Target.attachToTarget", { targetId: target.targetId, flatten: true }, false)).sessionId;
      await send("Page.enable"); await send("Runtime.enable");
      await send("Emulation.setFocusEmulationEnabled", { enabled: true });
      await send("Network.enable");
      await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    },
    async encode({ out, frameDir: input, fps, name, format = "jpg", crf = 21 }) {
      await run(process.env.FFMPEG ?? "/opt/homebrew/bin/ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", join(input, `%06d.${format}`), "-c:v", "libx264", "-preset", "medium", "-crf", String(crf), "-pix_fmt", "yuv420p", "-r", "60", "-movflags", "+faststart", "-threads", "4", join(out, name)]);
    },
  };
}
