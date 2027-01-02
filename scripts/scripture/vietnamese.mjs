/**
 * Vietnamese pages. The browser is driven the two ways input methods drive it:
 * composition events (the system's own Telex) and Backspaces with finished
 * letters (UniKey, EVKey). This is a stand-in: it cannot replace a person with a real one.
 */
import { checks, hands, OUT } from "./hands.mjs";

const saved = "JSON.parse(localStorage.getItem('immortality-cultivation:scripture:v1'))";
const base = { mode: "custom", textLanguage: "vi", time: 15, words: 10, wordLevel: 2, passageLevel: 1, textSize: 100, motion: "full" };
const TONE = { "\u0301": "s", "\u0300": "f", "\u0309": "r", "\u0303": "x", "\u0323": "j" };
const SHAPE = { "\u031b": "w", "\u0306": "w" };

/** What is on screen after each Telex key of a word: marks straight after the letter, the tone last. */
function telex(word) {
  const plain = [...word].map((c) => { const n = c.normalize("NFD"); return { base: c === "đ" ? "d" : c === "Đ" ? "D" : n[0], shape: c === "đ" || c === "Đ" ? c : [...n].filter((m) => m === "\u0302" || m in SHAPE).join(""), tone: [...n].find((m) => m in TONE) ?? "" }; });
  const steps = [];
  let now = "";
  for (const { base: letter, shape } of plain) {
    steps.push(now + letter);
    if (shape !== "") steps.push(now + (letter.toLowerCase() === "d" ? shape : (letter + shape).normalize("NFC")));
    now = steps.at(-1);
  }
  if (plain.some((c) => c.tone !== "")) steps.push(word);
  return steps;
}

export default async function (page) {
  const hand = hands(page);
  const { out, check } = checks();
  const field = "document.activeElement?.className";
  const compose = async (text) => {
    await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Process", windowsVirtualKeyCode: 229 });
    await page.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
  };
  const viaIme = async (text) => {
    for (const [i, word] of text.split(" ").entries()) {
      if (i > 0) await hand.press(" ");
      for (const step of telex(word)) await compose(step);
      if ((await hand.view()) === "write") await page.send("Input.insertText", { text: word });
    }
  };
  const viaUnikey = async (text) => {
    for (const [i, word] of text.split(" ").entries()) {
      if (i > 0) await hand.press(" ");
      let now = "";
      for (const step of telex(word)) {
        let same = 0;
        while (same < now.length && now[same] === step[same]) same += 1;
        for (let n = now.length; n > same; n -= 1) await hand.press("Backspace");
        for (const c of step.slice(same)) await hand.press(c);
        now = step;
      }
    }
  };
  const numbers = "[...document.querySelectorAll('.sa-big:not(.sa-big-score) strong')].map((s) => s.textContent)";

  const text = "Đạo hữu hãy giữ tâm thật tĩnh, từng nét bút phải vững vàng như núi.";
  await hand.open({ options: base, text });
  check("the page keeps its accents", (await hand.text()) === text, await page.eval("document.querySelector('.sa-message').textContent"));
  check("the field has the keyboard", (await page.eval(field)) === "sa-ime");
  await compose("D");
  check("a letter waiting for its mark is not wrong", await page.eval("!!document.querySelector('.sa-part') && !document.querySelector('.sa-no')"));
  await page.shot(OUT + "/vietnamese.png");
  await compose("Đ");
  await viaIme(text);
  await page.sleep(200);
  const ime = await page.eval(numbers);
  check("composition: whole page, all right", (await hand.view()) === "end" && ime[1] === "100%", ime);

  await page.sleep(700);
  await hand.press("Enter");
  await page.sleep(200);
  await viaUnikey(text);
  await page.sleep(200);
  const unikey = await page.eval(numbers);
  check("Backspace and letters: whole page, all right", (await hand.view()) === "end" && unikey[1] === "100%", unikey);
  check("kept as its own kind", (await page.eval(saved)).runs.every((run) => run.kind === "custom-vi") && Object.keys((await page.eval(saved)).review).length === 0);

  // Keys the input method never touched, in any order; then an empty character slipped in before a rewrite.
  await hand.open({ options: base, text: "một nhất mục đọc được vậy, người" });
  for (const c of "motoj nhaats mucj docjd duocwjd vayaj, nguoifw") await hand.press(c);
  await page.sleep(200);
  const raw = await page.eval(numbers);
  check("raw Telex, marks in any order: all right", (await hand.view()) === "end" && raw[1] === "100%", raw);
  await hand.open({ options: base, text: "một nhất xa" });
  for (const c of "mot65 nhat16") await hand.press(c);
  await page.shot(OUT + "/vietnamese-raw.png");
  check("raw VNI: the word reads as it should", await page.eval("document.querySelectorAll('.sa-no, .sa-extra:not(:empty)').length === 0 && document.querySelectorAll('.sa-done:not(.sa-bad)').length === 1"));
  await hand.open({ options: base, text: "một xa" });
  for (const c of "mot") await hand.press(c);
  await page.send("Input.insertText", { text: "\u202f" });
  for (let i = 0; i < 3; i += 1) await hand.press("Backspace");
  for (const c of "ột x") await hand.press(c);
  check("an empty character before a rewrite is no space", await page.eval("document.querySelectorAll('.sa-bad').length === 0 && document.querySelectorAll('.sa-done').length === 1"));

  // A mixed page: English words have a meaning, Vietnamese ones do not.
  await hand.open({ options: { ...base, meaning: "always" }, text: "cache rollback so với nhau" });
  await page.sleep(900);
  const row = "document.querySelector('.sa-meaning').classList.contains('sa-blank') ? '' : document.querySelector('.sa-meaning').textContent";
  const first = await page.eval(row);
  for (const c of "cache ") await hand.press(c);
  const second = await page.eval(row);
  await page.shot(OUT + "/vietnamese-meaning.png");
  for (const c of "rollback ") await hand.press(c);
  check("English words of a mixed page show meaning and sound", /cache.+\/.+\//.test(first) && /quay lui.*\/.+\//.test(second) && (await page.eval(row)) === "", [first, second]);

  // A missing tone: wrong at the space, Backspace reopens it.
  await hand.open({ options: base, text: "bạn bè" });
  for (const c of "ban ") await hand.press(c);
  const wrong = await page.eval("document.querySelectorAll('.sa-bad').length");
  await hand.press("Backspace");
  const back = await page.eval("[document.querySelector('.sa-ime').value, document.querySelectorAll('.sa-bad').length]");
  for (let i = 0; i < 2; i += 1) await hand.press("Backspace");
  for (const c of "ạn bè") await hand.press(c);
  check("a missing tone is wrong, Backspace reopens the word", wrong === 1 && back[0] === "ban" && back[1] === 0 && (await hand.view()) === "end", [wrong, back]);

  // Stop at the word.
  await hand.open({ options: { ...base, stop: "word" }, text: "bạn bè" });
  for (const c of "ban ") await hand.press(c);
  const held = await page.eval("[!!document.querySelector('.sa-held'), document.querySelector('.sa-ime').value, document.querySelectorAll('.sa-bad').length]");
  check("stop at the word keeps the field", held[0] && held[1] === "ban" && held[2] === 0, held);

  // Pasting is not typing.
  await hand.open({ options: base, text: "bạn bè" });
  await page.eval("document.querySelector('.sa-ime').dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertFromPaste', cancelable: true, bubbles: true })) ? document.querySelector('.sa-ime').value = 'x' : 0");
  check("paste is refused", (await page.eval("document.querySelector('.sa-ime').value")) === "");

  // Everyday, when this server has the lessons.
  const index = await page.eval("fetch('/typing-texts/everyday/index.json').then((r) => r.json()).then((d) => d.lessons.length).catch(() => 0)");
  if (index === 0) {
    await hand.open({ options: { ...base, mode: "everyday" } });
    check("without lessons it says so and gives words", /not on this server/.test(await page.eval("document.querySelector('.sa-message').textContent")) && (await hand.text()).length > 20);
    out.Everyday = "not checked: no lessons on this server";
    return out;
  }
  const lesson = await page.eval("fetch('/typing-texts/everyday/lessons/000.json').then((r) => r.json())");
  await hand.open({ options: { ...base, mode: "everyday", lesson: 0 } });
  check("Everyday opens lesson 0, part 1", /1 of /.test(await page.eval("document.querySelector('.sa-message').textContent")) && (await hand.text()).slice(0, 40) === lesson.passages[0].slice(0, 40), await page.eval("document.querySelector('.sa-message').textContent"));
  await viaUnikey((await hand.text()).split(" ").slice(0, 30).join(" ") + " ");
  const live = await page.eval("[document.querySelectorAll('.sa-bad').length, document.querySelector('.sa-left').textContent]");
  check("English words inside it are right too", live[0] === 0 && +live[1] === (await hand.text()).split(" ").length - 30, live);
  await page.shot(OUT + "/everyday.png");
  await hand.press("Escape");
  await page.sleep(300);
  const panel = await page.eval("(() => { const d = document.querySelector('.sa-settings'); return { lessons: d.querySelector('select').options.length, part: +d.querySelector('input[type=number]').value, max: +d.querySelector('input[type=number]').max }; })()");
  check("the panel picks lesson and part", panel.lessons === index && panel.part === 1 && panel.max === lesson.passages.length, panel);
  await page.eval("(() => { const n = document.querySelector('.sa-settings input[type=number]'); n.value = '3'; n.dispatchEvent(new Event('change')); })()");
  await hand.press("Enter");
  await page.sleep(300);
  check("part 3 starts", (await hand.text()).slice(0, 30) === lesson.passages[2].slice(0, 30), (await hand.text()).slice(0, 30));
  return out;
}
