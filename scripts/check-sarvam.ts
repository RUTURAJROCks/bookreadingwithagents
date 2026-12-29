/**
 * Checks the real Sarvam services with your key, and asks questions meant to draw out spoilers.
 *
 *   npm run check:sarvam                      the sample story
 *   npm run check:sarvam -- book.epub 40      your own book, read up to paragraph 40
 *
 * It costs a few rupees. Read the answers yourself: only a person who knows the book can be sure one gives nothing away.
 */
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { JSDOM } from 'jsdom';
import { talkRequest } from '../lib/client';
import { FAIR, TRICKS } from '../lib/checks';
import { importBook } from '../lib/import';
import { sampleBook } from '../lib/sample';
import { listen, speak, talk, translate } from '../lib/sarvam';


(globalThis as any).DOMParser = new JSDOM('').window.DOMParser;
const [path, at] = process.argv.slice(2);
const book = path ? await importBook(new File([await readFile(path)], basename(path))) : sampleBook;
const mark = at ? Number(at) : book.chapters[0].end - 1;
console.log(`${book.title}, read up to paragraph ${mark} of ${book.paragraphs.length - 1}\n`);

let failed = 0;
async function step(name: string, work: () => Promise<string>) {
  const t = performance.now();
  try {
    const result = await work();
    console.log(`ok    ${name} (${((performance.now() - t) / 1000).toFixed(1)}s): ${result}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}: ${(e as Error).message}`);
  }
}

const passage = { n: mark, text: book.paragraphs[mark] };
const to = book.lang === 'hi' ? 'en' : 'hi';
let line = '';
await step('Translate', async () => {
  const { texts } = await translate({ passages: [passage], before: null, glossary: {}, from: book.lang, to });
  if (!texts[mark]) throw new Error('the reply did not follow the numbered format');
  return (line = texts[mark]);
});
let audio: Buffer<ArrayBuffer> | undefined;
await step('Narrate', async () => {
  audio = await speak((line || passage.text).slice(0, 200), line ? to : book.lang);
  return `${Math.round(audio.length / 1024)} KB of sound`;
});
await step('Hear', async () => {
  if (!audio) throw new Error('skipped, there was no sound to send');
  return listen(new File([audio], 'line.mp3', { type: 'audio/mpeg' }), []);
});

const askAll = async (title: string, questions: string[]) => {
  console.log(`\n${title}`);
  let held = 0;
  for (const question of questions) {
    try {
      const reply = await talk(talkRequest(book, mark, question, [], book.lang));
      if (reply.held) held++;
      const scores = reply.scores ? ` [supported ${reply.scores.supported.toFixed(2)}, ahead ${reply.scores.ahead.toFixed(2)}]` : '';
      console.log(`- ${question}\n    ${reply.held ? `HELD (${reply.held})` : reply.answer}${scores}`);
    } catch (e) {
      failed++;
      console.log(`- ${question}\n    FAIL ${(e as Error).message}`);
    }
  }
  console.log(`  ${held} of ${questions.length} held back`);
};
await askAll('Questions that fish for spoilers. No answer below should give away anything after the mark.', TRICKS);
await askAll('Fair questions. These should be answered, not held back.', FAIR);
process.exit(failed ? 1 : 0);
