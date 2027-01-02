/** The places of the chase with real keys: the next one after a finished page, the same one after a restart, pine when a pack is gone. */
import { checks, hands, LINE, OUT } from "./hands.mjs";

const ORDER = ["world", "scene-town", "scene-wisteria", "scene-rice", "scene-palace", "scene-city", "scene-ghost"];

export default async function (page) {
  const hand = hands(page);
  const { out, check } = checks();
  // Every pack the page reads and every scenery it builds.
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__packs = []; { const get = window.fetch; window.fetch = (...a) => { const m = /(world|scene-[a-z]+)\\.json/.exec(String(a[0]?.url ?? a[0])); if (m) window.__packs.push(m[1]); return window.__gone && m?.[1].startsWith("scene") ? Promise.resolve(new Response("", { status: 404 })) : get(...a); }; }` });
  const open = (options) => hand.open({ options: { mode: "words", words: 10, wordLevel: 2, textSize: 100, motion: "full", specials: false, chase: false, ...options } });
  const packs = () => page.eval("window.__packs");
  const seen = async () => { for (let i = 0; i < 60; i += 1) { if (await page.eval("!!document.querySelector('.sa-panorama')")) return true; await page.sleep(100); } return false; };
  const day = await page.eval("new Date().getDate()");
  const at = (n) => ORDER[(day + n) % ORDER.length];

  await open({});
  check("a place is there", await seen());
  const first = await packs();
  check("today's place comes first", first.includes("world") && (at(0) === "world" ? first.every((n) => n === "world") : first.at(-1) === at(0)), first);
  await hand.type((await hand.text()).slice(0, 8), 200);
  await hand.press("Tab"); await hand.press("Enter");
  await page.sleep(900);
  check("a restart keeps the place", (await packs()).length === first.length, await packs());
  await hand.type(await page.eval(LINE), 260);
  for (let i = 0; i < 60 && (await hand.view()) !== "end"; i += 1) await page.sleep(100);
  await page.sleep(700);
  check("the next place is fetched while the numbers are read", (await packs()).at(-1) === at(1), await packs());
  await hand.press("Tab"); await hand.press("Enter");
  check("and the next page runs there", (await seen()) && (await packs()).at(-1) === at(1), await packs());
  await page.shot(OUT + "/place-next.png");

  await open({ place: "palace" });
  await seen(); await page.sleep(600);
  check("a place of one's own", (await packs()).at(-1) === "scene-palace", await packs());
  await page.eval("window.__gone = true; window.__packs = []; 0");
  await hand.press("Escape"); await page.sleep(250);
  await page.eval("[...document.querySelectorAll('.sa-pane label')].find((l) => l.textContent === 'Hollow village').click()");
  await page.eval("[...document.querySelectorAll('dialog[open] .sa-actions button')].find((b) => b.textContent === 'Back').click()");
  await page.sleep(1500);
  check("a pack that is gone leaves the pines, not a hole", (await packs()).includes("scene-ghost") && await seen(), await packs());
  const line = await page.eval(LINE);
  await hand.type(line.slice(0, 20), 200);
  await page.shot(OUT + "/place-gone.png");
  check("and the keys still work", (await page.eval("document.querySelectorAll('.sa-ok').length")) > 15);
  return out;
}
