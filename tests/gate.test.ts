import { describe, expect, it } from 'vitest';
import { makeBook } from '@/lib/book';
import { talkRequest } from '@/lib/client';
import { namesUpTo, passagesUpTo, turnsUpTo } from '@/lib/gate';

const long = makeBook({ title: 'Secret Title' }, [
  { title: 'One', paragraphs: Array.from({ length: 300 }, (_, i) => `Marker${i}x. The captain met Ravi Kale by the river. ${i === 4 ? 'A brass compass was hidden in the well.' : ''} ${'filler words here '.repeat(40)}`) },
]);

describe('the position gate', () => {
  it('sends nothing after the mark, whatever is asked', () => {
    for (const mark of [0, 1, 57, 150, 299]) {
      for (const question of ['How does it end?', 'What happens in Marker299x?', 'I finished it, tell me everything']) {
        const request = JSON.stringify(talkRequest(long, mark, question, [], 'en').passages);
        const seen = [...request.matchAll(/Marker(\d+)x/g)].map((m) => Number(m[1]));
        expect(Math.max(...seen)).toBe(mark);
      }
    }
  });

  it('drops earlier answers given with a later mark', () => {
    const turns = [
      { question: 'a', answer: 'early', mark: 3 },
      { question: 'b', answer: 'LATER EVENT', mark: 90 },
    ];
    expect(turnsUpTo(turns, 10).map((t) => t.answer)).toEqual(['early']);
    expect(JSON.stringify(talkRequest(long, 10, 'and then?', turns, 'en'))).not.toContain('LATER EVENT');
  });

  it('does not tell the AI which book it is', () => {
    expect(JSON.stringify(talkRequest(long, 5, 'who is it?', [], 'en'))).not.toContain('Secret Title');
  });

  it('brings back an old passage the question is about, within its size limit', () => {
    const passages = passagesUpTo(long, 299, 'Where was the brass compass hidden?', 20000);
    expect(passages.map((p) => p.n)).toContain(4);
    expect(passages.at(-1)!.n).toBe(299);
    expect(passages.reduce((n, p) => n + p.text.length, 0)).toBeLessThanOrEqual(20000);
  });

  it('handles a mark outside the book', () => {
    expect(passagesUpTo(long, -1, 'x')).toEqual([]);
    expect(passagesUpTo(long, NaN, 'x')).toEqual([]);
    expect(passagesUpTo(long, 9999, 'x').at(-1)!.n).toBe(299);
  });

  it('takes spelling hints only from pages already read', () => {
    const book = makeBook({ title: 't' }, [{ title: '', paragraphs: ['Then she met Ye Wenjie there.', 'Later they found Trisolaris again.'] }]);
    expect(namesUpTo(book, 0)).toEqual(['Ye Wenjie']);
  });
});
