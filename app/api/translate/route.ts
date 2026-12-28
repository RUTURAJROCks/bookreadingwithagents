import { isLang } from '@/lib/languages';
import { check, isPassages, route } from '@/lib/route';
import { translate } from '@/lib/sarvam';

export const maxDuration = 60;

export const POST = route(async (req) => {
  const { passages, before, glossary, from, to } = await req.json();
  check(isPassages(passages, 12000), 'passages');
  check(isLang(from) && isLang(to) && from !== to, 'language');
  check(before === null || (typeof before?.source === 'string' && typeof before?.translated === 'string'), 'before');
  const names = Object.fromEntries(
    Object.entries(glossary ?? {}).filter((e): e is [string, string] => typeof e[1] === 'string').slice(0, 80),
  );
  return Response.json(await translate({ passages, before, glossary: names, from, to }));
});
