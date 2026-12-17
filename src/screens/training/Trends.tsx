import React, { useState } from 'react';
import { View, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../state/AppProvider';
import { trainingNumber as fmt } from '../../domain/decimalInput';
import { useTraining } from '../../training/TrainingProvider';
import { estimate, planDate, sortedHistory, switchWorkout, type Workout } from '../../training/model';
import { localDate, weekDates, shiftDay } from '../../domain/summary';
import { Card, Button, IconButton, Label, Notice } from '../../components/ui';
import { Field } from '../../components/JournalControls';
import {
  Title,
  Page,
  Row,
  Link,
  dayOrToday,
  Hint,
  Badge,
  Cta,
  Segments,
  dateText,
  open,
  split,
  dense,
  back,
  Metric,
  Amount,
} from '../../components/JournalUI';
import { selectedBlock, hasVisibleRows } from '../../training/blocks';
import { sourceFor, syncWorkout } from '../../training/live';
import { Meter } from '../../components/Charts';

export function Log() {
  const { data, save } = useTraining();
  const restore = (w: Workout) => {
    const source = sourceFor(data, w);
    const target = source ? syncWorkout(w, source) : w;
    if (save((current) => switchWorkout(current, target))) open(target.moves.length ? '/session' : '/finish');
  };
  const { date } = useLocalSearchParams<{ date?: string }>();
  const day = planDate(date);
  const start = weekDates(day)[0];
  const end = shiftDay(start, 6);
  const current = weekDates(localDate())[0] === start;
  const history = sortedHistory(data.history);
  const recent = history.filter((w) => w.day >= start && w.day <= end);
  const older = history.filter((w) => w.day < start || w.day > end);
  const block = selectedBlock(data);
  const week = block?.weeks[block.week ?? 0];
  const total = Object.values(block ? (hasVisibleRows(week) ? (week?.days ?? {}) : {}) : data.plan).filter(
    (a) => a.length,
  ).length;
  const row = (w: Workout) => (
    <Row
      key={w.id}
      name={w.name}
      icon="barbell-outline"
      detail={
        dateText(w.day) +
        (w.day.slice(0, 4) === localDate().slice(0, 4) ? '' : ' ' + w.day.slice(0, 4)) +
        ' · ' +
        w.source
      }
      value={w.minutes + ' min'}
      onPress={() => open('/finish', { id: w.id })}
    />
  );
  return (
    <Page
      title="Dnevnik treninga"
      tag="Moji rezultati"
      sub={data.source?.name ?? 'Moj plan'}
      fallback="/training"
      right={
        <IconButton
          icon="calendar-outline"
          label="Nedeljni plan"
          onPress={() => router.dismissTo({ pathname: '/training', params: { date: day } })}
        />
      }
      footer={
        start > localDate() ? (
          <Cta
            title="Otvori plan"
            onPress={() => router.dismissTo({ pathname: '/training', params: { date: start } })}
          />
        ) : (
          <Cta
            title="Nedeljni pregled"
            icon="journal-outline"
            onPress={() => open('/recovery', { date: start })}
          />
        )
      }
    >
      <Card hero style={dense}>
        <Title
          icon="calendar-outline"
          end={<Badge>{total ? recent.length + ' od ' + total : recent.length + ' završeno'}</Badge>}
        >
          {current ? 'Ova nedelja' : dateText(start) + ' – ' + dateText(end)}
        </Title>
        <Meter amount={recent.length} goal={total} />
        {data.active && data.active.day >= start && data.active.day <= end ? (
          <Row
            name={data.active.name}
            detail={dateText(data.active.day)}
            icon="barbell-outline"
            value="U toku"
            to="/session"
          />
        ) : null}
        {recent.map(row)}
        {!recent.length ? <Hint>Nema završenih treninga u ovoj nedelji.</Hint> : null}
      </Card>
      {data.held?.length ? (
        <Card style={dense}>
          <Title icon="pause-outline">Pauzirani treninzi</Title>
          <Hint>Nastavi trening ili pregledaj sačuvane unose. Trenutni trening ostaje sačuvan.</Hint>
          {data.held.map((w) => (
            <Row
              key={w.id}
              name={w.name}
              detail={[w.source, w.planSlot, dateText(w.day)].filter(Boolean).join(' · ')}
              icon="barbell-outline"
              value={w.moves.length ? 'Nastavi' : 'Pregled'}
              onPress={() => restore(w)}
            />
          ))}
        </Card>
      ) : null}
      {older.length ? (
        <Card style={dense}>
          <Title icon="time-outline">{current ? 'Raniji treninzi' : 'Ostali treninzi'}</Title>
          {older.map(row)}
        </Card>
      ) : null}
      <Button
        secondary
        title="Pogledaj statistiku"
        icon="analytics-outline"
        onPress={() => open('/progress', end < localDate() ? { days: '7', end } : {})}
      />
    </Page>
  );
}
export { Progress, Analysis } from './Progress';

export function Recovery() {
  const { data, save } = useTraining();
  const { date } = useLocalSearchParams<{ date?: string }>();
  const key = weekDates(localDate())[0];
  const [start, setStart] = useState(weekDates(dayOrToday(date))[0]);
  const drafts = React.useRef<typeof data.weeks>({});
  const saved = data.weeks[start];
  const [scores, set] = useState<number[]>(saved?.scores ?? Array(8).fill(0));
  const [note, comment] = useState(saved?.note ?? '');
  const [group, choose] = useState(0);
  const [err, fail] = useState('');
  const { colors } = useApp();
  const switchWeek = (date: string) => {
    drafts.current[start] = { scores, note };
    const draft = drafts.current[date] ?? data.weeks[date];
    setStart(date);
    set(draft?.scores ?? Array(8).fill(0));
    comment(draft?.note ?? '');
    fail('');
  };
  const submit = () => {
    if (!note.trim() && !scores.some(Boolean)) return fail('Odaberi ocenu ili upiši napomenu.');
    if (save({ weeks: { ...data.weeks, [start]: { note, scores } } })) back('/training');
  };
  return (
    <Page
      keyboard
      title="Nedeljni pregled"
      tag="Oporavak"
      sub={dateText(start) + ' – ' + dateText(shiftDay(start, 6)) + ' · Ocene od 1 do 10'}
      fallback="/training"
      footer={
        <View>
          {err ? <Notice>{err}</Notice> : null}
          <Cta title="Sačuvaj pregled" icon="checkmark" onPress={submit} />
        </View>
      }
    >
      <Segments options={['Oporavak', 'Snaga']} index={group} choose={choose} />
      <Card hero>
        <Title icon={group ? 'barbell-outline' : 'heart-outline'}>
          {group ? 'U odnosu na prošlu nedelju' : 'Kako se osećaš?'}
        </Title>
        {(group
          ? ['Opšta snaga', 'Čučanj', 'Benč', 'Mrtvo dizanje']
          : ['Odmornost', 'Kvalitet sna', 'Stres', 'Motivacija']
        ).map((name, i) => {
          const pos = group * 4 + i,
            value = scores[pos];
          return (
            <View key={name} style={{ gap: 6 }}>
              <View style={split}>
                <Label style={{ fontWeight: '600' }}>{name}</Label>
                <Hint>{value || '–'}/10</Hint>
              </View>
              <View style={{ flexDirection: 'row', gap: 3 }}>
                {Array.from({ length: 10 }, (_, j) => (
                  <Pressable
                    key={j}
                    accessibilityRole="button"
                    accessibilityLabel={name + ' ' + (j + 1)}
                    accessibilityState={{ selected: value === j + 1 }}
                    onPress={() => set(scores.map((v, p) => (p === pos ? (v === j + 1 ? 0 : j + 1) : v)))}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: 10,
                      justifyContent: 'center',
                      alignItems: 'center',
                      backgroundColor:
                        value === j + 1 ? colors.primary[0] : j < value ? colors.focus : colors.subtle,
                    }}
                  >
                    <Label style={{ fontSize: 13, color: value === j + 1 ? colors.white : colors.text }}>
                      {j + 1}
                    </Label>
                  </Pressable>
                ))}
              </View>
            </View>
          );
        })}
        <Hint>
          {group
            ? 'Ocena 5 označava istu snagu kao prošle nedelje.'
            : 'Viša ocena stresa znači veće opterećenje.'}
        </Hint>
      </Card>
      <Card>
        <Field
          label="Napomena"
          placeholder="Ishrana, san ili izmene plana…"
          multiline
          maxLength={1500}
          value={note}
          onChangeText={comment}
        />
        <Hint>{saved ? 'Sačuvani pregled na ovom uređaju' : 'Novi pregled · na ovom uređaju'}</Hint>
      </Card>
      <View style={split}>
        <Link icon="chevron-back" onPress={() => switchWeek(shiftDay(start, -7))}>
          Ranije
        </Link>
        {start < key ? (
          <Link onPress={() => switchWeek(shiftDay(start, 7))} icon="chevron-forward">
            Sledeća nedelja
          </Link>
        ) : null}
      </View>
    </Page>
  );
}
export function Calculator() {
  const { data } = useTraining();
  const { session } = useLocalSearchParams<{ session?: string }>();
  const m = session ? data.active?.moves[data.active.active] : undefined;
  const [kg, weight] = useState(String(m?.sets.at(-1)?.kg ?? 100));
  const [reps, count] = useState(String(m?.sets.at(-1)?.reps ?? 5));
  const n = Number(reps),
    v = Number(kg.replace(',', '.'));
  const ok = v > 0 && v <= 2000 && n > 0 && n <= 100 && Number.isInteger(n);
  const max = estimate(v, n);
  return (
    <Page
      keyboard
      title="Kalkulator"
      tag="Procena snage"
      sub={m?.name ?? 'Proceni maksimalno opterećenje za jedno ponavljanje.'}
      fallback="/training"
      footer={
        <Cta title={m ? 'Nazad na trening' : 'Nazad'} icon="arrow-back" onPress={() => back('/training')} />
      }
    >
      <Card>
        <Title icon="barbell-outline">Težina u kg</Title>
        <Amount decimalPoint label="Težina" value={kg} change={weight} min={0} max={2000} step={2.5} />
        <Title icon="repeat">Ponavljanja</Title>
        <Amount label="Ponavljanja" value={reps} change={count} min={1} max={100} />
      </Card>
      <Card hero style={dense}>
        <Title icon="speedometer-outline">Procenjeni 1RM</Title>
        {ok ? (
          <>
            <Metric unit="kg">{fmt(max, 1)}</Metric>
            {[90, 80, 70].map((p) => (
              <Row key={p} name={p + '% maksimuma'} value={fmt((max * p) / 100, 1) + ' kg'} />
            ))}
          </>
        ) : (
          <Notice>Proveri težinu i broj ponavljanja.</Notice>
        )}
      </Card>
      <Hint>Procena po Eplijevoj formuli. Za jedno ponavljanje prikazuje se uneta težina.</Hint>
    </Page>
  );
}
