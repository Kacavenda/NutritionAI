import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { foods, findFoods, portionFor } from '../../catalog/foods';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import { dailySummary } from '../../domain/summary';
import { buildEntry, decimal, draftFor, type JournalEntry } from '../../domain/journal';
import { Field, ModeNotice } from '../../components/JournalControls';
import { Card, Button, Notice, Label } from '../../components/ui';
import {
  Title,
  Page,
  Row,
  Link,
  Hint,
  Badge,
  Cta,
  Segments,
  dateText,
  dayOrToday,
  open,
  split,
  dense,
  back,
  fmt,
  Metric,
  Amount,
} from '../../components/JournalUI';

function useFood() {
  const { date, meal = '', food } = useLocalSearchParams<{ date?: string; meal?: string; food?: string }>();
  const day = dayOrToday(date);
  const current = food && /^\d+$/.test(food) ? foods[Number(food)] : undefined;
  return { day, meal, current, params: { date: day, meal }, food: food ?? '' };
}
export function Search() {
  const { params } = useFood();
  const [query, set] = useState('');
  const [limit, more] = useState(10);
  const matches = findFoods(query);
  const suggested = ['Pileća prsa, bez kože', 'Riža', 'Zobene pahuljice', 'Cijelo jaje', 'Banana'];
  const list = query.trim()
    ? matches.slice(0, limit)
    : [...new Set([...suggested.map((title) => foods.findIndex((f) => f[0] === title)), ...matches])]
        .filter((i) => i >= 0)
        .slice(0, limit);
  return (
    <Page
      keyboard
      tag="Novi unos"
      title="Pretraga namirnica"
      sub="Izaberi namirnicu za automatski obračun."
      backTitle="Odustani"
      fallback="/nutrition"
      footer={
        <Cta
          title="Otvori ručni unos"
          icon="create-outline"
          onPress={() => open('/manual', { ...params, title: query })}
        />
      }
    >
      <Card hero style={dense}>
        <Field
          label="Naziv"
          placeholder="Npr. belo meso"
          value={query}
          onChangeText={(v) => {
            set(v);
            more(10);
          }}
          maxLength={100}
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
        <View>
          {list.map((i) => {
            const f = foods[i];
            return (
              <Row
                key={i}
                icon="nutrition-outline"
                name={f[0]}
                detail={f[1] + ' · P ' + fmt(f[2]) + ' g · UH ' + fmt(f[3]) + ' g · M ' + fmt(f[4]) + ' g'}
                value={fmt(f[5]) + ' kcal'}
                onPress={() => open('/details', { ...params, food: String(i) })}
              />
            );
          })}
        </View>
        {!list.length ? <Hint>Nema rezultata. Promeni naziv ili otvori ručni unos.</Hint> : null}
        <View style={split}>
          <Hint>
            {matches.length} od {foods.length} · iz tabele
          </Hint>
          {matches.length > limit ? <Link onPress={() => more(limit + 20)}>Prikaži još</Link> : null}
        </View>
      </Card>
      <Card>
        <Title icon="help-circle-outline">Nemaš je na listi?</Title>
        <Hint>Unesi količinu i način pripreme u razgovoru da bi asistent mogao da proceni vrednosti.</Hint>
        <Button secondary title="Pitaj AI za procenu" icon="pulse" onPress={() => open('/ai-modal')} />
      </Card>
      <Link icon="cafe-outline" onPress={() => open('/beverage', params)}>
        Dodaj napitak
      </Link>
    </Page>
  );
}

export function Details() {
  const { current: f, params, food } = useFood();
  if (!f) return <Search />;
  return (
    <Page
      tag="Detalji namirnice"
      title={f[0]}
      sub={'Tabela namirnica · ' + f[1]}
      fallback="/search"
      footer={<Cta icon="add" title="Izaberi količinu" onPress={() => open('/entry', { ...params, food })} />}
    >
      <Card hero>
        <Title icon="flame-outline" end={<Badge icon="grid-outline">Iz tabele</Badge>}>
          Energija
        </Title>
        <Metric unit="kcal">{fmt(f[5])}</Metric>
        <View>
          {['Proteini', 'Ugljeni hidrati', 'Masti'].map((label, i) => (
            <Row
              key={label}
              name={label}
              value={fmt(Number(f[2 + i]), 2) + ' g'}
              icon={i === 0 ? 'barbell-outline' : i === 1 ? 'leaf-outline' : 'water-outline'}
            />
          ))}
        </View>
      </Card>
      <Card>
        <Title icon="book-outline">Izvor podataka</Title>
        <Hint>
          Lista namirnica · vrednosti za {f[1]}. Proveri da li način pripreme odgovara tvojoj porciji.
        </Hint>
        <Hint>Vitamini i minerali nisu navedeni u ovoj tabeli.</Hint>
        <Link icon="search" onPress={() => back('/search')}>
          Izaberi drugu namirnicu
        </Link>
      </Card>
    </Page>
  );
}

export function Portion() {
  const { current: f, day, params, meal } = useFood();
  const { mode, saveEntry, busy } = useApp();
  const [qty, change] = useState(f?.[1] === '100g' ? '100' : '1');
  const [label, name] = useState(meal);
  const [error, fail] = useState('');
  const [id] = useState(() => randomUUID());
  const [op] = useState(() => randomUUID());
  if (!f) return <Search />;
  const byGram = f[1] === '100g';
  const amount = Number(qty.replace(',', '.'));
  const good = amount > 0 && Number.isFinite(amount) && (byGram || Number.isInteger(amount));
  const macros = portionFor(f, good ? amount : 0);
  const submit = async () => {
    try {
      decimal(qty, 'Količina', false);
      if (!good) throw Error(byGram ? 'Upiši gramažu.' : 'Upiši ceo broj komada.');
      const values = byGram ? portionFor(f, 100) : macros;
      const entry = buildEntry(
        {
          ...draftFor(undefined, day),
          title: f[0],
          unit: byGram ? 'g' : 'portion',
          basis: byGram ? '100' : 'portion',
          meal: label,
          quantity: qty,
          source: 'estimate',
          energy: String(values.energy),
          protein: String(values.protein),
          carbs: String(values.carbs),
          fat: String(values.fat),
        },
        id,
      );
      await saveEntry(entry, op, 0);
      router.dismissTo({ pathname: '/nutrition', params: { date: day } });
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Unos nije sačuvan.');
    }
  };
  return (
    <Page
      keyboard
      title="Novi unos"
      tag="Dnevnik ishrane"
      sub="Vrednosti se menjaju sa količinom."
      backTitle="Odustani"
      fallback="/nutrition"
      footer={
        <View style={{ gap: 6 }}>
          {error ? <Notice>{error}</Notice> : null}
          <Cta
            title="Sačuvaj unos"
            disabled={busy || mode === 'demo'}
            icon="checkmark"
            onPress={() => void submit()}
          />
        </View>
      }
    >
      {mode === 'demo' ? <ModeNotice /> : null}
      <Card style={dense}>
        <Segments
          index={0}
          options={['Hrana', 'Napitak']}
          choose={(i) => {
            if (i) open('/beverage', params);
          }}
        />
        <Row
          first
          icon="nutrition-outline"
          name={f[0]}
          detail={'Iz tabele namirnica · ' + dateText(day)}
          onPress={() => open('/search', params)}
        />
        <Field
          label="Obrok (opciono)"
          placeholder="Npr. Ručak"
          value={label}
          onChangeText={name}
          maxLength={60}
        />
        <Title icon="scale-outline">{byGram ? 'Količina u gramima' : 'Broj komada'}</Title>
        <Amount
          label={byGram ? 'Količina u gramima' : 'Broj komada'}
          value={qty}
          change={change}
          step={byGram ? 25 : 1}
          min={1}
        />
      </Card>
      <Card hero>
        <Title
          icon="flame-outline"
          end={
            <Badge good icon="grid-outline">
              Iz tabele
            </Badge>
          }
        >
          Nutritivne vrednosti
        </Title>
        <Metric unit="kcal">{good ? fmt(macros.energy, 2) : '–'}</Metric>
        <View style={split}>
          {[macros.protein, macros.carbs, macros.fat].map((v, i) => (
            <View key={i} style={{ gap: 4 }}>
              <Hint>{['Proteini', 'Uglj. hidrati', 'Masti'][i]}</Hint>
              <Label style={{ fontWeight: '600' }}>{good ? fmt(v, 2) : '–'} g</Label>
            </View>
          ))}
        </View>
        <Hint>Obračun za unetu količinu. Vrednosti iz tabele se čuvaju kao procena.</Hint>
      </Card>
      <View style={split}>
        <Link icon="information-circle-outline" onPress={() => back('/search')}>
          Detalji namirnice
        </Link>
        <Link icon="create-outline" onPress={() => open('/manual', { ...params, title: f[0] })}>
          Ručni unos
        </Link>
      </View>
    </Page>
  );
}

export function Meal() {
  const { day, meal, params } = useFood();
  const { data, mode } = useApp();
  const { data: local, save } = useTraining();
  const key = JSON.stringify([day, meal]);
  const [note, write] = useState(local.notes[key] ?? '');
  const rows = data.consumption.filter(
    (row) =>
      row.local_date === day &&
      !row.deleted_at &&
      row.confirmed_intake &&
      ((row as JournalEntry).meal_label || '') === meal,
  );
  const total = dailySummary(rows, day);
  return (
    <Page
      title={meal || 'Pojedinačni unosi'}
      tag="Obrok"
      sub={dateText(day, true)}
      keyboard
      fallback="/nutrition"
      footer={
        <Cta
          title="Sačuvaj obrok"
          icon="checkmark"
          onPress={() => {
            if (save({ notes: { ...local.notes, [key]: note } })) back('/nutrition');
          }}
        />
      }
    >
      <Card hero>
        <Title
          icon="restaurant-outline"
          end={
            <Badge>
              {rows.length} {rows.length === 1 ? 'unos' : 'unosa'}
            </Badge>
          }
        >
          Ukupno za obrok
        </Title>
        <Metric unit="kcal">
          {total.count && total.energy.missing < total.count ? fmt(total.energy.known) : '–'}
        </Metric>
        {total.energy.missing ? <Hint>Nepotpun zbir. Neki unosi nemaju podatke o energiji.</Hint> : null}
        <View>
          {rows.map((row) => (
            <Row
              key={row.id}
              name={row.title}
              label={'Izmeni ' + row.title}
              icon={row.item_kind === 'beverage' ? 'cafe-outline' : 'nutrition-outline'}
              value={row.energy_kcal == null ? 'Nepoznato' : fmt(row.energy_kcal) + ' kcal'}
              detail={
                (row as JournalEntry).quantity
                  ? fmt((row as JournalEntry).quantity) +
                    ' ' +
                    ((row as JournalEntry).unit === 'portion' ? 'porcija' : (row as JournalEntry).unit)
                  : ''
              }
              onPress={mode === 'personal' ? () => open('/entry', { id: row.id }) : undefined}
            />
          ))}
        </View>
        {!rows.length ? <Hint>Ovaj obrok je prazan. Dodaj namirnicu da ga započneš.</Hint> : null}
      </Card>
      <Card>
        <Title icon="create-outline">Beleška</Title>
        <Field
          label="Opciono"
          value={note}
          onChangeText={write}
          placeholder="Dodaj detalje o obroku…"
          multiline
          maxLength={800}
        />
        <Hint>Beleška se čuva na ovom uređaju.</Hint>
        <Button title="Dodaj namirnicu" secondary icon="add" onPress={() => open('/search', params)} />
      </Card>
    </Page>
  );
}
