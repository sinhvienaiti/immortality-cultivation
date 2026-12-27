/** CHE_DO_VAN_HANH §5.3. No combat stage, timer or speed reward. */
export const WORD_GARDEN = {
  id: "word-garden", v: 1, maxWords: 6, slowBelow: 25, chunk: 3, pass: [2, 3],
  sample: ["cold", "new", "day"], reviewMs: 86_400_000,
  examples: { cold: "The water is cold.", new: "I have a new pencil.", day: "We read every day." },
  text: {
    name: "Word Garden", goal: "Recall the words you missed.", sample: "Sample",
    recognize: "Read and type", recall: "Write from memory", correct: "Try the spelling again",
    copy: "Type the word and press Enter.", prompt: "Write the English word and press Enter.",
    show: "Show answer", skip: "Skip", submit: "Check", next: "Next word", resume: "Resume",
    passed: "Garden complete", retry: "Try these again", first: "Written on the first try",
    immediate: "Written just now", later: "Written again after at least 24 hours",
    tomorrow: "Review tomorrow", missed: "Review next time", unsaved: "Session only",
    sampleNote: "Practice only. Your progress will stay the same.", finish: "Finish",
  },
} as const;
