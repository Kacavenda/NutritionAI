// Values refer to the explicit mass or volume of each label. A different
// market, similar product or uncertain formulation is marked as an estimate.
// Absent keys mean unknown, including trace amounts reported only as "<".
import type { NutrientValues } from '../domain/supplements';
type Label = {
  basis: number;
  unit: 'g' | 'ml';
  url: string;
  estimated?: boolean;
  source?: string;
  values: NutrientValues;
};
export const labelFacts: Readonly<Record<string, readonly Label[]>> = {
  'Nectar Family nektar breskva': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 2.8,
        Vlakna: 0.39,
        So: 0.018,
      },
      url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Sokovi-i-osvezhavajucja-bezalkoholna-picja/Vocjni-sokovi-nektari-i-negazirana-picja/Nektari/Nektar-breskva-Nectar-Family-1-5l-TP/p/7180698',
    },
  ],
  'Nectar Family nektar jabuka': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 4.4,
        So: 0.005,
      },
      url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Sokovi-i-osvezhavajucja-bezalkoholna-picja/Vocjni-sokovi-nektari-i-negazirana-picja/Nektari/Nektar-jabuka-Family-Nectar-1l/p/7176979',
    },
  ],
  'Moja Kravica jogurt 2,8%': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 1.9,
        Šećeri: 4.2,
        So: 0.14,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Kiselo-mlechni-proizvodi/Jogurt/Jogurt-Moja-Kravica-XXL-1-75kg/p/7723591',
    },
  ],
  'Imlek Impact Protein šejk pistać 300 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.02,
        Šećeri: 2.3,
        So: 0.192,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Proteinski-napici-i-milkshejkovi/Protein-sejk-pistaci-Imlek-300ml-PET/p/7661188',
    },
  ],
  'Imlek Impact Protein šejk bela čokolada i malina 300 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.02,
        Šećeri: 1.7,
        So: 0.13,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Proteinski-napici-i-milkshejkovi/Protein-sejk-bel-cok-malina-Imlek-300ml/p/7779961',
    },
  ],
  '’z bregov Protein šejk keks 300 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.3,
        Šećeri: 4.8,
        So: 0.2,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Proteinski-napici-i-milkshejkovi/Protein-cookie-UHT-Zbregov-300ml/p/7813600',
    },
  ],
  '’z bregov Protein šejk čokolada 300 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.3,
        Šećeri: 4.6,
        So: 0.21,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Proteinski-napici-i-milkshejkovi/Protein-cokolada-UHT-Zbregov-300ml/p/7839435',
    },
  ],
  '’z bregov Protein šejk vanila 300 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.1,
        Šećeri: 4.8,
        So: 0.21,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Proteinski-napici-i-milkshejkovi/Protein-vanila-UHT-Zbregov-300ml/p/7813588',
    },
  ],
  'BOOM BOX Protein sojin napitak kakao': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.4,
        Šećeri: 0.6,
        So: 0.12,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Biljna-mleka/Soja-protein-napitak-kakao-Boom-Box-0-5l/p/7842868',
    },
  ],
  'BOOM BOX Barista ovseni napitak': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.3,
        Šećeri: 5.2,
        So: 0.1,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Biljna-mleka/Ovseni-napitak-bio-barista-Boom-box-1l/p/7716208',
    },
  ],
  'GUD prženi slani kikiriki': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 7.5,
        Šećeri: 4.4,
        Vlakna: 7.6,
        So: 2,
      },
      url: 'https://www.maxi.rs/Slatki-i-slani-konditori/Slani-konditori/Apetisani/Kikiriki/Kikiriki-przen-slani-Gud-80g/p/7487120',
    },
  ],
  'Dijamant burger sos': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 3.9,
        Šećeri: 5.4,
        So: 1.8,
      },
      url: 'https://www.maxi.rs/Pakovana-hrana-i-osnovne-namirnice/Sosevi-kechap-i-majonez/Sosevi-i-salatni-prelivi/Burger-preliv-Dijamant-270g/p/7746747',
    },
  ],
  'Poli Classic pileća salama': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 5.8,
        Šećeri: 0.5,
        So: 2.2,
      },
      url: 'https://www.perutnina.rs/int/en/our-products/poli/',
    },
  ],
  'Yuhor stišnjena šunka': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 1.5,
        Šećeri: 0.5,
        So: 1.8,
      },
      url: 'https://yuhor.rs/product/stisnjena-sunka-u-crevu/',
    },
  ],
  'Maxi trapist sir 45%': [
    {
      basis: 100,
      unit: 'g',
      values: {
        Šećeri: 1.6,
        So: 2,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Sir/Sir-Trapist-Maxi-slajs-45-150g/p/7742470',
    },
  ],
  'Štark Bananica, čokoladica': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 4.4,
        Šećeri: 48,
        So: 0.25,
      },
      url: 'https://starkshop.rs/bananica-125g-1.html',
    },
  ],
  'Munchmallow Classic': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 10,
        Šećeri: 42,
        Vlakna: 3.5,
        So: 0.27,
      },
      url: 'https://www.maxi.rs/Slatki-i-slani-konditori/Keks/Biskvit/Munchmallow-105g/p/7175661',
    },
  ],
  'Imlek Protein puding slana karamela': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 1,
        Šećeri: 4.5,
        So: 0.48,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Deserti/Protein-puding-sl-karamela-Imlek-200g/p/7665907',
    },
  ],
  '’z bregov Protein puding kokos': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 0.28,
        Šećeri: 4.9,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Deserti/Puding-protein-kokos-Zbregov-180g/p/7576459',
    },
  ],
  'Proteini.si proteinska pločica kokos i mlečna čokolada': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 10.1,
        Šećeri: 29,
        Vlakna: 4,
        So: 0.4,
      },
      url: 'https://www.maxi.rs/Zdravija-hrana/Proteinski-program/Protein-bar-kokos-55g-Proteini-si/p/7539948',
    },
  ],
  'Applied Nutrition proteinski čips Original': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 0.9,
        Šećeri: 1.5,
        So: 1.3,
      },
      url: 'https://dobrobit.rs/collections/zdrava-hrana/products/applied-nutrition-protein-chips-proteinski-cips-15-g-proteina-50-g',
    },
  ],
  'dmBio Natur napitak od soje': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.5,
        Šećeri: 0.7,
        Vlakna: 0.2,
        So: 0.03,
      },
      url: 'https://www.dm.rs/p/d/1502910/dmbio-natur-napitak-od-soje',
    },
  ],
  'dmBio Natur napitak od pirinča': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.1,
        Šećeri: 6.7,
        Vlakna: 0.1,
        So: 0.08,
      },
      url: 'https://www.dm.rs/p/d/1502968/dmbio-natur-napitak-od-pirinca',
    },
  ],
  'dmBio Natur napitak od kokosa': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 1.4,
        Šećeri: 1,
        Vlakna: 1.3,
        So: 0.12,
      },
      url: 'https://www.dm.rs/p/d/1691036/dmbio-natur-napitak-na-bazi-kokosa',
    },
  ],
  'dmBio Barista ovas i soja': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.2,
        Šećeri: 7.2,
        Vlakna: 0.3,
        So: 0.12,
      },
      url: 'https://www.dm.rs/p/d/1545323/dmbio-barista-napitak-na-bazi-fermentisanog-ovsa-i-soje',
    },
  ],
  'dmBio napitak od ovsa i vanile': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.2,
        Šećeri: 5.2,
        Vlakna: 0.5,
        So: 0.13,
      },
      url: 'https://www.dm.rs/p/d/1555133/dmbio-napitak-od-ovsa-i-vanile',
    },
  ],
  'dmBio ovseni napitak Barista': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.3,
        Šećeri: 3.5,
        Vlakna: 0.3,
        So: 0.08,
      },
      url: 'https://www.dm.rs/p/d/1697279/dmbio-ovseni-napitak-barista',
    },
  ],
  'dmBio napitak od indijskog oraha': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.6,
        So: 0.1,
      },
      url: 'https://www.dm.rs/p/d/1626807/dmbio-napitak-od-indijskog-oraha',
    },
  ],
  'dmBio napitak od ovsa i pistaća': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.3,
        Šećeri: 2.2,
        Vlakna: 0.6,
        So: 0.12,
      },
      url: 'https://www.dm.rs/p/d/3132994/dmbio-napitak-na-bazi-fermentisanog-ovsa-i-pistaca',
    },
  ],
  'Alpro Bio badem bez šećera': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.2,
        Šećeri: 0,
        Vlakna: 0.3,
        So: 0.09,
      },
      url: 'https://www.dm.rs/p/d/3037407/alpro-bio-no-sugars-almond-organski-napitak-od-badema',
    },
  ],
  'Riso Scotti Almond Soul napitak od badema': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.22,
        Šećeri: 0.22,
        Vlakna: 0.5,
        So: 0.1,
      },
      url: 'https://www.dm.rs/p/d/2194579/riso-scotti-almond-soul-bio-napitak-od-badema',
    },
  ],
  'Riso Scotti Rice Coconut Bio pirinač i kokos': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.2,
        Šećeri: 8.5,
        Vlakna: 0.3,
        So: 0.1,
      },
      url: 'https://www.dm.rs/p/d/2681866/riso-scotti-rice-coconut-bio-napitak-kokos',
    },
  ],
  'Smolasti sir': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Vitamin A': 10,
        'Vitamin B1': 0.03,
        'Vitamin B2': 0.35,
        'Vitamin B6': 0.03,
        'Vitamin C': 0,
        'Vitamin E': 0,
        Kalcijum: 125,
        Gvožđe: 0.3,
        Kalijum: 100,
        Magnezijum: 15,
        Natrijum: 1520,
      },
      url: 'https://filiale.kaufland.de/ernaehrung/lebensmittellexikon/harzer.html',
      estimated: true,
    },
  ],
  Njoke: [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 0.15,
        Šećeri: 2.5,
        Vlakna: 1.7,
        So: 0.87,
      },
      url: 'https://www.marex-gel.hr/njoki/',
      estimated: true,
    },
  ],
  'Valjušci od krompira': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 0.15,
        Šećeri: 2.5,
        Vlakna: 1.7,
        So: 0.87,
      },
      url: 'https://www.marex-gel.hr/njoki/',
      estimated: true,
    },
  ],
  'Ulje od semenki bundeve': [
    {
      basis: 100,
      unit: 'g',
      // Table S2 reports alpha-tocopherol separately from total tocopherols.
      values: { 'Vitamin E': 5.2 },
      url: 'https://files.serbiosoc.org.rs/legacy/Radic%20et%20al_6170_Supplementary%20Material.pdf#page=2',
      source: 'Analiza hladno ceđenog ulja · tabela S2',
      estimated: true,
    },
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 18,
        'Mononezasićene masti': 32,
        'Polinezasićene masti': 50,
        Šećeri: 0,
      },
      url: 'https://gea.si/hr/proizvod/gea-bucino-ulje/',
      estimated: true,
    },
  ],
  'Aqua Viva Sport HydroActive breskva': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 2.7,
      },
      url: 'https://www.aquaviva.rs/get-on/',
    },
  ],
  'Aqua Viva Sport Restart limun i grejpfrut': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 3.1,
      },
      url: 'https://www.aquaviva.rs/get-on/',
    },
    {
      basis: 1000,
      unit: 'ml',
      values: {
        Natrijum: 347,
        Kalijum: 245,
        Magnezijum: 81,
        Kalcijum: 49,
        Hlorid: 303,
      },
      url: 'https://elakolije.rs/0080846/proizvod/voda-negazirana-aqua-viva-restart-lim-grejp-0%2C75l',
      estimated: true,
    },
  ],
  'Aqua Viva Sport Refresh pomorandža i marakuja': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 3.4,
      },
      url: 'https://www.aquaviva.rs/get-on/',
    },
  ],
  'Aqua Viva Sport Reboot kivi i jagoda': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 3.4,
      },
      url: 'https://www.aquaviva.rs/get-on/',
    },
  ],
  'Aqua Viva Sport BCAA Zero Sugar nar i borovnica': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 0,
      },
      url: 'https://www.aquaviva.rs/get-on/',
    },
  ],
  'Powerade Mountain Blast': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 10,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/powerade',
    },
  ],
  'Powerade Mountain Blast Zero': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 0,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/powerade',
    },
  ],
  'Powerade Lemon limun': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 9.8,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/powerade',
    },
  ],
  'Powerade Active Water breskva i jabuka': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 0,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/powerade',
    },
  ],
  'Powerade Active Water limun i limeta': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 0,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/powerade',
    },
  ],
  'Powerade Mango': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 4.1,
        So: 0.13,
      },
      url: 'https://drimdrink.rs/product/powerade-mango-0-5l/',
      estimated: true,
    },
  ],
  'Monster Energy Original': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 11,
      },
      url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Energetski-napici/Energetski-napitak-Monster-Energy-500ml/p/7209483',
    },
    {
      basis: 100,
      unit: 'ml',
      values: {
        Kofein: 32,
      },
      url: 'https://www.konzum.hr/web/products/monster-energy-0-5-l',
      estimated: true,
    },
  ],
  'Monster Energy Zero Sugar Original': [
    {
      basis: 100,
      unit: 'ml',
      estimated: true,
      values: { 'Vitamin B2': 0.7, 'Vitamin B3': 8.5, 'Vitamin B6': 0.8, 'Vitamin B12': 2.5 },
      url: 'https://hr.coca-colahellenic.com/en/our-24-7-portfolio/brands-a-z/monster-energy/monster-energy-zero-sugar',
    },
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 0,
        So: 0.2,
        Kofein: 32,
      },
      url: 'https://www.konzum.hr/web/products/monster-napitak-green-zero-0-5l',
      estimated: true,
    },
  ],
  'Monster Energy Ultra White (Zero Sugar)': [
    {
      basis: 100,
      unit: 'ml',
      estimated: true,
      values: { 'Vitamin B5': 4.2, 'Vitamin B3': 8.5, 'Vitamin B6': 0.8, 'Vitamin B12': 2.5 },
      url: 'https://hr.coca-colahellenic.com/en/our-24-7-portfolio/brands-a-z/monster-energy/monster-ultra-white',
    },
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 0,
        Kofein: 30,
      },
      url: 'https://www.konzum.hr/web/products/monster-energy-ultra-napitak-0-5-l',
      estimated: true,
    },
  ],
  'Monster Energy Ultra Strawberry Dreams': [
    {
      basis: 100,
      unit: 'ml',
      estimated: true,
      values: { 'Vitamin B5': 4.2, 'Vitamin B3': 8.5, 'Vitamin B6': 0.8, 'Vitamin B12': 2.5 },
      url: 'https://www.tesco.com/shop/en-GB/products/317292208',
    },
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 0,
        So: 0.16,
        Kofein: 32,
      },
      url: 'https://www.konzum.hr/web/products/monster-napitak-ultra-strawb-0-5-litre',
      estimated: true,
    },
  ],
  'Monster Energy Full Throttle Zero Sugar': [
    {
      basis: 100,
      unit: 'ml',
      estimated: true,
      values: { 'Vitamin B2': 0.7, 'Vitamin B3': 8.5, 'Vitamin B6': 0.8, 'Vitamin B12': 2.5 },
      url: 'https://www.tesco.com/shop/en-GB/products/312210447',
    },
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 0,
        Kofein: 32,
      },
      url: 'https://www.konzum.hr/web/products/monster-napitak-throttle-zero-0-5-l',
      estimated: true,
    },
  ],
  'Monster Energy Juiced Mango Loco': [
    {
      basis: 100,
      unit: 'ml',
      estimated: true,
      values: { 'Vitamin B2': 0.7, 'Vitamin B3': 8.5, 'Vitamin B6': 0.8, 'Vitamin B12': 2.5 },
      url: 'https://hr.coca-colahellenic.com/hr/our-24-7-portfolio/brands-a-z/monster-energy/monster-mango-loco',
    },
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 11,
        So: 0.07,
        Kofein: 32,
      },
      url: 'https://www.konzum.hr/web/products/monster-napitak-mango-loco-0-5l',
      estimated: true,
    },
  ],
  'Monster Energy Juiced Rio Punch': [
    {
      basis: 100,
      unit: 'ml',
      estimated: true,
      values: { 'Vitamin B2': 0.7, 'Vitamin B3': 8.5, 'Vitamin B6': 0.8, 'Vitamin B12': 2.5 },
      url: 'https://hr.coca-colahellenic.com/hr/our-24-7-portfolio/brands-a-z/monster-energy/monster-juiced-rio-punch',
    },
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 7,
        So: 0.1,
        Kofein: 32,
      },
      url: 'https://www.konzum.hr/web/products/monster-napitak-rio-punch-0-5-litre',
      estimated: true,
    },
  ],
  'Monster Energy The Doctor': [
    {
      basis: 100,
      unit: 'ml',
      estimated: true,
      values: { 'Vitamin B2': 0.7, 'Vitamin B3': 8.5, 'Vitamin B6': 0.8, 'Vitamin B12': 2.5 },
      url: 'https://www.tesco.com/shop/en-GB/products/294085587',
    },
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 10,
        So: 0.02,
        Kofein: 32,
      },
      url: 'https://www.konzum.hr/web/products/monster-energy-the-doctor-500-ml',
      estimated: true,
    },
  ],
  'Monster Energy Ultra Watermelon': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 0,
        So: 0.1,
        Kofein: 32,
        'Vitamin B3': 8.5,
        'Vitamin B6': 0.8,
        'Vitamin B12': 2.5,
        'Vitamin B2': 0.7,
      },
      url: 'https://it.coca-colahellenic.com/content/dam/cch/it/documents/prodotti-e-promozioni/i-nostri-brand/informazioni-nutrizionali-monster-energy.pdf.downloadasset.pdf#page=3',
      estimated: true,
    },
  ],
  'Monster Energy Ultra Fiesta Mango': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 0,
        So: 0.2,
        Kofein: 30,
        'Vitamin B3': 8.5,
        'Vitamin B6': 0.8,
        'Vitamin B12': 2.5,
        'Vitamin B5': 4.2,
      },
      url: 'https://www.tesco.com/shop/en-GB/products/307342223',
      estimated: true,
    },
  ],
  'Monster Energy Juiced Viking Berry': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 7.6,
        So: 0.1,
        Kofein: 32,
        'Vitamin B3': 8.5,
        'Vitamin B6': 0.8,
        'Vitamin B12': 2.5,
        'Vitamin B2': 0.7,
      },
      url: 'https://www.ocado.com/products/monster-viking-berry/685537011',
      estimated: true,
    },
  ],
  'Monster Energy Juiced Pipeline Punch': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 8.5,
        So: 0.04,
        Kofein: 32,
        'Vitamin B3': 8.5,
        'Vitamin B6': 0.8,
        'Vitamin B12': 2.5,
        'Vitamin B2': 0.7,
      },
      url: 'https://www.tesco.com/shop/en-GB/products/303068047',
      estimated: true,
    },
  ],
  'Guarana Original': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 10.5,
      },
      url: 'https://www.guarana.rs/en/original',
    },
  ],
  'Guarana Joker': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 10.1,
        'Vitamin B3': 2.4,
        'Vitamin B6': 0.21,
        'Vitamin B12': 0.38,
      },
      url: 'https://guarana.rs/en/joker',
    },
  ],
  'Guarana Joker breskva': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 10,
        'Vitamin B5': 0.9,
      },
      url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Energetski-napici/Energ-nap-Guarana-Joker-breskva-0-5l/p/7756530',
    },
  ],
  'Guarana Joker mango': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 10,
        So: 0.17,
        'Vitamin B3': 2.4,
        'Vitamin B5': 0.9,
        'Vitamin B6': 0.21,
      },
      url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Energetski-napici/Energ-napitak-Guarana-Joker-mango-0-5l/p/7726632',
    },
  ],
  'Guarana Azijana': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 10.2,
        'Zasićene masti': 0,
        'Vitamin B6': 0.21,
        'Vitamin B12': 0.38,
        'Vitamin B7': 7.5,
      },
      url: 'https://www.guarana.rs/sr/azijana',
    },
  ],
  'Red Bull Energy Drink Original': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        Kofein: 80,
        Šećeri: 27,
      },
      url: 'https://www.redbull.com/rs-sr/energydrink/products/red-bull-energy-drink',
    },
  ],
  'Red Bull Sugarfree': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        Kofein: 80,
      },
      url: 'https://www.redbull.com/rs-sr/energydrink/products/red-bull-sugarfree',
    },
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 0,
        'Zasićene masti': 0,
        Vlakna: 0,
        So: 0.1,
        'Vitamin B3': 8,
        'Vitamin B5': 2,
        'Vitamin B6': 2,
        'Vitamin B12': 2,
      },
      url: 'https://www.konzum.hr/web/products/red-bull-sugarfree-250-ml',
      estimated: true,
    },
  ],
  'Coca-Cola Original Taste': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 27,
        So: 0,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/coca-cola',
    },
    {
      basis: 330,
      unit: 'ml',
      values: {
        Kofein: 32,
      },
      url: 'https://www.coca-cola.com/rs/sr/about-us/faq',
      estimated: true,
    },
  ],
  'Coca-Cola Zero Sugar': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 0,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/coca-cola',
    },
    {
      basis: 330,
      unit: 'ml',
      values: {
        Kofein: 32,
      },
      url: 'https://www.coca-cola.com/ph/en/about-us/faq/how-much-caffeine-does-coca-cola-contain',
      estimated: true,
    },
  ],
  'Coca-Cola Zero Zero bez kofeina': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 0,
        Kofein: 0,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/coca-cola',
    },
  ],
  'Fanta Orange pomorandža': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 27,
        So: 0,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/fanta',
    },
  ],
  'Fanta Zero Sugar pomorandža': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 1,
        So: 0,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/fanta',
    },
  ],
  'Fanta Tropical': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 33,
        So: 0,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/fanta',
    },
  ],
  'Fanta Shokata': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 18,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/fanta',
    },
  ],
  'Fanta grožđe': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 21,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/fanta',
    },
  ],
  'Heba Strong gazirana voda': [
    {
      basis: 1000,
      unit: 'ml',
      estimated: true,
      values: { Kalcijum: 63.4, Magnezijum: 13.4, Natrijum: 1100, Kalijum: 56.6, Fluorid: 1.45 },
      source: 'Heba Strong · sastav po litru',
      url: 'https://gomarket.rs/shop/product/heba-strong-gazirana-voda-pet-0-5l-x12-paket-16447',
    },
    {
      basis: 1000,
      unit: 'ml',
      estimated: true,
      values: { Hlorid: 60 },
      source: 'Heba Strong · sastav po litru',
      url: 'https://halocena.com/proizvod/voda-heba-gaz-1-5l',
    },
  ],
  'Sprite limun i limeta': [
    {
      basis: 330,
      unit: 'ml',
      values: { So: 0.13 },
      url: 'https://drimdrink.rs/product/sprite-limenka-033l/',
    },
    {
      basis: 330,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 31,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/sprite',
    },
  ],
  'Schweppes Bitter Lemon': [
    {
      basis: 330,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 44,
        So: 0,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/schweppes',
    },
  ],
  'Schweppes Bitter Lemon Zero': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 0.3,
        So: 0,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/schweppes',
    },
  ],
  'Schweppes Tonic Water': [
    {
      basis: 330,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 18,
        So: 0,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/schweppes',
    },
  ],
  'Schweppes Tangerine': [
    {
      basis: 330,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 23,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/schweppes',
    },
  ],
  'Schweppes Pink Grapefruit': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 14,
        So: 0,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/schweppes',
    },
  ],
  'Schweppes Purple': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 12,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/schweppes',
    },
  ],
  'FUZETEA ledeni čaj jagoda i dinja': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 11,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/fuze-tea',
    },
  ],
  'FUZETEA ledeni čaj breskva i ruža': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 20,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/fuze-tea',
    },
  ],
  'FUZETEA ledeni čaj limun i limunska trava': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 8.8,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/fuze-tea',
    },
  ],
  'FUZETEA ledeni čaj šumsko voće': [
    {
      basis: 250,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 11,
      },
      url: 'https://www.coca-cola.com/rs/sr/brands/fuze-tea',
    },
  ],
  'Nectar Family nektar pomorandža': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 4.8,
        Vlakna: 0.2,
        So: 0,
      },
      url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Sokovi-i-osvezhavajucja-bezalkoholna-picja/Vocjni-sokovi-nektari-i-negazirana-picja/Nektari/Nektar-pomorandza-Family-Nectar-1l-TP/p/7180697',
    },
  ],
  'Nectar Family nektar jagoda': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 3.2,
        So: 0.003,
      },
      url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Sokovi-i-osvezhavajucja-bezalkoholna-picja/Vocjni-sokovi-nektari-i-negazirana-picja/Nektari/Nektar-jagoda-Family-Nectar-1l/p/7175941',
    },
  ],
  'Nectar Life 100% breskva i jabuka': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0,
        Šećeri: 9.8,
        Vlakna: 0.6,
        So: 0.017,
      },
      url: 'https://www.maxi.rs/Picje-kafa-i-chaj/Sokovi-i-osvezhavajucja-bezalkoholna-picja/Vocjni-sokovi-nektari-i-negazirana-picja/Vocjni-sokovi/Sok-bresk-jab-100-Nectar-Life-1l-brik/p/7178210',
    },
  ],
  'Jana Ice Tea šumsko voće': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        So: 0.03,
      },
      url: 'https://elakolije.rs/1113171/proizvod/ledeni-caj-jana-sumsko-voce-0%2C5l',
      estimated: true,
    },
  ],
  'Moja Kravica sveže mleko 2,8%': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 1.8,
        Šećeri: 4.5,
        Vlakna: 0,
        So: 0.12,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Svezhe-mleko/Sveze-mleko-Moja-Kravica-XXL-1-75l/p/7723560',
    },
  ],
  'Moja Kravica mleko 1,5%': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 1,
        Šećeri: 4.5,
        So: 0.12,
      },
      url: 'https://elakolije.rs/0052110/proizvod/mleko-uht-moja-kravica-1.5-mm-1l-tb',
    },
  ],
  'Moja Kravica mleko 0,5%': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.3,
        Šećeri: 4.5,
        So: 0.12,
      },
      url: 'https://elakolije.rs/1322759/proizvod/mleko-uht-moja-kravica-0%2C5-mm--1l',
    },
  ],
  'Moja Kravica Protein mleko 0,5%': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        So: 0.18,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Dugotrajno-mleko/Protein-mleko-Moja-kravica-1L-TB-Edge/p/7749122',
    },
  ],
  'Moja Kravica Milkshake jagoda': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 1,
        Šećeri: 6.7,
        So: 0.1,
      },
      url: 'https://elakolije.rs/1012371/proizvod/milk-shake-moja-kravica-jagoda-235ml',
    },
  ],
  'Moja Kravica Milkshake keks': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 1,
        Šećeri: 7,
        So: 0.1,
      },
      url: 'https://elakolije.rs/0077161/proizvod/milk-shake-moja-kravica-keks-235ml',
    },
  ],
  'Imlek Impact Protein šejk vanila 300 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.02,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Proteinski-napici-i-milkshejkovi/Protein-sejk-vanila-Imlek-0-3l-PET/p/7586345',
    },
  ],
  'Imlek Impact Protein šejk čokolada 300 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.1,
        Šećeri: 3.1,
        So: 0.13,
      },
      url: 'https://elakolije.rs/1313707/proizvod/proteinski-napitak-cokolada-imlek-300ml',
    },
  ],
  'Imlek Impact Protein šejk kafa i keks 300 ml': [
    {
      basis: 300,
      unit: 'ml',
      values: {
        Kofein: 90,
      },
      url: 'https://www.imlek.rs/proizvodi/impact/',
    },
  ],
  'Imlek Impact Protein šejk vanila 500 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 3.7,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Proteinski-napici-i-milkshejkovi/Protein-sejk-vanila-Imlek-0-5l-PET/p/7705059',
    },
  ],
  'Imlek Impact Protein šejk čokolada 500 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        Šećeri: 3.7,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Mleko/Proteinski-napici-i-milkshejkovi/Protein-sejk-coko-Imlek-0-5l-PET/p/7673691',
    },
  ],
  '’z bregov Protein šejk kokos 300 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.2,
        Šećeri: 4.8,
        So: 0.21,
      },
      url: 'https://www.konzum.hr/web/products/z-bregov-napitak-protein-kokos-uht-0-3-l-vin',
      estimated: true,
    },
  ],
  'Corny Big žitna pločica, čokolada i banana': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 9.4,
        Šećeri: 35,
        Vlakna: 3.6,
        So: 0.4,
      },
      url: 'https://www.konzum.hr/web/products/corny-big-banana-mlijecna-cokolada-50-g',
      estimated: true,
    },
  ],
  'Milka čokolada sa celim lešnicima': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 16,
        Šećeri: 47,
        Vlakna: 3.5,
        So: 0.23,
      },
      url: 'https://www.konzum.hr/web/products/milka-cokolada-cijeli-ljesnjak-250-grama',
      estimated: true,
    },
  ],
  'Milka bela čokolada': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 17,
        Šećeri: 65,
        Vlakna: 0,
        So: 0.26,
      },
      url: 'https://www.konzum.hr/web/products/milka-cokolada-bijela-90-grama',
      estimated: true,
    },
  ],
  'Imlek Protein puding vanila': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 1,
        Šećeri: 4.1,
        So: 0.18,
      },
      url: 'https://elakolije.rs/1341108/proizvod/svezi-puding-protein-vanila-imlek-200g',
    },
  ],
  'Imlek Protein puding čokolada': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 1,
        Šećeri: 4.1,
        So: 0.18,
      },
      url: 'https://elakolije.rs/1341138/proizvod/svezi-puding-protein-cokolada-imlek--200g',
    },
  ],
  'Imlek Protein mus čokolada': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 1.4,
        Šećeri: 4.4,
        So: 0.17,
      },
      url: 'https://www.maxi.rs/Mlechni-proizvodi-i-jaja/Deserti/Protein-coko-mus-Imlek-200g/p/7779870',
    },
  ],
  '’z bregov Protein skyr natur': [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 0.1,
        Šećeri: 4,
        So: 0.13,
      },
      url: 'https://www.konzum.hr/web/products/z-bregov-protein-skyr-natur-jogurt-200-g',
      estimated: true,
    },
  ],
  '’z bregov Protein skyr vanila burbon': [
    {
      basis: 100,
      unit: 'g',
      values: {
        Šećeri: 7.6,
        So: 0.11,
      },
      url: 'https://www.konzum.hr/web/products/z-bregov-protein-skyr-jogurt-bourbon-vanilija-200-g',
      estimated: true,
    },
  ],
  Ajvar: [
    {
      basis: 100,
      unit: 'g',
      values: {
        'Zasićene masti': 1,
        Šećeri: 5.8,
      },
      url: 'https://keepitfit.rs/foods/domaci-ajvar-bakina-tajna',
      estimated: true,
    },
  ],
  'Isostar proteinska pločica lešnik': [
    {
      unit: 'g',
      basis: 100,
      values: {
        Šećeri: 38,
        'Zasićene masti': 5,
        Vlakna: 3.6,
        So: 0.505,
        'Vitamin B1': 1.2,
        'Vitamin B2': 1.3,
        'Vitamin C': 50,
        'Vitamin E': 8.3,
      },
      url: 'https://www.maxi.rs/Zdravija-hrana/Proteinski-program/Proteinska-plocica-Lesnik-Isostar-35g/p/7446922',
    },
    {
      basis: 100,
      unit: 'g',
      values: {
        Kalijum: 351,
        Kalcijum: 188,
        'Vitamin B3': 14,
        'Vitamin B6': 1.4,
      },
      url: 'https://www.biolovers.nl/en/products/isostar-bar-high-protein-hazelnut-35-gram',
      estimated: true,
    },
  ],
  '’z bregov Protein šejk bela čokolada i malina 500 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.3,
        Šećeri: 4.6,
      },
      url: 'https://www.vindija.hr/hr/proizvodi/proteinski-proizvodi/z-bregov-protein/mlijecni-napitak/bijela-cokolada-i-malina',
    },
  ],
  '’z bregov Protein šejk pistać 500 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.1,
        Šećeri: 4.6,
      },
      url: 'https://www.konzum.hr/web/products/proteinski-napitak-pistacio-0-5l',
      estimated: true,
    },
  ],
  '’z bregov Protein šejk vanila 500 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.1,
        Šećeri: 4.7,
      },
      url: 'https://www.vindija.hr/hr/proizvodi/proteinski-proizvodi/z-bregov-protein/mlijecni-napitak/vanilija',
    },
  ],
  '’z bregov Protein šejk jagoda 500 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.1,
        Šećeri: 4.6,
      },
      url: 'https://www.vindija.hr/hr/proizvodi/proteinski-proizvodi/z-bregov-protein/mlijecni-napitak/jagoda',
    },
  ],
  '’z bregov Protein šejk čokolada i banana 500 ml': [
    {
      basis: 100,
      unit: 'ml',
      values: {
        'Zasićene masti': 0.3,
        Šećeri: 4.6,
      },
      url: 'https://www.vindija.hr/hr/proizvodi/proteinski-proizvodi/z-bregov-protein/mlijecni-napitak/cokolada-banana',
    },
  ],
};
