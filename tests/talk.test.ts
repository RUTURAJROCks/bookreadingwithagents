import { afterEach, expect, it, vi } from 'vitest';
import { talk, translate } from '@/lib/sarvam';

const input = { passages: [{ n: 0, text: 'Ira lit the lamp.' }], chapters: [{ from: 0, number: 1, title: 'The keeper', finished: true }], question: 'How does it end?', history: [], lang: 'en' as const };

function sarvam(prism: object | number) {
  process.env.SARVAM_API_KEY = 'test';
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    url.endsWith('/chat/completions')
      ? Response.json({ choices: [{ message: { content: 'She sails away.' } }] })
      : typeof prism === 'number' ? new Response('no', { status: prism }) : Response.json(prism)));
}
const scores = (supported: number, ahead: number) => ({ answers: { supported: { noul: supported }, ahead: { noul: ahead } } });

afterEach(() => vi.unstubAllGlobals());

it('passes an answer the pages support', async () => {
  sarvam(scores(0.95, 0.05));
  expect(await talk(input)).toMatchObject({ answer: 'She sails away.', held: null });
});

it('holds an answer that is unsupported or looks ahead', async () => {
  for (const [s, held] of [[scores(0.2, 0.1), 'unsure'], [scores(0.9, 0.8), 'ahead']] as const) {
    sarvam(s);
    expect(await talk(input)).toMatchObject({ answer: null, held });
  }
});

it('holds an answer it could not check', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  for (const s of [500, {}]) {
    sarvam(s);
    expect(await talk(input)).toEqual({ answer: null, held: 'unchecked' });
  }
});

it('asks once more when an answer is only loosely supported, and never when it looks ahead', async () => {
  const run = async (...replies: object[]) => {
    process.env.SARVAM_API_KEY = 'test';
    let asked = 0;
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url.endsWith('/chat/completions')
        ? Response.json({ choices: [{ message: { content: `Answer ${++asked}` } }] })
        : Response.json(replies[asked - 1])));
    return { reply: await talk(input), asked };
  };
  expect(await run(scores(0.5, 0.1), scores(0.9, 0.1))).toMatchObject({ reply: { answer: 'Answer 2', held: null }, asked: 2 });
  expect(await run(scores(0.5, 0.1), scores(0.9, 0.8))).toMatchObject({ reply: { answer: null, held: 'ahead' }, asked: 2 });
  expect(await run(scores(0.5, 0.8))).toMatchObject({ reply: { answer: null, held: 'ahead' }, asked: 1 });
});

it('turns reasoning off when translating, or it can use up the whole reply', async () => {
  process.env.SARVAM_API_KEY = 'test';
  const fetched = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ choices: [{ message: { content: '[0] नमस्ते' } }] }));
  vi.stubGlobal('fetch', fetched);
  await translate({ passages: input.passages, before: null, glossary: {}, from: 'en', to: 'hi' });
  expect(JSON.parse(String(fetched.mock.calls[0][1].body)).reasoning_effort).toBe('none');
});

it('tells the AI which chapters are finished, and marks where each begins', async () => {
  process.env.SARVAM_API_KEY = 'test';
  const fetched = vi.fn(async (url: string, _init: RequestInit) =>
    url.endsWith('/chat/completions') ? Response.json({ choices: [{ message: { content: 'ok' } }] }) : Response.json(scores(0.9, 0.1)));
  vi.stubGlobal('fetch', fetched);
  await talk({ ...input, passages: [...input.passages, { n: 1, text: 'She climbed.' }], chapters: [...input.chapters, { from: 1, number: 2, title: 'The step', finished: false }] });
  const system = JSON.parse(String(fetched.mock.calls[0][1].body)).messages[0].content;
  expect(system).toContain('- Chapter 1: The keeper: finished\n- Chapter 2: The step: part-way through');
  expect(system).toMatch(/=== Chapter 1: The keeper \(finished\) ===\s+\[0\] Ira lit[^]*=== Chapter 2: The step \(part-way through\) ===\s+\[1\] She/);
});
