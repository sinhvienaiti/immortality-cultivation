/** node src/kit/tools/cdp-run.mjs scripts/scripture/companion.mjs */
import { checks, hands, OUT, URL_ } from "./hands.mjs";

const capture = (page, name) => process.env.NO_SHOTS ? undefined : page.shot(name);
const text = "hear there simple chance result write low today give answer here water get send decide big night son enough explain leave side field perfect please death health price experience";
const visible = "!!window.companionMask()";
const absent = "!document.querySelector('.sa-companion')";

// Installed before the game loads, only in this Chrome scenario.
function prepare(save, pose) {
  const key = "immortality-cultivation:scripture:v1";
  localStorage.removeItem(key + ":bak");
  localStorage.setItem(key, JSON.stringify(save));
  const get = HTMLCanvasElement.prototype.getContext;
  window.paints = 0;
  HTMLCanvasElement.prototype.getContext = function (type, options) {
    if (!this.matches(".sa-companion") || !type.startsWith("webgl")) return get.call(this, type, options);
    const gl = get.call(this, type, { ...options, preserveDrawingBuffer: true });
    if (gl && !gl.observed) {
      gl.observed = true;
      const draw = gl.drawElements.bind(gl);
      gl.drawElements = (...args) => { window.effectsDrawn = true; return draw(...args); };
    }
    if (gl && save.options.motion === "reduce" && !gl.counting) {
      gl.counting = true;
      const clear = gl.clear.bind(gl);
      gl.clear = bits => { window.paints++; clear(bits); };
    }
    return gl;
  };

  // Sample only ink inside the room, excluding the clipped headroom.
  window.companionMask = () => {
    const canvas = document.querySelector(".sa-companion:not([hidden])");
    if (!canvas?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
    const r = canvas.getBoundingClientRect();
    const room = canvas.parentElement.getBoundingClientRect();
    if (r.width <= 100 || r.height <= 100 || !canvas.width || !canvas.height) return null;
    const copy = document.createElement("canvas");
    copy.width = 160;
    copy.height = 68;
    const ctx = copy.getContext("2d");
    ctx.drawImage(canvas, 0, 0, copy.width, copy.height);
    const data = ctx.getImageData(0, 0, copy.width, copy.height).data;
    let mask = "";
    for (let y = 0; y < copy.height; y++) {
      const top = r.top + (y + .5) * r.height / copy.height;
      if (top < room.top || top > room.bottom) continue;
      for (let x = 0; x < copy.width; x++) {
        mask += data[4 * (y * copy.width + x) + 3] > 0 ? "1" : "0";
      }
    }
    return mask.includes("1") ? mask : null;
  };

  // Compare the same instant of three first strokes, independent of screenshot latency.
  if (pose) {
    // Poses are compared by outline, so leave the opaque forest out.
    const load = window.fetch.bind(window);
    window.fetch = (url, ...args) => String(url).endsWith("/swordsman/world.json")
      ? Promise.resolve(new Response(null, { status: 404 })) : load(url, ...args);
    // page.ts draws the run seed once. Leave all other randomness untouched.
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = array => {
      if (!(array instanceof Uint32Array) || array.length !== 1) return random(array);
      delete crypto.getRandomValues;
      array[0] = 1904;
      return array;
    };
    const raf = requestAnimationFrame.bind(window);
    let pressed = Infinity;
    addEventListener("keydown", event => { pressed = event.timeStamp; }, { once: true });
    window.requestAnimationFrame = fn => raf(now => {
      const elapsed = Math.min(200, Math.max(0, now - pressed));
      fn(pressed === Infinity ? now : pressed + elapsed);
      window.poseReady = elapsed === 200;
    });
    window.resumePose = () => { window.requestAnimationFrame = raf; };
  }
}

async function waitFor(page, test) {
  // A cold Vite import through the WSL mount may take several seconds.
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (await page.eval(test) === true) return true;
    await page.sleep(25);
  }
  return false;
}

async function open(page, options, pose = false) {
  const save = { v: 1, text, options: { mode: "custom", theme: "day", backdrop: "clear", swordsman: true, motion: "system", sound: "off", ...options } };
  const { identifier } = await page.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `(${prepare})(${JSON.stringify(save)}, ${pose})`,
  });
  await page.goto(URL_);
  await page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  if (!await waitFor(page, "!!document.querySelector('.sa-spoken')?.textContent"))
    throw Error("Typing page did not load " + JSON.stringify([await page.eval("document.title"), page.exceptions, page.logs.slice(-3)]));
  await page.eval("document.fonts.ready.then(() => true)");
}

async function toggle(hand, page, name = "Swordsman") {
  await hand.press("Escape");
  await page.eval(`(() => {
    const box = [...document.querySelectorAll('.sa-pane fieldset')].find(f => f.querySelector('legend').textContent === ${JSON.stringify(name)});
    // Off and On are two buttons; the aids under Help are one each.
    (box?.querySelector('input:not(:checked)') ?? [...document.querySelectorAll('.sa-pane label')].find(l => l.textContent === ${JSON.stringify(name)}).querySelector('input')).click();
    [...document.querySelectorAll('dialog[open] .sa-actions button')].find(b => b.textContent === "Back").click();
  })()`);
}

// The canvas has transparent headroom. Only the part inside the clip can cover text.
async function watchLayout() {
  // Let the stage entrance finish without waiting for animations on its children.
  const stage = document.querySelector(".sa-stage");
  const entrance = document.getAnimations().filter(a => a.effect?.target === stage);
  await Promise.allSettled(entrance.map(a => a.finished));

  const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
  const positions = () => [".sa-lines", ".sa-meaning", ".sa-word"].flatMap(selector => {
    const r = rect(selector);
    return [r.left, r.top, r.width, r.height];
  });
  const initial = positions();
  const result = { shift: 0, safe: true, frames: 0 };
  function sample() {
    const current = positions();
    result.shift = Math.max(result.shift, ...initial.map((v, i) => Math.abs(v - current[i])));
    const canvas = document.querySelector(".sa-companion:not([hidden])");
    if (canvas) {
      const room = rect(".sa-room");
      const art = canvas.getBoundingClientRect();
      const clip = getComputedStyle(canvas.parentElement).overflowY;
      const top = ["clip", "hidden"].includes(clip) ? Math.max(art.top, room.top) : art.top;
      result.frames++;
      // The forest fills the page behind everything; the small figure stays in its room.
      result.forest = canvas.matches(".sa-panorama");
      const line = rect(".sa-lines");
      if (result.forest) result.safe &&= canvas.parentElement.firstElementChild === canvas && art.width >= innerWidth
        && art.height >= innerHeight && getComputedStyle(canvas).pointerEvents === "none"
        && !document.elementsFromPoint(line.left + 40, line.top + 20)[0]?.matches("canvas");
      else result.safe &&= top >= Math.max(rect(".sa-meaning").bottom, rect(".sa-lines").bottom) - 0.1
        && art.width <= room.width + .1 && Math.abs(art.width / art.height - 1600 / 680) < .01
        && art.bottom <= rect(".sa-message").top + 0.1 && art.width > 0 && art.bottom > top
        && Math.abs(art.left + art.width / 2 - innerWidth / 2) < 1 && getComputedStyle(canvas).pointerEvents === "none";
    }
    id = requestAnimationFrame(sample);
  }
  let id = requestAnimationFrame(sample);
  window.stopLayout = () => { cancelAnimationFrame(id); return result; };
}

function watchFrames() {
  const times = [];
  let last;
  let keys = 0;
  const key = () => { keys++; };
  addEventListener("keydown", key);
  function sample(now) {
    if (keys && last !== undefined) times.push(now - last);
    last = now;
    id = requestAnimationFrame(sample);
  }
  let id = requestAnimationFrame(sample);
  window.stopFrames = () => {
    cancelAnimationFrame(id);
    removeEventListener("keydown", key);
    times.sort((a, b) => a - b);
    const ms = (p) => Math.round(times[Math.floor((times.length - 1) * p)] * 10) / 10;
    return { keys, frames: times.length, p50: ms(.5), p95: ms(.95), p99: ms(.99), max: ms(1), over33: times.filter(t => t > 33.4).length };
  };
}

async function stroke(page, hand, key, blind = false) {
  await open(page, { blind }, true);
  if (!await waitFor(page, visible)) return null;
  await hand.press(key);
  if (!await waitFor(page, "window.poseReady")) return null;
  const marked = key === text[0] ? ".sa-ok" : ".sa-no";
  return page.eval(`document.querySelector('.sa').dataset.blind === "${blind ? "on" : "off"}"
    && document.querySelector('.sa-word:first-child ${marked}') && window.companionMask()`);
}

async function reactions(page, hand, check) {
  const hit = await stroke(page, hand, text[0]);
  const miss = await stroke(page, hand, "x");
  await capture(page, `${OUT}/companion-stun.png`);
  check("wrong key stuns", !!hit && !!miss && miss !== hit);
  await page.eval("window.resumePose()");
  // A fallen swordsman stays down until a correct key.
  await hand.press("Backspace");
  await hand.press(text[0]);
  await page.sleep(7000);
  const idle = await page.eval("window.companionMask()");
  await capture(page, `${OUT}/companion-meditation.png`);
  check("meditation after 7s", !!idle && idle !== miss && idle !== hit);

  const blind = await stroke(page, hand, "x", true);
  await capture(page, `${OUT}/companion-blind.png`);
  // Sparks differ from run to run, so compare how much of the picture changed.
  const apart = (a, b) => [...(a ?? "")].reduce((n, c, i) => n + (c !== b?.[i]), 0);
  const near = apart(blind, hit);
  const far = apart(blind, miss);
  check("Blind strikes instead of stunning", !!blind && near * 4 < far, { near, far });

  await open(page, { motion: "reduce" });
  const ready = await waitFor(page, visible);
  const paints = await page.eval("window.paints");
  await hand.press("x");
  await page.sleep(250);
  const still = await page.eval(`document.querySelector('.sa').dataset.motion === "reduce"
    && window.paints === ${paints} && ${visible}`);
  check("reduced motion paints once", ready && paints === 1 && still === true, { paints, after: await page.eval("window.paints") });
  await capture(page, `${OUT}/companion-reduce.png`);
}

export default async function (page) {
  const hand = hands(page);
  const { out, check } = checks();
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  if (process.env.REACTIONS_ONLY) {
    await page.viewport(1440, 900);
    await reactions(page, hand, check);
    return out;
  }
  const sizes = process.env.NARROW ? [[390, 844]] : [[1440, 900], [1280, 720], [1920, 1080], [390, 844]];
  for (const [w, h] of sizes) {
    await page.viewport(w, h);
    for (const theme of ["day", "night"]) {
      const name = `${theme}-${w}x${h}`;
      await open(page, { theme, swordsman: false });
      // Layout needs the same keys, but only the benchmarks need paced typing.
      await hand.type(text.slice(0, 12), 600);
      await page.eval(`(${watchLayout})()`);
      await toggle(hand, page);
      const loaded = await waitFor(page, visible);
      await hand.type(text.slice(12, 30), 450);
      const painted = await page.eval(visible);
      if (process.env.NARROW) await page.sleep(1100);
      await capture(page, `${OUT}/companion-${name}.png`);
      await toggle(hand, page);
      const removed = await waitFor(page, absent);
      await page.eval("new Promise(resolve => requestAnimationFrame(() => resolve(true)))");
      const layout = await page.eval("window.stopLayout()");
      layout.effectsDrawn = !!await page.eval("window.effectsDrawn");
      check(name, loaded && painted === true && removed && layout.frames > 0 && layout.safe && layout.shift < .5, layout);
    }
  }
  if (process.env.NARROW) return out;
  await page.viewport(1440, 900);
  for (const wpm of [80, 130]) {
    for (const enabled of [false, true]) {
      await open(page, { swordsman: enabled });
      const ready = await waitFor(page, enabled ? visible : absent);
      await hand.type(text.slice(0, 8), wpm);
      await page.eval(`(${watchFrames})()`);
      await hand.type(text.slice(8, 68), wpm);
      await page.sleep(50);
      const stats = await page.eval("window.stopFrames()");
      const present = await page.eval(enabled ? visible : absent);
      const clean = await page.eval("document.querySelector('.sa').dataset.motion === 'full' && !document.querySelector('.sa-no,.sa-bad')");
      check(`${wpm} WPM ${enabled ? "on" : "off"} (ms)`, ready && present === true && clean === true && stats.keys === 60 && stats.frames > 0, stats);
    }
  }
  const before = await page.eval("document.querySelector('.sa-track').innerText");
  await hand.press("Tab");
  await hand.press("Escape");
  const settings = await page.eval("document.querySelector('.sa-settings').open");
  await hand.press("Escape");
  await waitFor(page, "!document.querySelector('.sa-settings').open");
  check("Tab and Esc keep the line", settings && before === await page.eval("document.querySelector('.sa-track').innerText"));
  await toggle(hand, page, "Keyboard");
  check("the keyboard stands over the road", await waitFor(page, "!document.querySelector('.sa-keyboard').hidden") && await page.eval(visible));
  await toggle(hand, page, "Keyboard");
  check("companion returns", await waitFor(page, visible));
  await page.viewport(1280, 540);
  check("short screen", await waitFor(page, absent));
  await page.viewport(1440, 900);
  await reactions(page, hand, check);
  const mock = await page.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `const originalFetch = window.fetch.bind(window);
      window.fetch = (url, ...args) => {
        if (!String(url).endsWith("/swordsman/frames.json")) return originalFetch(url, ...args);
        window.atlasMissing = true;
        return Promise.resolve(new Response(null, {status: 404}));
      };`,
  });
  await open(page, {});
  await page.send("Page.removeScriptToEvaluateOnNewDocument", mock);
  const missing = await waitFor(page, "!!window.atlasMissing && " + absent);
  await hand.press(text[0]);
  check("typing survives missing frames.json", missing && await waitFor(page, "!!document.querySelector('.sa-word:first-child .sa-ok')"));
  return out;
}
