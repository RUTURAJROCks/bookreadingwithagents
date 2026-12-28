import { accessMode, hasAccess } from './access';
import { SarvamError } from './sarvam';

export class BadRequest extends Error {}

/** Shared shell for the API routes: same-site callers with the access code only, and errors the reader app can explain. */
export function route(handler: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    const origin = req.headers.get('origin');
    if (origin && new URL(origin).host !== req.headers.get('host')) {
      return Response.json({ error: 'forbidden' }, { status: 403 });
    }
    const mode = accessMode();
    if (mode === 'unset') return Response.json({ error: 'no-access-code' }, { status: 503 });
    if (mode === 'code' && !hasAccess(req)) return Response.json({ error: 'locked' }, { status: 401 });
    try {
      return await handler(req);
    } catch (e) {
      if (e instanceof BadRequest || e instanceof SyntaxError) {
        return Response.json({ error: 'bad-request', message: e.message }, { status: 400 });
      }
      console.error((e as Error).message);
      const known = e instanceof SarvamError;
      return Response.json({ error: known ? e.code : 'failed', detail: known ? e.message : undefined }, { status: 502 });
    }
  };
}

export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new BadRequest(message);
}

export function isPassages(value: unknown, maxChars: number): value is { n: number; text: string }[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((p) => Number.isInteger(p?.n) && typeof p?.text === 'string') &&
    value.reduce((n, p) => n + p.text.length, 0) <= maxChars
  );
}
