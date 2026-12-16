# NutritionAI — KT1

Mobilna aplikacija za praćenje ishrane, tečnosti i telesne mase na iPhone-u.
Početni ekran objedinjuje dnevni unos i sedmodnevni trend jutarnjih merenja.
Isti napitak doprinosi kalorijama i tečnostima po jednom.

## Pokretanje

Uz Node.js 24 i npm pokrenite sledeće komande u korenu projekta.

    npm ci
    npm start

Za pregled na iPhone-u otvorite QR kod u kompatibilnoj verziji aplikacije Expo Go.
Za pregled u pregledaču pokrenite npm run web. Nalog i API ključevi nisu potrebni.

## Obim prve kontrolne tačke

- React Native, Expo Router i TypeScript, sa pet kartica i prikazom tečnosti.
- Početni ekran sa izmišljenim primerima, izbor datuma i svetla i tamna tema.
- SQLite na telefonu i lokalno skladište pregledača za veb prikaz. U podešavanjima
  se može sačuvati testni unos, proveriti nakon ponovnog pokretanja i ukloniti.
- Kartice za ishranu, kilažu i AI opisuju planirane funkcije. Ovaj commit ne sadrži
  lični dnevnik, povezivanje sa AI servisom ni sinhronizaciju.

## Organizacija i provera

Navigacija je u app/, a ekrani i zajedničke komponente u src/screens/ i src/components/.
Pravila obračuna su u src/domain/, čuvanje podataka u src/storage/ i src/repositories/,
a teme i stanje aplikacije u src/theme/ i src/state/.

Za proveru pokrenite npm run typecheck, npm run lint i npm test.
