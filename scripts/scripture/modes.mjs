/** Stage 5, English pages with real keys: dressed words, shelves, stop, difficulty, Blind, Zen, one row, the keyboard, reading aloud, history, retype, special pages. */
import { checks, hands, LINE, OUT } from "./hands.mjs";

const KEY = "immortality-cultivation:scripture:v1";
const saved = "JSON.parse(localStorage.getItem('" + KEY + "'))";
const note = "document.querySelector('.sa-message').textContent";
const click = (text) => "[...document.querySelectorAll('button')].find((b) => b.offsetParent !== null && b.textContent.startsWith(" + JSON.stringify(text) + ")).click()";
const base = { mode: "words", time: 15, words: 10, wordLevel: 2, passageLevel: 1, textSize: 100, motion: "full" };

export default async function (page) {
  const hand = hands(page);
  const { out, check } = checks();
  const open = (over, save = {}) => hand.open({ options: { ...base, ...over }, ...save });
  const waitFor = async (code) => { for (let i = 0; i < 80; i += 1) { if (await page.eval(code)) return true; await page.sleep(50); } return false; };
  const typed = "[...document.querySelectorAll('.sa-word')].map((w) => w.querySelectorAll('.sa-ok').length)";

  // What the browser is asked to say.
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: "(() => { window.__said = []; const speak = SpeechSynthesis.prototype.speak; SpeechSynthesis.prototype.speak = function (u) { window.__said.push([u.lang, u.text, u.rate]); return speak.call(this, Object.assign(u, { volume: 0 })); }; })()" });

  // Punctuation and numbers; a kind of its own in the history.
  await open({ words: 25, punctuation: true, numbers: true });
  const dressed = await hand.text();
  check("punctuation and numbers", /^["(]?[A-Z0-9]/.test(dressed) && /[.?!]$/.test(dressed) && dressed.split(" ").length === 25, dressed.slice(0, 90));
  await hand.type(dressed, 300);
  await page.sleep(200);
  check("its own kind", (await page.eval(saved)).runs.at(-1)?.kind === "words:25+p+n" && (await hand.view()) === "end");

  // A topic, from the panel.
  await open({});
  await hand.press("Escape");
  check("the library's shelves are offered", await waitFor("!!document.querySelector('dialog input[value=topic]')"));
  await page.eval("document.querySelector('dialog input[value=topic]').click()");
  const topics = await page.eval("[...document.querySelectorAll('dialog select')][0].options.length");
  await page.eval("(() => { const s = document.querySelector('dialog select'); s.value = 'everyday.greetings'; s.dispatchEvent(new Event('change')); })()");
  await page.shot(OUT + "/choose-5.png");
  await hand.press("Enter");
  check("Enter starts a page of the topic", await waitFor("/hello|welcome|please|thank|sorry/.test(document.querySelector('.sa-spoken').textContent)"), { topics, text: await hand.text() });
  for (const source of ["type", "grammar"]) { await open({ source }); check("words by " + source, (await hand.text()).split(" ").length === 10 && !/did not load/.test(await page.eval(note)), (await hand.text()).slice(0, 60)); }

  // Stop at the letter: the wrong key writes nothing and the caret says so.
  await open({ stop: "letter", mode: "custom" }, { text: "calm water here" });
  await hand.type("cx", 200);
  const held = [await page.eval("!!document.querySelector('.sa-held')"), (await page.eval(typed))[0]];
  await hand.type("alm ", 200);
  check("stop at the letter", held[0] && held[1] === 1 && !(await page.eval("!!document.querySelector('.sa-held')")) && (await page.eval(typed))[0] === 4, held);

  // Expert and Master.
  await open({ difficulty: "master", mode: "custom" }, { text: "calm water here" });
  await hand.type("calm wx", 200);
  check("Master ends at the wrong key", (await hand.view()) === "end" && /Master page ends/.test(await page.eval("document.querySelector('.sa-results').textContent")));
  await open({ difficulty: "expert", mode: "custom" }, { text: "calm water here" });
  await hand.type("calm wax ", 200);
  check("Expert ends at the wrong word, no history", (await hand.view()) === "end" && (await page.eval(saved)).runs.length === 0);

  // Blind: a wrong letter looks like a right one until the end.
  await open({ blind: true, mode: "custom" }, { text: "calm water here" });
  await hand.type("cxlm ", 200);
  const [ok, no] = await page.eval("['.sa-ok', '.sa-no'].map((s) => { const c = getComputedStyle(document.querySelector(s)); return c.color + c.textDecorationLine; })");
  check("Blind hides the mistake and the ink", ok === no && (await page.eval("getComputedStyle(document.querySelector('.sa-ink')).visibility")) === "hidden", [ok, no]);

  // Zen.
  await open({ mode: "zen" });
  check("Zen is an empty page", (await hand.text()) === "" && /Enter ends/.test(await page.eval(note)));
  const free = "The rain falls on the roof and I write down whatever comes to mind, slowly, without any page to follow, until the third row is full and the first one leaves the top of the page for good. ";
  await hand.type(free, 400);
  const rows = await page.eval("[...document.querySelectorAll('.sa-free-text div')].map((d) => [d.textContent, d.scrollWidth <= d.clientWidth + 4])");
  check("Zen wraps and keeps three rows", rows.length === 3 && rows.every((row) => row[1]) && free.trim().endsWith(rows.map((row) => row[0]).join(" ").trim()), rows.map((row) => row[0].length));
  await page.shot(OUT + "/zen.png");
  await hand.press("Enter");
  check("Enter ends Zen, no chest", (await hand.view()) === "end" && /Zen fills the ink/.test(await page.eval("document.querySelector('.sa-results').textContent")));
  await page.shot(OUT + "/zen-results.png");

  // One row and the keyboard.
  await open({ rows: 1, keyboard: true, words: 50 });
  const one = await page.eval("(() => { const l = document.querySelector('.sa-lines'); return Math.round(l.clientHeight / parseFloat(getComputedStyle(l).lineHeight)); })()");
  const first = await hand.text();
  const lit = "document.querySelector('.sa-kb-next:not(.sa-kb-wide)')?.textContent";
  const seen = [await page.eval(lit)];
  await hand.type(first.slice(0, 1), 200);
  seen.push(await page.eval(lit));
  check("one row; the keyboard lights the next key", one === 1 && seen[0] === first[0] && seen[1] === first[1], { one, seen, text: first.slice(0, 4) });
  await hand.type(first.slice(1, 90), 400);
  await page.sleep(200);
  check("the one row follows the caret", await page.eval("(() => { const l = document.querySelector('.sa-lines').getBoundingClientRect(), c = document.querySelector('.sa-caret').getBoundingClientRect(); return c.top >= l.top - 2 && c.bottom <= l.bottom + 2; })()"));
  const fits = "(() => { const s = document.querySelector('.sa-write'); return s.scrollHeight <= s.clientHeight; })()";
  await page.shot(OUT + "/one-row.png");
  await open({ keyboard: true, textSize: 150, words: 50 });
  check("150% text, three rows and the keyboard fit", await page.eval(fits));
  await page.shot(OUT + "/keyboard-150.png");

  // Reading aloud.
  await open({ read: "meaning", mode: "custom" }, { text: "window water" });
  await waitFor("!document.querySelector('.sa-meaning').classList.contains('sa-blank')");
  await hand.type("window ", 200);
  await waitFor("window.__said.length > 0");
  const voices = await page.eval("speechSynthesis.getVoices().map((v) => v.lang)");
  const said = await page.eval("window.__said");
  check("the finished word is read", said[0]?.[1] === "window", { said, vietnameseVoice: voices.some((lang) => /^vi/i.test(lang)) });
  await open({ read: "page", mode: "custom", readRate: 1.2 }, { text: "Open the window. Bring some water for the students." });
  await hand.type("O", 200);
  await waitFor("window.__said.length > 0");
  check("the page is read from the first key", /^Open the window/.test((await page.eval("window.__said"))[0]?.[1] ?? ""), await page.eval("window.__said"));

  // A slip, retyped; then history.
  await open({ mode: "custom" }, { text: "calm water here under the quiet old green tree near home" });
  await hand.type("calm watr", 200);
  await hand.press("Backspace");
  await hand.type("er here under the quiet old green tree near home", 200);
  await page.sleep(800);
  await page.eval(click("Retype 1 slip"));
  await page.sleep(300);
  check("Retype brings the slip back twice", (await hand.text()).split(" ").filter((word) => word === "water").length === 2);
  const runs = Array.from({ length: 200 }, (_, i) => ({ id: "r" + i, at: 1798700000000 + i * 3600000, kind: i % 3 === 0 ? "passage" : "time:60+p", wpm: 40 + (i % 17) + i / 10, accuracy: 93 + (i % 7), ink: 300 + i }));
  await open({}, { runs });
  await hand.press("Escape");
  await page.sleep(150);
  await page.eval(click("History"));
  const list = await page.eval("(() => { const d = document.querySelector('.sa-history'); return { open: d.open, rows: d.querySelectorAll('tbody tr').length, kinds: [...d.querySelectorAll('select option')].map((o) => o.textContent), chart: !!d.querySelector('svg') }; })()");
  check("history of one kind, with its chart", list.open && list.rows === 133 && list.chart && list.kinds.includes("Time 60, punctuation"), list);
  await page.shot(OUT + "/history.png");
  await page.eval("(() => { const s = document.querySelector('.sa-history select'); s.value = ''; s.dispatchEvent(new Event('change')); })()");
  check("all 200 pages, no mixed chart", await page.eval("document.querySelectorAll('.sa-history tbody tr').length === 200 && !document.querySelector('.sa-history svg')"));
  await hand.press("Escape");
  await page.sleep(100);
  check("Esc closes History only", await page.eval("!document.querySelector('.sa-history').open && document.querySelector('.sa-settings').open"));

  // Special pages: the fourth page fills gaps, the eighth puts words in order.
  await open({ words: 10 });
  const plain = async (n) => { for (let i = 0; i < n; i += 1) { await hand.type(await hand.text(), 600); await page.sleep(750); if (i < n - 1) { await hand.press("Enter"); await page.sleep(120); } } };
  const special = async () => { await hand.press("Enter"); await waitFor("document.querySelector('.sa').dataset.view === 'write' && /blank/.test(document.querySelector('.sa-spoken').textContent)"); await page.sleep(500); return page.eval("document.querySelector('.sa').dataset.page"); };
  await plain(3);
  check("the button says what comes", /fill the gaps/.test(await page.eval("document.querySelector('.sa-main').textContent")));
  check("fill the gaps", (await special()) === "cloze", await page.eval(note));
  let answers = (await page.eval(LINE)).split(" ");
  const blanks = (await hand.text()).split(" ");
  const gap = blanks.indexOf("blank");
  await hand.type(answers.slice(0, gap).join(" ") + " ", 400);
  const clue = await page.eval("document.querySelector('.sa-meaning').textContent");
  const color = await page.eval("getComputedStyle(document.querySelector('.sa-gap')).color");
  check("the gap shows its meaning, not its letters", clue.startsWith("?") && color === "rgba(0, 0, 0, 0)", clue);
  await page.shot(OUT + "/cloze.png");
  await hand.press("ArrowRight");
  check("→ shows a letter", await page.eval("document.querySelectorAll('.sa-hint').length === 1"));
  // Only the rows near the caret are in the page, so the rest is read as it comes.
  const rest = async () => { for (let guard = 0; guard < 120 && (await hand.view()) === "write"; guard += 1) await hand.type(await page.eval("(() => { const all = [...document.querySelectorAll('.sa-word')]; const c = document.querySelector('.sa-caret').getBoundingClientRect(); const i = all.findIndex((w) => [...w.children].some((l) => !/sa-ok/.test(l.className))); return i < 0 ? '' : [...all[i].children].filter((l) => !/sa-ok/.test(l.className)).map((l) => l.textContent).join('') + ' '; })()"), 700, { until: async () => (await hand.view()) === "end" }); };
  await rest();
  await page.sleep(750);
  check("the special page ends and is kept apart", (await hand.view()) === "end" && (await page.eval(saved)).runs.at(-1)?.kind === "cloze");
  await hand.press("Enter");
  await page.sleep(300);
  await plain(3);
  check("then order the words", (await special()) === "order", await page.eval(note));
  const tiles = await page.eval("[...document.querySelectorAll('.sa-tiles span')].map((t) => t.textContent)");
  await page.shot(OUT + "/order.png");
  const sentence = (await page.eval(LINE)).split(" ").slice(0, tiles.length + 1);
  check("the tiles are the sentence, mixed", [...tiles].sort().join() === sentence.slice(1).sort().join(), tiles);
  await hand.type(sentence[0] + " ", 300);
  await rest();
  check("order page ends", (await hand.view()) === "end" && (await page.eval(saved)).runs.at(-1)?.kind === "order");
  return out;
}
