/**
 * Event → sound id mapping and a bounded mixer (canon §22, D26, Q6).
 * Wave-card, realm and typing cues play recorded files; 620 backlog ids and
 * other M0a ids stay silent until this catalogue supplies approved files.
 * Each frame's events become sound requests by the canon §22
 * cards (catalog.ts); the mixer applies the canon's limits (≤ 32 voices, 16
 * at Low; one sound ≤ 4 times in 100 ms; a full mixer drops the lowest
 * priority). The optional recorded-file sink shares those limits. There is
 * no oscillator or synthesized fallback (tests/audio/** scans this folder).
 * Owner: Lane 6.
 */
import { bellGuards } from "../sim/wards";
import type { SettingsV1, LetterEffectSetting } from "../app/storage";
import { LETTER_AUDIO, LETTER_SOUNDS, letterSoundCard } from "./letter-effects";
import { wantedSkills } from "../app/battle-skills";
import type { FrameInfo, Presenter } from "../app/contracts";
import { AUDIO, TALISMAN_RULES } from "../content/rules";
import { cardDefsFor } from "../content/data/talisman-cards";
import { skillIn } from "../content/data/skill-registry";
import type { BaseSkillId, CardId, SimEvent, SkillId, SlotId, World } from "../content/types";
import { HEART_LOW_PCT } from "../ui/styles/palette";
import { SOUNDS, soundCard, BACKLOG_WIRING, BACKLOG_SOUNDS, backlogCard, backlogMajor, CALLOUT_SOUNDS, CALLOUT_RANK, calloutCard, type AudioBus, type SoundCard } from "./catalog";
import { mmToU } from "../sim/fixed";
import { COMPONENT_SOUNDS, componentCard, componentId, formationSoundElement, IR_FILE } from "./skill-library";
import { BASE_CALLOUTS, SKILL_AUDIO, SKILL_SOUNDS, skillCard, type SkillCue, type SkillSoundRun } from "./skill-sounds";
import { subscribeViewSound, type ViewSoundCue } from "./skill-cues";

const UI_SOUNDS = ["ui-cursor-move", "ui-panel-open", "ui-panel-close", "ui-back", "ui-confirm", "ui-reject", "ui-notify", "ui-skill-ready", "reward-tally-tick"] as const;
export type UiSound = typeof UI_SOUNDS[number];
const PREVIEWS = { keyboard: "key-letter", effects: "kiem-auto", voice: "scribe-voice" } as const;
const UI_FILES = [...new Set([...UI_SOUNDS, ...Object.values(PREVIEWS)].flatMap(id =>
  (backlogCard(id) ?? soundCard(id))?.files ?? []))];

// Settings and the match have separate AudioContexts. A decode detaches its input,
// so share the small UI file reads per page and hand each decoder its own bytes.
const previews = new WeakMap<EventTarget, Map<string, Promise<ArrayBuffer>>>();
function soundBytes(file: string, owner: EventTarget | undefined, signal: AbortSignal): Promise<ArrayBuffer> {
  const read = async (signal?: AbortSignal) => {
    const response = await fetch(file, { signal });
    if (!response.ok) throw new Error(file);
    return response.arrayBuffer();
  };
  if (!owner || !UI_FILES.includes(file)) return read(signal);
  let files = previews.get(owner);
  if (!files) previews.set(owner, files = new Map());
  let bytes = files.get(file);
  if (!bytes) {
    bytes = read().catch(error => { files.delete(file); throw error; });
    files.set(file, bytes);
  }
  return bytes.then(data => data.slice(0));
}

/** Blocked events carry only a UID. Mirror the read-only nearest-live-seat selection. */
function blockedSeat(world: World | undefined, uid: number): number {
  const item = world?.talismans?.ground.find(drop => drop.uid === uid);
  if (!world || !item || world.cardOffer || !["warning", "wave", "lull", "boss"].includes(world.phase)) return -1;
  let seat = -1, nearest = mmToU(TALISMAN_RULES.pickup.attractMm) ** 2 + 1;
  for (let i = 0; i < world.seats.length; i += 1) {
    const hero = world.heroes?.[i], state = world.seats[i]!;
    if (!hero || item.leaveSeat === i || (state.downUntil >= 0 && world.tick < state.downUntil)) continue;
    const distance = (hero.x - item.x) ** 2 + (hero.z - item.z) ** 2;
    if (distance < nearest) { nearest = distance; seat = i; }
  }
  return seat;
}

const PROC_SOUNDS: Readonly<Partial<Record<CardId, string>>> = {
  "ember-ink": "proc-burn", "arcing-qi": "proc-chain", "storm-verse": "proc-chain",
  "rhythm-step": "proc-shield", "unbroken-barrier": "proc-shield", "golden-body-seal": "proc-shield", "eternal-flow": "proc-shield",
  "jade-dew": "proc-heal", "blood-drinker": "proc-heal", "rest-pavilion": "proc-heal",
  "scribes-blessing": "proc-scribes-blessing",
  "echo-thread": "proc-echo-thread", "scholars-echo": "proc-scholars-echo",
  "grand-lexicon": "proc-grand-lexicon", "shatter-armor": "proc-shatter-armor",
};

/** Telegraph defs (Lane 5 data ids) → the attack's sound. */
const TELEGRAPH_SOUNDS: Readonly<Record<string, string>> = {
  "nham-vien-throw-heart": "vien-throw",
  "nham-vien-throw-node": "vien-throw",
  "hoa-nha-dive-heart": "nha-dive",
  "hoa-nha-dive-node": "nha-dive",
  "thiet-giap-tru-ram": "tru-ram",
  "lang-dau-dan-howl": "general-howl",
  "vuong-goi-dan": "vuong-call",
  "vuong-vo-xe": "vuong-voxe",
  "vuong-thiet-boi-xung": "vuong-charge",
  // Xiangliu's wind-ups (no ground warning since 28/11): the bite's growl and lunge, the spit's heave and throw.
  "tuong-lieu-cuu-dau-kich": "vuong-voxe",
  "tuong-lieu-doc-cau": "vien-throw",
};

/** The generic cue of a skill-fx stage, for skills whose row in skill-sounds.ts does not answer. */
const STAGE_SOUNDS: Readonly<Record<string, string | null>> = {
  auto: "kiem-auto",
  volley: "kiem-volley",
  line: "kiem-line",
  "zone-open": null,
  "zone-close": null,
  ultimate: "kiem-ultimate",
  "frost-charge": "kiem-zone",
  "frost-launch": "kiem-line",
  "frost-fall": "kiem-line",
  "frost-impact": "kiem-volley",
  // Crescent Barrage plays its own takes on its own marks (crescent-w1.ts).
  "crescent-charge": null,
  "crescent-launch": null,
  "crescent-hit": null,
};

const speciesVoice = (id: string): string => id.includes("lang") ? "wolf" : id.includes("vien") ? "ape"
  : id.includes("tru") ? "boar" : id.includes("hoa-nha") ? "crow" : "rat";
const foe = (id: string): string => "foe-" + id;
const MECH_SOUND: Readonly<Record<string, string>> = {
  "phong-an-vong": "mech-seal-net-bind", "kiem-thung": "mech-sword-stake-slice", "loi-phu-tru": "mech-thunder-post-chain",
};

/** Existing stage actions keep their canonical ids; their recordings are resolved at the sink. */
const LEGACY_RECORDINGS: Readonly<Record<string, string>> = {
  "beast-hit-small": "foe-rat-hurt", "beast-hit-medium": "foe-ape-hurt", "death-chain": "foe-dissolve-chain",
  "beast-death-small": "foe-ink-dissolve", "beast-death-medium": "foe-ape-death",
  "lang-howl": "foe-wolf-howl", "lang-bite": "foe-wolf-bite", "nha-dive": "foe-crow-dive", "vien-throw": "foe-ape-throw",
  "tru-ram": "foe-boar-charge", "tru-capture": "foe-boar-ram", "elite-aura": "foe-elite-reveal", "general-howl": "foe-captain-howl",
  "vuong-roar": "foe-boss-entrance-roar", "vuong-voxe": "foe-boss-rend-windup", "vuong-charge": "foe-boss-charge-launch-clean",
  "vuong-pillar": "foe-boss-pillar-crash", "vuong-call": "foe-boss-summon-howl", "vuong-fall": "foe-boss-death",
  "ui-buy": "ui-shop-buy", "ui-sell": "ui-sell", "ui-reject": "ui-reject", "ui-panel": "ui-panel-open",
  "wave-warning": "world-wave-warning", "wave-end": "world-wave-clear", "heart-low": "world-heart-low-pulse",
  "node-off": "world-node-off", "node-on": "world-node-on",
};

/** xa108 callout cooldowns in sim ticks (60 Hz): k1 once per 4 s, dash once per 3 s; ult and twin every time. */
export const CALLOUT_COOLDOWN_TICKS: Readonly<Record<string, number>> = { "callout-k1": 240, "callout-dash": 180 };
/** Callouts duck the routine combat and enemy voices to this level while the line sounds. */
export const CALLOUT_DUCK = .7;

/** The skill a cast used; loadouts and records from before the four slots name it by its slot. */
function castSkill(event: Extract<SimEvent, { type: "cast" }>, world: World | undefined): SkillId | BaseSkillId | undefined {
  if (event.skill !== undefined) return event.skill;
  return typeof event.slot === "number" ? skillIn(world?.seats[event.seat]?.loadout ?? {}, event.slot)?.id : undefined;
}

/** The callout an existing event asks for, own seat only (xa108; no new SimEvent). */
export function calloutFor(event: SimEvent, seat: number, world?: World): string | null {
  if (event.type === "skill-fx") return event.seat === seat && event.stage === "ultimate" ? "callout-ult" : null;
  if (event.type !== "cast" || event.seat !== seat || event.state !== "resolved") return null;
  // Song Long has no event of its own: a resolved ô 2 Cast while the twin-pearl trial holds ô 2.
  if (event.slot === 2 && world?.skills?.twinPearl !== undefined) return "callout-twin";
  const skill = castSkill(event, world);
  return SKILL_AUDIO[skill as SkillId]?.callout ?? BASE_CALLOUTS[skill as BaseSkillId] ?? null;
}

/** The sound id an event asks for, for this machine's `seat` (null: none). Own actions only for key and skill sounds. */
export function soundFor(event: SimEvent, seat: number, world?: World): string | null {
  switch (event.type) {
    case "still-mind":
      if (event.seat !== seat) return null;
      return event.stage === "layer"
        ? (event.layers >= 1 && event.layers <= 3 ? "still-mind-layer-" + event.layers : null)
        : "still-mind-" + event.stage;
    case "slot-unlocked":
    case "slot-upgraded":
    case "slot-maxed":
      return event.seat === seat ? event.type : null;
    case "talisman-drop": return "talisman-drop-" + event.tier;
    case "talisman-consumed": return event.seat === seat ? "talisman-seal" : null;
    case "talisman-pickup":
    case "talisman-swap": return event.seat === seat ? "talisman-pickup" : null;
    case "talisman-blocked": return blockedSeat(world, event.uid) === seat ? "talisman-pouch-full" : null;
    case "realm-open": return "realm-open";
    case "realm-close": return event.grade === "backlash" ? "backlash" : "grade-" + (event.grade === "heaven-sent" ? "heaven" : event.grade);
    case "talisman-seal":
    case "talisman-burn": return event.seat === seat ? event.type : null;
    case "card-offer":
      if (event.seat !== seat) return null;
      return "card-reveal-" + (event.ids.some(id => cardDefsFor(world ?? { header: { mode: "survival", skillMode: "talisman" } })[id]?.rarity === "legendary") ? "legendary"
        : event.ids.some(id => cardDefsFor(world ?? { header: { mode: "survival", skillMode: "talisman" } })[id]?.rarity === "rare") ? "rare" : "common");
    case "card-pick":
    case "card-renew":
    case "card-pass":
      return event.seat === seat ? event.type : null;
    case "card-proc":
      return event.seat === seat ? PROC_SOUNDS[event.kind] ?? null : null;
    case "golden-progress":
      if (event.seat !== seat || event.result === "back") return null;
      return event.result === "right" ? "key-letter" : "key-wrong";
    case "word-progress":
      if (event.seat !== seat) return null;
      if (event.result === "lock") return "key-lock";
      if (event.result === "advance") return "key-letter";
      if (event.result === "done") return "key-word";
      if (event.result === "wrong" || event.result === "stray") return "key-wrong";
      return null;
    case "word-complete":
      return event.seat === seat ? "key-word" : null;
    case "skill-fx":
      return event.seat === seat ? (STAGE_SOUNDS[event.stage] ?? null) : null;
    case "cast":
      return event.seat === seat && event.state === "resolved" ? SKILL_AUDIO[castSkill(event, world) as SkillId]?.castCue ?? null : null;
    case "ward":
      if (event.seat !== seat) return null;
      // Sword Ward r16 (20/12): the start plays the lab's takes (sword-guard-r16.ts); each block keeps its own cue.
      return event.stage === "block" ? "kiem-ward-block" : null;
    case "hit": {
      const beast = world?.beasts.list[event.beast.slot];
      if (beast?.serial === event.beast.serial) {
        if (beast.boss) return foe("boss-hit-heavy");
        if (beast.elite || beast.general) return foe("elite-hit");
        return foe(speciesVoice(beast.species) + (event.tier >= 3 ? "-hurt-heavy" : "-hurt"));
      }
      const big = beast !== undefined && (beast.tier === "medium" || beast.tier === "general" || beast.tier === "boss");
      return big ? "beast-hit-medium" : "beast-hit-small";
    }
    case "death": {
      const beast = world?.beasts.list[event.beast.slot];
      if (beast?.serial === event.beast.serial) {
        if (beast.boss) return foe("boss-death");
        if (beast.general) return foe("captain-death");
        if (beast.elite) return foe("elite-death");
        return foe(speciesVoice(event.species) + "-death");
      }
      if (event.species === "thiet-boi-lang-vuong") return "vuong-fall";
      return event.tier >= 3 ? "beast-death-medium" : "death-chain";
    }
    case "spawn": {
      const beast = world?.beasts.list[event.beast.slot];
      if (beast?.serial === event.beast.serial) {
        if (beast.boss) return foe("boss-entrance-roar");
        if (beast.general) return foe("captain-" + speciesVoice(event.species) + "-call");
        if (event.elite) return foe("elite-" + speciesVoice(event.species) + "-roar");
        return foe(event.summoned ? "captain-summon-arrive" : speciesVoice(event.species) + "-spawn");
      }
      return event.elite !== null ? "elite-aura" : null;
    }
    case "telegraph":
      // Xiangliu already emits its release/contact sounds from the view; retain its own wind-up there too.
      if (event.def.startsWith("tuong-lieu-")) return null;
      if (event.stage === "cancel") return foe("attack-cancelled");
      if (event.stage === "strike") return foe(event.def === "vuong-goi-dan" ? "boss-summon-howl"
        : event.def === "lang-dau-dan-howl" ? "captain-howl" : event.def === "vuong-vo-xe" ? "boss-rend-strike"
        : event.def === "vuong-thiet-boi-xung" ? "boss-charge-impact" : "strike-" + (event.shape === "cell" ? "circle" : event.shape));
      return TELEGRAPH_SOUNDS[event.def] ?? foe("telegraph-" + (event.shape === "cell" ? "circle" : event.shape));
    case "posture": {
      if (event.stage !== "break") return null;
      const beast = world?.beasts.list[event.beast.slot];
      return foe(beast?.boss ? "boss-stagger" : beast?.elite === "thiet-bi" ? "elite-armor-break" : "elite-stagger");
    }
    case "word-assigned":
      return event.seat === seat && event.kind === "seal" ? foe(world?.beasts.list[event.beast?.slot ?? -1]?.boss ? "boss-seal-appear" : "elite-seal-appear") : null;
    case "hero-strike": return event.seat === seat ? foe(speciesVoice(event.species) === "ape" ? "ape-rock-hit" : speciesVoice(event.species) === "boar" ? "boar-ram" : speciesVoice(event.species) === "crow" ? "crow-dive-hit" : speciesVoice(event.species) + (speciesVoice(event.species) === "wolf" ? "-bite" : "-gnaw")) : null;
    case "formation":
      if (event.what === "heart") return "heart-hit";
      if (event.what === "node-off") return "node-off";
      return "node-on";
    case "pillar":
      return "vuong-pillar";
    case "phase":
      if (event.phase === "warning") return "wave-warning";
      if (event.phase === "boss") return "vuong-roar";
      return null;
    case "victory": return "reward-tally-total";
    case "wave-start": return "ui-countdown-go";
    case "wave-end":
      return "wave-end";
    case "mechanism":
      if (event.stage === "trigger") return MECH_SOUND[event.mech] ?? null;
      if (event.stage === "built") return "ui-place-mechanism";
      if (event.stage === "upgraded") return "ui-upgrade";
      if (event.stage === "sold") return "ui-sell";
      return null;
    case "linh-sa":
      return event.seat !== seat ? null : event.reason === "buy" ? "ui-buy"
        : event.reason === "wave-end" ? "reward-linh-sa-burst" : event.reason === "kill" ? "reward-linh-sa-pickup" : null;
    case "rejected":
      return "ui-reject";
    default:
      return null;
  }
}

export interface MixerStats {
  /** Requests, voices it would have started, requests dropped by the limits. */
  requested: number;
  voiced: number;
  dropped: number;
  readonly byBus: Record<AudioBus, number>;
}

interface Voice {
  card: SoundCard;
  until: number;
  stop?: AudioPlayback;
  tag?: "scribe" | "letter";
}

export type AudioPlayback = (() => void) & {
  readonly endTime?: number;
  readonly delayMs?: number;
  readonly durationMs?: number;
  readonly isPending?: () => boolean;
  readonly isActive?: () => boolean;
};
export interface AudioPlayOptions {
  readonly shortTail?: boolean;
  readonly fadeSeconds?: number;
  readonly delaySeconds?: number;
  readonly after?: AudioPlayback;
  readonly tag?: "scribe" | "letter";
  readonly bus?: AudioBus;
  readonly gainDb?: number;
  readonly rate?: number;
  readonly duration?: number;
  readonly offset?: number;
  readonly send?: number;
  readonly major?: boolean;
  /** Duck routine voices to this level for the cue's length (xa108 callouts). */
  readonly duck?: number;
}
export type SoundLevels = Pick<SettingsV1, "master" | "muted" | "music" | "effects" | "keyboardVolume" | "voice" | "ui">;
export const DEFAULT_SOUND_LEVELS: SoundLevels = { master: 100, muted: false, music: 100, effects: 100, keyboardVolume: 100, voice: 100, ui: 100 };
export function busLevel(levels: SoundLevels, bus: AudioBus): number {
  const group = bus === "music" ? levels.music : bus === "typing" ? levels.keyboardVolume
    : bus === "pronunciation" ? levels.voice : bus === "ui" ? levels.ui : levels.effects;
  return levels.muted ? 0 : levels.master * group / 10000;
}

export interface CardAudio {
  preloadSkills?(skills: Iterable<SkillId>): Promise<void>;
  preloadBoss?(): Promise<void>;
  preload(): void;
  play(card: SoundCard, options?: AudioPlayOptions): AudioPlayback | undefined;
  setRealmOpen?(open: boolean): void;
  setLevels?(levels: SoundLevels): void;
  setBusMuted?(id: "typing", muted: boolean): void;
  dispose(): void;
}

// Whole casts only. These four approved mixes share takes with other skills.
export const CAST_TRIM_DB: Readonly<Partial<Record<SkillId, number>>> = {
  "lac-kiem-tran": -2, "hoi-kiem-ho-than": -2, "frost-lance": -2, "van-kiem": 2,
};

const DUCKED_BUSES: readonly AudioBus[] = ["world", "enemies", "allies", "formation"];
const COMBAT_BUSES: readonly AudioBus[] = [...DUCKED_BUSES, "self"];
const ROUTINE_BUSES: readonly AudioBus[] = [...COMBAT_BUSES, "ambience", "music"];
const ALERTS = new Set([
  "heart-low", "vuong-roar", "vuong-call", "vuong-voxe", "vuong-charge",
  "foe-boss-entrance-roar", "foe-boss-phase-shockwave", "foe-boss-phase2-roar",
  "foe-boss-phase3-frenzy", "foe-boss-summon-howl", "foe-boss-seal-appear",
]);

/** File-backed one-shots only. Only the small UI library waits for unlock, for at most 200 ms. */
export class RecordedCardAudio implements CardAudio {
  /** Optional dev capture evidence; absent during normal play. */
  onTake?: (take: { file: string; at: number; rate: number; gain: number; duration: number; bus: AudioBus; major: boolean }) => void;
  private context: AudioContext | null = null;
  private loading = false;
  private raw?: Map<string, Promise<ArrayBuffer | undefined>>;
  private readonly waiting = new Set<() => void>();
  private loadSkillFiles?: (skills: Iterable<SkillId>) => Promise<void>;
  async preloadSkills(skills: Iterable<SkillId>): Promise<void> { await this.loadSkillFiles?.(skills); }
  private loadBossFiles?: () => Promise<void>;
  private bossFiles?: Promise<void>;
  preloadBoss(): Promise<void> { return this.bossFiles ??= this.loadBossFiles?.() ?? Promise.resolve(); }
  private disposed = false;
  private readonly abort = new AbortController();
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly letterPeaks = new Map<string, number>();
  private readonly last = new Map<string, string>();
  private readonly stops = new Set<() => void>();
  private readonly buses = new Map<AudioBus, GainNode>();
  private readonly wetBuses = new Map<AudioBus, GainNode>();
  private readonly routineVoices = new Map<GainNode, { level: number; end: number }>();
  private majorUntil = 0;
  private voiceUntil = 0;
  private voiceDuck = 1;
  private realmOpen = false;
  private typingMuted = false;
  private levels = DEFAULT_SOUND_LEVELS;
  private masterGate: GainNode | null = null;
  private combat?: { dry: GainNode; send: GainNode };
  private letterBus: GainNode | null = null;
  private output: AudioNode | null = null;
  private wet: AudioNode | null = null;
  private readonly graph: AudioNode[] = [];
  constructor(
    private readonly makeContext = (): AudioContext | null => typeof AudioContext === "undefined" ? null : new AudioContext(),
    private readonly gestures: EventTarget | undefined = typeof window === "undefined" ? undefined : window,
    private readonly random: () => number = Math.random,
    private readonly deferBoss = false,
    private readonly uiFiles?: readonly string[],
  ) {
    gestures?.addEventListener("keydown", this.unlock, true);
    gestures?.addEventListener("pointerdown", this.unlock, true);
    if (uiFiles) gestures?.addEventListener("click", this.unlock, true);
  }
  private readonly unlock = (): void => {
    if (this.disposed) return;
    if (this.uiFiles && !this.context) this.open();
    const ctx = this.context;
    if (ctx && ctx.state !== "running" && ctx.state !== "closed") {
      void ctx.resume().then(() => this.flushWaiting()).catch(() => {});
    }
  };
  preload(): void {
    if (this.loading || this.disposed || this.raw) return;
    if (!this.uiFiles) return this.open();
    // Idle work only reads bytes. The first input may arrive before idle.
    this.raw = new Map(this.uiFiles.map(file => [file, soundBytes(file, this.gestures, this.abort.signal).catch(() => undefined)]));
  }
  private open(): void {
    if (this.uiFiles) this.preload();
    try { this.context = this.makeContext(); } catch { return; }
    const context = this.context;
    if (!context) return;
    this.loading = true;
    this.output = context.destination;
    if (typeof context.createWaveShaper === "function") {
      this.masterGate = context.createGain();
      this.masterGate.gain.value = this.levels.muted || this.levels.master === 0 ? 0 : 1;
      this.masterGate.connect(context.destination);
      this.graph.push(this.masterGate);
      const guard = context.createWaveShaper(), ceiling = context.createGain();
      const curve = new Float32Array(65537);
      for (let i = 0; i < curve.length; i++) { const x = i / (curve.length - 1) * 2 - 1; curve[i] = Math.max(-.82, Math.min(.82, x)); }
      guard.curve = curve; guard.oversample = "4x"; ceiling.gain.value = .94;
      guard.connect(ceiling); ceiling.connect(this.masterGate); this.output = guard; this.graph.push(guard, ceiling);
    }
    if (this.raw) {
      for (const [file, bytes] of this.raw) {
        void bytes.then(async data => {
          if (!data || this.disposed) return;
          const buffer = await context.decodeAudioData(data);
          if (this.disposed) return;
          this.buffers.set(file, buffer);
          this.flushWaiting();
        }).catch(() => { /* A missing take stays silent. */ });
      }
      this.raw = undefined;
      return;
    }
    if (this.masterGate) {
      const pre = context.createDelay(), hp = context.createBiquadFilter(), lp = context.createBiquadFilter();
      const convolver = context.createConvolver(), level = context.createGain();
      pre.delayTime.value = .025; hp.type = "highpass"; hp.frequency.value = 200;
      lp.type = "lowpass"; lp.frequency.value = 6500; level.gain.value = .7;
      pre.connect(hp); hp.connect(convolver); convolver.connect(lp); lp.connect(level); level.connect(this.output);
      this.wet = pre; this.graph.push(pre, hp, convolver, lp, level);
      // One envelope across combat, including major hits. Keep the mixer levels,
      // the Realm and the per-voice callout automation independent of it.
      const dry = context.createGain(), send = context.createGain();
      dry.connect(this.output); send.connect(pre);
      this.combat = { dry, send }; this.graph.push(dry, send);
      void fetch(IR_FILE, { signal: this.abort.signal }).then(r => r.arrayBuffer()).then(b => context.decodeAudioData(b)).then(b => { if (!this.disposed) convolver.buffer = b; }).catch(() => {});
    }
    const letterFiles = new Set(LETTER_SOUNDS.flatMap(card => card.files ?? []));
    const paths = (card: SoundCard) => [...card.files ?? [], ...card.shortFiles ?? []];
    // Standalone players have no match loadout. The game supplies its rows below.
    const files = new Set([...SOUNDS, ...COMPONENT_SOUNDS, ...BACKLOG_SOUNDS, ...CALLOUT_SOUNDS,
      ...(this.deferBoss ? [] : SKILL_SOUNDS)].flatMap(paths));
    const load = (file: string) => soundBytes(file, this.gestures, this.abort.signal).then(async bytes => {
        const buffer = await context.decodeAudioData(bytes);
        if (!this.disposed) {
          this.buffers.set(file, buffer);
          if (letterFiles.has(file)) {
            let peak = 0;
            for (let c = 0; c < buffer.numberOfChannels; c++) {
              const samples = buffer.getChannelData(c);
              for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]!));
            }
            this.letterPeaks.set(file, peak);
          }
        }
      }).catch(() => { /* Missing media stays silent; there is no synthesized substitute. */ });
    if (!this.deferBoss) {
      for (const file of files) void load(file);
      return;
    }
    // Keep the network queue short so hundreds of takes cannot get ahead of
    // the stage, selected modules or model maps. Shared takes decode only once.
    const jobs = new Map<string, Promise<void>>();
    const enqueue = (file: string) => {
      let job = jobs.get(file);
      if (!job) { job = load(file); jobs.set(file, job); }
      return job;
    };
    const batch = async (list: Iterable<string>) => {
      const queue = [...new Set(list)].values();
      const next = async () => {
        for (const file of queue) {
          if (this.disposed) return;
          await enqueue(file);
        }
      };
      await Promise.all(Array.from({ length: 12 }, next));
    };
    const late: string[] = [], early: string[] = [];
    for (const file of files) (/boss|xiangliu|taotie/.test(file) ? late : early).push(file);
    this.loadBossFiles = () => batch(late);
    this.loadSkillFiles = skills => batch([...skills].flatMap(id => SKILL_AUDIO[id].sounds.flatMap(paths)));
    void batch(early);
  }
  private bus(id: AudioBus): GainNode {
    let bus = this.buses.get(id);
    if (!bus) {
      bus = this.context!.createGain();
      bus.gain.value = this.levelFor(id);
      bus.connect(this.combat && COMBAT_BUSES.includes(id) ? this.combat.dry : this.output ?? this.context!.destination);
      this.buses.set(id, bus);
    }
    return bus;
  }
  private levelFor(id: AudioBus): number {
    return busLevel(this.levels, id) * (id === "typing" && this.typingMuted ? 0 : 1)
      * (this.realmOpen && DUCKED_BUSES.includes(id) ? .5 : 1);
  }
  setLevels(levels: SoundLevels): void {
    this.levels = { ...levels };
    this.updateLevels();
  }
  private updateLevels(): void {
    if (!this.context || this.disposed) return;
    if (this.masterGate) this.masterGate.gain.value = this.levels.muted || this.levels.master === 0 ? 0 : 1;
    for (const buses of [this.buses, this.wetBuses]) for (const [id, node] of buses) {
      node.gain.cancelScheduledValues(this.context.currentTime);
      node.gain.value = this.levelFor(id);
    }
  }
  setBusMuted(id: "typing", muted: boolean): void {
    this.typingMuted = muted;
    const node = this.buses.get(id);
    if (node && this.context) {
      node.gain.cancelScheduledValues(this.context.currentTime);
      node.gain.setTargetAtTime(this.levelFor(id), this.context.currentTime, .01);
    }
  }
  setRealmOpen(open: boolean): void {
    this.realmOpen = open;
    if (!this.context || this.disposed) return;
    for (const id of DUCKED_BUSES) {
      for (const node of [this.bus(id), this.wetBuses.get(id)]) if (node) {
        node.gain.cancelScheduledValues(this.context.currentTime);
        node.gain.setTargetAtTime(this.levelFor(id), this.context.currentTime, .08);
      }
    }
  }
  private flushWaiting(): void {
    for (const play of this.waiting) play();
  }
  private waitForUi(card: SoundCard, options: AudioPlayOptions): AudioPlayback {
    const deadline = performance.now() + 200;
    let started: AudioPlayback | undefined;
    const cancel = () => { clearTimeout(timer); this.waiting.delete(tryPlay); };
    const tryPlay = () => {
      if (this.disposed || performance.now() > deadline) return cancel();
      if (this.context?.state !== "running" || !card.files?.some(file => this.buffers.has(file))) return;
      cancel();
      if (this.levelFor(card.bus) > 0) started = this.play(card, options);
    };
    const timer = setTimeout(cancel, 200);
    this.waiting.add(tryPlay);
    return Object.assign(() => { cancel(); started?.(); }, {
      isActive: () => this.waiting.has(tryPlay) || !!started?.isActive?.(),
    });
  }
  play(card: SoundCard, options: AudioPlayOptions = {}): AudioPlayback | undefined {
    const context = this.context;
    if (this.disposed || card.silent || !context) return;
    if (this.uiFiles) {
      if (!this.levelFor(card.bus)) return;
      if (context.state !== "running" || !card.files?.some(file => this.buffers.has(file))) return this.waitForUi(card, options);
    }
    if (context.state !== "running") return;
    const pool = options.shortTail && card.shortFiles ? card.shortFiles : card.files;
    const files = pool?.filter(file => this.buffers.has(file)) ?? [];
    if (!files.length) return;
    const poolId = card.id + (options.shortTail && card.shortFiles ? ":short" : "");
    const candidates = files.length > 1 ? files.filter(file => file !== this.last.get(poolId)) : files;
    const file = candidates[Math.min(candidates.length - 1, Math.floor(this.random() * candidates.length))]!;
    this.last.set(poolId, file);
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = this.buffers.get(file)!;
    const [low, high] = card.pitch ?? [.97, 1.03];
    source.playbackRate.value = (options.rate ?? 1) * (low + this.random() * (high - low));
    // Tiny source offsets vary the recorded texture without moving input feedback later.
    const offset = options.offset ?? (file.includes("/realm/") ? this.random() * Math.min(.003, source.buffer.duration * .01) : 0);
    const when = Math.max(context.currentTime, options.after?.endTime ?? context.currentTime) + (options.delaySeconds ?? 0);
    const sourceDuration = Math.min(source.buffer.duration - offset, options.duration ?? Infinity);
    const duration = sourceDuration / source.playbackRate.value;
    gain.gain.value = 10 ** (((card.gainDb ?? 0) + (options.gainDb ?? 0)) / 20);
    // Three letter sources sum to at most -26.46 dBFS, below even the quietest
    // recorded completion key (-19.9 dBTP at its runtime trim) by over 6 dB.
    if (options.tag === "letter") {
      const peak = this.letterPeaks.get(file) ?? 1;
      gain.gain.value = Math.min(gain.gain.value, 10 ** (-36 / 20) / Math.max(peak, 1e-9));
    }
    if ((options.duration !== undefined || options.fadeSeconds) && gain.gain.setValueAtTime) {
      const level = gain.gain.value, fade = Math.min(duration / 2, options.fadeSeconds ?? .025);
      gain.gain.setValueAtTime(options.fadeSeconds ? 0 : level, when);
      if (options.fadeSeconds) gain.gain.linearRampToValueAtTime(level, when + fade);
      gain.gain.setValueAtTime(level, when + Math.max(fade, duration - fade));
      gain.gain.linearRampToValueAtTime(0, when + duration);
    }
    const busId = options.bus ?? card.bus;
    const correctKey = card.id === "key-letter" || card.id === "key-lock" || card.id === "key-word";
    const alert = ALERTS.has(card.id);
    // Keep the warnings out of their own duck, including the two enemy-bus cues.
    // Both destinations use the effects slider. Major and voice rules still use busId.
    const destination = alert && busId === "enemies" ? "warnings" : busId;
    if (this.combat && this.levelFor(busId) > 0 && (correctKey || alert)) {
      // A second key renews the 100 ms window without stacking another 3 dB.
      for (const { gain: level } of [this.combat.dry, this.combat.send]) {
        level.cancelScheduledValues(when);
        level.setTargetAtTime(10 ** (-3 / 20), when, .002);
        level.setTargetAtTime(1, when + .1, .018);
      }
    }
    if (options.duck !== undefined) {
      // A spoken callout holds the routine mix down for its whole line, then lets it recover.
      this.voiceUntil = Math.max(this.voiceUntil, when + duration); this.voiceDuck = options.duck;
      for (const [node, voice] of this.routineVoices) {
        node.gain.cancelScheduledValues(when); node.gain.setTargetAtTime(voice.level * options.duck, when, .02);
        if (voice.end > this.voiceUntil) node.gain.setTargetAtTime(voice.level, this.voiceUntil, .12);
      }
    } else if (options.major) {
      this.majorUntil = Math.max(this.majorUntil, when + .22);
      for (const [node, voice] of this.routineVoices) {
        node.gain.cancelScheduledValues(when); node.gain.setTargetAtTime(voice.level * .6, when, .01);
        if (voice.end > this.majorUntil) node.gain.setTargetAtTime(voice.level, this.majorUntil, .1);
      }
    } else if (ROUTINE_BUSES.includes(busId)) {
      const level = gain.gain.value;
      this.routineVoices.set(gain, { level, end: when + duration });
      if (when < this.majorUntil) {
        gain.gain.setValueAtTime(level * .6, when);
        if (when + duration > this.majorUntil) gain.gain.setTargetAtTime(level * (this.majorUntil < this.voiceUntil ? this.voiceDuck : 1), this.majorUntil, .1);
      } else if (when < this.voiceUntil) gain.gain.setValueAtTime(level * this.voiceDuck, when);
      if (when < this.voiceUntil && when + duration > this.voiceUntil) gain.gain.setTargetAtTime(level, this.voiceUntil, .12);
    }
    this.onTake?.({ file, at: when, rate: source.playbackRate.value, gain: gain.gain.value, duration, bus: busId, major: options.major ?? false });
    source.connect(gain);
    if (options.tag === "letter") {
      if (!this.letterBus) { this.letterBus = context.createGain(); this.letterBus.connect(this.bus("typing")); }
      const duck = this.letterBus.gain;
      duck.cancelScheduledValues(when);
      duck.setTargetAtTime(.7, when, .005);
      duck.setTargetAtTime(1, when + .07, .05);
      gain.connect(this.letterBus);
    } else gain.connect(this.bus(destination));
    const send = this.wet && (options.send ?? 0) > 0 ? context.createGain() : undefined;
    if (send) {
      let wetBus = this.wetBuses.get(destination);
      if (!wetBus) {
        wetBus = context.createGain();
        wetBus.gain.value = this.levelFor(destination);
        wetBus.connect(this.combat && COMBAT_BUSES.includes(destination) ? this.combat.send : this.wet!);
        this.wetBuses.set(destination, wetBus);
      }
      send.gain.value = options.send!; gain.connect(send); send.connect(wetBus);
    }
    let ended = false;
    const cleanup = () => { if (ended) return; ended = true; this.routineVoices.delete(gain); source.disconnect(); gain.disconnect(); send?.disconnect(); this.stops.delete(stop); };
    const stop: AudioPlayback = Object.assign(() => { if (!ended) { source.stop(); cleanup(); } }, {
      endTime: when + duration, delayMs: (when - context.currentTime) * 1000, durationMs: duration * 1000,
      isPending: () => !ended && when > context.currentTime,
      isActive: () => !ended && context.currentTime < when + duration,
    });
    source.onended = cleanup;
    this.stops.add(stop);
    if (options.duration !== undefined) source.start(when, offset, sourceDuration);
    else if (file.includes("/realm/") || offset) source.start(when, offset);
    else source.start(when);
    return stop;
  }
  dispose(): void {
    this.setRealmOpen(false);
    this.disposed = true;
    this.abort.abort();
    this.raw = undefined;
    this.flushWaiting();
    if (this.uiFiles) this.gestures?.removeEventListener("click", this.unlock, true);
    this.gestures?.removeEventListener("keydown", this.unlock, true);
    this.gestures?.removeEventListener("pointerdown", this.unlock, true);
    for (const stop of this.stops) stop();
    for (const bus of this.buses.values()) bus.disconnect();
    for (const bus of this.wetBuses.values()) bus.disconnect();
    this.wetBuses.clear();
    for (const node of this.graph) node.disconnect();
    this.graph.length = 0; this.combat = undefined; this.wet = this.output = null;
    this.letterBus?.disconnect(); this.letterBus = null;
    this.buses.clear();
    this.buffers.clear(); this.letterPeaks.clear();
    if (this.context && this.context.state !== "closed") void this.context.close().catch(() => {});
  }
}

/**
 * Bounded requests and optional recorded playback, retaining the M0a headless
 * counters. `play` reports admission to the mixer, even when media is unavailable.
 */
export class SilentMixer {
  readonly stats: MixerStats;
  /** The last 64 voiced ids (newest last). */
  readonly log: string[] = [];
  private readonly voices: Voice[] = [];
  private readonly recent = new Map<string, number[]>();
  lastPlayback: AudioPlayback | undefined;

  constructor(readonly maxVoices: number = AUDIO.voices, private readonly audio?: CardAudio) {
    const byBus = {} as Record<AudioBus, number>;
    for (const bus of AUDIO.buses) byBus[bus] = 0;
    this.stats = { requested: 0, voiced: 0, dropped: 0, byBus };
  }

  /** Voices the mixer holds at `nowMs`. */
  active(nowMs: number): number {
    this.expire(nowMs);
    return this.voices.length;
  }

  play(id: string, nowMs: number, options: AudioPlayOptions = {}): boolean {
    this.lastPlayback = undefined;
    const legacy = soundCard(id), recorded = backlogCard(LEGACY_RECORDINGS[id] ?? id);
    const original = recorded ? { ...recorded, id, ...(legacy ? { bus: legacy.bus, priority: legacy.priority } : {}) } : legacy ?? componentCard(id) ?? letterSoundCard(id) ?? calloutCard(id) ?? skillCard(id);
    const card = original ? { ...original, bus: options.bus ?? original.bus, priority: options.major ? 2 as const : options.bus === "formation" ? 6 as const : original.priority } : undefined;
    this.stats.requested += 1;
    if (card === undefined) {
      this.stats.dropped += 1;
      return false;
    }
    // One sound ≤ AUDIO.perSoundPer100Ms times in any 100 ms.
    const times = this.recent.get(id) ?? [];
    while (times.length > 0 && nowMs - times[0]! >= 100) times.shift();
    if (times.length >= AUDIO.perSoundPer100Ms) {
      this.stats.dropped += 1;
      return false;
    }
    this.expire(nowMs);
    // Routine enemy voices cannot fill the global pool with overlapping roars and hurts.
    const enemies = this.voices.filter(voice => voice.card.bus === "enemies" && voice.card.priority >= 4);
    if (card.bus === "enemies" && card.priority >= 4 && enemies.length >= 4) {
      this.voices.splice(this.voices.indexOf(enemies[0]!), 1)[0]?.stop?.();
      this.stats.dropped += 1;
    }
    // Letter layers never steal a key voice; when full, drop the optional layer.
    if (options.tag === "letter" && this.voices.filter(voice => voice.tag === "letter").length >= 3) {
      this.stats.dropped += 1;
      return false;
    }
    // The typing bus always gives its oldest voice to the newest input (UX8).
    const typing = this.voices.filter(voice => voice.card.bus === "typing" && voice.tag !== "letter");
    if (card.bus === "typing" && options.tag !== "letter" && typing.length >= 8) {
      this.voices.splice(this.voices.indexOf(typing[0]!), 1)[0]?.stop?.();
      this.stats.dropped += 1;
    }
    if (this.voices.length >= this.maxVoices) {
      // Full: the lowest priority (highest number) voice gives way to a more important sound, or the new one is dropped.
      let worst = 0;
      for (let k = 1; k < this.voices.length; k += 1) if (this.voices[k]!.card.priority > this.voices[worst]!.card.priority) worst = k;
      const replaceTyping = card.bus === "typing" && this.voices[worst]!.card.bus === "typing"
        && this.voices[worst]!.card.priority === card.priority;
      if (this.voices[worst]!.card.priority <= card.priority && !replaceTyping) {
        this.stats.dropped += 1;
        return false;
      }
      this.voices.splice(worst, 1)[0]?.stop?.();
      this.stats.dropped += 1;
    }
    times.push(nowMs);
    this.recent.set(id, times);
    const stop = this.audio?.play(card, options);
    this.lastPlayback = stop;
    this.voices.push({ card, until: nowMs + (stop?.delayMs ?? (options.delaySeconds ?? 0) * 1000)
      + (stop?.durationMs ?? (options.shortTail ? card.shortLengthMs ?? card.lengthMs : card.lengthMs) / (card.silent ? 1 : .97)), stop, tag: options.tag });
    this.stats.voiced += 1;
    this.stats.byBus[card.bus] += 1;
    this.log.push(id);
    if (this.log.length > 64) this.log.shift();
    return true;
  }

  private expire(nowMs: number): void {
    for (let k = this.voices.length - 1; k >= 0; k -= 1) {
      const voice = this.voices[k]!;
      // Audio time pauses with the device; wall time must not cut an active recording early.
      const expired = voice.stop?.isActive ? !voice.stop.isActive() : voice.until <= nowMs;
      if (expired) this.voices.splice(k, 1)[0]?.stop?.();
    }
  }
  cancelScribe(): void {
    for (let k = this.voices.length - 1; k >= 0; k -= 1) {
      const voice = this.voices[k]!;
      if (voice.tag === "scribe" && (!voice.stop || voice.stop.isPending?.())) this.voices.splice(k, 1)[0]?.stop?.();
    }
  }
  /** Cuts the match's voices; `keep` names those that ring out over the results. */
  clear(keep?: ReadonlySet<AudioPlayback>): void {
    for (let i = this.voices.length - 1; i >= 0; i--) {
      const voice = this.voices[i]!;
      if (voice.stop && keep?.has(voice.stop)) continue;
      if (voice.card.bus !== "music" && voice.card.bus !== "ui") this.voices.splice(i, 1)[0]?.stop?.();
    }
  }
  dispose(): void {
    for (const voice of this.voices) voice.stop?.();
    this.voices.length = 0;
    this.lastPlayback = undefined;
    this.recent.clear();
  }
}

export interface SoundHooks extends Presenter {
  preloadSkills?(world: World): Promise<void>;
  preloadBoss?(): Promise<void>;
  /** Cuts the match's sounds. `wonAtTick` (the last tick that ran): an ice rain whose finishing blow has landed rings out. */
  clear(wonAtTick?: number): void;
  readonly mixer: SilentMixer;
  setLevels(levels: SoundLevels): void;
  preview(group: string): void;
  setBusMuted(id: "typing", muted: boolean): void;
  /** View-owned card letters use the existing typing ids, without a sim key event. */
  typedCardLetter(wrong?: boolean): void;
  playTrialKey(): void;
  playTrialError(): void;
  playTrialTick(): void;
  playTrialBackspace(): void;
  playTrialSubmit(): void;
  playScribeVoice(): void;
  /** UI actions play immediately, including while the simulation is paused. */
  playUi(id: UiSound): void;
  /** Called once when an accepted visual letter departure starts. */
  playLetterEffect(effect: LetterEffectSetting): void;
}

export interface SoundHooksOptions {
  readonly deferBoss?: boolean;
  readonly seat?: number;
  /** AUDIO.voices (32), or AUDIO.voicesLow (16) at Low. */
  readonly voices?: number;
  /** A recorded-file sink; false keeps headless measurements silent. */
  readonly audio?: CardAudio | false;
  readonly levels?: SoundLevels;
  readonly keySounds?: boolean;
  readonly reduced?: () => boolean;
}

function playPreview(mixer: SilentMixer, group: string): void {
  if (group === "music") return; // No music recording is currently staged.
  const id = group === "keyboard" || group === "effects" || group === "voice" ? PREVIEWS[group] : "ui-confirm";
  mixer.play(id, performance.now(), group === "voice" ? { bus: "pronunciation" } : {});
}

/** App lifetime, independent of match presenters and view sound subscriptions. */
export function createUiAudio(win: Window, levels: SoundLevels, keySounds: boolean, reduced: () => boolean) {
  const audio = new RecordedCardAudio(undefined, win, undefined, false, UI_FILES);
  const mixer = new SilentMixer(8, audio);
  audio.setLevels(levels);
  audio.setBusMuted("typing", !keySounds);
  const preload = () => audio.preload();
  const idle = win.requestIdleCallback?.(preload);
  const fallback = idle === undefined ? setTimeout(preload, 500) : undefined;
  return {
    mixer,
    playUi(id: UiSound) { mixer.play(id, performance.now(), { gainDb: reduced() ? -6 : 0 }); },
    preview(group: string) { playPreview(mixer, group); },
    setLevels(next: SoundLevels) { audio.setLevels(next); },
    setBusMuted(id: "typing", muted: boolean) { audio.setBusMuted(id, muted); },
    dispose() {
      if (idle !== undefined) win.cancelIdleCallback(idle);
      clearTimeout(fallback);
      mixer.dispose();
      audio.dispose();
    },
  };
}

/** Events → ids → bounded mixer; keys preload for every game mode. */
export function createSoundHooks(options: SoundHooksOptions = {}): SoundHooks {
  const seat = options.seat ?? 0;
  let audio: CardAudio | undefined;
  let typingMuted = options.keySounds === false;
  let levels = options.levels ?? DEFAULT_SOUND_LEVELS;
  const sink: CardAudio = {
    preload() {
      if (!audio && options.audio !== false) {
        audio = options.audio ?? new RecordedCardAudio(undefined, undefined, undefined, options.deferBoss);
        audio.setBusMuted?.("typing", typingMuted);
        audio.setLevels?.(levels);
      }
      audio?.preload();
    },
    play(card, cue) {
      if (card.silent || (card.bus === "typing" && typingMuted)) return;
      return audio?.play(card, cue);
    },
    setRealmOpen(open) { audio?.setRealmOpen?.(open); },
    setLevels(next) { levels = next; audio?.setLevels?.(next); },
    setBusMuted(id, muted) { typingMuted = muted; audio?.setBusMuted?.(id, muted); },
    dispose() { audio?.dispose(); },
  };
  const mixer = new SilentMixer(options.voices ?? AUDIO.voices, sink);
  const pending: ({ -readonly [K in keyof AudioPlayOptions]: AudioPlayOptions[K] } & { id: string; afterPrevious?: boolean; completion?: string; callout?: boolean; skill?: SkillId; cast?: number })[] = [];
  const calloutTicks = new Map<string, number>();
  let calloutNow: { id: string; until: number; stop?: AudioPlayback } | undefined;
  const ingredient = (phase: string, element: string, cue: AudioPlayOptions = {}) => pending.push({ id: componentId(phase, element), ...cue });
  let ended = false;
  const viewSound = (cue: ViewSoundCue) => {
    if (ended) return;
    const reduced = options.reduced?.() ?? false;
    if (cue.kind === "footstep") {
      ingredient("impact-stone", cue.element, { bus: "enemies", gainDb: reduced ? -14 : -10, rate: .82, duration: .6, send: reduced ? .025 : .07 });
      return;
    }
    if (cue.kind === "formation") {
      const element = formationSoundElement(cue.element), phase = cue.phase === "open" ? "cast" : cue.phase === "pulse" ? "impact-spirit" : "world-close";
      ingredient(phase, element, { bus: cue.enemy ? "enemies" : "formation", gainDb: (cue.phase === "pulse" ? -16 : -10) - (reduced ? 6 : 0),
        duration: cue.phase === "pulse" ? .1 : cue.phase === "close" ? .45 : .65, send: reduced ? .025 : .1, rate: cue.enemy ? .82 : 1 });
      return;
    }
    if (cue.kind === "emerge") {
      // Recorded ingredients only: an ash cast slowed into a rumble, a stone impact for the break-out, a thunder crack.
      const g = reduced ? -6 : 0;
      if (cue.phase === "rumble") ingredient("cast", "ash", { bus: "enemies", rate: .62, gainDb: g - 4, duration: 1.1, send: reduced ? .04 : .12 });
      else if (cue.phase === "burst") {
        ingredient("impact-stone", "earth", { bus: "enemies", rate: .7, gainDb: g + 2, duration: .8, major: true, send: reduced ? .05 : .18 });
        ingredient("world-close", "earth", { bus: "enemies", rate: .8, gainDb: g - 6, duration: 1.4, send: reduced ? .05 : .25 });
      } else ingredient("impact-spirit", "thunder", { bus: "enemies", rate: .85, gainDb: g - 5, duration: .5, send: reduced ? .04 : .2 });
      return;
    }
    const base: AudioPlayOptions = { bus: "enemies", rate: cue.element === "earth" ? .76 : .82, gainDb: reduced ? -5 : 0, send: reduced ? .04 : .15 };
    if (cue.phase === "charge") ingredient("cast", cue.element === "earth" ? "ash" : cue.element, { ...base, duration: 1.5 });
    if (cue.phase === "launch") ingredient("flyby", cue.element, { ...base, gainDb: (base.gainDb ?? 0) - 4, duration: .6 });
    if (cue.phase === "bite-release") ingredient("release-dash", cue.element, { ...base, duration: .5 });
    if (cue.phase === "impact" || cue.phase === "bite-impact") {
      const final = cue.final || cue.phase === "bite-impact";
      ingredient(cue.phase === "bite-impact" ? "impact-flesh" : "impact-stone", cue.element, { ...base, gainDb: (base.gainDb ?? 0) + (final ? 3 : -2), duration: .55, major: final });
      if (!reduced || final) ingredient("release", cue.element, { ...base, gainDb: (base.gainDb ?? 0) + (final ? 1 : -6), duration: .6, rate: .72 });
      ingredient("world-close", cue.element === "earth" ? "fire" : cue.element, { ...base, gainDb: (base.gainDb ?? 0) - (final ? 2 : 8), duration: final ? 1.6 : .7, send: reduced ? .05 : .25 });
    }
  };
  const unsubscribeView = subscribeViewSound(viewSound);
  const runs = new Map<SkillId, SkillSoundRun>((Object.keys(SKILL_AUDIO) as SkillId[]).map(id => [id, SKILL_AUDIO[id].create()]));
  let skillVoices: { readonly skill: SkillId; readonly cast?: number; readonly stop: AudioPlayback }[] = [];
  const playSkill = (skill: SkillId, cues: readonly SkillCue[]): void => {
    const reduced = options.reduced?.() ?? false;
    for (const cue of cues) pending.push({ ...cue, skill, gainDb: cue.gainDb + (CAST_TRIM_DB[skill] ?? 0) - (reduced ? 5 : 0),
      send: !reduced ? cue.send : SKILL_AUDIO[skill].drySends ? Math.min(.04, cue.send) : .04 });
  };
  /** A cast the last win let ring to its end. */
  const landed = (voice: { readonly skill?: SkillId; readonly cast?: number }): boolean =>
    voice.skill !== undefined && voice.cast !== undefined && runs.get(voice.skill)!.landed.includes(voice.cast);
  /** The Realm opening or the match's end cuts what still sounds, queued cues too; `won`: except the landed casts. */
  const stopSkills = (won = false): void => {
    for (let i = pending.length - 1; i >= 0; i--) if (pending[i]!.skill !== undefined && !(won && landed(pending[i]!))) pending.splice(i, 1);
    skillVoices = skillVoices.filter(voice => won && landed(voice) || (voice.stop(), false));
  };
  const winSkills = (tick: number): void => { for (const [id, run] of runs) playSkill(id, run.win(tick)); };
  const clearSkills = (): void => { for (const run of runs.values()) run.clear(); };
  const energy = (world: World, slot: SlotId): boolean => skillIn(world.seats?.[seat]?.loadout ?? {}, slot)?.role === "energy";
  const backlogTimes = new Map<string, number>();
  const wordTicks: number[] = [];
  const completedWords = new Set<number>();
  const voicedWords = new Set<number>();
  let wordTick = -1;
  let typingWorld: World | undefined;
  const resetTyping = (world: World) => {
    if (typingWorld === world) return;
      typingWorld = world; wordTicks.length = 0; wordTick = -1; completedWords.clear(); voicedWords.clear(); backlogTimes.clear(); calloutTicks.clear(); bossPhase = 0; gaugeFull = false; countdown = 0; coolingSlots.clear(); clearSkills(); stopSkills();
  };
  const pickups = new Set<string>();
  const magnets = new Map<number, number>();
  let pickupTick = -1;
  const procs = new Set<string>();
  let procTick = -1;
  let heartLow = false;
  let bossPhase = 0;
  let gaugeFull = false;
  let countdown = 0;
  const coolingSlots = new Set<number>();
  const cancelScribe = () => {
    for (let i = pending.length - 1; i >= 0; i--) if (pending[i]!.tag === "scribe") pending.splice(i, 1);
    mixer.cancelScribe();
  };
  const finishRealm = () => { cancelScribe(); sink.setRealmOpen?.(false); };
  return {
    mixer,
    async preloadSkills(world) { sink.preload(); await audio?.preloadSkills?.(wantedSkills(world)); },
    async preloadBoss() { sink.preload(); await audio?.preloadBoss?.(); },
    setLevels(next): void { sink.setLevels?.(next); },
    preview(group): void {
      sink.preload();
      playPreview(mixer, group);
    },
    setBusMuted(id, muted): void { sink.setBusMuted?.(id, muted); },
    typedCardLetter(wrong = false): void { pending.push({ id: wrong ? "key-wrong" : "key-letter" }); },
    playTrialKey(): void { pending.push({ id: "trial-key" }); },
    playTrialError(): void { pending.push({ id: "trial-error" }); },
    playTrialTick(): void { pending.push({ id: "trial-tick" }); },
    playTrialBackspace(): void { if (!typingMuted) pending.push({ id: "trial-backspace" }); },
    playTrialSubmit(): void { if (!typingMuted) pending.push({ id: "trial-submit" }); },
    playScribeVoice(): void { pending.push({ id: "scribe-voice", tag: "scribe" }); },
    playLetterEffect(effect): void {
      if (typingMuted) return;
      sink.preload();
      const now = globalThis.performance?.now() ?? 0;
      for (const layer of LETTER_AUDIO[effect]) mixer.play("letter:" + layer.component, now, {
        tag: "letter", bus: "typing", duration: layer.duration, fadeSeconds: .008,
        offset: layer.offset + Math.random() * .012,
        gainDb: layer.gainDb - (options.reduced?.() ? 6 : 0),
      });
    },
    playUi(id): void {
      sink.preload();
      mixer.play(id, globalThis.performance?.now() ?? 0, { gainDb: options.reduced?.() ? -6 : 0 });
    },
    clear(wonAtTick?: number): void {
      // The app clears before the victory event reaches this presenter: the win is settled here.
      if (wonAtTick !== undefined && !ended) winSkills(wonAtTick);
      ended = true; calloutNow = undefined;
      const rest = pending.filter(landed);
      pending.length = 0; pending.push(...rest);
      magnets.clear(); finishRealm(); stopSkills(true); clearSkills();
      mixer.clear(new Set(skillVoices.map(voice => voice.stop)));
    },
    onEvents(events: readonly SimEvent[], world: World): void {
      resetTyping(world);
      sink.preload();
      for (const event of events) {
        if (event.type === "card-pick") void audio?.preloadSkills?.(wantedSkills(world));
        if (ended && event.type !== "victory" && event.type !== "defeat") continue;
        // The actual spawn owns the entrance cue, avoiding a duplicate phase notification.
        if (event.type === "phase" && event.phase === "boss") continue;
        if (event.type === "player-hit" && event.blocked && event.seat === seat && bellGuards(world, seat)) playSkill("chuong-ho-the", runs.get("chuong-ho-the")?.blocked?.(event.tick) ?? []);
        if (event.type === "skill-fx" && event.seat === seat) {
          const skill = event.skill as SkillId, cues = runs.get(skill)?.onEvent(event);
          if (cues) { playSkill(skill, cues); continue; }
        }
        if ((event.type === "word-complete" || event.type === "word-progress") && event.seat === seat) {
          if (event.tick !== wordTick) {
            if (event.tick < wordTick) wordTicks.length = 0;
            wordTick = event.tick; completedWords.clear(); voicedWords.clear();
          }
          if (event.type === "word-complete" && !completedWords.has(event.word)) {
            completedWords.add(event.word);
            wordTicks.push(event.tick);
            if (wordTicks.length > 5) wordTicks.shift();
          }
        }
        if (event.type === "realm-open") { sink.setRealmOpen?.(true); stopSkills(); }
        if (event.type === "realm-close") finishRealm();
        if (event.type === "talisman-magnet") {
          if (event.seat === seat && !magnets.has(event.uid)) pending.push({ id: "talisman-pickup", gainDb: -5, duration: .2 });
          magnets.set(event.uid, event.seat);
        }
        const shout = calloutFor(event, seat, world);
        if (shout !== null) {
          const cooldown = CALLOUT_COOLDOWN_TICKS[shout] ?? 0, last = calloutTicks.get(shout);
          if (last === undefined || event.tick < last || event.tick - last >= cooldown) {
            calloutTicks.set(shout, event.tick);
            pending.push({ id: shout, callout: true, duck: CALLOUT_DUCK, gainDb: options.reduced?.() ? -6 : 0, send: options.reduced?.() ? .03 : .08 });
          }
        }
        const magnetSeat = event.type === "talisman-blocked" ? magnets.get(event.uid) : undefined;
        const id = event.type === "talisman-blocked" && magnetSeat !== undefined
          ? (magnetSeat === seat ? "talisman-pouch-full" : null) : soundFor(event, seat, world);
        if (event.type === "talisman-blocked" || event.type === "talisman-pickup" || event.type === "talisman-expire" || event.type === "talisman-replaced") magnets.delete(event.uid);
        if (event.type === "talisman-swap") magnets.delete(event.inUid);
        if (id !== null && (event.type === "talisman-pickup" || event.type === "talisman-swap")) {
          if (event.tick !== pickupTick) { pickups.clear(); pickupTick = event.tick; }
          const key = event.seat + ":" + (event.type === "talisman-swap" ? event.inUid : event.uid);
          if (pickups.has(key)) continue;
          pickups.add(key);
        }
        if (id !== null && event.type === "card-proc") {
          // Sim shield intent and the local grant can report the same seat/kind/tick.
          if (event.tick !== procTick) { procs.clear(); procTick = event.tick; }
          const key = event.seat + ":" + id;
          if (procs.has(key)) continue;
          procs.add(key);
        }
        if (id === "key-word" && (event.type === "word-complete" || event.type === "word-progress")) {
          // Sim emits word-complete; retain legacy done support without doubling the cue.
          const completion = event.tick + ":" + event.word;
          const shortTail = wordTicks.length === 5 && 4 * 60 >= 1.8 * (wordTicks[4]! - wordTicks[0]!);
          const queued = pending.find(cue => cue.completion === completion);
          if (queued && event.type === "word-complete") queued.shortTail = shortTail;
          if (!voicedWords.has(event.word)) {
            pending.push({ id, completion, shortTail }); voicedWords.add(event.word);
          }
        } else if (id !== null) {
          const recording = LEGACY_RECORDINGS[id] ?? id;
          const isBacklog = backlogCard(recording) !== undefined || BACKLOG_WIRING[id] !== undefined, reduced = options.reduced?.() ?? false;
          const major = backlogMajor(recording) || (BACKLOG_WIRING[id]?.tier ?? 0) >= 5;
          // Coalesce routine contacts/rewards by cue and simulation time, not render frequency.
          const bucket = event.type === "hit" || event.type === "death" || (event.type === "linh-sa" && event.reason === "kill");
          const last = backlogTimes.get(recording) ?? -Infinity;
          if (isBacklog && bucket && event.tick - last < (reduced ? 8 : 3)) continue;
          if (isBacklog) backlogTimes.set(recording, event.tick);
          pending.push({ id, ...(BACKLOG_WIRING[id] ? { duration: soundCard(id)!.lengthMs / 1000, fadeSeconds: .008 } : {}), ...(isBacklog ? { gainDb: (reduced ? -6 : 0) - (recording.startsWith("foe-") && !major && !recording.includes("telegraph") ? 4 : 0), major, send: reduced ? .025 : major ? .2 : .07,
            ...(reduced && !major && !recording.includes("telegraph") ? { duration: Math.min(.6, (soundCard(id) ?? backlogCard(recording))!.lengthMs / 1000) } : {}) } : {}) });
        }
        if (event.type === "victory" && event.stars > 0) pending.push({ id: "reward-star-award", gainDb: options.reduced?.() ? -6 : 0 });
        if (event.type === "realm-open") pending.push({ id: "scribe-voice", delaySeconds: .4, tag: "scribe" });
        if (event.type === "realm-close") pending.push({ id: "realm-close", afterPrevious: true });
        if (event.type === "phase" && (event.phase === "victory" || event.phase === "defeat")) {
          finishRealm();
          if (event.phase === "victory") winSkills(event.tick); else clearSkills();
          stopSkills(event.phase === "victory");
        }
      }
    },
    frame(world: World, info: FrameInfo): void {
      resetTyping(world);
      sink.preload();
      if (world.phase === "victory" || world.phase === "defeat") finishRealm();
      else {
        for (const [id, run] of runs) playSkill(id, run.advance(world.tick - 1 + info.alpha));
      }
      if (!ended) {
      let ready = false;
      for (const [slot, index] of (world.words?.seats[seat]?.slots ?? []).entries()) {
        if (slot === 0 || energy(world, slot as SlotId)) continue; // Energy skills have the gauge-full cue.
        const entry = world.words.live[index];
        if (entry?.state === "cooldown") coolingSlots.add(slot);
        else if (entry?.state === "ready" && coolingSlots.delete(slot)) ready = true;
        else if (!entry) coolingSlots.delete(slot);
      }
      if (ready) pending.push({ id: "ui-skill-ready", gainDb: options.reduced?.() ? -6 : 0 });
      const formation = world.formation;
      const full = (world.seats?.[seat]?.chanNguyenPm ?? 0) >= 100_000;
      if (full && !gaugeFull && ([2, 3, 4, 5] as const).some(slot => energy(world, slot))) pending.push({ id: "ui-ultimate-gauge-full", gainDb: options.reduced?.() ? -6 : 0 });
      gaugeFull = full;
      const left = world.phase === "warning" ? Math.ceil((world.phaseEndsAt - world.tick) / 60) : 0;
      if (left !== countdown && left >= 1 && left <= 3) pending.push({ id: "ui-countdown-tick", gainDb: -4 });
      countdown = left;
      const phase = world.boss?.phase ?? 0;
      if (phase > bossPhase && phase >= 2) pending.push({ id: foe(phase >= 3 ? "boss-phase3-frenzy" : "boss-phase2-roar"), major: true, gainDb: options.reduced?.() ? -6 : 0, send: .15 });
      bossPhase = phase;
      const low = formation !== undefined && formation.heartMax > 0 && formation.heart * 100 < formation.heartMax * HEART_LOW_PCT;
      if (low && !heartLow) pending.push({ id: "heart-low" });
      heartLow = low;
      }
      let previous: AudioPlayback | undefined;
      for (const cue of pending) {
        if (cue.callout) {
          // One callout at a time: a sounding line yields only to a higher rank (ult = twin > dash > k1).
          const sounding = calloutNow && (calloutNow.stop?.isActive ? calloutNow.stop.isActive() : info.now < calloutNow.until);
          if (sounding && (CALLOUT_RANK[cue.id] ?? 0) <= (CALLOUT_RANK[calloutNow!.id] ?? 0)) continue;
          if (sounding) calloutNow!.stop?.();
          if (mixer.play(cue.id, info.now, cue)) {
            calloutNow = { id: cue.id, until: info.now + (calloutCard(cue.id)?.lengthMs ?? 0), stop: mixer.lastPlayback };
          }
          previous = mixer.lastPlayback;
          continue;
        }
        mixer.play(cue.id, info.now, { ...cue, after: cue.afterPrevious ? previous : undefined });
        previous = mixer.lastPlayback;
        if (previous && cue.skill !== undefined) skillVoices.push({ skill: cue.skill, cast: cue.cast, stop: previous });
      }
      pending.length = 0;
      if (skillVoices.length > 0) skillVoices = skillVoices.filter(voice => voice.stop.isActive?.() ?? false);
      for (const uid of magnets.keys()) if (world.talismans?.ground.find(item => item.uid === uid)?.magnetSeat === undefined) magnets.delete(uid);
    },
    dispose(): void {
      unsubscribeView(); calloutTicks.clear(); calloutNow = undefined;
      finishRealm();
      pending.length = 0;
      magnets.clear();
      wordTicks.length = 0; completedWords.clear(); voicedWords.clear(); typingWorld = undefined;
      mixer.dispose();
      sink.dispose();
    },
  };
}
