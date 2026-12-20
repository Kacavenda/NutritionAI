import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { DiarySheet } from '../../components/DiarySheet';
import { Field } from '../../components/JournalControls';
import { back, Badge, Cta, dense, Hint, Link, Row, Segments, split } from '../../components/JournalUI';
import { BackLink, Card, Icon, Label, Screen, styles } from '../../components/ui';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import { exerciseKey, repLabel, shortBlock } from '../../training/comparison';
import {
  analyzeExercises,
  exerciseLibrary,
  type AnalysisFilter,
  type AnalysisMode,
} from '../../training/exerciseAnalysis';
import { ExerciseResults, Highlights } from './ExerciseResults';
import BlockGrid from './BlockGrid';

const modes: AnalysisMode[] = ['records', 'max', 'volume'];

function selection(raw?: string): string[] | undefined {
  if (!raw) return;
  try {
    const ids = JSON.parse(raw);
    if (Array.isArray(ids) && ids.length && ids.every((id) => typeof id === 'string')) return ids;
  } catch {
    return;
  }
}

function Repetitions({
  options,
  value,
  choose,
}: {
  options: number[];
  value: number;
  choose: (n: number) => void;
}) {
  const { colors } = useApp();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
      {options.map((n) => (
        <Pressable
          key={n}
          accessibilityRole="button"
          accessibilityLabel={repLabel(n)}
          accessibilityState={{ selected: n === value }}
          onPress={() => choose(n)}
          style={({ pressed }) => ({ flexGrow: 1, flexBasis: 44, opacity: pressed ? 0.65 : 1 })}
        >
          <LinearGradient
            colors={n === value ? colors.primary : [colors.subtle, colors.subtle]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0.5 }}
            style={{ alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: 12 }}
          >
            <Label
              style={{ fontWeight: '600', fontSize: 14, color: n === value ? colors.white : colors.muted }}
            >
              {n}×
            </Label>
          </LinearGradient>
        </Pressable>
      ))}
    </View>
  );
}

function BlockPicker({
  title,
  available,
  selected,
  close,
  apply,
}: {
  title: string;
  available: string[];
  selected: string[];
  close: () => void;
  apply: (ids: string[]) => void;
}) {
  const { data } = useTraining();
  const [draft, pick] = useState(selected);
  const ids = data.blocks.map((b) => b.id);
  const chosen = ids.filter((id) => draft.includes(id));
  return (
    <DiarySheet title="Izbor blokova" close={close}>
      <View style={split}>
        <Label muted style={{ flex: 1 }}>
          {title}
        </Label>
        <Badge>
          {chosen.length} od {ids.length}
        </Badge>
      </View>
      <View style={split}>
        <Link onPress={() => pick(ids)}>{'Izaberi sve · ' + ids.length}</Link>
        {available.length ? (
          <Link onPress={() => pick(available)}>{'Sa rezultatima · ' + available.length}</Link>
        ) : (
          <Hint>Bez rezultata</Hint>
        )}
      </View>
      <BlockGrid blocks={data.blocks} selected={chosen} choose={pick} withResults={available} />
      <View style={split}>
        <Hint>Bledi brojevi · bez rezultata</Hint>
        <Link onPress={() => pick([])}>Poništi</Link>
      </View>
      <Cta title="Primeni izbor" icon="checkmark" disabled={!chosen.length} onPress={() => apply(chosen)} />
      {data.blockFolders?.map((f) =>
        f.blockIds.length ? (
          <Link key={f.id} icon="folder-outline" onPress={() => pick(f.blockIds)}>
            {f.name}
          </Link>
        ) : null,
      )}
    </DiarySheet>
  );
}

export default function ExerciseAnalysis() {
  const {
    data: { blocks },
  } = useTraining();
  const { colors } = useApp();
  const params = useLocalSearchParams<{ exercise?: string; ids?: string; reps?: string }>();
  const [mode, setMode] = useState<AnalysisMode>('records');
  const [ids, setIds] = useState(() => selection(params.ids));
  const [chosen, choose] = useState(params.exercise ?? '');
  const [requested, setReps] = useState(Number(params.reps) || 4);
  const [bySets, setBySets] = useState(false);
  const [whole, setWhole] = useState(false);
  const [picker, show] = useState<'exercise' | 'blocks'>();
  const [query, search] = useState('');
  const options = useMemo(() => exerciseLibrary(blocks), [blocks]);
  const chosenKey = exerciseKey(chosen);
  const current = options.find((o) => exerciseKey(o.name) === chosenKey) ?? options[0];
  const volume = mode === 'volume';
  const exercise = whole && volume ? null : current?.name;
  const name = exercise ?? 'Sve vežbe';
  const fromComparison = Number(params.reps);
  const logged = current?.reps ?? [];
  // Preserve an explicit filter from the comparison even if that rep count was only planned.
  const repetitions =
    Number.isInteger(fromComparison) &&
    fromComparison > 0 &&
    current &&
    exerciseKey(current.name) === exerciseKey(params.exercise ?? '') &&
    !logged.includes(fromComparison)
      ? [...logged, fromComparison].sort((a, b) => a - b)
      : logged;
  const reps = repetitions.includes(requested) ? requested : (repetitions[0] ?? 0);
  const filter = useMemo<AnalysisFilter>(
    () => ({ exercise, mode, reps, bySets: volume && bySets }),
    [exercise, mode, reps, volume, bySets],
  );
  const analysis = useMemo(() => analyzeExercises(blocks, filter, ids), [blocks, filter, ids]);
  const selected = blocks.filter((b) => !ids || ids.includes(b.id));
  const numbers = selected.map((b) => Number(shortBlock(b))).sort((a, b) => a - b);
  const contiguous = numbers.length > 1 && numbers.every((n, i) => n === numbers[0] + i);
  const label = contiguous
    ? 'Blokovi ' + numbers[0] + '–' + numbers.at(-1)
    : selected.length === 1
      ? selected[0].source.name
      : 'Izbor · ' + selected.length;
  const matches = (s: string) => exerciseKey(s).includes(exerciseKey(query));
  const names = options.filter((o) => matches(o.name));
  const close = () => show(undefined);
  return (
    <Screen standalone contentStyle={{ gap: 12 }}>
      <View style={split}>
        <BackLink title="Nazad" onPress={() => back('/progress')} />
        {blocks.length ? (
          <Link icon="grid-outline" label="Izaberi blokove" onPress={() => show('blocks')}>
            {label}
          </Link>
        ) : null}
      </View>
      <View style={{ gap: 4 }}>
        <Label style={[styles.eyebrow, { color: colors.accent }]}>TRENING · NAPREDAK</Label>
        <Label accessibilityRole="header" style={styles.heading}>
          Analiza vežbe
        </Label>
      </View>
      {!current ? (
        <>
          <Hint>
            {blocks.length
              ? 'Nema vidljivih vežbi. Ponovo učitaj blokove.'
              : 'Dodaj blok sa rezultatima iz dela „Klijent“ za analizu.'}
          </Hint>
          <Cta title="Blokovi treninga" to="/blocks" icon="grid-outline" />
        </>
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={'Vežba · ' + name}
            onPress={() => {
              search('');
              show('exercise');
            }}
            style={({ pressed }) => [
              styles.row,
              {
                borderRadius: 15,
                paddingHorizontal: 14,
                paddingVertical: 11,
                minHeight: 48,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.subtle,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Icon name="barbell-outline" size={19} />
            <Label style={{ flex: 1, fontWeight: '600' }}>{name}</Label>
            <Icon name="chevron-down" size={16} />
          </Pressable>
          <Segments
            options={['Rekordi', '1RM', 'Volumen']}
            index={modes.indexOf(mode)}
            choose={(i) => setMode(modes[i])}
          />
          <Card hero style={[dense, { paddingHorizontal: 15, gap: 8 }]}>
            <Highlights filter={filter} analysis={analysis} />
            {mode === 'records' && repetitions.length ? (
              <Repetitions options={repetitions} value={reps} choose={setReps} />
            ) : null}
            {volume ? (
              <Segments
                options={['Volumen (kg)', 'Radne serije']}
                index={Number(bySets)}
                choose={(i) => setBySets(i === 1)}
              />
            ) : null}
            {!analysis.winner && analysis.available.length ? (
              <Link icon="grid-outline" onPress={() => setIds(analysis.available)}>
                Prikaži blokove sa rezultatima
              </Link>
            ) : null}
          </Card>
          <ExerciseResults key={JSON.stringify([filter, ids])} filter={filter} analysis={analysis} />
        </>
      )}
      {picker === 'exercise' ? (
        <DiarySheet title="Izaberi vežbu" close={close}>
          <Field label="Pretraži vežbe" placeholder="Naziv vežbe" value={query} onChangeText={search} />
          {volume && matches('Sve vežbe') ? (
            <Row
              first
              name="Sve vežbe"
              icon={whole ? 'checkmark-circle' : 'grid-outline'}
              onPress={() => {
                setWhole(true);
                close();
              }}
            />
          ) : null}
          {names.map((o) => (
            <Row
              name={o.name}
              key={o.name}
              icon={exercise === o.name ? 'checkmark-circle' : 'barbell-outline'}
              detail={o.reps.length ? undefined : 'Bez upisanih rezultata'}
              onPress={() => {
                choose(o.name);
                setWhole(false);
                close();
              }}
            />
          ))}
          {!names.length && !(volume && matches('Sve vežbe')) ? (
            <Hint>Nema vežbi za ovu pretragu.</Hint>
          ) : null}
        </DiarySheet>
      ) : null}
      {picker === 'blocks' ? (
        <BlockPicker
          title={
            name +
            ' · ' +
            (mode === 'records' ? (reps ? repLabel(reps) : 'Rekordi') : volume ? 'Volumen' : '1RM')
          }
          available={analysis.available}
          selected={selected.map((b) => b.id)}
          close={close}
          apply={(v) => {
            setIds(v.length === blocks.length ? undefined : v);
            close();
          }}
        />
      ) : null}
    </Screen>
  );
}
