/** The end of a page: the numbers, how they compare with the player's own, the chart. */
import type { RunSummary } from "../sim/engine";
import type { RunNews } from "../store";
import { runChart } from "./chart";
import { el } from "./dom";

const one = (value: number) => (Math.round(value * 10) / 10).toString();

export function resultsView(run: RunSummary, news: RunNews, slots: { title: string; chase: string | null; ended: string | null; reward: HTMLElement; actions: HTMLElement; rest: HTMLElement | null; meaningOf(word: string): string | null }): HTMLElement {
  const big = (label: string, value: string, note: string) => el("div", "sa-big", el("span", "sa-label", label), el("strong", "", value), el("span", "sa-note", note));
  const small = (label: string, value: string) => el("div", "", el("dt", "", label), el("dd", "", value));
  const own = news.usual === null ? "your first page of this kind" : news.newBest ? "a new best" : "your best " + Math.round(news.best) + " · usual " + Math.round(news.usual);
  return el("section", "sa-results",
    el("p", "sa-title", slots.title),
    slots.chase === null ? null : el("p", "sa-outcome", slots.chase),
    slots.ended === null ? null : el("p", "sa-rest", slots.ended),
    el("div", "sa-numbers",
      big("WPM", String(Math.round(run.wpm)), own),
      run.mode === "zen" ? big("Words", String(run.words), "new words on this page") : big("Accuracy", one(run.accuracy) + "%", (run.missed.length === 0 ? "no slips" : run.missed.length + (run.missed.length === 1 ? " word slipped" : " words slipped")) + (run.strict < run.accuracy ? " · " + one(run.strict) + "% for the ink" : "")),
      el("dl", "sa-small",
        small("Raw", String(Math.round(run.raw))), small("Consistency", Math.round(run.consistency) + "%"),
        ...(run.mode === "zen" ? [] : [small("Words", String(run.words)), small("Best chain", String(run.bestChain))]))),
    slots.reward,
    slots.actions,
    slots.rest,
    run.missed.length === 0 ? null : el("p", "sa-missed", el("span", "sa-label", "Look again at "), ...run.missed.slice(0, 14).flatMap((word, i) => {
      const vi = slots.meaningOf(word);
      const gloss = el("span", "sa-note", " " + (vi ?? ""));
      gloss.lang = "vi";
      return [i === 0 ? "" : " · ", el("strong", "", word), ...(vi === null ? [] : [gloss])];
    })),
    runChart(run.seconds),
  );
}
