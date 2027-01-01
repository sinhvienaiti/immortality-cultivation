import { bindingsFor, sanitizeKeymap, soulBindings } from "./input-router";

type Keymap = Readonly<Record<string, string>>;

// Compare what the router uses, including implicit swap partners and Enter's alias.
// Controls may write seven soul fields even when only one binding changed.
function resolved(map: Keymap) {
  const keys = new Map<string, string[]>();
  for (const [code, action] of bindingsFor(map)) {
    const codes = keys.get(action) ?? [];
    codes.push(code);
    keys.set(action, codes);
  }
  for (const [action, code] of Object.entries(soulBindings(map))) keys.set(action, [code]);
  return keys;
}

function same(a: string[], b: string[]) {
  return a.length === b.length && a.every((code, i) => code === b[i]);
}

// While a write is pending, remember real transitions, not redundant overrides
// (e.g. all seven soul slots). A later key selection can undo the entire delta.
export function trackKeyEdits(previous: Keymap, next: Keymap, prior?: KeyEdits): KeyEdits {
  const before = resolved(previous);
  const actions = new Set(prior?.actions), codes = new Set(prior?.codes);
  let reselected = true;
  for (const [action, keys] of resolved(next)) {
    const old = before.get(action)!;
    if (same(old, keys)) continue;
    reselected = false;
    actions.add(action);
    for (const code of [...old, ...keys]) codes.add(code);
  }
  return { actions, codes, reselected };
}

export interface KeyEdits {
  actions: Set<string>;
  codes: Set<string>;
  reselected: boolean;
}

/** Only combine disjoint edits. A conflict keeps the existing last-writer snapshot. */
export function mergeKeymap(base: Keymap, local: Keymap, latest: Keymap, edits?: KeyEdits): Keymap {
  const before = resolved(base), here = resolved(local), there = resolved(latest);
  const changed = new Set<string>(), remoteCodes = new Set<string>();
  for (const [action, codes] of there) {
    const old = before.get(action)!;
    if (!same(old, here.get(action)!)) changed.add(action);
    if (!same(old, codes)) {
      if (changed.has(action)) return local;
      for (const code of [...old, ...codes]) remoteCodes.add(code);
    }
  }
  if (!remoteCodes.size) return local;
  if (!changed.size) {
    // Only a real undo can have no net delta and still be independent.
    if (!edits || edits.reselected) return local;
    for (const action of edits.actions) if (!same(before.get(action)!, there.get(action)!)) return local;
    for (const code of edits.codes) if (remoteCodes.has(code)) return local;
  }

  const merged = { ...latest };
  for (const [action, codes] of here) {
    if (changed.has(action)) {
      if ([...before.get(action)!, ...codes].some(code => remoteCodes.has(code))) return local;
      merged[action] = codes[0]!;
    } else if (local[action] && !latest[action] && local[action] === there.get(action)![0]) {
      // Keep an implicit partner explicit if its original override is being replaced.
      merged[action] = local[action];
    }
  }
  // Override order matters. Verify the entire result after replaying it through the router.
  const clean = sanitizeKeymap(merged);
  for (const [action, codes] of resolved(clean)) {
    const expected = (changed.has(action) ? here : there).get(action)!;
    if (!same(codes, expected)) return local;
  }
  return clean;
}
