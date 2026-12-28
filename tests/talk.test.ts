import { afterEach, expect, it, vi } from 'vitest';
import { talk } from '@/lib/sarvam';

const input = { passages: [{ n: 0, text: 'Ira lit the lamp.' }], question: 'How does it end?', history: [], lang: 'en' as const };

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
  for (const s of [scores(0.2, 0.1), scores(0.9, 0.8)]) {
    sarvam(s);
    expect(await talk(input)).toMatchObject({ answer: null, held: 'ahead' });
  }
});

it('holds an answer it could not check', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  for (const s of [500, {}]) {
    sarvam(s);
    expect(await talk(input)).toEqual({ answer: null, held: 'unchecked' });
  }
});
