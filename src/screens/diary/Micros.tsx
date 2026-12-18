import { useFoodCatalog } from '../../state/FoodCatalog';
import React, { useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import { fold } from '../../catalog/foods';
import { decimal } from '../../domain/journal';
import { shiftDay } from '../../domain/summary';
import { dailyProgress, type DailyGoal } from '../../domain/microGoals';
import { useMicroGoals } from '../../state/useMicroGoals';
import { doseText } from '../../domain/supplements';
import { microDiary } from '../../domain/micronutrients';
import {
  nutrientList,
  nutritionList,
  trackedList,
  microText,
  microNumber,
  forms,
  unitFor,
  favoriteGroups,
  asNutrient,
  type NutrientName,
} from '../../domain/nutrientNames';
import { Card, Label, Notice, Icon } from '../../components/ui';
import { DiarySheet } from '../../components/DiarySheet';
import { Field } from '../../components/JournalControls';
import {
  Title,
  Page,
  Panel,
  Row,
  Link,
  Hint,
  Badge,
  Cta,
  Segments,
  dayOrToday,
  dateText,
  open,
  split,
  dense,
  back,
  fmt,
  Metric,
} from '../../components/JournalUI';
import { Meter } from '../../components/Charts';

function useMicros(day: string) {
  const { products } = useFoodCatalog();
  const { mode, entries } = useApp();
  const { data } = useTraining();
  return useMemo(
    () => microDiary(mode === 'personal' ? entries : [], shiftDay(day, -6), day, data.doses, products),
    [mode, entries, day, data.doses, products],
  );
}
type Total = ReturnType<ReturnType<typeof microDiary>>;
function coverage(t: Total) {
  return t.amount === null
    ? 'Nedostaju podaci'
    : 'Poznato za ' + t.available + ' od ' + t.count + ' unosa' + (t.estimated ? ' · Uključuje procene' : '');
}
function displayAmount(t: Total) {
  return t.amount ?? (t.count === 0 ? 0 : null);
}
function progressLabel(goal: DailyGoal) {
  return goal.label === 'Bezbednosna vrednost' ? 'vrednosti' : 'cilja';
}
function GoalSheet({
  name,
  total,
  target,
  close,
}: {
  name: NutrientName;
  total: Total;
  target: DailyGoal;
  close: () => void;
}) {
  const { save } = useTraining();
  const amount = displayAmount(total);
  const [value, set] = useState(String(target.value ?? ''));
  const [error, fail] = useState('');
  const num = Number(value.replace(',', '.'));
  const preview = dailyProgress(amount, num);
  const commit = (clear = false) => {
    try {
      const n = clear ? undefined : decimal(value, 'Cilj', false)!;
      if (n === 0) throw Error('Cilj mora biti veći od nule.');
      // Opening and saving an unchanged reference must not freeze future updates.
      if (n === target.value) return close();
      if (save((c) => ({ microGoals: { ...c.microGoals, [name]: n } }))) close();
      else fail('Cilj nije sačuvan.');
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Proveri cilj.');
    }
  };
  return (
    <DiarySheet title="Dnevni cilj" close={close}>
      <Hint>
        {name} · {target.label}
        {target.value ? ' · ' + microText(name, target.value) : ''}
      </Hint>
      <Card hero style={dense}>
        <Field
          label={'Količina za jedan dan (' + unitFor(name) + ')'}
          keyboardType="decimal-pad"
          value={value}
          selectTextOnFocus
          maxLength={12}
          onChangeText={(v) => {
            set(v);
            fail('');
          }}
        />
        <View style={split}>
          <Hint>Poznati zbir</Hint>
          <Label>
            {microText(name, amount)}
            {preview ? ' · ' + preview.text : ''}
          </Label>
        </View>
      </Card>
      <Hint>{target.note}</Hint>
      {target.url ? (
        <Link
          icon="open-outline"
          onPress={() => void Linking.openURL(target.url).catch(() => fail('Izvor trenutno nije dostupan.'))}
        >
          {target.source}
        </Link>
      ) : null}
      {target.personal ? (
        <Link icon="refresh-outline" onPress={() => commit(true)}>
          {target.base ? 'Vrati osnovnu vrednost · ' + microText(name, target.base) : 'Ukloni lični cilj'}
        </Link>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}
      <Cta title="Sačuvaj cilj" icon="checkmark" onPress={() => commit()} />
    </DiarySheet>
  );
}
const pinGroups = [
  { title: 'Moj izbor', summary: 'Izdvojeno', icon: 'bookmarks-outline' },
  { title: 'Dodatni izbor', summary: 'Dodatni izbor', icon: 'star-outline' },
] as const;

export function Micros() {
  const { date, edit, group } = useLocalSearchParams<{ date?: string; edit?: string; group?: string }>();
  const { data, save } = useTraining();
  const { colors } = useApp();
  const day = dayOrToday(date);
  const totals = useMicros(day);
  const goalFor = useMicroGoals(day);
  const pins = favoriteGroups(data);
  const [groups, choose] = useState(pins);
  const [active, setActive] = useState(group === 'extra' ? 1 : 0);
  const [query, search] = useState('');
  const [filter, setFilter] = useState(0);
  const [goal, select] = useState<NutrientName>();
  const [error, fail] = useState('');
  const editing = edit === 'pins';
  const goals = edit === 'goals';
  const show = !editing && !goals && !query.trim() && !filter;
  const hidden = new Set(editing ? groups.flat() : show ? pins.flat() : []);
  const matches = (editing && !active ? nutrientList : trackedList).filter(
    (n) =>
      fold(n).includes(fold(query.trim())) &&
      (!filter || (nutrientList.includes(n) && n.startsWith('Vitamin') === (filter === 1))) &&
      (editing ||
        nutritionList.includes(n) ||
        totals(n).available > 0 ||
        !!query.trim() ||
        goalFor(n).personal) &&
      !hidden.has(n),
  );
  const activate = (index: number) => {
    fail('');
    search('');
    setActive(index);
  };
  const toggle = (n: NutrientName, index = active) => {
    const names = groups[index];
    const remove = names.includes(n);
    if (!remove && names.length >= 3) {
      fail('Ukloni jednu stavku iz grupe „' + pinGroups[index].title + '“ da napraviš mesta za novu.');
      return;
    }
    activate(index);
    choose(
      groups.map((items, i) => (i !== index ? items : remove ? items.filter((k) => k !== n) : [...items, n])),
    );
  };
  const savePins = () => {
    if (save({ favorites: groups[0], extraFavorites: groups[1] })) back('/micros');
    else fail('Izbor nije sačuvan.');
  };
  const go = (name: NutrientName) => open('/nutrient', { name, date: day });
  const configure = () => open('/micros', { date: day, edit: 'goals' });
  return (
    <Page
      keyboard
      title={editing ? 'Izdvojeni nutrijenti' : goals ? 'Dnevni ciljevi' : 'Vitamini i minerali'}
      tag="Mikronutrijenti"
      sub={
        editing
          ? 'Izaberi do tri stavke u svakoj grupi.'
          : goals
            ? 'Izaberi nutrijent da proveriš osnovni cilj ili postaviš svoj.'
            : dateText(day, true)
      }
      fallback="/nutrition"
      footer={
        editing ? (
          <View style={{ gap: 6 }}>
            {error ? <Notice>{error}</Notice> : null}
            <Cta title="Sačuvaj izbor" icon="checkmark" onPress={savePins} />
          </View>
        ) : goals ? (
          <Cta title="Nazad na pregled" icon="arrow-back" onPress={() => back('/micros')} />
        ) : (
          <Cta title="Podesi ciljeve" icon="flag-outline" onPress={configure} />
        )
      }
    >
      {editing
        ? groups.map((names, index) => {
            const { title, icon } = pinGroups[index];
            const current = index === active;
            return (
              <Card
                key={title}
                hero={current}
                style={[
                  dense,
                  {
                    paddingVertical: 9,
                    gap: 2,
                    borderWidth: 1,
                    borderColor: current ? colors.blue : 'transparent',
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={title}
                  accessibilityState={{ selected: current }}
                  style={{ minHeight: 44, justifyContent: 'center' }}
                  onPress={() => activate(index)}
                >
                  <Title icon={icon} end={<Badge>{names.length} od 3</Badge>}>
                    {title}
                  </Title>
                </Pressable>
                {names.map((n) => (
                  <Row
                    key={n}
                    name={n}
                    tail={<Icon name="remove-circle-outline" />}
                    onPress={() => toggle(n, index)}
                  />
                ))}
                {!names.length ? (
                  <Link label={'Dodaj u grupu ' + title} icon="add" onPress={() => activate(index)}>
                    Dodaj stavku
                  </Link>
                ) : null}
              </Card>
            );
          })
        : null}
      {show
        ? pins.map((names, index) => {
            if (index && !names.length) return null;
            const { summary, icon } = pinGroups[index];
            return (
              <Card key={summary} hero={!index} style={[dense, { gap: 4, paddingVertical: 10 }]}>
                <Title
                  icon={icon}
                  end={
                    <Link
                      label={index ? 'Izmeni dodatni izbor' : 'Izmeni'}
                      onPress={() =>
                        open('/micros', { date: day, edit: 'pins', group: index ? 'extra' : 'main' })
                      }
                    >
                      Izmeni
                    </Link>
                  }
                >
                  {summary}
                </Title>
                {!names.length ? <Hint>Izaberi do tri vitamina ili minerala.</Hint> : null}
                {names.map((n, i) => {
                  const t = totals(n);
                  const target = goalFor(n);
                  const goal = target.value;
                  const amount = displayAmount(t);
                  const ratio = dailyProgress(amount, goal);
                  return (
                    <Pressable
                      key={n}
                      accessibilityRole="button"
                      accessibilityLabel={n}
                      onPress={() => go(n)}
                      style={{
                        gap: 5,
                        paddingVertical: 7,
                        minHeight: 44,
                        borderTopWidth: i ? 0.5 : 0,
                        borderTopColor: colors.border,
                      }}
                    >
                      <View style={split}>
                        <Label style={{ fontWeight: '600', flexShrink: 1 }}>{n}</Label>
                        <Label>
                          {goal
                            ? (amount === null ? 'Nepoznato' : microNumber(amount)) +
                              ' / ' +
                              microText(n, goal)
                            : microText(n, amount)}
                        </Label>
                      </View>
                      {ratio && goal && amount !== null ? (
                        <View style={split}>
                          <View style={{ flex: 1 }}>
                            <Meter
                              amount={amount}
                              goal={goal}
                              tint={
                                amount >= goal && n !== 'Fluorid' && n !== 'Natrijum'
                                  ? colors.positive
                                  : colors.blue
                              }
                            />
                          </View>
                          <Label style={{ color: colors.accent, fontSize: 13 }}>{ratio.text}</Label>
                        </View>
                      ) : null}
                      {t.count > 0 && t.available < t.count ? <Hint>{coverage(t)}</Hint> : null}
                      {n === 'Fluorid' || !goal ? <Hint>{target.label}</Hint> : null}
                    </Pressable>
                  );
                })}
              </Card>
            );
          })
        : null}
      <Field
        label="Pretraga"
        caption={editing ? pinGroups[active].title : undefined}
        placeholder={
          editing
            ? active
              ? 'So, kofein, L-glutamin, K2…'
              : 'Pronađi vitamin ili mineral'
            : 'Vitamin, mineral, vlakna, kofein…'
        }
        value={query}
        onChangeText={(value) => {
          search(value);
          fail('');
        }}
        clearButtonMode="while-editing"
      />
      {!editing ? (
        <Segments options={['Sve', 'Vitamini', 'Minerali']} index={filter} choose={setFilter} />
      ) : null}
      {matches.length ? (
        <Panel>
          {matches.map((n, i) => {
            const target = goalFor(n);
            const goal = target.value;
            const t = totals(n);
            const amount = displayAmount(t);
            const ratio = dailyProgress(amount, goal);
            return (
              <Row
                first={!i}
                key={n}
                name={n}
                detail={
                  editing
                    ? undefined
                    : goals
                      ? target.label
                      : [
                          goal ? target.label + ' · ' + microText(n, goal) : target.label,
                          t.count === 0
                            ? 'Bez unosa'
                            : t.available < t.count
                              ? coverage(t)
                              : t.estimated
                                ? 'Uključuje procene'
                                : '',
                        ]
                          .filter(Boolean)
                          .join('\n')
                }
                value={
                  editing
                    ? undefined
                    : goals
                      ? goal
                        ? microText(n, goal)
                        : 'Postavi'
                      : microText(n, amount) + (ratio ? '\n' + ratio.text : '')
                }
                tail={editing ? <Icon name="add-circle-outline" /> : undefined}
                onPress={() => (editing ? toggle(n) : goals ? select(n) : go(n))}
              />
            );
          })}
        </Panel>
      ) : (
        <Hint>Nema rezultata za tu pretragu.</Hint>
      )}
      <Hint>
        {editing
          ? 'Dodirni naziv grupe koju uređuješ. Ista stavka može biti u samo jednoj grupi.'
          : goals
            ? 'Lični ciljevi se čuvaju na ovom uređaju i imaju prednost nad osnovnim vrednostima.'
            : 'Procenat se računa prema osnovnom ili ličnom cilju. Nepoznate vrednosti nisu uračunate.'}
      </Hint>
      {goal ? (
        <GoalSheet name={goal} total={totals(goal)} target={goalFor(goal)} close={() => select(undefined)} />
      ) : null}
    </Page>
  );
}

const origins = ['Hrana', 'Napici', 'Suplementi'];
export function Nutrient() {
  const params = useLocalSearchParams<{ date?: string; name?: string; sources?: string; focus?: string }>();
  const day = dayOrToday(params.date),
    name = asNutrient(params.name) ?? 'Magnezijum';
  const [selectedDay, select] = useState(day);
  const [setting, set] = useState(false);
  const [error, fail] = useState('');
  const { colors } = useApp();
  const totals = useMicros(day);
  const t = totals(name, selectedDay);
  const target = useMicroGoals(selectedDay)(name);
  const goal = target.value;
  const recorded = displayAmount(t);
  const progress = dailyProgress(recorded, goal);
  const tint = [colors.blue, colors.purple, colors.positive];
  const sources = ['food', 'beverage', 'supplement'].map((kind, i) => {
    const items = t.items.filter((row) => row.entry.item_kind === kind);
    const amount = items.some((v) => !!v.fact) ? items.reduce((s, v) => s + (v.fact?.amount ?? 0), 0) : null;
    return { items, amount, title: origins[i], i };
  });
  const details = (focus = '') => open('/nutrient', { name, date: selectedDay, sources: '1', focus });
  const series = Array.from({ length: 7 }, (_, i) => {
    const d = shiftDay(day, i - 6);
    return { day: d, value: totals(name, d).amount };
  });
  const values = series.flatMap((v) => v.value ?? []);
  const max = Math.max(0, ...values);
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  if (params.sources)
    return (
      <Page
        tag={name}
        title="Izvori unosa"
        sub={
          dateText(selectedDay) +
          ' · Poznati zbir ' +
          microText(name, recorded) +
          (progress ? ' · ' + progress.text + ' ' + progressLabel(target) : '')
        }
        fallback="/micros"
        footer={<Cta title="Nazad na pregled" icon="arrow-back" onPress={() => back('/micros')} />}
      >
        {sources
          .sort((a, b) => Number(b.title === params.focus) - Number(a.title === params.focus))
          .map(({ title, amount, items, i }) => (
            <Card key={title} hero={title === params.focus} style={dense}>
              <Title
                icon={i === 0 ? 'restaurant-outline' : i === 1 ? 'water-outline' : 'medkit-outline'}
                end={<Badge>{items.length ? microText(name, amount) : 'Bez unosa'}</Badge>}
              >
                {title}
              </Title>
              <View>
                {items.map(({ entry, fact, dose }, j) => {
                  const qty = dose
                    ? dose.time + ' · ' + doseText(dose)
                    : fmt(entry.quantity, 3) + ' ' + (entry.unit === 'portion' ? 'porc.' : entry.unit);
                  const url = fact?.url;
                  return (
                    <Row
                      key={entry.id}
                      first={!j}
                      name={entry.title}
                      detail={[qty, fact?.estimated ? 'Procena' : '', fact?.source]
                        .filter(Boolean)
                        .join(' · ')}
                      value={microText(name, fact?.amount ?? null)}
                      onPress={
                        url
                          ? () => void Linking.openURL(url).catch(() => fail('Izvor trenutno nije dostupan.'))
                          : undefined
                      }
                      tail={url ? <Icon name="open-outline" size={16} /> : null}
                    />
                  );
                })}
              </View>
            </Card>
          ))}
        {error ? <Notice>{error}</Notice> : null}
        <Hint>Nepoznata vrednost ne znači da ovog nutrijenta nema u namirnici.</Hint>
      </Page>
    );
  return (
    <Page
      title={name}
      tag={nutrientList.includes(name) ? 'Vitamini i minerali' : 'Nutritivne vrednosti'}
      right={
        <Link icon="flag-outline" onPress={() => set(true)}>
          Izmeni cilj
        </Link>
      }
      fallback="/micros"
      footer={<Cta title="Pregled svih izvora" icon="list-outline" onPress={() => details()} />}
    >
      <Card hero style={dense}>
        <Title
          icon="leaf-outline"
          end={progress ? <Badge>{progress.text + ' ' + progressLabel(target)}</Badge> : null}
        >
          {dateText(selectedDay)}
        </Title>
        <Metric unit={goal ? '/ ' + microText(name, goal) : unitFor(name)}>
          {recorded === null ? '–' : microNumber(recorded)}
        </Metric>
        {progress && goal && recorded !== null ? (
          <View
            accessibilityRole="progressbar"
            accessibilityLabel={'Dnevni unos · ' + name}
            accessibilityValue={{ min: 0, max: 100, now: progress.fraction * 100, text: progress.text }}
            testID="micro-progress"
            style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.track }}
          >
            <View
              testID="micro-progress-fill"
              style={{
                height: 8,
                flexDirection: 'row',
                width: (progress.fraction * 100 + '%') as `${number}%`,
              }}
            >
              {sources.map(({ i, amount }) =>
                amount && recorded > 0 ? (
                  <View key={i} style={{ flex: amount / recorded, backgroundColor: tint[i] }} />
                ) : null,
              )}
            </View>
          </View>
        ) : null}
        {progress?.above && recorded !== null && goal ? (
          <Hint>
            {microText(name, recorded - goal)} iznad {progressLabel(target)}.
          </Hint>
        ) : null}
        <View>
          {sources.map(({ title, i, items, amount }) => (
            <Row
              first={!i}
              key={title}
              name={title}
              value={items.length ? microText(name, amount) : 'Bez unosa'}
              tail={<View style={{ height: 10, width: 10, borderRadius: 5, backgroundColor: tint[i] }} />}
              onPress={() => details(title)}
            />
          ))}
        </View>
        <Hint>{t.count ? coverage(t) : 'Nema unosa za ovaj dan.'}</Hint>
        {name === 'Fluorid' || name === 'Natrijum' || !goal ? <Hint>{target.note}</Hint> : null}
      </Card>
      <Card style={dense}>
        <Title icon="analytics-outline" end={<Badge>{unitFor(name)}</Badge>}>
          Poslednjih 7 dana
        </Title>
        <View style={split}>
          <Hint>Dnevni prosek</Hint>
          <Label>{microText(name, avg)}</Label>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          {series.map(({ day: d, value }) => {
            const active = d === selectedDay;
            const label = ['Ned', 'Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub'][
              new Date(d + 'T12:00:00Z').getUTCDay()
            ];
            return (
              <Pressable
                key={d}
                accessibilityLabel={dateText(d) + ' · ' + microText(name, value)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => select(d)}
                style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}
              >
                <Label
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{ fontSize: 10, color: active ? colors.accent : colors.muted, maxWidth: '100%' }}
                >
                  {value === null
                    ? '–'
                    : value > 0 && value < 0.1
                      ? '<0,1'
                      : fmt(value, value >= 100 ? 0 : 1)}
                </Label>
                <View
                  style={{
                    height: value === null ? 1 : max ? Math.max(3, (80 * value) / max) : 3,
                    width: '57%',
                    borderRadius: 7,
                    backgroundColor: value === null ? colors.track : active ? colors.accent : colors.blue,
                    opacity: active ? 1 : 0.55,
                  }}
                />
                <Label
                  style={{
                    fontSize: 12,
                    fontWeight: active ? '700' : '400',
                    color: active ? colors.accent : colors.muted,
                  }}
                >
                  {label}
                </Label>
              </Pressable>
            );
          })}
        </View>
        <View style={split}>
          <Hint>{goal ? target.label + ' · ' + microText(name, goal) : target.label}</Hint>
          <Hint>{values.length} od 7 dana</Hint>
        </View>
      </Card>
      {forms[name] ? <Hint>{forms[name]}</Hint> : null}
      <Hint>
        Prosek obuhvata samo dane sa poznatim vrednostima. Dodirni dan za njegov zbir ili izvor za detalje.
      </Hint>
      {setting ? <GoalSheet name={name} total={t} target={target} close={() => set(false)} /> : null}
    </Page>
  );
}
