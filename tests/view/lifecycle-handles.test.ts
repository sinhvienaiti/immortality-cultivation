import { getEventListeners } from "node:events";
import { expect, it } from "vitest";
import { waitForSword } from "../../src/view/sword-load";
import { handles } from "./lifecycle/handles";

it("retires both sword waits on abort before the shared model arrives", async () => {
  const pending = handles(), owner = new AbortController();
  const { signal } = owner;
  const before = pending.listeners.length;
  let deliver!: (value: number) => void;
  const model = new Promise<number>(resolve => { deliver = resolve; });
  try {
    const waits = [waitForSword(model, signal), waitForSword(model, signal)];
    expect(getEventListeners(signal, "abort")).toHaveLength(2);
    expect(pending.listeners).toHaveLength(before + 2);
    owner.abort();
    expect(getEventListeners(signal, "abort")).toHaveLength(0);
    expect(pending.listeners).toHaveLength(before);
    deliver(42);
    expect(await Promise.all(waits)).toEqual([undefined, undefined]);
    expect(pending.listeners).toHaveLength(before);
  } finally { pending.restore(); }
});

it("keeps live listeners on the same target until delivery or explicit removal", () => {
  const pending = handles(), target = new EventTarget();
  const before = pending.listeners.length;
  const keep = () => {};
  try {
    target.addEventListener("load", keep);
    target.addEventListener("load", keep, { once: true });
    target.addEventListener("load", keep, { capture: true, once: true });
    target.addEventListener("error", keep, { once: true });
    expect(pending.listeners).toHaveLength(before + 3);
    target.dispatchEvent(new Event("load"));
    expect(pending.listeners).toHaveLength(before + 2);
    target.removeEventListener("error", keep);
    expect(pending.listeners).toHaveLength(before + 1);
    target.removeEventListener("load", keep);
    expect(pending.listeners).toHaveLength(before);
  } finally { pending.restore(); }
});

it("preserves listener identity across restore and counts only observed registrations", () => {
  const target = new EventTarget(), earlier = () => {}, later = () => {};
  target.addEventListener("load", earlier);
  const pending = handles();
  try {
    target.addEventListener("load", later, { once: true });
    expect(pending.listeners).toHaveLength(1);
    expect(getEventListeners(target, "load")).toEqual([earlier, later]);
  } finally { pending.restore(); }
  target.removeEventListener("load", later);
  expect(getEventListeners(target, "load")).toEqual([earlier]);
  expect(pending.listeners).toHaveLength(0);
});
