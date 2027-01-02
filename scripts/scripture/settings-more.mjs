/** The settings that came after stage 5: own sizes, letters, Backspace, limits, what is on the page, units, search, backup. */
import { checks, hands, LINE, OUT } from "./hands.mjs";

export default async function (page) {
  const hand = hands(page);
  const { out, check } = checks();
  const open = (options, save = {}) => hand.open({ options: { mode: "words", words: 10, wordLevel: 2, textSize: 100, motion: "full", specials: false, swordsman: false, ...options }, ...save });
  const option = (name) => page.eval("JSON.parse(localStorage.getItem('immortality-cultivation:scripture:v1')).options." + name);
  const click = (text, where = ".sa-pane:not([hidden]) label") => page.eval(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(where)})].find((n) => n.textContent === ${JSON.stringify(text)}); if (!b) throw Error(${JSON.stringify("no " + text)}); b.click(); })()`);
  const style = (selector, name) => page.eval(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).getPropertyValue(${JSON.stringify(name)})`);
  const text = { text: "calm water here under the quiet tree" };

  // A size of one's own, from the panel to the page and the bar.
  await open({});
  await hand.press("Escape");
  await page.sleep(250);
  await click("My own");
  check("own size: a number field comes", (await option("words")) === 75 && await page.eval("!!document.querySelector('.sa-pane:not([hidden]) .sa-level input[max=\"500\"]')"));
  await click("Back", "dialog[open] .sa-actions button");
  await page.sleep(300);
  check("own size: the page and the bar have it", (await hand.text()).split(" ").length === 75 && await page.eval("[...document.querySelectorAll('.sa-chip[aria-pressed=true]')].some((n) => n.textContent === '75')"));

  await open({ letters: "upper" });
  const line = await hand.text();
  check("capitals", line === line.toUpperCase() && /[A-Z]/.test(line));

  // Rules.
  await open({ mode: "custom", strict: true }, text);
  await hand.type("ca ", 200);
  check("a space too early stays on the word", await page.eval("document.querySelector('.sa-now').textContent === 'calm' && !!document.querySelector('.sa-held')"));
  await open({ mode: "custom", erase: "off" }, text);
  await hand.type("cx", 200);
  await hand.press("Backspace");
  check("Backspace off", (await page.eval("document.querySelectorAll('.sa-no').length")) === 1);
  await open({ mode: "custom", stop: "word", erase: "off" }, text);
  await hand.type("cx", 200);
  await hand.press("Backspace");
  check("Backspace works where the page waits for it", (await page.eval("document.querySelectorAll('.sa-no').length")) === 0);
  await open({ mode: "custom", minAccuracy: 100 }, { text: Array(12).fill("calm water").join(" ") });
  await hand.type("cxlm water calm water calm water calm water calm water ", 72);
  await page.sleep(300);
  check("lowest accuracy ends the page and says so", (await hand.view()) === "end" && /below 100% accuracy/.test(await page.eval("document.querySelector('.sa-end').textContent")), await hand.view());

  // One key for a new page; the same page again.
  const onStage = () => page.eval("document.activeElement.classList.contains('sa-stage') && !document.querySelector('dialog').open");
  for (const [quick, key] of [["tab", "Tab"], ["esc", "Escape"], ["enter", "Enter"]]) {
    await open({ quick, specials: false });
    const before = await hand.text();
    await hand.type(before.slice(0, 7), 200);
    await hand.press(key);
    await page.sleep(300);
    const after = await hand.text();
    check("Quick restart, " + quick + ": a new page under the fingers", before !== after && await onStage());
    check("Quick restart, " + quick + ": shown at the foot", await page.eval("/^" + (quick === "esc" ? "Esc" : key) + "\\s*new page/.test(document.querySelector('.sa-keys').innerText.trim())"), await page.eval("document.querySelector('.sa-keys').innerText"));
    if (quick === "enter") continue;
    await hand.type(await page.eval(LINE), 300);
    for (let i = 0; i < 40 && (await hand.view()) !== "end"; i += 1) await page.sleep(50);
    await page.sleep(900);
    await hand.press(key);
    await page.sleep(300);
    check("Quick restart, " + quick + ": also after the result", (await hand.view()) !== "end" && after !== (await hand.text()) && await onStage(), await hand.view());
  }
  await open({ mode: "zen", quick: "enter" });
  await hand.type("calm water here", 300);
  await hand.press("Enter");
  await page.sleep(600);
  check("Quick restart on Enter: a Zen page still ends with it", (await hand.view()) === "end", await hand.view());
  await open({ quick: "esc" });
  await hand.press("Tab");
  await page.sleep(300);
  check("Quick restart on Esc: Tab opens the settings", await page.eval("document.querySelector('dialog').open"));
  await hand.press("Escape");
  await page.sleep(300);
  check("and Esc closes them without a new page", await onStage());
  await open({});
  const same = await page.eval(LINE);
  await hand.type(same, 300);
  await page.sleep(900);
  check("time on the results", await page.eval("[...document.querySelectorAll('.sa-end dt')].some((n) => n.textContent === 'Time' && /^\\d+s$/.test(n.nextSibling.textContent))"));
  await click("Same page again", "button");
  await page.sleep(300);
  check("same page again", same === (await page.eval(LINE)) && (await hand.view()) === "write");

  // What is on the page.
  await open({ showLeft: false, showFlow: false, showScore: false, showInk: false, showGoal: false, hints: false, liveSpeed: true, liveAccuracy: true, unit: "cpm", decimals: true });
  await hand.type((await hand.text()).slice(0, 12), 100);
  await page.sleep(700);
  const cells = await page.eval("[...document.querySelectorAll('.sa-hud > *')].filter((n) => n.offsetWidth > 0).map((n) => n.textContent)");
  check("only the numbers asked for", cells.length === 2 && /^\d+\.\d\dcpm$/.test(cells[0]) && /^100\.00%$/.test(cells[1]), cells);
  check("no key hints", await page.eval("document.querySelector('.sa-keys').offsetWidth === 0"));
  for (const [done, seen] of [["faded", 0.38], ["hidden", 0]]) {
    await open({ mode: "custom", done, highlight: "next" }, text);
    await hand.type("calm wa", 200);
    await page.sleep(300);
    check("written words: " + done, Math.abs(+(await style(".sa-done", "opacity")) - seen) < 0.01);
  }
  const colours = await page.eval("[...document.querySelectorAll('.sa-word')].slice(2, 4).map((n) => getComputedStyle(n).color)");
  check("the next word stands out", colours[0] !== colours[1], colours);
  const wide = {};
  for (const width of ["narrow", "normal", "wide"]) { await open({ words: 50, width }); wide[width] = await page.eval("document.querySelector('.sa-lines').offsetWidth"); }
  check("line width", wide.narrow < wide.normal && wide.normal < wide.wide, wide);

  // The search and the backup.
  await open({});
  await hand.press("Escape");
  await page.sleep(250);
  await page.eval("(() => { const s = document.querySelector('.sa-search'); s.value = 'caret'; s.dispatchEvent(new Event('input')); })()");
  check("search: found on any tab", await page.eval("[...document.querySelectorAll('.sa-pane:not([hidden]) legend')].filter((n) => n.offsetWidth > 0).map((n) => n.textContent).join()") === "Caret,Caret motion,Pace caret", await page.eval("[...document.querySelectorAll('.sa-pane:not([hidden]) legend')].filter((n) => n.offsetWidth > 0).map((n) => n.textContent).join()"));
  await page.shot(OUT + "/search.png");
  await page.eval("(() => { const s = document.querySelector('.sa-search'); s.value = 'zzz'; s.dispatchEvent(new Event('input')); })()");
  check("search: nothing found is said", await page.eval("[...document.querySelectorAll('.sa-panes .sa-quiet')].some((n) => n.offsetWidth > 0 && /No setting/.test(n.textContent))"));
  for (const tab of ["Screen", "Rules", "Chase", "Backup"]) { await click(tab, ".sa-tab"); await page.sleep(250); await page.shot(OUT + "/tab-" + tab.toLowerCase() + ".png"); }
  await page.eval("(() => { document.querySelector('.sa-own textarea').value = JSON.stringify({ scripture: 1, options: { theme: 'pine', unit: 'cpm' } }); })()");
  await click("Use pasted settings", "button");
  check("backup: pasted settings are used", (await option("theme")) === "pine" && (await option("unit")) === "cpm" && (await page.eval("document.querySelector('.sa').dataset.theme")) === "night");
  await click("Reset all settings", "button");
  check("reset asks first", (await option("theme")) === "pine");
  await click("Press again to reset", "button");
  check("reset", (await option("theme")) === "night" && (await option("unit")) === "wpm");

  await hand.open({ options: { mode: "words", words: 10 } });
  const old = await hand.text();
  await hand.press("Escape"); await page.sleep(400);
  await hand.press("Enter"); await page.sleep(600);
  check("Enter in the panel starts a page", (await page.eval("!document.querySelector('dialog[open]')")) && (await hand.text()) !== old);

  await hand.open({ options: { mode: "words", words: 33 } });
  await hand.press("Escape"); await page.sleep(400);
  await page.eval("(() => { const n = document.querySelector('.sa-pane:not([hidden]) input[type=number]'); n.focus(); n.select(); })()");
  await hand.press("4"); await hand.press("1");
  const start = await page.eval("(() => { const b = document.querySelector('.sa-settings .sa-main').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()");
  for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, ...start, button: "left", clickCount: 1 });
  await page.sleep(500);
  check("one click on Start right after a number", (await page.eval("!document.querySelector('dialog[open]')")) && (await hand.text()).split(" ").length === 41, (await hand.text()).split(" ").length);
  return out;
}
