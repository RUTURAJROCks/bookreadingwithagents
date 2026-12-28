/** Cuts text at sentence ends so each piece fits one narration request. */
export function splitForSpeech(text: string, max = 900): string[] {
  const sentences = text.match(/[^.!?।]+(?:[.!?।]+["'”’)\]]*\s*|$)/g) ?? [text];
  const pieces: string[] = [];
  let current = '';
  const push = () => {
    if (/[\p{L}\p{N}]/u.test(current)) pieces.push(current.trim());
    current = '';
  };
  for (let s of sentences) {
    if (current && current.length + s.length > max) push();
    while (s.length > max) {
      const cut = s.lastIndexOf(' ', max);
      const at = cut > max / 2 ? cut : max;
      current = s.slice(0, at);
      push();
      s = s.slice(at);
    }
    current += s;
  }
  push();
  return pieces;
}
