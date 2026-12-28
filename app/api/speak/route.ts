import { isLang } from '@/lib/languages';
import { check, route } from '@/lib/route';
import { speak } from '@/lib/sarvam';

export const maxDuration = 60;

export const POST = route(async (req) => {
  const { text, lang } = await req.json();
  check(typeof text === 'string' && text.length > 0 && text.length <= 2500, 'text');
  check(isLang(lang), 'language');
  return new Response(await speak(text, lang), { headers: { 'Content-Type': 'audio/mpeg' } });
});
