export interface Piece {
  text: string;
  /** Where the piece begins in the whole text. */
  at: number;
}

/** Cuts text at sentence ends. Short pieces start sooner, and keep the page in step with the voice. */
export function splitForSpeech(text: string, max = 500): Piece[] {
  const sentences = text.match(/[^.!?।]+(?:[.!?।]+["'”’)\]]*\s*|$)/g) ?? [text];
  const pieces: Piece[] = [];
  let current = '';
  let at = 0;
  const push = () => {
    if (/[\p{L}\p{N}]/u.test(current)) pieces.push({ text: current.trim(), at: at + current.length - current.trimStart().length });
    at += current.length;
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
