import { check, route } from '@/lib/route';
import { listen } from '@/lib/sarvam';

export const maxDuration = 60;

export const POST = route(async (req) => {
  const form = await req.formData();
  const file = form.get('file');
  check(file instanceof File && file.size > 0 && file.size < 8_000_000, 'file');
  const names = JSON.parse(String(form.get('names') ?? '[]'));
  check(Array.isArray(names) && names.length <= 50 && names.every((n) => typeof n === 'string' && n.length <= 64), 'names');
  return Response.json({ transcript: await listen(file, names) });
});
