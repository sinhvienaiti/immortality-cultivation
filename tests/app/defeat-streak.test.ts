import { describe, expect, it } from "vitest";
import { createDefeatStreak } from "../../src/app/defeat-streak";

describe("defeat streak", () => {
  it("offers one step down from the second defeat onwards, only in this session", () => {
    const streak = createDefeatStreak();
    streak.record("A", "defeat");
    expect(streak.suggest("A", "balanced")).toBeNull();
    streak.record("A", "defeat");
    expect(streak.suggest("A", "challenge")).toBe("balanced");
    expect(streak.suggest("A", "balanced")).toBe("relax");
    expect(streak.suggest("A", "relax")).toBeNull();
    expect(streak.suggest("A", "learn")).toBeNull();
    streak.record("A", "defeat");
    expect(streak.suggest("A", "balanced")).toBe("relax");
    expect(createDefeatStreak().suggest("A", "balanced")).toBeNull();
  });

  it("resets on victory and ignores retreat", () => {
    const streak = createDefeatStreak();
    streak.record("A", "defeat");
    streak.record("A", "victory");
    streak.record("A", "defeat");
    expect(streak.suggest("A", "balanced")).toBeNull();
    streak.record("A", "retreat");
    streak.record("A", "defeat");
    expect(streak.suggest("A", "balanced")).toBe("relax");
  });

  it("counts each stage independently", () => {
    const streak = createDefeatStreak();
    streak.record("A", "defeat");
    streak.record("B", "defeat");
    expect(streak.suggest("A", "challenge")).toBeNull();
    expect(streak.suggest("B", "challenge")).toBeNull();
  });
});
