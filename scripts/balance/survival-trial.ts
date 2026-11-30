/** T8: bot-owned trial randomness, visible tactical policy and read-only event measurements. */
import { readFileSync } from "node:fs";
import type { LiveWord, DeckWord, GradeId, LocalInput, LocalState, PointU, TalismanId, TrialKey, World } from "../../src/content/types";
import { TALISMANS } from "../../src/content/data/talismans";
import { SCHOOL_KIEM } from "../../src/content/data/school-kiem";
import { SIM, TALISMAN_RULES } from "../../src/content/rules";
import { botParams, BOT_IDS, type BotId } from "../../src/kit/balance/typist";
import { RngStream } from "../../src/kit/platform/rng";
import { buildTrial, type TrialSheet } from "../../src/app/trial-build";
import type { TrialSources } from "../../src/app/trial-sources";
import { scoreTrial, type TrialScore } from "../../src/app/trial-score";
import { groundPoint } from "../../src/sim/skills";
import { areaVictims } from "../../src/sim/combat";
import { gradeTrial } from "../../src/sim/realm";

export const BOT_TRIAL_SALT = 0xb078_1578;
export type TrialMode = "normal" | "always-novice" | "always-heaven";
export interface TrialAnswer { keys: TrialKey[]; elapsedMs: number; score: TrialScore; items: number; chars: number; limitMs: number; expectedMs: number; allowedSlips: number; sampledWpm?: number; readThinkMs?: number; plannedElapsedMs?: number; desiredGrade?: GradeId; achievedGrade?: GradeId }
export class BotTrial {
  readonly errorBps: number;
  private readonly rng: RngStream;
  constructor(seed: number, readonly bot: BotId, seat = 0, readonly mode: TrialMode = "normal") {
    // Dedicated identity salts: no combat/card RNG and no combat botSalt is consumed.
    const idSalt = Math.imul(BOT_IDS.indexOf(bot) + 1, 0x9e37_79b9);
    this.rng = new RngStream((seed ^ BOT_TRIAL_SALT ^ idSalt ^ Math.imul(seat, 0x5782_5ea7)) >>> 0);
    this.errorBps = bot === "child" ? 700 : bot === "standard" ? 300 : Math.round((1-botParams(bot).accuracy)*10000);
  }
  recallChance(word?: Pick<DeckWord,"group"|"assumed">): number {
    return word?.assumed || word?.group === "known" ? 9500 : word?.group === "due" || word?.group === "weak" ? 8500 : 7000;
  }
  /** Recognition uses bot-trial only. Forced-grade controls never repair. */
  correctionDelay(): number | null {
    if (this.mode !== "normal") return null;
    return this.rng.int(0,9999) < (this.bot === "child" ? 6500 : 8500) ? this.rng.int(0,2) : null;
  }
  answer(sheet: TrialSheet, deck: readonly DeckWord[]): TrialAnswer {
    if (this.mode !== "normal") return this.forcedAnswer(sheet);
    // Twelve independent uniforms approximate N(0,1); exp is allowed only in this script.
    let normal = -6;
    for(let i=0;i<12;i++) normal += this.rng.int(0,999999)/1000000;
    const wpm = Math.max(1,botParams(this.bot).wpm * Math.exp(0.15*normal));
    const keyMs = 12000/wpm;
    const keys: TrialKey[] = [];
    let elapsed = TALISMAN_RULES.trial.readMs;
    const push = (key: string): boolean => {
      elapsed += keyMs;
      if (elapsed > sheet.limitMs) return false;
      keys.push({key,atMs:Math.round(elapsed)}); return true;
    };
    const typeText = (text: string): void => {
      let index = 0;
      const pending: {position: number; due: number}[] = [];
      while (index < text.length && elapsed <= sheet.limitMs) {
        // Observe pending mistakes before crossing the item submission boundary.
        if (text[index] === " " && pending.length) pending[0]!.due = index;
        const repair = pending.find(e => e.due <= index);
        if (repair) {
          elapsed += 250;
          const backTo = repair.position;
          for (let n = index; n > backTo; n--) if (!push("Backspace")) return;
          index = backTo;
          for (let n = pending.length-1; n >= 0; n--) if (pending[n]!.position >= backTo) pending.splice(n,1);
          continue;
        }
        const intended = text[index]!;
        const wrong = this.rng.int(0,9999) < this.errorBps;
        if (!push(wrong ? intended === "x" ? "z" : "x" : intended)) return;
        if (wrong) {
          const delay = this.correctionDelay();
          if (delay !== null) pending.push({position: index, due: Math.min(text.length,index+1+delay)});
        }
        index++;
        // Successful spaces and exact choices submit immediately; repairs stay in the active item.
        if (intended === " " && !wrong) pending.length = 0;
        if (index === text.length && pending.length) {
          const backTo = Math.min(...pending.map(e=>e.position));
          elapsed += 250;
          for (let n=index;n>backTo;n--) if (!push("Backspace")) return;
          index=backTo; pending.length=0;
        }
      }
    };
    if(sheet.kind === "scripture") {
      typeText(sheet.items.map(i=>i.answer).join(" "));
    } else for(const item of sheet.items) {
      if (elapsed > sheet.limitMs) break;
      elapsed += TALISMAN_RULES.trial.thinkMsPerItem;
      const correct=this.rng.int(0,9999)<(sheet.kind==="truth" ? 8500 : this.recallChance(deck.find(w=>w.wordId===item.wordId)));
      let text=item.choices ? (correct ? item.answer : item.choices.find(c=>c!==item.answer)!) : item.answer;
      if(!correct && !item.choices) text=(text[0]==="x" ? "z" : "x")+text.slice(1);
      typeText(text);
      push("Enter");
    }
    const elapsedMs=Math.min(sheet.limitMs,Math.round(elapsed));
    return {keys,elapsedMs,score:scoreTrial(sheet,keys,elapsedMs),items:sheet.items.length,chars:sheet.items.map(i=>i.answer).join(" ").length,limitMs:sheet.limitMs,expectedMs:sheet.expectedMs,allowedSlips:sheet.allowedSlips,sampledWpm:wpm,readThinkMs:TALISMAN_RULES.trial.readMs+(sheet.kind==="scripture"?0:sheet.items.length*TALISMAN_RULES.trial.thinkMsPerItem),plannedElapsedMs:Math.round(elapsed)};
  }
  /** Only answer keys/times change. The real scorer and sim still decide the grade. */
  private forcedAnswer(sheet: TrialSheet): TrialAnswer {
    const novice = this.mode === "always-novice";
    const desiredGrade = novice ? "novice" : "heaven-sent";
    const words = sheet.items.map(i => i.answer).join(" ").split(" ");
    const raw: string[] = [];
    let errors = novice ? sheet.allowedSlips : 0;
    const wrong = (text: string) => (text[0] === "x" ? "z" : "x") + text.slice(1);
    if (sheet.kind === "scripture") {
      words.forEach((word, i) => {
        raw.push(...(errors-- > 0 ? wrong(word) : word));
        if (i < words.length - 1) raw.push(" ");
      });
    } else for (const item of sheet.items) {
      const miss = errors-- > 0;
      const text = item.choices ? (miss ? item.choices.find(c => c !== item.answer)! : item.answer)
        : miss ? wrong(item.answer) : item.answer;
      raw.push(...text, "Enter");
    }
    const readMs = TALISMAN_RULES.trial.readMs + (sheet.kind === "scripture" ? 0 : sheet.items.length * TALISMAN_RULES.trial.thinkMsPerItem);
    // At the 1.6x deadline, 0.6x requested speed is necessarily clipped to 0.625x.
    const target = Math.min(sheet.limitMs, novice ? Math.round(sheet.expectedMs / 0.6) : Math.floor(sheet.expectedMs / 1.2));
    const duration = Math.max(raw.length, target - readMs);
    const keys = raw.map((key, i) => ({ key, atMs: readMs + Math.floor(duration * (i + 1) / raw.length) })).filter(k => k.atMs <= sheet.limitMs);
    const elapsedMs = Math.min(sheet.limitMs, readMs + duration);
    const score = scoreTrial(sheet, keys, elapsedMs);
    const { corrected: _corrected, ...result } = score;
    const achievedGrade = gradeTrial([{ type: "trial-result", seat: 0, uid: 0, ...result, quit: false }], { kind: sheet.kind, tier: "mortal", allowedSlips: sheet.allowedSlips }).grade;
    return { keys, elapsedMs, score, items: sheet.items.length, chars: sheet.items.map(i => i.answer).join(" ").length,
      limitMs: sheet.limitMs, expectedMs: sheet.expectedMs, allowedSlips: sheet.allowedSlips, desiredGrade, achievedGrade };
  }
}

let sources: TrialSources | undefined;
/** Same versioned repository sources as the app, loaded lazily so legacy workers do no extra IO. */
export function trialSources(): TrialSources {
  if(sources) return sources;
  const read=(path:string)=>JSON.parse(readFileSync(new URL(`../../../../shared${path}`,import.meta.url),"utf8"));
  const vi=read("/vocabulary/index.json"), ti=read("/typing-texts/index.json");
  const levels=new Set([1,2]);
  const partsOfSpeech: Record<string,string[]>={};
  for(const c of read("/vocabulary/parts-of-speech/index.json").categories) for(const token of c.tokens) (partsOfSpeech[token]??=[]).push(c.id);
  sources={vocab:{entries:vi.levels.filter((l:{level:number})=>levels.has(l.level)).flatMap((l:{file:string})=>read("/vocabulary/"+l.file).entries),lookup:read("/vocabulary/lookup.json").entries,partsOfSpeech},
    passages:ti.levels.filter((l:{level:number})=>levels.has(l.level)).flatMap((l:{file:string})=>read("/typing-texts/"+l.file).passages),
    versions:{vocabulary:vi.version,typingTexts:ti.version}};
  return sources!;
}
export function answerRealm(world:World, hands:readonly BotTrial[]) {
  const realm=world.talismans!.realm!, s=trialSources();
  const sheet=buildTrial(realm,world.header.deck,s.vocab,s.passages);
  return realm.waitingSeats.map(seat=>({seat,...hands[seat]!.answer(sheet,world.header.deck)}));
}

const crowd=(world:World, local:LocalState,radius:number):number=>areaVictims(world,local.x,local.z,radius).length;
/** The cloudpiercer key supplies this same cluster aim that its tactical test uses. */
export function talismanAim(world:World,local:LocalState,id:TalismanId):PointU|null {
  const effect=SCHOOL_KIEM.find(s=>s.id===TALISMANS[id].skillId)!.effect;
  return effect.kind==="line" ? groundPoint(world,null,local,effect.lengthMm*SIM.uPerMm,effect.widthMm*SIM.uPerMm/2) : null;
}
/** 599: activation depends on the team clock, never enemy density or guard HP. */
export function talismanReady(world: World, local: LocalState, id: TalismanId): boolean {
  const state = world.talismans;
  return state !== undefined && !state.realm && !local.down
    && world.tick >= (TALISMANS[id].quick ? state.quickCooldownUntil : state.realmCooldownUntil);
}
export function pickupInput(world:World,local:LocalState):LocalInput|undefined {
  if(!world.talismans || local.down || crowd(world,local,3*SIM.uPerM)>=4) return;
  const candidates=world.talismans.ground.filter(t=>t.expiresTick>world.tick && (t.x-local.x)**2+(t.z-local.z)**2<=(3.5*SIM.uPerM)**2)
    .sort((a,b)=>(a.x-local.x)**2+(a.z-local.z)**2-((b.x-local.x)**2+(b.z-local.z)**2)||a.uid-b.uid);
  const item=candidates[0];
  return item ? {type:"move-to",point:{x:item.x,z:item.z}} : undefined;
}

/** Event sink is excluded from hashes. Read explicit drop provenance without changing gameplay. */
export class TalismanMeter {
  readonly slotTyping = { keys: [0,0,0,0,0], eventKeys: [0,0,0,0,0], uses: [0,0,0,0,0], completed: [0,0,0,0,0] };
  readonly wardStats = { starts: 0, blocks: 0 };
  private readonly typedWords = new Set<string>();
  private readonly resolvedActions = new Set<string>();
  readonly slotUnlocks: { seat: number; slot: number; tick: number; wave: number }[] = [];
  bossTick: number | null = null;
  trialMs=0; grades:GradeId[]=[]; drops=0; fires=0; guaranteeFires=0;
  talismanDamage=0; baseSwordDamage=0; autoDamage=0;
  crowdKills=0; talismanCrowdKills=0;
  readonly guaranteeDrops=new Set<number>();
  readonly firedUids=new Set<number>();
  private realmUid:number|undefined;
  constructor(private readonly world:World) {
    const push=world.events.push.bind(world.events);
    world.events.push=event=>{
      // Progress excludes the completing key; back events are releases/switches, not letters.
      if (event.type === "word-progress" && event.letter >= 0 && event.result !== "back") {
        const word = world.words.live[event.word];
        if (word?.kind === "slot" && word.slot && word.slot <= 4) this.slotTyping.eventKeys[word.slot]!++;
      }
      if (event.type === "word-complete") {
        const word = world.words.live[event.word];
        if (word?.kind === "slot" && word.slot && word.slot <= 4) {
          this.slotTyping.eventKeys[word.slot]!++;
          this.slotTyping.completed[word.slot]!++;
          this.typedWords.add(`${event.seat}:${word.slot}:${event.wordId}`);
        }
      }
      if (event.type === "cast" && event.state === "resolved" && typeof event.slot === "number" && event.slot <= 4) {
        const action = `${event.seat}:${event.actionId}`, word = `${event.seat}:${event.slot}:${event.wordId}`;
        if (this.typedWords.has(word) && !this.resolvedActions.has(action)) {
          this.slotTyping.uses[event.slot]!++;
          this.resolvedActions.add(action); this.typedWords.delete(word);
        }
      }
      if (event.type === "ward" && event.stage === "start") this.wardStats.starts++;
      if (event.type === "ward" && event.stage === "block") this.wardStats.blocks++;
      if (event.type === "slot-unlocked") this.slotUnlocks.push({ seat: event.seat, slot: event.slot, tick: world.tick, wave: world.waves.index });
      if (event.type === "spawn" && event.species === world.stage.boss && this.bossTick === null) this.bossTick = world.tick;
      if(event.type==="talisman-drop") {
        this.drops++;
        if(event.reason==="pity") this.guaranteeDrops.add(event.uid);
      }
      if(event.type==="realm-close") this.grades.push(event.grade);
      if(event.type==="slot-unlocked" || event.type==="slot-upgraded" || event.type==="slot-maxed") {
        this.fires++;
        const uid=this.realmUid;
        if(uid!==undefined){ this.firedUids.add(uid); if(this.guaranteeDrops.has(uid)) this.guaranteeFires++; }
      }
      if(event.type==="death" && (event.crowd??0)>=6) {
        this.crowdKills++;
        if(event.talisman) this.talismanCrowdKills++;
      }
      if(event.type==="hit") {
        if(event.source==="slot1") this.baseSwordDamage+=event.amount;
        if(event.source==="auto") this.autoDamage+=event.amount;
        // Legacy metric name: measures ordinary slot 2/4 spells after 599, not talisman casts.
        if(event.source==="slot2" || event.source==="slot4" || event.source==="slot5") this.talismanDamage+=event.amount;
      }
      push(event);
    };
  }
  /** Count every letter dispatched at the bot's selected word, including forgiven errors. */
  recordKey(word: LiveWord): void {
    if (word.kind === "slot" && word.slot && word.slot <= 4) this.slotTyping.keys[word.slot]!++;
  }
  beforeStep():void {this.realmUid=this.world.talismans?.realm?.uid;}
}
