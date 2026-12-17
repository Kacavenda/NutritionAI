import { strFromU8, unzipSync } from 'fflate';
import { SaxesParser } from 'saxes';

export const maxFile = 12 * 1024 * 1024;
export class ImportError extends Error {}
export type Sheet = {
  name: string;
  rows: string[][];
  rowNumbers: number[];
  notes: Map<number, string[]>;
  hidden: Set<number>;
  hiddenCells: Map<number, Set<number>>;
};
const tooLarge = () =>
  new ImportError('Tabela je prevelika. Izvezi samo listove treninga u manji .xlsx fajl.');

type Attributes = Record<string, string>;
function parseXml(
  bytes: Uint8Array,
  open: (name: string, attrs: Attributes) => void,
  close?: (name: string) => void,
  text?: (value: string) => void,
) {
  const parser = new SaxesParser();
  const tag = (name: string) => name.slice(name.lastIndexOf(':') + 1);
  parser.on('doctype', () => {
    throw new ImportError('XML sa DTD deklaracijom nije podržan.');
  });
  parser.on('opentag', (node) => open(tag(node.name), node.attributes));
  if (close) parser.on('closetag', (node) => close(tag(node.name)));
  if (text) {
    parser.on('text', text);
    parser.on('cdata', text);
  }
  parser.write(strFromU8(bytes)).close();
}

function strings(bytes?: Uint8Array) {
  const values: string[] = [];
  if (!bytes) return values;
  let value = '',
    active = false;
  parseXml(
    bytes,
    (name) => {
      if (name === 'si') value = '';
      if (name === 't') active = true;
    },
    (name) => {
      if (name === 't') active = false;
      if (name === 'si') values.push(value.trim());
    },
    (part) => {
      if (active) value += part;
    },
  );
  return values;
}

// Excel sometimes stores a coach's 6-9 or 4-5 as a date formatted d-m.
function ranges(bytes?: Uint8Array) {
  const formats = new Map<string, boolean>();
  const styles: (boolean | undefined)[] = [];
  let inCells = false;
  if (bytes)
    parseXml(
      bytes,
      (name, attrs) => {
        if (name === 'numFmt') {
          const code = attrs.formatCode?.toLowerCase().replace(/[\\"]/g, '');
          if (/^(d{1,2}[-./]m{1,2}|m{1,2}[-./]d{1,2})$/.test(code))
            formats.set(attrs.numFmtId, code.startsWith('d'));
        }
        if (name === 'cellXfs') inCells = true;
        if (inCells && name === 'xf') styles.push(formats.get(attrs.numFmtId));
      },
      (name) => {
        if (name === 'cellXfs') inCells = false;
      },
    );
  return styles;
}

function readNotes(bytes?: Uint8Array) {
  const notes = new Map<number, string[]>();
  if (!bytes) return notes;
  let row = 0,
    text = '',
    active = false;
  parseXml(
    bytes,
    (name, attrs) => {
      if (name === 'comment') {
        row = Number(attrs.ref?.match(/\d+$/)?.[0]);
        text = '';
      }
      if (name === 't') active = true;
    },
    (name) => {
      if (name === 't') active = false;
      if (name === 'comment' && row && text.trim()) notes.set(row, [...(notes.get(row) ?? []), text.trim()]);
    },
    (part) => {
      if (active) text += part;
    },
  );
  return notes;
}

function readRows(bytes: Uint8Array, shared: string[], formats: (boolean | undefined)[], epoch: number) {
  const rows: string[][] = [];
  const rowNumbers: number[] = [];
  const hidden = new Set<number>();
  // Only positions are needed to detect a hidden exercise label. Never read its value.
  const hiddenCells = new Map<number, Set<number>>();
  let number = 0,
    skip = false,
    zeroHeight = false;
  let row: string[] = [],
    col = -1,
    kind = '',
    style = -1,
    reading = false,
    cell = false,
    value = '';
  parseXml(
    bytes,
    (name, attrs) => {
      if (name === 'sheetFormatPr') zeroHeight = /^(1|true)$/i.test(attrs.zeroHeight);
      if (name === 'row') {
        row = [];
        cell = reading = false;
        col = -1;
        number = Number(attrs.r) || number + 1;
        const invisible =
          attrs.hidden == null ? zeroHeight && attrs.ht == null : /^(1|true)$/i.test(attrs.hidden.trim());
        skip = invisible || (attrs.ht != null && Number(attrs.ht) === 0);
        if (skip) hidden.add(number);
      }
      if (name === 'c') {
        const letters = attrs.r?.match(/^[A-Z]+/)?.[0];
        col = letters ? [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : col + 1;
        cell = true;
        value = '';
        kind = attrs.t;
        style = Number(attrs.s);
      }
      if (skip) {
        if (cell && (name === 'v' || name === 't' || name === 'f')) {
          const occupied = hiddenCells.get(number) ?? new Set<number>();
          occupied.add(col);
          hiddenCells.set(number, occupied);
        }
        return;
      }
      // Use cached values only. Never evaluate formulas or follow relationships to external files.
      if (cell && (name === 'v' || name === 't')) reading = true;
    },
    (name) => {
      if (skip) {
        if (name === 'c') cell = false;
        return;
      }
      if (name === 'v' || name === 't') reading = false;
      if (name === 'c') {
        cell = false;
        if (!value || kind === 'e' || col < 0 || col >= 200) return;
        let raw = kind === 's' ? (shared[Number(value)] ?? '') : value.trim();
        if (!kind || kind === 'n') {
          const n = Number(raw);
          if (formats[style] !== undefined && n > 1000 && n < 100000) {
            const date = new Date(epoch + Math.floor(n) * 86400000);
            const pair = [date.getUTCDate(), date.getUTCMonth() + 1];
            raw = (formats[style] ? pair : pair.reverse()).join('–');
          } else if (Number.isFinite(n)) raw = String(n);
        }
        if (raw) row[col] = raw;
      }
      if (name === 'row' && row.length) {
        if (rows.length >= 10000) throw tooLarge();
        rows.push(row);
        rowNumbers.push(number);
      }
    },
    (part) => {
      if (reading) value += part;
    },
  );
  return { rows, rowNumbers, hidden, hiddenCells };
}

export function readWorkbook(bytes: Uint8Array): Sheet[] {
  if (bytes.length > maxFile) throw tooLarge();
  if (bytes[0] !== 80 || bytes[1] !== 75)
    throw new ImportError(
      'Link nije vratio Excel fajl. Ako tabela zahteva prijavu, izaberi preuzeti .xlsx iz Datoteka.',
    );
  try {
    let total = 0,
      count = 0;
    const files = unzipSync(bytes, {
      filter: ({ name, size, originalSize }) => {
        if (++count > 3000) throw tooLarge();
        if (
          !/^xl\/(workbook|sharedStrings|styles|worksheets\/sheet\d+)\.xml$/.test(name) &&
          !/^xl\/(?:worksheets\/_rels\/sheet\d+\.xml\.rels|(?:comments\/)?comment[s]?\d+\.xml)$/.test(name) &&
          name !== 'xl/_rels/workbook.xml.rels'
        )
          return false;
        total += Math.max(size, originalSize);
        if (total > 48 * 1024 * 1024 || originalSize > 12 * 1024 * 1024) throw tooLarge();
        return true;
      },
    });
    const shared = strings(files['xl/sharedStrings.xml']);
    const formats = ranges(files['xl/styles.xml']);
    const paths = new Map<string, string>();
    parseXml(files['xl/_rels/workbook.xml.rels'], (name, attrs) => {
      if (name !== 'Relationship' || attrs.TargetMode === 'External') return;
      const path = attrs.Target.replace(/^\/?xl\//, '');
      if (/^worksheets\/sheet\d+\.xml$/.test(path)) paths.set(attrs.Id, 'xl/' + path);
    });
    const sheets: Sheet[] = [];
    let epoch = Date.UTC(1899, 11, 30);
    parseXml(files['xl/workbook.xml'], (name, attrs) => {
      if (name === 'workbookPr' && /^(1|true)$/.test(attrs.date1904)) epoch = Date.UTC(1904, 0, 1);
      if (name !== 'sheet' || /hidden/i.test(attrs.state)) return;
      if (
        /^(dnevnik|check.in|prehrana|ishrana|kalkulatori|upute|namirnice|vežbe|exercises)$/i.test(
          attrs.name.trim(),
        )
      )
        return;
      const path = paths.get(attrs['r:id']);
      if (!path || !files[path]) return;
      const rels = files[path.replace('/worksheets/', '/worksheets/_rels/') + '.rels'];
      let comments: Uint8Array | undefined;
      if (rels)
        parseXml(rels, (tag, attr) => {
          if (tag !== 'Relationship' || attr.TargetMode === 'External' || !attr.Type?.endsWith('/comments'))
            return;
          const local = attr.Target.replace(/^(?:\.\.\/|\/?xl\/)/, '');
          if (/^(?:comments\/)?comments?\d+\.xml$/.test(local)) comments = files['xl/' + local];
        });
      const visible = readRows(files[path], shared, formats, epoch);
      const notes = readNotes(comments);
      for (const row of visible.hidden) notes.delete(row);
      sheets.push({ name: attrs.name, ...visible, notes });
    });
    return sheets;
  } catch (e) {
    if (e instanceof ImportError) throw e;
    throw new ImportError(
      'Fajl nije ispravan XLSX ili je zaštićen lozinkom. Izvezi novu kopiju i pokušaj ponovo.',
    );
  }
}
