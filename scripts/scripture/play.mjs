/** Plays Time, Words and Passage with real keys; checks lost keys, latency, restart time, focus and the size range. */
import { hands, OUT } from "./hands.mjs";

const opt = (over) => ({ options: { mode: "words", time: 15, words: 50, wordLevel: 2, passageLevel: 1, textSize: 100, motion: "full", ...over } });
const numbers = "(() => ({ wpm: +document.querySelectorAll('.sa-big:not(.sa-big-score) strong')[0].textContent, accuracy: document.querySelectorAll('.sa-big:not(.sa-big-score) strong')[1].textContent, small: [...document.querySelectorAll('.sa-small dd')].map((d) => d.textContent) }))()";

export default async function (page) {
  const hand = hands(page);
  const out = {};
  const check = (name, ok, detail) => { out[name] = ok ? "ok" : "FAIL"; if (detail !== undefined) out[name] += " " + JSON.stringify(detail); };

  // Words 50 at 150 WPM: nothing lost, key to frame.
  await hand.open(opt());
  await page.shot(OUT + "/line.png");
  await page.eval(`(() => { const s = window.__lat = { handler: [], frame: [], slow: 0 };
    addEventListener("keydown", (e) => { const t = e.timeStamp; requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => s.frame.push(performance.now() - t); c.port2.postMessage(0); }); }, true);
    addEventListener("keydown", (e) => s.handler.push(performance.now() - e.timeStamp));
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === "keydown" && e.duration > 16) s.slow += 1; }).observe({ type: "event", durationThreshold: 16 }); })()`);
  await hand.type(await hand.text(), 150);
  await page.sleep(300);
  const fast = await page.eval(numbers);
  check("150 WPM, no key lost", fast.accuracy === "100%" && fast.small[2] === "50", fast);
  const lat = await page.eval("(() => { const q = (a, p) => +[...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)].toFixed(1); const s = window.__lat; return { keys: s.handler.length, painted50: q(s.handler, .5), painted99: q(s.handler, .99), frame50: q(s.frame, .5), frame95: q(s.frame, .95), frame99: q(s.frame, .99), eventTimingOver16: s.slow }; })()");
  check("key to DOM p99 and to frame p95 under 16 ms", lat.painted99 < 16 && lat.frame95 < 17, lat);
  await page.shot(OUT + "/results.png");

  // Keys after the bell press nothing; then Enter starts again.
  await hand.press("Enter");
  check("guard after the end", (await hand.view()) === "end");
  await page.sleep(800);
  await hand.press("Enter");
  check("Enter: one more page", (await hand.view()) === "write");

  // Tab, Enter: fresh run, timed inside the page.
  await hand.type((await hand.text()).slice(0, 12), 200);
  const before = await hand.text();
  await hand.press("Tab");
  await page.sleep(60);
  await page.shot(OUT + "/tab.png");
  await page.eval("window.__re = new Promise((r) => addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; const t = e.timeStamp; const was = document.querySelector('.sa-spoken').textContent; const look = () => document.querySelector('.sa-spoken').textContent !== was ? r(performance.now() - t) : requestAnimationFrame(look); look(); }, { capture: true, once: true }))", { await: false });
  await hand.press("Enter");
  const restart = await page.eval("window.__re");
  check("Tab Enter under 100 ms", restart < 100 && before !== (await hand.text()), +restart.toFixed(1));

  // Mistakes: extras, a skipped word, going back, Ctrl+Backspace. Nothing on the row may move.
  const places = "JSON.stringify([...document.querySelectorAll('.sa-word')].map((w) => [w.offsetLeft, w.offsetWidth, w.parentNode.style.transform]))";
  const at = await page.eval(places);
  const words = (await hand.text()).split(" ");
  await hand.type(words[0] + "xyz " + words[1][0] + " " + words[2].slice(0, 1) + "#", 300);
  await page.sleep(100);
  await page.shot(OUT + "/mistakes.png");
  check("letters never move", at === (await page.eval(places)));
  const gap = "(() => { const c = document.querySelector('.sa-caret').getBoundingClientRect(); const word = [...document.querySelectorAll('.sa-word')][2]; const w = word.children[1].getBoundingClientRect(); return [c.left + 1 - w.right, c.top - w.top].map(Math.round); })()";
  const off = await page.eval(gap);
  check("caret stands before the next letter", Math.abs(off[0]) <= 2 && Math.abs(off[1]) < 30, off);
  await hand.press("Backspace", 2);
  await hand.press("Backspace", 2);
  check("Ctrl+Backspace reopens the wrong word", (await page.eval("document.querySelectorAll('.sa-bad').length")) === 1);

  // Away: the clock stands still.
  await hand.press("Escape");
  await page.sleep(200);
  check("Esc opens the choice panel", await page.eval("document.querySelector('dialog').open"));
  await page.shot(OUT + "/choose.png");
  await hand.press("Escape");
  await page.sleep(100);
  check("Esc again goes back to the line", await page.eval("!document.querySelector('dialog').open && document.activeElement.className === 'sa-stage'"));

  // Time 15 s, rows scrolling.
  await hand.open(opt({ mode: "time" }));
  await hand.type(await hand.text(), 110, { jitter: 0.3, until: async () => (await hand.view()) === "end" });
  const timed = await page.eval(numbers);
  check("Time 15", timed.accuracy === "100%" && timed.wpm > 90, timed);

  // Passage: starts, scrolls, and Tab Enter keeps the same text.
  await hand.open(opt({ mode: "passage" }));
  const passage = await hand.text();
  await hand.type(passage.slice(0, 160), 260);
  await page.shot(OUT + "/passage.png");
  check("Passage loads from the library", passage.split(" ").length > 200);
  const row = await page.eval("document.querySelector('.sa-track').style.transform");
  check("rows scroll", row !== "translate3d(0px, 0px, 0px)", row);
  await hand.press("Tab"); await hand.press("Enter");
  check("Tab Enter keeps the passage", passage === (await hand.text()));

  // Sizes.
  for (const [w, h, size] of [[1280, 720, 150], [2560, 1440, 100]]) {
    await page.viewport(w, h);
    await hand.open(opt({ mode: "passage", textSize: size }));
    await hand.type((await hand.text()).slice(0, 90), 300);
    const fit = await page.eval("(() => { const l = document.querySelector('.sa-lines').getBoundingClientRect(); const r = [...document.querySelectorAll('.sa-row')]; return { over: r.some((x) => x.offsetWidth > l.width), chars: Math.max(...r.map((x) => x.textContent.trim().length)), page: document.documentElement.scrollWidth <= innerWidth && document.querySelector('.sa-foot').getBoundingClientRect().bottom <= innerHeight }; })()");
    check(w + "x" + h + " at " + size + "%", !fit.over && fit.chars <= 62 && fit.page, fit);
    await page.shot(OUT + "/size-" + w + ".png");
  }
  return out;
}
