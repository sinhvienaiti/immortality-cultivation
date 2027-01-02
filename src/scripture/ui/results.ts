/** The end of a page: the numbers, how they compare with the player's own, the chart. */
import type { RunSummary } from "../sim/engine";
import type { RunNews } from "../store";
import { runChart } from "./chart";
import { el } from "./dom";
import { inUnit, speedText, unitName } from "./units";

const one = (value: number) => (Math.round(value * 10) / 10).toString();

const clock = (ms: number) => { const s = Math.round(ms / 1000); return s < 60 ? s + "s" : Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

export function resultsView(run: RunSummary, news: RunNews, slots: { title: string; chase: string | null; ended: string | null; reward: HTMLElement; actions: HTMLElement; rest: HTMLElement | null; meaningOf(word: string): string | null }): HTMLElement {
  const big = (label: string, value: string, note: string) => el("div", "sa-big", el("span", "sa-label", label), el("strong", "", value), el("span", "sa-note", note));
  const small = (label: string, value: string) => el("div", "", el("dt", "", label), el("dd", "", value));
  const own = news.usual === null ? "your first page of this kind" : news.newBest ? "a new best" : "your best " + Math.round(inUnit(news.best)) + " · usual " + Math.round(inUnit(news.usual));
  const chart = runChart(run.seconds);
  // Below the buttons: the first Tab must land on "One more page".
  const table = chart.querySelector("details");
  table?.remove();
  return el("section", "sa-results",
    el("p", "sa-title", slots.title),
    slots.chase === null ? null : el("p", "sa-outcome", slots.chase),
    slots.ended === null ? null : el("p", "sa-rest", slots.ended),
    el("div", "sa-numbers", el("div", "sa-bigs",
      big(unitName(), speedText(run.wpm), own),
      run.mode === "zen" ? big("Words", String(run.words), "new words on this page") : big("Accuracy", one(run.accuracy) + "%", (run.missed.length === 0 ? "no slips" : run.missed.length + (run.missed.length === 1 ? " word slipped" : " words slipped")) + (run.strict < run.accuracy ? " · " + one(run.strict) + "% for the ink" : ""))),
      chart),
    el("dl", "sa-small",
      small("Raw", speedText(run.raw)), small("Consistency", Math.round(run.consistency) + "%"),
      ...(run.mode === "zen" ? [] : [small("Words", String(run.words)), small("Best chain", String(run.bestChain))]), small("Time", clock(run.ms))),
    slots.reward,
    slots.actions,
    slots.rest,
    run.missed.length === 0 ? null : el("p", "sa-missed", el("span", "sa-label", "Look again at "), ...run.missed.slice(0, 14).flatMap((word, i) => {
      const vi = slots.meaningOf(word);
      const gloss = el("span", "sa-note", " " + (vi ?? ""));
      gloss.lang = "vi";
      return [i === 0 ? "" : " · ", el("strong", "", word), ...(vi === null ? [] : [gloss])];
    })),
    table,
  );
}
