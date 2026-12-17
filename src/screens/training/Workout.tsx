import React, { useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { exercises } from '../../catalog/exercises';
import { fold } from '../../catalog/foods';
import { weekDates } from '../../domain/summary';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import {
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
  fmt,
  Metric,
} from '../../components/JournalUI';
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
  return data.active ? (
    <Exercise key={data.active.id + '-' + data.active.active} workout={data.active} />
  ) : (
    <NoSession />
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
  const { colors } = useApp();
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const move = w.moves[w.active];
  const previous = React.useMemo(
    () => previousMove(data.history, w, move.name),
    [data.history, w, move.name],
  );
  const last = move.sets.at(-1) ?? previous?.sets.at(-1);
  const [kg, weight] = useState(last ? String(last.kg).replace('.', ',') : '');
  const [reps, count] = useState(String(last?.reps ?? parseInt(move.reps, 10)));
  const [rpe, effort] = useState(String(last?.rpe ?? move.rpe));
  const [error, fail] = useState('');
  const [editing, edit] = useState<number>();
  const [notes, showNotes] = useState(!!move.note);
  const selectSet = (i?: number) => {
    const row = i === undefined ? last : move.sets[i];
    edit(i);
    weight(row ? String(row.kg).replace('.', ',') : '');
    count(String(row?.reps ?? parseInt(move.reps, 10)));
    effort(row ? String(row.rpe ?? '').replace('.', ',') : String(move.rpe));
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
    const sets =
      editing === undefined ? [...move.sets, set] : move.sets.map((row, i) => (i === editing ? set : row));
    if (
      update({
        breakUntil: editing === undefined ? Date.now() + 90000 : w.breakUntil,
        moves: w.moves.map((m) => (m === move ? { ...m, sets } : m)),
      })
    ) {
      if (editing !== undefined && editing !== sets.length - 1) selectSet();
      edit(undefined);
      fail('');
    }
  };
  const undo = () =>
    update({
      moves: w.moves.map((m) => (m === move ? { ...m, sets: m.sets.slice(0, -1) } : m)),
      breakUntil: 0,
    });
  const reached = move.sets.length >= move.target;
  const done = () => open('/finish');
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
          {w.paused !== null ? (
            <Cta title="Nastavi trening" icon="play" onPress={() => save({ active: pause(w, Date.now()) })} />
          ) : editing !== undefined ? (
            <Cta title="Sačuvaj izmenu" icon="checkmark" onPress={submit} />
          ) : reached ? (
            <Cta
              title={next < w.moves.length ? 'Sledeća vežba' : 'Pregled treninga'}
              icon="chevron-forward"
              onPress={next < w.moves.length ? () => update({ active: next }) : done}
            />
          ) : (
            <Cta title="Potvrdi seriju" icon="checkmark" onPress={submit} />
          )}
        </View>
      }
    >
      <SourceRow current />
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
        <View style={split}>
          <Hint>Predlog</Hint>
          <Label>
            {move.target} × {move.reps} · RPE {move.rpe}
          </Label>
        </View>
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
            <Badge good={reached}>
              {move.sets.length} od {move.target}
            </Badge>
          }
        >
          Tvoje serije
        </Title>
        <View style={styles.row}>
          {['Serija', 'kg', 'Pon.', 'RPE'].map((t) => (
            <Label key={t} muted style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>
              {t}
            </Label>
          ))}
          <View style={{ width: 19 }} />
        </View>
        {move.sets.map((s, i) => (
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
        ))}
        {editing !== undefined ? (
          <View style={split}>
            <Hint>Izmena serije {editing + 1}</Hint>
            <Link onPress={() => selectSet()}>Odustani</Link>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {['Težina u kg', 'Ponavljanja', 'RPE'].map((l, i) => (
            <View key={l} style={{ flex: 1 }}>
              <Field
                label={l}
                keyboardType="decimal-pad"
                value={[kg, reps, rpe][i]}
                maxLength={7}
                onChangeText={[weight, count, effort][i]}
                placeholder={i === 0 ? 'kg' : '–'}
                style={{ textAlign: 'center', padding: 7 }}
              />
            </View>
          ))}
        </View>
        {reached && editing === undefined ? (
          <Button
            compact
            secondary
            title="Dodaj još jednu seriju"
            icon="add"
            disabled={w.paused !== null}
            onPress={submit}
          />
        ) : null}
        <View style={split}>
          <Link icon="create-outline" onPress={() => showNotes(!notes)}>
            {notes ? 'Sakrij belešku' : 'Beleška'}
          </Link>
          <Link onPress={() => open('/calc', { session: '1' })} icon="calculator-outline">
            Kalkulator
          </Link>
        </View>
        {notes ? (
          <Field
            label="Komentar za vežbu"
            multiline
            maxLength={900}
            value={move.note}
            onChangeText={(note) => update({ moves: w.moves.map((m) => (m === move ? { ...m, note } : m)) })}
          />
        ) : null}
        {move.sets.length && editing === undefined ? (
          <Link icon="arrow-undo-outline" onPress={undo}>
            Poništi seriju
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
        <Link icon="flag-outline" onPress={done}>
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
            key={m.name}
            icon="barbell-outline"
            value={m.sets.length + '/' + m.target}
            onPress={() => update({ active: i })}
          />
        ))}
      </Panel>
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
  return w ? <FinishView key={w.id} w={w} saved={!!id} /> : <NoSession />;
}
function FinishView({ w, saved }: { w: Workout; saved: boolean }) {
  const { data, save } = useTraining();
  const [discard, confirm] = useState(false);
  const params = useLocalSearchParams<{ move?: string; set?: string; volume?: string; from?: string }>();
  const fromChart = saved && (params.from === 'progress' || params.from === 'analysis');
  const m = (saved && w.moves[Number(params.move)]) || w.moves[w.active];
  const focus = fromChart ? m.sets[Number(params.set)] : undefined;
  const set = focus ?? m.sets.at(-1);
  const progress = (exercise: string) => {
    if (fromChart && exercise === m.name) return back('/' + params.from);
    open('/progress', { exercise, days: '0' });
  };
  const total = w.moves.reduce((n, e) => n + e.sets.length, 0);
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
        history: [{ ...w, minutes: Math.max(1, Math.round(elapsed(w, Date.now()) / 60)) }, ...data.history],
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
              {focus ? 'Serija ' + (Number(params.set) + 1) : 'Poslednja serija'} · {set.reps} ponavljanja
            </Hint>
          </>
        ) : (
          <Hint>Za ovu vežbu nema potvrđenih serija.</Hint>
        )}
        {!saved ? (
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
      <Panel>
        {w.moves.map((v, i) => (
          <Row
            key={v.name}
            name={v.name}
            icon="barbell-outline"
            first={!i}
            detail={[
              v.sets
                .map((s) => fmt(s.kg) + ' kg × ' + s.reps + (s.rpe ? ' · RPE ' + fmt(s.rpe) : ''))
                .join(' / ') || 'Bez serija',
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
        <Hint>Čuvaju se potvrđene serije i beleške na ovom uređaju. Tabela se ne menja.</Hint>
      </Card>
      {discard ? (
        <Card>
          <Label>Trening nema serija. Odbaci beleške i zatvori ga?</Label>
          <Button title="Odbaci trening" onPress={leave} />
          <Link onPress={() => confirm(false)}>Nastavi uređivanje</Link>
        </Card>
      ) : null}
      {!saved ? (
        <Link icon="play-outline" onPress={() => back('/session')}>
          Nastavi trening
        </Link>
      ) : null}
    </Page>
  );
}
