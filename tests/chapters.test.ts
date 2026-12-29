import { expect, it } from 'vitest';
import { makeBook } from '@/lib/book';
import { chapterAsked, chaptersUpTo } from '@/lib/chapters';
import { passagesUpTo } from '@/lib/gate';

const long = (word: string, count = 40) => Array.from({ length: count }, (_, i) => `${word} ${i} went on for a while and then a little longer.`);
const book = makeBook({ title: 'x' }, [
  { title: 'Copyright', paragraphs: ['All rights reserved.'] },
  { title: '1. The Madness Years', paragraphs: long('Red') },
  { title: '2. Silent Spring', paragraphs: long('Larch') },
  { title: '3. Red Coast', paragraphs: long('Radar') },
]);
const inSecond = book.chapters[2].start;

it('knows which chapters are finished, and never lists later ones', () => {
  expect(chaptersUpTo(book, inSecond).map((c) => [c.number, c.finished])).toEqual([[null, true], [1, true], [2, false]]);
  expect(chaptersUpTo(book, inSecond - 1).at(-1)).toMatchObject({ number: 1, finished: true });
  expect(chaptersUpTo(book, inSecond - 2).at(-1)).toMatchObject({ number: 1, finished: false });
});

it('finds the chapter a question names', () => {
  const at = (q: string) => chapterAsked(book, inSecond, q);
  for (const q of ['Summarize chapter 1 for me', 'the first chapter?', 'chapter one please', 'पहले अध्याय का सारांश', 'chapter १', 'मुझे चैप्टर वन समझाओ', 'पहिल्या प्रकरणात काय झालं?', 'the last chapter', 'What was the madness years about?']) expect([q, at(q)]).toEqual([q, 1]);
  expect(at('What is this chapter about?')).toBe(2);
  expect(at('What happens in chapter 3?')).toBeNull();
  expect(at('Why is she sad?')).toBeNull();
});

it('gives the AI the whole chapter it is asked about, and nothing after the mark', () => {
  const mark = book.chapters[3].start + 2;
  const size = book.paragraphs.slice(1, 41).join('').length;
  const got = passagesUpTo(book, mark, 'Summarize chapter 1', size * 1.5).map((p) => p.n);
  for (let n = 1; n <= 40; n++) expect(got).toContain(n);
  expect(got).toContain(mark);
  expect(Math.max(...got)).toBe(mark);
  // Too long to send whole: the end is still there.
  const thin = passagesUpTo(book, mark, 'Summarize chapter 1', size * 0.5);
  expect(thin.some((p) => p.n <= 2) && thin.some((p) => p.n >= 37 && p.n <= 40)).toBe(true);
  expect(thin.reduce((n, p) => n + p.text.length, 0)).toBeLessThanOrEqual(size * 0.5);
});
