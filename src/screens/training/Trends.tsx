import React, { useState } from 'react';
import { View, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import { estimate, results, type Workout } from '../../training/model';
import { localDate, weekDates, shiftDay } from '../../domain/summary';
import { Card, Button, IconButton, Label, Notice } from '../../components/ui';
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
  dateText,
  open,
  split,
  dense,
  back,
  fmt,
  Metric,
  Amount,
} from '../../components/JournalUI';
import { Meter, Trend } from '../../components/Charts';

export function Log() {
  const { data } = useTraining();
  const start = weekDates(localDate())[0];
  const recent = data.history.filter((w) => w.day >= start),
    older = data.history.filter((w) => w.day < start);
  const total = Object.values(data.plan).filter((a) => a.length).length;
  const row = (w: Workout) => (
    <Row
      key={w.id}
      name={w.name}
      icon="barbell-outline"
      detail={dateText(w.day) + ' · ' + w.source}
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
          onPress={() => router.navigate('/training')}
        />
      }
      footer={<Cta title="Nedeljni pregled" icon="journal-outline" to="/recovery" />}
    >
      <Card hero style={dense}>
        <Title
          icon="calendar-outline"
          end={<Badge>{total ? recent.length + ' od ' + total : recent.length + ' završeno'}</Badge>}
        >
          Ova nedelja
        </Title>
        <Meter amount={recent.length} goal={total} />
        {data.active ? (
          <Row
            name={data.active.name}
            detail={dateText(data.active.day)}
            icon="barbell-outline"
            value="U toku"
            to="/session"
          />
        ) : null}
        {recent.map(row)}
        {!recent.length && !data.active ? <Hint>Nema završenih treninga ove nedelje.</Hint> : null}
      </Card>
      {older.length ? (
        <Card style={dense}>
          <Title icon="time-outline">Raniji treninzi</Title>
          {older.map(row)}
        </Card>
      ) : null}
      <Button
        secondary
        title="Pogledaj statistiku"
        icon="analytics-outline"
        onPress={() => open('/progress')}
      />
    </Page>
  );
}
export function Progress({ analysis = false }: { analysis?: boolean }) {
  const { data } = useTraining();
  const { mode } = useApp();
  const { exercise } = useLocalSearchParams<{ exercise?: string }>();
  const names = [
    ...new Set([
      ...(exercise ? [exercise] : []),
      ...data.history.flatMap((w) => w.moves.filter((m) => m.sets.length).map((m) => m.name)),
      ...Object.values(data.plan).flat(),
    ]),
  ];
  const [name, change] = useState(names[0] ?? '');
  const [metric, choose] = useState(0);
  const [picker, pick] = useState(false);
  const series = results(data.history, name, metric);
  const last = series.at(-1),
    first = series[0];
  const diff = last && series.length > 1 ? last.value - first.value : null;
  const info = ['Najveće opterećenje', 'Ukupno podignuto', 'Procenjeni maksimum'][metric];
  const next = () => open(analysis ? '/progress' : '/analysis', { exercise: name });
  const best = (i: number) =>
    series
      .at(i)
      ?.sets.slice()
      .sort((a, b) => b.kg - a.kg)[0];
  const comparable = best(0)?.reps === best(-1)?.reps && best(0)?.rpe != null && best(0)?.rpe === best(-1)?.rpe;
  return (
    <Page
      tag={analysis ? 'Napredak u treningu' : 'Trend vežbe'}
      title={analysis ? 'AI analiza' : 'Napredak'}
      sub={name || 'Izaberi vežbu iz plana'}
      fallback="/training"
      right={<IconButton icon="options-outline" label="Promeni vežbu" onPress={() => pick(!picker)} />}
      footer={
        analysis ? (
          <Cta
            title="Pitaj asistenta"
            icon="chatbubble-ellipses-outline"
            onPress={() => router.navigate('/ai')}
          />
        ) : (
          <Cta title="AI analiza" icon="pulse" onPress={next} />
        )
      }
    >
      {picker ? (
        <Panel>
          {names.map((n, i) => (
            <Row
              name={n}
              key={n}
              first={!i}
              icon="barbell-outline"
              onPress={() => {
                change(n);
                pick(false);
              }}
            />
          ))}
          <Link icon="add" to="/exercises">
            Izbor vežbi
          </Link>
        </Panel>
      ) : null}
      {!analysis ? <Segments options={['Težina', 'Obim', '1RM']} index={metric} choose={choose} /> : null}
      <Card hero>
        <Title
          icon={analysis ? 'pulse-outline' : 'trending-up-outline'}
          end={
            diff !== null ? (
              <Badge good={diff > 0}>
                {diff > 0 ? '+' : ''}
                {fmt(diff)} kg
              </Badge>
            ) : null
          }
        >
          {analysis ? name || 'Rezultati' : info}
        </Title>
        {last ? (
          <>
            <Metric unit="kg">{fmt(last.value)}</Metric>
            <Hint>
              {dateText(last.day)} · {info.toLowerCase()}
            </Hint>
          </>
        ) : (
          <Hint>Nema rezultata za ovu vežbu. Potvrdi serije i završi trening da se pojave u istoriji.</Hint>
        )}
        {series.length > 1 ? (
          <Trend title={info} key={name + metric} samples={series} unit="kg" />
        ) : (
          <Hint>Za poređenje su potrebna dva dana sa rezultatima.</Hint>
        )}
        {!last ? (
          <Link to="/log" icon="journal-outline">
            Otvori dnevnik
          </Link>
        ) : null}
      </Card>
      {analysis ? (
        <Card>
          <Title icon="analytics-outline">Šta se promenilo?</Title>
          <Label>
            {diff !== null && last
              ? 'Od ' +
                dateText(first.day) +
                ' do ' +
                dateText(last.day) +
                ' najveća težina se promenila sa ' +
                fmt(first.value) +
                ' na ' +
                fmt(last.value) +
                ' kg. ' +
                (comparable
                  ? 'Broj ponavljanja i RPE najteže serije su isti.'
                  : 'Proveri i broj ponavljanja i RPE pre poređenja.')
              : 'Još nema dovoljno merenja za poređenje.'}
          </Label>
          <Title icon="flag-outline">Šta još pratiti</Title>
          <Hint>
            Ocena napora i broj ponavljanja pomažu da uporediš serije. Prikazan je obračun iz dnevnika. Za savet
            otvori razgovor i navedi rezultate.
          </Hint>
          <Link icon="trending-up-outline" onPress={next}>
            Pogledaj rezultate
          </Link>
        </Card>
      ) : (
        <>
          <Card style={dense}>
            <Title icon="time-outline" end={<Link to="/log">Dnevnik</Link>}>
              Istorija
            </Title>
            {series
              .slice(-8)
              .reverse()
              .map((v) => (
                <Row
                  key={v.day}
                  name={dateText(v.day)}
                  detail={v.sets
                    .map((s) => s.reps + ' pon.' + (s.rpe ? ' · RPE ' + fmt(s.rpe) : ''))
                    .join(' / ')}
                  value={fmt(v.value) + ' kg'}
                  icon="barbell-outline"
                />
              ))}
            {!series.length ? <Hint>Još nema zabeleženih serija.</Hint> : null}
          </Card>
          <Link to="/calc" icon="calculator-outline">
            Kalkulator opterećenja
          </Link>
        </>
      )}
      {mode === 'demo' ? <Hint>Primer sa probnim rezultatima.</Hint> : null}
    </Page>
  );
}
export function Analysis() {
  return <Progress analysis />;
}
export function Recovery() {
  const { data, save } = useTraining();
  const [start, setStart] = useState(weekDates(localDate())[0]);
  const key = weekDates(localDate())[0];
  const saved = data.weeks[start];
  const [scores, set] = useState<number[]>(saved?.scores ?? Array(8).fill(0));
  const [note, comment] = useState(saved?.note ?? '');
  const [group, choose] = useState(0);
  const [err, fail] = useState('');
  const { colors } = useApp();
  const switchWeek = (date: string) => {
    setStart(date);
    set(data.weeks[date]?.scores ?? Array(8).fill(0));
    comment(data.weeks[date]?.note ?? '');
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
  const m = data.active?.moves[data.active.active];
  const [kg, weight] = useState(String(m?.sets.at(-1)?.kg ?? 100));
  const [reps, count] = useState('5');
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
        <Amount label="Težina" value={kg} change={weight} min={0} max={2000} step={2.5} />
        <Title icon="repeat">Ponavljanja</Title>
        <Amount label="Ponavljanja" value={reps} change={count} min={1} max={100} />
      </Card>
      <Card hero style={dense}>
        <Title icon="speedometer-outline">Procenjeni 1RM</Title>
        {ok ? (
          <>
            <Metric unit="kg">{fmt(max)}</Metric>
            {[90, 80, 70].map((p) => (
              <Row key={p} name={p + '% maksimuma'} value={fmt((max * p) / 100) + ' kg'} />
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
