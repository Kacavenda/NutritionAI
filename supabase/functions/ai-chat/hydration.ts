export function hydrationAnswer(totals: Record<string, number | null> | null) {
  if (!totals) return 'Za danas u dnevniku još nema potvrđenih unosa tečnosti.';
  const total = totals.all_fluid_ml;
  const water = totals.plain_water_ml;
  if (total == null || water == null || water < 0 || total < water || !Number.isFinite(total) || !Number.isFinite(water)) {
    throw new Error('database');
  }
  const ml = (value: number) => new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: 2 }).format(value) + ' ml';
  const recorded = 'Danas je u dnevniku zabeleženo ' + ml(total) + ' tečnosti.';
  if (total === 0) return recorded;
  if (total === water) return recorded + ' Sve je obična voda.';
  return recorded + ' Od toga je ' + ml(water) + ' obične vode, a ' + ml(total - water) + ' ostalih napitaka.';
}
