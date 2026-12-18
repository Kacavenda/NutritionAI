import {PlanLink,foodTemplate} from './PlanSheet';
import { useFoodCatalog } from '../../state/FoodCatalog';
import React, { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import {
  portionFor, amountFor, basisText, byPiece, catalogDraft, isDrink, sourceLabel,
  fold, type Filter, type Food,
} from '../../catalog/foods';
import { ScanMenu } from './ScanMenu';
import { RecipeList, MacroLine } from './Meals';
import { MicroPreview } from '../../components/MicroPreview';
import { useAI } from '../../ai/AIProvider';
import { getSupabaseClient } from '../../config/supabase';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import { dailySummary } from '../../domain/summary';
import { buildEntry, decimal, draftFor, type JournalEntry } from '../../domain/journal';
import { Field, ModeNotice } from '../../components/JournalControls';
import { Card, Button, Notice, Label, Icon } from '../../components/ui';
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

const filters: Filter[] = ['all', 'food', 'beverage'];
const energy = (n: number | null) => n === null ? 'Nepoznato' : fmt(n, 2) + ' kcal';
const grams = (n: number | null) => n === null ? '–' : fmt(n, 2) + ' g';
function useFood() {
  const { date, meal = '', food, kind, origin, returnTo } = useLocalSearchParams<{
    date?: string; meal?: string; food?: string; kind?: string; origin?: string; returnTo?: string;
  }>();
  const day = dayOrToday(date);
  const current = useFoodCatalog().resolve(food);
  const hydration = origin === 'hydration';
  const params = { date: day, meal, origin: hydration ? 'hydration' : 'nutrition', returnTo: returnTo ?? '' };
  return { day, meal, current, params, hydration, kind, food: food ?? '' };
}

const suggestedFoods = ['Pileće belo meso bez kože', 'Beli pirinač (pre kuvanja)', 'Ovsene pahuljice', 'Celo jaje (M)', 'Banana'];
const popularDrinks = ['Voda', 'Moja Kravica sveže mleko 2,8%', 'Običan jogurt', 'Coca-Cola Zero Sugar',
  'Monster Energy Ultra White (Zero Sugar)', 'Powerade Mountain Blast', 'Aqua Viva Sport HydroActive breskva',
  '’z bregov Protein šejk keks 300 ml', 'Imlek Impact Protein šejk vanila 300 ml'];

type Recipe = {
  id: string;
  name: string;
  saved_meal_items: { name_snapshot: string; quantity: number; quantity_unit: string; sort_order: number }[];
};
const recipeUnits: Record<string, string> = { scoop: 'mer.', piece: 'kom.', serving: 'porc.', tablet: 'tabl.' };

function SavedMeals({ query }: { query: string }) {
  const { mode, personal } = useApp();
  const { session } = useAI();
  const owner =
    mode === 'personal' && session?.user.id === personal.ai.ownerId ? session?.user.id : undefined;
  const [result, setResult] = useState<{ owner: string; recipes: Recipe[] }>();
  const [expanded, expand] = useState('');
  useEffect(() => {
    const client = getSupabaseClient();
    if (!owner || !client) return;
    const controller = new AbortController();
    void client
      .from('saved_meals')
      .select('id,name,saved_meal_items(name_snapshot,quantity,quantity_unit,sort_order)')
      .eq('user_id', owner)
      .is('deleted_at', null)
      .is('saved_meal_items.deleted_at', null)
      .abortSignal(controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted && Array.isArray(data)) setResult({ owner, recipes: data });
      });
    return () => controller.abort();
  }, [owner]);
  if (!owner || result?.owner !== owner) return null;
  return result.recipes
    .filter((r) => fold(r.name).includes(fold(query)))
    .map((r) => (
      <View key={r.id}>
        <Row
          name={r.name}
          icon="book-outline"
          detail="Sačuvan recept"
          onPress={() => expand(expanded === r.id ? '' : r.id)}
        />
        {expanded === r.id ? (
          <View style={{ gap: 8 }}>
            {[...r.saved_meal_items]
              .sort((a, b) => a.sort_order - b.sort_order)
              .map((item) => (
                <Label key={item.sort_order}>
                  {fmt(item.quantity)} {recipeUnits[item.quantity_unit] ?? item.quantity_unit} ·{' '}
                  {item.name_snapshot}
                </Label>
              ))}
            <Hint>Pregled recepta ne dodaje sastojke u dnevnik.</Hint>
          </View>
        ) : null}
      </View>
    ));
}
function Heart({ title }: { title: string }) {
  const { data, save } = useTraining();
  const active = data.favoriteFoods?.includes(title);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      accessibilityLabel={(active ? 'Ukloni iz omiljenih · ' : 'Dodaj u omiljene · ') + title}
      style={{ width: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
      onPress={() =>
        save((c) => {
          const current = c.favoriteFoods ?? [];
          return {
            favoriteFoods: current.includes(title) ? current.filter((n) => n !== title) : [title, ...current],
          };
        })
      }
    >
      <Icon name={active ? 'heart' : 'heart-outline'} size={21} />
    </Pressable>
  );
}
export function Search() {
  const { params, kind, hydration } = useFood();
  const { foods, ids, findFoods, error: catalogError } = useFoodCatalog();
  const { data } = useTraining();
  const { tab: initial } = useLocalSearchParams<{ tab?: string }>();
  const [tab, switchTab] = useState(initial === 'recipes' ? 2 : 0);
  const [query, set] = useState('');
  const [limit, more] = useState(10);
  const [filter, select] = useState<Filter>(
    kind === 'beverage' ? 'beverage' : kind === 'food' ? 'food' : 'all',
  );
  const drinks = filter === 'beverage';
  const catalog = findFoods(query, filter);
  const matches = tab === 1 ? catalog.filter((i) => data.favoriteFoods?.includes(foods[i][0])) : catalog;
  const suggested = drinks
    ? popularDrinks
    : filter === 'food'
      ? suggestedFoods
      : [...suggestedFoods, ...popularDrinks];
  const list =
    tab === 1 || query.trim()
      ? matches.slice(0, limit)
      : [...new Set([...suggested.map((title) => foods.findIndex((f) => f[0] === title)), ...matches])]
          .filter((i) => i >= 0)
          .slice(0, limit);
  return (
    <Page
      keyboard
      tag="Novi unos"
      title={drinks && !tab ? 'Pretraga napitaka' : 'Dodaj hranu'}
      right={
        <Link
          icon="create-outline"
          onPress={() => open('/manual', { ...params, title: query, kind: drinks ? 'beverage' : 'food' })}
        >
          Ručni unos
        </Link>
      }
      backTitle="Odustani"
      fallback={hydration ? '/hydration' : '/nutrition'}
      footer={
        tab === 2 ? (
          <Cta title="Novi recept" icon="add" onPress={() => open('/recipe', params)} />
        ) : (
          <Cta
            title="Otvori ručni unos"
            icon="create-outline"
            onPress={() => open('/manual', { ...params, title: query, kind: drinks ? 'beverage' : 'food' })}
          />
        )
      }
    >
      <Segments
        options={['Pretraga', 'Omiljeno', 'Recepti']}
        index={tab}
        choose={(i) => {
          switchTab(i);
          set('');
          more(10);
          select(i === 0 && hydration ? 'beverage' : 'all');
        }}
      />
      <Field
        label="Naziv"
        placeholder={
          tab === 2 ? 'Pretraži recepte' : tab === 1 ? 'Pretraži omiljeno' : 'Naziv namirnice ili napitka'
        }
        value={query}
        onChangeText={(v) => {
          set(v);
          more(10);
        }}
        maxLength={100}
        autoCorrect={false}
        clearButtonMode="while-editing"
      />
      {catalogError ? <Notice>{catalogError}</Notice> : null}
      {tab === 0 ? <ScanMenu params={params} /> : null}
      {tab === 2 ? (
        <>
          <RecipeList params={params} query={query} />
          <SavedMeals query={query} />
        </>
      ) : (
        <>
          <Card hero style={dense}>
            {tab === 1 ? (
              <Title icon="heart-outline" end={<Badge>{matches.length}</Badge>}>
                Omiljene namirnice
              </Title>
            ) : null}
            <Segments
              options={['Sve', 'Hrana', 'Napici']}
              index={filters.indexOf(filter)}
              choose={(i) => {
                select(filters[i]);
                more(10);
              }}
            />
            <View>
              {list.map((i) => {
                const f = foods[i];
                return (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Row
                        name={f[0]}
                        detail={basisText(f)}
                        value={f[5] === null ? 'Dopuni' : energy(f[5])}
                        onPress={() =>
                          open(tab === 1 && f[5] !== null ? '/entry' : '/details', {
                            ...params,
                            food: ids[i],
                          })
                        }
                      />
                    </View>
                    <Heart title={f[0]} />
                  </View>
                );
              })}
            </View>
            {!list.length ? (
              tab === 1 ? (
                <Hint>Dodirni srce u pretrazi da ovde sačuvaš hranu i napitke.</Hint>
              ) : (
                <Hint>
                  Nema pojedinačnih proizvoda za ovaj naziv. Promeni pretragu ili otvori ručni unos.
                </Hint>
              )
            ) : null}
            <View style={split}>
              <Hint>
                Prikazano {list.length} od {matches.length}
              </Hint>
              {matches.length > limit ? <Link onPress={() => more(limit + 20)}>Prikaži još</Link> : null}
            </View>
          </Card>
          {tab === 0 ? (
            <>
              <Hint>Dodirni srce da sačuvaš namirnicu ili napitak u omiljenim.</Hint>
              <Card>
                <Title icon="help-circle-outline">Nema na listi?</Title>
                <Hint>U razgovoru navedi naziv, količinu i način pripreme za procenu vrednosti.</Hint>
                <Button
                  secondary
                  title="Pitaj AI za procenu"
                  icon="pulse"
                  onPress={() => open('/ai-modal')}
                />
              </Card>
              {!drinks ? (
                <Link
                  icon="cafe-outline"
                  onPress={() => {
                    select('beverage');
                    set('');
                    more(10);
                  }}
                >
                  Dodaj napitak
                </Link>
              ) : null}
            </>
          ) : null}
        </>
      )}
    </Page>
  );
}

function guidance(food: Food) {
  const info = food[6];
  if (info?.note) return info.note;
  switch (info?.source) {
    case 'water': return 'Ova količina ulazi i u običnu vodu i u ukupnu tečnost.';
    case 'label': return 'Vrednosti iz objavljene deklaracije. Proveri da li odgovaraju tvom pakovanju.';
    case 'density': return 'Približan obračun za ml prema vrednostima na 100 g. Računamo oko 1 g po ml.';
    case 'estimate': return 'Procena za ovu varijantu. Sastav može da se razlikuje od tvog pakovanja.';
    case 'tablet': return 'U Suplementima izaberi tačan proizvod ili unesi deklaraciju sa svog pakovanja.';
    case 'manual': return 'Nemamo pouzdane vrednosti. Dopuni ih prema pakovanju ili receptu. Nepoznate vrednosti ostaju prazne.';
    default: return 'Procena iz tabele namirnica. Proveri način pripreme.';
  }
}

export function Details() {
  const { current: f, params, food } = useFood();
  const [error, fail] = useState('');
  if (!f) return <Search />;
  const missing = f[5] === null;
  const drink = isDrink(f);
  return (
    <Page
      tag={drink ? 'Detalji napitka' : 'Detalji namirnice'}
      title={f[0]}
      right={<Heart title={f[0]}/>}
      sub={'Vrednosti za ' + basisText(f)}
      fallback="/search"
      footer={<Cta icon="add" title={missing ? 'Dopuni podatke' : 'Izaberi količinu'}
        onPress={() => open(missing ? '/manual' : '/entry', { ...params, food })} />}
    >
      <Card hero>
        <Title icon="flame-outline" end={<Badge icon="grid-outline">{sourceLabel(f)}</Badge>}>
          Energija
        </Title>
        {missing ? <Hint>Nema potvrđenih nutritivnih vrednosti.</Hint> : <Metric unit="kcal">{fmt(f[5]!, 2)}</Metric>}
        <View>
          {[f[2], f[3], f[4]].map((value, i) => (
            <Row key={i} name={['Proteini', 'Ugljeni hidrati', 'Masti'][i]} value={grams(value)}
              icon={i === 0 ? 'barbell-outline' : i === 1 ? 'leaf-outline' : 'water-outline'} />
          ))}
        </View>
      </Card>
      <MicroPreview intake={{ title: f[0], item_kind: drink ? 'beverage' : 'food',
        unit: drink ? 'ml' : byPiece(f) ? 'portion' : 'g', quantity: byPiece(f) ? 1 : 100 }} />
      <Card>
        <Title icon="book-outline">Izvor podataka</Title>
        <Hint>{guidance(f)}</Hint>
        {f[6]?.links?.map((url) => (
          <Link key={url} icon="open-outline"
            onPress={() => void Linking.openURL(url).catch(() => fail('Ne mogu da otvorim izvor. Proveri vezu.'))}>
            {new URL(url).hostname.replace(/^www\./, '')}
          </Link>
        ))}
        {error ? <Notice>{error}</Notice> : null}
        {!drink && !byPiece(f) && !missing ? <Link icon="scale-outline" onPress={()=>open('/cooking',{...params,food})}>Pre i posle kuvanja</Link> : null}
        <Link icon="search" onPress={() => back('/search')}>Izaberi drugi proizvod</Link>
      </Card>
    </Page>
  );
}

export function Portion() {
  const { current: f, day, params, meal, food, hydration } = useFood();
  const { mode, saveEntry, busy } = useApp();
  const [qty, change] = useState(f ? String(amountFor(f)) : '');
  const [label, name] = useState(meal);
  const [error, fail] = useState('');
  const [id] = useState(() => randomUUID());
  const [op] = useState(() => randomUUID());
  if (!f) return <Search />;
  const drink = isDrink(f);
  const piece = byPiece(f);
  const amount = Number(qty.replace(',', '.'));
  const good = amount > 0 && Number.isFinite(amount) && (!piece || Number.isInteger(amount));
  const macros = portionFor(f, good ? amount : 0);
  const unitLabel = drink ? 'Količina u mililitrima' : piece ? 'Broj komada' : 'Količina u gramima';
  const submit = async () => {
    try {
      decimal(qty, 'Količina', false);
      if (!good) throw Error(piece ? 'Upiši ceo broj komada.' : 'Upiši količinu veću od nule.');
      const draft = catalogDraft(f, { ...draftFor(undefined, day), meal: label }, qty);
      await saveEntry(buildEntry(draft, id), op, 0);
      router.dismissTo(hydration && drink
        ? { pathname: '/hydration', params: { date: day, origin: params.returnTo } }
        : { pathname: '/nutrition', params: { date: day } });
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Unos nije sačuvan.');
    }
  };
  return (
    <Page
      keyboard
      title={drink ? 'Novi napitak' : 'Novi unos'}
      tag={drink ? 'Hidratacija' : 'Dnevnik ishrane'}
      sub="Vrednosti se menjaju sa količinom."
      backTitle="Odustani"
      fallback={hydration ? '/hydration' : '/nutrition'}
      footer={
        <View style={{ gap: 6 }}>
          {error ? <Notice>{error}</Notice> : null}
          <Cta title={drink ? 'Sačuvaj napitak' : 'Sačuvaj unos'} disabled={busy || mode === 'demo'}
            icon="checkmark" onPress={() => void submit()} />
        </View>
      }
    >
      {mode === 'demo' ? <ModeNotice /> : null}
      <Card style={dense}>
        <Segments index={drink ? 1 : 0} options={['Hrana', 'Napitak']}
          choose={(i) => {
            if (i !== Number(drink)) open('/search', { ...params, meal: label, kind: i ? 'beverage' : 'food' });
          }} />
        <Row first icon={drink ? 'water-outline' : 'nutrition-outline'} name={f[0]}
          detail={basisText(f) + ' · ' + dateText(day)}
          onPress={() => open('/search', { ...params, meal: label, kind: drink ? 'beverage' : 'food' })} />
        <Field label="Obrok (opciono)" placeholder="Npr. Ručak" value={label} onChangeText={name} maxLength={60} />
        <Title icon={drink ? 'water-outline' : 'scale-outline'}>{unitLabel}</Title>
        <Amount label={unitLabel} value={qty} change={change} step={piece ? 1 : drink ? 50 : 25} min={1} />
        {drink ? (
          <View style={split}>
            {[250, 330, 500, 750].map((ml) => (
              <Link key={ml} onPress={() => change(String(ml))}>{ml + ' ml'}</Link>
            ))}
          </View>
        ) : null}
      </Card>
      <Card hero>
        <Title icon="flame-outline" end={<Badge icon="grid-outline">{sourceLabel(f)}</Badge>}>
          Nutritivne vrednosti
        </Title>
        <Metric unit="kcal">{good && macros.energy !== null ? fmt(macros.energy, 2) : '–'}</Metric>
        <View style={split}>
          {[macros.protein, macros.carbs, macros.fat].map((v, i) => (
            <View key={i} style={{ gap: 4 }}>
              <Hint>{['Proteini', 'Uglj. hidrati', 'Masti'][i]}</Hint>
              <Label style={{ fontWeight: '600' }}>{good ? grams(v) : '–'}</Label>
            </View>
          ))}
        </View>
        <Hint>{guidance(f)}</Hint>
        {drink && good && f[6]?.source !== 'water' ? <Hint>{fmt(amount)} ml ulazi u ukupnu tečnost.</Hint> : null}
      </Card>
      {good ? <MicroPreview intake={{ title: f[0], item_kind: drink ? 'beverage' : 'food',
        unit: drink ? 'ml' : piece ? 'portion' : 'g', quantity: amount }} /> : null}
      <View style={split}>
        {good ? <PlanLink date={day} meal={label} template={foodTemplate(catalogDraft(f,draftFor(),String(amount)))}/>:null}
        {!drink && !piece ? <Link icon="scale-outline" onPress={()=>open('/cooking',{...params,meal:label,food,qty})}>Pre i posle kuvanja</Link> : null}
        <Link icon="information-circle-outline" onPress={() => back('/search')}>Detalji</Link>
        <Link icon="create-outline" onPress={() => open('/manual', { ...params, meal: label, food, quantity: qty })}>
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
        <MacroLine totals={{protein:total.protein.missing?null:total.protein.known,carbs:total.carbs.missing?null:total.carbs.known,fat:total.fat.missing?null:total.fat.known}}/>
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
      {mode==='personal'&&rows.length?<Card style={dense}>
      <Row first name="Kopiraj obrok" icon="copy-outline" detail="Izaberi sastojke i novi datum." onPress={()=>open('/copy-meal',params)}/>
      <Row name="Sačuvaj kao recept" icon="bookmark-outline" detail="Za buduće unose po porciji." onPress={()=>open('/recipe',{...params,from:'meal'})}/>
      </Card>:null}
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
