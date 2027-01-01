// Absolute performance timestamp of the audible first sample, shared with
// the painting worker. Only pages with an active, audible track supply it.
export const retreatClocks = new WeakMap<Window, () => number | null>();
