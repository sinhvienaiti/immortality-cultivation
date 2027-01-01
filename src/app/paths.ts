import { HIDDEN_PATHS as rules, type PathActivity, type PathWay } from "../content/data/paths";
import { WORD_GARDEN } from "../content/data/garden";
import { contentHash, SAVE } from "../content/rules";
import type { ReplayHeader, SkillSet } from "../content/types";
import { usable, saveReview, type GardenWord } from "./garden-book";
import { bridgeSender, createLearningQueue, recallEvent, type DeckSource, type MatchWord } from "./learning";
import { answerPath, beginPath, canSwap, choosePath, currentWord, finishRoom, needed, pathMatchId, pathOptions, pathResult, playablePath,
  sessionFor, type PathRun, type PathStart } from "./path-run";
import { commitBattle } from "./reward-journal";
import type { BattleTicket } from "./reward-battle";
import { settle, type MatchSummary } from "./progress";
import type { WaveCount } from "./short-score";
import { commitProgress, gameStorage, loadKey, type JsonStore, type KeyStore } from "./storage";

/** Reject ambiguous meanings across the pack, even when just one of the answers was met. */
export function pathVocabulary(source: Pick<DeckSource, "records" | "gloss">) {
  const words = new Map<string, GardenWord>();
  const meanings = new Map<string, string>();
  for (const { wordId, text } of source.records) {
    const vi = source.gloss.get(wordId)?.vi.trim() ?? "";
    const w = { wordId, text, vi };
    if (wordId !== text || !usable(w)) continue;
    const key = vi.toLowerCase();
    const old = meanings.get(key);
    if (old && old !== text) words.delete(old);
    else words.set(wordId, w);
    meanings.set(key, old ?? text);
  }
  return words;
}

// Private room inputs stay beside the replay cache, outside exported progress.
interface RoomInputs {
  id: string;
  header: ReplayHeader;
  unknown: boolean;
  scored: string[];
}
const roomKey = SAVE.prefix + "paths-room";
interface PathOptions {
  store?: KeyStore;
  local?: JsonStore;
  dryRun?: boolean;
  onChoose?: () => void;
}

export function createPaths({ store, local = gameStorage, dryRun = false, onChoose }: PathOptions = {}) {
  let checkpoint = dryRun ? undefined : loadKey("save", store).value.paths;
  let run = playablePath(checkpoint);
  let saved = !dryRun;
  let checkpointSaved = !dryRun;
  let pending = Promise.resolve(true);
  let buffer = "";
  let staged: SkillSet | undefined;
  let vocab = new Map<string, GardenWord>();
  let sender: ReturnType<typeof bridgeSender> | undefined;
  let queue: ReturnType<typeof createLearningQueue> | undefined;
  const cache = dryRun ? null : local.readJson(roomKey) as { data?: RoomInputs; hash?: string } | null;
  let room = cache?.data && cache.hash === contentHash([cache.data]) ? cache.data : undefined;

  function matchesRoom(active: PathRun) {
    const h = room?.header;
    const a = h?.activity;
    return room?.id === pathMatchId(active) && a?.id === "hidden-paths" && a.runSeed === active.seed &&
      a.route.join() === active.route.join() && h?.preset === active.preset && h.loadout.skills?.join() === active.skills.join();
  }

  // Serialize local transitions. Compare against the generation *inside* xa261's writer lock.
  function write(next: PathRun, match?: MatchSummary, ticket?: BattleTicket, replayAhead?: Set<string>) {
    if (run === next) return;
    const before = checkpoint;
    // A retired ID or an old award stays on disk until that slot actually changes.
    const prior = run;
    let stored = next;
    if (before && prior && before.runId === next.runId) {
      const slot = (i: 0 | 1 | 2 | 3) => next.skills[i] === prior.skills[i] ? before.skills[i] : next.skills[i];
      stored = { ...next, skills: [slot(0), slot(1), slot(2), slot(3)],
        awards: next.awards.map((n, i) => n === prior.awards[i] ? before.awards[i]! : n) };
    }
    checkpoint = stored;
    run = next;
    staged = undefined;
    buffer = "";
    if (dryRun) return;
    pending = pending.then(async () => {
      const recorded = match && ticket && before ? await commitBattle({
        summary: { ...match, paths: pathResult(next) }, ticket, room: { before, next: stored },
      }, store, undefined, replayAhead) : await commitProgress(save => {
        if (JSON.stringify(save.paths) !== JSON.stringify(before)) return null;
        const paths = pathResult(next);
        const updated = match ? settle(save, { ...match, paths }) : save;
        const id = pathMatchId(next);
        const recent = updated.recent.map(row => row.id === id && row.paths ? { ...row, paths } : row);
        const unlocks = paths.bonus && !updated.unlocks.includes("trailblazer") ? [...updated.unlocks, "trailblazer"] : updated.unlocks;
        return { ...updated, paths: stored, recent, unlocks };
      }, store, true);
      checkpointSaved = recorded;
      return recorded;
    });
  }

  function pin(data: RoomInputs) {
    room = data;
    if (!dryRun && !local.writeJson(roomKey, { data, hash: contentHash([data]) })) saved = false;
  }
  function current(a: PathActivity) {
    return run?.phase === "battle" && a.runId === run.runId && a.runSeed === run.seed && a.attempt === run.attempt &&
      a.room === run.route.length + 1 && a.route.join() === run.route.join();
  }
  function choose(way: PathWay, skills?: SkillSet) {
    if (!run || (way === "safe" && run.questions.some(id => !vocab.has(id)))) return false;
    const next = choosePath(run, way, skills ?? staged);
    if (next === run) return false;
    write(next);
    onChoose?.();
    return true;
  }
  function answer(action: "submit" | "show" | "skip", input = "", responseMs = 0) {
    if (!run) return;
    const id = currentWord(run);
    const word = id && vocab.get(id);
    if (!word) return;
    const before = run;
    const next = answerPath(before, action, input);
    if (next === before) return;
    const correct = action === "submit" && input.trim().toLowerCase() === word.text;
    write(next);
    if (!before.correcting && !dryRun) {
      const at = Date.now();
      void pending.then(ok => {
        if (!ok) return;
        if (!saveReview([{ ...word, missed: !correct, last: at, wrote: correct, due: correct ? at + WORD_GARDEN.reviewMs : 0 }], local)) saved = false;
        if (action !== "submit") return;
        queue ??= createLearningQueue(event => (sender ??= bridgeSender()).send(event));
        queue.push(recallEvent(word, correct, {
          activity: "review-card", hintUsed: true, responseMs, userAnswer: "", occurredAt: new Date(at).toISOString(),
        }, { dryRun: false, bot: false, wave: 0 }));
      });
    }
    return { correct, differences: action === "submit" && !correct ?
      Array.from({ length: Math.max(input.trim().length, word.text.length) }, (_, i) => ({
        typed: input.trim().toLowerCase()[i] ?? "", expected: word.text[i] ?? "",
      })) : [] };
  }

  return {
    get checkpoint() { return run; },
    get resumable() { return !!run && run.phase !== "done"; },
    get result() { return run?.phase === "done" ? pathResult(run) : undefined; },
    get saved() { return checkpointSaved && saved; },
    get buffer() { return buffer; },
    get skills() { return staged ?? run?.skills; },
    prepareSkills(skills: SkillSet) {
      if (!run || !canSwap(run, skills)) return false;
      staged = [...skills];
      return true;
    },
    get options() { return run ? pathOptions(run) : []; },
    get resumeProfile() { return run?.phase === "battle" && matchesRoom(run) ? room?.header.seats[0]?.profile : undefined; },
    get missingPack() { return !!run?.questions.some(id => !vocab.has(id)); },
    setSource(source: DeckSource) {
      if (!dryRun) run = playablePath(checkpoint = loadKey("save", store).value.paths);
      vocab = pathVocabulary(source); },
    flushed: () => pending,
    saveAndLeave() {
      buffer = "";
      return run?.phase === "fork" ? pending.then(ok => ok && saved) : Promise.resolve(false);
    },
    start(start: PathStart) {
      if (!run || run.phase === "done") write(beginPath(start));
      else if (run.phase !== "battle") return;
      else if (matchesRoom(run)) write({ ...run, attempt: run.attempt + 1 });
      const active = run!;
      const previous = matchesRoom(active) ? room : undefined;
      return { ...sessionFor(active), run: active, previous };
    },
    pin(header: ReplayHeader, unknown: boolean) {
      const a = header.activity;
      if (!run || a?.id !== "hidden-paths" || !current(a)) return;
      const id = pathMatchId(run);
      pin({ id, header, unknown, scored: matchesRoom(run) ? room!.scored : [] });
    },
    score(a: PathActivity, id: string) {
      if (!room || !run || !matchesRoom(run) || !current(a) || room.scored.includes(id)) return false;
      pin({ ...room, scored: [...room.scored, id] });
      return true;
    },
    finish(a: PathActivity, summary: MatchSummary, waves: readonly WaveCount[], words: readonly MatchWord[],
      ticket?: BattleTicket, replayAhead?: Set<string>) {
      if (!run || !current(a) || summary.mode !== rules.id || summary.id !== pathMatchId(run)) return false;
      const met = words.filter(w => w.count && vocab.has(w.wordId))
        .map(w => ({ id: w.wordId, missed: w.sloppy || w.errors > 0 }));
      write(finishRoom(run, summary.outcome, waves, met), summary, ticket, replayAhead);
      return true;
    },
    key(key: string, skills?: SkillSet) {
      if (run?.phase !== "fork") return false;
      if (key === "Escape") buffer = "";
      else if (key === "Backspace") buffer = buffer.slice(0, -1);
      else if (/^[a-z]$/i.test(key)) {
        buffer += key.toLowerCase();
        for (const way of rules.commands) if (way === buffer) {
          buffer = "";
          return choose(way, skills);
        }
      }
      return false;
    },
    prompt() {
      if (!run) return null;
      const id = currentWord(run);
      const word = id && vocab.get(id);
      if (!word) return null;
      const sentence = Object.hasOwn(WORD_GARDEN.examples, word.text) ?
        WORD_GARDEN.examples[word.text as keyof typeof WORD_GARDEN.examples] : undefined;
      return { round: run.phase, vi: word.vi, correcting: run.correcting, index: run.first.length - Number(run.correcting),
        total: run.questions.length, needed: needed(run.questions.length),
        ...(run.correcting ? { text: word.text, sentence } : { sentence: sentence?.replace(word.text, "____") }) };
    },
    submit: (input: string, responseMs = 0) => answer("submit", input, responseMs),
    show: () => answer("show"), skip: () => answer("skip"),
    dispose() { void pending.then(() => sender?.dispose()); },
  };
}
