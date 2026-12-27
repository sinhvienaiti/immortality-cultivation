// Real time is needed by the asynchronous Forge loaders. Track handles until
// cancellation or delivery without advancing a fake clock behind their backs.
export function handles() {
  const timers = new Set<unknown>();
  const listeners: { target: EventTarget; type: string; fn: unknown; capture: boolean }[] = [];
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
  const proto = EventTarget.prototype, add = proto.addEventListener, remove = proto.removeEventListener;
  function index(target: EventTarget, type: string, fn: unknown, capture: boolean) {
    return listeners.findIndex(l => l.target === target && l.type === type && l.fn === fn && l.capture === capture);
  }
  proto.addEventListener = function (type, fn, options) {
    const capture = typeof options === "boolean" ? options : !!options?.capture;
    if (fn && index(this, type, fn, capture) < 0) listeners.push({ target: this, type, fn, capture });
    add.call(this, type, fn, options);
  };
  proto.removeEventListener = function (type, fn, options) {
    const at = index(this, type, fn, typeof options === "boolean" ? options : !!options?.capture);
    if (at >= 0) listeners.splice(at, 1);
    remove.call(this, type, fn, options);
  };
  return { timers, listeners, restore() {
    Object.assign(globalThis, { setTimeout, clearTimeout, setInterval, clearInterval });
    Object.assign(proto, { addEventListener: add, removeEventListener: remove });
  } };
}
