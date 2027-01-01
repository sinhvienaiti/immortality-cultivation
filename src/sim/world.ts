import { stepFilms } from "./skill-films";
import { stepHabits } from "./habits";
import { createRunEvents, chooseRunEvent, stepRunEvents, eventKill } from "./run-events";
import { checkActivity } from "../content/match-rules";
import { createFeel, stepQuiet, campPick } from "./feel";
import { applyDevCommand, scenarios } from "./dev-commands";
// Source: games/dragon-hold/src/sim/world.ts @06cd4e6 (adapted: canon §23 world with every lane's state, M0A_PLAN §3.2 step order, the local layer and runLog from the replay header)
/**
 * The Tu Tiên Thủ Ải world and its fixed 60 Hz step (canon §23, M0A_PLAN §3.2).
 * Pure TypeScript: no clock, no DOM, no three; randomness only from
 * `world.rng.<stream>` (spawn, combat, words, ai, loot, props; never crit, D09).
 * Every field of `World` is declared in content/types.ts; each lane writes the
 * create function of its own part (`create<X>State(init: WorldInit)`).
 *
 * Step order (fixed): commands → stepWords → stepWaves → stepSpawn →
 * stepDirector → stepBeasts → stepCasts → stepSkills → stepWards →
 * stepConsumables → stepAutoHits → stepMechanisms → stepBeastAttacks →
 * stepBoss → stepPosture → stepFormation → stepEconomy → cleanup (per dead
 * beast: words.onBeastGone, combat.onBeastKilled, economy.onBeastKilled,
 * waves.onBeastGone, then its `death`; then defeat, wave end, lull, victory)
 * → tick + 1. Lane 5's telegraph and elite steps run inside its own steps.
 *
 * The `local` layer (this machine's player, canon §9.1, D34) runs before each
 * world tick and reads the last tick's events; its commands (auto, down,
 * ward-use) go into the same tick as the keys (`stepMatch`). A replay holds
 * every command the world got, local ones included, and the local inputs
 * (canon §23.2); `runLog` rebuilds both `world` and `local` from it.
 * Owner: Lane 2.
 */
import { STAGES } from "../content/data/stage-m0a";
import { checkSkillSet } from "../content/data/skill-registry";
import { DEATH_TIER, PLAYER, SURVIVAL, gPm as gPmOf, matchMode } from "../content/rules";
import type { BeastRef, BeastState, LocalInput, LocalState, Phase, PointU, ReplayEntry, ReplayHeader, SeatState, SimCommand, StageDef, World, WorldInit } from "../content/types";
import { createRng } from "../kit/platform/rng";
import { createLocal, drainLocalCommands, drainLocalEvents, stepLocal } from "../local/index";
import { heroStart } from "../local/player";
import { stepBeasts } from "./beasts";
import { initStillMind, stepStillMind } from "./still-mind";
import { createBossState, stepBoss } from "./boss";
import { OPEN_FRONT_BOSS } from "../content/data/boss";
import { applyCard, createCardsState } from "./cards";
import { clearPattern, createProgress, pathSummary } from "./cultivation";
import { clearUltimate, createCastsState, releaseUltimate, stepCasts } from "./cast";
import { applyAuto, onBeastKilled as combatOnKill, stepAutoHits } from "./combat";
import { createConsumablesState, stepConsumables, useConsumable } from "./consumables";
import { createDirectorState, directorOnKill, directorOnRelease, stepDirector } from "./director";
import { createEconomyState, onBeastKilled as economyOnKill, payLearning, stepEconomy } from "./economy";
import { EventQueue, emit } from "./events";
import { createField } from "./field";
import { msToTicks, uToM } from "./fixed";
import { applyDown, createFormationState, stepFormation } from "./formation";
import { createMechanismsState, stepMechanisms } from "./mechanisms";
import { applyPaceUpdate } from "./pace";
import { stepPosture } from "./posture";
import { stepBeastAttacks } from "./pressure";
import { createShareLedger } from "./shares";
import { stockCommand } from "./shop-ranks";
import { buy, createShopState, place, sell, upgrade } from "./shop";
import { createSkillsState, stepSkills } from "./skills";
import { stepFoes } from "./foes";
import { createSpawnState, stepSpawn } from "./spawn";
import { createTelegraphsState } from "./telegraph";
import { cancelCrescents } from "./crescent-barrage";
import { cancelFrostLances } from "./frost-lance";
import { cancelForge, stepForgePressure } from "./forge";
import { cancelMirrors } from "./mirror";
import { cancelVanKiem } from "./van-kiem";
import { cancelAegis } from "./sword-aegis";
import { createTalismansState, onTalismanKill, stepTalismans } from "./talismans";
import { acceptTrialResult, closeRealm, copyTrialResult, isClosingTick, openPendingRealms } from "./realm";
import { stepBellWalls, strikeBell } from "./bell-wall";
import { createWardsState, stepWards, useWard } from "./wards";
import { checkWaves, continueBreak, createWaveState, onBeastGone as wavesOnGone, openPrep, startMatch, stepWaves } from "./waves";
import { editGolden, typeGolden, startGoldenClock } from "./golden";
import { createSoulSeat, groundSouls } from "./souls";
import { castTestSkill, castSoul } from "./cast";
import { setLearnMeaning, createWordsState, onBeastGone as wordsOnGone, onLearnAhead, onSeatDown, releaseLock, stepWords, typeBackspace, typeKey } from "./words";

/** Keys hashWorld skips: static config, wall clock, events (M0A_PLAN §3.1). */
export { HASH_SKIP } from "./hash";

const SLOT4_IDS: ReadonlySet<string> = new Set(["lac-kiem-tran", "nguyet-nhan-lien-hoan", "frost-lance"]);

/** A new world at tick 0 from the stage, the seed and the replay header (canon §23.2), in prep. */
export function createWorld(stage: StageDef, seed: number, header: ReplayHeader): World {
  checkActivity(header);
  if (header.arena && header.mode !== "survival") throw new Error("match: arena " + header.arena + " needs survival");
  if (header.arena && stage.arena !== header.arena) stage = { ...stage, arena: header.arena };
  // The open-field front assault ends on its own boss (OPEN_FRONT_BOSS); world.stage carries it for every reader.
  if (header.mode === "survival" && header.arena === "open" && header.spawn !== "ring" && !stage.battle && stage.boss !== null && stage.boss !== OPEN_FRONT_BOSS.boss) {
    stage = { ...stage, boss: OPEN_FRONT_BOSS.boss };
  }
  if (header.activity?.id === "king-hunt" && stage.boss !== STAGES[header.stageId]!.boss) throw new Error("hunt: wrong king");
  if (header.stageId !== stage.id) throw new Error("world: header names stage " + header.stageId + ", got " + stage.id);
  if (header.seats.length === 0) throw new Error("world: the header has no seat");
  if (header.path !== undefined && (header.skillMode === "talisman" || (header.path !== "sword" && header.path !== "sigil"))) {
    throw new Error("world: sword and sigil require a slot match");
  }
  const skills = header.loadout.skills;
  if (skills !== undefined) {
    if (!checkSkillSet(skills)) throw new Error("world: loadout.skills needs four different skills, got " + JSON.stringify(skills));
    if (header.loadout.slot4 !== undefined) throw new Error("world: loadout has both skills and slot4");
    if (header.skillMode === "talisman") throw new Error("world: loadout.skills does not go with talismans");
    if (header.swordKey2 !== undefined) throw new Error("world: loadout.skills does not go with swordKey2");
  }
  const realm = stage.realm;
  const g = gPmOf(realm);
  const rng = createRng(seed >>> 0);
  const init: WorldInit = { stage, header, seed: seed >>> 0, preset: header.preset, realm, gPm: g, seats: header.seats.length, rng };
  const seats: SeatState[] = header.seats.map((row, index) => ({
    seat: row.seat,
    human: header.mode === "survival" && header.skillMode === "talisman" ? row.human ?? index === 0 : index === 0,
    profile: { e: row.profile.e, a: row.profile.a, cv: row.profile.cv },
    kPm: row.kPm,
    loadout: {
      ...(header.souls ? { auto: "phi-kiem" as const } : {}),
      guard: header.loadout.guard,
      tamPhap: header.loadout.tamPhap,
      ...(header.loadout.slot4 !== undefined ? { slot4: header.loadout.slot4 } : {}),
      ...(skills !== undefined ? { skills: [skills[0], skills[1], skills[2], skills[3]] as const } : {}),
    },
    chanNguyenPm: 0,
    downUntil: -1,
    softTarget: null,
    lastResolvedTick: -1,
  }));
  const world: World = {
    ...(header.souls ? { souls: seats.map(s => createSoulSeat(s.profile.e, header.wordChain)) } : {}),
    ...(header.runEvents ? { runEvents: createRunEvents(header.runEvents) } : {}),
    ...(header.feel && skills && seats.length === 1 ? { feel: createFeel(header.feel) } : {}),
    stage,
    header,
    ...(header.arena ? { arena: header.arena } : {}),
    field: createField(stage),
    seed: seed >>> 0,
    preset: header.preset,
    realm,
    gPm: g,
    liveCap: matchMode(header) === "survival" ? SURVIVAL.cap.live[header.preset] : stage.liveCap,
    newWordAllowance: header.newWordAllowance,
    rng,
    tick: 0,
    phase: "prep",
    phaseEndsAt: -1,
    seats,
    beasts: { list: [], free: [], nextSerial: 1, live: 0, nextCluster: 0 },
    waves: createWaveState(init),
    spawn: createSpawnState(init),
    director: createDirectorState(init),
    words: createWordsState(init),
    casts: createCastsState(init),
    ...(header.path ? { cultivation: seats.map(createProgress) } : {}),
    skills: createSkillsState(init),
    wards: createWardsState(init),
    formation: createFormationState(init),
    mechanisms: createMechanismsState(init),
    economy: createEconomyState(init),
    shop: createShopState(init),
    consumables: createConsumablesState(init),
    shares: createShareLedger(),
    telegraphs: createTelegraphsState(init),
    boss: createBossState(init),
    ...(matchMode(header) === "survival" ? {
      cards: createCardsState(seed),
      heroes: seats.map(() => heroStart(stage, "survival")),
      survival: {
        slots: seats.map(() => [-1, -1, -1, -1, -1, -1]),
        biteAt: seats.map(() => [-1, -1, -1, -1, -1, -1]),
        lastMeleeTick: seats.map(() => -1_000_000), heroDown: false,
        claims: [], spawnWave: -1, spawnArcs: 0, portalCount: 0, portals: [],
      },
      ...(header.skillMode === "talisman" ? { talismans: createTalismansState(seed, seats.length, header) } : {}),
    } : {}),
    stats: {
      keys: 0, wrongKeys: 0, strayKeys: 0, words: 0, grades: [0, 0, 0, 0, 0], castsHeld: 0, castsResolved: 0, castsFizzled: 0, kills: 0, maxLive: 0,
      maxLiveWords: 0, firstLetterJams: 0, fallbackJams: 0, baseWordUses: new Array<number>(header.skillMode === "talisman" ? 9 : 8).fill(0), foeTicks: 0, hardControlTicks: 0, heartLost: 0, downs: 0,
      linhSaEarned: 0, linhSaSpent: 0,
    },
    wall: { lastKeyMs: header.seats.map(() => 0) },
    events: new EventQueue(),
  };
  initStillMind(world);
  openPrep(world);
  return world;
}

/** A survival hero's position by seat number (the array follows header order). */
export function heroPos(world: World, seat: number): PointU | null {
  if (!world.heroes) return null;
  const index = world.seats.findIndex((row) => row.seat === seat);
  return world.heroes[index] ?? null;
}

const finished = (phase: Phase): boolean => phase === "victory" || phase === "defeat";

/** One 60 Hz tick with this tick's commands (`local` already ran, M0A_PLAN §3.2). */
export function step(world: World, commands: readonly SimCommand[] = []): void {
  if (!finished(world.phase)) {
    if (world.talismans?.realm) {
      for (const command of commands) if (command.type === "trial-result") applyCommand(world, command);
      if (!isClosingTick(world, [])) {
        for (const command of commands) if (command.type !== "trial-result") rejected(world, command, "realm");
        return;
      }
      closeRealm(world);
      for (const command of commands) {
        if (command.type === "trial-result") continue;
        if (command.type === "card-shield" || command.type === "hero-hp-band" || command.type === "auto" || command.type === "down" || command.type === "ward-use" || command.type === "bell-hit") applyCommand(world, command);
        else rejected(world, command, "realm");
      }
    } else for (const command of commands) applyCommand(world, command);
    for (const seat of world.seats) if (seat.downUntil >= 0 && world.tick >= seat.downUntil) seat.downUntil = -1;
    if (!world.cardOffer) stepWords(world);
    stepWaves(world);
    stepSpawn(world);
    if (world.skills.forge?.length) stepForgePressure(world);
    if (world.header.foes === 2) stepFoes(world);
    stepDirector(world);
    stepBeasts(world);
    stepCasts(world);
    stepStillMind(world);
    stepSkills(world);
    stepWards(world);
    stepConsumables(world);
    stepAutoHits(world);
    stepMechanisms(world);
    stepBeastAttacks(world);
    stepBoss(world);
    stepBellWalls(world);
    stepPosture(world);
    stepFormation(world);
    stepEconomy(world);
    const endedBefore = world.waves.endedThrough;
    stepTalismans(world);
    cleanup(world);
    if (world.runEvents) stepRunEvents(world);
    if (world.header.habits === 1) stepHabits(world);
    if (world.feel) stepQuiet(world);
    if (finished(world.phase)) {
      cancelCrescents(world);
      cancelAegis(world);
      cancelFrostLances(world);
      cancelVanKiem(world);
      cancelForge(world);
      cancelMirrors(world);
      world.skills.zones.length = 0;
      const strikes = world.skills.strikes;
      for (let i = strikes.length - 1; i >= 0; i--) if (strikes[i]!.kind === "line") strikes.splice(i, 1);
    }
    if (world.talismans) world.talismans.strikeSnapshot = {};
    if (world.waves.endedThrough !== endedBefore || finished(world.phase)) {
      for (let seat = 0; seat < world.seats.length; seat += 1) {
        clearPattern(world, seat, "phase");
        clearUltimate(world, seat);
        const summary = finished(world.phase) && pathSummary(world, seat);
        if (summary) emit(world, { type: "path-summary", seat, summary });
      }
    }
  }
  if (!finished(world.phase)) openPendingRealms(world);
  world.events.endTick?.();
  stepFilms(world);
  world.tick += 1;
}

/** Kill consequences in a fixed order, frees slots, then defeat, wave end, lull and victory. */
function cleanup(world: World): void {
  let drops: BeastState[] | undefined;
  const store = world.beasts;
  for (const beast of store.list) {
    if (beast.alive || beast.freed) continue;
    beast.freed = true;
    const killed = beast.killedBy !== null;
    if (world.souls) drops ??= [];
    wordsOnGone(world, beast, drops);
    if (killed) {
      combatOnKill(world, beast);
      const before = world.stats.linhSaEarned;
      economyOnKill(world, beast);
      if (world.runEvents?.active) eventKill(world, beast, world.stats.linhSaEarned - before);
      onTalismanKill(world, beast);
      directorOnKill(world, beast);
    }
    wavesOnGone(world, beast);
    if (killed) {
      emit(world, {
        type: "death",
        ...(world.talismans ? world.talismans.kills[beast.serial] : {}),
        beast: { slot: beast.slot, serial: beast.serial },
        species: beast.species,
        by: beast.killedBy!,
        x: uToM(beast.x),
        z: uToM(beast.z),
        cluster: beast.cluster,
        clusterDone: beast.cluster >= 0 && isClusterLast(world, beast),
        tier: DEATH_TIER[beast.tier],
      });
    }
    store.free.push(beast.slot);
    store.live -= 1;
  }
  // Resolve all freed Seal places first. Pool slot order is unrelated to spawn serial.
  if (drops) for (const beast of drops.sort((a, b) => b.serial - a.serial)) groundSouls(world, beast);
  if (world.survival?.heroDown) {
    world.phase = "defeat";
    world.phaseEndsAt = -1;
    emit(world, { type: "phase", phase: "defeat", wave: world.waves.index, endsAtTick: -1 });
    emit(world, { type: "defeat", wave: world.waves.index });
    return;
  }
  if (!world.survival && world.formation.heart <= 0) {
    world.formation.heart = 0;
    world.phase = "defeat";
    world.phaseEndsAt = -1;
    emit(world, { type: "phase", phase: "defeat", wave: world.waves.index, endsAtTick: -1 });
    emit(world, { type: "defeat", wave: world.waves.index });
    return;
  }
  checkWaves(world);
}

/** No other beast of `beast`'s cluster is alive or waiting for cleanup: it was the last (economy pays a cluster once). */
export function isClusterLast(world: World, beast: BeastState): boolean {
  if (beast.cluster < 0) return true;
  for (const other of world.beasts.list) {
    if (other === beast || other.cluster !== beast.cluster) continue;
    if (other.alive || !other.freed) return false;
  }
  return true;
}

const rejected = (world: World, command: SimCommand, reason: string): void => emit(world, { type: "rejected", command: command.type, reason });

/** Routes one command to the system that owns it; systems reject what their phase forbids with `rejected`. */
export function applyCommand(world: World, command: SimCommand): void {
  if (command.type === "learn-meaning") {
    setLearnMeaning(world, command.seat, command.enabled);
    return;
  }
  if (scenarios && applyDevCommand(world, command)) return;
  if (command.type === "talisman-open") {
    if (world.talismans) rejected(world, command, "internal-only");
    return;
  }
  if (command.type === "trial-result") {
    if (!world.talismans) return;
    const realm = world.talismans.realm;
    if (acceptTrialResult(realm, [], command)) realm!.results[command.seat] = copyTrialResult(command);
    else rejected(world, command, "trial-result");
    return;
  }
  if (world.talismans?.realm) return rejected(world, command, "realm");
  if ("seat" in command && world.seats[command.seat] === undefined) {
    rejected(world, command, "seat");
    return;
  }
  if (scenarios && command.type === "test-cast") {
    if (world.cardOffer) return rejected(world, command, "card-offer");
    return castTestSkill(world, command.seat);
  }
  if (world.cardOffer) {
    switch (command.type) {
      case "key":
      case "golden-space":
      case "backspace":
      case "release":
      case "ultimate":
      case "soul-cast":
      case "continue":
      case "shop-hold":
      case "shop-roll":
      case "buy":
      case "place":
      case "upgrade":
      case "sell":
      case "review-card":
        return rejected(world, command, "card-offer");
    }
  }
  switch (command.type) {
    case "run-event":
      if (!chooseRunEvent(world, command)) rejected(world, command, "event-choice");
      return;
    case "hero-hp-band":
      if (world.runEvents && (command.band === 0 || command.band === 1 || command.band === 2)) world.runEvents.hpBand = command.band;
      if (world.talismans && (command.band === 0 || command.band === 1 || command.band === 2)) world.talismans.hpBand[command.seat] = command.band;
      return;
    case "card-shield":
      if (world.cards && command.seat === 0) world.cards.counters.shield = command.active ? 1 : 0;
      return;
    case "camp":
      if (!campPick(world, command)) rejected(world, command, "phase");
      return;
    case "card": {
      const hadOffer = !!world.cardOffer;
      applyCard(world, command);
      if (world.runEvents && hadOffer && !world.cardOffer && world.phase === "break") {
        world.runEvents.cardWave = world.waves.index;
        stepRunEvents(world);
      }
      return;
    }
    case "key":
      world.wall.lastKeyMs[command.seat] = command.ms;
      if (world.talismans) {
        const slot = world.words.live.find(w => w.seat === command.seat && w.kind === "slot" && w.slot === 1);
        const index = slot?.deck ?? -1;
        const before = world.stats.words;
        typeKey(world, command);
        if (index >= 0 && slot?.state === "held" && world.stats.words > before && !world.talismans.slot1Seen.includes(index)) world.talismans.slot1Seen.push(index);
        return;
      }
      if (world.souls && typeGolden(world, command.seat, command.letter)) return;
      typeKey(world, command);
      if (world.souls) startGoldenClock(world, command.seat);
      return;
    case "golden-space":
      if (world.souls) typeGolden(world, command.seat, " ");
      return;
    case "soul-cast":
      return castSoul(world, command);
    case "ultimate":
      return releaseUltimate(world, command);
    case "backspace":
      if (world.souls && editGolden(world, command.seat, false)) return;
      typeBackspace(world, command.seat, command.ms);
      if (world.souls) startGoldenClock(world, command.seat);
      return;
    case "release":
      if (world.souls && editGolden(world, command.seat, true)) return;
      // Escape can also just cancel pending carry before opening the pause menu.
      if (!world.words.carry || world.words.seats[command.seat]!.locked >= 0) directorOnRelease(world);
      releaseLock(world, command.seat, true);
      if (world.souls) startGoldenClock(world, command.seat);
      return;
    case "soft-target": {
      // Left click on a beast keeps it as the soft target until it dies or a click on the ground (canon §5.1).
      const seat = world.seats[command.seat]!;
      seat.softTarget = command.beast !== null && beastAt(world, command.beast) !== null ? { slot: command.beast.slot, serial: command.beast.serial } : null;
      return;
    }
    case "auto":
      return applyAuto(world, command);
    case "down": {
      if (world.survival && world.seats.length === 1) {
        world.survival.heroDown = true;
        return;
      }
      const seat = world.seats[command.seat]!;
      if (seat.downUntil > world.tick) return rejected(world, command, "down");
      // Survival locals never get up (local/down.ts). Keep their seats down too,
      // even when the second hero outlives the first by more than PLAYER.downMs.
      seat.downUntil = world.survival ? Number.MAX_SAFE_INTEGER : world.tick + msToTicks(PLAYER.downMs);
      if (world.survival && world.seats.every(s => s.downUntil > world.tick)) world.survival.heroDown = true;
      onSeatDown(world, command.seat);
      return applyDown(world, command);
    }
    case "ward-use":
      return useWard(world, command);
    case "bell-hit":
      strikeBell(world, command.seat, command.hp);
      return;
    case "consumable":
      return useConsumable(world, command);
    case "shop-hold":
    case "shop-roll":
      return stockCommand(world, command);
    case "buy":
      return buy(world, command);
    case "place":
      return place(world, command);
    case "upgrade":
      return upgrade(world, command);
    case "sell":
      return sell(world, command);
    case "loadout": {
      if (world.header.activity?.id === "hidden-paths" || world.header.activity?.id === "daily-trial" || world.header.activity?.id === "king-hunt") return rejected(world, command, "skills");
      if (world.phase !== "prep") return rejected(world, command, "phase");
      // Four-slot matches change `skills`, older ones `slot4`; the header says which, so a replay never mixes them.
      if (command.auto !== undefined && (!world.souls || command.auto !== "phi-kiem")) return rejected(world, command, "auto");
      const fourSkills = world.header.loadout.skills !== undefined;
      if (command.skills !== undefined && (!fourSkills || !checkSkillSet(command.skills))) return rejected(world, command, "skills");
      if (command.slot4 !== undefined && fourSkills) return rejected(world, command, "skills");
      if (command.slot4 !== undefined && !SLOT4_IDS.has(command.slot4)) return rejected(world, command, "slot4");
      const seat = world.seats[command.seat]!;
      // Guard/tamPhap-only commands keep the prep choice without adding a default key.
      const slot4 = command.slot4 !== undefined ? command.slot4 : seat.loadout.slot4;
      const skills = command.skills ?? seat.loadout.skills;
      seat.loadout = { ...(world.souls ? { auto: "phi-kiem" as const } : {}), guard: command.guard, tamPhap: command.tamPhap, ...(slot4 !== undefined ? { slot4 } : {}),
        ...(skills !== undefined ? { skills: [skills[0], skills[1], skills[2], skills[3]] as const } : {}) };
      return;
    }
    case "start":
      return startMatch(world);
    case "continue":
      return continueBreak(world);
    case "learn-ahead":
      if (world.phase !== "prep") return rejected(world, command, "phase");
      // Lane 3 books a new word's first meeting (canon §6.4) before the pay.
      onLearnAhead(world, command);
      if (command.correct) payLearning(world, command.seat, "learn-ahead");
      return;
    case "review-card":
      if (world.phase !== "break") return rejected(world, command, "phase");
      if (command.correct) payLearning(world, command.seat, "review-card");
      return;
    case "pace-update":
      return applyPaceUpdate(world, command);
  }
}

/**
 * One match tick for the app and the bots: the local layer (with this tick's
 * local inputs) runs first, then the world with `commands` followed by the
 * local layer's own (auto, down, ward-use). Appends what it fed to `log` when
 * given, in the replay's shape (canon §23.2); returns the commands fed.
 */
export function stepMatch(world: World, local: LocalState, inputs: readonly LocalInput[], commands: readonly SimCommand[], log?: ReplayEntry[]): SimCommand[] {
  const tick = world.tick;
  const closing = isClosingTick(world, commands);
  if (world.talismans?.realm && !closing) return [];
  stepLocal(local, world, inputs, closing);
  const own = drainLocalCommands(local);
  // Card shield status is sampled before this tick's typing; its command is replayed in that order.
  const fed = closing
    ? [...commands.filter(c => c.type === "trial-result"), ...own.filter(c => c.type === "card-shield"), ...own.filter(c => c.type !== "card-shield")]
    : [...own.filter((command) => command.type === "card-shield"), ...commands, ...own.filter((command) => command.type !== "card-shield")];
  if (log) {
    for (const input of inputs) log.push({ tick, local: input });
    for (const command of fed) log.push({ tick, command });
  }
  step(world, fed);
  return fed;
}

/**
 * Rebuilds `world` and `local` from a replay header and body up to
 * `untilTick` (canon §23.2): each tick the local layer gets its logged inputs,
 * then the world gets every logged command of that tick (the local layer's
 * own included, so its fresh outbox is dropped). The body is in tick order.
 */
export function runLog(header: ReplayHeader, log: readonly ReplayEntry[], untilTick: number): { readonly world: World; readonly local: LocalState } {
  const stage = STAGES[header.stageId];
  if (!stage) throw new Error("runLog: unknown stage " + header.stageId);
  const world = createWorld(stage, header.seed, header);
  const local = createLocal(header.seats[0]!.seat, world.stage, world.gPm, matchMode(header));
  const commands: SimCommand[] = [];
  const inputs: LocalInput[] = [];
  let next = 0;
  while (world.tick < untilTick) {
    commands.length = 0;
    inputs.length = 0;
    while (next < log.length && log[next]!.tick <= world.tick) {
      const entry = log[next++]!;
      if ("command" in entry) commands.push(entry.command);
      else inputs.push(entry.local);
    }
    const closing = isClosingTick(world, commands);
    if (world.talismans?.realm && !closing) break;
    stepLocal(local, world, inputs, closing);
    drainLocalCommands(local);
    drainLocalEvents(local);
    step(world, commands);
  }
  return { world, local };
}

/** Takes a free beast slot (or a new one) with a fresh serial; the caller fills the species fields. */
export function allocBeast(world: World): BeastState {
  const store = world.beasts;
  const reuse = store.free.pop();
  const slot = reuse ?? store.list.length;
  const beast: BeastState = {
    slot, serial: store.nextSerial, alive: true, freed: false, species: "thach-thu", tier: "swarm", wave: 0, gate: "A", summoned: false, elite: null,
    general: false, boss: false, cluster: -1, x: 0, z: 0, y: 0, cell: -1, speedPm: 0, bornAt: world.tick, hp: 1, hpMax: 1, armour: 0, resist: 0,
    threatW100: 0, lastHitTick: -1, killedBy: null, killedBySeat: -1, mode: "walk", modeUntil: -1, target: null, attackAt: -1, telegraph: -1, posture: null,
    slows: [], hardUntil: -1, hardTicks: 0, seal: -1, howls: 0, howlReadyAt: 0,
  };
  store.nextSerial += 1;
  store.live += 1;
  if (reuse === undefined) store.list.push(beast);
  else store.list[slot] = beast;
  return beast;
}

/** The live beast a ref names, or null when it died or the slot was reused. */
export function beastAt(world: World, ref: BeastRef): BeastState | null {
  const beast = world.beasts.list[ref.slot];
  return beast && beast.alive && beast.serial === ref.serial ? beast : null;
}

/** The seat lies down (canon §4.1): no keys, no đan phù, no auto attack. */
export function seatDown(world: World, seat: number): boolean {
  return (world.seats[seat]?.downUntil ?? -1) > world.tick;
}
