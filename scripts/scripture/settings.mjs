/** Every setting added in stage 5 with real keys: practice, mistakes, pace, live numbers, look, effects, Caps Lock, the quick bar. */
import { checks, hands, LINE, OUT } from "./hands.mjs";

export default async function (page) {
  const hand = hands(page);
  const { out, check } = checks();
  const waitFor = async (code) => { for (let i = 0; i < 60; i += 1) { if (await page.eval(code)) return true; await page.sleep(50); } return false; };
  const open = (options, save = {}) => hand.open({ options: { mode: "words", words: 10, wordLevel: 2, textSize: 100, motion: "full", specials: false, chase: false, ...options }, ...save });
  const click = (text, where = "button") => page.eval(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(where)})].find((n) => n.textContent === ${JSON.stringify(text)}); b.click(); })()`);
  const style = (selector, name) => page.eval(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).getPropertyValue(${JSON.stringify(name)})`);
  const option = (name) => page.eval("JSON.parse(localStorage.getItem('immortality-cultivation:scripture:v1')).options." + name);
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__said = []; if (window.speechSynthesis) speechSynthesis.speak = (u) => { window.__said.push(u.text); setTimeout(() => u.onend?.(new Event('end')), 30); };" });

  // The quick bar: one click, a new page, the keys still work.
  await open({});
  await click("25", ".sa-chip");
  check("quick bar: size", (await hand.text()).split(" ").length === 25 && (await option("words")) === 25);
  await click("Punctuation", ".sa-chip");
  check("quick bar: punctuation", /[.,?!]/.test(await hand.text()) && (await option("punctuation")) === true);
  const first = await hand.text();
  await hand.type(first.slice(0, 5), 200);
  check("quick bar: keys go to the line", (await page.eval("document.querySelectorAll('.sa-ok').length")) > 0);
  await page.sleep(500);
  const faded = await style(".sa-top", "opacity");
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 300, y: 300 });
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 340, y: 320 });
  await page.sleep(500);
  check("the bar steps back while typing and comes with the mouse", faded === "0" && (await style(".sa-top", "opacity")) === "1", faded);
  await click("My text", ".sa-chip");
  check("quick bar: My text without a text asks for it", await page.eval("document.querySelector('dialog').open && !!document.querySelector('.sa-own textarea')"));

  // Recall and Listen.
  await open({ practice: "recall" });
  await waitFor("/^\\?/.test(document.querySelector('.sa-meaning').textContent)");
  check("Recall hides the word and shows its meaning", /blank/.test(await hand.text()) && (await style(".sa-gap", "color")) === "rgba(0, 0, 0, 0)", await page.eval("document.querySelector('.sa-meaning').textContent"));
  await page.shot(OUT + "/recall.png");
  await hand.type(await page.eval(LINE), 300);
  await page.sleep(800);
  check("Recall ends and is kept apart", (await hand.view()) === "end" && (await page.eval("JSON.parse(localStorage.getItem('immortality-cultivation:scripture:v1')).runs.at(-1).kind")) === "recall");
  await open({ practice: "listen" });
  await waitFor("window.__said.length > 0");
  const words = (await page.eval(LINE)).split(" ");
  check("Listen says the word and hides its meaning", (await page.eval("window.__said[0]")) === words[0] && !(await page.eval("document.querySelector('.sa-meaning').textContent.startsWith('?') && !document.querySelector('.sa-meaning').classList.contains('sa-blank')")));
  await hand.press("ArrowLeft");
  await page.sleep(150);
  check("← says it again", (await page.eval("window.__said.length")) === 2);
  await hand.type(words[0] + " ", 300);
  await page.sleep(200);
  check("the written word shows its meaning", await page.eval("!document.querySelector('.sa-meaning').classList.contains('sa-blank')"), await page.eval("document.querySelector('.sa-meaning').textContent"));
  check("then the next word", (await page.eval("window.__said.at(-1)")) === words[1]);
  for (const practice of ["cloze", "order"]) { await open({ mode: "passage", practice }); check("Passage as " + practice, (await page.eval("document.querySelector('.sa').dataset.page")) === practice); }

  // Mistakes: what is shown and what settles the ink.
  const big = "[...document.querySelectorAll('.sa-big:not(.sa-big-score)')][1].textContent";
  for (const [mistakes, shown] of [["all", /^Accuracy9\d(\.\d)?%1 word slipped$/], ["forgive", /^Accuracy100%1 word slipped · 9\d(\.\d)?% for the ink$/]]) {
    await open({ mode: "custom", mistakes }, { text: "calm water here under the quiet tree" });
    await hand.type("cx", 200);
    await hand.press("Backspace");
    await hand.type("alm water here under the quiet tree", 300);
    await page.sleep(300);
    check("mistakes: " + mistakes, shown.test(await page.eval(big)), await page.eval(big));
  }
  await open({ mode: "custom", stop: "letter", fix: "back" }, { text: "calm water" });
  await hand.type("cxa", 200);
  check("Backspace first: the wrong letter stays", await page.eval("document.querySelectorAll('.sa-no').length === 1 && document.querySelectorAll('.sa-ok').length === 1"));
  await hand.press("Backspace");
  await hand.type("a", 200);
  check("then the line goes on", await page.eval("document.querySelectorAll('.sa-ok').length === 2 && document.querySelectorAll('.sa-no').length === 0"));

  // Pace, live numbers, Caps Lock.
  const runs = Array.from({ length: 5 }, (_, i) => ({ id: "r" + i, at: Date.now() - (i + 1) * 86400000, kind: "words:50", wpm: 60, accuracy: 97, ink: 300 }));
  await open({ words: 50, pace: "usual", liveSpeed: true, liveAccuracy: true }, { runs });
  const pace = "(() => { const g = document.querySelector('.sa-pace'); return g.hidden ? null : new DOMMatrix(getComputedStyle(g).transform).e; })()";
  const still = await page.eval(pace);
  const t0 = Date.now();
  await hand.type((await hand.text()).slice(0, 12), 60);
  const ran = await page.eval(pace);
  check("pace caret waits, then runs at the usual speed", still === null && ran > 60, { px: ran, ms: Date.now() - t0 });
  const live = await page.eval("[...document.querySelectorAll('.sa-live strong')].map((n) => n.textContent)");
  check("live speed and accuracy", +live[0] >= 30 && +live[0] < 110 && live[1] === "100%", live);
  await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16 });
  check("no Caps Lock notice without Caps Lock", await page.eval("document.querySelector('.sa-caps').hidden"));
  await page.eval("document.querySelector('.sa-stage').dispatchEvent(new KeyboardEvent('keydown', { key: 'A', bubbles: true, modifierCapsLock: true }))");
  check("Caps Lock is said", !(await page.eval("document.querySelector('.sa-caps').hidden")));

  // Look: every name leads to its part, a change shows at once, the page never cuts a row.
  await open({ swordsman: false }); // The road is always at night, whatever the page is.
  await hand.press("Escape");
  await page.sleep(300);
  for (const tab of ["Page", "Rules", "Chase", "Learning", "Sound", "Theme", "Text", "Screen", "Backup"]) {
    await click(tab, ".sa-tab");
    const fit = await page.eval(`(() => {
      const d = document.querySelector('.sa-settings'), p = document.querySelector('.sa-pane[data-tab=${tab}]'), head = document.querySelector('.sa-head').getBoundingClientRect().bottom, top = p.querySelector('h3').getBoundingClientRect().top;
      return [document.querySelector('.sa-tab[aria-current=true]').textContent === '${tab}', top >= head && top < innerHeight, d.scrollWidth <= d.clientWidth && p.scrollWidth <= p.clientWidth];
    })()`);
    check("part " + tab, fit.every(Boolean), fit);
  }
  await click("Theme", ".sa-tab");
  // Every theme: the page, the words and the card that stays chosen.
  const ids = await page.eval("[...document.querySelectorAll('.sa-themes input')].map((n) => n.value)");
  check("themes", ids.length === 44, ids.length);
  const grounds = new Set();
  for (const id of ids.filter((n) => n !== "system")) {
    await page.eval("document.querySelector('.sa-themes input[value=" + id + "]').click()");
    await page.sleep(30);
    const ground = await style(".sa", "background-color");
    grounds.add(ground);
    check("theme " + id, ground === await page.eval("getComputedStyle(document.querySelector('.sa-themes input[value=" + id + "] + .sa-theme')).backgroundColor") && await page.eval("document.querySelector('.sa-themes input:checked').value") === id);
  }
  check("themes differ", grounds.size === 43, grounds.size);
  check("own colours: a picked one shows at once", await page.eval("(() => { const n = document.querySelector('.sa-colors input'); n.value = '#204060'; n.dispatchEvent(new Event('input', { bubbles: true })); return getComputedStyle(document.querySelector('.sa')).backgroundColor; })()") === "rgb(32, 64, 96)");
  check("own colours: pale words are told", await page.eval("(() => { const n = document.querySelectorAll('.sa-colors input')[2]; n.value = '#305070'; n.dispatchEvent(new Event('input', { bubbles: true })); return document.querySelector('.sa-colors ~ .sa-hintline').textContent; })()") === "Hard to read on this background: words to come.");
  await click("Text", ".sa-tab");
  for (const label of ["Plain", "Book", "Novel", "Wide", "Typewriter", "System", "Clean"]) {
    await click(label, ".sa-pane[data-tab=Text] label");
    await page.sleep(250);
    check("Line font: " + label, await page.eval("(() => { const l = document.querySelector('.sa-lines'); const w = Math.max(...[...document.querySelectorAll('.sa-row')].map((r) => r.offsetWidth)); return w <= l.clientWidth && w > l.clientWidth * .6; })()"), (await style(".sa-lines", "font-family")).slice(0, 20));
  }
  for (const [effect, strength, motion, some] of [["flare", "normal", "full", true], ["flare", "off", "full", false], ["flare", "ultra", "reduce", true]]) {
    await open({ effect, strength, motion });
    await hand.type((await hand.text()).slice(0, 4), 300);
    const ink = await page.eval("(() => { const c = document.querySelector('.sa-fx'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n += 1; return n; })()");
    check("effects: " + strength + ", motion " + motion, some ? ink > 100 : ink === 0, ink);
    // Reduced motion keeps a still flash; nothing else may move.
    if (motion === "reduce") check("reduced motion: nothing moves", (await page.eval("document.querySelector('.sa-write').getAnimations({ subtree: true }).length")) === 0);
  }
  return out;
}
