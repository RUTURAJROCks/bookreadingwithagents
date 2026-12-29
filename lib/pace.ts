/**
 * Sarvam's narration comes without word times, so the spoken word is worked out from how long text takes to say:
 * letters take a little time, digits more because they are read as words, and punctuation adds a pause.
 */
function weight(char: string): number {
  if (/[.!?।]/.test(char)) return 8;
  if (/[,;:—–]/.test(char)) return 4;
  if (/\p{N}/u.test(char)) return 4;
  // Vowel signs and other marks are part of the letter before them.
  if (/\p{M}/u.test(char)) return 0.6;
  return 1;
}

/** Characters spoken after `fraction` of the sound has played. */
export function spokenAt(text: string, fraction: number): number {
  const weights = Array.from({ length: text.length }, (_, i) => weight(text[i]));
  // The pause after the last sentence is not part of the sound.
  let end = text.length;
  while (end > 0 && /[^\p{L}\p{N}\p{M}]/u.test(text[end - 1])) weights[--end] = 0;
  const goal = weights.reduce((a, b) => a + b, 0) * Math.max(0, Math.min(1, fraction));
  let sum = 0;
  for (let i = 0; i < text.length; i++) {
    sum += weights[i];
    if (sum > goal) return i;
  }
  return text.length;
}
