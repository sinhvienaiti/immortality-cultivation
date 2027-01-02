/** The latest pages (rules.ts HISTORY_RUNS), all of them or one kind at a time, with the speed of that kind over time. */
import type { RunRow } from "../store";
import { historyChart } from "./chart";
import { button, el } from "./dom";
import { inUnit, pointsText, speedText, unitName } from "./units";

const MODES: Record<string, string> = { time: "Time", words: "Words", passage: "Passage", custom: "My text", "custom-vi": "My text, Vietnamese", review: "Review", zen: "Zen", everyday: "Everyday", cloze: "Fill the gaps", order: "Order the words", recall: "Recall", listen: "Listen" };

/** "time:60+p" → "Time 60, punctuation". */
export function kindName(kind: string): string {
  const [base = "", ...dress] = kind.split("+");
  const [mode = "", size] = base.split(":");
  return [(MODES[mode] ?? mode) + (size === undefined ? "" : " " + size), ...dress.map((d) => (d === "p" ? "punctuation" : "numbers"))].join(", ");
}

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

export class HistoryPanel {
  readonly dialog = el("dialog", "sa-settings sa-history");

  constructor(closed: () => void) {
    this.dialog.setAttribute("aria-label", "History");
    this.dialog.addEventListener("close", closed);
  }

  get open(): boolean { return this.dialog.open; }
  hide(): void { this.dialog.close(); }

  show(runs: readonly RunRow[]): void {
    this.render(runs, runs.at(-1)?.kind ?? "");
    this.dialog.showModal();
    this.dialog.scrollTop = 0;
  }

  private render(runs: readonly RunRow[], kind: string): void {
    const kinds = [...new Set(runs.map((run) => run.kind))].sort();
    const select = el("select", "", ...["", ...kinds].map((id) => { const option = el("option", "", id === "" ? "All pages" : kindName(id)); option.value = id; return option; }));
    select.value = kind;
    select.addEventListener("change", () => { this.render(runs, select.value); this.dialog.querySelector("select")?.focus(); });
    const rows = kind === "" ? runs : runs.filter((run) => run.kind === kind);
    const fact = (label: string, value: string) => el("div", "", el("dt", "", label), el("dd", "", value));
    const wpm = rows.map((run) => run.wpm);
    this.dialog.replaceChildren(
      el("h2", "", "History"),
      ...(rows.length === 0 ? [el("p", "sa-quiet", "No pages yet. A page counts from ten right words and 70% accuracy.")] : [
        el("label", "sa-level", el("span", "", "Pages"), select),
        el("dl", "sa-small", fact("Pages", String(rows.length)), fact("Best " + unitName(), String(Math.round(inUnit(Math.max(...wpm))))), fact("Last ten " + unitName(), String(Math.round(inUnit(mean(wpm.slice(-10)))))), fact("Accuracy", Math.round(mean(rows.map((run) => run.accuracy)) * 10) / 10 + "%")),
        // Speeds of different kinds of page do not belong on one line.
        kind === "" ? "" : historyChart(rows),
        el("table", "sa-runs", el("thead", "", el("tr", "", ...["When", "Page", "Score", unitName(), "Accuracy", "Ink"].map((name) => el("th", "", name)))),
          el("tbody", "", ...[...rows].reverse().map((run) => el("tr", "", ...[new Date(run.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }), kindName(run.kind), run.score === undefined ? "–" : pointsText(run.score), speedText(run.wpm), Math.round(run.accuracy * 10) / 10 + "%", String(run.ink)].map((text) => el("td", "", text)))))),
      ]),
      el("div", "sa-actions", button("sa-main", "Back", () => this.hide())),
    );
  }
}
