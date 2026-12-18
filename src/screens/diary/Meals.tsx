import { PlanLink } from './PlanSheet';
import { useFoodCatalog } from '../../state/FoodCatalog';
import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { amountFor, basisText, byPiece, catalogDraft, isDrink, fold, type Food } from '../../catalog/foods';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import {
  ingredientFrom,
  scaledIngredient,
  mealEntries,
  mealGroups,
  mealTotals,
  type Ingredient,
  type Recipe,
} from '../../domain/meals';
import { decimal, draftFor, validDay } from '../../domain/journal';
import { localDate } from '../../domain/summary';
import { DayPicker, Field, ModeNotice } from '../../components/JournalControls';
import { Card, Button, Label, Notice } from '../../components/ui';
import { DiarySheet } from '../../components/DiarySheet';
import {
  Amount,
  Badge,
  Cta,
  Page,
  Title,
  Row,
  Link,
  Hint,
  Metric,
  Panel,
  dayOrToday,
  open,
  back,
  dateText,
  fmt,
  dense,
} from '../../components/JournalUI';

const quantityText = (i: Ingredient) =>
  fmt(Number(i.quantity.replace(',', '.')), 3) + ' ' + (i.unit === 'portion' ? 'porc.' : i.unit);
const energy = (items: Ingredient[]) => {
  const n = mealTotals(items).energy;
  return n === null ? 'Nepotpuno' : fmt(n, 1) + ' kcal';
};
function portions(value: string) {
  try {
    return decimal(value, 'Broj porcija', false) ?? 0;
  } catch {
    return 0;
  }
}
const forPortions = (items: Ingredient[], factor: number) =>
  items.map((item) => scaledIngredient(item, factor));
export function MacroLine({ totals }: { totals: Omit<ReturnType<typeof mealTotals>, 'energy'> }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {(['protein', 'carbs', 'fat'] as const).map((key, i) => (
        <View key={key} style={{ flex: 1, gap: 3 }}>
          <Hint>{['Proteini', 'Uglj. hidrati', 'Masti'][i]}</Hint>
          <Label style={{ fontWeight: '600' }}>{totals[key] === null ? '–' : fmt(totals[key]) + ' g'}</Label>
        </View>
      ))}
    </View>
  );
}
function Summary({ title, items }: { title: string; items: Ingredient[] }) {
  const totals = mealTotals(items);
  return (
    <Card hero style={dense}>
      <Title icon="restaurant-outline">{title}</Title>
      <Metric unit="kcal">{totals.energy === null ? '–' : fmt(totals.energy)}</Metric>
      <MacroLine totals={totals} />
      {Object.values(totals).some((n) => n === null) ? (
        <Hint>Nedostaju vrednosti za neke sastojke. Nepoznato se ne računa kao nula.</Hint>
      ) : null}
    </Card>
  );
}

export function SourceSheet({
  initial,
  close,
  pick,
  embedded,
}: {
  embedded?: boolean;
  initial: string;
  close: () => void;
  pick: (date: string, meal: string) => void;
}) {
  const [date, set] = useState(initial);
  const { entries } = useApp();
  const groups = mealGroups(entries, date);
  return (
    <DiarySheet embedded={embedded} title="Izaberi obrok" close={close}>
      <DayPicker day={date} onChange={set} />
      {groups.size ? (
        [...groups].map(([meal, rows]) => (
          <Row
            key={meal}
            name={meal || 'Pojedinačni unosi'}
            value={energy(rows.map(ingredientFrom))}
            detail={rows.map((r) => r.title).join(', ')}
            onPress={() => pick(date, meal)}
          />
        ))
      ) : (
        <Hint>Za ovaj dan nema obroka. Izaberi drugi datum.</Hint>
      )}
    </DiarySheet>
  );
}
export function RecipeList({ query, params }: { query: string; params: { date: string; meal: string } }) {
  const { data } = useTraining();
  const { mode } = useApp();
  const [picking, show] = useState(false);
  const list = (data.recipes ?? []).filter((r) => fold(r.name).includes(fold(query)));
  return (
    <>
      <Card hero style={dense}>
        <Title icon="book-outline" end={<Badge>{list.length}</Badge>}>
          Moji recepti
        </Title>
        {list.length ? (
          list.map((r, i) => (
            <Row
              first={!i}
              key={r.id}
              name={r.name}
              detail={'Sastojaka · ' + r.ingredients.length + '   Porcija · ' + fmt(r.portions, 3)}
              value={energy(forPortions(r.ingredients, 1 / r.portions))}
              onPress={() => open('/recipe', { ...params, id: r.id })}
            />
          ))
        ) : (
          <Hint>
            {query
              ? 'Nema recepata za ovu pretragu.'
              : 'Sačuvaj svoj prvi recept i izaberi koliko porcija dobijaš.'}
          </Hint>
        )}
      </Card>
      <Hint>Kalorije su prikazane za jednu porciju. Recepti se čuvaju na ovom uređaju.</Hint>
      {mode === 'personal' ? (
        <Panel>
          <Row
            first
            name="Napravi od obroka"
            detail="Izaberi obrok iz dnevnika."
            icon="restaurant-outline"
            onPress={() => show(true)}
          />
        </Panel>
      ) : null}
      {picking ? (
        <SourceSheet
          initial={params.date}
          close={() => show(false)}
          pick={(date, meal) => {
            show(false);
            open('/meal', { date, meal });
          }}
        />
      ) : null}
    </>
  );
}
export function IngredientSheet({
  initial,
  close,
  submit,
  remove,
  action,
  embedded,
}: {
  embedded?: boolean;
  action?: string;
  initial?: Ingredient;
  close: () => void;
  submit: (item: Ingredient) => void;
  remove?: () => void;
}) {
  const [q, search] = useState('');
  const [limit, more] = useState(10);
  const [food, choose] = useState<Food>();
  const [quantity, change] = useState(initial?.quantity ?? '');
  const [error, fail] = useState('');
  const { foods, findFoods } = useFoodCatalog();
  const catalog = findFoods(q);
  const item = food ? catalogDraft(food, draftFor(), quantity) : initial;
  const commit = () => {
    try {
      const n = decimal(quantity, 'Količina', false)!;
      if (!(n >= 0.000001) || !item) throw Error('Upiši količinu veću od nule.');
      if (food) {
        const draft = catalogDraft(food, draftFor(), String(n));
        const { title, kind, unit, basis, source, energy, protein, carbs, fat } = draft;
        const ingredient = {
          title,
          kind,
          quantity: String(n),
          unit,
          basis,
          source,
          energy,
          protein,
          carbs,
          fat,
        };
        mealEntries([ingredient], localDate(), '', randomUUID);
        submit(ingredient);
      } else if (initial) {
        const updated = scaledIngredient(initial, n / Number(initial.quantity));
        // Keep only quantities and values the journal can persist.
        mealEntries([updated], localDate(), '', randomUUID);
        submit(updated);
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Proveri količinu.');
    }
  };
  return (
    <DiarySheet embedded={embedded} title={item?.title ?? 'Dodaj sastojak'} close={close}>
      {embedded && item ? <Label>{item.title}</Label> : null}
      {item ? (
        <>
          <Hint>{item.unit === 'portion' ? 'Broj porcija ili komada' : 'Količina (' + item.unit + ')'}</Hint>
          <Amount
            label="Količina sastojka"
            value={quantity}
            change={change}
            step={item.unit === 'portion' ? 1 : 10}
          />
          {!item.energy ? <Hint>Nema podataka o kalorijama. Zbir recepta će biti nepotpun.</Hint> : null}
          {initial ? (
            <Link icon="trash-outline" onPress={remove}>
              Ukloni sastojak
            </Link>
          ) : (
            <Link icon="search-outline" onPress={() => choose(undefined)}>
              Promeni namirnicu
            </Link>
          )}
          {error ? <Notice>{error}</Notice> : null}
          <Cta
            title={initial ? 'Sačuvaj količinu' : (action ?? 'Dodaj u recept')}
            icon="checkmark"
            onPress={commit}
          />
        </>
      ) : (
        <>
          <Field
            label="Pronađi sastojak"
            placeholder="Namirnica ili napitak"
            value={q}
            onChangeText={(v) => {
              search(v);
              more(10);
            }}
          />
          <View>
            {catalog.slice(0, limit).map((i) => {
              const f = foods[i];
              return (
                <Row
                  key={i}
                  name={f[0]}
                  detail={basisText(f)}
                  icon={isDrink(f) ? 'water-outline' : 'nutrition-outline'}
                  value={f[5] === null ? 'Nepoznato' : fmt(f[5]) + ' kcal'}
                  onPress={() => {
                    choose(f);
                    change(String(byPiece(f) ? 1 : amountFor(f)));
                  }}
                />
              );
            })}
          </View>
          {catalog.length > limit ? <Link onPress={() => more(limit + 20)}>Prikaži još</Link> : null}
          {!catalog.length ? (
            <Hint>Nema rezultata. Promeni naziv ili sačuvaj recept iz ručno unetog obroka.</Hint>
          ) : null}
        </>
      )}
    </DiarySheet>
  );
}

function RecipeEditor({
  current,
  source,
  suggested,
}: {
  current?: Recipe;
  source: Ingredient[];
  suggested: string;
}) {
  const { data, save } = useTraining();
  const [name, set] = useState(current?.name ?? suggested);
  const [count, change] = useState(String(current?.portions ?? 1));
  const [yieldText, setYield] = useState(current?.cookedGrams ? String(current.cookedGrams) : '');
  const [items, update] = useState(current?.ingredients ?? source);
  const [editing, edit] = useState<number>();
  const [error, fail] = useState('');
  const [removing, request] = useState(false);
  const size = portions(count);
  const commit = () => {
    try {
      if (!name.trim()) throw Error('Upiši naziv recepta.');
      if (!size || !items.length) throw Error('Dodaj sastojke i upiši broj porcija veći od nule.');
      mealEntries(forPortions(items, 1 / size), localDate(), '', randomUUID);
      const list = (data.recipes ?? []).filter((r) => r.id !== current?.id);
      if (list.some((r) => fold(r.name) === fold(name.trim())))
        throw Error('Već imaš recept sa ovim nazivom.');
      const cookedGrams = decimal(yieldText, 'Težina posle kuvanja', true);
      if (cookedGrams === 0) throw Error('Upiši težinu veću od nule ili ostavi prazno.');
      const recipe = {
        cookedGrams: cookedGrams ?? undefined,
        id: current?.id ?? randomUUID(),
        name: name.trim(),
        portions: size,
        ingredients: items,
      };
      if (save({ recipes: [recipe, ...list] })) back('/search');
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Recept nije sačuvan.');
    }
  };
  return (
    <Page
      title={current ? 'Izmeni recept' : 'Novi recept'}
      tag="Moji recepti"
      fallback="/search"
      keyboard
      footer={
        <View style={{ gap: 5 }}>
          {error ? <Notice>{error}</Notice> : null}
          <Cta title="Sačuvaj recept" icon="bookmark-outline" onPress={commit} disabled={removing} />
        </View>
      }
    >
      <Card style={dense}>
        <Field label="Naziv recepta" maxLength={100} value={name} onChangeText={set} />
        <Label>Broj porcija</Label>
        <Amount label="Broj porcija" value={count} change={change} />
        <Field
          label="Težina posle kuvanja"
          caption="Opciono"
          suffix="g"
          keyboardType="decimal-pad"
          decimalPoint
          value={yieldText}
          onChangeText={setYield}
        />
      </Card>
      <Card style={dense}>
        <Title icon="basket-outline" end={items.length ? <Badge>{energy(items)}</Badge> : null}>
          Sastojci
        </Title>
        <View>
          {items.map((item, i) => (
            <Row
              first={!i}
              key={i}
              name={item.title}
              detail={quantityText(item)}
              value={energy([item])}
              onPress={() => edit(i)}
            />
          ))}
        </View>
        <Link icon="add-circle-outline" onPress={() => edit(items.length)}>
          Dodaj sastojak
        </Link>
      </Card>
      {size > 0 && items.length ? <Summary title="Po porciji" items={forPortions(items, 1 / size)} /> : null}
      <Hint>Unesi sastojke za ceo recept. Čuvanje ne dodaje ništa u dnevnik.</Hint>
      {current ? (
        removing ? (
          <>
            <Hint>Ukloni recept iz liste? Raniji obroci ostaju sačuvani.</Hint>
            <Button
              secondary
              title="Ukloni recept"
              onPress={() => {
                if (save({ recipes: data.recipes?.filter((r) => r.id !== current.id) }))
                  router.dismissTo({ pathname: '/search', params: { tab: 'recipes' } });
              }}
            />
            <Link onPress={() => request(false)}>Zadrži recept</Link>
          </>
        ) : (
          <Link icon="trash-outline" onPress={() => request(true)}>
            Obriši recept
          </Link>
        )
      ) : null}
      {editing !== undefined ? (
        <IngredientSheet
          initial={items[editing]}
          close={() => edit(undefined)}
          submit={(v) => {
            const next = items.slice();
            next[editing] = v;
            setYield('');
            update(next);
            edit(undefined);
          }}
          remove={() => {
            setYield('');
            update(items.filter((_, i) => i !== editing));
            edit(undefined);
          }}
        />
      ) : null}
    </Page>
  );
}

function LogMeal({ recipe, date, meal }: { recipe?: Recipe; date: string; meal: string }) {
  const { entries, busy, mode, saveEntries } = useApp();
  const [source, setSource] = useState({ date, meal });
  const [day, select] = useState(recipe ? date : localDate());
  const [label, setLabel] = useState(meal);
  const [count, change] = useState('1');
  const [omitted, skip] = useState<string[]>([]);
  const [error, fail] = useState('');
  const [picking, show] = useState(false);
  const [confirm, ask] = useState(false);
  const [saving, setSaving] = useState(false);
  const rows = mealGroups(entries, source.date).get(source.meal) ?? [];
  const size = portions(count);
  const items = recipe
    ? size
      ? forPortions(recipe.ingredients, size / recipe.portions)
      : []
    : rows.filter((r) => !omitted.includes(r.id)).map(ingredientFrom);
  const requested = label.trim();
  const duplicate = [...mealGroups(entries, day).keys()].some((k) => fold(k) === fold(requested));
  const submit = async (confirmed = false) => {
    if (saving || busy || !items.length || mode !== 'personal') return;
    if (duplicate && !confirmed) {
      ask(true);
      return;
    }
    ask(false);
    setSaving(true);
    try {
      await saveEntries(mealEntries(items, day, requested, randomUUID));
      router.dismissTo({ pathname: '/nutrition', params: { date: day } });
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Obrok nije sačuvan.');
      setSaving(false);
    }
  };
  return (
    <Page
      keyboard
      tag={recipe ? 'Moji recepti' : 'Dnevnik ishrane'}
      title={recipe?.name ?? 'Kopiraj obrok'}
      fallback="/nutrition"
      right={
        recipe ? (
          <Link icon="create-outline" onPress={() => open('/recipe', { id: recipe.id, edit: '1' })}>
            Izmeni
          </Link>
        ) : null
      }
      footer={
        <View style={{ gap: 5 }}>
          {error ? <Notice>{error}</Notice> : null}
          <Cta
            title={recipe ? 'Dodaj u dnevnik' : 'Kopiraj obrok'}
            icon={recipe ? 'add' : 'copy-outline'}
            disabled={busy || saving || !items.length || mode !== 'personal' || !validDay(day)}
            onPress={() => void submit()}
          />
        </View>
      }
    >
      {mode === 'demo' ? <ModeNotice /> : null}
      <Card hero style={dense}>
        {recipe ? (
          <>
            <Title icon="restaurant-outline">Koliko si pojeo?</Title>
            <Link
              icon="scale-outline"
              onPress={() => open('/cooking', { recipe: recipe.id, date: day, meal: label })}
            >
              Pre i posle kuvanja
            </Link>
            <Hint>Broj porcija</Hint>
            <Amount label="Broj porcija" value={count} change={change} step={0.5} />
            {!size ? <Hint>Unesi broj porcija veći od nule.</Hint> : null}
          </>
        ) : (
          <>
            <Title icon="book-outline" end={<Link onPress={() => show(true)}>Promeni</Link>}>
              Iz dnevnika
            </Title>
            <Row
              name={source.meal || 'Pojedinačni unosi'}
              detail={dateText(source.date, true)}
              value={energy(rows.map(ingredientFrom))}
              first
            />
          </>
        )}
        <Hint>{recipe ? 'Datum' : 'Na datum'}</Hint>
        <DayPicker day={day} onChange={select} />
        <Field
          label={recipe ? 'Obrok' : 'Kao obrok'}
          placeholder="Npr. Doručak"
          maxLength={60}
          value={label}
          onChangeText={setLabel}
        />
        {items.length ? (
          <PlanLink
            date={day}
            meal={label}
            template={
              recipe
                ? {
                    items: recipe.ingredients,
                    quantity: size!,
                    basis: recipe.portions,
                    name: recipe.name,
                    unit: 'portion',
                  }
                : { items, quantity: 1, basis: 1, name: source.meal || 'Iz dnevnika', unit: 'portion' }
            }
          />
        ) : null}
      </Card>
      <Card style={dense}>
        <Title
          icon="list-outline"
          end={
            recipe ? null : (
              <Badge>
                {items.length} od {rows.length}
              </Badge>
            )
          }
        >
          {recipe ? 'Sastojci za unos' : 'Izabrane stavke'}
        </Title>
        <View>
          {recipe
            ? items.map((item, i) => (
                <Row
                  key={i}
                  first={!i}
                  name={item.title}
                  detail={quantityText(item)}
                  value={energy([item])}
                />
              ))
            : rows.map((row, i) => {
                const excluded = omitted.includes(row.id);
                const item = ingredientFrom(row);
                return (
                  <Row
                    first={!i}
                    key={row.id}
                    name={row.title}
                    detail={quantityText(item)}
                    value={energy([item])}
                    icon={excluded ? 'ellipse-outline' : 'checkmark-circle'}
                    tail={<View />}
                    label={(excluded ? 'Vrati ' : 'Izostavi ') + row.title}
                    onPress={() =>
                      skip(excluded ? omitted.filter((id) => id !== row.id) : [...omitted, row.id])
                    }
                  />
                );
              })}
        </View>
      </Card>
      {items.length ? <Summary title="Za dnevnik" items={items} /> : null}
      {!recipe ? <Hint>Izvorni obrok i beleška ostaju sačuvani.</Hint> : null}
      {picking ? (
        <SourceSheet
          initial={source.date}
          close={() => show(false)}
          pick={(date, meal) => {
            setSource({ date, meal });
            skip([]);
            setLabel(meal);
            show(false);
          }}
        />
      ) : null}
      {confirm ? (
        <DiarySheet title="Obrok već postoji" close={() => ask(false)}>
          <Hint>
            {dateText(day)} · {requested || 'Pojedinačni unosi'}. Izabrane stavke će se dodati postojećim
            unosima. Sačuvani unosi ostaju isti.
          </Hint>
          <Cta title="Dodaj još jednom" icon="add" onPress={() => void submit(true)} />
          <Link onPress={() => ask(false)}>Odustani</Link>
        </DiarySheet>
      ) : null}
    </Page>
  );
}
export function RecipeScreen() {
  const {
    id,
    edit,
    date,
    meal = '',
    from,
  } = useLocalSearchParams<{ id?: string; edit?: string; date?: string; meal?: string; from?: string }>();
  const { data } = useTraining();
  const { entries, mode } = useApp();
  const current = data.recipes?.find((r) => r.id === id);
  const day = dayOrToday(date);
  if (id && !current) return <Page tag="Recepti" title="Recept nije dostupan" fallback="/search" />;
  if (current && !edit) return <LogMeal recipe={current} date={day} meal={meal} />;
  const source =
    from === 'meal' && mode === 'personal'
      ? mealGroups(entries, day).get(meal)?.map(ingredientFrom)
      : undefined;
  return <RecipeEditor current={current} source={source ?? []} suggested={source ? meal : ''} />;
}
export function CopyMeal() {
  const { date, meal = '' } = useLocalSearchParams<{ date?: string; meal?: string }>();
  const { mode } = useApp();
  if (mode !== 'personal')
    return (
      <Page tag="Dnevnik" title="Kopiraj obrok" fallback="/nutrition">
        <ModeNotice />
      </Page>
    );
  return <LogMeal date={dayOrToday(date)} meal={meal} />;
}
