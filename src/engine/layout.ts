import type { Cell, Line, RawItem } from './types';

/** Minimal shape of the pdf.js objects we touch, so the engine runs in browser and Node. */
export interface PdfDocLike {
  numPages: number;
  getPage(n: number): Promise<{
    getViewport(o: { scale: number }): { width: number; height: number };
    getTextContent(): Promise<{ items: unknown[] }>;
  }>;
}

interface PdfTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

export async function extractItems(doc: PdfDocLike): Promise<RawItem[]> {
  const out: RawItem[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    for (const it of tc.items as PdfTextItem[]) {
      if (typeof it.str !== 'string' || !it.str.trim()) continue;
      const [a, bb, , d, e, f] = it.transform;
      // Skip rotated text (watermarks, side notes).
      if (Math.abs(bb) > 0.01 * Math.abs(a || 1) && Math.abs(a) < Math.abs(bb)) continue;
      const h = it.height || Math.abs(d) || Math.hypot(a, bb) || 8;
      out.push({ str: it.str, x: e, y: vp.height - f, w: it.width, h, page: p });
    }
  }
  return out;
}

/** Split pdf.js runs into words with estimated positions. */
function toWords(items: RawItem[]): Cell[] {
  const words: Cell[] = [];
  for (const it of items) {
    const s = it.str;
    const cw = s.length ? it.w / s.length : 0;
    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s))) {
      words.push({
        text: m[0],
        x0: it.x + m.index * cw,
        x1: it.x + (m.index + m[0].length) * cw,
        y: it.y,
        page: it.page,
      });
    }
  }
  return words;
}

export interface WordLine extends Line {
  words: Cell[];
  h: number;
}

/** Group words into visual lines, then words into cells (phrases). */
export function buildLines(items: RawItem[]): WordLine[] {
  const lines: WordLine[] = [];
  const byPage = new Map<number, RawItem[]>();
  for (const it of items) {
    if (!byPage.has(it.page)) byPage.set(it.page, []);
    byPage.get(it.page)!.push(it);
  }
  for (const [page, its] of [...byPage.entries()].sort((a, c) => a[0] - c[0])) {
    const sorted = [...its].sort((a, c) => a.y - c.y || a.x - c.x);
    const groups: RawItem[][] = [];
    for (const it of sorted) {
      const g = groups[groups.length - 1];
      if (g) {
        const gy = g.reduce((s, x) => s + x.y, 0) / g.length;
        const gh = Math.max(...g.map((x) => x.h));
        if (Math.abs(it.y - gy) <= Math.max(1.5, Math.min(gh, it.h) * 0.45)) {
          g.push(it);
          continue;
        }
      }
      groups.push([it]);
    }
    for (const g of groups) {
      const words = toWords(g).sort((a, c) => a.x0 - c.x0);
      if (!words.length) continue;
      const h = g.reduce((s, x) => s + x.h, 0) / g.length;
      const cells: Cell[] = [];
      for (const w of words) {
        const last = cells[cells.length - 1];
        if (last && w.x0 - last.x1 < h * 0.9) {
          last.text += (w.x0 - last.x1 > h * 0.12 ? ' ' : '') + w.text;
          last.x1 = Math.max(last.x1, w.x1);
        } else cells.push({ ...w });
      }
      lines.push({
        y: g.reduce((s, x) => s + x.y, 0) / g.length,
        page,
        h,
        words,
        cells,
        text: cells.map((c) => c.text).join('  '),
      });
    }
  }
  return lines;
}
