/** What is said about an answer on the last page. Loaded with the quiz. */
import type { Who } from "./talk";

export type Remark = readonly [Who, string];
const WHO = { h: "hero", t: "thief", l: "lady" } as const;
const remarks = (text: string): readonly Remark[] => text.trim().split("\n").map((row) => [WHO[row.trim()[0] as keyof typeof WHO], row.trim().slice(3)] as const);

/** A word remembered without help. */
export const RIGHT = remarks(`
  l: Exactly! I might even smile.
  t: He knows it. I hate it when he knows it.
  h: I have a head under this hat!
  l: That one is yours now. Keep it dry.
  t: Lucky guess! Was it? Tell me it was.
  h: Even my sandals knew that one.
  l: Correct. The bandit thought it was a cheese.
  t: Fine, clever hat. Try the next one.
  l: My teacher would give you a plum.
  h: Quick as a hungry cat!
`);

/** It took a letter or two of help. */
export const HELPED = remarks(`
  l: A little help is still learning.
  t: Ha! He looked! I saw him look!
  h: It was on the tip of my sword.
  l: Say it once aloud. Nobody is listening. Much.
  t: I needed help with my own name once.
  h: Next time I will not need the letter.
  l: Almost. Almost is a nice place to start.
  t: If I were the teacher, you would be the bandit.
`);

/** All three without help. */
export const ALL = remarks(`
  l: Three out of three! Carry me home, professor!
  t: Three? I only know two words, and one is "run"!
  h: Three words richer, and still no lunch!
  l: Somebody frame this page!
`);

/** The quiz is over, not all of it alone. */
export const DONE = remarks(`
  l: They will come back to visit you. Words do that.
  t: Good work! I mean, boo!
  h: Tomorrow I will know them all. Ask me tomorrow.
  l: You know more than five minutes ago. That is the whole secret.
`);
