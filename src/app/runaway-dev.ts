// Temporary, dev URL only. No combat world, Survival runner or progression rewards.
import { soundCard } from "../audio/catalog";
import { RecordedCardAudio, SilentMixer } from "../audio/hooks";
import { livingHeader } from "../sim/living/common";
import { runawayView } from "../ui/runaway-dev";
import { runawayModel } from "../ui/runaway-model";
import { applySkin, watchMotion } from "../ui/skin";
import { resolveTheme } from "../ui/theme/kits";
import { createInputRouter, type KeyPanel } from "./input-router";
import { meanings, runawayLearning } from "./runaway-learning";
import { cues, runawayRun, RUNAWAY_CUES } from "./runaway-run";
import { loadSettings } from "./save";
import { loadKey, loadSkill } from "./storage";
import { startingProfile } from "./typing-pace";

export function startRunaway(doc: Document, seed: number) {
  const win = doc.defaultView!;
  const settings = loadSettings();
  const profile = startingProfile(win.location.search,loadSkill("adult",settings.preset ?? "balanced"));
  const header = livingHeader("runaway-words",seed,profile?.e ?? 25);
  applySkin(doc,settings.textScale,resolveTheme(settings.skin, loadKey("save").value.path));
  const motion = watchMotion(win,settings.motion);
  const view = runawayView(doc,settings,() => motion.reduced,pause);
  const files = Object.values(RUNAWAY_CUES).flatMap(id => soundCard(id)?.files ?? []);
  const audio = new RecordedCardAudio(undefined,win,undefined,false,files);
  const mixer = new SilentMixer(8,audio);
  audio.setLevels(settings);
  audio.setBusMuted("typing",!settings.keySounds);
  audio.preload();

  const play = (id: string) => {
    if (doc.hidden) return;
    const trim = id === RUNAWAY_CUES.burst ? -12 : 0;
    mixer.play(id, win.performance.now(), { gainDb: trim - (motion.reduced ? 6 : 0) });
  };
  let priorLock = -1, priorLength = 0;
  let run = runawayRun(header), book = runawayLearning();
  let model = layout(), frameId = 0, last = 0;
  let review: string[] = [], answer = "", started = 0;
  function layout() {
    return runawayModel(run.state,view.host.clientWidth,view.host.clientHeight);
  }
  function quit() {
    book.flush();
    const url = new URL(win.location.href);
    url.searchParams.delete("mode");
    win.location.assign(url.href);
  }
  function resume() {
    play("ui-panel-close");
    view.close();
    run.pause(false);
    last = 0;
  }
  function restart(playback = false) {
    if (!playback) {
      book.dispose();
      book = runawayLearning();
    }
    run = runawayRun(header,playback ? run.tape : undefined);
    priorLock = -1;
    priorLength = 0;
    model = layout();
    review = [];
    view.message("");
    resume();
  }
  function pause() {
    if (run.paused || run.state.result !== "playing") return;
    if (doc.hasFocus()) play("ui-panel-open");
    run.pause(true);
    view.modal("Paused",["Runaway Words · "+header.activity.wpm+" WPM"],
      [["Resume",resume],["Play again",() => restart()],["Exit",quit]]);
  }
  const gloss = (word:string) => word+" · "+meanings[word];
  function results(note = "") {
    const s = run.state;
    book.flush();
    const three = book.three();
    const actions: [string,()=>void][] = [];
    if (three.length) actions.push(["Review "+three.length+" now",() => { review = three; play("ui-panel-open"); question(); }]);
    actions.push(["Play again",() => restart()],["Replay",() => restart(true)],["Exit",quit]);
    view.modal((run.playback ? "Replay · " : "")+(s.result === "won" ? "Gate held" : "Gate lost"),
      ["Caught "+s.completed+" · Swept "+s.swept+" · Longest chain "+run.longest,
        "Best group · "+(run.best ?? "None"),"Escaped · "+([...book.escaped].map(gloss).join(", ") || "None"),
        "Caught · "+[...book.words.values()].filter(w=>w.count).map(w=>gloss(w.text)).join(", "),note].filter(Boolean),actions);
  }
  function question(note = "") {
    answer = "";
    started = win.performance.now();
    if (!review.length) return results(note);
    view.modal("Type the English word",[note,meanings[review[0]!]!, "…"].filter(Boolean),
      [["Check",check],["Results",finishReview]]);
  }
  function check() {
    const word = review[0];
    if (!answer || !word) return;
    play(word === answer ? "review-right" : "review-wrong");
    book.review(word,answer,win.performance.now()-started);
    review.shift();
    question((word === answer ? "Correct" : "Answer")+" · "+word+" · "+meanings[word]);
  }
  function finishReview() { play("ui-back"); review = []; results(); }
  const panel: KeyPanel = {
    isOpen:true,
    handleLetter(letter) {
      if (review.length) {
        if (answer.length < 12) play("key-letter");
        answer = (answer+letter).slice(0,12);
        view.dialog.querySelector("p:last-of-type")!.textContent = answer;
      } else run.input(letter);
      return true;
    },
    handleAction(action) {
      if (review.length) {
        if (action === "escape") finishReview();
        else if (action === "enter") check();
        else if (action === "backspace") {
          if (answer) play("trial-backspace");
          answer = answer.slice(0,-1);
          view.dialog.querySelector("p:last-of-type")!.textContent = answer || "…";
        }
      } else if (run.state.result !== "playing") {
        if (action === "escape") quit();
        else if (action === "enter") restart();
      } else if (action === "escape") {
        if (run.paused) resume();
        else if (!run.playback && (run.state.lock >= 0 || run.pending)) run.input("Escape");
        else pause();
      } else if (action === "backspace") run.input("Backspace");
      return true;
    },
  };
  const router = createInputRouter(win,{ command() {}, local() {} },{
    seat:0,keymap:settings.keymap,origin:() => ({x:0,z:0}),panel:() => panel,
    ownsKey:e => !(e.target instanceof HTMLButtonElement && (e.code === "Enter" || e.code === "Space")),
    onImeSign:() => view.message("Switch to English input to type A–Z.",true),
  });
  function consume() {
    const s = run.state;
    if (!run.playback) book.consume(s);
    // Compare settled ticks, so replay and live keys share one path.
    if (priorLock >= 0 && s.lock === priorLock && s.typed.length > priorLength) play("key-letter");
    if (priorLength > s.typed.length && (s.lock === priorLock ||
        (s.lock < 0 && !s.events.some(e => (e.type === "escape" || e.type === "catch") && e.id === priorLock)))) play("trial-backspace");
    priorLock = s.lock;
    priorLength = s.typed.length;
    for (const id of cues(s)) play(id);
    if (s.result !== "playing") play(s.result === "won" ? "reward-tally-total" : "world-defeat");
    else if (s.events.some(e => e.type === "spawn")) play("meditation-leaf-arrive");
    for (const e of s.events) {
      if (e.type === "escape") view.message("Escaped · Gate "+s.gate,true);
      if (e.type === "unmatched") view.message("No visible word starts with "+e.key,true);
      if (e.type === "miss" && e.reason === "typing") view.message("Try the next letter again",true);
      if (e.type === "catch") view.message("Caught "+gloss(e.word));
      if (e.type === "burst") {
        const caught = s.events.find(event=>event.type==="catch");
        view.message((caught && "word" in caught ? gloss(caught.word)+" · " : "")+"Chain · "+e.group+" · Swept "+e.victims.length);
      }
      if (e.type === "struggle") view.message("Locked · "+e.word);
    }
    model = runawayModel(s,view.host.clientWidth,view.host.clientHeight,model);
    if (s.result !== "playing") results();
  }
  function frame(now: number) {
    if (!run.paused && run.state.result === "playing") {
      run.frame(now,consume);
      if (view.dialog.hidden) view.draw(model,run.playback,last ? Math.min(.1,(now-last)/1000) : 0);
      last = now;
    }
    frameId = win.requestAnimationFrame(frame);
  }
  const flush = () => book.flush();
  win.addEventListener("blur",pause);
  win.addEventListener("pagehide",flush);
  frameId = win.requestAnimationFrame(frame);
  return {
    get run() { return run; },
    dispose() {
      win.cancelAnimationFrame(frameId);
      win.removeEventListener("blur",pause);
      win.removeEventListener("pagehide",flush);
      router.dispose();
      book.dispose();
      mixer.dispose();
      audio.dispose();
      motion.dispose();
      view.dispose();
    },
  };
}
