/**
 * Data contract of Tu Tiên Thủ Ải (canon §23.3, PB-24; replay §23.2; save §23.1).
 * Every state field of `World` and of the `local` layer is declared here at
 * step 0 (PB-36), so no lane adds fields to another lane's file.
 *
 * Units (canon §7.1, M0A_PLAN §3.1): state holds integers only: ticks at 60 Hz,
 * u (1 m = 60 000 u), permille (…Pm), whole HP. Content data uses mm (…Mm),
 * ms (…Ms), percent (…Pct), permille (…Pm) and W × 100 (w100); the load step
 * converts. Readers (events, view) get metres.
 *
 * Owner: step 0 wrote it; Lane 2 owns it from now on. A lane that needs a field
 * in its own state adds it by module augmentation in its own file
 * (`declare module "../content/types" { interface WordsState { … } }`) and
 * reports it; Lane 2 folds it in here. Never edit another lane's section.
 * Part A's augmentations (Lanes 3 and 5) are folded in (part A fixes, 25/10).
 */
import type { PaceDirector } from "../kit/balance/director";
import type { FlowMeter } from "../kit/balance/flow";
import type { Rng, RngStream } from "../kit/platform/rng";
import type { BudgetLedger } from "../kit/typing/budget";
import type { TypingSession } from "../kit/typing/session";

// ── Basics ──────────────────────────────────────────────────────────────────

/** A field point in sim u (1 m = 60 000 u); x east, z south, the heart at the origin (canon §8.1). */
export interface PointU {
  readonly x: number;
  readonly z: number;
}

/** A field point in content millimetres (data files). */
export interface PointMm {
  readonly xMm: number;
  readonly zMm: number;
}

/** The four presets (canon §13.4); the same ids as kit/balance SkillMode. */
export type Preset = "relax" | "balanced" | "challenge" | "learn";

/** Device tier: changes how things are drawn, never the rules (canon D12, §20). */
export type Quality = "low" | "medium" | "high" | "ultra";

/** Input channel of a Cast and of a learning event (canon §6.1, §17). */
export type Channel = "typing" | "voice" | "hybrid";

/** Word results: Chớp, Hoàn hảo, Tốt, Vừa, Ẩu (canon §6.5). */
export type Grade = "flash" | "perfect" | "good" | "ok" | "sloppy";

/** Typed (every Cast from a word) ignores armour; physical meets armour; magic meets resist (canon §7.2). */
export type DamageType = "typed" | "physical" | "magic";

/** Armour or resist tier G0–G3 = G 0 / 43 / 122 / 300 (canon §7.2). */
export type ArmourTier = 0 | 1 | 2 | 3;

/** Feedback tiers T0–T5 (canon §21.1). */
export type FeedbackTier = 0 | 1 | 2 | 3 | 4 | 5;

/** Ngũ hành (canon §11): Kim, Mộc, Thủy, Hỏa, Thổ. */
export type Element = "kim" | "moc" | "thuy" | "hoa" | "tho";

// ── Ids ─────────────────────────────────────────────────────────────────────

/** The five chapter-1 families (canon §10.2): T01 Thạch Thử, T02 Phong Lang, T03 Hỏa Nha, T04 Nham Viên, T05 Thiết Giáp Trư. */
export type BeastId = "thach-thu" | "phong-lang" | "hoa-nha" | "nham-vien" | "thiet-giap-tru";
/** Thú tướng (canon §10.4). */
export type GeneralId = "lang-dau-dan";
/** Thú Vương (canon §10.5). */
export type BossId = "thiet-boi-lang-vuong" | "tuong-lieu" | "taotie";
export type SpeciesId = BeastId | GeneralId | BossId;

/** Bầy, Nhỏ, Vừa, thú tướng, Thú Vương (canon §10.2 bậc). */
export type BeastTier = "swarm" | "small" | "medium" | "general" | "boss";
export type BeastFamily = "thu" | "lang" | "dieu" | "vien" | "giap";
/** Placeholder shape (canon §10.9): biped tall, quadruped long and low, flyer floats, swarm small blocks in a cluster. */
export type Gait = "biped" | "quadruped" | "flyer" | "swarm";

/** Tinh anh traits (canon §10.3): Cuồng, Thiết Bì, Hồi Nguyên. */
export type EliteTraitId = "cuong" | "thiet-bi" | "hoi-nguyen";

/** Ground gates A, B and the sky route (canon §8.1). */
export type GateId = "A" | "B" | "sky";

export type SchoolId = "kiem";
/** Bàn Quyết slots 1–5 (canon §6.3). */
export type SlotId = 1 | 2 | 3 | 4 | 5;
/** Ô 3: Hộ thân (`ward`) or thân pháp (dash), chosen before the match (canon §12.1). */
export type GuardChoice = "ward" | "dash";
/** Slot 4 keeps Swordfall Formation for headers written before Crescent Barrage. */
export type Slot4Choice = "lac-kiem-tran" | "nguyet-nhan-lien-hoan" | "frost-lance";
/** Tâm pháp S Kiếm Tâm, R Tích Kiếm (canon §12.1). */
export type TamPhapId = "kiem-tam" | "tich-kiem";

/** M0a mechanisms (canon §8.3); Mê Vụ Trận is M1. */
export type MechanismId = "kiem-thung" | "loi-phu-tru" | "phong-an-vong";
/** M0a đan, phù (canon §12.3); Định Thân Phù is M1. */
export type ConsumableId = "hoi-xuan-dan" | "kim-than-phu" | "loi-hoa-phu";

/** NGO_DAO_CANH §1.1: stable talisman ids and tiers (Phàm / Linh / Thiên). */
export type TalismanId = "cloudpiercer" | "sword-ward" | "radiant-step" | "swordfall-formation" | "crescent-barrage" | "celestial-sword-rain";
export type TalismanTier = "mortal" | "spirit" | "heaven";

export interface TalismanDef {
  readonly id: TalismanId;
  readonly name: string;
  readonly tier: TalismanTier;
  readonly kind: "attack" | "guard";
  readonly skillId: "nhat-tuyen-xuyen-van" | "hoi-kiem-ho-than" | "luu-quang-bo" | "lac-kiem-tran" | "nguyet-nhan-lien-hoan" | "thien-ha-kiem-vu";
  readonly quick: boolean;
}

/** NGO_DAO_CANH §2.3: Sao Kinh / Bổ Khuyết / Vấn Tâm / Quy Chân. */
export type TrialKind = "scripture" | "mend" | "question" | "truth";

export interface TrialDef {
  readonly kind: TrialKind;
  readonly tiers: Readonly<Record<TalismanTier, {
    readonly countMin: number;
    readonly countMax: number;
    /** Zero means no letter-length restriction for this trial. */
    readonly letterMin: number;
    readonly letterMax: number;
    readonly slips: number;
  }>>;
  /** Zero uses the header's per-letter expectation (Scripture Copying). */
  readonly msPerItem: number;
  readonly quick?: boolean;
}

/** NGO_DAO_CANH §2.4: trial grades are distinct from per-word Grade. */
export type GradeId = "heaven-sent" | "mastery" | "adept" | "novice" | "backlash";

export interface GradeDef {
  readonly id: GradeId;
  readonly name: string;
  readonly accBps: number;
  readonly speedBps: number;
  readonly damagePm: number;
  readonly sizePm: number;
  readonly cutInMs: number;
  readonly needsZeroQuestionErrors: boolean;
}

/** Stable survival card ids (WAVE_CARDS §3); spelling is part of replay content. */
export type BaseCardId =
  | "wide-sky-volley" | "piercing-thread" | "lotus-ward" | "tide-crescent" | "heaven-seal" | "echo-thread" | "qi-circulation"
  | "flawless-edge" | "calm-mind" | "severing-truth" | "mirror-focus"
  | "flowing-qi" | "rhythm-step" | "unbroken-barrier" | "swift-brush"
  | "deep-incantation" | "scholars-echo" | "grand-lexicon"
  | "ember-ink" | "cull-the-weak" | "arcing-qi" | "shatter-armor" | "tribulation-conduit"
  | "iron-skin" | "jade-dew" | "blood-drinker" | "rest-pavilion" | "golden-body-seal"
  | "merchants-seal" | "spirit-reserve" | "array-resonance" | "formation-gift" | "binding-lattice"
  | "glass-meridian" | "blood-ink" | "avarice-incense"
  | "storm-verse" | "eternal-flow" | "heaven-splitting-prose";

export type TalismanNewCardId = "talisman-seeker" | "scribes-blessing" | "afterglow-blades" | "talisman-pouch" | "insight-resonance";
export type CardId = BaseCardId | TalismanNewCardId;

export type CardRarity = "common" | "rare" | "legendary";
export type CardFamily = "slot" | "accuracy" | "rhythm" | "long-word" | "element" | "defense" | "economy" | "formation" | "tradeoff" | "duo";

/** Integer params: bonuses in permille, durations in ms, lengths in u, damage in W × 100. */
export interface CardDef {
  readonly id: CardId;
  readonly name: string;
  readonly description?: string;
  readonly rarity: CardRarity;
  readonly family: CardFamily;
  readonly max: number;
  readonly requires?: readonly CardId[];
  /** One-based selection index. */
  readonly minPick: number;
  readonly passiveDamage: boolean;
  /** Existing slot icon's filename, relative to ui/slots/icons/. */
  readonly icon?: string;
  readonly params: Readonly<Record<string, number>>;
}

/** The pure draw returns this notice; the offer owner stamps and emits it. */
export interface CardDrawEvent {
  readonly type: "card-guarantee-skipped";
  readonly pick: number;
  readonly reason: "no-eligible-legendary";
}

/** Survival only. Owned ids repeat for stacks; the dedicated RNG is replay-hashed. */
export interface CardsState {
  readonly rng: RngStream;
  readonly owned: CardId[];
  pick: number;
  renewsTotal: number;
  seenLegendary: boolean;
  readonly counters: Record<string, number>;
  burns?: CardBurn[];
  vulnerable?: { target: BeastRef; until: number; pm: number }[];
  /** 606: allocated only by talisman settlement; never present in legacy modes. */
  slotBuffs?: Record<number, Partial<Record<SlotId, { untilTick: number; damagePm: number; critPm: number; sizePm: number; critUntilTick: number }>>>;
  perfectUntilTick?: number;
  lastTrial?: Record<number, { kind: TrialKind; tier: TalismanTier; longWordsCorrect: number }>;
  /** Words actually assigned to the typing bar, per seat (not learn-ahead previews). */
  readonly seenWords: { readonly seat: number; readonly wordId: string }[];
}

/** Per-word snapshot, carried by delayed hits instead of reading the next word. */
export interface CardWordEffect {
  /** Skill archetype for the talisman-mode card-hit path, including ordinary slots. Absent in legacy slots. */
  readonly talisman?: TalismanId;
  readonly lexicon?: boolean;
  readonly actionId: number;
  readonly letters: number;
  readonly bonusPm: number;
  readonly critPm: number;
  readonly areaPm: number;
  readonly perfect: boolean;
  readonly clean: boolean;
  stormUsed: boolean;
}

export interface CardBurn {
  readonly target: BeastRef;
  readonly seat: number;
  readonly word: CardWordEffect;
  next: number;
  readonly until: number;
  readonly amount: number;
}

export type CardWords = readonly [Pick<DeckWord, "wordId" | "text">, Pick<DeckWord, "wordId" | "text">, Pick<DeckWord, "wordId" | "text">];

/** Survival only; one offer owns the break/lull until picked or passed. */
export interface CardOffer {
  readonly seat: number;
  readonly pick: number;
  readonly ids: readonly [CardId, CardId, CardId];
  readonly words: CardWords;
  renewsThisBreak: number;
}

/** Solo has one Tâm nhãn (canon §8.2); M1 adds cong, thu, duong. */
export type NodeId = "tam-nhan";
/** Trận Trụ T (west) and P (east) (canon §8.1). */
export type PillarId = "west" | "east";

/** Word kinds for slot rules (canon §6.3): mới, đang học, đến hạn, đã thuộc, yếu. Base words are "known" with `assumed`. */
export type WordGroup = "new" | "learning" | "due" | "known" | "weak";
/** Learning activity types (canon §17). */
export type ActivityType = "typing-skill" | "typing-elite" | "typing-boss" | "review-card" | "meaning-recall" | "listening";
/** Where a new word was first met (canon §6.4 sổ cái). */
export type NewWordChannel = "learn-ahead" | "tinh-tu" | "slot4" | "card";

// ── Content: beasts, generals, boss ─────────────────────────────────────────

/** A primitive placeholder (canon D27): one colour per family, size for the view. */
export interface PlaceholderDef {
  readonly gait: Gait;
  readonly colour: string;
  readonly heightMm: number;
  readonly lengthMm: number;
  readonly widthMm: number;
}

/** One species at K0 Cân bằng (canon §10.2). HP = round(W × 90 × g(K) × preset) (rules.ts beastHp). */
export interface BeastDef {
  readonly id: SpeciesId;
  /** T01–T05, G01, V01. */
  readonly code: string;
  readonly name: string;
  readonly family: BeastFamily;
  readonly tier: BeastTier;
  /** W × 100 at K0 Cân bằng. */
  readonly w100: number;
  /** Walk speed, mm/s (= u per tick). */
  readonly speedMm: number;
  readonly flying: boolean;
  readonly armour: ArmourTier;
  readonly resist: ArmourTier;
  /** null: vô hệ (every M0a beast). */
  readonly element: Element | null;
  /** Beasts per group: cluster 6–8, pack 3–5, single 1–1. */
  readonly groupSize: readonly [min: number, max: number];
  /** Trận Lực bitten a second at the heart edge (canon §10.8: swarm 1, small 2, medium 4); 0 never bites. */
  readonly bitePerS: number;
  /** Telegraphed attacks by TelegraphDef id (data/telegraphs.ts). */
  readonly attacks: readonly string[];
  /** Stops this far from its target to throw (Nham Viên 11 m, PB-17), mm; 0 walks to the heart edge. */
  readonly standOffMm: number;
  /** Captures Trận nhãn (Thiết Giáp Trư, canon §8.2). */
  readonly capturesNodes: boolean;
  /** Thế (canon §10.7): 0 for plain beasts (elites get ELITES.posture). */
  readonly posture: number;
  readonly placeholder: PlaceholderDef;
  /** Lane 5 behaviour numbers the canon leaves to the beast lane (in the def so rulesHash covers it). */
  readonly act?: BeastActDef;
}

/**
 * Behaviour of a species beyond the canon's `BeastDef` fields (Lane 5, data/beasts.ts). `aim`:
 * "heart" walks to the heart edge and bites; "alternate" aims at the heart on an even serial and at
 * the Tâm nhãn on an odd one (no RNG draw). An attack starts within `rangeMm` of its target point
 * (the heart centre or the node point); the next may start `everyMs` after the last one started.
 */
export interface BeastActDef {
  readonly aim: "heart" | "alternate";
  readonly heartAttack: string | null;
  readonly nodeAttack: string | null;
  readonly rangeMm: number;
  readonly everyMs: number;
  /** Flight height, mm (0: ground). */
  readonly flyMm: number;
}

/** One tinh anh trait (canon §10.3). */
export interface EliteTraitDef {
  readonly id: EliteTraitId;
  readonly name: string;
  readonly speedPct: number;
  readonly extraW100: number;
  readonly armourStep: number;
  /** Heals this permille of max HP a second after `regenAfterMs` without a hit. */
  readonly regenPmPerS: number;
  readonly regenAfterMs: number;
}

/** Lang Đầu Đàn (canon §10.4). */
export interface GeneralDef extends BeastDef {
  readonly aura: { readonly radiusMm: number; readonly speedPct: number; readonly family: BeastFamily };
  /** Tru Đàn: telegraph id, what it calls, cooldown, cap a wave. */
  readonly howl: { readonly telegraph: string; readonly species: BeastId; readonly count: number; readonly cooldownMs: number; readonly perWave: number };
}

/** One phase of the Thú Vương (canon §10.5). */
export interface BossPhaseDef {
  /** Phase runs while HP % > this (P1 60, P2 30, P3 0). */
  readonly untilHpPct: number;
  readonly attacks: readonly string[];
  /** Gọi Đàn every this many ms; null: none (P2). */
  readonly summonEveryMs: number | null;
  readonly speedPct: number;
  /** Thiết Bối Xung every this many ms after the last one ended; null: on its own schedule or none. */
  readonly chargeEveryMs: number | null;
}

export interface BossDef extends BeastDef {
  readonly phases: readonly BossPhaseDef[];
  /** One Gọi Đàn: these groups (1 Thạch Thử cluster + 2 Phong Lang). */
  readonly summon: readonly { readonly species: BeastId; readonly count: number; readonly cluster: boolean }[];
  /** Lane 5 movement and cadence numbers the canon leaves open (data/boss.ts). */
  readonly bossAct?: BossActDef;
}

/** Where the Vương stands and how often it pounces (Lane 5); it enters at gate A (canon §13.3, waves.ts). */
export interface BossActDef {
  /** P1: walks to this distance of the Tâm nhãn so the 6 m Vồ Xé cone reaches it. */
  readonly meleeMm: number;
  /** P2, P3: holds this far from the heart centre to charge (a Trận Trụ may stand on the line). */
  readonly chargeFromMm: number;
  /** Vồ Xé every this many ms in P1. */
  readonly voXeEveryMs: number;
  /** Owner 26/11: a summoned boss that never moves (no chase, no flow field); it strikes heroes within its reach. */
  readonly stationary?: boolean;
  /** Owner 28/11 (Tương Liễu): a ranged spit every `every`-th strike, and always when the hero stands past the bite's reach.
   * Its telegraph is a circle locked on the hero at the start; the orb leaves the jaw `travelMs` before the strike tick. */
  readonly spit?: { readonly telegraph: string; readonly every: number; readonly reachMm: number; readonly travelMs: number };
  /** A stationary boss rises this far in front of the nearest hero (toward the enemy side) when it enters. */
  readonly aheadMm?: number;
  /** And this far to the side, toward the field's centre line (owner 29/11 "đẩy boss ra xa": the orb crosses an open stretch). */
  readonly sideMm?: number;
  /** Survival only: heavy pursuit after the opening attack has resolved. */
  readonly approach?: { readonly speedMmPerS: number; readonly minMm: number; readonly maxMm: number };
  /** A rooted boss sinks, changes pit while hidden, then reuses its entrance rise. */
  readonly burrow?: { readonly distanceMm: number; readonly triggerMm: number; readonly sinkMs: number; readonly riseMs: number };
  readonly voXe: string;
  readonly charge: string;
  readonly summonCall: string;
}

// ── Content: telegraphs (canon §10.6, §23.3) ────────────────────────────────

export type TelegraphShape = "circle" | "cone" | "line" | "cell";
export type TelegraphAnswer = "seal" | "move" | "ward" | "pillar" | "mech";

/** What a strike does (local applies the player part, D34). */
export interface TelegraphStrike {
  /** Trận Lực lost if the shape touches the heart (× g(K) × preset). */
  readonly formation: number;
  /** Trận Lực lost as permille of its max (Thiết Bối Xung −8 % = 80). */
  readonly formationPm: number;
  /** Sinh lực lost by a player inside at the strike tick (× g(K) × preset). */
  readonly playerHp: number;
  /** Players inside are pushed this far (local), mm. */
  readonly knockMm: number;
  /** Survival: damage as permille of the player's max HP, without scaling. */
  readonly hpMaxPm?: number;
  /** An own ward spends one charge and halves damage instead of blocking. */
  readonly wardHalves?: boolean;
}

export interface TelegraphDef {
  readonly id: string;
  readonly shape: TelegraphShape;
  /**
   * Size in mm. `reach`: circle radius, cone or line length, cell side.
   * `width`: across the shape (circle 2 r, cone end chord, line width, cell side);
   * the no-word floor uses width / 2 (canon §10.6).
   */
  readonly sizeMm: { readonly reach: number; readonly width: number };
  /** Has a typed answer: charge ≥ T (CB5). */
  readonly typedAnswer: boolean;
  readonly answers: readonly TelegraphAnswer[];
  /** Fixed charge, or "T" (the preset's T for the answer's longest word). */
  readonly chargeMs: number | "T";
  readonly strike: TelegraphStrike;
}

// ── Content: waves and stage (canon §13, §8.1, §23.3) ───────────────────────

/** One group of a wave. `atMs` scales by 1 / k; the gate rule 1.5 s / 0.6 s clamps after scaling. */
export interface WaveGroupDef {
  readonly atMs: number;
  readonly gate: GateId;
  readonly species: BeastId | GeneralId;
  /** Beasts in the group. */
  readonly count: number;
  /** The group walks as one swarm cluster (one Linh Sa payout when the last dies). */
  readonly cluster?: boolean;
  /** One beast of the group carries this trait. */
  readonly elite?: EliteTraitId;
  /** The group is a thú tướng. */
  readonly general?: boolean;
}

/** canon §23.3 WaveDef; `summonMaxW` is stored in w100 as every W in data (§7.1), hence the name. */
export interface WaveDef {
  readonly id: string;
  readonly durationMs: number;
  readonly gates: readonly GateId[];
  readonly peaks: readonly { readonly atMs: number; readonly lenMs: number }[];
  readonly groups: readonly WaveGroupDef[];
  /** Most W a summoner may call in this wave (Tru Đàn 2 × 3 W = 600), counted in the wave HP. */
  readonly summonMaxW100: number;
}

export interface GateDef {
  readonly id: GateId;
  readonly at: PointMm;
  /** false: the sky route (straight flight, ignores ground mechanisms). */
  readonly ground: boolean;
}

export interface PillarDef {
  readonly id: PillarId;
  readonly at: PointMm;
  readonly radiusMm: number;
}

export type MechSlotKind = "strip" | "post";

export interface MechSlotDef {
  readonly index: number;
  readonly at: PointMm;
  readonly kind: MechSlotKind;
  /** Authored path direction, integer permille. */
  readonly alongPm?: { readonly x: number; readonly z: number };
}

/** Authored stage field; heart at the origin. */
export interface FieldDef {
  /** Ground beasts only; player navigation stays open across the field. */
  readonly lane?: { readonly pointsMm: readonly PointMm[]; readonly halfWidthMm: number; readonly endZMm: number };
  readonly minXMm: number;
  readonly maxXMm: number;
  readonly minZMm: number;
  readonly maxZMm: number;
  readonly barrierRadiusMm: number;
  readonly gates: readonly GateDef[];
  /** Sky entries in authored field coordinates. */
  readonly skyEntries: readonly PointMm[];
  readonly pillars: readonly PillarDef[];
  readonly mechSlots: readonly MechSlotDef[];
  readonly nodes: readonly { readonly id: NodeId; readonly at: PointMm }[];
  /** Blocked terrain rectangles for the flow field and player nav (cliffs, Sơn Môn edge). */
  readonly blocked: readonly { readonly from: PointMm; readonly to: PointMm }[];
}

/** f_loại of the Linh Sa fund (canon §14.2). */
export type StageKind = "teach" | "mixed" | "grand" | "m0a";

export interface StageDef {
  readonly battle?: number;
  readonly passHp?: { readonly packPm: number; readonly elitePm: number; readonly bossPm: number };
  readonly arena?: "fan" | "open";
  readonly id: string;
  readonly name: string;
  /** Cảnh giới K of the chapter. */
  readonly realm: number;
  readonly kind: StageKind;
  readonly field: FieldDef;
  readonly waves: readonly WaveDef[];
  readonly boss: BossId | null;
  /** Live beasts cap of the rules (60 at M0a, D12). */
  readonly liveCap: number;
}

// ── Content: school, mechanisms, consumables ────────────────────────────────

/** Kiểu tung (canon §12.1): khi đi · dừng ngắn có báo · đặt đất. */
export type CastStyle = "move" | "short" | "ground";

/** Sword Ward r16's three ranged stabs (lab r16, owner 13/12/2026); ticks after the cast at 60 Hz, one entry per sword. */
export interface AegisDef {
  readonly chargeTicks: readonly number[];
  readonly aimTicks: readonly number[];
  readonly releaseTicks: readonly number[];
  readonly contactTicks: readonly number[];
  /** Sword k (k ≥ 1) picks its target at planTicks[k − 1]. */
  readonly planTicks: readonly number[];
  readonly ringMm: readonly number[];
  readonly w100: readonly number[];
  readonly pushMm: readonly number[];
  /** Power 1 − falloff · r / R. */
  readonly falloffPm: number;
  readonly capW100: number;
  readonly searchMinMm: number;
  readonly searchMaxMm: number;
  readonly preferMm: number;
  readonly clusterMm: number;
  readonly repeatMm: number;
  readonly aimMm: number;
  readonly minRangeMm: number;
  readonly liftMm: number;
  /** Fallback land point of each sword when no foe stands 8–16 m away, mm from the origin. */
  readonly defaultXMm: readonly number[];
  readonly defaultZMm: readonly number[];
}

/** Ice meteor rain (lab v13, owner 22/12/2026). Every tick counts from the cast tick; every length is the final size in every mode (never `heroArea`). */
export interface FrostLanceEffect {
  readonly kind: "frost-lance";
  /** Farthest centre from the caster: cursor, boss or crowd. */
  readonly rangeMm: number;
  /**
   * The automatic aim answers to foes this near (the five-fall rain's 14 m + 7.5 m). It pulls a crowd's point back to `rangeMm`
   * first and only then moves the centre to at least z0Mm + rowMm (9 m) north of the caster, so the centre itself may end up
   * past `rangeMm`: about 16.6 m at worst.
   */
  readonly acquireMm: number;
  readonly releaseTick: number;
  readonly fallTicks: number;
  /** [launch tick, flower 0–3, grid column 0–5, grid row 0–2 (0 = nearest the caster)]. */
  readonly rain: readonly (readonly [launch: number, flower: number, col: number, row: number])[];
  readonly finishLaunch: number;
  readonly finishCue: number;
  readonly finishTick: number;
  readonly endTick: number;
  readonly colMm: number;
  readonly rowMm: number;
  /** Nearest row to the grid's own origin; the middle row (z0Mm + rowMm) lies on the centre. */
  readonly z0Mm: number;
  readonly jitterXMm: number;
  readonly jitterZMm: number;
  /** Finishing blow: jitter across, offset north of the centre, jitter along. */
  readonly finishJitterXMm: number;
  readonly finishZMm: number;
  readonly finishJitterZMm: number;
  readonly rainRadiusMm: number;
  readonly finishRadiusMm: number;
  /** Wave front per tick of age, frozen from the lab's `out()` curve. */
  readonly rainRingMm: readonly number[];
  readonly finishRingMm: readonly number[];
  readonly rainW100: number;
  readonly finishW100: number;
  readonly rainCapW100: number;
  readonly finishCapW100: number;
  readonly beastCastCapW100: number;
  readonly survivalDamagePm: number;
  readonly pushLeadMm: number;
  readonly pushRainMm: number;
  readonly pushFinishMm: number;
  readonly rainSlow: { readonly pm: number; readonly ticks: number };
  /** Finishing blow only. */
  readonly freezeMs: number;
  readonly slowPct: number;
  readonly slowMs: number;
}

/** What the lotus rain (lab v16s1) changes in FrostLanceEffect: ticks after the cast and the rain's throws. Damage, sizes and grid stay. */
export interface LotusRainRules {
  readonly fallTicks: number;
  /** [launch tick, flower 0–3, grid column 0–5, grid row 0–2, strike index k], in launch order. */
  readonly rain: readonly (readonly [launch: number, flower: number, col: number, row: number, k: number])[];
  readonly finishLaunch: number;
  readonly finishCue: number;
  readonly finishTick: number;
  readonly endTick: number;
  /** The automatic aim leads walkers to where they stand after this many ticks. */
  readonly leadTicks: number;
  /** k 0–4; the finish keeps its own. */
  readonly pushLeadMm: number;
  /** The other strikes by the weight of their blow: light, middling (every fourth from the third), heavy (every fourth from the first). */
  readonly pushRainMm: readonly [number, number, number];
}

/** One planned blow. Ticks are absolute world ticks; x, z and radiusMm are mm. `strikes[k].k === k`: 0–4 lead, 5 finish, 6–40 rain. */
export interface FrostStrikeFx {
  readonly k: number;
  readonly launchTick: number;
  readonly hitTick: number;
  readonly flower: number;
  readonly x: number;
  readonly z: number;
  readonly radiusMm: number;
}
/** Payloads of the `frost-*` stages, tagged by `stage`. Every coordinate inside is mm (the skill-fx event's own x, z, toX, toZ stay metres). */
export interface FrostChargeFx {
  readonly stage: "frost-charge";
  readonly castId: number;
  readonly castTick: number;
  /** The caster. */
  readonly x: number;
  readonly z: number;
  /** Middle of the rain grid: the lab's (0, −9 m). */
  readonly centreX: number;
  readonly centreZ: number;
  readonly strikes: readonly FrostStrikeFx[];
}
export interface FrostImpactFx {
  readonly stage: "frost-impact";
  readonly castId: number;
  readonly castTick: number;
  readonly k: number;
  readonly x: number;
  readonly z: number;
  readonly radiusMm: number;
}
export interface FrostHitFx {
  readonly stage: "frost-hit";
  readonly castId: number;
  readonly castTick: number;
  readonly k: number;
  readonly beast: BeastRef;
  /** Body before the push; toX/toZ after it, clamped to the field. */
  readonly x: number;
  readonly z: number;
  readonly toX: number;
  readonly toZ: number;
  /**
   * The push this blow asks for (0 for bosses, generals and a foe it killed), not the way travelled: a foe at rest between
   * survival waves or at the field's edge moves less, or not at all. The body really went from x, z to toX, toZ.
   */
  readonly pushMm: number;
  /** Finishing blow's freeze (an elite's may be shorter, down to 0, in survival); 0 on every rain blow. */
  readonly holdTicks: number;
}
export interface FrostEndFx {
  readonly stage: "frost-end";
  readonly castId: number;
  readonly castTick: number;
}
export type FrostFx = FrostChargeFx | FrostImpactFx | FrostHitFx | FrostEndFx;

/** Payloads of the `van-*` stages (Myriad Swords), tagged by `stage`; every coordinate inside is mm. `k` 0–25: small swords, 26: the great one. */
interface VanFxBase { readonly castId: number; readonly castTick: number }
export type VanFx =
  /** x, z: the hero at the cast. */
  | (VanFxBase & { readonly stage: "van-charge"; readonly x: number; readonly z: number })
  /** Sword k leaves the array; x, z: the point it aims at now. */
  | (VanFxBase & { readonly stage: "van-pull"; readonly k: number; readonly x: number; readonly z: number })
  /** Sword k is shot at x, z, now fixed; the unit heading × 1e6. */
  | (VanFxBase & { readonly stage: "van-fire"; readonly k: number; readonly x: number; readonly z: number; readonly dirX1e6: number; readonly dirZ1e6: number })
  | (VanFxBase & { readonly stage: "van-impact"; readonly k: number; readonly x: number; readonly z: number; readonly radiusMm: number })
  /** One foe: from x, z before the push to toX, toZ after it. */
  | (VanFxBase & { readonly stage: "van-hit"; readonly k: number; readonly beast: BeastRef; readonly x: number; readonly z: number; readonly toX: number; readonly toZ: number; readonly pushMm: number })
  /** The great sword's point, picked once. */
  | (VanFxBase & { readonly stage: "van-merge"; readonly x: number; readonly z: number })
  | (VanFxBase & { readonly stage: "van-end"; readonly cancelled?: true });

/** Payloads of the `mirror-*` stages (sim/mirror.ts): the selves leave the hero, one answers a cast, they go home. */
interface MirrorFxBase { readonly castId: number; readonly castTick: number }
export type MirrorFx =
  | (MirrorFxBase & { readonly stage: "mirror-open"; readonly untilTick: number })
  | (MirrorFxBase & { readonly stage: "mirror-call"; readonly delays: readonly number[] })
  | (MirrorFxBase & { readonly stage: "mirror-close" });
/** Selves of the hero that cast whatever he casts, each on its own ground, for a share of the damage. */
export interface MirrorEffect {
  readonly kind: "mirror";
  /** They stand and answer from this tick, until this one. */
  readonly arriveTick: number;
  readonly untilTick: number;
  readonly damagePm: number;
  /** Where each stands from the hero (mm) and how many ticks after him it casts. */
  readonly selves: readonly { readonly xMm: number; readonly zMm: number; readonly delay: number }[];
}

/** Payloads of the `forge-*` stages (sim/forge.ts), tagged by `stage`; coordinates in mm. The hero stood at x, z and strikes towards toX, toZ. */
interface ForgeFxBase { readonly castId: number; readonly castTick: number }
export type ForgeFx =
  | (ForgeFxBase & { readonly stage: "forge-cast"; /** A self of the hero casts it (sim/mirror.ts), 0–2. */ readonly echo?: number; readonly x: number; readonly z: number; readonly toX: number; readonly toZ: number })
  | (ForgeFxBase & { readonly stage: "forge-strike"; readonly k: number; readonly x: number; readonly z: number; readonly great?: true })
  /** A foe's bite was stopped by the standing Heaven Bell (sim/wards.ts): where the foe is. Picture and sound only. */
  | (ForgeFxBase & { readonly stage: "forge-block"; readonly x: number; readonly z: number })
  /** The bell's armour is gone before its minute: its ending begins now, `skip` ticks early. */
  | (ForgeFxBase & { readonly stage: "forge-siege"; readonly skip: number })
  /** The standing bell cracks: 1 first cracks, 2 many, 3 near its end (BELL_WALL.cracksPm). */
  | (ForgeFxBase & { readonly stage: "forge-crack"; readonly level: number })
  | (ForgeFxBase & { readonly stage: "forge-end"; readonly cancelled?: true });

/** One blow of a forge skill: a disc set from the centre along and across the cast, or a line `lengthMm` long from the hero. */
export interface ForgeStrike {
  readonly tick: number;
  readonly alongMm: number;
  readonly acrossMm: number;
  readonly radiusMm: number;
  /** Overlapping samples of one stroke share a single hit per spawn. */
  readonly once?: number;
  /** Local stroke tangent in world axes × 1e6. Push to the nearer side. */
  readonly aside?: { readonly dx: number; readonly dz: number };
  /** Fixed push direction in world axes × 1e6. */
  readonly way?: { readonly dx: number; readonly dz: number };
  /** Measure the pressure front from the union of these brush discs. */
  readonly spots?: readonly { readonly acrossMm: number; readonly alongMm: number; readonly halfMm: number }[];
  /** Pressure front. Exclude the inner rim unless this is the central disc. */
  readonly innerMm?: number;
  /** Exclusive release tick from cast, when this spear breaks. */
  readonly pin?: number;
  readonly lengthMm?: number;
  /** Most one beast takes, and all beasts together (W × 100). */
  readonly w100: number;
  readonly capW100: number;
  readonly pushMm: number;
  /** Draws in instead, at most as far as the blow's middle. */
  readonly pullMm?: number;
  readonly great?: true;
}
/** A cast whose blows are written down beforehand (owner's films of 23/12/2026). Ticks count from the cast. */
export interface ForgeEffect {
  /** Holds ordinary beasts through the press. Commanders only slow during descent. */
  readonly pressure?: { readonly radiusMm: number; readonly touch: number; readonly press: number; readonly slowPct: number };
  readonly kind: "forge";
  /** The centre lies this far from the hero. */
  readonly minMm: number;
  readonly maxMm: number;
  readonly clusterMm: number;
  readonly releaseTick: number;
  readonly endTick: number;
  readonly survivalDamagePm: number;
  /** One boss, the whole cast. */
  readonly bossCapW100: number;
  readonly posture: number;
  /** Heaven Bell: its wall and armour (data/heaven-bell.ts BELL_WALL), here so that a change of them is a change of the rules. */
  readonly wall?: Readonly<Record<string, number | readonly number[]>>;
  readonly strikes: readonly ForgeStrike[];
  /** The film lies along the field's own axes: it always looks north. */
  readonly north?: true;
}

/** Myriad Swords (lab v13, owner 22/12/2026). Every tick counts from the cast tick; every length is the final size in every mode. */
export interface VanKiemEffect {
  readonly kind: "van-kiem";
  /** The array is full, starts merging, holds still, the great sword drops, lands, and everything is gone. */
  readonly fullTick: number;
  readonly mergeTick: number;
  readonly hushTick: number;
  readonly dropTick: number;
  readonly hitTick: number;
  readonly endTick: number;
  /** The 26 small swords: [draw, fire, hit, side −1/0/1, default point dx, dz (mm from the hero)]. */
  readonly swords: readonly (readonly [draw: number, fire: number, hit: number, side: number, dxMm: number, dzMm: number])[];
  readonly smallRadiusMm: number;
  readonly bigRadiusMm: number;
  /** No foe this near: the cast is refused. */
  readonly acquireMm: number;
  readonly smallW100: number;
  /** All small swords together, and their share a boss may take. */
  readonly smallCapW100: number;
  readonly smallBossCapW100: number;
  readonly bigW100: number;
  readonly bigCapW100: number;
  /** One boss, the whole cast. */
  readonly bossCapW100: number;
  /** Thế of the great sword. */
  readonly posture: number;
  readonly survivalDamagePm: number;
  readonly smallPushMm: number;
  readonly bigPushMm: number;
  /** After the great sword: foes this near the hero are thrown out too. */
  readonly clearWithinMm: number;
  readonly clearPushMm: number;
  /** Small sword aim, taken at its draw tick: the lab's zone, then any side, then the default point. */
  readonly aimMinMm: number;
  readonly aimMaxMm: number;
  readonly aimNorthMm: number;
  readonly aimClusterMm: number;
  readonly aimPreferMm: number;
  readonly aimRepeatMm: number;
  readonly aimAnyMinMm: number;
  /** Follows its foe this share of the way each tick from draw to fire, ‰. */
  readonly followPm: number;
  /** The great sword picks its point once, at mergeTick. */
  readonly bigMinMm: number;
  readonly bigMaxMm: number;
  readonly bigClusterMm: number;
  readonly bigDefaultMm: number;
}

/** What a Kiếm skill does (canon §12.1); hit ticks after the Cast tick (§23.3). */
export type SkillEffect =
  | { readonly kind: "auto"; readonly everyMs: number; readonly w100: number; readonly rangeMm: number; readonly hitTick: number }
  | {
      readonly kind: "line-volley";
      readonly swords: number;
      readonly staggerTicks: number;
      readonly firstHitTick: number;
      readonly rangeMm: number;
      readonly lengthMm: number;
      readonly widthMm: number;
      readonly falloffPct: number;
      readonly floorPct: number;
      /** The word's damage this skill deals, % (owner 23/11: CB3 ≤ 45 % of typed damage). */
      readonly wordPct: number;
      readonly maxBands: number;
    }
  | FrostLanceEffect
  | VanKiemEffect
  | ForgeEffect
  | MirrorEffect
  | {
      readonly kind: "crescent-barrage";
      /** Six wide sweeps (lab w1, owner 16/12/2026). One entry per sweep; the last is the giant. */
      readonly launchTicks: readonly number[];
      readonly anglesMdeg: readonly number[];
      /** Cumulative share of the cast cap available to each sweep, per mille. */
      readonly budgetPm: readonly number[];
      readonly flightTicks: number;
      readonly heavyFlightTicks: number;
      /** Full drawn and hit widths at sizePm 1000. */
      readonly widthMm: number;
      readonly heavyWidthMm: number;
      /** The edge's apex starts this far ahead of the launch point. */
      readonly apexMm: number;
      /** Aim and cluster search only, never the sweep's size. */
      readonly aimRadiusMm: number;
      readonly aimRangeMm: number;
      readonly w100: number;
      readonly heavyW100: number;
      readonly bossW100: number;
      readonly bossHeavyW100: number;
      readonly castCapW100: number;
      readonly beastCapW100: number;
      readonly bossCapW100: number;
      readonly pushMm: number;
    }
  | {
      readonly kind: "line";
      readonly lengthMm: number;
      readonly widthMm: number;
      readonly w100: number;
      readonly falloffPct: number;
      readonly floorPct: number;
      readonly posture: number;
      readonly hitTick: number;
    }
  | { readonly kind: "ward"; readonly radiusMm: number; readonly durationMs: number; readonly charges: number; readonly aegis?: AegisDef }
  | { readonly kind: "dash"; readonly distanceMm: number; readonly unpushableMs: number }
  | {
      readonly kind: "zone";
      readonly radiusMm: number;
      readonly durationMs: number;
      readonly w100PerS: number;
      readonly slowPct: number;
      readonly capW100: number;
      readonly rangeMm: number;
      readonly openTick: number;
      readonly releaseTick: number;
      readonly stakeTick: number;
      readonly staggerTicks: number;
      readonly stakeRadiusMm: number;
      readonly stakeW100: number;
      readonly stakePushMm: number;
      readonly firstBeatTick: number;
      readonly fallTick: number;
      readonly fallRadiusMm: number;
      readonly fallW100: number;
      readonly fallPushMm: number;
      readonly beatTicks: number;
    }
  | {
      readonly kind: "ultimate";
      readonly radiusMm: number;
      readonly rangeMm: number;
      readonly totalW100: number;
      readonly perBeastCapW100: number;
      readonly posture: number;
      readonly hitTicks: readonly number[];
    };

export interface SkillDef {
  readonly id: string;
  readonly school: SchoolId;
  /** "auto" is đánh nền. Ô 3 has two defs (ward, dash); the loadout picks one. */
  readonly slot: SlotId | "auto";
  readonly name: string;
  /** 0: none (ô 1); ô 5 spends Chân Nguyên instead. */
  readonly cooldownMs: number;
  readonly castStyle: CastStyle;
  readonly element?: Element;
  readonly effect: SkillEffect;
}

/** The four priority slots (owner 22/12/2026). Ô 1 and đánh nền are fixed. */
export type PrioritySlot = 2 | 3 | 4 | 5;
/** Every skill a priority slot can hold (data/skill-registry.ts). */
export type SkillId =
  | "nhat-tuyen-xuyen-van" | "hoi-kiem-ho-than" | "luu-quang-bo" | "lac-kiem-tran"
  | "nguyet-nhan-lien-hoan" | "thien-ha-kiem-vu" | "frost-lance" | "van-kiem"
  | "ngu-kiem-giang" | "phi-kiem-tran" | "nhat-tuyen-khai-son" | "nguyet-nhan-man-nguyet" | "thien-ha-tinh-ha" | "phan-than"
  | "hoa-long" | "loi-long" | "thuy-long" | "doc-long" | "tho-long" | "phi-kinh"
  | "thien-thach" | "kiem-khong" | "chuong-ho-the" | "kiem-tho" | "kiem-thuy" | "hoa-hai" | "tram-huyet-nguyet" | "hoa-tu-quyet" | "nhat-niem" | "mua-kiem" | "van-phong-van" | "nhu-lai";
export type BaseSkillId = "phi-kiem" | "ngu-kiem-quyet";
/** What sits in ô 2, 3, 4, 5, in this order. */
export type SkillSet = readonly [SkillId, SkillId, SkillId, SkillId];
export type SkillRole = "attack" | "guard" | "energy";

/** One row of the skill registry: adding a skill is adding one of these (plus its view and sound rows). */
export interface SkillEntry {
  readonly id: SkillId;
  readonly def: SkillDef;
  /** Ô shape, word lane and energy bar follow the role, never the slot number. */
  readonly role: SkillRole;
  /** Damage family of its hits (cards, share buckets): fixed by the skill, whatever slot holds it. */
  readonly source: HitSource;
  readonly words: { readonly minLen: number; readonly maxLen: number };
  /** Cooldown in survival when it differs from `def.cooldownMs`. */
  readonly survivalCooldownMs?: number;
  /** Two words at most: slot tiles, notices. */
  readonly shortName: string;
  readonly blurb: string;
  /** File in ui/slots/icons/. */
  readonly icon: string;
  /** yyyy-mm-dd; new skills enter in this order. */
  readonly addedOn: string;
  /** Kept for its code and old replays, never offered to the player (Radiant Step, owner 23/11/2026). */
  readonly hidden?: true;
}
/** Đánh nền and ô 1: always there, never in a priority slot. */
export interface BaseSkillEntry extends Omit<SkillEntry, "id" | "role"> {
  readonly id: BaseSkillId;
  readonly role: "basic";
}

export interface TamPhapDef {
  readonly id: TamPhapId;
  readonly name: string;
  readonly kind: "S" | "R";
}

export type MechanismEffect =
  | { readonly kind: "strip"; readonly slowPct: number; readonly w100PerS: number; readonly lengthMm: number; readonly widthMm: number }
  | { readonly kind: "chain"; readonly everyMs: number; readonly targets: number; readonly rangeMm: number; readonly w100: number }
  | { readonly kind: "snare"; readonly everyMs: number; readonly rangeMm: number; readonly holdMs: number; readonly posture: number };

export interface MechanismDef {
  readonly id: MechanismId;
  readonly name: string;
  readonly slotKind: MechSlotKind;
  readonly price: number;
  readonly damageType: DamageType;
  readonly effect: MechanismEffect;
}

export type ConsumableEffect =
  | { readonly kind: "heal"; readonly pct: number; readonly durationMs: number }
  | { readonly kind: "shield"; readonly pct: number; readonly durationMs: number }
  | { readonly kind: "bomb"; readonly radiusMm: number; readonly rangeMm: number; readonly w100: number };

export interface ConsumableDef {
  readonly id: ConsumableId;
  readonly name: string;
  readonly price: number;
  /** self: `local` applies it (D34); world: the sim applies it. */
  readonly target: "self" | "world";
  readonly effect: ConsumableEffect;
}

// ── Words, deck, replay header (canon §17.1, §23.2) ─────────────────────────

/** One deck word as the replay header holds it (canon §23.2). */
export interface DeckWord {
  /** Learning entity id (normalised text, kit/learning). */
  readonly wordId: string;
  /** Lower case a–z. */
  readonly text: string;
  readonly group: WordGroup;
  /** Shared-learning mastery 0–100 (read only). */
  readonly mastery: number;
  /** Correct recalls (canon §17). */
  readonly recalls: number;
  /** A base word of a cold start (D35): counts as known, used straight in ô 1, ô 3, Tẩy. */
  readonly assumed: boolean;
}

/** A learning record as the learning core returns it, the input of buildDeck (Lane 3 may refine). */
export interface WordRecord {
  readonly retry?: true;
  readonly wordId: string;
  readonly text: string;
  readonly group: WordGroup;
  readonly level: number;
  readonly mastery: number;
  readonly recalls: number;
}

/** A seat's typing profile in the header: e WPM, a and cv in permille (950 = 95 %). */
export interface SeatProfile {
  readonly e: number;
  readonly a: number;
  readonly cv: number;
}

export interface SeatHeader {
  readonly seat: number;
  /** Talisman co-op only; absent keeps the legacy first-human/other-bot assignment. */
  readonly human?: boolean;
  readonly profile: SeatProfile;
  /** Pace k × 1000 at load (canon §7.5). */
  readonly kPm: number;
  /**
   * Chớp E_eff × 1000 after the 5-session floor (canon §6.5, §23.2; app/typing-pace.ts flashFloorFor);
   * words.ts uses the profile's E_eff when absent.
   */
  readonly flashEX1000?: number;
}

export type SoulAuto = "phi-kiem" | "kiem-hoan" | "kiem-toa";
export interface Loadout {
  /** Pre-match targeting pattern. All three use the school auto strike. */
  readonly auto?: SoulAuto;
  readonly slot4?: Slot4Choice;
  readonly guard: GuardChoice;
  readonly tamPhap: TamPhapId;
  /** Four-slot matches (owner 22/12/2026): what ô 2–5 hold; `guard` and `slot4` are then not read. Absent in older replays. Ask `skillIn`. */
  readonly skills?: SkillSet;
}

/** Missing mode means "heart" for legacy replays (SURVIVAL_PIVOT §8). */
export type MatchMode = "survival" | "heart";

/** NGO_DAO_CANH §7: absent means legacy slots; talismans require survival. */
export type SkillMode = "slots" | "talisman";

export type CultivationPath = "sword" | "sigil";
export type PathSummary = { readonly cleanPairs: number } | { readonly storedReleases: number };
export type PathBreak = "errors" | "wrong-slot" | "fizzled" | "early-release" | "phase" | "down" | "discarded";
export interface PathProgress {
  successes: number;
  paid: number;
  // Adjacent completed words can still be waiting for targets independently.
  pairs: { opener: number; opened: boolean; attack: number | null; slot: SlotId | null; until: number | null }[];
  seal: { actionId: number; intervened: boolean } | null;
}

/** Replay header (canon §23.2): everything from outside the sim, written before tick 0. */
export type FoeRule = "shell" | "swoop" | "nest" | "echo";
export interface FoeTell {
  rule: FoeRule;
  due: number;
  resolved: boolean;
}
export type Habit = import("./data/habits").Habit;
export interface HabitTell {
  rule: Habit;
  beast: BeastRef;
  partner?: BeastRef;
  due: number;
  anchor: PointU;
  axis: PointU;
  slot: SlotId | null;
}
export interface HabitState {
  active?: HabitTell;
  next: number;
  cursor: number;
  last: SlotId | null;
  sprint?: { beast: BeastRef; until: number };
}
export interface ReplayHeader {
  /** Cosmetic only. Absent on pre-element replays. */
  readonly wordElement?: "fire" | "ice" | "thunder";
  readonly habits?: 1;
  /** Isolated rule for paired measurements only. */
  readonly habitOnly?: Habit;
  readonly testSkill?: "nhu-lai";
  readonly souls?: 1;
  readonly wordChain?: 1;
  readonly runEvents?: import("./data/run-events").EventPlan;
  readonly path?: CultivationPath;
  readonly activity?: import("./data/short-modes").ShortActivity | import("./data/hunt").HuntActivity | import("./data/paths").PathActivity;
  readonly shop?: 2;
  readonly stock?: 2;
  readonly feel?: number;
  readonly foes?: 2;
  /** Headless ablation only, never set by URL. */
  readonly foeOnly?: FoeRule;
  readonly devTools?: boolean;
  readonly arena?: "fan" | "open";
  /** Open survival defaults to front; ring preserves the previous perimeter placement. */
  readonly spawn?: "front" | "ring";
  readonly v: 1;
  readonly gameId: "immortality-cultivation";
  readonly rulesHash: string;
  readonly seed: number;
  readonly stageId: string;
  readonly preset: Preset;
  /** The pace director is on (settings "Nhịp tự điều"). */
  readonly pacing: boolean;
  readonly seats: readonly SeatHeader[];
  readonly deck: readonly DeckWord[];
  /** New words this match may bring (sổ cái `remaining` at load; ≤ 4 with > 80 due, canon §6.4). */
  readonly newWordAllowance: number;
  readonly loadout: Loadout;
  /** Absent in legacy replays: "heart". */
  readonly mode?: MatchMode;
  /** Absent in legacy replays: "slots" (NGO_DAO_CANH §7). */
  readonly skillMode?: SkillMode;
  /** Frost Lance falls on the slower lotus rain's ticks (data/frost-lance.ts LOTUS_RAIN). Absent in older replays: v13's ticks. */
  readonly iceRain?: "lotus";
  readonly evenHits?: 1;
  readonly hitArea?: 1;
  /** Four-slot Survival with letter balancing. Empty = no retries, absent = legacy rules. */
  readonly spacedPractice?: readonly number[];
}

// ── Commands (M0A_PLAN §3.3) ────────────────────────────────────────────────

/** A beast in the store: `slot` is reused, `serial` never (stable id for view and commands). */
export interface BeastRef {
  readonly slot: number;
  readonly serial: number;
}

export type SimCommand =
  | { readonly type: "test-cast"; readonly seat: number }
  | { readonly type: "soul-cast"; readonly seat: number; readonly slot: PrioritySlot; readonly origin?: PointU; readonly aim?: PointU | null }
  | import("../sim/run-events").RunEventCommand
  | { readonly type: "camp"; readonly seat: number; readonly reward: "qi" | "gold" }
  | { readonly type: "learn-meaning"; readonly seat: number; readonly enabled: boolean }
  | { readonly type: "dev-grant-talisman"; readonly seat: number; readonly talisman: TalismanId }
  | { readonly type: "dev-next-trial"; readonly kind: TrialKind }
  /** Dev builds (`devTools`): the stage's Thú Vương enters now, `aheadMm` in front of the nearest hero (boss reviews). */
  | { readonly type: "dev-summon-boss"; readonly aheadMm: number; readonly boss?: BossId }
  /** Dev builds: `amount` HP of hit damage to the live boss through the normal damage path (boss death reviews). */
  | { readonly type: "dev-damage-boss"; readonly amount: number }
  | { readonly type: "talisman-open"; readonly seat: number; readonly uid: number }
  | TrialResult
  | { readonly type: "hero-hp-band"; readonly seat: number; readonly band: HeroHpBand }
  | { readonly type: "card-shield"; readonly seat: number; readonly active: boolean }
  /** a–z as 0–25. `ms` also drives the opt-in carry window. `aim`: cursor on the ground (ô 4, ô 5), else null. */
  | { readonly type: "key"; readonly seat: number; readonly letter: number; readonly ms: number; readonly origin: PointU; readonly aim: PointU | null }
  /** Space releases a completed ultimate; origin and aim are sampled at release. */
  | { readonly type: "ultimate"; readonly seat: number; readonly origin: PointU; readonly aim: PointU | null }
  | { readonly type: "golden-space"; readonly seat: number; readonly ms: number }
  | { readonly type: "backspace"; readonly seat: number; readonly ms?: number }
  /** Esc releases a lock (D19: errors stay) or clears pending carry. */
  | { readonly type: "release"; readonly seat: number }
  /** Left click on a beast (or on the ground: null). */
  | { readonly type: "soft-target"; readonly seat: number; readonly beast: BeastRef | null }
  /** Đánh nền from `local` at the school's rate; the sim checks range from `origin`. */
  | { readonly type: "auto"; readonly seat: number; readonly beast: BeastRef; readonly origin: PointU }
  /** Sinh lực 0 in `local`: Trận Lực −5 % (solo), the seat is down 8 s. */
  | { readonly type: "down"; readonly seat: number; readonly origin: PointU }
  /** `local` blocked a hit with this ward: one charge less (clamped at 0). */
  | { readonly type: "ward-use"; readonly seat: number; readonly wardId: number }
  /** A strike from afar that would have reached the hero met his standing Heaven Bell: `hp` is what he would have lost. */
  | { readonly type: "bell-hit"; readonly seat: number; readonly hp: number }
  /** Key 1/2/3 → slot 0/1/2. */
  | { readonly type: "consumable"; readonly seat: number; readonly slot: number; readonly origin: PointU; readonly aim: PointU | null }
  | import("./data/shop-ranks").StockCommand
  | { readonly type: "buy"; readonly offer?: number; readonly seat: number; readonly item: ConsumableId }
  /** Build a mechanism on map slot 0–5. */
  | { readonly type: "place"; readonly offer?: number; readonly seat: number; readonly slot: number; readonly mech: MechanismId }
  | { readonly type: "upgrade"; readonly seat: number; readonly slot: number }
  | { readonly type: "sell"; readonly seat: number; readonly slot: number }
  /** Prep only: ô 3 and the tâm pháp. */
  | { readonly type: "loadout"; readonly auto?: "phi-kiem"; readonly slot4?: Slot4Choice; readonly seat: number; readonly guard: GuardChoice; readonly tamPhap: TamPhapId; readonly skills?: SkillSet }
  /** Enter in prep: wave 1's warning starts. */
  | { readonly type: "start" }
  /** Enter in a break that waits for it (Thư giãn, Học). */
  | { readonly type: "continue" }
  /** Prep: one Học trước word typed (Linh Sa per word, canon §14.2). */
  | { readonly type: "learn-ahead"; readonly seat: number; readonly wordId: string; readonly correct: boolean }
  /** Break: one Thẻ Ôn answer. */
  | { readonly type: "review-card"; readonly seat: number; readonly wordId: string; readonly correct: boolean }
  /** The view/bot has matched a card word; the sim never receives its letters. */
  | { readonly type: "card"; readonly seat: number; readonly pick: number; readonly choice: CardId | "renew" | "pass" }
  /** First match of an "unknown" profile: k from wave 1's measure, applied from wave 2 (canon §6.5). */
  | { readonly type: "pace-update"; readonly seat: number; readonly kPm: number };

export type SimCommandType = SimCommand["type"];

/** Inputs of the `local` layer only (replayed, never sent to the world). Arrows mask: up 1, down 2, left 4, right 8. */
export type LocalInput = { readonly type: "move-to"; readonly point: PointU } | { readonly type: "arrows"; readonly mask: number };

export const ARROW_MASK = { up: 1, down: 2, left: 4, right: 8 } as const;

/** One replay body entry at the tick it applies (canon §23.2). */
export type ReplayEntry = { readonly tick: number; readonly command: SimCommand } | { readonly tick: number; readonly local: LocalInput };

/** Replay tail: both hashes every 600 ticks and at the end. */
export interface ReplayHashes {
  readonly tick: number;
  readonly world: string;
  readonly local: string;
}

/** Presentation-only trial input. Relative milliseconds never enter the simulation hashes. */
export interface TrialKey { readonly key: string; readonly atMs: number }
export interface TrialKeyRecord {
  readonly seat: number;
  readonly uid: number;
  readonly keys: readonly TrialKey[];
  readonly vocabVersion: number;
  readonly textsVersion: number | null;
}

export interface Replay {
  readonly header: ReplayHeader;
  readonly body: readonly ReplayEntry[];
  readonly trialKeys?: readonly TrialKeyRecord[];
  readonly tail: readonly ReplayHashes[];
}

// ── Events (M0A_PLAN §3.4) ──────────────────────────────────────────────────

/** Match phases (canon §4.1): prep → warning → wave → break → … → lull → boss → victory | defeat. */
export type Phase = "prep" | "warning" | "wave" | "break" | "lull" | "boss" | "victory" | "defeat";

export type CastState = "held" | "resolved" | "fizzled";

/** What dealt a hit or a kill (share buckets, reports). */
export type HitSource =
  | "auto"
  | "slot1"
  | "slot2"
  | "slot3"
  | "slot4"
  | "slot5"
  | "seal"
  | "cleanse"
  | "mechanism"
  | "consumable"
  | "formation";

/** Share buckets (canon §7.3): typed by slot, auto, support (mechanism + consumable + formation). */
export type ShareBucket = "typed" | "auto" | "mechanism" | "consumable" | "formation";

/** A spell slot, a Seal on a beast, Cleanse on a node, or a pouch talisman trigger. */
export type WordSlotKind = "slot" | "seal" | "cleanse" | "talisman";

export type WordKeyResult = "lock" | "advance" | "done" | "wrong" | "stray" | "back" | "asleep";
export type WordReleaseReason = "done" | "target-gone" | "released" | "down" | "phase" | "replaced" | "fizzled";

export type LinhSaReason = "shop-roll" | "run-event" | "camp" | "goal" | "start" | "kill" | "wave-end" | "learn-ahead" | "review-card" | "build" | "upgrade" | "sell" | "buy" | "consume" | "card";

/** Every event carries its tick. Positions are metres for readers; the sim never reads events back. */
export type SimEvent = { readonly tick: number } & (
  | { readonly type: "shop-held"; readonly seat: number; readonly item: import("./data/shop-ranks").StockId; readonly rank: import("./data/shop-ranks").Rank }
  | { readonly type: "shop-rolled"; readonly seat: number; readonly fee: number }
  | { readonly type: "shop-free"; readonly seat: number; readonly item: ConsumableId; readonly rank: import("./data/shop-ranks").Rank }
  | { readonly type: "golden-open"; readonly seat: number; readonly id: number; readonly text: string; readonly hidden: readonly number[]; readonly until: number; readonly total: number }
  | { readonly type: "golden-progress"; readonly seat: number; readonly id: number; readonly typed: number; readonly result: "right" | "wrong" | "reveal" | "back" }
  | { readonly type: "golden-done"; readonly seat: number; readonly id: number; readonly tier: "Swift" | "Clear"; readonly gain: number; readonly x: number; readonly z: number; readonly radiusU: number; readonly hiddenErrors: number; readonly hiddenTicks: number; readonly elapsedTicks: number }
  | { readonly type: "golden-gone"; readonly seat: number; readonly id: number }
  | { readonly type: "soul-word"; readonly seat: number; readonly id: number; readonly wordId: string; readonly gain: number }
  | { readonly type: "chain-up"; readonly seat: number; readonly from: number; readonly to: number }
  | { readonly type: "chain-milestone"; readonly units: number; readonly seat: number; readonly at: number; readonly gain: number; readonly damagePm: number; readonly first: boolean }
  | { readonly type: "chain-drop"; readonly seat: number; readonly from: number; readonly to: number }
  | { readonly type: "chain-reset"; readonly seat: number; readonly from: number; readonly to: number }
  | { readonly type: "rhythm-start"; readonly seat: number; readonly ratioPm: number }
  | { readonly type: "rhythm-end"; readonly seat: number; readonly ratioPm: number }
  | { readonly type: "rhythm-reward"; readonly units: number; readonly seat: number; readonly gain: number }
  | { readonly type: "chain-shield-used"; readonly seat: number; readonly count: number }
  | { readonly type: "soul-gain"; readonly seat: number; readonly amount: number; readonly balance: number }
  | { readonly type: "soul-spend"; readonly seat: number; readonly slot: PrioritySlot; readonly amount: number; readonly balance: number }
  | { readonly type: "soul-short"; readonly seat: number; readonly slot: PrioritySlot; readonly missing: number }
  | { readonly type: "run-event-mark"; readonly stage: "warn" | "cancel"; readonly reason: "strays" | "spirit" | "duel"; readonly beast: BeastRef }
  | import("../sim/run-events").RunEventNotice
  | { readonly type: "path-summary"; readonly seat: number; readonly summary: PathSummary }
  | ({ readonly type: "path-pattern"; readonly seat: number; readonly path: CultivationPath; readonly actionId: number } & (
      | { readonly state: "start"; readonly reason: "clean-opener" | "prepared" }
      | { readonly state: "success"; readonly reason: "clean-pair" | "stored-release" | "cap"; readonly rewarded: boolean }
      | { readonly state: "break"; readonly reason: PathBreak }
    ))
  | { readonly type: "camp-pick"; readonly reward: "qi" | "gold" }
  | { readonly type: "sword-ready" }
  | { readonly type: "counter"; readonly slot: number; readonly saved: number }
  | ({ readonly type: "habit-tell"; readonly stage: "warn" | "counter" | "strike" | "cancel" } & HabitTell)
  | { readonly type: "foe-tell"; readonly stage: "warn" | "counter" | "strike" | "cancel"; readonly beast: BeastRef; readonly rule: FoeRule; readonly due: number }
  | { readonly type: "realm-open"; readonly ownerSeat: number; readonly uid: number; readonly talisman: TalismanId; readonly quick: boolean; readonly seats: readonly number[]; readonly trialLimitMs: number }
  | { readonly type: "realm-close"; readonly grade: GradeId; readonly accBps: number; readonly speedBps: number; readonly ownerSeat: number; readonly uid: number }
  | { readonly type: "talisman-cast"; readonly seat: number; readonly grade: GradeId; readonly talisman: TalismanId; readonly damagePm: number; readonly sizePm: number }
  | { readonly type: "talisman-drop"; readonly uid: number; readonly talisman: TalismanId; readonly tier: TalismanTier; readonly x: number; readonly z: number; readonly source: TalismanSource; readonly reason: TalismanDropReason }
  | { readonly type: "talisman-expire"; readonly uid: number }
  | { readonly type: "talisman-replaced"; readonly uid: number }
  | { readonly type: "talisman-pickup"; readonly seat: number; readonly uid: number }
  | { readonly type: "talisman-magnet"; readonly seat: number; readonly uid: number }
  | { readonly type: "talisman-swap"; readonly seat: number; readonly inUid: number; readonly outUid: number }
  | { readonly type: "talisman-blocked"; readonly uid: number }
  | { readonly type: "slot-state"; readonly seat: number; readonly slot: SlotId; readonly unlocked: boolean; readonly level: number; readonly grades?: readonly GradeId[] }
  | { readonly type: "slot-unlocked"; readonly seat: number; readonly slot: SlotId; readonly uid: number }
  | { readonly type: "slot-upgraded"; readonly seat: number; readonly slot: SlotId; readonly level: number; readonly gradeId: GradeId }
  | { readonly type: "slot-maxed"; readonly seat: number; readonly slot: SlotId; readonly uid: number }
  | { readonly type: "talisman-ready"; readonly seat: number; readonly uid: number }
  | { readonly type: "talisman-seal"; readonly seat: number; readonly uid: number }
  | { readonly type: "talisman-burn"; readonly seat: number; readonly uid: number }
  | { readonly type: "talisman-consumed"; readonly seat: number; readonly uid: number }
  | CardDrawEvent
  | { readonly type: "card-proc"; readonly seat: number; readonly kind: CardId; readonly x?: number; readonly z?: number }
  | { readonly type: "card-lifesteal"; readonly seat: number; readonly damage: number }
  | { readonly type: "card-offer"; readonly seat: number; readonly pick: number; readonly ids: CardOffer["ids"]; readonly words: CardWords; readonly renewsThisBreak: number }
  | { readonly type: "card-pick"; readonly seat: number; readonly pick: number; readonly id: CardId; readonly wordId: string; readonly merchant?: true }
  | { readonly type: "card-renew"; readonly seat: number; readonly pick: number; readonly cost: number; readonly renewsTotal: number; readonly renewsThisBreak: number }
  | { readonly type: "card-pass"; readonly seat: number; readonly pick: number; readonly linhSa: number }
  | { readonly type: "phase"; readonly phase: Phase; readonly wave: number; readonly endsAtTick: number }
  | { readonly type: "wave-start"; readonly wave: number; readonly waves: number; readonly gates: readonly GateId[] }
  | { readonly type: "wave-end"; readonly wave: number }
  | { readonly type: "victory"; readonly stars: 1 | 2 | 3 }
  | { readonly type: "defeat"; readonly wave: number }
  | {
      readonly type: "spawn-portal";
      readonly x: number;
      readonly z: number;
      readonly atTick: number;
      readonly count: number;
      readonly species: SpeciesId;
      /** Locked beast positions in metres, in spawn order. */
      readonly points: readonly { readonly x: number; readonly z: number }[];
    }
  | {
      readonly type: "spawn";
      readonly beast: BeastRef;
      readonly species: SpeciesId;
      readonly gate: GateId;
      readonly x: number;
      readonly z: number;
      readonly elite: EliteTraitId | null;
      readonly cluster: number;
      readonly summoned: boolean;
    }
  | {
      readonly type: "death";
      /** Present only in talisman mode; measured before the finishing strike. */
      readonly talisman?: boolean;
      readonly crowd?: number;
      readonly beast: BeastRef;
      readonly species: SpeciesId;
      readonly by: HitSource;
      readonly x: number;
      readonly z: number;
      /** Cluster id (−1 none) and whether this was its last beast. */
      readonly cluster: number;
      readonly clusterDone: boolean;
      readonly tier: FeedbackTier;
    }
  | {
      readonly type: "hit";
      /** Distinguishes Cloudpiercer from other slot2 damage, including card procs. */
      readonly cleave?: { readonly launchTick: number; readonly powerPm: number };
      readonly beast: BeastRef;
      readonly amount: number;
      readonly damageType: DamageType;
      readonly bucket: ShareBucket;
      readonly source: HitSource;
      /** The skill that dealt it; absent for Ấn, Tẩy, cards, mechanisms and older records. Read it before `source`. */
      readonly skill?: SkillId | BaseSkillId;
      readonly seat: number;
      readonly grade: Grade | null;
      readonly tier: FeedbackTier;
      readonly x: number;
      readonly z: number;
      readonly hpLeft: number;
      readonly crit?: true;
      readonly dot?: true;
    }
  | {
      readonly type: "cast";
      readonly state: CastState;
      readonly seat: number;
      readonly slot: SlotId | "seal" | "cleanse";
      /** The skill the slot held at the cast; absent for Ấn, Tẩy and older records. Read it before `slot`. */
      readonly skill?: SkillId | BaseSkillId;
      readonly actionId: number;
      readonly wordId: string;
      readonly origin: PointU;
    }
  | {
      readonly type: "skill-fx";
      /** Authoritative ground footprint; presentation must use these dimensions. */
      readonly radiusM?: number;
      readonly widthM?: number;
      readonly seat: number;
      readonly skill: string;
      readonly stage: "splash" | "volley" | "line" | "zone-open" | "zone-hit" | "zone-close" | "ultimate" | "auto" | "crescent-charge" | "crescent-launch" | "crescent-hit" | "crescent-end" | "frost-charge" | "frost-launch" | "frost-fall" | "frost-impact" | "frost-hit" | "frost-end" | "aegis-open" | "aegis-plan" | "aegis-charge" | "aegis-aim" | "aegis-strike" | "aegis-hit" | "aegis-cancel" | ForgeFx["stage"] | MirrorFx["stage"] | VanFx["stage"];
      readonly array?: {
        readonly castId: number;
        readonly castTick: number;
        readonly stakes?: readonly SwordStake[];
        readonly kind?: "stake" | "pulse" | "fall";
        readonly beast?: BeastRef;
        readonly pushMm?: number;
      };
      /** Ice meteor rain; `frost.stage` narrows the payload. frost-launch and frost-fall are never emitted any more. */
      readonly frost?: FrostFx;
      /** Myriad Swords; `van.stage` narrows the payload. */
      readonly van?: VanFx;
      /** The skills of sim/forge.ts; `forge.stage` narrows the payload. */
      readonly forge?: ForgeFx;
      readonly mirror?: MirrorFx;
      /** On -volley: a self of the hero swings these swords (sim/mirror.ts), 0–2. */
      readonly self?: number;
      /** Sword Ward r16 (sword-aegis.ts): x/z the origin, toX/toZ sword k's land point; the view never looks for foes. */
      readonly aegis?: {
        readonly castId: number;
        readonly castTick: number;
        /** Sword 0–2; on -cancel the first sword that will never launch. */
        readonly k: number;
        /** Survival: the origin follows the hero. */
        readonly follow?: true;
        readonly hits?: number;
        readonly beast?: BeastRef;
        readonly powerPm?: number;
        readonly pushMm?: number;
        readonly lift?: true;
      };
      /** Authoritative Crescent Barrage choreography; view never finds victims. */
      readonly crescent?: {
        /** On -charge: a self of the hero casts it (sim/mirror.ts). */
        readonly echo?: number;
        readonly castId: number;
        readonly castTick: number;
        readonly shot: number;
        readonly wave: number;
        readonly angleMdeg: number;
        readonly launchTick: number;
        /** Full width of this sweep, sizePm already applied. */
        readonly widthMm: number;
        /** One uniform scale for the whole picture: width, run and apex. 1000 = the approved lab size. */
        readonly sizePm: number;
        /** Unit × 1e6. The cast's axis on -charge; this sweep's own heading (angle added) on -launch, -hit and -end. */
        readonly dirX1e6: number;
        readonly dirZ1e6: number;
        readonly beast?: BeastRef;
        readonly pierce?: number;
        readonly killed?: true;
        /** On -end, emitted at once for each sweep that will never launch (seat down, match over). */
        readonly cancelled?: true;
      };
      readonly x: number;
      readonly z: number;
      readonly toX: number;
      readonly toZ: number;
      /** Swords or strikes in this beat (view picks the visual count from the tier). */
      readonly count: number;
    }
  /**
   * Shapes in metres (`local` tests itself against them at the strike tick, D34): circle centred on
   * (toX, toZ) with radius reachM; cone from its apex (x, z) towards (toX, toZ), length reachM, end
   * chord widthM; line from (x, z) towards (toX, toZ), length reachM, width widthM; cell a square of
   * side reachM centred on (toX, toZ).
   */
  | {
      readonly type: "telegraph";
      readonly stage: "start" | "strike" | "cancel";
      readonly id: number;
      readonly def: string;
      readonly shape: TelegraphShape;
      readonly x: number;
      readonly z: number;
      readonly toX: number;
      readonly toZ: number;
      readonly reachM: number;
      readonly widthM: number;
      readonly strikeTick: number;
      readonly answers: readonly TelegraphAnswer[];
      readonly source: BeastRef | null;
    }
  | { readonly type: "posture"; readonly source?: HitSource; readonly brokenUntil?: number; readonly stage: "change" | "break" | "recover"; readonly beast: BeastRef; readonly value: number; readonly max: number }
  | {
      readonly type: "formation";
      readonly what: "heart" | "node-off" | "node-on" | "linh-dich";
      readonly heart: number;
      readonly heartMax: number;
      readonly node: NodeId | null;
    }
  | { readonly type: "pillar"; readonly stage: "hit" | "crack"; readonly pillar: PillarId; readonly rams: number }
  | {
      readonly type: "mechanism";
      readonly stage: "trigger" | "built" | "upgraded" | "sold";
      readonly slot: number;
      readonly mech: MechanismId;
      readonly level: number;
      readonly x: number;
      readonly z: number;
    }
  | { readonly type: "consumable"; readonly rank?: import("./data/shop-ranks").Rank; readonly seat: number; readonly kind: ConsumableId; readonly x: number; readonly z: number }
  | { readonly type: "ward"; readonly stage: "start" | "block" | "end"; readonly wardId: number; readonly seat: number; readonly origin: PointU; readonly charges: number }
  | { readonly type: "linh-sa"; readonly seat: number; readonly delta: number; readonly total: number; readonly reason: LinhSaReason }
  | {
      readonly type: "word-assigned";
      readonly seat: number;
      /** Word store index. */
      readonly word: number;
      readonly kind: WordSlotKind;
      readonly slot: SlotId | null;
      readonly wordId: string;
      readonly text: string;
      readonly group: WordGroup;
      readonly assumed: boolean;
      readonly beast: BeastRef | null;
      readonly node: NodeId | null;
    }
  | { readonly type: "word-progress"; readonly seat: number; readonly word: number; readonly typed: number; readonly result: WordKeyResult; readonly letter: number }
  | {
      readonly type: "word-complete";
      readonly seat: number;
      readonly word: number;
      readonly wordId: string;
      readonly text: string;
      readonly grade: Grade;
      readonly errors: number;
      /** Survival card authority; omitted from legacy heart events. */
      readonly wrongKeys?: number;
      readonly slot?: SlotId | null;
      /** First key to last key, ticks. */
      readonly keyTicks: number;
      /** Wall time from the keys' `ms`, learning only. */
      readonly responseMs: number;
      readonly activity: ActivityType;
      /** The one scored learning event of this word in this match (canon §17). */
      readonly scored: boolean;
      readonly hintUsed: boolean;
      readonly channel: Channel;
    }
  | { readonly type: "word-released"; readonly seat: number; readonly word: number; readonly reason: WordReleaseReason }
  | { readonly type: "grade"; readonly seat: number; readonly word: number; readonly grade: Grade; readonly mqPm: number }
  /** A new word met for the first time: the app calls the ledger's `take` (canon §6.4). */
  | { readonly type: "word-first-seen"; readonly seat: number; readonly wordId: string; readonly channel: NewWordChannel }
  /** The pace director stepped (canon §13.2). */
  | { readonly type: "pace"; readonly lever: "spawn" | "elite" | "peak" | "lull" | "linh-dich"; readonly dir: 1 | -1; readonly amount: number; readonly spawnPm: number; readonly level: number }
  | { readonly type: "pace-update"; readonly seat: number; readonly kPm: number }
  | { readonly type: "rejected"; readonly command: SimCommandType; readonly reason: string }
  /** Survival slot bite; scaled by the sim, paid by the matching local seat. */
  | { readonly type: "hero-strike"; readonly seat: number; readonly hp: number; readonly source: BeastRef; readonly species: SpeciesId; readonly kind: "melee" }
  | { readonly type: "still-mind"; readonly seat: number; readonly stage: "layer" | "lost" | "pulse"; readonly layers: number }
  // From the `local` layer (its own event list, drained by the app with the world's).
  | { readonly type: "player-hit"; readonly attack?: string; readonly seat: number; readonly amount: number; readonly blocked: boolean; readonly x: number; readonly z: number }
  | { readonly type: "player-down"; readonly seat: number; readonly x: number; readonly z: number }
  | { readonly type: "player-up"; readonly seat: number; readonly x: number; readonly z: number }
);

export type SimEventType = SimEvent["type"];
/** The event of one type, e.g. `EventOf<"hit">`. */
export type EventOf<T extends SimEventType> = Extract<SimEvent, { readonly type: T }>;

/** The world's output queue (sim/events.ts EventQueue implements it); not hashed. */
export interface EventSink {
  push(event: SimEvent): void;
  /** Everything since the last drain, oldest first (the app, once a frame). */
  drain(): SimEvent[];
  /** Events of the last completed tick, without draining (the `local` layer reads its consumable, ward, cast, telegraph events). */
  lastTick(): readonly SimEvent[];
  /** The world's step closes its tick: what it pushed becomes `lastTick()` (optional, so hand-made test sinks still fit). */
  endTick?(): void;
  readonly length: number;
}

/** One entry of the new-word ledger (canon §6.4). */
export interface NewWordEntry {
  readonly wordId: string;
  readonly firstSeenMs: number;
  readonly channel: NewWordChannel;
}

/** The ledger's snapshot, stored as `.newwords` v1 (canon §6.4, §23.1). */
export interface NewWordsSnapshot {
  readonly v: 1;
  readonly entries: readonly NewWordEntry[];
}

// ── World state (canon §23.3: every field declared at step 0) ───────────────

/** Static inputs the per-system create functions get; the world does not exist yet. */
export interface WorldInit {
  readonly stage: StageDef;
  readonly header: ReplayHeader;
  readonly seed: number;
  readonly preset: Preset;
  readonly realm: number;
  /** g(K) × 1000 (canon §7.1). */
  readonly gPm: number;
  readonly seats: number;
  readonly rng: Rng;
}

/** One seat: the person or bot in it (canon §19.1). Owner: Lane 2 (kPm, downUntil), Lane 4 (chanNguyenPm), Lane 3 (softTarget). */
export interface SeatState {
  readonly seat: number;
  readonly human: boolean;
  readonly profile: SeatProfile;
  /** Pace k × 1000; `pace-update` may change it from wave 2 (canon §6.5). */
  kPm: number;
  /** Changed by `loadout` in prep. */
  loadout: Loadout;
  /** Chân Nguyên × 1000 (0–100 000), resolved Casts only, × 1 / k (canon §6.6). */
  chanNguyenPm: number;
  /** Tick the seat stands up after `down` (−1: standing). */
  downUntil: number;
  softTarget: BeastRef | null;
  /** Last resolved Cast tick (Dưỡng window, canon §8.2). */
  lastResolvedTick: number;
}

/** What a beast aims at (canon §10.1): never a real player. */
export type TargetRef =
  | { readonly kind: "heart" }
  | { readonly kind: "node"; readonly node: NodeId }
  | { readonly kind: "pillar"; readonly pillar: PillarId }
  | { readonly kind: "gate"; readonly gate: GateId }
  | { readonly kind: "bot"; readonly seat: number }
  | { readonly kind: "taunt"; readonly seat: number }
  | { readonly kind: "zone"; readonly telegraph: number };

export type BeastMode = "walk" | "bite" | "hold" | "throw" | "dive" | "ram" | "capture" | "stunned" | "downed" | "roar" | "leave";

/** Thế of an elite, general or boss (canon §10.7). */
export interface PostureState {
  value: number;
  max: number;
  /** Phá thế ends (−1: not broken). */
  brokenUntil: number;
  /** No Thế loss until this tick (15 s after a break). */
  immuneUntil: number;
  /** Typed HP carried below one whole W (Lane 5 posture.ts postureFromTypedHp: 1 Thế per whole W). */
  typedHp?: number;
}

/** One slow on a beast (canon §7.2: different sources multiply, same source keeps the strongest, total ≤ 60 %). */
export interface SlowEntry {
  readonly source: string;
  pct: number;
  until: number;
}

/** One beast. Owner: Lane 2 (alloc, spawn, movement on the field), Lane 5 (behaviour, posture, attacks), Lane 4 (hp via damageBeast). */
export interface BeastState {
  habitUsed?: true;
  chargedBiteUntil?: number;
  foeTells?: FoeTell[];
  /** Born during a film. Start the full warning once a target is available. */
  warningPending?: true;
  foeShield?: number;
  /** Remaining shell under the original hit order. Part of hashWorld. */
  legacyShield?: number;
  longDive?: boolean;
  readonly slot: number;
  serial: number;
  alive: boolean;
  /** Cleanup handled the death and freed the slot. */
  freed: boolean;
  species: SpeciesId;
  tier: BeastTier;
  /** Wave it belongs to (summons belong to the running wave, canon §4.1); 0: boss phase. */
  wave: number;
  gate: GateId;
  summoned: boolean;
  elite: EliteTraitId | null;
  general: boolean;
  boss: boolean;
  /** Swarm cluster id (−1: none). */
  cluster: number;
  // Position (u) and movement (Lane 2 field.ts, Lane 5 beasts.ts).
  x: number;
  z: number;
  /** Height above ground (flyers), u. */
  y: number;
  /** Flow-field cell index (−1: off the grid, flyers). */
  cell: number;
  /**
   * Walk speed after preset and traits, in u per tick × 1000 (N mm/s is N u per tick, so a
   * 1.4 m/s beast at preset 1.00 holds 1 400 000). sim/field.ts fieldStep moves round(speedPm / 1000)
   * u a tick unless the caller passes the step with its slows applied.
   */
  speedPm: number;
  bornAt: number;
  // Combat (Lane 4 combat.ts).
  hp: number;
  hpMax: number;
  armour: ArmourTier;
  resist: ArmourTier;
  /** ĐĐ (canon §14.2) × 100: W at K0 Cân bằng, elite × 1.6, summons 50 %. */
  threatW100: number;
  lastHitTick: number;
  killedBy: HitSource | null;
  killedBySeat: number;
  // Behaviour (Lane 5).
  mode: BeastMode;
  modeUntil: number;
  target: TargetRef | null;
  /** Next bite or attack tick (−1: none). */
  attackAt: number;
  /** Active telegraph id (−1: none). */
  telegraph: number;
  posture: PostureState | null;
  slows: SlowEntry[];
  /** Hard control (root, stun, down) ends; ticks under it (35 % cap, canon §8.3). */
  hardUntil: number;
  hardTicks: number;
  /** Live Ấn word index (−1: none). */
  seal: number;
  /** Thú tướng: Tru Đàn uses this wave and the next ready tick. */
  howls: number;
  howlReadyAt: number;
  /** Bite remainder carried between bites, ‰ of one Trận Lực point (Lane 5 pressure.ts). */
  biteCarryPm?: number;
}

export interface BeastStore {
  readonly list: BeastState[];
  readonly free: number[];
  nextSerial: number;
  live: number;
  nextCluster: number;
}

/** A group waiting for its tick or for room at its gate (canon §4.1, §13.3). */
export interface PendingGroup {
  /** Tick it may leave its gate (the director may move it: spawn gaps, peak, lull). */
  tick: number;
  readonly wave: number;
  /** The plan's group; the director may swap in a copy with one elite trait more or less. */
  group: WaveGroupDef;
  readonly summoned: boolean;
  /** Queue order among groups of the same tick (stable). */
  readonly seq: number;
}

/** Lane 2 waves.ts. */
export interface WaveState {
  /** Current or last wave, 1-based (0 before wave 1). */
  index: number;
  readonly total: number;
  /** Tick the running wave started (its clock only drives the spawn schedule). */
  startedAt: number;
  groupsTotal: number;
  groupsSpawned: number;
  /** Highest wave whose end (wave-end event, Linh Sa) was handled. */
  endedThrough: number;
  /** Breaks so far (Thẻ Ôn pay divides by the stage's break count). */
  breaks: number;
  /**
   * Kept false at M0a: the app stops stepping the world while a panel is open (M0A_PLAN §6.9),
   * which stops the break clock without a flag outside the replay.
   */
  breakHeld: boolean;
  lullStarted: boolean;
  /** The boss is on the field (it waits at gate A for room under the live cap). */
  bossStarted: boolean;
  /** Live beasts per wave index; index 0 is the boss phase (the boss and its Gọi Đàn). */
  liveByWave: number[];
}

/** Lane 2 spawn.ts. */
export interface SpawnState {
  /** Waiting groups by (tick, seq). */
  readonly pending: PendingGroup[];
  /** Next tick each gate may release a group (A, B, sky). */
  readonly gateReadyAt: number[];
  /** Last release on any gate (0.6 s between gates). */
  lastReleaseAt: number;
  /** Ticks a ready group waited because of the live cap. */
  capWaitTicks: number;
  nextSeq: number;
}

/** The kit's pace director and flow meter (kit balance/director.ts, flow.ts); hashed through `hashState()` only. */
export interface DirectorKit {
  readonly meter: FlowMeter;
  readonly pace: PaceDirector;
  /** Every number of both, integers (sim/hash.ts walks this instead of the objects). */
  hashState(): number[];
}

/** Lane 2 director.ts (kit PaceDirector, canon §13.2). */
export interface DirectorState {
  readonly enabled: boolean;
  /** Net steps (+ harder). */
  level: number;
  stepsThisWave: number;
  /** Spawn gap scale ‰ (±15 % a match); HP stays 1000 (the director never changes HP at M0a). */
  spawnPm: number;
  hpPm: number;
  /** Tick of the last judgement (−1: none). */
  lastEvalTick: number;
  /** Wave a Linh Dịch dropped in (one a wave; 0: none yet). */
  linhDichWave: number;
  /** Composition change charged by elite steps, ‰ of the stage's W (±10 % a match). */
  compositionPm: number;
  /** Next trait an elite step adds (cycles Cuồng, Thiết Bì, Hồi Nguyên). */
  eliteCursor: number;
  /** Fed to the meter once a tick: kills this tick (‰ of the route walked), dropped locks, damage counters at the last feed. */
  readonly kills: number[];
  abandons: number;
  lastTyped: number;
  lastOther: number;
  readonly kit: DirectorKit;
}

/** One flow field (Lane 2 field.ts), per cell of the 0.5 m grid. */
export interface FlowField {
  /** Grid cost to the heart edge (10 a straight step, 14 a diagonal; 0 at the edge; −1 unreachable). */
  readonly steps: Int32Array;
  /** Cell to walk towards (string-pulled); −2: the heart itself in a straight line; −1: unreachable. */
  readonly waypoint: Int32Array;
  /** Path length from the cell's centre to the heart's centre along the pulled path, u (−1 unreachable). */
  readonly pathU: Int32Array;
}

/** Flow fields (Lane 2 field.ts): derived from the stage and pillars, rebuilt when obstacles change; never hashed. */
export interface FieldRuntime {
  readonly cols: number;
  readonly rows: number;
  readonly cellMm: number;
  readonly cellU: number;
  /** North-west corner of the grid, u. */
  readonly minXU: number;
  readonly minZU: number;
  /** 1 where beasts may not stand (terrain, Trận Trụ, with FIELD.clearanceMm). */
  blocked: Uint8Array;
  /** One field per ground gate towards the heart; at M0a both gates share one (corridors per gate come with later stages). */
  flows: Readonly<Record<"A" | "B", FlowField>>;
  /** Bumped on every rebuild (readers cache by it). */
  version: number;
}

/** One Bàn Quyết entry (Lane 3 words.ts). */
export type LiveWordState = "ready" | "typing" | "held" | "cooldown" | "waiting" | "dim";

export interface LiveWord {
  readonly index: number;
  seat: number;
  kind: WordSlotKind;
  slot: SlotId | null;
  beast: BeastRef | null;
  node: NodeId | null;
  /** Deck index (header.deck) and its text. */
  deck: number;
  wordId: string;
  text: string;
  group: WordGroup;
  assumed: boolean;
  typed: number;
  errors: number;
  firstKeyTick: number;
  state: LiveWordState;
  /** Cooldown, held or rest end (−1: none). */
  until: number;
  /** Next word shown dim at 50 % while cooling down (deck index, −1 none). */
  next: number;
  // Lane 3 words.ts.
  /** Word slot in the seat's kit session (−1: not live). */
  kitSlot: number;
  /** Tick it went live (−1: not live). */
  born: number;
  /** The meaning or IPA shows while it is typed: reported as `hintUsed`. */
  hint: boolean;
  /** The entry waits in a jam (counted once per jam). */
  jammed: boolean;
  /** Fallback step it was dealt at (typing/fallback.ts). */
  step: FallbackStep;
  /** Its first key came (the recognition time of a new word is measured once). */
  firstLocked: boolean;
}

/** Fallback order of canon §6.2 (typing/fallback.ts): exact, length ±1, more familiar kind, then jam. */
export type FallbackStep = "exact" | "length" | "familiar" | "jam";

/** Per deck word use in this match (canon §6.4 meetings, §17 one scored event). */
export interface DeckUse {
  meetings: number;
  lastMeetTick: number;
  scored: boolean;
  /** Met first in this match (a new word that went through the ledger). */
  firstSeenTick: number;
}

export interface SeatWords {
  /** Locked word index (−1: none). */
  locked: number;
  /** Live word index per slot 1–5 (index 0 unused, −1 none). */
  readonly slots: number[];
  readonly seals: number[];
  cleanse: number;
}

export interface WordsState {
  /** Excess tenths of a letter per seat, only when balancing reviews. */
  reviewDebt?: number[];
  /** Per-seat explicit learning preference; absent preserves legacy replays. */
  learnMeaning?: boolean[];
  readonly live: LiveWord[];
  readonly free: number[];
  readonly seats: SeatWords[];
  readonly deckUse: DeckUse[];
  /** New words already used of header.newWordAllowance. */
  newUsed: number;
  /** Tick each letter a–z may start a live word again (1 s rest, canon §6.2). */
  readonly letterRest: number[];
  /** Live-word cap this match: min(preset cap; A − 3). */
  liveCap: number;
  /** kit WordPicker bag (deck indexes) per slot kind. */
  readonly bags: number[][];
  // Lane 3 words.ts.
  /** kit typing session per seat: first letters, router, live words. */
  readonly sessions: TypingSession[];
  /** kit live-word ledger per seat (sources: slot, seal, urgent; typing/fallback.ts SOURCES). */
  readonly ledgers: BudgetLedger[];
  /** kit deck index → header deck index, and back (−1: not dealable). */
  readonly deckOf: number[];
  readonly kitOf: number[];
  /** Picker bags: `bags[b]` is the order (header deck indexes), `bagKeys[b]` its key, `bagNext[b]` words dealt this round. */
  readonly bagKeys: string[];
  readonly bagNext: number[];
  /** Per seat: Chớp E_eff × 1000, E for word lengths (WPM), whether the Bàn Quyết is awake. */
  readonly flashE: number[];
  readonly wpm: number[];
  readonly awake: boolean[];
  /** Per seat: no fresh new word for the rest of this wave (a new word took > 1.5 s to start); 0 none. */
  readonly newPauseWave: number[];
  /** Per seat: tick of the last letter key while the Bàn Quyết was live (−1 none): a new word's recognition time counts from it. */
  readonly lastKeyTick: number[];
}

/** One Cast (canon §6.1). */
export interface Cast {
  readonly slotDamagePm?: number;
  readonly slotSizePm?: number;
  readonly talisman?: TalismanId;
  readonly gradeDamagePm?: number;
  readonly gradeSizePm?: number;
  readonly card?: CardWordEffect;
  readonly seat: number;
  readonly slot: SlotId | "seal" | "cleanse";
  /** seat × 2^20 + n. */
  readonly actionId: number;
  readonly wordId: string;
  readonly tick: number;
  readonly channel: Channel;
  readonly quality: Grade;
  readonly origin: PointU;
  readonly aim: PointU | null;
  state: CastState;
  /** Held Casts fizzle at this tick (3 s). */
  heldUntil: number;
  readonly target: BeastRef | null;
  readonly node: NodeId | null;
  /** Cast by a self of the hero (sim/mirror.ts): which one, and how far it stands from him (u). */
  readonly echo?: { readonly i: number; readonly dx: number; readonly dz: number };
}

/** Lane 3 cast.ts. */
export interface CastsState {
  /** Completed ultimate words, awaiting a fresh Space press. Never auto-retried. */
  readonly prepared: (Cast | null)[];
  readonly held: Cast[];
  /** Next n per seat. */
  readonly nextAction: number[];
  resolved: number;
  fizzled: number;
  /** Per seat: n of the last Cast emitted (actionId = seat × 2^20 + n); a Cast at or below it is a duplicate. */
  readonly lastAction: number[];
  /** Duplicate Casts dropped (CB6: always 0 in a healthy run). */
  duplicates: number;
}

/** A hit scheduled for its hit tick (Lane 4 skills.ts, canon §12.1). */
export interface PendingStrike {
  readonly card?: CardWordEffect;
  readonly id: number;
  readonly tick: number;
  readonly seat: number;
  readonly skill: string;
  readonly source: HitSource;
  readonly actionId: number;
  target: BeastRef | null;
  readonly at: PointU;
  readonly amount: number;
  readonly grade: Grade | null;
  readonly posture: number;
}

export interface SwordStake extends PointU {
  readonly angleDeg: number;
}

/** A Lạc Kiếm Trận zone (ô 4). */
export interface SkillZone {
  legacyDealt?: number;
  focusPaid?: number;
  readonly card?: CardWordEffect;
  readonly id: number;
  readonly seat: number;
  readonly skill: string;
  readonly at: PointU;
  readonly radiusU: number;
  readonly untilTick: number;
  nextBeat: number;
  readonly castTick: number;
  readonly stakes: readonly SwordStake[];
  readonly stakeHp: number;
  readonly fallHp: number;
  readonly stakeRadiusU: number;
  readonly fallRadiusU: number;
  /** Actual HP dealt across all three phases. */
  dealt: number;
  readonly cap: number;
}

export interface SeatSkills {
  /** Cooldown end per slot 1–5 (index 0 unused). */
  readonly cooldownUntil: number[];
  /** Ô 1 bands waiting (≤ 2). */
  bands: number;
  /** Kiếm Tâm extra sword, at most once every 3 s. */
  kiemTamReadyAt: number;
  /** Tích Kiếm ‰ (−8 % wave 1, +4 % a wave held, cap +24 %). */
  tichKiemPm: number;
}

export interface SkillsState {
  readonly seats: SeatSkills[];
  readonly strikes: PendingStrike[];
  readonly zones: SkillZone[];
  nextId: number;
}

/** Hộ thân world object (canon §9.1, §23.3). */
export interface Ward {
  readonly id: number;
  readonly seat: number;
  readonly originU: PointU;
  readonly radiusU: number;
  readonly untilTick: number;
  charges: number;
}

export interface WardsState {
  readonly list: Ward[];
  nextId: number;
}

export interface NodeState {
  readonly id: NodeId;
  readonly at: PointU;
  on: boolean;
  capturedBy: BeastRef | null;
  /** A capturer started standing here (−1: none). */
  captureFrom: number;
  /** Tẩy typed: lights again at this tick (−1: none). */
  relightAt: number;
  /** Live Tẩy word index (−1: none). */
  cleanse: number;
}

export interface PillarState {
  readonly id: PillarId;
  readonly at: PointU;
  readonly radiusU: number;
  rams: number;
  cracked: boolean;
}

/** Lane 4 formation.ts (canon §8.2). */
export interface FormationState {
  heart: number;
  readonly heartMax: number;
  readonly nodes: NodeState[];
  readonly pillars: PillarState[];
  /** Dưỡng healed so far (cap 15 % a match). */
  duongHealed: number;
  lastHeartHitTick: number;
}

export interface MechSlotState {
  rank?: import("./data/shop-ranks").Rank;
  owner?: number;
  readonly index: number;
  mech: MechanismId | null;
  level: number;
  /** Linh Sa paid in (refund base). */
  paid: number;
  /** Break id it was built or upgraded in (same-break sell refunds 100 %). */
  breakId: number;
  nextFire: number;
}

export interface MechanismsState {
  readonly slots: MechSlotState[];
}

export interface Wallet {
  linhSa: number;
  /** Thú Hạch of this match (kept 50 % on defeat). */
  thuHach: number;
}

/** Lane 4 economy.ts (canon §14.2, D34: wallets per seat live in the world). */
export interface EconomyState {
  readonly wallets: Wallet[];
  /** ΣĐĐ of the match × 100 (WaveDef, max summons at 50 %, no boss). */
  readonly sumThreatW100: number;
  /** The fund 900 × f. */
  readonly fund: number;
  paidKills: number;
  paidWaveEnds: number;
  paidLearning: number;
}

export interface ShopState {
  stalls?: import("./data/shop-ranks").Stall[];
  /** Increments at every break start (prep is 0). */
  breakId: number;
}

export interface SeatConsumables {
  readonly slots: { item: ConsumableId | null; count: number; ranks?: import("./data/shop-ranks").Rank[] }[];
  cooldownUntil: number;
}

export interface ConsumablesState {
  readonly seats: SeatConsumables[];
}

/** Damage share ledger (canon §7.3): effective damage (≤ HP left) by source. */
export interface ShareLedger {
  /** Typed by slot 1–5 (index 0 unused). */
  readonly typedBySlot: number[];
  seal: number;
  cleanse: number;
  auto: number;
  mechanism: number;
  consumable: number;
  formation: number;
}

export interface ActiveTelegraph {
  committed?: true;
  /** xa34: mechanism identity captured during the windup; never retarget a different build. */
  taotieMechanism?: { slot: number; mech: MechanismId; level: number; paid: number; breakId: number };
  /** xa32: victims locked at the jaw release; serials prevent slot reuse during the swallow. */
  taotieVictims?: readonly BeastRef[];
  readonly id: number;
  readonly def: string;
  readonly source: BeastRef | null;
  readonly from: PointU;
  readonly to: PointU;
  readonly reachU: number;
  readonly widthU: number;
  readonly startTick: number;
  strikeTick: number;
  cancelled: boolean;
}

/** Lane 5 telegraph.ts. */
export interface TelegraphsState {
  readonly active: ActiveTelegraph[];
  nextId: number;
}

/** Lane 5 boss.ts (canon §10.5). */
export interface BossState {
  burrow?: { readonly serial: number; readonly startTick: number; readonly moveTick: number; readonly endTick: number; moved: boolean };
  /** Summoned Taotie only: absent in every other mode, preserving their hashes. */
  taotie?: { serial: number; nextDevour: number; meals: number; empoweredAt: number };
  beast: BeastRef | null;
  /** 0 before the boss, then 1–3. */
  phase: number;
  roarUntil: number;
  nextSummon: number;
  nextCharge: number;
  /** W × 100 called by Gọi Đàn so far (≤ 30 % W_Vương). */
  summonedW100: number;
  /** The Vương died (Lane 2's victory check may read it). */
  defeated?: boolean;
  /** Live Gọi Đàn and Thiết Bối Xung telegraph ids (−1: none). */
  summonTelegraph?: number;
  chargeTelegraph?: number;
  /** Tru Đàn W × 100 called in wave `waveSummonWave` (≤ its WaveDef.summonMaxW100). */
  waveSummonWave?: number;
  waveSummonW100?: number;
  /** Strikes a boss with a ranged spit (BossActDef.spit) has started, for the bite / spit alternation. */
  strikes?: number;
}

/** Counters the bots and reports read (Lane 7). */
export interface RunStats {
  keys: number;
  wrongKeys: number;
  strayKeys: number;
  words: number;
  /** Words by grade: flash, perfect, good, ok, sloppy. */
  readonly grades: number[];
  castsHeld: number;
  castsResolved: number;
  castsFizzled: number;
  kills: number;
  maxLive: number;
  maxLiveWords: number;
  /** "nghẽn chữ đầu" and "nghẽn" of the fallback (canon §6.2). */
  firstLetterJams: number;
  fallbackJams: number;
  /** Base-word uses by slot 1–5, then seal, cleanse (index 0 unused). */
  readonly baseWordUses: number[];
  foeTicks: number;
  hardControlTicks: number;
  heartLost: number;
  downs: number;
  linhSaEarned: number;
  linhSaSpent: number;
}

/** Wall-clock values the rules never read (not hashed). */
export interface WallState {
  /** Last key `ms` per seat. */
  readonly lastKeyMs: number[];
  /** Per live word index: wall ms of its first and last key (learning only; Lane 3 words.ts). */
  wordFirstMs?: number[];
  wordLastMs?: number[];
}

/** A hero position in integer sim u, mirrored from the local layer in survival. */
export interface HeroPos {
  x: number;
  z: number;
}

/** Survival-only, replay-hashed ring ownership and reserved spawn portals. */
export interface SurvivalState {
  /** Recent ô 1 pushes: [beast serial, last tick], pruned at each sword hit. */
  slot1Pushes?: [number, number][];
  /** Last ward block per header seat index; only melee consults the gap. */
  wardLastBlockTick?: number[];
  /** Six cells per hero; a medium repeats its serial in two adjacent cells. */
  slots: number[][];
  /** Next bite per ring cell (−1: no settled owner). */
  biteAt: number[][];
  lastMeleeTick: number[];
  /** Solo loss; unlike heart, down never costs formation HP. */
  heroDown: boolean;
  /** Shared swarm cells retain every member's serial, including after their representative dies. */
  claims: { serial: number; hero: number; slot: number }[];
  /** Drawn once per wave, lazily at its first placement (also supports immediate boss calls). */
  spawnWave: number;
  spawnArcs: number;
  /** Beasts reserved by portals, included in the live cap. */
  portalCount: number;
  portals: {
    atTick: number;
    wave: number;
    summoned: boolean;
    group: WaveGroupDef;
    cluster: number;
    points: PointU[];
  }[];
}

/** T2: only survival+talisman owns this state; positions are integer sim u. */
export type HeroHpBand = 0 | 1 | 2;
export type TalismanSource = "swarm" | "small" | "medium" | "elite" | "general" | "boss";
export type TalismanDropReason = "random" | "forced-low-hp" | "elite" | "general" | "boss" | "pity";
export interface GroundTalisman {
  readonly landTick: number;
  /** Retry a blocked pickup only after this seat or its pouch changes. */
  blockedPouch?: string;
  readonly uid: number;
  readonly talisman: TalismanId;
  x: number;
  z: number;
  readonly expiresTick: number;
  readonly blinkFromTick: number;
  blocked?: boolean;
  magnetSeat?: number;
  magnetStartTick?: number;
  magnetFromX?: number;
  magnetFromZ?: number;
  /** A swapped-out uid cannot return to this seat before it leaves the attract radius. */
  leaveSeat?: number;
  /** Preserve a swapped uid's backlash history while it rests on the ground. */
  backlashes?: number;
  sealedUntil?: number;
  readyPending?: boolean;
}
export interface PouchTalisman {
  readonly uid: number;
  readonly talisman: TalismanId;
  /** Fixed LiveWord index, never compacted when another uid leaves. */
  readonly wordIndex: number;
  readonly expiresTick: number;
  sealed: boolean;
  sealedUntil: number;
  backlashes: number;
  /** T3 waits for T4's open/cooldown command after a completed trigger. */
  readyPending: boolean;
}
export interface TalismanKill {
  readonly talisman: boolean;
  readonly crowd: number;
}
export interface TalismanSlotState {
  unlocked: boolean;
  level: number;
  grades: GradeId[];
}
export interface TalismansState {
  /** One-based spell slots; slots 1–2 start open, slot 5 stays disabled. */
  readonly slotState: TalismanSlotState[][];
  /** NĐ6 only: immutable live positions at the first hit, discarded after cleanup. */
  strikeSnapshot: Record<string, readonly PointU[]>;
  nextStrikeId: number;
  /** Finishing hit attribution, retained by beast serial for this match. */
  readonly kills: Record<number, TalismanKill>;
  readonly pendingOpens: PendingRealmOpen[];
  realm?: TalismanRealm;
  readonly trialRng: RngStream;
  /** Slowest human E from the replay header, frozen at world creation. */
  readonly trialE: number;
  lastTrialKind?: TrialKind;
  readonly trialWordUses: Record<number, number>;
  /** Completed slot-one deck indexes, used only when the snapshot has no encountered words. */
  readonly slot1Seen: number[];
  invulnUntilTick?: number[];
  slowUntilTick?: number;
  readonly rng: RngStream;
  pityHalf: number;
  lowHpForcedWave: number;
  readonly hpBand: HeroHpBand[];
  readonly ground: GroundTalisman[];
  readonly pouch: PouchTalisman[][];
  readonly pouchSize: number[];
  realmCooldownUntil: number;
  quickCooldownUntil: number;
  nextUid: number;
  /** Bits 0/1 are the 66/33 percent thresholds, keyed by boss serial. */
  readonly bossDrops: Record<number, number>;
}

export interface TrialResult {
  readonly type: "trial-result";
  readonly seat: number;
  readonly uid: number;
  readonly accBps: number;
  readonly speedBps: number;
  readonly questionErrors: number;
  readonly slips: number;
  readonly timedOut: boolean;
  readonly quit: boolean;
  readonly keysDigest: string;
  /** Correct 8+ letter scripture tokens; absent means zero. */
  readonly longWordsCorrect?: number;
}
export interface PendingRealmOpen {
  readonly seat: number;
  readonly uid: number;
  readonly aim: PointU | null;
}
export interface TalismanRealm {
  readonly ownerSeat: number;
  readonly uid: number;
  readonly talisman: TalismanId;
  readonly openTick: number;
  readonly quick: boolean;
  readonly aim: PointU | null;
  readonly origin: PointU;
  readonly kind: TrialKind;
  readonly tier: TalismanTier;
  /** Compatibility name for T4's timeout consumer; always equal to limitMs. */
  readonly trialLimitMs: number;
  readonly limitMs: number;
  readonly expectedMs: number;
  readonly allowedSlips: number;
  readonly sentenceWords: number;
  readonly wordIdx: readonly number[];
  readonly seedForView: number;
  readonly forceTypedQuestion: boolean;
  readonly results: Record<number, TrialResult>;
  readonly waitingSeats: readonly number[];
}

/** Talisman-only authoritative defence; all positions and clocks are integers. */
export interface StillMindSeat {
  stillTicks: number; layers: number; moveTicks: number; pulseTick: number;
  x: number; z: number; typingTick: number; dashTick: number; sampledTick: number;
  strikeTick: number; strikeLayers: number; previousTick: number; previousLayers: number;
}

export interface SoulBubble {
  chainDebited?: true;
  readonly id: number;
  readonly word: number;
  readonly text: string;
  readonly born: number;
  until: number;
  readonly from: "sky" | "ground" | "seal";
  readonly at?: PointU;
  readonly beast?: BeastRef;
  typed: number;
}

export interface GoldenBubble {
  readonly id: number;
  readonly text: string;
  readonly hidden: readonly number[];
  readonly total: number;
  /** Soul clock deadline. -1 waits for a pre-existing word lock. */
  until: number;
  /** Cursor in the original sentence, including automatic punctuation. */
  typed: number;
  readonly misses: number[];
  hiddenErrors: number;
  /** Soul clock bounds of the first attempt, independent of the sentence timer. */
  hiddenStart: number;
  hiddenTicks: number;
  lastKeyAt: number;
}

export interface WordChain {
  count: number;
  longest: number;
  held: number;
  next: number;
  paidThrough: number;
  energyRemainder: number;
  damagePm: number;
  lastError: boolean;
  shield: boolean;
  steady: boolean;
  ratioPm: number;
  baselineMilliWpm: number;
  firstClock: number;
  sinceReward: number;
  readonly speeds: number[];
}

export interface SoulSeat {
  readonly chain?: WordChain;
  readonly cap: number;
  readonly bubbles: SoulBubble[];
  readonly drops: { at: PointU; serial: number; until: number }[];
  lastKillWave: number;
  clock: number;
  refillAt: number;
  nextId: number;
  balance: number;
  readyAt: number;
  lastWordId: string;
  streak: number;
  golden: GoldenBubble | null;
  readonly usedSentences: number[];
  nextGoldenAt: number;
  swallowUntil: number;
  bossTicks: number;
}

export interface World {
  films?: { seat: number; id: number; skill: SkillId; first: number; last: number }[];
  readonly souls?: SoulSeat[];
  readonly cultivation?: PathProgress[];
  readonly runEvents?: ReturnType<typeof import("../sim/run-events").createRunEvents>;
  readonly feel?: ReturnType<typeof import("../sim/feel").createFeel>;
  habits?: HabitState;
  foeWaves?: Partial<Record<FoeRule, number>>;
  readonly arena?: "fan" | "open";
  // Static inputs: never hashed (sim/world.ts HASH_SKIP).
  readonly stage: StageDef;
  readonly header: ReplayHeader;
  readonly field: FieldRuntime;
  // Match constants.
  readonly seed: number;
  readonly preset: Preset;
  readonly realm: number;
  readonly gPm: number;
  readonly liveCap: number;
  readonly newWordAllowance: number;
  readonly rng: Rng;
  // Clock and flow (Lane 2).
  tick: number;
  phase: Phase;
  /** Tick the current phase ends (−1: waits for a command or a condition). */
  phaseEndsAt: number;
  readonly seats: SeatState[];
  // Systems, one per lane-owned file.
  readonly beasts: BeastStore;
  readonly waves: WaveState;
  readonly spawn: SpawnState;
  readonly director: DirectorState;
  readonly words: WordsState;
  readonly casts: CastsState;
  readonly skills: SkillsState;
  readonly wards: WardsState;
  readonly formation: FormationState;
  readonly mechanisms: MechanismsState;
  readonly economy: EconomyState;
  readonly shop: ShopState;
  readonly consumables: ConsumablesState;
  readonly shares: ShareLedger;
  readonly telegraphs: TelegraphsState;
  readonly boss: BossState;
  /** Survival only; absent in heart so legacy hashes stay unchanged. Header seat order. */
  heroes?: HeroPos[];
  survival?: SurvivalState;
  talismans?: TalismansState;
  stillMind?: StillMindSeat[];
  /** Absent entirely in heart; no extra kit RNG stream. */
  cards?: CardsState;
  cardOffer?: CardOffer;
  readonly stats: RunStats;
  // Not hashed.
  readonly wall: WallState;
  readonly events: EventSink;
}

// ── The local layer (canon §9.1, D34): this machine's player ────────────────

export interface BarrierBuff {
  inside: boolean;
  /** Buff stays until this tick after leaving (1.5 s), then fades until `fadeUntil` (3 s). */
  graceUntil: number;
  fadeUntil: number;
  /** Re-entry joins after 1 s. */
  joinAt: number;
}

/** Lane 2 local/**. Hashed by hashLocal except `outbox` and `events`. Positions u, directions ‰ (unit vector × 1000). */
export interface LocalState {
  readonly seat: number;
  /** The world tick this layer runs before (set by stepLocal). */
  tick: number;
  x: number;
  z: number;
  hp: number;
  hpMax: number;
  shield: number;
  shieldUntil: number;
  /** Hồi Xuân Đan over 2 s: the dose, HP left to give, its first tick and its end (evenly over the ticks between). */
  healTotal: number;
  healLeft: number;
  healFrom: number;
  healUntil: number;
  down: boolean;
  downUntil: number;
  /** Right-click goal and the pulled path to it (waypoints, u). */
  moveTarget: PointU | null;
  readonly path: PointU[];
  /** Arrow keys held: up 1, down 2, left 4, right 8 (types.ts ARROW_MASK). */
  arrows: number;
  /** Unpushable until (Lưu Quang Bộ 0.3 s); the glide runs while `dashLeft` > 0. */
  dashUntil: number;
  dashLeft: number;
  dashX: number;
  dashZ: number;
  /** Last walk direction (the dash goes this way); north at the start. */
  facingX: number;
  facingZ: number;
  barrier: BarrierBuff;
  /** Next đánh nền command tick. */
  autoNext: number;
  /** Active only for the trial's area sweep. Serials survive slot reuse. */
  soulSweep?: { centre: PointU; until: number; struck: number[] };
  /** Highest telegraph id whose strike this layer already handled. */
  lastStrikeSeen: number;
  /** Allocated only after Taotie strikes hit; leaves legacy hashes unchanged. */
  taotieStrikeHits?: number[];
  taotieBeamHit?: { source: BeastRef | null; untilTick: number };
  lastTaotiePullTick?: number;
  /** Highest world tick whose events this layer has read (never twice). */
  seenTick: number;
  /** Survival only; absent in heart to preserve legacy local hashes. */
  survival?: {
    wave: number;
    cleanWordHealPm: number;
    cleanWordHealedHp: number;
    /** Modifiers a card, item or skill may set (owner 24/11: no innate heal); start from SURVIVAL.hero (0). */
    healPerCleanWordPm: number;
    breakHealPm: number;
    cards?: {
      healX10000: number;
      lifeX10000: number;
      lifeSecondX10000: number;
      lifeSecond: number;
      jadeX10000: number;
      overflowX10000: number;
      shieldGranted: number;
      shieldParts: { hp: number; until: number; kind: CardId }[];
      goldenUsed: boolean;
      shieldActive: boolean;
    };
  };
  /** Commands for the next world tick (drainLocalCommands). */
  readonly outbox: SimCommand[];
  /** player-hit, player-down, player-up for the app. */
  readonly events: SimEvent[];
}
