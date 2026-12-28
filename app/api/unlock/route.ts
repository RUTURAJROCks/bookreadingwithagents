import { accessMode, COOKIE, tokenFor } from '@/lib/access';

export async function POST(req: Request) {
  const mode = accessMode();
  if (mode === 'open') return Response.json({ ok: true });
  if (mode === 'unset') return Response.json({ error: 'no-access-code' }, { status: 503 });
  const { code } = await req.json().catch(() => ({ code: '' }));
  const token = typeof code === 'string' && code.length <= 200 ? tokenFor(code) : null;
  if (!token) {
    // Slows down guessing.
    await new Promise((r) => setTimeout(r, 1000));
    return Response.json({ error: 'wrong-code' }, { status: 401 });
  }
  const secure = process.env.NODE_ENV === 'production' && new URL(req.url).hostname !== 'localhost' ? '; Secure' : '';
  return Response.json({ ok: true }, {
    headers: { 'Set-Cookie': `${COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=2592000${secure}` },
  });
}
