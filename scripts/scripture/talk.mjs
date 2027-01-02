/** What the three say on the road, with real keys: small bubbles under the words, never over each other or the text; quiet when told to be. Coloured words keep their own colours. */
import { checks, hands, OUT } from "./hands.mjs";
export default async function (page) {
  const hand = hands(page); const { out, check } = checks();
  const open = (options) => hand.open({ options: { mode: "time", time: 60, wordLevel: 2, textSize: 100, motion: "full", specials: false, chase: true, talk: "often", place: "pine", ...options } });
  const look = `(() => { const box = (n) => { const r = n.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    const color = (c) => { const n = document.querySelector(".sa-track " + c + " .sa-wait, .sa-track " + c); return n ? getComputedStyle(n).color : null; };
    return { says: [...document.querySelectorAll(".sa-says[data-on]")].map((n) => ({ who: n.dataset.who, text: n.textContent, box: box(n) })), floor: document.querySelector(".sa-stage").getBoundingClientRect().bottom, width: innerWidth,
      golden: color(".sa-golden"), foe: color(".sa-foe"), trap: color(".sa-trap"), view: document.querySelector(".sa").dataset.view }; })()`;
  /** Types for a while with a slip now and then, and looks as often as it can. */
  const watch = async (seconds, wpm, slip) => {
    const end = Date.now() + seconds * 1000; const seen = [];
    const typing = hand.type(await hand.text(), wpm, { slip, jitter: 0.3, until: () => Date.now() > end });
    let shot = 0;
    while (Date.now() < end) {
      const state = await page.eval(look);
      if (state.view !== "write") break;
      seen.push(state);
      if (state.says.length > shot && !process.env.NO_SHOTS) { shot = state.says.length; await page.shot(OUT + "/talk-" + shot + ".png"); }
      await page.sleep(60);
    }
    await typing;
    return seen;
  };
  const clear = (seen) => seen.every(({ says, floor, width }) => says.every(({ box }) => box[1] >= floor - 1 && box[0] >= 0 && box[2] <= width && box[2] - box[0] <= 320)
    && (says.length < 2 || says[0].box[2] <= says[1].box[0] || says[1].box[2] <= says[0].box[0] || says[0].box[3] <= says[1].box[1] || says[1].box[3] <= says[0].box[1]));

  await open({});
  const seen = await watch(24, 58, 0.03);
  const lines = new Map(seen.flatMap(({ says }) => says.map((line) => [line.text, line.who])));
  check("the three talk, no line twice", lines.size >= 4 && new Set(lines.values()).size >= 2, [...lines].map(([text, who]) => who + ": " + text));
  check("bubbles stay small, under the words and apart", clear(seen));
  const colors = ["golden", "foe", "trap"].map((name) => seen.find((state) => state[name])?.[name]).filter(Boolean);
  check("each kind of coloured word has its own colour", colors.length >= 2 && new Set(colors).size === colors.length, colors);

  await open({ role: "bandit" });
  const fled = await watch(11, 50, 0.04);
  check("the bandit's run has its own lines", fled.some(({ says }) => says.length > 0) && clear(fled));

  await open({ talk: "off" });
  const quiet = await watch(8, 60, 0.04);
  check("nobody talks when the chatter is off", quiet.every(({ says }) => says.length === 0));
  return out;
}
