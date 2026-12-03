/** One utterance for the composer, with a brief pause between symbol labels. */
export function composeSymbolSentence(segments: readonly string[]): string {
  const parts = segments.map(text => text.trim()).filter(Boolean);
  return parts.map((text, index) => {
    if (index === parts.length - 1) return /[.!?…]$/u.test(text) ? text : text.replace(/[,;:]$/u, "") + ".";
    return /[.!?…,;:]$/u.test(text) ? text : text + ",";
  }).join(" ");
}
