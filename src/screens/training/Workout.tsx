import React, { useEffect, useState } from 'react';
import { View, Pressable, Platform, Modal, ScrollView, Keyboard } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { exercises } from '../../catalog/exercises';
import { fold } from '../../catalog/foods';
import { weekDates } from '../../domain/summary';
import { useApp } from '../../state/AppProvider';
import { trainingNumber as fmt } from '../../domain/decimalInput';
import { useTraining } from '../../training/TrainingProvider';
import {
  coveredSets,
  planIndex,
  recordSet,
  skipSet,
  elapsed,
  planDate,
  moveFor,
  parseSet,
  pause,
  previousMove,
  type Workout,
} from '../../training/model';
import { Card, Label, Button, Icon, IconButton, Notice, styles } from '../../components/ui';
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
  dateText,
  open,
  split,
  dense,
  back,
  Metric,
} from '../../components/JournalUI';
import { useWriter } from '../../training/useLive';
import { sourceFor, weekFor, finishWorkout } from '../../training/live';
import {
  nextStep,
  openingLoad,
  loadChoice,
  stepFields,
  sourceLine,
  hasVisibleRows,
  selectedBlock,
} from '../../training/blocks';
import { SourceRow } from './Plan';

export function Exercises() {
  const { data, save } = useTraining();
  const { colors } = useApp();
  const { date, live } = useLocalSearchParams<{ date?: string; live?: string }>();
  const day = planDate(date);
  const index = weekDates(day).indexOf(day);
  const active = live ? data.active : undefined;
  const taken = active?.moves.map((m) => m.name) ?? [];
  const [chosen, setChosen] = useState<string[]>(active ? [] : (data.plan[index] ?? []));
  const [query, setQuery] = useState('');
  const [group, change] = useState(0);
  const [limit, more] = useState(15);
  const [custom, setCustom] = useState(data.custom);
  if (live && !active) return <NoSession />;
  const groups = ['Sve', 'Noge', 'Leđa', 'Grudi', 'Ruke', 'Ramena'];
  const items = [...custom.map((name) => [name, 'Moje']), ...exercises].filter(
    ([name, g]) => fold(name).includes(fold(query)) && (!group || g === groups[group]),
  );
  const toggle = (name: string) =>
    setChosen((old) => (old.includes(name) ? old.filter((item) => item !== name) : [...old, name]));
  const addCustom = () => {
    const name = query.trim();
    if (!name) return;
    setCustom([name, ...custom]);
    if (!chosen.includes(name)) toggle(name);
    change(0);
    setQuery('');
  };
  const submit = () => {
    if (active) {
      if (
        save({
          custom,
          active: {
            ...active,
            moves: [...active.moves, ...chosen.map((name, i) => moveFor(name, i + active.moves.length))],
          },
        })
      )
        back('/session');
    } else if (save({ custom, plan: { ...data.plan, [index]: chosen } })) back('/training');
  };
  return (
    <Page
      keyboard
      title="Izbor vežbi"
      tag="Biblioteka"
      sub={
        active
          ? 'Dodaj vežbe samo u započeti trening.'
          : dateText(day, true) + ' · nedeljni raspored se ponavlja.'
      }
      footer={
        <Cta
          title={
            (active ? 'Dodaj izabrane' : chosen.length ? 'Sačuvaj izbor' : 'Postavi dan odmora') +
            (chosen.length ? ' (' + chosen.length + ')' : '')
          }
          icon="checkmark"
          disabled={!!active && !chosen.length}
          onPress={submit}
        />
      }
    >
      <Field
        label="Pretraga"
        placeholder="Naziv vežbe"
        maxLength={80}
        value={query}
        onChangeText={(v) => {
          setQuery(v);
          more(15);
        }}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
        {groups.map((g, i) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: i === group }}
            key={g}
            onPress={() => {
              change(i);
              more(15);
            }}
            style={{
              paddingHorizontal: 11,
              minHeight: 44,
              justifyContent: 'center',
              borderRadius: 15,
              backgroundColor: i === group ? colors.focus : colors.glass,
            }}
          >
            <Label
              style={{ fontSize: 13, fontWeight: '600', color: i === group ? colors.accent : colors.muted }}
            >
              {g}
            </Label>
          </Pressable>
        ))}
      </View>
      {chosen.length ? <Hint>{chosen.join(' · ')}</Hint> : null}
      {query.trim() &&
      !exercises.some(([v]) => fold(v) === fold(query)) &&
      !custom.some((v) => fold(v) === fold(query)) ? (
        <Link onPress={addCustom} icon="add">
          Dodaj novu vežbu „{query.trim()}“
        </Link>
      ) : null}
      <Panel>
        {items.slice(0, limit).map(([name, g], i) => (
          <Row
            first={!i}
            key={name}
            name={name}
            detail={g}
            icon="barbell-outline"
            onPress={taken.includes(name) ? undefined : () => toggle(name)}
            tail={
              <Icon
                name={
                  chosen.includes(name) || taken.includes(name) ? 'checkmark-circle' : 'add-circle-outline'
                }
                color={taken.includes(name) ? colors.muted : colors.accent}
              />
            }
          />
        ))}
        {!items.length ? (
          <View style={{ paddingVertical: 18 }}>
            <Hint>Nema rezultata. Promeni filter ili upiši naziv nove vežbe.</Hint>
          </View>
        ) : null}
        {items.length > limit ? <Link onPress={() => more(limit + 20)}>Prikaži još vežbi</Link> : null}
      </Panel>
      <Hint>Za novu vežbu upiši naziv u pretragu. Možeš da izmeniš predložene serije tokom treninga.</Hint>
    </Page>
  );
}

const clock = (s: number) =>
  String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
export function Session() {
  const { data } = useTraining();
  const w = data.active;
  if (!w) return <NoSession />;
  const move = w.moves[w.active];
  const source = sourceFor(data, w);
  if (!move || (source && !hasVisibleRows(weekFor(source, w)))) return <NoVisibleExercise w={w} />;
  return <Exercise key={[w.id, w.active, move.name, move.steps?.[0]?.row].join('-')} workout={w} />;
}
function ResetButton({
  w,
  writer,
  fromReview = false,
}: {
  w: Workout;
  writer: ReturnType<typeof useWriter>;
  fromReview?: boolean;
}) {
  const { colors } = useApp();
  const [visible, show] = useState(false);
  const [error, fail] = useState('');
  const synced = Object.keys(w.sent ?? {}).length > 0;
  const count = [...w.moves, ...(w.unlisted ?? [])].reduce((n, m) => n + m.sets.length, 0);
  const close = () => {
    if (!writer.sending) show(false);
  };
  const run = async () => {
    fail('');
    try {
      await writer.reset();
      show(false);
      if (fromReview) router.dismissTo('/session');
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Reset nije potvrđen. Pokušaj ponovo.');
    }
  };
  return (
    <>
      <Button
        compact
        secondary
        icon="refresh"
        title="Resetuj trening"
        disabled={writer.sending}
        onPress={() => {
          Keyboard.dismiss();
          fail('');
          show(true);
        }}
      />
      <Modal visible={visible} animationType="fade" transparent onRequestClose={close}>
        <View
          accessibilityViewIsModal
          style={{
            flex: 1,
            backgroundColor: 'rgba(5,10,25,0.75)',
            justifyContent: 'center',
            alignItems: 'center',
            paddingHorizontal: 20,
            paddingVertical: 50,
          }}
        >
          <View style={{ maxHeight: '100%', width: '100%', maxWidth: 450 }}>
            <ScrollView
              contentContainerStyle={{
                gap: 14,
                padding: 20,
                backgroundColor: colors.surface,
                borderRadius: 22,
              }}
            >
              <Title icon="refresh">Resetuj samo ovaj trening?</Title>
              <Label style={{ fontWeight: '600' }}>
                {[w.source, w.planSlot].filter(Boolean).join(' · ')}
              </Label>
              <Hint>
                {w.name} · {dateText(w.day)} · {count}{' '}
                {count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14)
                  ? 'serije'
                  : 'serija'}
              </Hint>
              <Label>Obrisaćeš serije, beleške i vreme ovog treninga. Krećeš od prve vežbe.</Label>
              <Hint>
                {synced
                  ? 'U Google tabeli uklanjaju se potvrđeni rezultati i komentari ovog treninga. Kilaže u „Trener → LOAD“ brišu se samo ako servis potvrdi da ih je aplikacija upisala i da se nisu promenile.'
                  : 'Za ovaj trening nema potvrđenih upisa iz aplikacije. Reset se odnosi samo na telefon.'}
              </Hint>
              <Hint>Formule, trenerov plan i ostali treninzi ostaju sačuvani.</Hint>
              {error ? <Notice>{error}</Notice> : null}
              <Button title="Odustani" disabled={writer.sending} onPress={close} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Obriši i pokreni ponovo"
                disabled={writer.sending}
                onPress={() => void run()}
                style={{ alignItems: 'center', justifyContent: 'center', minHeight: 48 }}
              >
                <Label style={{ color: colors.warning, fontWeight: '600', textAlign: 'center' }}>
                  {writer.sending ? 'Proveravam podatke…' : 'Obriši i pokreni ponovo'}
                </Label>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}
function NoVisibleExercise({ w }: { w: Workout }) {
  const writer = useWriter(w);
  const { data } = useTraining();
  const hasBlock = !!selectedBlock(data);
  return (
    <Page
      title="Trening u toku"
      tag={w.source}
      fallback="/training"
      footer={
        w.moves.length || hasBlock ? (
          <Cta
            title={hasBlock ? 'Izaberi dan iz plana' : 'Otvori plan'}
            onPress={() => router.dismissTo('/training')}
          />
        ) : (
          <Cta title="Pregled i završetak" onPress={() => open('/finish')} />
        )
      }
    >
      <Hint>
        {w.moves.length
          ? 'Proveravam vidljive redove treninga.'
          : 'Trenutno nema vidljivih vežbi za ovaj dan.'}{' '}
        Sačuvane serije i beleške ostaju u dnevniku.
      </Hint>
      {writer.status ? <Hint>{writer.status}</Hint> : null}
      {!w.moves.length ? (
        hasBlock ? (
          <Link to="/finish">Pregled i završetak</Link>
        ) : (
          <Link to="/training">Otvori plan</Link>
        )
      ) : null}
    </Page>
  );
}
function NoSession() {
  return (
    <Page
      title="Trening u toku"
      tag="Moj plan"
      fallback="/training"
      footer={
        <Cta title="Otvori plan" icon="calendar-outline" onPress={() => router.navigate('/training')} />
      }
    >
      <Card hero>
        <Title icon="barbell-outline">Nema aktivnog treninga</Title>
        <Hint>Izaberi dan i vežbe u planu pa započni trening.</Hint>
      </Card>
    </Page>
  );
}
function Exercise({ workout: w }: { workout: Workout }) {
  const { data, save } = useTraining();
  const { colors, mode } = useApp();
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const move = w.moves[w.active];
  const writer = useWriter(w);
  const source = sourceFor(data, w);
  const sourceWeek = source && weekFor(source, w);
  const detail = w.origin && sourceWeek?.info?.[w.origin.day];
  const previous = React.useMemo(
    () => previousMove(data.history, w, move.name),
    [data.history, w, move.name],
  );
  const last = move.sets.at(-1) ?? previous?.sets.at(-1);
  const [editing, edit] = useState<number>();
  const covered = coveredSets(move);
  const slot = editing ?? covered;
  const skipped = move.skipped ?? [];
  const rows = new Map(move.sets.map((s, index) => [planIndex(move, index), s]));
  const fields = move.steps
    ? stepFields(move, slot)
    : [
        last ? String(last.kg) : '',
        String(last?.reps ?? parseInt(move.reps, 10)),
        String(last?.rpe ?? move.rpe ?? ''),
      ];
  const [typedKg, weight] = useState<string>();
  const [typedReps, count] = useState<string>();
  const [typedRpe, effort] = useState<string>();
  const kg = typedKg ?? fields[0],
    reps = typedReps ?? fields[1],
    rpe = typedRpe ?? fields[2];
  const fill = () => {
    weight(undefined);
    count(undefined);
    effort(undefined);
  };
  const [error, fail] = useState('');
  const selectSet = (i?: number) => {
    const row = i === undefined ? last : rows.get(i);
    edit(i);
    if (move.steps && (!row || i === undefined)) {
      fill();
      fail('');
      return;
    }
    weight(row ? String(row.kg) : '');
    count(String(row?.reps ?? parseInt(move.reps, 10)));
    effort(row ? String(row.rpe ?? '') : String(move.rpe ?? ''));
    fail('');
  };
  const update = (changes: Partial<Workout>) => save({ active: { ...w, ...changes } });
  const next = w.active + 1;
  const remaining = Math.max(0, Math.ceil((w.breakUntil - (w.paused ?? now)) / 1000));
  const submit = () => {
    const set = parseSet(kg, reps, rpe);
    if (!set) {
      fail('Upiši kg, ceo broj ponavljanja i RPE od 1 do 10 ili ga ostavi praznim.');
      return;
    }
    const { move: recorded, index } = recordSet(move, slot, set);
    const changed = {
      ...w,
      breakUntil: editing === undefined ? now + 90000 : w.breakUntil,
      moves: w.moves.map((m) => (m === move ? recorded : m)),
    };
    if (save({ active: changed })) {
      if (writer.enabled && move.steps) void writer.send(changed, 'set', index);
      if (move.steps) fill();
      else if (editing !== undefined && editing !== covered - 1) selectSet();
      edit(undefined);
      fail('');
    }
  };
  const skip = () => {
    if (editing !== undefined || writer.sending || w.paused !== null || covered >= move.target) return;
    if (update({ moves: w.moves.map((m) => (m === move ? skipSet(m) : m)) })) {
      Keyboard.dismiss();
      fill();
      fail('');
    }
  };
  const lastSkipped = skipped.includes(covered - 1);
  const undo = () => {
    const restored = lastSkipped
      ? { ...move, skipped: skipped.slice(0, -1) }
      : { ...move, sets: move.sets.slice(0, -1) };
    if (
      update({
        moves: w.moves.map((m) => (m === move ? restored : m)),
        breakUntil: lastSkipped ? w.breakUntil : 0,
      })
    ) {
      fill();
      fail('');
    }
  };
  const target = nextStep(move, slot);
  const reached = covered >= move.target;
  const isLast = covered >= move.target - 1 && (editing === undefined || editing === move.target - 1);
  const firstChoice = slot === 0 && openingLoad(target);
  const sendToSheet = writer.enabled && !!move.steps;
  const feedbackKey = 'exercise-' + move.steps?.[0]?.row;
  const feedbackPending =
    sendToSheet && reached && !!move.note.trim() && w.sent?.[feedbackKey]?.[0] !== move.note.trim();
  const done = () => open('/finish');
  const advance = async (action: () => void) => {
    if (writer.sending) return;
    if (feedbackPending && !(await writer.send(w, 'exercise'))) return;
    action();
  };
  const goNext = () => {
    if (next >= w.moves.length) return done();
    // A feedback request may have refreshed the workout and its receipts.
    save((current) =>
      current.active?.id === w.id &&
      current.active.active === w.active &&
      current.active.moves[next]?.name === w.moves[next].name
        ? { active: { ...current.active, active: next } }
        : undefined,
    );
  };
  return (
    <Page
      title={move.name}
      tag="Trening u toku"
      sub={'Vežba ' + (w.active + 1) + ' od ' + w.moves.length + ' · ' + dateText(w.day)}
      fallback="/training"
      backTitle="Nazad"
      keyboard
      right={
        <IconButton
          icon="list-outline"
          label="Dodaj vežbe"
          onPress={() => open('/exercises', { live: '1' })}
        />
      }
      footer={
        <View style={{ gap: 6 }}>
          {error ? <Notice>{error}</Notice> : null}
          {writer.sending ? (
            <Cta title="Proveravam upis…" disabled onPress={() => {}} />
          ) : w.paused !== null ? (
            <Cta title="Nastavi trening" icon="play" onPress={() => save({ active: pause(w, Date.now()) })} />
          ) : editing !== undefined ? (
            <Cta title="Sačuvaj izmenu" icon="checkmark" onPress={submit} />
          ) : reached ? (
            <Cta
              title={
                feedbackPending
                  ? 'Upiši belešku i nastavi'
                  : next < w.moves.length
                    ? 'Sledeća vežba'
                    : 'Pregled treninga'
              }
              icon="chevron-forward"
              onPress={() => void advance(goNext)}
            />
          ) : (
            <Cta title="Potvrdi seriju" icon="checkmark" onPress={submit} />
          )}
        </View>
      }
    >
      <SourceRow current />
      {move.steps ? (
        <View style={{ gap: 4 }}>
          <Hint>
            {writer.enabled
              ? 'Rezultat ide u „Klijent“, a kilaža i u prazan „Trener → LOAD“.'
              : 'Rezultat se čuva na telefonu.'}{' '}
            {writer.status}
          </Hint>
          {Platform.OS !== 'web' &&
          mode === 'personal' &&
          !writer.enabled &&
          source?.source.provider === 'Google Sheets' &&
          source.source.link &&
          !source.live ? (
            <Link icon="link" onPress={() => open('/mapping', { id: source.id })}>
              Podesi upis u tabelu
            </Link>
          ) : null}
          {writer.message ? <Hint>{writer.message}</Hint> : null}
          {detail?.notes ? <Hint>Trener · {detail.notes}</Hint> : null}
          {detail?.feedback ? <Hint>Klijent · {detail.feedback}</Hint> : null}
        </View>
      ) : null}
      <Card style={dense}>
        <Title
          icon="clipboard-outline"
          end={
            <Link
              label={w.paused === null ? 'Pauziraj trening' : 'Nastavi merenje vremena'}
              icon={w.paused === null ? 'pause' : 'play'}
              onPress={() => save({ active: pause(w, Date.now()) })}
            >
              {w.paused === null ? clock(elapsed(w, now)) : 'Nastavi'}
            </Link>
          }
        >
          Plan i prethodni rezultat
        </Title>
        {move.steps ? (
          <View style={{ gap: 4 }}>
            <Hint>
              {w.planSlot} · {target ? 'Serija ' + (slot + 1) : 'Plan završen'}
            </Hint>
            {move.steps.map((step, i) => (
              <Label key={i} muted={step !== target}>
                {sourceLine(step)}
              </Label>
            ))}
          </View>
        ) : (
          <View style={split}>
            <Hint>Predlog</Hint>
            <Label>
              {move.target} × {move.reps} · RPE {move.rpe}
            </Label>
          </View>
        )}
        <View style={split}>
          <Hint>Prošli put</Hint>
          <Label>
            {previous
              ? previous.sets.length +
                ' ser. · ' +
                fmt(previous.sets.at(-1)!.kg) +
                ' kg × ' +
                previous.sets.at(-1)!.reps
              : 'Bez merenja'}
          </Label>
        </View>
      </Card>
      <Card hero style={dense}>
        <Title
          icon="barbell-outline"
          end={
            <Badge good={move.sets.length >= move.target}>
              {move.sets.length} od {move.target}
            </Badge>
          }
        >
          Tvoje serije
        </Title>
        {covered > 0 ? (
          <View style={styles.row}>
            {['Serija', 'kg', 'Pon.', 'RPE'].map((t) => (
              <Label key={t} muted style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>
                {t}
              </Label>
            ))}
            <View style={{ width: 19 }} />
          </View>
        ) : null}
        {Array.from({ length: covered }, (_, i) => {
          const s = rows.get(i);
          if (!s)
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityState={{ selected: editing === i }}
                accessibilityLabel={'Popuni preskočenu seriju ' + (i + 1)}
                onPress={() => selectSet(i === editing ? undefined : i)}
                style={[styles.row, { minHeight: 44, borderTopWidth: 1, borderColor: colors.border }]}
              >
                <Label muted style={{ flex: 1, textAlign: 'center' }}>
                  {i + 1}
                </Label>
                <Label muted style={{ flex: 3, textAlign: 'center' }}>
                  Preskočena
                </Label>
                <Icon name="add" size={19} color={colors.accent} />
              </Pressable>
            );
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityState={{ selected: editing === i }}
              accessibilityLabel={'Izmeni seriju ' + (i + 1) + ', ' + fmt(s.kg) + ' kg × ' + s.reps}
              onPress={() => selectSet(i === editing ? undefined : i)}
              style={[
                styles.row,
                {
                  minHeight: 44,
                  borderTopWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: editing === i ? colors.focus : 'transparent',
                },
              ]}
            >
              {[i + 1, fmt(s.kg), s.reps, s.rpe === null ? '–' : fmt(s.rpe)].map((v, j) => (
                <Label key={j} style={{ flex: 1, textAlign: 'center' }}>
                  {v}
                </Label>
              ))}
              <Icon name="create-outline" size={19} color={colors.accent} />
            </Pressable>
          );
        })}
        {editing !== undefined ? (
          <View style={split}>
            <Hint>
              {skipped.includes(editing) ? 'Popuni seriju ' : 'Izmena serije '}
              {editing + 1}
            </Hint>
            <Link onPress={() => selectSet()}>Odustani</Link>
          </View>
        ) : null}
        {firstChoice ? <Hint>Raspon ({loadChoice(target)}) · Unesi početnu kilažu.</Hint> : null}
        {target?.awaitingLoad && editing === undefined ? (
          <View style={split}>
            <Hint>Čekam kilažu iz tabele.</Hint>
            <Link onPress={() => void writer.refresh(true)}>Osveži</Link>
          </View>
        ) : null}
        {!reached || editing !== undefined || !move.steps ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
            {['Težina u kg', 'Ponavljanja', 'RPE'].map((l, i) => (
              <View key={l} style={{ flex: 1, minWidth: 0 }}>
                <Field
                  label={l}
                  editable={!writer.sending}
                  decimalPoint={i !== 1}
                  keyboardType="number-pad"
                  value={[kg, reps, rpe][i]}
                  maxLength={7}
                  onChangeText={[weight, count, effort][i]}
                  placeholder={i === 0 ? 'kg' : '–'}
                  style={{ textAlign: 'center', padding: 7 }}
                />
              </View>
            ))}
          </View>
        ) : null}
        {!reached && editing === undefined && !writer.sending && w.paused === null ? (
          <Link icon="play-skip-forward-outline" onPress={skip}>
            Preskoči seriju
          </Link>
        ) : null}
        {reached && editing === undefined && !move.steps ? (
          <Button
            compact
            secondary
            title="Dodaj još jednu seriju"
            icon="add"
            disabled={w.paused !== null || writer.sending}
            onPress={submit}
          />
        ) : null}
        <View style={split}>
          <Link onPress={() => open('/calc', { session: '1' })} icon="calculator-outline">
            Kalkulator
          </Link>
        </View>
        {isLast ? (
          <>
            <Field
              label="Komentar za vežbu"
              placeholder="Kako je prošla vežba? (opciono)"
              editable={!writer.sending}
              multiline
              maxLength={900}
              value={move.note}
              onChangeText={(note) =>
                update({ moves: w.moves.map((m) => (m === move ? { ...m, note } : m)) })
              }
            />
            {feedbackPending ? (
              <Button
                secondary
                title="Upiši komentar u Klijent"
                disabled={!move.note.trim() || writer.sending}
                onPress={() => void writer.send(w, 'exercise')}
              />
            ) : null}
          </>
        ) : null}
        {sendToSheet && move.sets.length && editing === undefined && !writer.sending ? (
          <Link onPress={() => void writer.send(w, 'set', move.sets.length - 1)}>
            Ponovi upis poslednje serije
          </Link>
        ) : null}
        {covered > 0 && editing === undefined && !writer.sending ? (
          <Link icon="arrow-undo-outline" onPress={undo}>
            {lastSkipped
              ? 'Poništi preskakanje'
              : writer.enabled
                ? 'Poništi samo na telefonu'
                : 'Poništi seriju'}
          </Link>
        ) : null}
      </Card>
      <Card style={dense}>
        <Title
          icon="timer-outline"
          end={
            <Link
              onPress={() => update({ breakUntil: Math.max(w.paused ?? Date.now(), w.breakUntil) + 30000 })}
            >
              +30 s
            </Link>
          }
        >
          Pauza　{clock(remaining)}
        </Title>
      </Card>
      <View style={split}>
        <Link icon="flag-outline" onPress={() => void advance(done)}>
          Pregled i završetak
        </Link>
        <Link icon="add" onPress={() => open('/exercises', { live: '1' })}>
          Vežba
        </Link>
      </View>
      <Panel>
        {w.moves.map((m, i) => (
          <Row
            name={m.name}
            first={!i}
            key={i}
            icon="barbell-outline"
            value={m.sets.length + '/' + m.target}
            detail={m.skipped?.length ? 'Preskočeno ' + m.skipped.length : undefined}
            onPress={() =>
              void advance(() =>
                save((cur) =>
                  cur.active?.id === w.id && cur.active.moves[i]?.name === m.name
                    ? { active: { ...cur.active, active: i } }
                    : undefined,
                ),
              )
            }
          />
        ))}
      </Panel>
      <ResetButton w={w} writer={writer} />
    </Page>
  );
}

export function Finish() {
  const { data } = useTraining();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const w = id ? data.history.find((item) => item.id === id) : data.active;
  if (id && !w)
    return (
      <Page
        title="Trening nije pronađen"
        tag="Dnevnik"
        fallback="/log"
        footer={<Cta title="Otvori dnevnik" icon="journal-outline" onPress={() => router.replace('/log')} />}
      >
        <Hint>Izabrani trening nije dostupan u ovom dnevniku.</Hint>
      </Page>
    );
  const source = w && sourceFor(data, w);
  if (!id && w && source && w.moves.length && !hasVisibleRows(weekFor(source, w)))
    return <NoVisibleExercise w={w} />;
  return w ? <FinishView key={w.id} w={w} saved={!!id} /> : <NoSession />;
}
function FinishView({ w, saved }: { w: Workout; saved: boolean }) {
  const { data, save } = useTraining();
  const [discard, confirm] = useState(false);
  const writer = useWriter(w);
  const params = useLocalSearchParams<{ move?: string; set?: string; volume?: string; from?: string }>();
  const fromChart = saved && (params.from === 'progress' || params.from === 'analysis');
  const m = (saved && w.moves[Number(params.move)]) || w.moves[w.active];
  const focus = fromChart ? m?.sets[Number(params.set)] : undefined;
  const set = focus ?? m?.sets.at(-1);
  const progress = (exercise: string) => {
    if (fromChart && exercise === m.name) return back('/' + params.from);
    open('/progress', { exercise, days: '0' });
  };
  const recorded = [...w.moves, ...(w.unlisted ?? [])];
  const total = recorded.reduce((n, e) => n + e.sets.length, 0);
  const update = (change: Partial<Workout>) => save({ active: { ...w, ...change } });
  const showLog = () => {
    // A finished session must not reappear underneath the log on back navigation.
    if (router.canDismiss()) router.dismissAll();
    open('/log', { date: w.day });
  };
  const finish = () => {
    if (!total) {
      confirm(true);
      return;
    }
    if (
      save({
        active: undefined,
        history: [finishWorkout(w, Math.max(1, Math.round(elapsed(w, Date.now()) / 60))), ...data.history],
      })
    )
      showLog();
  };
  const leave = () => {
    if (save({ active: undefined })) showLog();
  };
  return (
    <Page
      title="Pregled treninga"
      tag={saved ? 'Dnevnik' : 'Završetak'}
      sub={dateText(w.day) + ' · ' + w.name}
      keyboard
      fallback="/log"
      footer={
        saved ? (
          <Cta
            title={
              fromChart
                ? params.from === 'analysis'
                  ? 'Nazad na analizu'
                  : 'Nazad na napredak'
                : 'Prikaži napredak'
            }
            icon="analytics-outline"
            onPress={() => progress(m.name)}
          />
        ) : (
          <Cta title={total ? 'Završi trening' : 'Otkaži prazan trening'} icon="checkmark" onPress={finish} />
        )
      }
    >
      <Panel>
        <Row
          first
          name={w.source}
          detail="Dnevnik na ovom uređaju"
          icon="grid-outline"
          onPress={() => open('/sync', saved ? { id: w.id } : {})}
        />
      </Panel>
      {m ? (
        <Card hero>
          <Title icon="barbell-outline" end={<Badge>Ukupno serija · {total}</Badge>}>
            {m.name}
          </Title>
          {fromChart && params.volume === '1' ? (
            <>
              <Metric unit="kg">
                {fmt(
                  m.sets.reduce((sum, item) => sum + item.kg * item.reps, 0),
                  2,
                )}
              </Metric>
              <Hint>Obim vežbe na ovom treningu · ukupno serija {m.sets.length}</Hint>
            </>
          ) : set ? (
            <>
              <View style={split}>
                <Metric unit="kg">{fmt(set.kg, 2)}</Metric>
                <Badge>RPE {set.rpe === null ? '–' : fmt(set.rpe)}</Badge>
              </View>
              <Hint>
                {focus ? 'Serija ' + (planIndex(m, Number(params.set)) + 1) : 'Poslednja serija'} · {set.reps}{' '}
                ponavljanja
              </Hint>
            </>
          ) : (
            <Hint>Za ovu vežbu nema potvrđenih serija.</Hint>
          )}
          {!saved && coveredSets(m) >= m.target ? (
            <Field
              label="Komentar za vežbu"
              multiline
              value={m.note}
              onChangeText={(note) => update({ moves: w.moves.map((v) => (v === m ? { ...v, note } : v)) })}
              maxLength={900}
              placeholder="Kako je prošla poslednja serija?"
            />
          ) : null}
        </Card>
      ) : (
        <Hint>Nema vidljivih vežbi za ovaj dan.</Hint>
      )}
      {w.unlisted?.length ? (
        <Hint>U dnevniku ostaju i tvoji unosi za vežbe koje više nisu u planu.</Hint>
      ) : null}
      <Panel>
        {w.moves.map((v, i) => (
          <Row
            key={i}
            name={v.name}
            icon="barbell-outline"
            first={!i}
            detail={[
              v.sets
                .map((s) => fmt(s.kg) + ' kg × ' + s.reps + (s.rpe ? ' · RPE ' + fmt(s.rpe) : ''))
                .join(' / ') || 'Bez serija',
              v.skipped?.length ? 'Preskočeno ' + v.skipped.length : '',
              v.note,
            ]
              .filter(Boolean)
              .join(' · ')}
            onPress={
              saved
                ? () => progress(v.name)
                : () => {
                    if (update({ active: i })) back('/session');
                  }
            }
          />
        ))}
      </Panel>
      <Card>
        {saved ? (
          <>
            <Title icon="chatbox-outline">Komentar za trening</Title>
            <Hint>{w.note || 'Nema komentara.'}</Hint>
          </>
        ) : (
          <Field
            label="Komentar za trening"
            value={w.note}
            onChangeText={(note) => update({ note })}
            multiline
            maxLength={1500}
            placeholder="Osećaj, tempo ili izmene plana"
          />
        )}
        {!saved && m && writer.enabled ? (
          <>
            <Button
              secondary
              title="Upiši komentar dana u Klijent"
              onPress={() => void writer.send(w, 'day')}
              disabled={!w.note.trim() || writer.sending}
            />
            {m.steps && coveredSets(m) >= m.target && m.note.trim() ? (
              <Button
                secondary
                title="Upiši komentar vežbe u Klijent"
                onPress={() => void writer.send(w, 'exercise')}
                disabled={writer.sending}
              />
            ) : null}
            <Hint>
              {writer.message ||
                'Za upis beleške u tabelu potvrdi je iznad. Završetak čuva dnevnik na telefonu.'}
            </Hint>
          </>
        ) : (
          <Hint>Potvrđene serije i beleške čuvaju se u dnevniku na ovom uređaju.</Hint>
        )}
      </Card>
      {discard ? (
        <Card>
          <Label>Trening nema serija. Odbaci beleške i zatvori ga?</Label>
          <Button title="Odbaci trening" onPress={leave} />
          <Link onPress={() => confirm(false)}>Nastavi uređivanje</Link>
        </Card>
      ) : null}
      <ResetButton w={w} writer={writer} fromReview />
      {!saved ? (
        <Link icon="play-outline" onPress={() => back('/session')}>
          Nastavi trening
        </Link>
      ) : null}
    </Page>
  );
}
