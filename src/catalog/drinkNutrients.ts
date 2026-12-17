// Quantities refer to the indicated volume, which may be a bottle or a litre.
// Only unambiguous label amounts are included. Salt is grams, sodium is mg.
import type { NutrientName } from '../domain/nutrientNames';
export type DrinkLabel = {
  ml: number;
  values: Partial<Record<NutrientName, number>>;
  salt?: number;
  url: string;
  extraUrl?: string;
};
export const drinkLabels: Readonly<Record<string, DrinkLabel>> = {
  'Rosa negazirana voda': {
    url: 'https://www.coca-cola.com/rs/sr/brands/rosa-vlasina',
    ml: 1000,
    values: {
      Kalcijum: 9.6,
      Magnezijum: 0.82,
      Natrijum: 2.7,
    },
  },
  'Aqua Viva negazirana voda': {
    url: 'https://www.aquaviva.rs/aqua-viva-25l/',
    ml: 1000,
    values: {
      Kalcijum: 83,
      Magnezijum: 19,
      Natrijum: 9.9,
      Kalijum: 1.6,
      Hlorid: 11.5,
      Fluorid: 0.18,
    },
  },
  'Prolom voda': {
    url: 'https://www.prolomvoda.com/jedinstveni-sastav',
    ml: 1000,
    values: {
      Natrijum: 48.3,
      Hlorid: 2,
      Fluorid: 0.12,
    },
  },
  'VodaVoda negazirana voda': {
    url: 'https://elakolije.rs/0089137/proizvod/voda-negazirana-vodavoda-1%2C5l',
    ml: 1000,
    values: {
      Kalcijum: 75.2,
      Magnezijum: 14.5,
      Kalijum: 1.25,
      Natrijum: 10,
      Hlorid: 2.3,
    },
  },
  'Knjaz Miloš gazirana voda': {
    url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Mineralna-voda/Gazirana-voda/Mineralna-voda-gazirana-Knjaz-Milos-0-5l/p/7175675',
    ml: 100,
    values: {
      Kalcijum: 11,
      Hlorid: 1.1,
      Fluorid: 0.13,
      Magnezijum: 5.4,
      Kalijum: 2.02,
      Natrijum: 25.5,
    },
  },
  'Mg Mivela gazirana voda': {
    url: 'https://www.konzum.hr/web/products/mivela-min-voda-gaz-1-l-pet',
    ml: 1000,
    values: {
      Magnezijum: 343,
      Natrijum: 117.84,
      Kalcijum: 21.96,
      Kalijum: 8.56,
      Hlorid: 13.2,
    },
  },
  'Aqua Viva Sport HydroActive breskva': {
    url: 'https://www.aquaviva.rs/get-on/',
    ml: 100,
    values: {
      'Vitamin B3': 2.4,
      'Vitamin B5': 0.9,
      'Vitamin B6': 0.21,
      'Vitamin B12': 0.38,
      'Vitamin B7': 7.5,
    },
    salt: 0.01,
  },
  'Aqua Viva Sport Refresh pomorandža i marakuja': {
    url: 'https://www.aquaviva.rs/get-on/',
    ml: 100,
    values: {
      'Vitamin B3': 1.2,
      'Vitamin B5': 0.45,
      'Vitamin B6': 0.11,
      'Vitamin B12': 0.19,
      Natrijum: 46,
    },
  },
  'Aqua Viva Sport Reboot kivi i jagoda': {
    url: 'https://www.aquaviva.rs/get-on/',
    ml: 100,
    values: {
      'Vitamin B3': 1.2,
      'Vitamin B5': 0.45,
      'Vitamin B6': 0.11,
      'Vitamin B12': 0.19,
      Natrijum: 46,
    },
  },
  'Aqua Viva Sport BCAA Zero Sugar nar i borovnica': {
    url: 'https://www.aquaviva.rs/get-on/',
    ml: 100,
    values: {},
    salt: 0.01,
  },
  'Powerade Mountain Blast': {
    url: 'https://www.coca-cola.com/rs/sr/brands/powerade',
    ml: 250,
    values: {},
    salt: 0.33,
  },
  'Powerade Mountain Blast Zero': {
    url: 'https://www.coca-cola.com/rs/sr/brands/powerade',
    ml: 250,
    values: {},
    salt: 0.33,
  },
  'Powerade Lemon limun': {
    url: 'https://www.coca-cola.com/rs/sr/brands/powerade',
    ml: 250,
    values: {},
    salt: 0.33,
  },
  'Powerade Active Water breskva i jabuka': {
    url: 'https://www.coca-cola.com/rs/sr/brands/powerade',
    ml: 250,
    values: {},
    salt: 0.15,
  },
  'Powerade Active Water limun i limeta': {
    url: 'https://www.coca-cola.com/rs/sr/brands/powerade',
    ml: 250,
    values: {},
    salt: 0.06,
  },
  'Coca-Cola Zero Sugar': {
    url: 'https://www.coca-cola.com/rs/sr/brands/coca-cola',
    ml: 250,
    values: {},
    salt: 0.05,
  },
  'Coca-Cola Zero Zero bez kofeina': {
    url: 'https://www.coca-cola.com/rs/sr/brands/coca-cola',
    ml: 250,
    values: {},
    salt: 0.05,
  },
  'Fanta Shokata': {
    url: 'https://www.coca-cola.com/rs/sr/brands/fanta',
    ml: 250,
    values: {},
    salt: 0.08,
  },
  'Fanta grožđe': {
    url: 'https://www.coca-cola.com/rs/sr/brands/fanta',
    ml: 250,
    values: {},
    salt: 0.05,
  },
  'Schweppes Purple': {
    url: 'https://www.coca-cola.com/rs/sr/brands/schweppes',
    ml: 250,
    values: {},
    salt: 0.03,
  },
  'FUZETEA ledeni čaj jagoda i dinja': {
    url: 'https://www.coca-cola.com/rs/sr/brands/fuze-tea',
    ml: 250,
    values: {},
    salt: 0.05,
  },
  'FUZETEA ledeni čaj breskva i ruža': {
    url: 'https://www.coca-cola.com/rs/sr/brands/fuze-tea',
    ml: 250,
    values: {},
    salt: 0.08,
  },
  'FUZETEA ledeni čaj limun i limunska trava': {
    url: 'https://www.coca-cola.com/rs/sr/brands/fuze-tea',
    ml: 250,
    values: {},
    salt: 0.06,
  },
  'FUZETEA ledeni čaj šumsko voće': {
    url: 'https://www.coca-cola.com/rs/sr/brands/fuze-tea',
    ml: 250,
    values: {},
    salt: 0.13,
  },
  'Schweppes Tangerine': {
    url: 'https://www.coca-cola.com/rs/sr/brands/schweppes',
    ml: 330,
    values: {},
    salt: 0.03,
  },
  'Monster Energy Original': {
    url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Energetski-napici/Energetski-napitak-Monster-Energy-500ml/p/7209483',
    ml: 100,
    values: {
      'Vitamin B2': 0.7,
      'Vitamin B12': 2.5,
      'Vitamin B6': 0.8,
    },
    salt: 0.2,
  },
  'Monster Energy Ultra White (Zero Sugar)': {
    url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Energetski-napici/Energetski-napitak-Monster-white-0-5l/p/7566398',
    ml: 100,
    values: {},
    salt: 0.14,
  },
  'Monster Energy Full Throttle Zero Sugar': {
    url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Mineralna-voda/Negazirana-voda/Ener-nap-Monster-Full-throttle-0-5l/p/7733317',
    ml: 100,
    values: {
      'Vitamin B6': 0.8,
    },
    salt: 0.16,
  },
  'Guarana Original': {
    url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Energetski-napici/Guarana-0-5l/p/7220078',
    ml: 100,
    values: {
      'Vitamin B3': 2.4,
      'Vitamin B5': 0.9,
      'Vitamin B6': 0.21,
      'Vitamin B12': 0.38,
      'Vitamin C': 12,
    },
  },
  'Guarana Joker': {
    url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Energetski-napici/Energetski-napitak-Guarana-Joker-0-25l/p/7597765',
    ml: 100,
    values: {},
    salt: 0.18,
  },
  'Guarana Joker breskva': {
    url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Energetski-napici/Energ-nap-Guarana-Joker-breskva-0-5l/p/7756530',
    ml: 100,
    values: {
      'Vitamin B3': 2.4,
      'Vitamin B6': 0.21,
    },
    salt: 0.22,
  },
  'Guarana Azijana': {
    url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Energetski-napici/Energetski-napitak-Guarana-Azijana-0-25l/p/7726631',
    ml: 100,
    values: {
      'Vitamin B3': 2.4,
    },
    salt: 0.17,
  },
  'Red Bull Energy Drink Original': {
    url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Energetski-napici/Energetski-napitak-Red-Bull-0-25l-CAN/p/7176353',
    ml: 100,
    values: {
      'Vitamin B3': 8,
      'Vitamin B5': 2,
      'Vitamin B6': 2,
      'Vitamin B12': 2,
    },
    salt: 0.1,
    extraUrl: 'https://www.konzum.hr/web/products/red-bull-355-ml',
  },
  'Imlek Impact Protein šejk vanila 500 ml': {
    url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Proteinski-napici-i-milkshejkovi/Protein-sejk-vanila-Imlek-0-5l-PET/p/7705059',
    ml: 100,
    values: {},
    salt: 0.125,
  },
  'Imlek Impact Protein šejk vanila 300 ml': {
    url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Proteinski-napici-i-milkshejkovi/Protein-sejk-vanila-Imlek-0-3l-PET/p/7586345',
    ml: 100,
    values: {},
    salt: 0.125,
  },
  'Imlek Impact Protein šejk čokolada 500 ml': {
    url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Proteinski-napici-i-milkshejkovi/Protein-sejk-coko-Imlek-0-5l-PET/p/7673691',
    ml: 100,
    values: {},
    salt: 0.125,
  },
  '’z bregov Protein šejk bela čokolada i malina 500 ml': {
    url: 'https://www.vindija.hr/hr/proizvodi/proteinski-proizvodi/z-bregov-protein/mlijecni-napitak/',
    ml: 100,
    values: {},
    salt: 0.24,
  },
  '’z bregov Protein šejk pistać 500 ml': {
    url: 'https://www.vindija.hr/hr/proizvodi/proteinski-proizvodi/z-bregov-protein/mlijecni-napitak/pistacija',
    ml: 100,
    values: {},
    salt: 0.25,
  },
  '’z bregov Protein šejk vanila 500 ml': {
    url: 'https://www.vindija.hr/hr/proizvodi/proteinski-proizvodi/z-bregov-protein/mlijecni-napitak/vanilija',
    ml: 100,
    values: {},
    salt: 0.21,
  },
  '’z bregov Protein šejk jagoda 500 ml': {
    url: 'https://www.vindija.hr/hr/proizvodi/proteinski-proizvodi/z-bregov-protein/mlijecni-napitak/jagoda',
    ml: 100,
    values: {},
    salt: 0.21,
  },
  '’z bregov Protein šejk čokolada i banana 500 ml': {
    url: 'https://www.vindija.hr/hr/proizvodi/proteinski-proizvodi/z-bregov-protein/mlijecni-napitak/cokolada-banana',
    ml: 100,
    values: {},
    salt: 0.22,
  },
};
