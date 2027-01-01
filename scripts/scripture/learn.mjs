/** Stage 4 with real keys: meanings, My text, the review loop, the learning queue, key sounds (when the server names a Typing Feel origin). */
import { hands, OUT } from "./hands.mjs";

const KEY = "immortality-cultivation:scripture:v1";
const meaning = "(() => { const m = document.querySelector('.sa-meaning'); return m.classList.contains('sa-blank') ? '' : m.textContent; })()";
const read = (key) => "JSON.parse(localStorage.getItem('" + key + "'))";

export default async function (page) {
  const hand = hands(page);
  const out = {};
  const check = (name, ok, detail) => { out[name] = (ok ? "ok" : "FAIL") + (detail === undefined ? "" : " " + JSON.stringify(detail)); };
  const waitFor = async (code) => { for (let i = 0; i < 60; i += 1) { if (await page.eval(code)) return true; await page.sleep(50); } return false; };
  const options = { mode: "custom", time: 15, words: 10, wordLevel: 2, passageLevel: 1, textSize: 100, motion: "full" };
  const text = "Good morning teacher, please open the window and bring water for every student.";

  // Every sound the page starts, counted at the browser's own door.
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: "(() => { window.__plays = 0; const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.__plays += 1; return start.apply(this, a); }; })()" });

  // My text, meanings always on.
  await hand.open({ options, text });
  await page.eval("localStorage.removeItem('immortality-cultivation:scripture:learning-queue:v1')");
  check("My text is the page", (await hand.text()) === text);
  check("a meaning shows under the line", await waitFor("!document.querySelector('.sa-meaning').classList.contains('sa-blank')"), await page.eval(meaning));
  const row = await page.eval("(() => { const m = document.querySelector('.sa-meaning').getBoundingClientRect(), l = document.querySelector('.sa-lines').getBoundingClientRect(); return [m.top >= l.bottom, m.height]; })()");
  check("the row is below the line", row[0], row);
  await page.shot(OUT + "/meaning.png");
  const at = "JSON.stringify([...document.querySelectorAll('.sa-word')].map((w) => { const r = w.getBoundingClientRect(); return [r.x, r.y]; }))";
  const places = await page.eval(at);
  await hand.type("Good morning ", 200);
  const teacher = await page.eval(meaning);
  check("the meaning follows the typed word and moves nothing", /^teacher/.test(teacher) && places === (await page.eval(at)), teacher);

  // Pointing at a word.
  const spot = await page.eval("(() => { const r = [...document.querySelectorAll('.sa-word')].find((w) => /^window/.test(w.textContent)).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()");
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: spot[0], y: spot[1] });
  await page.sleep(80);
  const pointed = await page.eval(meaning);
  check("pointing shows that word", /^window/.test(pointed), pointed);

  // A slip on "please", then the end: review list, results, learning queue.
  await hand.type("teacher, pla", 200);
  await hand.press("Backspace");
  await hand.type("ease open the window and bring water for every student.", 200);
  await page.sleep(900);
  await page.shot(OUT + "/learn-results.png");
  const buttons = await page.eval("[...document.querySelectorAll('.sa-actions button')].map((b) => b.textContent).filter((t) => /Review/.test(t))");
  check("the slipped word waits, with an honest bonus", buttons[0] === "Review 1 word · +3% ink", buttons);
  check("its meaning is on the results", /please/.test(await page.eval("document.querySelector('.sa-missed').textContent")), await page.eval("document.querySelector('.sa-missed').textContent"));
  const queue = await page.eval(read("immortality-cultivation:scripture:learning-queue:v1"));
  const ids = queue.map((e) => e.entityId + ":" + e.result);
  check("learning events queued", ids.includes("please:wrong") && ids.includes("window:correct") && queue.every((e) => e.gameId === "immortality-cultivation"), ids);

  // Review now: the word is on the page twice; typed clean it goes away.
  await page.eval("[...document.querySelectorAll('.sa-actions button')].find((b) => /Review/.test(b.textContent)).click()");
  check("Review opens", await waitFor("document.querySelector('.sa').dataset.view === 'write'"));
  await page.sleep(200);
  const review = await hand.text();
  check("the word comes back twice", review.split(" ").filter((w) => w === "please").length === 2 && review.split(" ").length === 20);
  await hand.type(review, 200);
  await page.sleep(900);
  const saved = await page.eval(read(KEY));
  check("typed clean, it waits a day", saved.review.please.step === 1 && saved.review.please.due > Date.now() + 80_000_000 && saved.options.mode === "custom", saved.review);
  check("review bonus is in the ink line", /review/.test(await page.eval("document.querySelector('.sa-inkline').textContent")), await page.eval("document.querySelector('.sa-inkline').textContent"));
  await hand.press("Enter");
  await page.sleep(300);
  check("one more page goes back to the chosen mode", (await hand.text()) === text);

  // Hold mode: nothing until Ctrl is down.
  await hand.open({ options: { ...options, meaning: "hold" }, text: "window water" });
  await page.sleep(700);
  const quiet = await page.eval(meaning);
  await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Control", code: "ControlLeft", windowsVirtualKeyCode: 17, modifiers: 2 });
  const shown = await page.eval(meaning);
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Control", code: "ControlLeft", windowsVirtualKeyCode: 17 });
  check("Hold Ctrl", quiet === "" && /^window/.test(shown) && (await page.eval(meaning)) === "", shown);

  // Review with nothing due says so; an empty text cannot start.
  await hand.open({ options: { ...options, mode: "review" } });
  check("nothing due is said", /Nothing to review/.test(await page.eval("document.querySelector('.sa-message').textContent")));
  await hand.press("Escape");
  await page.sleep(150);
  await page.eval("document.querySelector('dialog input[value=custom]').click()");
  await page.shot(OUT + "/my-text.png");
  await page.eval("[...document.querySelectorAll('dialog button')].find((b) => b.textContent === 'Start').click()");
  check("an empty text does not start", await page.eval("document.querySelector('dialog').open && document.activeElement.tagName === 'TEXTAREA'"));
  await page.send("Input.insertText", { text: "Xin chào đạo hữu" });
  check("accents are mentioned", /accents/.test(await page.eval("document.querySelector('.sa-own .sa-quiet').textContent")));
  await page.eval("document.querySelector('.sa-own textarea').value = ''");
  await hand.press("Escape");
  await page.sleep(300);
  check("left empty, it falls back", (await page.eval(read(KEY))).options.mode === "time" && (await hand.text()).length > 20);

  // Key sounds.
  await hand.press("Escape");
  await page.sleep(150);
  const sets = await page.eval("document.querySelectorAll('dialog select option').length");
  await page.shot(OUT + "/choose-4.png");
  await hand.press("Escape");
  if (sets > 0) {
    await hand.type((await hand.text()).slice(0, 8), 100);
    await page.sleep(1500);
    const before = await page.eval("window.__plays");
    await hand.type((await hand.text()).slice(8, 48), 150);
    check("one sound for each key", (await page.eval("window.__plays")) - before === 40, { sets, plays: (await page.eval("window.__plays")) - before });
    await page.eval("(() => { const s = JSON.parse(localStorage.getItem('" + KEY + "')); s.options.sound = 'off'; localStorage.setItem('" + KEY + "', JSON.stringify(s)); })()");
    await hand.open({ options: { ...options, mode: "words", sound: "off" } });
    await hand.type((await hand.text()).slice(0, 20), 150);
    check("Off is silent", (await page.eval("window.__plays")) === 0);
  } else out["key sounds"] = "not checked: this server names no Typing Feel origin";
  return out;
}
