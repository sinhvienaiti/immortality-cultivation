/** A card word and a merchant item follow the same non-destructive prefix rules. */
export function cardPrefix(next: string, choices: readonly string[]): "wrong" | "more" | "done" {
  if (!choices.some(word => word.startsWith(next))) return "wrong";
  return choices.some(word => word.length > next.length && word.startsWith(next)) ? "more" : "done";
}
