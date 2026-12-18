// Rebuild the small offline reference from the official USDA SR28 archive:
// https://fdc.nal.usda.gov/fdc-datasets/SR-Legacy-Archive/sr28asc.zip
// node scripts/extract-micronutrients.mjs .test-dist/sr28asc.zip
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { unzipSync } from 'fflate';
const archive = readFileSync(process.argv[2]);
if (
  createHash('sha256').update(archive).digest('hex') !==
  '8308fd1d224ef1e5331093748007180da01a7ac713cbac6a1f5bc2a03e1ee70a'
)
  throw Error('Expected USDA SR28, revised May 2016');
const tables = unzipSync(archive, { filter: (f) => ['NUT_DATA.txt', 'FOOD_DES.txt'].includes(f.name) });
const codes = new Set(
  Array.from(readFileSync('src/catalog/usdaMatches.ts', 'utf8').matchAll(/'(\d{5})'/g), (m) => m[1]),
);
const chosen = new Set([
  '262',
  '269',
  '291',
  '421',
  '601',
  '605',
  '606',
  '621',
  '629',
  '645',
  '646',
  '301',
  '303',
  '304',
  '305',
  '306',
  '307',
  '309',
  '312',
  '313',
  '315',
  '317',
  '320',
  '323',
  '328',
  '401',
  '404',
  '405',
  '406',
  '410',
  '415',
  '418',
  '428',
  '430',
  '435',
]);
const rows = (file) =>
  Buffer.from(tables[file])
    .toString('latin1')
    .replace(/~/g, '')
    .split(/\r?\n/)
    .filter((line) => codes.has(line.slice(0, 5)));
const data = new Map(
  rows('FOOD_DES.txt').map((line) => {
    const [code, , description] = line.split('^');
    return [code, { description, values: {} }];
  }),
);
for (const row of rows('NUT_DATA.txt')) {
  const [id, code, value] = row.split('^');
  if (!chosen.has(code) || !value) continue;
  if (!Number.isFinite(Number(value)) || Number(value) < 0) throw Error('Invalid amount for ' + id);
  data.get(id).values[code] = Number(value);
}
if (data.size !== codes.size) throw Error('Unknown reference food');
const out = [...data]
  .map(([id, entry]) => '  ' + JSON.stringify(id) + ': ' + JSON.stringify(entry))
  .join(',\n');
writeFileSync('src/catalog/sr28.json', '{\n' + out + '\n}\n');
console.log(data.size, 'USDA SR28 foods, quantities per 100 grams');
