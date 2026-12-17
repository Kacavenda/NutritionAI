import { strToU8, zipSync } from 'fflate';

export function workbook(
  ...sheets: { name: string; rows: string[][]; hidden?: boolean; hiddenRows?: number[] }[]
) {
  const parts: Record<string, Uint8Array> = {};
  const put = (path: string, value: string) => {
    parts['xl/' + path] = strToU8(value);
  };
  put(
    'workbook.xml',
    '<workbook><sheets>' +
      sheets
        .map(
          (sheet, i) =>
            '<sheet name="' +
            sheet.name +
            '" r:id="id' +
            i +
            '" state="' +
            (sheet.hidden ? 'hidden' : 'visible') +
            '"/>',
        )
        .join('') +
      '</sheets></workbook>',
  );
  put(
    '_rels/workbook.xml.rels',
    '<Relationships>' +
      sheets
        .map((_, i) => '<Relationship Id="id' + i + '" Target="/xl/worksheets/sheet' + (i + 1) + '.xml"/>')
        .join('') +
      '</Relationships>',
  );
  put(
    'styles.xml',
    '<styleSheet><numFmts><numFmt numFmtId="171" formatCode="d-m"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="171"/></cellXfs></styleSheet>',
  );
  put('sharedStrings.xml', '<sst><si><r><t>High Bar </t></r><r><t>Squat</t></r></si></sst>');
  for (const [i, sheet] of sheets.entries()) {
    put(
      'worksheets/sheet' + (i + 1) + '.xml',
      '<worksheet><sheetData>' +
        sheet.rows
          .map(
            (row, n) =>
              '<row r="' +
              (n + 1) +
              '"' +
              (sheet.hiddenRows?.includes(n + 1) ? ' hidden="1"' : '') +
              '>' +
              row
                .map((v, j) => {
                  const ref =
                    (j > 25 ? String.fromCharCode(64 + Math.floor(j / 26)) : '') +
                    String.fromCharCode(65 + (j % 26)) +
                    (n + 1);
                  if (!v) return '';
                  if (v === '$name') return '<c r="' + ref + '" t="s"><v>0</v></c>';
                  if (v === '$range') return '<c r="' + ref + '" s="1"><v>44810</v></c>';
                  if (v === '$formula') return '<c r="' + ref + '"><f>10*10</f><v>100.0</v></c>';
                  return '<c r="' + ref + '" t="inlineStr"><is><t>' + v + '</t></is></c>';
                })
                .join('') +
              '</row>',
          )
          .join('') +
        '</sheetData></worksheet>',
    );
  }
  return zipSync(parts);
}

export function samplePlan(name = 'Čučanj') {
  return workbook(
    {
      name: 'Week 1',
      rows: [
        ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        ['Day 1', 'Rest', 'Day 2', 'Rest', 'Rest', 'Rest', 'Rest'],
        ['TRENER', '', '', '', '', '', '', '', 'KLIJENT'],
        ['EXERCISE', 'REP / LOAD RANGE', 'S', 'x', 'R', 'LOAD', 'RPE', 'TEMPO', 'S', 'x', 'R', 'LOAD', 'RPE'],
        [name, '', '1', 'x', '5', '$formula', '7', 'Pauza', '1', 'x', '5', '95', '8'],
        ['', '', '2', 'x', '6', '87,5', '-', 'Kontrola', '2', 'x', '', '', ''],
        ['NOTES:'],
        ['EXERCISE', 'S', 'R', 'LOAD', 'RPE'],
        ['Benč', '3', '5', '70', '7'],
      ],
    },
    {
      name: 'Nedelja 2',
      rows: [
        ['Dan', 'Vežba', 'Serije', 'Ponavljanja', 'Kg', 'RPE'],
        ['Petak', name, '2', '$range', '85', '7'],
      ],
    },
  );
}
export function clientTemplate(
  kg = '150',
  feedback = 'Lako',
  dayNote = 'Pauza 2 min',
  range = '',
  dayFeedback = 'Završeno',
) {
  const row = (cells: Record<number, string>) => Array.from({ length: 59 }, (_, i) => cells[i + 1] ?? '');
  return workbook({
    name: 'Week 1',
    hiddenRows: [7, 8],
    rows: [
      ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      ['Day 1', 'Rest', 'Day 2', 'Rest', 'Rest', 'Day 3', 'Rest'],
      row({ 5: 'TRENER', 44: 'KLIJENT' }),
      row({
        5: 'EXERCISE',
        16: 'REP / LOAD RANGE',
        20: 'S',
        23: 'R',
        25: 'LOAD',
        28: 'RPE',
        30: 'TEMPO',
        33: 'VIDEO',
        35: 'LAST WEEK',
        44: 'S',
        47: 'R',
        49: 'LOAD',
        51: 'RPE',
        53: 'FEEDBACK',
      }),
      row({
        5: 'Romanian Deadlift',
        16: range,
        20: '1',
        23: '5',
        25: kg,
        28: '6',
        30: 'Snaga',
        33: 'DA',
        44: '1',
        53: feedback,
      }),
      row({ 20: '1', 23: '7', 25: '127.5', 30: 'Snaga', 33: 'NE', 44: '1' }),
      row({ 5: 'Competition Bench Press', 20: '1', 23: '5', 25: '100', 44: '1', 47: '5', 49: '80' }),
      row({ 20: '1', 23: '6', 25: '90', 44: '1' }),
      row({ 5: 'NOTES:', 9: dayNote, 44: 'FEEDBACK CELOKUPNOG TRENINGA:', 50: dayFeedback }),
      row({ 5: 'TRENER', 44: 'KLIJENT' }),
      row({
        5: 'EXERCISE',
        20: 'S',
        23: 'R',
        25: 'LOAD',
        28: 'RPE',
        44: 'S',
        47: 'R',
        49: 'LOAD',
        51: 'RPE',
        53: 'FEEDBACK',
      }),
      row({ 5: 'Čučanj', 20: '2', 23: '4', 25: '110', 44: '1' }),
      row({ 5: 'NOTES:', 9: 'Dubina', 44: 'FEEDBACK CELOKUPNOG TRENINGA:', 50: 'Dan 2 prošao dobro' }),
    ],
  });
}
export function dayWithHiddenRows(hiddenRows = [60, 61, 62]) {
  const rows: string[][] = Array.from({ length: 53 }, () => []);
  rows.push(
    ['Dan', 'Vežba', 'S', 'R', 'LOAD'],
    ['Četvrtak', 'Paused Deadlift', '1', '3', '105'],
    ['', '', '1', '3', '110'],
    ['', '', '1', '3', '115'],
    ['Četvrtak', 'Romanian Deadlift', '1', '5', '100'],
    ['', '', '1', '7', '85'],
    ['Četvrtak', '3ct Bench Press', '1', '3', '65'],
    ['', '', '1', '3', '60'],
    ['', '', '1', '3', '55'],
    ['Četvrtak', 'Hip Thrust', '1', '8', '70'],
    ['', '', '1', '10', '60'],
  );
  return workbook({ name: 'Week 1', rows, hiddenRows });
}
