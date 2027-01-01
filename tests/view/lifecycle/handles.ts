import { getEventListeners } from "node:events";

// Real time is needed by the asynchronous Forge loaders. Track handles until
// cancellation or delivery without advancing a fake clock behind their backs.
export function handles() {
  const timers = new Set<unknown>();
  const { setTimeout, clearTimeout, setInterval, clearInterval } = globalThis;
  globalThis.setTimeout = ((fn: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => {
    const id = setTimeout(() => { timers.delete(id); fn(...args); }, ms);
    timers.add(id); return id;
  }) as typeof setTimeout;
  globalThis.setInterval = ((fn: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => {
    const id = setInterval(fn, ms, ...args); timers.add(id); return id;
  }) as typeof setInterval;
  globalThis.clearTimeout = (id => { timers.delete(id); clearTimeout(id); }) as typeof clearTimeout;
  globalThis.clearInterval = (id => { timers.delete(id); clearInterval(id); }) as typeof clearInterval;
  // Node can retire a once listener without calling removeEventListener.
  // Observe registrations without wrapping callbacks. The native list keeps
  // both capture modes and reflects delivery even after restore().
  const watched: { target: EventTarget; type: string; callbacks: WeakSet<object> }[] = [];
  const proto = EventTarget.prototype, add = proto.addEventListener;
  proto.addEventListener = function (type, fn, options) {
    add.call(this, type, fn, options);
    if (!fn) return;
    let group = watched.find(g => g.target === this && g.type === type);
    if (!group) {
      group = { target: this, type, callbacks: new WeakSet() };
      watched.push(group);
    }
    group.callbacks.add(fn);
  };
  function liveListeners() {
    const live = [];
    for (let i = watched.length - 1; i >= 0; i--) {
      const { target, type, callbacks } = watched[i]!;
      const active = getEventListeners(target, type).filter(fn => callbacks.has(fn));
      if (!active.length) watched.splice(i, 1);
      for (const fn of active) live.push({ target, type, fn });
    }
    return live;
  }
  return { timers, get listeners() { return liveListeners(); }, restore() {
    Object.assign(globalThis, { setTimeout, clearTimeout, setInterval, clearInterval });
    proto.addEventListener = add;
  } };
}
