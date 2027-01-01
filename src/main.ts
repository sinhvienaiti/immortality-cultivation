import { Soundscape } from "./audio/soundscape";
import type { App, AppOptions } from "./app/app";
import { startStudy } from "./app/start-study";
import { interfaceSettings } from "./app/interface-settings";
import { createQuickSettings, quickPatch } from "./app/quick";
import { loadSettings } from "./app/save";
import { gameStorage, loadKey, loadSkill } from "./app/storage";
import { showPaceCard, type PaceCardChoice } from "./app/pace-card";
import { readPaceMemory } from "./app/typing-pace";
import { selectMode, type ModeId } from "./content/data/stage-m0a";
import { SAVE } from "./content/rules";
import { applySkin, watchMotion } from "./ui/skin";
import { resolveTheme } from "./ui/theme/tokens";
import { showModes } from "./ui/mode-screen";
import { showGarden } from "./ui/garden-screen";
import { preloadBattle } from "./view/first-frame";

const host = document.getElementById("ic-overlay")!;
let loops: Soundscape | undefined;
function background() {
  return loops ??= new Soundscape(window, loadSettings());
}
let page: AppOptions["page"];
let launchId = 0;
const memory = SAVE.prefix + "last-mode";
let closeStage: (() => void) | undefined;
let screen: ReturnType<typeof showModes> | undefined;
let app: App | undefined;
let quick: ReturnType<typeof createQuickSettings> | undefined;
let shared: ReturnType<typeof interfaceSettings> | undefined;
let pace: PaceCardChoice | undefined;
let garden: ReturnType<typeof showGarden> | undefined;

function dispose() {
  launchId++;
  closeStage?.();
  closeStage = undefined;
  screen?.dispose();
  quick?.destroy();
  shared?.dispose();
  garden?.dispose();
  app?.dispose();
  screen = quick = shared = garden = app = undefined;
}

function setMode(id?: ModeId) {
  const url = new URL(location.href);
  if (id) url.searchParams.set("mode", id);
  else url.searchParams.delete("mode");
  history.replaceState(history.state, "", url);
}

function home(id: ModeId) {
  dispose();
  setMode();
  background().play("home");
  let settings = loadSettings();
  const save = loadKey("save").value;
  applySkin(document, settings.textScale, resolveTheme(settings.skin, save.path));
  const ui = shared = interfaceSettings(document, () => settings, watchMotion(window, settings.motion), undefined, undefined, background());
  const menu = screen = showModes(host, save, id, next => {
    ui.menuAction("open");
    // Let the selected mode's short confirmation finish across teardown.
    shared = undefined;
    ui.leaveMenu();
    // Cover the light page background until the lazy battle import has mounted its UI.
    const curtain = document.createElement("div");
    curtain.className = "mode-curtain";
    curtain.setAttribute("aria-hidden", "true");
    if (menu.poster) curtain.append(menu.poster);
    document.body.append(curtain);
    void play(next).finally(() => {
      // startApp replaces the overlay. Move the cover under its progress label
      // now, then let the first rendered scene (or the retry UI) reveal itself.
      curtain.onanimationend = () => curtain.remove();
      host.append(curtain);
    });
  }, pickSpeed, ui.menuAction, preset => change({ preset }), next => gameStorage.writeJson(memory, next));
  function change(patch: Partial<typeof settings>) {
    settings = { ...settings, ...patch };
    ui.apply(patch);
  }
  function resume() {
    menu.root.inert = false;
    menu.resume();
  }
  quick = createQuickSettings({
    host, context: "title", readSettings: () => settings,
    getValues: () => ui.values(settings.quality ?? "auto"),
    onChange: (id, value) => change(quickPatch(id, value)),
    onKeys: keymap => change({ keymap }), onPreview: ui.preview,
    onDifficulty: preset => change({ preset }), onPace: pickSpeed,
    blocked: () => menu.blocked,
    route: page => {
      if (page !== "goals" && page !== "realm") return "Available during a run.";
      const key = page === "goals" ? "G" : "R";
      const button = menu.root.querySelector<HTMLButtonElement>('[aria-keyshortcuts="'+key+'"]');
      if (!button || button.disabled) return "Unavailable on this screen.";
      return () => { quick?.dismiss(); if (!menu.blocked) button.click(); };
    },
    onPause: () => { menu.root.inert = true; }, onResume: resume,
  });
  async function pickSpeed() {
    menu.root.inert = true;
    const choice = await showPaceCard(host, {
      skill: loadSkill("adult", settings.preset ?? "balanced"), lastPick: readPaceMemory().lastPick, beforeModes: true,
    });
    if (screen !== menu) return;
    if (choice) pace = choice;
    resume();
  }
}

function play(id: ModeId) {
  dispose();
  setMode(id);
  gameStorage.writeJson(memory, id);
  return launch(id);
}

async function launch(id: ModeId) {
  const onHome = () => home(id);
  background().play(id === "word-garden" ? "garden" : "prep");
  if (id === "word-garden") {
    const study = startStudy(document, { pace, speech: new URLSearchParams(location.search).get("speech") !== "0" });
    app = study;
    const settings = loadSettings();
    applySkin(document, settings.textScale, resolveTheme(settings.skin, loadKey("save").value.path));
    shared = interfaceSettings(document, () => settings, watchMotion(window, settings.motion), undefined, undefined, background(), "study");
    garden = showGarden(host, study.garden, onHome, () => location.reload(), shared.studySound);
    return;
  }
  if (import.meta.env.PROD) preloadBattle(document);
  const pending = ++launchId;
  const battle = await import("./app/app").catch(error => {
    if (pending === launchId) home(id);
    console.error("Battle module unavailable", error);
  });
  if (!battle || pending !== launchId) return;
  page ??= battle.createPageSession();
  app = battle.startApp(document, { ...battle.optionsFromUrl(location.search, import.meta.env.DEV), page, loops: background(), onHome,
    onRetry: () => play(id), pace, onPace: choice => { pace = choice; } });
}

const mode = new URLSearchParams(location.search).get("mode");
if (import.meta.env.DEV && new URLSearchParams(location.search).get("stage") === "1") {
  const { startStageLab } = await import("./lab/tab-stage");
  closeStage = startStageLab(host, loadSettings());
} else if (import.meta.env.DEV && mode === "runaway-words") app = (await import("./app/app")).startApp(document);
else if (mode !== null) await launch(selectMode(mode, import.meta.env.DEV).id);
else {
  const last = gameStorage.readJson(memory);
  home(typeof last === "string" && selectMode(last).id === last ? last : "survival");
}
if (import.meta.hot) import.meta.hot.dispose(() => { dispose(); loops?.dispose(); });
