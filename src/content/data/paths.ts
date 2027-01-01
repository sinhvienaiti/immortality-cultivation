import { checkSkillSet, visibleSkills } from "./skill-registry";
import type { SkillSet } from "../types";

/** CHE_DO_VAN_HANH §5.5. The entrance is common. Branches never change the chapter. */
export const HIDDEN_PATHS = {
  id: "hidden-paths", v: 1, commands: ["safe", "risk"], maxQuestions: 3,
  durationStretchPm: 1060, riskDamagePm: 1300,
  seals: { entrance: 1, safe: 1, risk: 2 }, required: 2, trailblazer: 5,
  rooms: [
    { room: 1, way: "safe", stageId: "paths-entrance-v1", waves: [1, 2, 3] },
    { room: 2, way: "safe", stageId: "paths-grove-safe-v1", waves: [1, 2, 3, 4] },
    { room: 2, way: "risk", stageId: "paths-grove-risk-v1", waves: [2, 3, 4, 5] },
    { room: 3, way: "safe", stageId: "paths-ridge-safe-v1", waves: [1, 2, 3, 5] },
    { room: 3, way: "risk", stageId: "paths-ridge-risk-v1", waves: [2, 3, 5, 6] },
    { room: 4, way: "safe", stageId: "paths-exit-safe-v1", waves: [1, 2, 3, 4] },
    { room: 4, way: "risk", stageId: "paths-exit-risk-v1", waves: [2, 3, 4, 6] },
  ],
  text: {
    name: "Hidden Paths", rooms: ["Entrance", "Grove", "Ridge", "Exit"],
    goal: "Find a path out with two seals.", entrance: "Survive the Entrance to earn one seal.",
    fork: "Type safe or risk to choose your next path.", save: "Save & leave", resume: "Resume",
    fresh: "Start at full health with a fresh hand, wallet and supplies.",
    swap: "You can change one skill before choosing a path.",
    single: "For 1 seal, win and recall the word.",
    safe: "For 1 seal, win and recall {needed} of {total} words.",
    fallback: "No review words. Win and meet this goal for 1 seal. Last wave: Good or better in 2 slots.",
    risk: "Beasts deal 30% more damage. Win and meet this goal for 2 seals. Last 2 waves: Good or better in 2 slots per wave.",
    makeup: "One last chance to earn the missing seal.", missed: "No seal this time. You can still continue.",
    title: "Trailblazer", bonus: "Finish with five or more seals.", passed: "You found the way out.",
    failed: "You need two seals to leave.", defeat: "You fell in battle.", retreat: "Journey abandoned.",
    missing: "Pack unavailable", restart: "Start a new journey", unsaved: "Session only", seals: "Seals", enemies: "Beasts",
  },
} as const;

export type PathWay = typeof HIDDEN_PATHS.commands[number];
export type PathRoom = typeof HIDDEN_PATHS.rooms[number]["room"];
export interface PathActivity {
  readonly id: "hidden-paths";
  readonly v: 1;
  readonly runId: string;
  readonly runSeed: number;
  readonly room: PathRoom;
  readonly route: readonly PathWay[];
  readonly seals: number;
  readonly attempt: number;
}

export function pathRoom(room: number, way: PathWay = "safe") {
  const plan = HIDDEN_PATHS.rooms.find(p => p.room === room && p.way === way);
  if (!plan) throw new Error("paths: invalid room");
  return plan;
}

export function pathSkills(skills: unknown): skills is SkillSet {
  return checkSkillSet(skills) && skills.every(id => visibleSkills().some(s => s.id === id));
}

export function pathSession(runId: string, runSeed: number, route: readonly PathWay[], seals: number, attempt = 1) {
  const { room, way } = pathRoom(route.length + 1, route.at(-1));
  const activity: PathActivity = { id: HIDDEN_PATHS.id, v: 1, runId, runSeed: runSeed >>> 0, room,
    route: [...route], seals, attempt };
  return { activity, seed: (activity.runSeed + 10 * room + Number(way === "risk")) >>> 0 };
}

export function validPathActivity(a: PathActivity, seed: number): boolean {
  return a.runSeed === (a.runSeed >>> 0) && Array.isArray(a.route) && a.route.length <= 3 &&
    a.room === a.route.length + 1 && a.route.every(w => HIDDEN_PATHS.commands.includes(w)) &&
    Number.isInteger(a.seals) && (a.room === 1 ? a.seals === 0 : a.seals >= 1 &&
      a.seals <= 1 + a.route.slice(0, -1).reduce((n, w: PathWay) => n + HIDDEN_PATHS.seals[w], 0)) &&
    seed === pathSession(a.runId, a.runSeed, a.route, a.seals).seed;
}
