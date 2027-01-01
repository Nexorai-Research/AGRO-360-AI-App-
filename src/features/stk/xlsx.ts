// An Excel (.xlsx) purchase sheet to a grid of text, copied from the web's bulk-sheet.js (first sheet only; text and numbers as
// written). The file and everything unzipped from it are bounded, so a hostile or huge file cannot fill the phone's memory.
import { strFromU8, unzipSync } from 'fflate';

export const MAX_XLSX_BYTES = 5 * 1024 * 1024;
export const MAX_ENTRY_BYTES = 10 * 1024 * 1024;
export const MAX_UNZIPPED_BYTES = 16 * 1024 * 1024;
const MAX_COLUMNS = 200;
/** One row more than the server takes, plus the header and a little slack, so that "too many rows" is still noticed. */
const MAX_GRID_ROWS = 1005;

export type XlsxFailure = 'NOT_XLSX' | 'TOO_BIG';
export class XlsxError extends Error {
  constructor(readonly reason: XlsxFailure) {
    super(reason);
    this.name = 'XlsxError';
  }
}

/** The named parts of the zip, never more than the limits. fflate writes into a buffer of the declared size and no further. */
function unzip(bytes: Uint8Array, want: (name: string) => boolean, budget: { left: number }) {
  try {
    return unzipSync(bytes, {
      filter: (f) => {
        if (!want(f.name)) return false;
        // a stored part is as large as it is in the file, whatever it declares
        const size = f.compression === 0 ? f.size : f.originalSize;
        budget.left -= size;
        if (size > MAX_ENTRY_BYTES || budget.left < 0) throw new XlsxError('TOO_BIG');
        return true;
      },
    });
  } catch (e) {
    if (e instanceof XlsxError) throw e;
    throw new XlsxError('NOT_XLSX');
  }
}

const unXml = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (all, d: string) => codePoint(Number(d), all))
    .replace(/&#x([0-9a-f]+);/gi, (all, h: string) => codePoint(parseInt(h, 16), all))
    .replace(/&amp;/g, '&');
const codePoint = (n: number, asWritten: string) => (n <= 0x10ffff ? String.fromCodePoint(n) : asWritten);
/** The text of every <t> in a fragment (rich text has several runs). */
const textOf = (xml: string) =>
  [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unXml(m[1]!)).join('');
const colIndex = (ref: string) => {
  let n = 0;
  for (const ch of /^[A-Z]+/.exec(ref)?.[0] ?? '') n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

export function xlsxToGrid(bytes: Uint8Array): string[][] {
  if (bytes.length > MAX_XLSX_BYTES) throw new XlsxError('TOO_BIG');
  const budget = { left: MAX_UNZIPPED_BYTES };
  const text = (files: Record<string, Uint8Array>, name: string) =>
    files[name] ? strFromU8(files[name]) : null;

  const book = unzip(
    bytes,
    (n) => n === 'xl/workbook.xml' || n === 'xl/_rels/workbook.xml.rels' || n === 'xl/sharedStrings.xml',
    budget,
  );
  const shared: string[] = [];
  const sst = text(book, 'xl/sharedStrings.xml');
  if (sst) for (const m of sst.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)) shared.push(textOf(m[1]!));

  // the first sheet by the workbook's own order, not by file name
  let path: string | null = null;
  const wb = text(book, 'xl/workbook.xml');
  const rels = text(book, 'xl/_rels/workbook.xml.rels');
  const first = wb ? /<sheet\s[^>]*?r:id="([^"]+)"/.exec(wb) : null;
  if (first && rels) {
    for (const m of rels.matchAll(/<Relationship\s[^>]*>/g)) {
      const id = /\sId="([^"]+)"/.exec(m[0])?.[1];
      const target = /\sTarget="([^"]+)"/.exec(m[0])?.[1];
      if (id === first[1] && target) path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    }
  }
  const sheets = unzip(bytes, (n) => (path ? n === path : /^xl\/worksheets\/sheet\d+\.xml$/.test(n)), budget);
  const name = path ?? Object.keys(sheets).sort()[0];
  const xml = name ? text(sheets, name) : null;
  if (!xml) throw new XlsxError('NOT_XLSX');

  const grid: string[][] = [];
  for (const rm of xml.matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)) {
    const row: string[] = [];
    for (const cm of rm[1]!.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1]!;
      const body = cm[2] ?? '';
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1] ?? '';
      const type = /\bt="([^"]+)"/.exec(attrs)?.[1] ?? 'n';
      const raw = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? '';
      const at = ref ? colIndex(ref) : row.length;
      if (at < 0 || at >= MAX_COLUMNS) continue;
      row[at] =
        type === 'inlineStr'
          ? textOf(body)
          : type === 's'
            ? (shared[Number(raw)] ?? '')
            : type === 'b'
              ? raw === '1'
                ? 'TRUE'
                : 'FALSE'
              : unXml(raw);
    }
    grid.push(Array.from(row, (x) => x ?? ''));
    if (grid.length >= MAX_GRID_ROWS) break;
  }
  return grid;
}
