import { afterEach, expect, it, vi } from 'vitest';
import { parseQuestion } from '@/lib/question-format';
import { chapterQuestion, markAnswer } from '@/lib/sarvam';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const replies = (...bodies: object[]) => {
  vi.stubEnv('SARVAM_API_KEY', 'k');
  const fake = vi.fn(async () => Response.json(bodies.shift()));
  vi.stubGlobal('fetch', fake);
  return fake;
};
const text = (content: string) => ({ choices: [{ message: { content } }] });

it('reads the labelled lines, with bold labels, wrapped text and Indian digits', () => {
  expect(parseQuestion('QUESTION: Why did she go up?\nANSWER: It was her job.\nPARAGRAPH: 12')).toEqual({ question: 'Why did she go up?', expected: 'It was her job.', paragraph: 12 });
  expect(parseQuestion('**QUESTION:** वह ऊपर क्यों गई?\n**ANSWER:** यह उसका\nकाम था।\n**PARAGRAPH:** [१२]')).toEqual({ question: 'वह ऊपर क्यों गई?', expected: 'यह उसका काम था।', paragraph: 12 });
  expect(parseQuestion('PARAGRAPH: ૩0\nQUESTION: a\nANSWER: b')?.paragraph).toBe(30);
  for (const [written, n] of [['8', 8], ['७९', 79], ['106', 106], ['૬', 6]] as const) {
    expect(parseQuestion(`QUESTION: a\nANSWER: b\nPARAGRAPH: ${written}`)?.paragraph).toBe(n);
  }
  expect(parseQuestion('Why did she go up?')).toBeNull();
});

it('refuses a question that points outside the chapter', async () => {
  replies(text('QUESTION: a?\nANSWER: b\nPARAGRAPH: 99'));
  await expect(chapterQuestion([{ n: 3, text: 'x' }], 'en')).rejects.toThrow('format');
});

it('tells the model how the answer was judged', async () => {
  const fake = replies({ answers: { verdict: { choice: 'partly' } } }, text('You had the first half.'));
  const input = { question: 'q', expected: 'e', paragraph: 1, passage: 'p', answer: 'a', lang: 'en' as const };
  expect(await markAnswer(input)).toEqual({ verdict: 'partly', feedback: 'You had the first half.' });
  expect(String((fake.mock.calls as any)[1][1].body)).toContain('what was missing');
});
