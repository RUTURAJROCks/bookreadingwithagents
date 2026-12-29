import { isLang } from '@/lib/languages';
import { check, isPassages, route } from '@/lib/route';
import { chapterQuestion } from '@/lib/sarvam';

export const maxDuration = 60;

export const POST = route(async (req) => {
  const { passages, lang } = await req.json();
  check(isPassages(passages, 70000), 'passages');
  check(isLang(lang), 'language');
  return Response.json(await chapterQuestion(passages, lang));
});
