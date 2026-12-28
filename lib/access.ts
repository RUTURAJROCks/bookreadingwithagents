import { createHash, timingSafeEqual } from 'node:crypto';

/** Server only. Calls to Sarvam cost money, so a hosted copy needs a code before it makes any. */
export const COOKIE = 'reader-access';
const MIN_LENGTH = 8;

const digest = (code: string) => createHash('sha256').update(`book-reader:${code}`).digest('hex');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** 'open' is only possible in local development, with no code set. */
export function accessMode(): 'open' | 'code' | 'unset' {
  const code = process.env.ACCESS_CODE?.trim() ?? '';
  if (code.length >= MIN_LENGTH) return 'code';
  return process.env.NODE_ENV === 'production' || code ? 'unset' : 'open';
}

/** The cookie value for a correct code, or null. */
export function tokenFor(code: string): string | null {
  const wanted = digest(process.env.ACCESS_CODE!.trim());
  return same(digest(code.trim()), wanted) ? wanted : null;
}

export function hasAccess(req: Request): boolean {
  const cookies = req.headers.get('cookie') ?? '';
  const token = cookies.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? '';
  return same(token, digest(process.env.ACCESS_CODE!.trim()));
}
