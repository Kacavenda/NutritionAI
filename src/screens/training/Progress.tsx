import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../state/AppProvider';
import { trainingNumber as fmt } from '../../domain/decimalInput';
import { useTraining } from '../../training/TrainingProvider';
import {
  dateWindow,
  difference,
  metrics,
  periods,
  results,
  sortedHistory,
  type Workout,
} from '../../training/model';
import { localDate, shiftDay } from '../../domain/summary';
import { fold } from '../../catalog/foods';
import { Card, IconButton, Label } from '../../components/ui';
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
  dayOrToday,
  open,
  split,
  dense,
  back,
  Metric,
} from '../../components/JournalUI';
import { blockMoves, comparisonDraft, selectedBlock } from '../../training/blocks';
import { Trend } from '../../components/Charts';

const descriptions = [
  'Najveće opterećenje',
  'Ukupno podignuto',
  'Procenjeni maksimum',
  'Najviše ponavljanja',
];
const signed = (n: number, precision = 1) => (n > 0 ? '+' : '') + fmt(n, precision);
const setsLabel = (n: number) =>
  n + (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? ' serije' : ' serija');
const displayDay = (day: string) =>
  dateText(day) + (day.slice(0, 4) === localDate().slice(0, 4) ? '' : ' ' + day.slice(0, 4) + '.');

function ExercisePicker({ names, select }: { names: string[]; select: (name: string) => void }) {
  const [query, search] = useState('');
  const matches = names.filter((n) => fold(n).includes(fold(query.trim())));
  return (
    <Panel>
      <Field label="Pretraži vežbe" value={query} onChangeText={search} placeholder="Naziv vežbe" />
      {matches.map((n, i) => (
        <Row name={n} key={n} first={!i} icon="barbell-outline" onPress={() => select(n)} />
      ))}
      {!matches.length ? <Hint>Nema takve vežbe u planu i dnevniku.</Hint> : null}
    </Panel>
  );
}

export function Progress({ analysis = false }: { analysis?: boolean }) {
  const { data, prepareQuestion } = useTraining();
  const { mode } = useApp();
  const params = useLocalSearchParams<{
    exercise?: string;
    metric?: string;
    days?: string;
    end?: string;
    match?: string;
    from?: string;
  }>();
  const today = localDate();
  const history = React.useMemo(() => sortedHistory(data.history), [data.history]);
  const sourceBlock = selectedBlock(data);
  const names = [
    ...new Set([
      ...(sourceBlock ? blockMoves(sourceBlock).map((m) => m.name) : []),
      ...data.blocks.flatMap((b) =>
        blockMoves(b)
          .filter((m) => m.results.length)
          .map((m) => m.name),
      ),
      ...history.flatMap((w) => w.moves.filter((m) => m.sets.length).map((m) => m.name)),
      ...Object.values(data.plan).flat(),
      ...data.custom,
    ]),
  ];
  const recommended = analysis
    ? data.blocks.flatMap(blockMoves).find((m) => m.results.length)?.name
    : undefined;
  const [pickedName, change] = useState(names.find((v) => v === params.exercise));
  const name = pickedName ?? recommended ?? names[0] ?? '';
  const [metric, choose] = useState(
    Math.max(
      0,
      metrics.findIndex((_, i) => String(i) === params.metric),
    ),
  );
  const [days, range] = useState<number>(periods.find((v) => String(v) === params.days) ?? 30);
  const [end, setEnd] = useState(() => (days ? dayOrToday(params.end) : today));
  const [picker, pick] = useState<'exercise' | 'filter'>();
  const [selected, select] = useState('');
  const [inHistory, setInHistory] = useState(false);
  const [limit, show] = useState(8);
  const constraint = metric === 0 ? 'reps' : metric === 3 ? 'kg' : undefined;
  const options = constraint
    ? [
        ...new Set(
          history.flatMap((w) =>
            w.moves.filter((m) => m.name === name).flatMap((m) => m.sets.map((s) => s[constraint])),
          ),
        ),
      ].sort((a, b) => a - b)
    : [];
  const [match, setMatch] = useState(options.find((v) => String(v) === params.match));
  const reset = () => {
    pick(undefined);
    select('');
    show(8);
  };
  const all = metric === 0 ? 'Sva ponavljanja' : 'Sve težine';
  const filter = (v: number) => fmt(v, 2) + (metric === 0 ? ' pon.' : ' kg');
  const unit = metric === 3 ? 'pon.' : 'kg';
  const amount = (v: number) => fmt(v, 2) + ' ' + unit;
  const info = descriptions[metric];
  const { from } = dateWindow(days, end);
  const comparison = constraint && match !== undefined ? { [constraint]: match } : {};
  const allResults = results(history, name, metric, { to: today, ...comparison });
  const series = allResults.filter((row) => (!from || row.day >= from) && row.day <= end);
  const previous = from ? allResults.filter((v) => v.day < from).at(-1) : undefined;
  const priorPeriod = from && previous && previous.day >= shiftDay(from, -days) ? previous : undefined;
  const movePeriod = (by: number) => {
    const target = shiftDay(end, by);
    setEnd(target > today ? today : target);
    reset();
  };
  const first = series[0],
    last = series.at(-1);
  const diff = difference(series);
  const day = series.find((v) => v.day === selected);
  const openWorkout = (w: Workout) => {
    const move = w.moves.findIndex((v) => v.name === name);
    const moveSets = w.moves[move].sets;
    const strongest = results([w], name, metric, comparison)[0].best;
    const best = moveSets.indexOf(strongest);
    open('/finish', {
      id: w.id,
      move: String(move),
      from: analysis ? 'analysis' : 'progress',
      ...(metric === 1 ? { volume: '1' } : {}),
      ...(best >= 0 && metric !== 1 ? { set: String(best) } : {}),
    });
  };
  const point = (date: string, inList = false) => {
    setInHistory(inList);
    const row = series.find((v) => v.day === date);
    if (!row) return;
    if (row.workouts.length === 1) {
      select('');
      openWorkout(row.workouts[0]);
    } else select(date);
  };
  const sessions = day ? (
    <View>
      <Title icon="barbell-outline" end={<Link onPress={() => select('')}>Zatvori</Link>}>
        {displayDay(day.day)}
      </Title>
      {day.workouts.map((w, i) => (
        <Row
          key={w.id}
          name={w.name}
          detail={
            'Trening ' +
            (day.workouts.length - i) +
            ' · ' +
            w.moves
              .find((m) => m.name === name)!
              .sets.filter((s) => day.sets.includes(s))
              .map((s) => fmt(s.kg, 2) + ' kg × ' + s.reps)
              .join(' / ')
          }
          onPress={() => openWorkout(w)}
        />
      ))}
    </View>
  ) : null;
  const next = () => {
    const target = analysis ? 'progress' : 'analysis';
    if (
      params.from === target &&
      params.exercise === name &&
      Number(params.metric) === metric &&
      Number(params.days) === days &&
      params.end === end &&
      (params.match ?? '') === String(match ?? '')
    )
      return back('/' + target);
    open('/' + target, {
      exercise: name,
      days: String(days),
      end,
      metric: String(metric),
      match: String(match ?? ''),
      from: analysis ? 'analysis' : 'progress',
    });
  };
  const blockDraft = analysis && mode === 'personal' ? comparisonDraft(data.blocks, name) : '';
  const compare = () => {
    prepareQuestion(blockDraft);
    open('/ai-modal', { training: '1' });
  };
  const ask = () => {
    if (!last && blockDraft) return compare();
    if (mode !== 'personal' || !last) return router.navigate('/ai');
    const condition = match === undefined ? '' : ' (' + filter(match) + ')';
    const points = [first, last]
      .filter((v, i) => !i || v !== first)
      .map((v) => {
        const set = fmt(v.best.kg, 2) + ' kg × ' + v.best.reps;
        const effort = v.best.rpe === null ? '' : ', RPE ' + fmt(v.best.rpe);
        const detail = metric === 1 ? setsLabel(v.sets.length) : set + effort;
        return displayDay(v.day) + ' · ' + amount(v.value) + ' (' + detail + ')';
      });
    prepareQuestion(
      name +
        ' · ' +
        info +
        condition +
        '. ' +
        points.join(', ') +
        '. Kako da protumačim ovaj rezultat i šta da pratim na sledećem treningu?',
    );
    open('/ai-modal', { training: '1' });
  };
  const summary =
    last && diff
      ? displayDay(first.day) +
        ' → ' +
        displayDay(last.day) +
        ' · ' +
        amount(first.value) +
        ' → ' +
        amount(last.value)
      : '';
  return (
    <Page
      keyboard
      tag={analysis ? 'Napredak u treningu' : 'Trend vežbe'}
      title={analysis ? 'AI analiza' : 'Napredak'}
      sub={name || 'Izaberi vežbu iz plana'}
      fallback="/training"
      right={
        <IconButton
          icon={picker === 'exercise' ? 'close' : 'options-outline'}
          label="Promeni vežbu"
          onPress={() => pick(picker === 'exercise' ? undefined : 'exercise')}
        />
      }
      footer={
        analysis ? (
          <Cta title="Pitaj asistenta" icon="chatbubble-ellipses-outline" onPress={ask} />
        ) : (
          <Cta title="AI analiza" icon="pulse" onPress={next} />
        )
      }
    >
      {!analysis && !picker && data.blocks.length ? (
        <Row
          first
          name="Analiza vežbe"
          detail="Rekordi, 1RM i volumen po blokovima"
          icon="trophy-outline"
          onPress={() =>
            open('/exercise-analysis', {
              ...(pickedName || match ? { exercise: name } : {}),
              ...(metric === 0 && match ? { reps: String(match) } : {}),
            })
          }
        />
      ) : null}
      {analysis && !picker && data.blocks.length ? (
        <Card style={dense}>
          <Title icon="grid-outline">Rezultati iz blokova</Title>
          {blockDraft ? (
            <>
              <Hint>{blockDraft.split('\n').slice(1).join('\n')}</Hint>
              <Hint>Pregledaj poruku pre slanja. Linkovi i komentari nisu uključeni.</Hint>
              <Link icon="pulse" onPress={compare}>
                Uporedi blokove sa AI
              </Link>
            </>
          ) : (
            <Hint>
              {mode === 'demo'
                ? 'Za poređenje otvori lični dnevnik.'
                : 'Za ovu vežbu nema popunjenih rezultata u tabelama. Planirane serije se ne računaju.'}
            </Hint>
          )}
          <Hint>Grafikon ispod prikazuje samo treninge iz dnevnika aplikacije.</Hint>
        </Card>
      ) : null}
      {picker === 'exercise' ? (
        <ExercisePicker
          names={names}
          select={(v) => {
            change(v);
            reset();
            setMatch(undefined);
          }}
        />
      ) : null}
      <Segments
        options={metrics}
        index={metric}
        choose={(i) => {
          if (i !== metric) {
            choose(i);
            reset();
            setMatch(undefined);
          }
        }}
      />
      <Segments
        options={['7 dana', '30 dana', '90 dana', 'Sve']}
        index={periods.findIndex((v) => v === days)}
        choose={(i) => {
          range(periods[i]);
          setEnd(today);
          reset();
        }}
      />
      <Card hero style={dense}>
        <Title
          icon={analysis ? 'pulse-outline' : 'trending-up-outline'}
          end={
            diff ? (
              <Badge good={diff.delta > 0}>
                {signed(diff.delta, 2)} {unit}
              </Badge>
            ) : null
          }
        >
          {info}
        </Title>
        {from && end < today ? (
          <Hint>
            {displayDay(from)} – {displayDay(end)}
          </Hint>
        ) : null}
        <View style={split}>
          {last ? <Metric unit={unit}>{fmt(last.value, 2)}</Metric> : null}
          {options.length ? (
            <Link icon="filter-outline" onPress={() => pick(picker === 'filter' ? undefined : 'filter')}>
              {match === undefined ? all : filter(match)}
            </Link>
          ) : null}
        </View>
        {picker === 'filter' ? (
          <View>
            <Hint>
              {metric === 0
                ? 'Uporedi težine za isti broj ponavljanja.'
                : 'Uporedi ponavljanja na istoj težini.'}
            </Hint>
            <Row
              name={all}
              label="Ukloni filter"
              onPress={() => {
                reset();
                setMatch(undefined);
              }}
            />
            {options.map((v) => (
              <Row
                name={filter(v)}
                label={match === v ? 'Izabrano ' + filter(v) : filter(v)}
                key={v}
                onPress={() => {
                  setMatch(v);
                  reset();
                }}
              />
            ))}
          </View>
        ) : null}
        {last ? (
          <Hint>
            {displayDay(last.day)}
            {diff?.percent != null ? ' · ' + signed(diff.percent) + '% od početka perioda' : ''}
          </Hint>
        ) : (
          <Hint>
            {days
              ? allResults.length
                ? 'Nema rezultata u ovom periodu.'
                : 'Nema rezultata za ovu vežbu.'
              : 'Potvrdi serije i završi trening da se pojave rezultati.'}
          </Hint>
        )}
        {series.length > 1 ? (
          <>
            <Trend
              title={info}
              key={[name, metric, days, match].join(':')}
              samples={series}
              unit={unit}
              hint="Izaberi tačku da otvoriš trening."
              onPoint={point}
            />
            <Hint>Dodirni tačku za pregled treninga.</Hint>
          </>
        ) : (
          <>
            {last ? <Hint>Za poređenje su potrebna dva dana sa rezultatima.</Hint> : null}
            {last ? (
              <Link icon="barbell-outline" onPress={() => point(last.day)}>
                Otvori trening
              </Link>
            ) : null}
            {days && (allResults.length > series.length || last) ? (
              <Link
                icon="calendar-outline"
                onPress={() => {
                  range(0);
                  setEnd(today);
                  reset();
                }}
              >
                Prikaži sve datume
              </Link>
            ) : (
              <Link icon="calendar-outline" onPress={() => router.dismissTo('/training')}>
                Otvori plan
              </Link>
            )}
          </>
        )}
        {!inHistory ? sessions : null}
        {from && (previous || end < today) ? (
          <View style={split}>
            {previous ? (
              <Link icon="chevron-back" onPress={() => movePeriod(-days)}>
                Prethodni period
              </Link>
            ) : null}
            {end < today ? (
              <Link icon="chevron-forward" onPress={() => movePeriod(days)}>
                Sledeći period
              </Link>
            ) : null}
          </View>
        ) : null}
      </Card>
      {analysis ? (
        <Card>
          <Title icon="analytics-outline">Šta se promenilo?</Title>
          <Label>{summary || 'Još nema dovoljno merenja za poređenje unutar perioda.'}</Label>
          {last && priorPeriod ? (
            <Hint>
              Poslednji rezultat u prethodnom periodu ({displayDay(priorPeriod.day)}) bio je{' '}
              {amount(priorPeriod.value)}. Razlika u odnosu na taj rezultat je{' '}
              {signed(last.value - priorPeriod.value, 2)} {unit}.
            </Hint>
          ) : null}
          <Hint>
            {
              [
                'Uporedi serije sa istim brojem ponavljanja i sličnim naporom (RPE).',
                'Obim je zbir težine pomnožene brojem ponavljanja za sve serije te vežbe u danu.',
                '1RM je procena po Eplijevoj formuli za najjaču seriju tog dana.',
                'Izaberi istu težinu za poređenje broja ponavljanja.',
              ][metric]
            }
          </Hint>
          <Hint>
            Rezultati su izračunati iz dnevnika na uređaju.{' '}
            {mode === 'personal' && last
              ? 'Pitanje sa rezultatima možeš da izmeniš pre slanja.'
              : 'Za savet otvori razgovor.'}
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
              .slice(-limit)
              .reverse()
              .map((row) => (
                <React.Fragment key={row.day}>
                  <Row
                    name={displayDay(row.day)}
                    icon="barbell-outline"
                    value={amount(row.value)}
                    detail={
                      setsLabel(row.sets.length) +
                      ' · ' +
                      (row.workouts.length > 1
                        ? row.workouts.length + ' treninga'
                        : fmt(row.best.kg, 2) +
                          ' kg × ' +
                          row.best.reps +
                          (row.best.rpe ? ' · RPE ' + fmt(row.best.rpe) : ''))
                    }
                    onPress={() => point(row.day, true)}
                  />
                  {inHistory && row.day === selected ? sessions : null}
                </React.Fragment>
              ))}
            {series.length > limit ? <Link onPress={() => show(limit + 16)}>Prikaži još</Link> : null}
            {!series.length ? <Hint>Još nema zabeleženih serija za izabrane uslove.</Hint> : null}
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
