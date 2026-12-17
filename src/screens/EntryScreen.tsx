import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { Portion } from './diary/Food';
import { Link, open } from '../components/JournalUI';
import { foods, findFoods, amountFor, basisText, byPiece, catalogDraft, isWholeItem, sourceLabel } from '../catalog/foods';
import { router, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { BackLink, Button, Card, Notice, Label, PageHeading, Screen, styles } from '../components/ui';
import { Choice, Field, goBack, ModeNotice } from '../components/JournalControls';
import { buildEntry, draftFor, type EntryDraft, type JournalEntry } from '../domain/journal';
import { useApp } from '../state/AppProvider';
import { canonical } from '../sync/records';
import { number } from '../domain/summary';

export default function EntryScreen({
  beverage = false,
  manual = false,
}: {
  beverage?: boolean;
  manual?: boolean;
}) {
  const { food, id: routeId } = useLocalSearchParams<{ food?: string; id?: string }>();
  if (food !== undefined && !beverage && !manual) return <Portion />;
  return <EditEntry key={routeId} beverage={beverage} manual={manual} />;
}
function EditEntry({ beverage, manual }: { beverage: boolean; manual: boolean }) {
  const params = useLocalSearchParams<{
    id?: string;
    date?: string;
    kind?: string;
    water?: string;
    meal?: string;
    title?: string;
    food?: string;
    quantity?: string;
    origin?: string;
    returnTo?: string;
  }>();
  const { entries, mode, saveEntry, busy } = useApp();
  // Capture the revision when opening; concurrent edits cannot silently overwrite it.
  const [original] = useState(() => entries.find((row) => row.id === params.id && !row.deleted_at));
  const [id] = useState(() => original?.id ?? randomUUID());
  const preset = !original && params.food && /^\d+$/.test(params.food) ? foods[Number(params.food)] : undefined;
  const [selected, setSelected] = useState(preset);
  const [draft, setDraft] = useState<EntryDraft>(() => {
    const initial = draftFor(
      original,
      params.date,
      beverage || params.kind === 'beverage' ? 'beverage' : 'food',
    );
    if (!original) {
      initial.meal = params.meal ?? '';
      initial.title = params.title ?? '';
    }
    if (preset) {
      const q = params.quantity ?? (preset[5] === null && !byPiece(preset) ? '' : String(amountFor(preset)));
      return catalogDraft(preset, initial, q);
    }
    return !original && params.water
      ? { ...initial, kind: 'beverage', title: 'Voda', source: 'water', unit: 'ml', quantity: params.water }
      : initial;
  });
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [dirty, setDirty] = useState(false);
  const saving = useRef(false);
  const pending = useRef<{ entry: JournalEntry; operationId: string; deleted: boolean } | null>(null);
  const change = <K extends keyof EntryDraft>(key: K, value: EntryDraft[K]) => {
    setDirty(true);
    pending.current = null;
    setError('');
    setDraft((old) => {
      if (key === 'quantity' && selected && byPiece(selected)) return catalogDraft(selected, old, value);
      if (key === 'title' && !original && (selected || old.source === 'water'))
        return { ...old, title: value, energy: '', protein: '', carbs: '', fat: '', source: 'estimate' };
      return { ...old, [key]: value };
    });
    if (key !== 'meal' && key !== 'date' && key !== 'quantity') setSelected(undefined);
  };
  const save = async (deleted = false) => {
    if (saving.current || busy) return;
    saving.current = true;
    setError('');
    try {
      if (original && canonical(original) !== canonical(entries.find((row) => row.id === original.id))) {
        throw new Error('Unos je promenjen na drugom mestu. Ponovo ga otvori pre čuvanja.');
      }
      if (!deleted && draft.unit === 'portion' && isWholeItem(draft.title) &&
          !Number.isInteger(Number(draft.quantity.replace(',', '.'))))
        throw new Error('Upiši ceo broj komada.');
      if (!pending.current || pending.current.deleted !== deleted) {
        const now = new Date();
        const entry: JournalEntry =
          deleted && original
            ? {
                ...original,
                deleted_at: now.toISOString(),
                updated_at: now.toISOString(),
                local_revision: original.local_revision + 1,
                dirty: 1,
              }
            : buildEntry(draft, id, now, original);
        if (
          !deleted &&
          original?.ai_metadata &&
          original.title === entry.title &&
          original.unit === entry.unit &&
          original.source === entry.source
        ) {
          const ratio = entry.quantity / original.quantity;
          const scale = (mg: number | null) => (mg === null ? null : Math.round(mg * ratio * 1000) / 1000);
          const meta = original.ai_metadata;
          entry.ai_metadata = {
            ...meta,
            potassium_mg: scale(meta.potassium_mg),
            sodium_mg: scale(meta.sodium_mg),
            magnesium_mg: scale(meta.magnesium_mg),
          };
        }
        pending.current = { entry, operationId: randomUUID(), deleted };
      }
      await saveEntry(pending.current.entry, pending.current.operationId, original?.local_revision ?? 0);
      if (!original && ((manual && (params.title !== undefined || preset)) || (params.date && params.date !== draft.date)))
        router.dismissTo(params.origin === 'hydration' && draft.kind === 'beverage'
          ? { pathname: '/hydration', params: { date: draft.date, origin: params.returnTo ?? '' } }
          : { pathname: '/nutrition', params: { date: draft.date } });
      else goBack();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unos nije sačuvan. Pokušaj ponovo.');
    } finally {
      saving.current = false;
    }
  };
  if (mode === 'demo')
    return (
      <Screen standalone>
        <PageHeading
          eyebrow="DNEVNIK"
          title={beverage ? 'Dodaj napitak' : 'Ručni unos'}
          subtitle="Otvori svoj dnevnik za čuvanje."
        />
        <ModeNotice />
        <Button secondary title="Nazad" onPress={goBack} />
      </Screen>
    );
  if (params.id && !original)
    return (
      <Screen standalone>
        <Label>Ovaj unos više nije dostupan.</Label>
        <Button title="Nazad na dnevnik" onPress={goBack} />
      </Screen>
    );
  let preview: JournalEntry | null = null;
  try {
    preview = buildEntry(draft, id, new Date(), original);
  } catch {
    /* An incomplete draft is expected. */
  }
  const water = draft.source === 'water';
  return (
    <Screen
      standalone
      keyboard
      footer={
        <View style={{ gap: 6 }}>
          {error ? <Notice>{error}</Notice> : null}
          <Button
            compact
            title={
              busy ? 'Čuvanje…' : original ? 'Sačuvaj izmene' : beverage ? 'Sačuvaj napitak' : 'Sačuvaj unos'
            }
            icon="checkmark-outline"
            disabled={busy || confirmDelete || confirmLeave}
            onPress={() => void save()}
          />
        </View>
      }
    >
      <BackLink title="Odustani" disabled={busy} onPress={() => (dirty ? setConfirmLeave(true) : goBack())} />
      <PageHeading
        eyebrow="RUČNI UNOS"
        title={original ? 'Izmeni unos' : beverage ? 'Dodaj napitak' : manual ? 'Ručni unos' : 'Novi unos'}
        subtitle="Upiši količinu i vrednosti koje znaš."
      />
      {original && !dirty && !confirmDelete ? (
        <Link
          icon="scale-outline"
          onPress={() => router.replace({ pathname: '/confirm', params: { id: original.id } })}
        >
          Izmeni količinu
        </Link>
      ) : null}
      {confirmLeave ? (
        <Card>
          <Label>Odbaci nesačuvane izmene?</Label>
          <Button title="Odbaci izmene" onPress={goBack} />
          <Button secondary title="Nastavi uređivanje" onPress={() => setConfirmLeave(false)} />
        </Card>
      ) : null}
      <Card hero>
        {!original && !beverage ? (
          <Choice
            value={draft.kind}
            options={[
              { value: 'food', label: 'Hrana' },
              { value: 'beverage', label: 'Napitak' },
            ]}
            onChange={(kind) => {
              setDirty(true);
              pending.current = null;
              if (kind === draft.kind) return;
              setSelected(undefined);
              setDraft((old) => ({
                ...old,
                ...(selected || water ? { title: '', quantity: '', protein: '', fat: '', carbs: '', energy: '' } : {}),
                kind,
                unit: kind === 'beverage' ? 'ml' : 'g',
                source: selected || water ? 'estimate' : old.source,
              }));
            }}
          />
        ) : null}
        <Field
          label="Naziv"
          value={draft.title}
          onChangeText={(v) => change('title', v)}
          maxLength={120}
          placeholder={draft.kind === 'food' ? 'Npr. ovsene pahuljice' : 'Npr. mleko'}
        />
        {!original && !selected && !water && draft.title.trim().length >= 2
          ? findFoods(draft.title, draft.kind)
              .slice(0, 5)
              .map((i) => (
                <Link
                  key={i}
                  icon={draft.kind === 'beverage' ? 'water-outline' : 'nutrition-outline'}
                  onPress={() => {
                    const product = foods[i];
                    const quantity = draft.quantity || (product[5] === null && !byPiece(product) ? '' : String(amountFor(product)));
                    setSelected(product);
                    setDraft(catalogDraft(product, draft, quantity));
                    pending.current = null;
                    setDirty(true);
                    setError('');
                  }}
                >
                  {foods[i][0] + ' · ' + (foods[i][5] === null ? 'Dopuni' : foods[i][5] + ' kcal / ' + basisText(foods[i]))}
                </Link>
              ))
          : null}
        {selected ? <Label muted>{sourceLabel(selected)} · {basisText(selected)}. {selected[6]?.source === 'density' ? 'Procena prema masi, oko 1 g po ml.' : selected[6]?.note}</Label> : null}
        {!selected && !original && draft.kind === 'beverage' && !water ? (
          <Link icon="search" onPress={() => open('/search', { date: draft.date, meal: draft.meal, kind: 'beverage', origin: params.origin ?? (beverage ? 'hydration' : 'nutrition'), returnTo: params.returnTo ?? '' })}>
            Pretraži sve napitke
          </Link>
        ) : null}
        <Field
          label="Datum (GGGG-MM-DD)"
          placeholder="GGGG-MM-DD"
          value={draft.date}
          onChangeText={(v) => change('date', v)}
          maxLength={10}
        />
        <Label muted style={{ fontSize: 12 }}>
          Dan unosa u zoni Beograd. Vreme obroka se ne procenjuje.
        </Label>
        <Field
          label="Obrok (opciono)"
          value={draft.meal}
          onChangeText={(v) => change('meal', v)}
          maxLength={60}
          placeholder="Npr. Doručak"
        />
      </Card>
      <Card>
        <Label style={styles.section}>Količina koju si uneo</Label>
        {draft.kind === 'food' ? (
          <Choice
            value={draft.unit}
            options={[
              { value: 'g', label: 'Grami' },
              { value: 'portion', label: 'Porcije' },
            ]}
            onChange={(unit) => {
              change('unit', unit);
              if (unit === 'portion') change('basis', 'portion');
            }}
          />
        ) : null}
        <Field
          label={`Količina (${draft.unit === 'portion' ? 'porcija' : draft.unit})`}
          value={draft.quantity}
          keyboardType="decimal-pad"
          onChangeText={(v) => change('quantity', v)}
          maxLength={12}
          placeholder="0"
        />
        {draft.kind === 'beverage' ? (
          <Choice
            value={water ? 'water' : 'other'}
            options={[
              { value: 'other', label: 'Drugi napitak' },
              { value: 'water', label: 'Obična voda' },
            ]}
            onChange={(value) => {
              change('source', value === 'water' ? 'water' : 'estimate');
              if (value === 'water') {
                change('title', 'Voda');
                change('basis', 'portion');
              } else if (water) {
                change('title', '');
                change('energy', '');
                change('protein', '');
                change('carbs', '');
                change('fat', '');
              }
            }}
          />
        ) : null}
      </Card>
      {water ? (
        <Card>
          <Label>
            Obična voda: 0 kcal i 0 g makroa. Za mleko, zaslađenu vodu ili drugi napitak izaberi „Drugi
            napitak“.
          </Label>
        </Card>
      ) : (
        <Card>
          <Label style={styles.section}>Nutritivne vrednosti</Label>
          <Choice
            value={draft.basis}
            options={[
              { value: 'portion', label: 'Za celu unetu količinu' },
              ...(draft.unit === 'portion' ? [] : [{ value: '100' as const, label: `Na 100 ${draft.unit}` }]),
            ]}
            onChange={(v) => change('basis', v)}
          />
          <Label muted style={{ fontSize: 12 }}>
            {draft.basis === '100'
              ? `Vrednosti se množe količinom / 100 ${draft.unit}.`
              : 'Upiši ukupan zbir za celu količinu iznad, uključujući sve porcije.'}{' '}
            Ostavi prazno ako ne znaš vrednost. Nulu upiši samo ako je poznata.
          </Label>
          <Choice
            value={draft.source}
            options={[
              { value: 'label', label: 'Sa deklaracije' },
              { value: 'estimate', label: 'Procena' },
            ]}
            onChange={(v) => change('source', v)}
          />
          <Label muted style={{ fontSize: 12 }}>
            Pre čuvanja proveri vrednosti i jedinice na pakovanju.
          </Label>
          <Field
            label="Kalorije (kcal)"
            value={draft.energy}
            keyboardType="decimal-pad"
            onChangeText={(v) => change('energy', v)}
            maxLength={12}
            placeholder="Nepoznato"
          />
          <Field
            label="Proteini (g)"
            value={draft.protein}
            keyboardType="decimal-pad"
            onChangeText={(v) => change('protein', v)}
            maxLength={12}
            placeholder="Nepoznato"
          />
          <Field
            label="Ugljeni hidrati (g)"
            value={draft.carbs}
            keyboardType="decimal-pad"
            onChangeText={(v) => change('carbs', v)}
            maxLength={12}
            placeholder="Nepoznato"
          />
          <Field
            label="Masti (g)"
            value={draft.fat}
            keyboardType="decimal-pad"
            onChangeText={(v) => change('fat', v)}
            maxLength={12}
            placeholder="Nepoznato"
          />
        </Card>
      )}
      {preview ? (
        <Card hero>
          <Label style={styles.section}>Biće upisano</Label>
          <Label>
            {preview.energy_kcal === null ? '? kcal' : `${number(preview.energy_kcal, 1)} kcal`}
            {draft.kind === 'beverage' ? ` · ${number(preview.fluid_ml)} ml tečnosti` : ''}
          </Label>
          <Label muted>
            P {preview.protein_g === null ? '?' : number(preview.protein_g, 1)} · UH{' '}
            {preview.carbs_g === null ? '?' : number(preview.carbs_g, 1)} · M{' '}
            {preview.fat_g === null ? '?' : number(preview.fat_g, 1)} g
          </Label>
        </Card>
      ) : null}
      {original ? (
        <View style={{ gap: 12 }}>
          <Button
            secondary
            title="Obriši unos"
            icon="trash-outline"
            disabled={busy}
            onPress={() => setConfirmDelete(true)}
          />
          {confirmDelete ? (
            <Card>
              <Label>
                Ukloni „{original.title}“ iz dnevnika? Njegove kalorije i tečnost biće uklonjeni iz zbira.
              </Label>
              <Button title="Potvrdi brisanje" disabled={busy} onPress={() => void save(true)} />
              <Button secondary title="Zadrži unos" disabled={busy} onPress={() => setConfirmDelete(false)} />
            </Card>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}
