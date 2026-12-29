/** One narrator for every language, so the voice never changes. */
export const VOICE = 'shreya';

export const LANGUAGES = {
  en: { code: 'en-IN', name: 'English', native: 'English' },
  hi: { code: 'hi-IN', name: 'Hindi', native: 'हिन्दी' },
  mr: { code: 'mr-IN', name: 'Marathi', native: 'मराठी' },
  ta: { code: 'ta-IN', name: 'Tamil', native: 'தமிழ்' },
  te: { code: 'te-IN', name: 'Telugu', native: 'తెలుగు' },
  gu: { code: 'gu-IN', name: 'Gujarati', native: 'ગુજરાતી' },
} as const;

export type Lang = keyof typeof LANGUAGES;

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && Object.hasOwn(LANGUAGES, value);
}

/** The book's own language, judged by script. Devanagari is read as Hindi unless a common Marathi letter shows up. */
export function detectLang(text: string): Lang {
  const sample = text.slice(0, 20000);
  const count = (re: RegExp) => (sample.match(re) ?? []).length;
  const scripts: [Lang, number][] = [
    ['en', count(/[A-Za-z]/g)],
    ['hi', count(/[\u0900-\u097F]/g)],
    ['ta', count(/[\u0B80-\u0BFF]/g)],
    ['te', count(/[\u0C00-\u0C7F]/g)],
    ['gu', count(/[\u0A80-\u0AFF]/g)],
  ];
  const [lang] = scripts.sort((a, b) => b[1] - a[1])[0];
  if (lang === 'hi' && count(/ळ|आहे/g) > count(/है/g)) return 'mr';
  return lang;
}
