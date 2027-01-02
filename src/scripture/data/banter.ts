/**
 * What they say when they have been watching: about the word just written, the place they run through,
 * a story that goes on from page to page, and sayings worth keeping. "{word}" is the player's own word,
 * "{spelled}" the same word letter by letter. Loaded with the swordsman, never with the page.
 */
import type { Place } from "../swordsman/places";
import type { Who } from "./talk";

export type Exchange = readonly (readonly [Who, string])[];

/** About words. */
export const ON_WORDS = {
  /** A word went wrong. */
  slip: [
    [["thief", "\"{word}\" is {spelled}!"], ["hero", "I knew that!"]],
    [["lady", "Dear, \"{word}\" is {spelled}."], ["thief", "Even I knew that one!"]],
  ],
  /** A word missed before on this page or an earlier one is right now. */
  again: [[["hero", "\"{word}\"! Got you this time!"], ["thief", "Beginner's luck!"]]],
  /** A long word, clean. */
  long: [[["thief", "\"{word}\"? That is half a sentence!"], ["hero", "And I did not even blink!"]]],
  /** Many clean words in a row. */
  streak: [[["lady", "He has not missed once!"], ["thief", "Somebody distract him!"]]],
} as const satisfies Record<string, readonly Exchange[]>;

/** About the place. */
export const ON_PLACES: Partial<Record<Place, readonly Exchange[]>> = {
  city: [[["lady", "Oh, lanterns! Can we slow down?"], ["thief", "This is a kidnapping, not a tour!"]]],
};

/** Told in order, one part at a time, now and then; the next page goes on where the last one stopped. */
export const STORIES: readonly (readonly Exchange[])[] = [[
  [["lady", "How is business, by the way?"], ["thief", "Terrible. You are my first customer."]],
  [["lady", "Do you at least have a shop?"], ["thief", "I have a cave. It is very damp."]],
]];

/** A saying, who says it, what it means in Vietnamese, and what another one makes of it. */
export interface Saying { readonly who: Who; readonly text: string; readonly vi: string; readonly reply?: readonly [Who, string] }
export const SAYINGS: readonly Saying[] = [
  { who: "lady", text: "Haste makes waste.", vi: "Dục tốc bất đạt.", reply: ["thief", "Tell him that, not me!"] },
  { who: "hero", text: "Practice makes perfect!", vi: "Có công mài sắt, có ngày nên kim.", reply: ["thief", "Then practise somewhere else!"] },
];
