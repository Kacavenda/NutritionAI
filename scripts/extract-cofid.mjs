import { readFileSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { unzipSync } from 'fflate';
// CoFID 2021, UK Public Health England. This parser only accepts the pinned archive.
// https://assets.publishing.service.gov.uk/media/60538b91e90e07527df82ae4/McCance_Widdowsons_Composition_of_Foods_Integrated_Dataset_2021..xlsx
const source = readFileSync(process.argv[2]);
if (
  createHash('sha256').update(source).digest('hex') !==
  '436e9445ef2adb2a75f3d7edd51302de3adad25385f9795fc94ba58bd030e97d'
)
  throw Error('Expected CoFID 2021');
const files = unzipSync(source, {
  filter: (f) => /^xl\/(sharedStrings|worksheets\/sheet[456])\.xml$/.test(f.name),
});
const xml = (file) => Buffer.from(files['xl/' + file + '.xml']).toString('utf8');
const strings = Array.from(xml('sharedStrings').matchAll(/<si>(.*?)<\/si>/gs), (m) =>
  m[1].replace(/<[^>]+>/g, '').replaceAll('&amp;', '&'),
);
function parseSheet(i) {
  return Array.from(xml('worksheets/sheet' + i).matchAll(/<row [^>]+>(.*?)<\/row>/gs), (m) => {
    const cols = {};
    for (const c of m[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*)><v>([^<>]*)<\/v>/g))
      cols[c[1]] = c[2].includes('t="s"') ? strings[+c[3]] : c[3];
    return cols;
  });
}
const tables = [4, 5, 6].map(parseSheet);

// Keys are immutable journal titles. UK values supplement SR28 only where
// the trace element, vitamin or other measurement would be missing.
// Alternative reference recipes are estimates, never exact retailer labels.
const codes = {
  'Nemasna govedina': '18-508',
  'Srednje masna govedina': '18-469',
  'Masna govedina': '18-469',
  'Veoma masna govedina': '18-469',
  'Govedina u konzervi': '19-128',
  'Goveđi file': '18-016',
  'Goveđe meso za gulaš': '18-076',
  'Goveđe meso za rolat': '18-471',
  'Jagnjeći kotlet': '18-101',
  'Srednje masna jagnjetina': '18-478',
  'Masna jagnjetina (grudi)': '18-478',
  Krvavice: '19-113',
  Pačetina: '18-489',
  Piletina: '18-488',
  'Pileće belo meso bez kože': '18-290',
  'Pileći batak bez kože': '18-289',
  'Pileći batak sa kožom': '18-293',
  'Svinjska plećka': '18-602',
  'Goveđa salama': '19-517',
  'Svinjski file': '18-510',
  'Svinjski kare': '18-536',
  'Svinjska krmenadla bez kosti': '18-536',
  Šunka: '19-021',
  'Kuvana šunka': '19-021',
  'Teleća šnicla': '18-486',
  'Zimska kobasica': '19-517',
  Bakalar: '16-372',
  Dagnje: '16-497',
  Haringa: '16-175',
  Ostriga: '16-260',
  Lignje: '16-263',
  Losos: '16-356',
  Pastrmka: '16-395',
  Račići: '16-387',
  'Sardine u ulju': '16-439',
  Skuša: '16-393',
  Škampi: '16-387',
  'Tunjevina u ulju': '16-417',
  'Polumasni meki sir': '12-550',
  'Masni tvrdi sir': '12-346',
  'Mleko (0,9% masti)': '12-307',
  'Mleko (3,2% masti)': '12-596',
  'Mleko (2,8% masti)': '12-596',
  'Mleko (1,5% masti)': '12-313',
  'Punomasno mleko (3,5% masti)': '12-596',
  'Običan jogurt': '12-379',
  'Jogurt (3,5% masti)': '12-379',
  'Skyr (posni sir)': '12-555',
  'Tvrdi sir (45% masti)': '12-346',
  'Svež kravlji sir': '12-539',
  Ementaler: '12-493',
  'Gauda sir': '12-358',
  Parmezan: '12-526',
  Mocarela: '12-360',
  'Sir od obranog mleka': '12-550',
  'Celo jaje (M)': '12-937',
  Žumance: '12-939',
  Belance: '12-938',
  'Beli hleb (sečeni)': '11-980',
  'Crni hleb': '11-981',
  'Kukuruzne pahuljice': '11-745',
  Kroasan: '11-988',
  'Hleb sa celim zrnima': '11-981',
  'Tost hleb': '11-980',
  Musli: '11-780',
  'Pšenično pecivo': '11-985',
  'Lepinja (pogača)': '11-974',
  'Pšenično brašno': '11-886',
  'Beli pirinač (pre kuvanja)': '11-861',
  'Kuvane špagete bez jaja': '11-722',
  'Testenina (pre kuvanja)': '11-716',
  'Kuvana testenina': '11-1129',
  'Ovsene pahuljice': '11-788',
  Artičoke: '13-153',
  Brokoli: '13-502',
  Cvekla: '13-164',
  Karfiol: '13-512',
  Celer: '13-636',
  Grašak: '13-438',
  Kelj: '13-234',
  Krastavac: '13-523',
  'Kiseli krastavci': '13-246',
  Keleraba: '13-261',
  Kukuruz: '13-623',
  'Kiseli kupus': '13-336',
  'Slatki kupus': '13-509',
  Sočivo: '13-089',
  'Crni luk': '13-499',
  Boranija: '13-514',
  Masline: '14-340',
  Šargarepa: '13-496',
  Patlidžan: '13-161',
  Peršun: '13-844',
  Praziluk: '13-624',
  Prokelj: '13-177',
  Paradajz: '13-517',
  Rotkvice: '13-656',
  Šampinjoni: '13-505',
  Špargle: '13-157',
  Spanać: '13-572',
  Tikvice: '13-627',
  Vlasac: '13-887',
  'Zelena salata': '13-520',
  'Kuvani krompir': '13-490',
  'Krompir pire': '13-553',
  'Kroketi prženi u ulju': '13-038',
  Pomfrit: '13-485',
  Ananas: '14-376',
  Avokado: '14-386',
  Banana: '14-318',
  Borovnica: '14-325',
  Breskva: '14-299',
  Dinja: '14-354',
  Grožđe: '14-350',
  Grejp: '14-384',
  Jabuka: '14-319',
  Jagode: '14-324',
  Kikiriki: '14-878',
  Kivi: '14-371',
  Kupine: '14-388',
  Kruška: '14-361',
  Lubenica: '14-296',
  Maline: '14-375',
  Kajsija: '14-025',
  Pomorandža: '14-327',
  Nektarina: '14-380',
  Orasi: '14-879',
  'Crvena ribizla': '14-249',
  'Crna ribizla': '14-053',
  Šljiva: '14-372',
  Trešnje: '14-382',
  Majonez: '17-654',
  'Laki majonez': '17-679',
  'Maslac (83% masti)': '17-661',
  'Svinjska mast': '17-010',
  'Tartar sos': '17-722',
  'Maslinovo ulje': '17-038',
  'Ulje uljane repice': '17-041',
  'Suncokretovo ulje': '17-045',
  Kečap: '17-709',
  'Puter od kikirikija': '14-892',
  'Crna čokolada': '17-491',
  'Maslac (86,5% masti)': '17-661',
  Čips: '17-671',
  'Moja Kravica sveže mleko 2,8%': '12-596',
  'Moja Kravica mleko 1,5%': '12-314',
  'Moja Kravica mleko 0,5%': '12-554',
  'Moja Kravica jogurt 2,8%': '12-379',
  'Zapis Tare punomasno mleko 3,5%': '12-596',
  'dmBio Natur napitak od soje': '12-524',
  Med: '17-050',
  'Maxi pileće belo meso, sveže': '18-290',
  'Svinjska krmenadla, sveža': '18-536',
  'Junetina, svež but': '18-043',
  'Tunjevina u salamuri': '16-416',
  'Grekos grčki jogurt 9%': '12-555',
  'Premia grčki jogurt': '12-555',
  'Maxi trapist sir 45%': '12-355',
  Somun: '11-974',
  'Obična bela kifla': '11-985',
  'Bela štap kifla': '11-985',
  'Tonus integralni hleb': '11-981',
  'Integralni pirinač (kuvan)': '11-869',
  'Sirov krompir': '13-489',
  'Pomfrit iz roštiljnice': '13-485',
  'Munchmallow Classic': '11-811',
  '’z bregov Protein skyr natur': '12-555',
  'Musaka sa malo masnoće': '19-609',
  'Točionica Novi Sad, burger': '19-556',
  'Veliki giros': '19-526',
  'Pileće belo meso (pečeno)': '18-344',
  'Pileće belo meso (grilovano)': '18-323',
  'Beli pirinač (kuvan)': '11-862',
  'Celo jaje (kuvano)': '12-940',
};
const columns = [
  {
    Q: 'Šećeri',
    Z: 'Vlakna',
    AB: 'Zasićene masti',
    AJ: 'Mononezasićene masti',
    AN: 'Polinezasićene masti',
    AT: 'Trans masti',
    AU: 'Holesterol',
  },
  {
    H: 'Natrijum',
    I: 'Kalijum',
    J: 'Kalcijum',
    K: 'Magnezijum',
    L: 'Fosfor',
    M: 'Gvožđe',
    N: 'Bakar',
    O: 'Cink',
    P: 'Hlorid',
    Q: 'Mangan',
    R: 'Selen',
    S: 'Jod',
  },
  {
    K: 'Vitamin D',
    L: 'Vitamin E',
    M: 'Vitamin K1',
    N: 'Vitamin B1',
    O: 'Vitamin B2',
    P: 'Vitamin B3',
    S: 'Vitamin B6',
    T: 'Vitamin B12',
    V: 'Vitamin B5',
    W: 'Vitamin B7',
    X: 'Vitamin C',
  },
];
// Do not convert RE to RAE, food folate to DFE or traces / not analysed to zero.
const index = tables.map((table) => new Map(table.slice(3).map((r) => [r.A, r])));
const output = {};
for (const [title, code] of Object.entries(codes)) {
  const entry = index[0].get(code);
  const values = {};
  for (const [i, map] of columns.entries()) {
    const row = index[i].get(code);
    if (!row || row.B !== entry.B) throw Error('Missing reference ' + code);
    for (const [col, label] of Object.entries(map)) {
      const raw = row[col];
      if (raw && /^\d+(\.\d+)?$/.test(raw)) values[label] = Number(raw);
    }
  }
  output[title] = { code, description: entry.B, values };
}
const result = Object.entries(output).map(([k, v]) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v));
writeFileSync('src/catalog/cofid.json', '{\n' + result.join(',\n') + '\n}\n');
console.log(result.length, 'CoFID 2021 matches');
