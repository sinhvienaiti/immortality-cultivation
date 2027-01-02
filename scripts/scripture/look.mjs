/** The list at the foot, the caret's shapes, what a slip looks like, the pace caret, themes that change, the player's own text. */
import { checks, hands, LINE } from "./hands.mjs";

export default async function (page) {
  const hand = hands(page);
  const { out, check } = checks();
  const open = (options, save = {}) => hand.open({ options: { mode: "words", words: 10, wordLevel: 2, textSize: 100, motion: "full", specials: false, swordsman: false, theme: "slate", ...options }, ...save });
  const option = (name) => page.eval("JSON.parse(localStorage.getItem('immortality-cultivation:scripture:v1')).options." + name);
  const style = (selector, name, pseudo = "") => page.eval(`getComputedStyle(document.querySelector(${JSON.stringify(selector)}), ${JSON.stringify(pseudo)}).getPropertyValue(${JSON.stringify(name)})`);
  const foot = (n) => page.eval("document.querySelectorAll('.sa-foot > button')[" + n + "].click()");
  const picker = () => page.eval("document.querySelector('.sa-picker').open");
  const text = { text: "calm water here under the quiet tree" };

  // Themes at the foot: tried on by the arrows, left by Esc, kept by Enter.
  await open({});
  const was = await style(".sa", "background-color");
  await hand.type((await hand.text()).slice(0, 3), 200);
  await foot(1);
  await hand.press("ArrowDown"); await hand.press("ArrowDown");
  check("a theme is tried on", (await picker()) && (await style(".sa", "background-color")) !== was);
  check("the line stays clear beside the list", await page.eval("(() => { const l = document.querySelector('.sa-lines').getBoundingClientRect(), d = document.querySelector('.sa-picker').getBoundingClientRect(); return getComputedStyle(document.querySelector('.sa-lines')).filter === 'none' && d.left - l.left > 300; })()"));
  await hand.press("Escape");
  await page.sleep(150);
  check("Esc brings the old one back", !(await picker()) && (await style(".sa", "background-color")) === was && (await option("theme")) === "slate");
  check("the keys go to the line again", await page.eval("document.activeElement.classList.contains('sa-stage') && document.querySelectorAll('.sa-ok').length === 3"));
  await foot(1);
  for (const key of "sand") await hand.press(key);
  check("the list can be searched", (await page.eval("[...document.querySelectorAll('.sa-pick')].map((n) => n.textContent).join()")) === "Sand Road");
  await hand.press("Enter");
  check("Enter keeps it", (await option("theme")) === "sand" && !(await picker()));
  await foot(2);
  await hand.press("ArrowDown"); await hand.press("Enter");
  check("a font from the foot", (await option("font")) !== "clean" && (await page.eval("document.querySelector('.sa').dataset.font")) === (await option("font")), await option("font"));
  await foot(1);
  for (const key of "my own") await hand.press(key);
  await hand.press("Enter");
  await page.sleep(300);
  check("My own colours leads to where they are picked", await page.eval("document.querySelector('.sa-settings').open && document.querySelector('.sa-tab[aria-current=true]').textContent === 'Theme' && !!document.querySelector('.sa-colors')"));

  // The caret covers the letter it stands on.
  for (const caret of ["block", "frame", "under", "off"]) {
    await open({ mode: "custom", caret }, text);
    await hand.type("ca", 200);
    await page.sleep(200);
    const [w, letter] = await page.eval("[parseFloat(getComputedStyle(document.querySelector('.sa-caret:not(.sa-pace)'), '::before').width), document.querySelectorAll('.sa-now > *')[2].getBoundingClientRect().width]");
    check("caret: " + caret, caret === "off" ? (await style(".sa-caret:not(.sa-pace)", "visibility")) === "hidden" : Math.abs(w - letter) < 1.5, { w, letter });
  }
  // A slip, and nothing in the row moves for it.
  const places = "[...document.querySelectorAll('.sa-row')][0].offsetWidth";
  for (const typos of ["mark", "below", "instead"]) {
    await open({ mode: "custom", typos }, text);
    const before = await page.eval(places);
    await hand.type("cx", 200);
    await page.sleep(200);
    const seen = (await style(".sa-no", "content", "::after")).replaceAll('"', "");
    check("slip: " + typos, (await page.eval(places)) === before && seen === (typos === "mark" ? "none" : "x") && ((await style(".sa-no", "color")) === "rgba(0, 0, 0, 0)") === (typos === "instead"), seen);
  }
  // Swapped colours.
  await open({ mode: "custom" }, text);
  await hand.type("calm ", 200);
  const colours = "[getComputedStyle(document.querySelector('.sa-done .sa-ok')).color, getComputedStyle([...document.querySelectorAll('.sa-word')].at(-1)).color].join('|')";
  const plain = (await page.eval(colours)).split("|");
  await open({ mode: "custom", swap: true }, text);
  await hand.type("calm ", 200);
  const swapped = (await page.eval(colours)).split("|");
  check("swapped colours", plain[0] !== plain[1] && plain[1] === swapped[0], { plain, swapped });

  // The pace caret at a set speed, and at the last page's.
  const run = (id, wpm, days) => ({ id, at: Date.now() - days * 86400000, kind: "words:50", wpm, accuracy: 97, ink: 300 });
  for (const [pace, paceWpm] of [["own", 120], ["own", 30], ["last", 60]]) {
    await open({ words: 50, pace, paceWpm }, { runs: [run("a", 30, 3), run("b", 120, 1)] });
    await hand.type((await hand.text()).slice(0, 12), 72);
    const ran = await page.eval("new DOMMatrix(getComputedStyle(document.querySelector('.sa-pace')).transform).e");
    check("pace: " + pace + " " + paceWpm, paceWpm === 30 ? ran > 20 && ran < 160 : ran > 200, ran);
  }
  // What is left, as a bar.
  await open({ leftStyle: "bar" });
  await hand.type((await hand.text()).split(" ").slice(0, 5).join(" ") + " ", 300);
  await page.sleep(100);
  check("left to go: a bar", await page.eval("(() => { const r = document.querySelector('.sa-rail'); const k = r.firstChild.getBoundingClientRect().width / r.getBoundingClientRect().width; return document.querySelector('.sa-hud > .sa-cell').hidden && k > .4 && k < .6; })()"));
  // A new theme after the page, never under the hands.
  await open({ shuffle: "day" });
  await hand.type(await page.eval(LINE), 300);
  await page.sleep(900);
  check("another theme after the page", (await option("theme")) !== "slate" && (await page.eval("document.querySelector('.sa').dataset.theme")) === "day", await option("theme"));

  // The player's own text.
  await open({ mode: "custom", order: "shuffled" }, { text: Array.from({ length: 30 }, (_, i) => "word" + String.fromCharCode(97 + (i % 26)) + (i > 25 ? "x" : "")).join(" ") });
  const mixed = (await hand.text()).split(" ");
  check("own text: shuffled", mixed.length === 30 && mixed.join() !== [...mixed].sort().join());
  await page.eval("[...document.querySelectorAll('.sa-chip')].find((n) => n.textContent === 'Change text').click()");
  await page.sleep(300);
  await page.eval("(() => { const t = new DataTransfer(); t.items.add(new File(['One small \u0111\u1eb9p file.'], 'a.txt')); const f = document.querySelector('.sa-desk input[type=file]'); f.files = t.files; f.dispatchEvent(new Event('change')); })()");
  await page.sleep(300);
  check("own text: from a file", (await page.eval("document.querySelector('.sa-desk textarea').value")).startsWith("One small"));
  await page.eval("[...document.querySelectorAll('.sa-actions button')].find((n) => n.textContent === 'Back').click()");
  await page.sleep(500);
  check("own text: on the page", (await hand.text()).split(" ").sort().join(" ") === "One dep file. small".split(" ").sort().join(" "), await hand.text());
  return out;
}
