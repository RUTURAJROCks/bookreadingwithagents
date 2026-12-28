import JSZip from 'jszip';
import { makeBook, type Book, type DraftChapter } from './book';

/** Books are read in the browser. The file itself is never uploaded. */
export async function importBook(file: File): Promise<Book> {
  const name = file.name.replace(/\.[^.]+$/, '');
  const data = await file.arrayBuffer();
  const head = new Uint8Array(data.slice(0, 5));
  if (head[0] === 0x50 && head[1] === 0x4b) return importEpub(data, name);
  if (String.fromCharCode(...head) === '%PDF-') return importPdf(data, name);
  if (/\.(txt|md)$/i.test(file.name)) return importText(new TextDecoder().decode(data), name);
  throw new Error('Open an EPUB, a PDF with selectable text, or a plain text file.');
}

const HEADING = /^(chapter|part|prologue|epilogue|book)\b.{0,60}$|^\d{1,2}\.?$|^\d{1,2}\.?\s+\p{Lu}.{0,60}$/iu;

export function importText(text: string, name: string): Book {
  const drafts: DraftChapter[] = [{ title: name, paragraphs: [] }];
  for (const block of text.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const line = block.trim().replace(/^#+\s*/, '');
    if (!line) continue;
    if (!line.includes('\n') && HEADING.test(line)) drafts.push({ title: line, paragraphs: [] });
    else drafts.at(-1)!.paragraphs.push(line);
  }
  return makeBook({ title: name }, drafts);
}

/* EPUB */

const byName = (root: Document | Element, name: string) => [...root.getElementsByTagNameNS('*', name)];
const squash = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

function resolvePath(from: string, href: string): { path: string; id: string } {
  const [file, id = ''] = href.split('#');
  const parts = file ? from.split('/').slice(0, -1) : from.split('/');
  for (const step of file ? decodeURIComponent(file).split('/') : []) {
    if (step === '..') parts.pop();
    else if (step && step !== '.') parts.push(step);
  }
  return { path: parts.join('/'), id };
}

export async function importEpub(data: ArrayBuffer, name: string): Promise<Book> {
  const zip = await JSZip.loadAsync(data);
  if (zip.file('META-INF/encryption.xml') && zip.file('META-INF/rights.xml')) {
    throw new Error('This EPUB is copy-protected, so its text cannot be read.');
  }
  const read = async (path: string) => {
    const entry = zip.file(path);
    if (!entry) throw new Error(`This EPUB is missing ${path}.`);
    return entry.async('string');
  };
  const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml');
  const html = (s: string) => new DOMParser().parseFromString(s.replace(/<(title|script|style)([^>]*)\/>/gi, '<$1$2></$1>'), 'text/html');

  const opfPath = byName(xml(await read('META-INF/container.xml')), 'rootfile')[0]?.getAttribute('full-path');
  if (!opfPath) throw new Error('This EPUB has no contents file.');
  const opf = xml(await read(opfPath));
  const items = new Map(
    byName(opf, 'item').map((i) => [
      i.getAttribute('id') ?? '',
      { path: resolvePath(opfPath, i.getAttribute('href') ?? '').path, props: i.getAttribute('properties') ?? '', type: i.getAttribute('media-type') ?? '' },
    ]),
  );
  const spine = byName(opf, 'itemref').map((r) => items.get(r.getAttribute('idref') ?? '')).filter((i) => i !== undefined);

  // Chapter names: path -> element id ('' for the whole file) -> title
  const toc = new Map<string, Map<string, string>>();
  const addToc = (from: string, href: string, title: string) => {
    const { path, id } = resolvePath(from, href);
    if (!toc.has(path)) toc.set(path, new Map());
    if (title && !toc.get(path)!.has(id)) toc.get(path)!.set(id, title);
  };
  const nav = [...items.values()].find((i) => i.props.split(' ').includes('nav'));
  const ncx = [...items.values()].find((i) => i.type === 'application/x-dtbncx+xml');
  if (nav && zip.file(nav.path)) {
    const doc = html(await read(nav.path));
    const navs = [...doc.querySelectorAll('nav')];
    const list = navs.find((n) => n.getAttribute('epub:type') === 'toc') ?? navs[0];
    for (const a of list?.querySelectorAll('a[href]') ?? []) addToc(nav.path, a.getAttribute('href')!, squash(a.textContent));
  }
  if (!toc.size && ncx && zip.file(ncx.path)) {
    for (const point of byName(xml(await read(ncx.path)), 'navPoint')) {
      addToc(ncx.path, byName(point, 'content')[0]?.getAttribute('src') ?? '', squash(byName(point, 'text')[0]?.textContent));
    }
  }

  const drafts: DraftChapter[] = [];
  for (const item of spine) {
    if (item === nav || !zip.file(item.path)) continue;
    const doc = html(await read(item.path));
    const titles = toc.get(item.path) ?? new Map<string, string>();
    const heading = squash(doc.querySelector('h1,h2,h3')?.textContent);
    const whole = titles.get('');
    if (whole || (!toc.size && heading) || !drafts.length) drafts.push({ title: whole || heading || name, paragraphs: [] });

    const blocks = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,div,section,pre';
    for (const el of doc.body.querySelectorAll('*')) {
      const id = el.id || el.getAttribute('name') || '';
      const named = id && titles.get(id);
      if (named && drafts.at(-1)!.title !== named) drafts.push({ title: named, paragraphs: [] });
      if (!el.matches(blocks) || el.querySelector(blocks)) continue;
      for (const note of el.querySelectorAll('sup,rt,script,style')) note.remove();
      for (const br of el.querySelectorAll('br')) br.replaceWith(' ');
      const text = squash(el.textContent);
      const draft = drafts.at(-1)!;
      const isTitle = /^H[1-6]$/.test(el.tagName) || !draft.paragraphs.length;
      if (!text || (isTitle && draft.title.toLowerCase().includes(text.toLowerCase()))) continue;
      draft.paragraphs.push(text);
    }
  }
  return makeBook(
    { title: squash(byName(opf, 'title')[0]?.textContent) || name, author: squash(byName(opf, 'creator')[0]?.textContent) },
    drafts,
  );
}

/* PDF */

export interface Line {
  text: string;
  x: number;
  right: number;
  y: number;
  size: number;
  page: number;
}

async function importPdf(data: ArrayBuffer, name: string): Promise<Book> {
  // The legacy build also runs on iPads that are a version or two behind.
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
  const task = pdfjs.getDocument({ data });
  const pdf = await task.promise;
  const info = (await pdf.getMetadata().catch(() => null))?.info as { Title?: string; Author?: string } | undefined;
  const lines: Line[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    let current: Line | null = null;
    for (const item of (await page.getTextContent()).items) {
      if (!('str' in item) || !item.str) continue;
      const [, , , size, x, y] = item.transform as number[];
      if (current && Math.abs(current.y - y) < Math.max(size, current.size) * 0.5) {
        const gap = x - current.right > size * 0.15 && !/\s$/.test(current.text) && !/^\s/.test(item.str);
        current.text += (gap ? ' ' : '') + item.str;
        current.right = Math.max(current.right, x + item.width);
      } else if (item.str.trim()) {
        current = { text: item.str, x, right: x + item.width, y, size, page: p };
        lines.push(current);
      }
    }
    page.cleanup();
  }
  await task.destroy();
  if (lines.reduce((n, l) => n + l.text.length, 0) < 200) {
    throw new Error('This PDF holds page pictures, not text. Try the EPUB, or a PDF whose text you can select.');
  }
  return makeBook({ title: info?.Title?.trim() || name, author: info?.Author }, linesToChapters(lines, name));
}

const median = (values: number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/** Rebuilds paragraphs and chapters from positioned lines of text. */
export function linesToChapters(input: Line[], name: string): DraftChapter[] {
  let lines = input.map((l) => ({ ...l, text: l.text.replace(/\s+/g, ' ').trim() })).filter((l) => l.text);

  // Running heads and page numbers: short first or last lines that are a number or repeat across pages.
  const key = (l: Line) => l.text.replace(/\d+/g, '#').toLowerCase();
  const pages = Map.groupBy(lines, (l) => l.page);
  const edges = new Map<string, number>();
  const ends = new Set<Line>();
  for (const page of pages.values()) {
    const sorted = page.toSorted((a, b) => b.y - a.y);
    for (const l of new Set([sorted[0], sorted.at(-1)!])) {
      ends.add(l);
      edges.set(key(l), (edges.get(key(l)) ?? 0) + 1);
    }
  }
  const size = median(lines.map((l) => l.size));
  lines = lines.filter((l) => {
    if (!ends.has(l) || l.text.length > 80 || l.size > size * 1.2) return true;
    return !(/^[\divxlc\s|.-]+$/i.test(l.text) || edges.get(key(l))! >= 3);
  });

  const left = median(lines.map((l) => l.x));
  const right = median(lines.map((l) => l.right));
  const gaps = lines.slice(1).flatMap((l, i) => (l.page === lines[i].page && lines[i].y > l.y ? [lines[i].y - l.y] : []));
  const leading = median(gaps) || size * 1.3;

  const drafts: DraftChapter[] = [{ title: name, paragraphs: [] }];
  let text = '';
  let heading = '';
  const flush = () => {
    if (text) drafts.at(-1)!.paragraphs.push(text);
    text = '';
  };
  let prev: Line | null = null;
  for (const l of lines) {
    const alone: boolean = !prev || prev.page !== l.page || prev.y - l.y > leading * 1.5;
    const isHeading = l.text.length < 80 && (l.size > size * 1.25 || (alone && HEADING.test(l.text) && !/[.,;]$/.test(l.text.replace(/^\d+\.$/, ''))));
    if (isHeading) {
      flush();
      heading = heading ? `${heading} ${l.text}` : l.text;
    } else {
      if (heading) {
        drafts.push({ title: heading, paragraphs: [] });
        heading = '';
      }
      const indented = l.x > left + size * 0.8;
      const spaced = prev !== null && prev.page === l.page && prev.y - l.y > leading * 1.35;
      const endedShort = prev !== null && prev.right < right - size * 3 && /[.!?"'”’।:]$/.test(prev.text);
      if (indented || spaced || endedShort) flush();
      text = /\p{Ll}-$/u.test(text) && /^\p{Ll}/u.test(l.text) ? text.slice(0, -1) + l.text : text ? `${text} ${l.text}` : l.text;
    }
    prev = l;
  }
  flush();
  return drafts;
}
