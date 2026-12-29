/** Plain tagged text, because Sarvam's docs do not confirm JSON output for sarvam-105b. */
export interface Glossary {
  [name: string]: string;
}

export function parseTranslation(reply: string, wanted: number[]): { texts: Record<number, string>; names: Glossary } {
  const [body, tail = ''] = reply.split(/^\s*NAMES:?\s*$/m);
  const texts: Record<number, string> = {};
  const parts = body.split(/^\s*\[(\d+)\]\s*/m);
  for (let i = 1; i < parts.length; i += 2) {
    const n = Number(parts[i]);
    const text = parts[i + 1].replace(/\s+/g, ' ').trim();
    if (wanted.includes(n) && text) texts[n] = text;
  }
  const names: Glossary = {};
  for (const line of tail.split('\n')) {
    const at = line.indexOf('=');
    if (at < 1) continue;
    const from = line.slice(0, at).replace(/^[\s*-]+/, '').trim();
    const to = line.slice(at + 1).trim();
    if (from && to && from.length <= 60 && to.length <= 60) names[from] = to;
  }
  return { texts, names };
}
