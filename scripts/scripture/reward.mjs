/** The reward loop with real keys: flow, golden word, Surge, chest, goal, next page; then reduced motion. */
import { hands, OUT } from "./hands.mjs";

const state = "(() => { const d = document.querySelector('.sa').dataset; return { tier: d.tier, surge: d.surge, golden: document.querySelectorAll('.sa-golden').length, goal: document.querySelector('.sa-write .sa-goal').textContent, ink: +document.querySelector('.sa-ink strong').textContent, goals: [...document.querySelectorAll('.sa-goal')].filter((g) => g.offsetParent !== null).length }; })()";

export default async function (page) {
  const hand = hands(page);
  const out = {};
  const check = (name, ok, detail) => { out[name] = (ok ? "ok" : "FAIL") + (detail === undefined ? "" : " " + JSON.stringify(detail)); };
  const options = { mode: "words", words: 100, wordLevel: 2, textSize: 100, motion: "full" };
  await hand.open({ options: { ...options, showInk: true, showGoal: true }, lifetime: 450 });

  const words = (await hand.text()).split(" ");
  let golden = false; let surge = false; let last = 0; let tier = 0; let fell = null;
  for (let i = 0; i < words.length; i += 1) {
    if (i === 40) { // One wrong word costs one tier only.
      const before = +(await page.eval(state)).tier;
      await hand.type("x ", 130);
      fell = [before, +(await page.eval(state)).tier];
      continue;
    }
    await hand.type(words[i] + (i < words.length - 1 ? " " : ""), 130);
    if (i === words.length - 1) break;
    const s = await page.eval(state);
    if (s.ink < last || s.goals !== 1) check("ink never falls, one goal at " + i, false, s);
    last = s.ink; tier = Math.max(tier, +s.tier);
    if (s.golden && !golden) { golden = true; await page.shot(OUT + "/golden.png"); }
    if (s.surge === "on" && !surge) { surge = true; await page.sleep(300); await page.shot(OUT + "/surge.png"); }
  }
  check("golden word and Surge appear", golden && surge);
  check("flow climbs, a wrong word costs one tier", tier >= 3 && fell[0] - fell[1] === 1, { tier, fell });
  await page.sleep(900);
  const end = "(() => ({ cards: document.querySelectorAll('.sa-card').length, opened: document.querySelector('.sa-opened')?.textContent, ink: document.querySelector('.sa-inkline').textContent, goal: document.querySelector('.sa-end .sa-goal').textContent, main: document.querySelector('.sa-end .sa-main').textContent, fits: document.querySelector('.sa-actions').getBoundingClientRect().bottom < innerHeight, taken: document.querySelector('.sa-taken')?.textContent }))()";
  await page.shot(OUT + "/chest.png");
  const first = await page.eval(end);
  check("chest of three, page opened, next goal", first.cards === 3 && first.fits && /Jade Page opened/.test(first.opened), first);
  await hand.press("ArrowRight");
  await hand.press("2");
  const second = await page.eval(end);
  check("2 takes the second thing", second.cards === 0 && Boolean(second.taken), second.taken);
  await page.shot(OUT + "/taken.png");
  await hand.press("Enter");
  await page.sleep(200);
  check("Enter goes on", (await hand.view()) === "write");
  const saved = await page.eval("JSON.parse(localStorage.getItem('immortality-cultivation:scripture:v1'))");
  check("saved", saved.pending === null && saved.runs.length === 1 && saved.more.count === 1 && saved.lifetime > 540, { lifetime: saved.lifetime, owned: saved.owned.length });

  // Careless: no reward, and a reason.
  await hand.open({ options: { ...options, words: 10, motion: "reduce" } });
  const few = (await hand.text()).split(" ");
  await hand.type(few.map((w) => "zzz" + w.slice(3)).join(" ") + " ", 200);
  await page.sleep(200);
  await page.shot(OUT + "/no-chest.png");
  check("careless page pays nothing and says why", await page.eval("document.querySelectorAll('.sa-card').length === 0 && /^0 ink/.test(document.querySelector('.sa-inkline').textContent)"));
  check("reduced motion: no streaks", await page.eval("document.querySelector('.sa').dataset.motion === 'reduce' && document.getAnimations().length === 0"));
  return out;
}
