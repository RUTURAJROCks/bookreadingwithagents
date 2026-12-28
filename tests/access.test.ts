import { afterEach, expect, it, vi } from 'vitest';
import { POST as speak } from '@/app/api/speak/route';
import { POST as unlock } from '@/app/api/unlock/route';

const req = (body: object, headers = {}) =>
  new Request('https://reader.test/api/x', { method: 'POST', body: JSON.stringify(body), headers: { host: 'reader.test', ...headers } });
const words = { text: 'Hello.', lang: 'en' };

function setup(env: Record<string, string>) {
  vi.stubEnv('SARVAM_API_KEY', 'k');
  vi.stubEnv('ACCESS_CODE', '');
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const sarvam = vi.fn(async () => Response.json({ audios: ['AAAA'] }));
  vi.stubGlobal('fetch', sarvam);
  return sarvam;
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('never spends credit on a hosted copy with no code, or a short one', async () => {
  for (const ACCESS_CODE of ['', 'short']) {
    const sarvam = setup({ NODE_ENV: 'production', ACCESS_CODE });
    expect((await speak(req(words))).status).toBe(503);
    expect(sarvam).not.toHaveBeenCalled();
  }
});

it('refuses callers without the code or with a made-up cookie', async () => {
  const sarvam = setup({ NODE_ENV: 'production', ACCESS_CODE: 'river-lamp-42' });
  for (const cookie of ['', 'reader-access=', `reader-access=${'0'.repeat(64)}`]) {
    expect((await speak(req(words, { cookie }))).status).toBe(401);
  }
  const wrong = await unlock(req({ code: 'river-lamp-43' }));
  expect(wrong.status).toBe(401);
  expect(wrong.headers.get('set-cookie')).toBeNull();
  expect(sarvam).not.toHaveBeenCalled();
});

it('lets the right code through', async () => {
  const sarvam = setup({ NODE_ENV: 'production', ACCESS_CODE: 'river-lamp-42' });
  const cookie = (await unlock(req({ code: ' river-lamp-42 ' }))).headers.get('set-cookie')!;
  expect(cookie).toMatch(/HttpOnly.*Secure/);
  expect((await speak(req(words, { cookie: cookie.split(';')[0] }))).status).toBe(200);
  expect(sarvam).toHaveBeenCalledOnce();
});

it('needs no code in local development', async () => {
  setup({ NODE_ENV: 'development' });
  expect((await speak(req(words))).status).toBe(200);
});
