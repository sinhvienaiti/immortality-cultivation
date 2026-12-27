import { createPageSession, startApp, optionsFromUrl, type App } from "./app/app";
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

const host = document.getElementById("ic-overlay")!;
const page = createPageSession();
const memory = SAVE.prefix + "last-mode";
let screen: ReturnType<typeof showModes> | undefined;
let app: App | undefined;
let quick: ReturnType<typeof createQuickSettings> | undefined;
let shared: ReturnType<typeof interfaceSettings> | undefined;
let pace: PaceCardChoice | undefined;
let garden: ReturnType<typeof showGarden> | undefined;

function dispose() {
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
  let settings = loadSettings();
  const save = loadKey("save").value;
  applySkin(document, settings.textScale, resolveTheme(settings.skin, save.path));
  const ui = shared = interfaceSettings(document, () => settings, watchMotion(window, settings.motion));
  const menu = screen = showModes(host, save, id, play, pickSpeed);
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
  launch(id);
}

function launch(id: ModeId) {
  const onHome = () => home(id);
  app = startApp(document, { ...optionsFromUrl(location.search, import.meta.env.DEV), page, onHome, onRetry: () => play(id), pace, onPace: choice => { pace = choice; } });
  if (app.garden) {
    const settings = loadSettings();
    applySkin(document, settings.textScale, resolveTheme(settings.skin, loadKey("save").value.path));
    garden = showGarden(host, app.garden, onHome, () => location.reload());
  }
}

const mode = new URLSearchParams(location.search).get("mode");
if (import.meta.env.DEV && mode === "runaway-words") app = startApp(document);
else if (mode !== null) launch(selectMode(mode, import.meta.env.DEV).id);
else {
  const last = gameStorage.readJson(memory);
  home(typeof last === "string" && selectMode(last).id === last ? last : "survival");
}
if (import.meta.hot) import.meta.hot.dispose(dispose);
