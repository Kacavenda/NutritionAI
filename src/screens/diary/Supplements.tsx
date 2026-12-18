import { markDose, scheduleFrom } from '../../domain/adherence';
import React, { useEffect, useState } from 'react';
import { AppState, Linking, Keyboard, Switch, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { findProducts, productById, matchProduct } from '../../catalog/supplementProducts';
import { foods, fold } from '../../catalog/foods';
import { localDate } from '../../domain/summary';
import { decimal } from '../../domain/journal';
import { dailyProgress } from '../../domain/microGoals';
import { useMicroGoals } from '../../state/useMicroGoals';
import { microDiary } from '../../domain/micronutrients';
import { forms, microText, trackedList, unitFor, type NutrientName } from '../../domain/nutrientNames';
import {
  routineList,
  doseText,
  doseUnits,
  convertDose,
  type CountUnit,
  type UnitWeights,
  type DoseUnit,
  doseValues,
  type Dose,
  type Routine,
  type NutrientValues,
} from '../../domain/supplements';
import { alertsSupported, setAlert } from '../../notifications/supplements';
import { useTraining } from '../../training/TrainingProvider';
import { useApp } from '../../state/AppProvider';
import {
  Page,
  Panel,
  Row,
  Title,
  Hint,
  Link,
  Cta,
  dense,
  split,
  open,
  Amount,
  Segments,
  dateText,
  Badge,
} from '../../components/JournalUI';
import { Button, Card, Label, Notice, Icon } from '../../components/ui';
import { Meter } from '../../components/Charts';
import { DiarySheet } from '../../components/DiarySheet';
import { Field } from '../../components/JournalControls';

const options = foods
  .filter((f) => f[6]?.source === 'tablet' || f[6]?.aliases?.includes('suplement'))
  .map((f) => f[0]);
const types = [
  'Magnezijum bisglicinat',
  'Elektroliti',
  'Kreatin',
  'Omega-3',
  'Protein u prahu',
  'Vitamin D3',
  'Vitamin K2',
  'Cink',
  'Multivitamini',
  'Pre treninga',
];
const hasLabel = (r: Routine | Dose) => Object.keys(r.values ?? {}).length > 0;
const done = () => router.dismissTo('/supplements');

function contribution(amount: number | null, goal: number | null) {
  const progress = dailyProgress(amount, goal);
  return progress ? ' · ' + progress.text : '';
}
export function DoseSheet({
  item,
  today,
  close,
  historical = false,
  scheduled = true,
}: {
  item: Routine;
  today: string;
  close: () => void;
  historical?: boolean;
  scheduled?: boolean;
}) {
  const { data, save } = useTraining();
  const goalFor = useMicroGoals(today);
  const existing = data.doses?.find((d) => d.date === today && d.id === item.id);
  const skipped = data.skippedDoses?.some((d) => d.date === today && d.id === item.id);
  const taken = !!existing || item.takenOn === today;
  const [editing, edit] = useState(!taken);
  const snapshot = existing ?? item;
  const [value, change] = useState(String(snapshot.quantity ?? 1));
  const [error, fail] = useState('');
  const quantity = Number(value.replace(',', '.'));
  const amounts = quantity > 0 && quantity <= 1e6 ? doseValues(snapshot, quantity) : {};
  const equivalent =
    snapshot.unit && snapshot.labelUnit && snapshot.unit !== snapshot.labelUnit
      ? convertDose(quantity, snapshot.unit, snapshot.labelUnit, snapshot.gramsPerUnit)
      : null;
  const apply = (undo: boolean | 'skip' = false) => {
    try {
      if (!historical && today !== localDate()) throw Error('Promenio se dan. Ponovo otvori raspored.');
      const count = undo ? null : decimal(value, 'Količina', false);
      if (save((c) => markDose(c, snapshot, today, undo === 'skip' ? 'skip' : count, localDate()))) close();
      else fail('Doza nije sačuvana.');
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Proveri količinu.');
    }
  };
  return (
    <DiarySheet title={editing ? snapshot.name : 'Uzeta doza'} close={close}>
      <Hint>
        {today === localDate() ? 'Danas' : dateText(today)} u {snapshot.time} ·{' '}
        {editing ? 'Planirano ' + doseText(item) : snapshot.name}
      </Hint>
      <Card hero style={dense}>
        {editing ? (
          <>
            <Label>Koliko si uzeo? ({snapshot.unit ?? 'doza'})</Label>
            <Amount
              label="Uzeta količina"
              value={value}
              change={(v) => {
                change(v);
                fail('');
              }}
            />
          </>
        ) : (
          <Title icon="checkmark-circle-outline">{doseText(snapshot)}</Title>
        )}
        {equivalent !== null ? (
          <Hint>Prema deklaraciji · {doseText({ unit: snapshot.labelUnit }, equivalent)}</Hint>
        ) : null}
        {trackedList
          .filter((n) => amounts[n] != null)
          .map((n) => (
            <View key={n} style={split}>
              <Label style={{ flexShrink: 1 }}>{n}</Label>
              <Label>{microText(n, amounts[n]!) + contribution(amounts[n]!, goalFor(n).value)}</Label>
            </View>
          ))}
        {!hasLabel(snapshot) ? <Hint>Bez podataka sa deklaracije. Čuva se samo uzeta doza.</Hint> : null}
      </Card>
      {(snapshot.values?.Energija != null || snapshot.values?.Proteini != null) && editing ? (
        <Hint>Potvrđena doza ulazi u dnevni zbir kalorija i makroa. Nemoj je ponovo dodavati kao hranu.</Hint>
      ) : null}
      {!editing ? (
        <View style={split}>
          <Link icon="create-outline" onPress={() => edit(true)}>
            Izmeni dozu
          </Link>
          {!historical && data.supplements?.some((r) => r.id === item.id) ? (
            <Link
              icon="time-outline"
              onPress={() => {
                close();
                open('/dose', { id: item.id });
              }}
            >
              Raspored
            </Link>
          ) : null}
        </View>
      ) : null}
      <Hint>
        {historical
          ? 'Menja se samo unos za ' + dateText(today) + '. Raspored ostaje isti.'
          : editing
            ? 'Menja se samo današnji unos. Raspored ostaje isti.'
            : 'Poništavanjem uklanjaš samo ovu dozu iz današnjeg zbira.'}
      </Hint>
      {error ? <Notice>{error}</Notice> : null}
      <Cta
        title={editing ? 'Potvrdi dozu' : 'Poništi unos'}
        icon={editing ? 'checkmark' : 'arrow-undo-outline'}
        onPress={() => apply(!editing)}
      />
      {scheduled ? (
        <Link icon="remove-circle-outline" onPress={() => apply(skipped ? true : 'skip')}>
          {skipped ? 'Poništi preskakanje' : 'Preskoči dozu'}
        </Link>
      ) : null}
    </DiarySheet>
  );
}
export default function Supplements() {
  const { data } = useTraining();
  const { colors } = useApp();
  const list = data.supplements ?? [];
  const [today, day] = useState(() => localDate());
  const [current, select] = useState<Routine>();
  const goalFor = useMicroGoals(today);
  useEffect(() => {
    const refresh = () => {
      const next = localDate();
      if (next !== today) {
        select(undefined);
        day(next);
      }
    };
    const timer = setInterval(refresh, 30000);
    const listener = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, [today]);
  const taken = list.filter((r) => r.takenOn === today).length;
  const removed = (data.doses ?? []).filter((d) => d.date === today && !list.some((r) => r.id === d.id));
  const totals = microDiary([], today, today, data.doses);
  const known = trackedList.filter((n) => totals(n).amount !== null);
  const missing = list.filter((r) => !hasLabel(r)).length;
  return (
    <Page
      title="Suplementi"
      right={
        <Link icon="calendar-outline" to="/adherence">
          Redovnost
        </Link>
      }
      tag="Ishrana"
      sub={dateText(today, true)}
      fallback="/nutrition"
      footer={<Cta title="Dodaj suplement" icon="add" to="/products" />}
    >
      <Card hero style={dense}>
        <Title
          icon="calendar-outline"
          end={
            <Badge>
              {taken} od {list.length}
            </Badge>
          }
        >
          Danas
        </Title>
        {list.length ? (
          <>
            <Meter amount={taken} goal={list.length} tint={colors.positive} />
            <View>
              {list.map((r, i) => {
                const checked = r.takenOn === today;
                const skipped = data.skippedDoses?.some((d) => d.date === today && d.id === r.id);
                const dose = data.doses?.find((d) => d.id === r.id && d.date === today);
                return (
                  <Row
                    key={r.id}
                    first={!i}
                    name={dose?.name ?? r.name}
                    detail={r.time + ' · ' + doseText(dose ?? r)}
                    icon={checked ? 'checkmark-circle' : 'ellipse-outline'}
                    label={
                      (checked ? 'Uzeta doza ' : skipped ? 'Preskočena doza ' : 'Označi kao uzeto ') +
                      r.name +
                      ' u ' +
                      r.time
                    }
                    tail={
                      checked ? (
                        <Label style={{ color: colors.positive }}>Uzeto</Label>
                      ) : skipped ? (
                        <Label muted>Preskočeno</Label>
                      ) : r.notify ? (
                        <Icon name="notifications-outline" />
                      ) : (
                        <View />
                      )
                    }
                    onPress={() => select(r)}
                  />
                );
              })}
            </View>
            <Hint>Dodirni suplement da potvrdiš ili ispraviš dozu.</Hint>
          </>
        ) : (
          <Hint>Dodaj prvi suplement i izaberi vreme za podsetnik.</Hint>
        )}
      </Card>
      {removed.length ? (
        <Card style={dense}>
          <Title icon="checkmark-circle-outline">Uzeto van rasporeda</Title>
          {removed.map((d) => (
            <Row
              key={d.id}
              name={d.name}
              detail={d.time + ' · ' + doseText(d)}
              label={'Uzeta doza ' + d.name + ' u ' + d.time}
              onPress={() => select({ ...d, notify: false, takenOn: today })}
            />
          ))}
          <Hint>Podsetnik je uklonjen. Dodirni dozu da je izmeniš ili poništiš.</Hint>
        </Card>
      ) : null}
      <Card style={dense}>
        <Title icon="leaf-outline" end={<Link to="/micros">Pregled</Link>}>
          Iz suplemenata
        </Title>
        {known.length ? (
          known.map((n) => (
            <Row
              key={n}
              name={n}
              detail={'Broj potvrđenih doza · ' + totals(n).available}
              value={microText(n, totals(n).amount) + contribution(totals(n).amount, goalFor(n).value)}
              onPress={() => open('/nutrient', { name: n, date: today })}
            />
          ))
        ) : (
          <Hint>Ovde se sabiraju vrednosti sa deklaracije kad potvrdiš dozu.</Hint>
        )}
      </Card>
      <Panel>
        <Row
          name="Moj raspored"
          first
          icon="options-outline"
          detail="Doze, vreme i podsetnici"
          to="/schedule"
        />
        <Row
          name="Moji proizvodi"
          icon="file-tray-full-outline"
          detail={
            list.length
              ? 'U rasporedu · ' + list.length + ' · Bez deklaracije · ' + missing
              : 'Izaberi proizvod ili dodaj svoj'
          }
          to="/products"
        />
      </Panel>
      {current ? (
        <DoseSheet
          scheduled={list.some((r) => r.id === current.id)}
          key={current.id + today}
          item={current}
          today={today}
          close={() => select(undefined)}
        />
      ) : null}
    </Page>
  );
}
export function Schedule() {
  const { data } = useTraining();
  const list = data.supplements ?? [];
  return (
    <Page
      title="Moj raspored"
      tag="Suplementi"
      fallback="/supplements"
      footer={<Cta title="Dodaj suplement" icon="add" to="/products" />}
    >
      <Panel hero>
        {list.length ? (
          list.map((r, i) => (
            <Row
              key={r.id}
              first={!i}
              icon="time-outline"
              name={r.name}
              detail={r.time + ' · ' + doseText(r) + (r.notify ? ' · Podsetnik uključen' : '')}
              label={'Izmeni ' + r.name + ' u ' + r.time}
              onPress={() => open('/dose', { id: r.id })}
            />
          ))
        ) : (
          <Hint>Još nema podsetnika.</Hint>
        )}
      </Panel>
      <Hint>Raspored i potvrđene doze čuvaju se na ovom uređaju.</Hint>
    </Page>
  );
}
export function Products() {
  const { data } = useTraining();
  const { mode, personal } = useApp();
  const [q, search] = useState('');
  const products = data.supplements ?? [];
  const names = [
    ...new Set([mode === 'personal' ? personal.ai.profile.supplement?.name : '', ...types, ...options]),
  ].filter(
    (n): n is string => !!n && fold(n).includes(fold(q)) && !products.some((r) => fold(r.name) === fold(n)),
  );
  const matches = products.filter((r) => fold(r.name).includes(fold(q)));
  const catalog = findProducts(q).filter((p) => !matches.some((r) => r.productId === p.id));
  return (
    <Page
      keyboard
      title="Moji proizvodi"
      tag="Suplementi"
      sub="Pretraži po nazivu, proizvođaču ili sastojku."
      fallback="/supplements"
      footer={<Cta title="Novi proizvod" icon="add" onPress={() => open('/dose', { name: q.trim() })} />}
    >
      <Card hero style={dense}>
        <Field label="Naziv ili proizvođač" value={q} onChangeText={search} maxLength={100} />
        {matches.length ? (
          matches.map((r) => (
            <Row
              key={r.id}
              name={r.name}
              icon="medical-outline"
              detail={doseText(r) + ' · ' + (hasLabel(r) ? 'Deklaracija' : 'Dodaj deklaraciju')}
              onPress={() => open('/dose', { copy: r.id })}
            />
          ))
        ) : (
          <Hint>
            {catalog.length
              ? 'Proveri pakovanje i porciju pre nego što sačuvaš raspored.'
              : 'Nema proizvoda sa tom deklaracijom. Proveri naziv ili dodaj svoj proizvod.'}
          </Hint>
        )}
        {catalog.map((p) => (
          <Row
            key={p.id}
            name={p.name}
            icon="medical-outline"
            detail={'Deklaracija · ' + doseText(p, p.basis)}
            onPress={() => open('/dose', { product: p.id })}
          />
        ))}
      </Card>
      {names.length ? (
        <Card style={dense}>
          <Title icon="list-outline">Dodaj po vrsti</Title>
          <View>
            {names.map((n, i) => (
              <Row name={n} key={n} first={!i} onPress={() => open('/dose', { name: n })} />
            ))}
          </View>
        </Card>
      ) : null}
      <Hint>
        Za drugu verziju proizvoda unesi vrednosti sa svog pakovanja. Izbor postojećeg proizvoda pravi novi
        termin.
      </Hint>
    </Page>
  );
}

const weightLabels = {
  Merica: 'Težina jedne merice',
  Kapsula: 'Težina jedne kapsule',
  Tableta: 'Težina jedne tablete',
};

function numericInput(n: number) {
  return String(Number(n.toFixed(8))).replace('.', ',');
}

export function DoseEditor() {
  const { data, save } = useTraining();
  const { mode, colors } = useApp();
  const goalFor = useMicroGoals();
  const {
    id,
    name: initial,
    copy,
    product,
  } = useLocalSearchParams<{ product?: string; id?: string; name?: string; copy?: string }>();
  const list = data.supplements ?? [];
  const edit = list.find((r) => r.id === id);
  const preset = productById(product);
  const base: (Partial<Routine> & { name: string }) | undefined =
    edit ??
    list.find((r) => r.id === copy) ??
    (preset ? { ...preset, productId: preset.id, quantity: undefined } : undefined);
  const original = productById(base?.productId);
  const [name, setName] = useState(base?.name ?? initial ?? '');
  const [clock, setClock] = useState(edit?.time ?? '09:00');
  const [notify, setNotify] = useState(edit?.notify ?? false);
  const [busy, wait] = useState(false);
  const [removing, remove] = useState(false);
  const [error, fail] = useState('');

  const defaultUnit =
    initial === 'Protein u prahu' || initial === 'Pre treninga'
      ? 'Merica'
      : initial === 'Kreatin'
        ? 'g'
        : initial === 'Elektroliti'
          ? 'Tableta'
          : 'Kapsula';
  const initialUnit = base?.unit ?? defaultUnit;
  const [unit, choose] = useState<DoseUnit>(initialUnit);
  const [labelUnit, setLabelUnit] = useState<DoseUnit>(base?.labelUnit ?? initialUnit);
  // Retain the original quantity while switching units, even if a weight is not known yet.
  const [input, setInput] = useState({
    unit: initialUnit,
    text: String(base?.quantity ?? (preset ? '' : 1)),
  });
  const [weights, setWeights] = useState<Partial<Record<CountUnit, string>>>(() => {
    const presetWeight = original?.scoopGrams ? { Merica: original.scoopGrams } : {};
    return Object.fromEntries(
      Object.entries({ ...presetWeight, ...base?.gramsPerUnit }).map(([u, g]) => [u, numericInput(g)]),
    );
  });
  const [basis, setBasis] = useState(String(base?.basis ?? 1));
  const [fields, setFields] = useState<Partial<Record<NutrientName, string>>>(() =>
    Object.fromEntries(Object.entries(base?.values ?? {}).map(([n, v]) => [n, String(v)])),
  );
  const [adding, add] = useState(false);
  const [q, search] = useState('');
  const active = trackedList.filter((n) => fields[n] != null);
  const supported = alertsSupported && mode === 'personal';
  const gramsPerUnit: UnitWeights = {};
  for (const key of doseUnits) {
    if (key === 'g') continue;
    const text = weights[key]?.trim().replace(',', '.');
    if (!text || !/^\d+(\.\d+)?$/.test(text)) continue;
    const weight = Number(text);
    if (weight > 0 && weight <= 1e6) gramsPerUnit[key] = weight;
  }
  const conversion = active.length > 0 && labelUnit !== unit;
  const weightFields = conversion ? [unit, labelUnit].filter((key): key is CountUnit => key !== 'g') : [];
  const entered = Number(input.text.replace(',', '.'));
  const converted = convertDose(entered, input.unit, unit, gramsPerUnit);
  const qty = input.unit === unit ? input.text : converted !== null ? numericInput(converted) : '';
  const count = Number(qty.replace(',', '.'));
  const labelCount = convertDose(count, unit, labelUnit, gramsPerUnit);
  const grams = convertDose(count, unit, 'g', gramsPerUnit);
  const protein = Number(fields.Proteini?.replace(',', '.'));
  const size = Number(basis.replace(',', '.'));
  const commit = async (deleting = false) => {
    if (busy) return;
    fail('');
    wait(true);
    Keyboard.dismiss();
    try {
      const id = edit?.id ?? randomUUID();
      const values: NutrientValues = {};
      if (!deleting)
        for (const n of active) {
          const amount = decimal(fields[n] ?? '', n);
          if (amount !== null) values[n] = amount;
        }
      if (!deleting && Object.keys(values).length) {
        for (const key of weightFields) {
          if (!gramsPerUnit[key])
            throw Error(weightLabels[key] + ' mora biti veća od nule. Unesi grame sa pakovanja.');
        }
      }
      if (!deleting && !count) throw Error('Unesi svoju dnevnu količinu.');
      if (!deleting && Object.keys(values).length && !size) throw Error('Unesi količinu sa deklaracije.');
      const productId = matchProduct(base?.productId, { unit, labelUnit, basis: size, name, values })?.id;
      const next = deleting
        ? list.filter((r) => r.id !== id)
        : routineList(list, {
            ...edit,
            productId,
            unit,
            labelUnit: Object.keys(values).length ? labelUnit : unit,
            gramsPerUnit: Object.keys(gramsPerUnit).length ? gramsPerUnit : undefined,
            values,
            quantity: decimal(qty, 'Dnevna doza', false)!,
            basis: Object.keys(values).length ? decimal(basis, 'Vrednosti na pakovanju za', false)! : 1,
            id,
            name,
            time: clock,
            notify: supported && notify,
            takenOn: edit?.takenOn,
          });
      const item = next.find((r) => r.id === id);
      if (item) doseValues(item);
      const schedule = supported && (edit?.notify || item?.notify);
      if (schedule) await setAlert(item ?? { ...edit!, notify: false });
      if (
        !save((c) => ({
          supplements: next,
          routineHistory: scheduleFrom(c.routineHistory, next, localDate()),
        }))
      ) {
        if (schedule) await setAlert(edit ?? { ...item!, notify: false });
        throw Error('Promena nije sačuvana. Proveri slobodan prostor na telefonu.');
      }
      done();
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Podsetnik nije sačuvan. Proveri dozvolu za obaveštenja.');
    } finally {
      wait(false);
    }
  };

  if ((product && !preset) || (id && !edit) || (copy && !base))
    return <Page title="Suplement nije u rasporedu" tag="Suplementi" fallback="/supplements" />;
  return (
    <Page
      keyboard
      title={base?.name || initial || 'Novi proizvod'}
      tag="Moj raspored"
      fallback="/supplements"
      footer={
        <View style={{ gap: 6 }}>
          {error ? <Notice>{error}</Notice> : null}
          <Cta
            title={busy ? 'Čuvam…' : edit ? 'Sačuvaj izmene' : 'Sačuvaj raspored'}
            icon="checkmark"
            disabled={busy || !name.trim() || removing}
            onPress={() => void commit()}
          />
        </View>
      }
    >
      <Card hero style={dense}>
        <Title icon="time-outline">Dnevna doza</Title>
        <Field
          label="Naziv suplementa"
          value={name}
          maxLength={100}
          editable={!busy}
          onChangeText={setName}
        />
        <Hint>Količina · {unit}</Hint>
        <Amount
          label="Dnevna doza"
          value={qty}
          change={(text) => {
            setInput({ unit, text });
            fail('');
          }}
        />
        <Segments
          options={[...doseUnits]}
          index={doseUnits.indexOf(unit)}
          choose={(i) => {
            const next = doseUnits[i];
            if (next === unit) return;
            if (!active.length) {
              setLabelUnit(next);
              setInput({ unit: next, text: qty });
            } else if (next !== input.unit) {
              const nextCount = convertDose(entered, input.unit, next, gramsPerUnit);
              if (nextCount !== null) setInput({ unit: next, text: numericInput(nextCount) });
              else if (!entered) setInput({ unit: next, text: '' });
            }
            choose(next);
            fail('');
          }}
        />
        {weightFields.map((key) => (
          <Field
            key={key}
            label={weightLabels[key]}
            suffix="g"
            keyboardType="decimal-pad"
            selectTextOnFocus
            placeholder="Unesi težinu u gramima"
            maxLength={12}
            value={weights[key] ?? ''}
            onChangeText={(text) => {
              setWeights((old) => ({ ...old, [key]: text }));
              fail('');
            }}
          />
        ))}
        {conversion ? (
          <View style={[split, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }]}>
            <Hint>Ukupno</Hint>
            <Label style={{ color: colors.positive, fontWeight: '600', flexShrink: 1 }}>
              {grams && labelCount
                ? doseText({ unit: 'g' }, grams) +
                  (Number.isFinite(protein) && fields.Proteini?.trim() && size > 0
                    ? ' · ' + microText('Proteini', (protein * labelCount) / size) + ' proteina'
                    : '')
                : '—'}
            </Label>
          </View>
        ) : null}
        <Field
          label="Vreme (HH:MM)"
          value={clock}
          editable={!busy}
          maxLength={5}
          selectTextOnFocus
          keyboardType="number-pad"
          onChangeText={(v) => {
            const digits = v.replace(/\D/g, '').slice(0, 4);
            setClock(digits.length > 2 ? digits.slice(0, -2) + ':' + digits.slice(-2) : digits);
            fail('');
          }}
        />
        {supported ? (
          <View style={split}>
            <View style={{ flex: 1, gap: 3 }}>
              <Label>Dnevni podsetnik</Label>
              <Hint>Po vremenu telefona, bez naziva na zaključanom ekranu.</Hint>
            </View>
            <Switch
              disabled={busy}
              accessibilityLabel="Dnevni podsetnik"
              value={notify}
              onValueChange={(v) => {
                setNotify(v);
                fail('');
              }}
              trackColor={{ true: colors.primary[0], false: colors.track }}
            />
          </View>
        ) : (
          <Hint>
            {mode === 'demo'
              ? 'Probni raspored je odvojen od tvog dnevnika.'
              : 'Obaveštenja možeš uključiti u aplikaciji na iPhone-u.'}
          </Hint>
        )}
      </Card>
      <Card style={dense}>
        <Title icon="reader-outline">Deklaracija</Title>
        {original ? (
          <Link
            icon="open-outline"
            onPress={() =>
              void Linking.openURL(original.url).catch(() => fail('Izvor trenutno nije dostupan.'))
            }
          >
            Izvor · {doseText(original, original.basis)}
          </Link>
        ) : null}
        {original ? (
          <Hint>Proveri da li se vrednosti poklapaju sa tvojim pakovanjem. Unesi količinu koju uzimaš.</Hint>
        ) : null}
        <Field
          label="Vrednosti na pakovanju za"
          keyboardType="decimal-pad"
          value={basis}
          onChangeText={setBasis}
          maxLength={10}
        />
        <Hint>
          {size > 0 ? doseText({ unit: labelUnit }, size) : labelUnit} ·{' '}
          {conversion
            ? 'Vrednosti sa deklaracije ostaju u izvornoj jedinici.'
            : 'Ista jedinica kao za dnevnu dozu.'}
        </Hint>
        {active.map((n) => {
          const value = Number(fields[n]?.replace(',', '.'));
          const valid =
            !!fields[n]?.trim() &&
            value >= 0 &&
            labelCount !== null &&
            size > 0 &&
            Number.isFinite((value * labelCount) / size);
          return (
            <View key={n} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Field
                  label={n + ' (' + unitFor(n) + ')'}
                  value={fields[n]}
                  maxLength={12}
                  keyboardType="decimal-pad"
                  onChangeText={(v) => setFields({ ...fields, [n]: v })}
                />
                <Link
                  label={'Ukloni ' + n}
                  icon="remove-circle-outline"
                  onPress={() => setFields({ ...fields, [n]: undefined })}
                >
                  Ukloni
                </Link>
              </View>
              {forms[n] ? <Hint>{forms[n]}</Hint> : null}
              {valid ? (
                <View style={split}>
                  <Hint>Za {doseText({ unit }, count)}</Hint>
                  <Label style={{ color: colors.positive }}>
                    {microText(n, (value * labelCount) / size) +
                      contribution((value * labelCount) / size, goalFor(n).value)}
                  </Label>
                </View>
              ) : null}
            </View>
          );
        })}
        <Link
          icon="add-circle-outline"
          onPress={() => {
            search('');
            add(true);
          }}
        >
          Dodaj nutrijent
        </Link>
      </Card>
      <Hint>Bez deklaracije možeš sačuvati podsetnik. Nepoznate vrednosti ostaju prazne.</Hint>
      {edit && !busy ? (
        removing ? (
          <>
            <Hint>
              Ukloni „{edit.name}“ iz rasporeda i isključi njegov podsetnik? Potvrđene doze ostaju sačuvane.
            </Hint>
            <Button title="Ukloni iz rasporeda" secondary compact onPress={() => void commit(true)} />
            <Link onPress={() => remove(false)}>Zadrži suplement</Link>
          </>
        ) : (
          <Link icon="trash-outline" onPress={() => remove(true)}>
            Ukloni suplement
          </Link>
        )
      ) : null}

      {adding ? (
        <DiarySheet title="Dodaj nutrijent" close={() => add(false)}>
          <Field label="Pretraga" value={q} onChangeText={search} placeholder="Nutrijent ili sastojak" />
          <View>
            {trackedList
              .filter((n) => !active.includes(n) && fold(n).includes(fold(q)))
              .map((n) => (
                <Row
                  key={n}
                  name={n}
                  value={unitFor(n)}
                  onPress={() => {
                    setFields({ ...fields, [n]: '' });
                    add(false);
                  }}
                />
              ))}
          </View>
        </DiarySheet>
      ) : null}
    </Page>
  );
}
