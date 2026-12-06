import { afterEach, describe, expect, it, vi } from "vitest";
import { createRestReminder } from "../../src/app/rest-reminder";

const minute = 60_000;
afterEach(() => vi.useRealTimers());

describe("rest reminder", () => {
  it("does not remind before 30 minutes", () => {
    const reminder = createRestReminder();
    reminder.add(30 * minute - 1);
    expect(reminder.playedMs).toBe(30 * minute - 1);
    expect(reminder.take("prep")).toBe(false);
    expect(reminder.take("break")).toBe(false);
  });

  it("defers the 30-minute reminder until a break and delivers it once", () => {
    const reminder = createRestReminder();
    reminder.add(30 * minute);
    for (const phase of ["warning", "wave", "lull", "boss", "victory", "defeat"] as const) {
      expect(reminder.take(phase)).toBe(false);
    }
    expect(reminder.take("break")).toBe(true);
    expect(reminder.take("break")).toBe(false);
    expect(reminder.take("prep")).toBe(false);
  });

  it("reminds again at 60 minutes, including prep for another match", () => {
    const reminder = createRestReminder();
    reminder.add(30 * minute);
    expect(reminder.take("break")).toBe(true);
    reminder.add(30 * minute - 1);
    expect(reminder.take("prep")).toBe(false);
    reminder.add(1);
    expect(reminder.take("prep")).toBe(true);
    expect(reminder.take("prep")).toBe(false);
  });

  it("coalesces a first break at 65 minutes and waits until 90", () => {
    const everyMs = 30 * minute;
    const reminder = createRestReminder({ everyMs });
    reminder.add(65 * minute);
    expect(reminder.take("wave")).toBe(false);
    expect(reminder.take("break")).toBe(true);
    expect(Math.floor(reminder.playedMs / everyMs) * 30).toBe(60);
    expect(reminder.take("break")).toBe(false);
    reminder.add(25 * minute - 1);
    expect(reminder.take("break")).toBe(false);
    reminder.add(1);
    expect(reminder.take("break")).toBe(true);
    expect(reminder.take("break")).toBe(false);
  });

  it("does not count paused wall-clock time without add", () => {
    vi.useFakeTimers();
    const reminder = createRestReminder();
    reminder.add(29 * minute);
    vi.advanceTimersByTime(60 * minute);
    expect(reminder.playedMs).toBe(29 * minute);
    expect(reminder.take("break")).toBe(false);
    reminder.add(minute);
    expect(reminder.take("break")).toBe(true);
  });

  it("uses the configured interval", () => {
    const reminder = createRestReminder({ everyMs: 100 });
    reminder.add(99);
    expect(reminder.take("prep")).toBe(false);
    reminder.add(1);
    expect(reminder.take("prep")).toBe(true);
    reminder.add(100);
    expect(reminder.take("prep")).toBe(true);
  });
});
