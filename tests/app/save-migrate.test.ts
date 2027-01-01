import { describe, expect, it } from "vitest";
import { newSkillProfile, serializeSkill } from "../../src/kit/balance/profile";
import { SAVE } from "../../src/content/rules";
import { defaultValue, encode, loadKey, loadSkill, migrate, saveKey, storageKey, type KeyStore } from "../../src/app/storage";
import { loadSettings, saveAfterMatch, saveSettings } from "../../src/app/save";

/** canon §23.1: every save key has a migration and sample files (M0A_PLAN §6.9). */

function memoryStore(initial: Record<string, string> = {}): KeyStore & { readonly data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
      return true;
    },
  };
}

// ── Sample files, one per key, as v1 writes them ─────────────────────────────

const SAVE_SAMPLE = JSON.stringify({
  v: 1,
  realm: 1,
  tuVi: 140,
  congPhap: [{ id: "kiem-2", tier: 1, points: 30, ngoChieu: null }, { id: "bad" }],
  daoQua: ["tu-nguyen"],
  phapBao: { id: "thanh-phong-kiem", level: 2 },
  mechLevels: { "kiem-thung": 2, "loi-phu-tru": -1 },
  thuLau: 2,
  vanKhi: 55,
  thuHach: 31,
  stars: { "teach-1": 3, "teach-2": 2 },
  wavesPaid: { "teach-1": [1, 2, 3, 4, 5] },
});

const NEWWORDS_SAMPLE = JSON.stringify({
  v: 1,
  entries: [
    { wordId: "river", firstSeenMs: 1_000_000, channel: "learn-ahead" },
    { wordId: "river", firstSeenMs: 1_100_000, channel: "slot4" },
    { wordId: "stone", firstSeenMs: 1_200_000, channel: "tinh-tu" },
    { wordId: "cloud", firstSeenMs: 1_300_000, channel: "chat" },
  ],
});

const SETTINGS_SAMPLE = JSON.stringify({ v: 1, motion: "reduce", textScale: 125, keymap: { shop: "Backslash", sell: "" }, pacing: false, quality: "medium" });

describe("save keys: migrate the v1 samples", () => {
  it("names the four keys of canon §23.1", () => {
    expect(["save", "skill", "newwords", "settings"].map((name) => storageKey(name as "save"))).toEqual([
      "immortality-cultivation.save",
      "immortality-cultivation.skill",
      "immortality-cultivation.newwords",
      "immortality-cultivation.settings",
    ]);
  });

  it(".save: keeps valid fields, drops broken rows", () => {
    const save = migrate("save", SAVE_SAMPLE)!;
    expect(save.v).toBe(2);
    expect(save.thuHach).toBe(31);
    expect(save.realm).toBe(1);
    expect(save.congPhap).toEqual([{ id: "kiem-2", tier: 1, points: 30, ngoChieu: null }]);
    expect(save.phapBao).toEqual({ id: "thanh-phong-kiem", level: 2 });
    expect(save.mechLevels).toEqual({ "kiem-thung": 2 });
    expect(save.stars).toEqual({ "teach-1": 3, "teach-2": 2 });
    expect(save.wavesPaid).toEqual({ "teach-1": [1, 2, 3, 4, 5] });
  });

  it(".skill: the kit profile round-trips; broken text and other versions are refused", () => {
    const profile = newSkillProfile("adult", "balanced");
    expect(migrate("skill", serializeSkill(profile))).toEqual(profile);
    expect(migrate("skill", "{not json")).toBeNull();
    expect(migrate("skill", JSON.stringify({ ...profile, version: 99 }))).toBeNull();
  });

  it(".newwords: one entry per word (first meeting), unknown channels dropped", () => {
    expect(migrate("newwords", NEWWORDS_SAMPLE)).toEqual({
      v: 1,
      entries: [
        { wordId: "river", firstSeenMs: 1_000_000, channel: "learn-ahead" },
        { wordId: "stone", firstSeenMs: 1_200_000, channel: "tinh-tu" },
      ],
    });
  });

  it(".newwords: writing drops entries older than 20 minutes", () => {
    const now = 1_200_000 + SAVE.newWordsKeepMs;
    const text = encode("newwords", migrate("newwords", NEWWORDS_SAMPLE)!, now);
    expect(JSON.parse(text)).toEqual({ v: 1, entries: [] });
    expect(JSON.parse(encode("newwords", migrate("newwords", NEWWORDS_SAMPLE)!, now - 1)).entries.map((e: { wordId: string }) => e.wordId)).toEqual(["stone"]);
  });

  it(".newwords: preserves a card-channel meeting across save and reload", () => {
    const store = memoryStore();
    const snapshot = { v: 1 as const, entries: [{ wordId: "river", firstSeenMs: 1_000_000, channel: "card" as const }] };
    expect(saveKey("newwords", snapshot, 1_000_001, store)).toBe(true);
    expect(loadKey("newwords", store)).toEqual({ value: snapshot, from: "key" });
  });

  it("keeps only the first valid claim to each command key", () => {
    const keymap = { bogus: "F1", unknown: "Digit4", shop: "KeyA", "item-1": "Digit5", "item-2": "Digit5", sell: "Tab", escape: "Digit6", upgrade: "Escape" };
    expect(migrate("settings", JSON.stringify({ v: 1, keymap }))?.keymap).toEqual({ "item-1": "Digit5" });
  });

  it("keeps valid presets and treats missing or unknown difficulty as unset", () => {
    expect(defaultValue("settings").preset).toBeNull();
    expect(migrate("settings", SETTINGS_SAMPLE)?.preset).toBeNull();
    expect(migrate("settings", JSON.stringify({ v: 1, preset: "hard" }))?.preset).toBeNull();
    expect(migrate("settings", JSON.stringify({ v: 1, preset: "challenge" }))?.preset).toBe("challenge");
  });

  it(".settings: valid values kept, empty keymap codes dropped, bad values back to defaults", () => {
    expect(migrate("settings", SETTINGS_SAMPLE)).toEqual({ ...defaultValue("settings"), v: 1, motion: "reduce", textScale: 125, typingFx: "full", wordStyle: "classic", letterEffect: "fly-up", letterTattoo: "none", keySounds: true, keymap: { shop: "Backslash" }, pacing: false, quality: "medium" });
    expect(migrate("settings", JSON.stringify({ v: 1, motion: "fast", textScale: 110, quality: "unknown" }))).toEqual({ ...defaultValue("settings") });
  });

  it.each(["low", "medium", "high", "ultra", null])("reads v1 graphics quality %s", quality => {
    expect(migrate("settings", JSON.stringify({ v: 1, quality }))?.quality).toBe(quality);
    expect(migrate("settings", '{"v":1}')?.quality).toBeNull();
  });

  it("refuses broken JSON, other versions and wrong shapes", () => {
    for (const name of ["save", "newwords", "settings"] as const) {
      expect(migrate(name, "{")).toBeNull();
      expect(migrate(name, JSON.stringify({ v: 2 }))).toBeNull();
      expect(migrate(name, "[]")).toBeNull();
    }
  });
});

describe("save keys: read, write, backup slot", () => {
  it("reads defaults from an empty store", () => {
    const store = memoryStore();
    expect(loadKey("settings", store)).toEqual({ value: defaultValue("settings"), from: "default" });
    expect(loadKey("newwords", store).value).toEqual({ v: 1, entries: [] });
  });

  it("moves the last good value to the backup slot and falls back to it when the key breaks", () => {
    const store = memoryStore({ [storageKey("settings")]: SETTINGS_SAMPLE });
    expect(saveKey("settings", { ...defaultValue("settings"), textScale: 150 }, 0, store)).toBe(true);
    expect(store.data.get(storageKey("settings") + ".bak")).toBe(SETTINGS_SAMPLE);
    store.data.set(storageKey("settings"), "{broken");
    const loaded = loadKey("settings", store);
    expect(loaded.from).toBe("backup");
    expect(loaded.value.motion).toBe("reduce");
  });

  it("never backs up a broken value", async () => {
    const store = memoryStore({ [storageKey("save")]: "{broken" });
    expect(await saveKey("save", defaultValue("save"), 0, store)).toBe(true);
    expect(store.data.has(storageKey("save") + ".bak")).toBe(false);
  });

  it("saveAfterMatch writes .skill and .newwords; settings round-trip", () => {
    const store = memoryStore();
    const profile = newSkillProfile("adult", "relax");
    const result = saveAfterMatch({ skill: profile, newWords: { v: 1, entries: [{ wordId: "moon", firstSeenMs: 5000, channel: "slot4" }] } }, 6000, store);
    expect(result).toEqual({ skill: true, newwords: true });
    // The settings' audience and preset win over the stored ones (kit parseSkill).
    expect(loadSkill("adult", "relax", store)).toEqual(profile);
    expect(loadSkill("adult", "challenge", store).mode).toBe("challenge");
    expect(loadKey("newwords", store).value.entries).toEqual([{ wordId: "moon", firstSeenMs: 5000, channel: "slot4" }]);
    saveSettings({ ...defaultValue("settings"), pacing: false }, store);
    expect(loadSettings(store).pacing).toBe(false);
  });
});

it("persists Always and defaults legacy settings without learnMeaning to Off", () => {
  const store = memoryStore({ [storageKey("settings")]: SETTINGS_SAMPLE });
  expect(loadSettings(store).learnMeaning).toBe(false);
  const settings = { ...loadSettings(store), learnMeaning: true };
  saveSettings(settings, store);
  expect(loadSettings(store).learnMeaning).toBe(true);
});


it("enables pronunciation on old saves and keeps the explicit preference and Voice level", () => {
  const store = memoryStore({ [storageKey("settings")]: SETTINGS_SAMPLE });
  const old = loadSettings(store);
  expect(old.pronunciation).toBe(true);
  saveSettings({ ...old, pronunciation: false, voice: 38 }, store);
  expect(loadSettings(store)).toEqual({ ...old, pronunciation: false, voice: 38 });
});

describe("pause volume persistence", () => {
  it.each(["master", "music", "effects", "voice"] as const)("defaults, clamps and round-trips %s", id => {
    expect(migrate("settings", SETTINGS_SAMPLE)?.[id]).toBe(100);
    for (const [value, expected] of [[150, 100], [-5, 0], ["x", 100], [null, 100], [NaN, 100]] as const) {
      expect(migrate("settings", JSON.stringify({ v: 1, [id]: value }))?.[id]).toBe(expected);
    }
    const store = memoryStore();
    saveSettings({ ...defaultValue("settings"), [id]: 80 }, store);
    expect(loadSettings(store)[id]).toBe(80);
  });
});

it("migrates legacy and invalid HUD preferences without changing v1", () => {
  for (const extra of [{}, { hud:"invalid", damageNumbers:0 }]) {
    const settings = loadSettings(memoryStore({ [storageKey("settings")]: JSON.stringify({ v:1, textScale:150, ...extra }) }));
    expect(settings).toMatchObject({ v:1, textScale:150, hud:"full", damageNumbers:"full" });
  }
  expect(loadSettings(memoryStore({ [storageKey("settings")]: '{"v":1,"hud":"minimal","damageNumbers":false}' })))
    .toMatchObject({ v:1, hud:"minimal", damageNumbers:"off" });
});

it("keeps C11 zoom levels and both legacy sizes, defaulting malformed reading preferences",()=>{
  for (const textScale of [90,100,115,125,130,150]) {
    const values = {v:1,textScale,highContrastWords:true,keyHints:false};
    expect(migrate("settings",JSON.stringify(values))).toMatchObject(values);
  }
  expect(migrate("settings",JSON.stringify({v:1,highContrastWords:1,keyHints:"false"})))
    .toMatchObject({highContrastWords:false,keyHints:true});
});

it("accepts only valid damage number modes and migrates old toggles", async () => {
  const {quickPatch}=await import("../../src/app/quick");
  for(const [value,mode] of [[true,"full"],[false,"off"],["off","off"],["simple","simple"],["full","full"],["bad","full"]] as const){
    const data=memoryStore({[storageKey("settings")]:JSON.stringify({v:1,damageNumbers:value})});
    expect(loadSettings(data).damageNumbers).toBe(mode);
    expect(quickPatch("damageNumbers",mode)).toEqual({damageNumbers:mode});
  }
  expect(quickPatch("damageNumbers","bad")).toEqual({});
});

describe("xg301 settings edits", () => {
  const key = storageKey("settings"), backup = key + ".bak";
  const base = defaultValue("settings");
  it("merges multiple fields over a good backup and keeps the damaged primary for recovery", () => {
    const good = { ...base, wordElement: "ice", keyboardVolume: 31 } as const;
    const raw = JSON.stringify(good, null, 1);
    const store = memoryStore({ [key]: "{", [backup]: raw });
    const patch = { keySounds: false, music: 90 };
    expect(saveSettings({ ...base, ...patch }, store, patch)).toBe(true);
    expect(loadSettings(store)).toEqual({ ...good, ...patch });
    expect(store.getItem(backup)).toBe(raw);
    expect(store.getItem(key + ".quarantine")).toBe(JSON.stringify(["{"]));
  });

  it("retries just the refused fields, then forgets them after a successful write", () => {
    const disk = memoryStore();
    let blocked = true;
    const tab = { ...disk, commitItem: (k: string, text: string) => !blocked && disk.setItem(k, text) };
    const local = { ...base, music: 90 };
    expect(saveSettings(local, tab, { music: 90 })).toBe(false);
    expect(loadSettings(tab)).toEqual(local);
    expect(loadSettings(disk)).toEqual(base);
    const other = { ...base, wordElement: "ice" } as const;
    expect(saveSettings(other, disk)).toBe(true);
    blocked = false;
    expect(saveSettings({ ...local, muted: true }, tab, { muted: true })).toBe(true);
    expect(loadSettings(disk)).toEqual({ ...other, music: 90, muted: true });
    expect(disk.getItem(backup)).toBe(JSON.stringify(other));
    expect(saveSettings(other, disk)).toBe(true);
    expect(saveSettings(local, tab, {})).toBe(true);
    expect(loadSettings(disk)).toEqual(other);
  });
});
