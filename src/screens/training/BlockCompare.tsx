import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { fold } from '../../catalog/foods';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import type { Block } from '../../training/model';
import { blockOrder } from '../../training/blocks';
import {
  compareBlocks,
  exercises,
  repLabel,
  repOptions,
  shortBlock,
  weightChange,
  type ComparisonRow,
} from '../../training/comparison';
import { Card, Label, Icon, styles } from '../../components/ui';
import { DiarySheet } from '../../components/DiarySheet';
import { Field } from '../../components/JournalControls';
import {
  Page,
  Title,
  Badge,
  Link,
  Row,
  Cta,
  Hint,
  Segments,
  fmt,
  split,
  open,
} from '../../components/JournalUI';
import BlockGrid from './BlockGrid';

function Results({ rows, reps }: { rows: ComparisonRow[]; reps: number }) {
  const { colors } = useApp();
  const change = weightChange(rows);
  const max = Math.max(1, ...rows.map((r) => r.kg ?? 0));
  const first = rows[0].block.source.name;
  const last = rows[rows.length - 1].block.source.name;
  const wide = rows.length > 5;
  const bars = (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 5 }}>
      {rows.map(({ block, kg }, i) => (
        <View key={block.id} style={[wide ? { width: 54 } : { flex: 1 }, { gap: 5, alignItems: 'center' }]}>
          <Label style={{ fontWeight: '600', fontSize: 14 }}>{kg == null ? '–' : fmt(kg, 3)}</Label>
          <View
            style={{
              width: '78%',
              height: kg === null ? 0 : Math.max(2, (70 * kg) / max),
              borderTopLeftRadius: 8,
              borderTopRightRadius: 8,
              backgroundColor: i === rows.length - 1 ? colors.purple : colors.blue,
            }}
          />
          <Label muted numberOfLines={1} style={{ fontSize: 13, maxWidth: '100%' }}>
            {shortBlock(block) === block.source.name ? block.source.name : 'B' + shortBlock(block)}
          </Label>
        </View>
      ))}
    </View>
  );
  const tableRow = (values: string[], id?: string) => (
    <View
      key={id ?? 'header'}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderColor: colors.border,
        paddingVertical: 11,
        gap: 4,
      }}
    >
      {values.map((v, i) => (
        <Label
          key={i}
          muted={!id}
          style={{
            flex: [1.1, 1.5, 1.1, 1][i],
            fontSize: id ? 14 : 13,
            fontWeight: id ? '500' : '400',
            textAlign: i ? 'right' : 'left',
          }}
        >
          {v}
        </Label>
      ))}
    </View>
  );
  return (
    <>
      <Card hero>
        <Title icon="barbell-outline" end={<Badge>{repLabel(reps)}</Badge>}>
          Najteža serija
        </Title>
        {change !== null ? (
          <View style={[styles.row, { flexWrap: 'wrap', gap: 8 }]}>
            <Label style={{ fontWeight: '700', fontSize: 30, lineHeight: 38 }}>
              {change > 0 ? '+' : ''}
              {fmt(change, 3)} kg
            </Label>
            <Hint>
              {first} → {last}
            </Hint>
          </View>
        ) : (
          <Hint>
            {rows.some((r) => r.kg !== null)
              ? 'Za razliku su potrebni rezultati prvog i poslednjeg bloka.'
              : 'Nema upisane kilaže i ponavljanja za ovaj izbor.'}
          </Hint>
        )}
        {wide ? (
          <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ paddingBottom: 10 }}>
            {bars}
          </ScrollView>
        ) : (
          bars
        )}
      </Card>
      <Card>
        <Title icon="stats-chart-outline">Rezultati po bloku</Title>
        <View>
          {tableRow(['Blok', 'kg × pon.', 'Prosek RPE', 'Serije'])}
          {rows.map(({ block, kg, average, done, planned }) =>
            tableRow(
              [
                shortBlock(block),
                kg === null ? '–' : fmt(kg, 3) + ' × ' + reps,
                average === null ? '–' : fmt(average, 2),
                !done && !planned ? '–' : done + ' / ' + (planned || '–'),
              ],
              block.id,
            ),
          )}
        </View>
        <Hint>Serije · odrađeno / planirano za {repLabel(reps)}. Crtica znači da nema podatka.</Hint>
        <Hint>
          Rezultati i prosek RPE koriste vidljive serije iz dela „Klijent“ sa upisanom kilažom i brojem
          ponavljanja. Plan se računa za tačno zadat broj ponavljanja.
        </Hint>
      </Card>
    </>
  );
}

export function BlockBests({ block }: { block: Block }) {
  const { data } = useTraining();
  const [reps, setReps] = useState(3);
  const folder = data.blockFolders?.find((f) => f.blockIds.includes(block.id));
  const names = exercises([block], reps);
  const best = names
    .map((name) => ({ name, kg: compareBlocks([block], name, reps)[0].kg }))
    .filter((entry) => entry.kg !== null);
  return (
    <>
      <Row
        first
        icon="folder-outline"
        name="Folder"
        detail={folder?.name ?? 'Bez foldera'}
        onPress={() =>
          folder ? open('/block-folder', { id: folder.id }) : open('/block-folder', { block: block.id })
        }
      />
      <Label>Broj ponavljanja</Label>
      <Segments options={repOptions} index={reps - 1} choose={(i) => setReps(i + 1)} />
      <Card>
        <Title icon="barbell-outline" end={<Badge>{reps} pon.</Badge>}>
          Najteže serije
        </Title>
        {best.map(({ name, kg }) => (
          <View key={name} style={split}>
            <Label style={{ flex: 1 }}>{name}</Label>
            <Label style={{ fontWeight: '600' }}>{fmt(kg!, 3)} kg</Label>
          </View>
        ))}
        <Hint>
          {best.length
            ? 'Klijent · Sve vidljive nedelje'
            : 'Nema upisanih rezultata u delu „Klijent“ za ' + repLabel(reps) + '.'}
        </Hint>
      </Card>
      {data.blocks.length >= 2 ? (
        <Link
          icon="stats-chart-outline"
          onPress={() => open('/block-compare', { id: block.id, reps: String(reps) })}
        >
          Uporedi sa drugim blokovima
        </Link>
      ) : null}
    </>
  );
}
export default function BlockCompare() {
  const { data } = useTraining();
  const { colors } = useApp();
  const params = useLocalSearchParams<{ folder?: string; id?: string; reps?: string }>();
  const [ids, select] = useState(() => {
    if (params.folder) return data.blockFolders?.find((f) => f.id === params.folder)?.blockIds ?? [];
    const sorted = [...data.blocks].sort(blockOrder);
    const chosen = sorted.find((b) => b.id === params.id);
    return (chosen ? [chosen, ...sorted.filter((b) => b !== chosen)] : sorted).slice(0, 4).map((b) => b.id);
  });
  const [draft, pick] = useState<string[] | null>(null);
  const [reps, setReps] = useState(repOptions.includes(params.reps ?? '') ? Number(params.reps) : 3);
  const [exercise, setExercise] = useState('');
  const [picker, toggle] = useState(false);
  const [query, search] = useState('');
  const blocks = useMemo(() => data.blocks.filter((b) => ids.includes(b.id)), [data.blocks, ids]);
  const names = useMemo(() => exercises(blocks, reps), [blocks, reps]);
  const chosen = names.includes(exercise) ? exercise : names[0];
  const rows = useMemo(() => compareBlocks(blocks, chosen ?? '', reps), [blocks, chosen, reps]);
  return (
    <Page
      title="Poređenje blokova"
      tag="Moj plan"
      fallback="/blocks"
      right={
        <Link icon="pencil" onPress={() => pick(blocks.map((b) => b.id))}>
          {'Izbor · ' + blocks.length}
        </Link>
      }
    >
      {blocks.length < 2 ? (
        <>
          <Hint>Izaberi najmanje dva bloka za poređenje.</Hint>
          {data.blocks.length < 2 ? (
            <Cta title="Dodaj blokove" to="/block-add" icon="add" />
          ) : (
            <Cta title="Izaberi blokove" onPress={() => pick(ids)} />
          )}
        </>
      ) : !chosen ? (
        <Hint>U izabranim blokovima nema vidljivih vežbi. Proveri da li treba ponovo da učitaš tabele.</Hint>
      ) : (
        <>
          <View style={{ gap: 8 }}>
            <Label>Vežba</Label>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={'Vežba · ' + chosen}
              onPress={() => {
                search('');
                toggle(true);
              }}
              style={[
                split,
                {
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 15,
                  backgroundColor: colors.subtle,
                  padding: 14,
                },
              ]}
            >
              <Label style={{ fontWeight: '600', flex: 1 }}>{chosen}</Label>
              <Icon name="chevron-down" size={18} />
            </Pressable>
          </View>
          <View style={{ gap: 8 }}>
            <Label>Broj ponavljanja</Label>
            <Segments
              options={repOptions}
              index={reps - 1}
              choose={(i) => {
                setExercise(chosen);
                setReps(i + 1);
              }}
            />
          </View>
          <Link
            icon="trophy-outline"
            onPress={() =>
              open('/exercise-analysis', {
                exercise: chosen,
                reps: String(reps),
                ids: JSON.stringify(blocks.map((b) => b.id)),
              })
            }
          >
            Analiza vežbe
          </Link>
          <Results rows={rows} reps={reps} />
        </>
      )}
      {picker ? (
        <DiarySheet title="Izaberi vežbu" close={() => toggle(false)}>
          <Field label="Pretraži vežbe" value={query} onChangeText={search} />
          {names
            .filter((name) => fold(name).includes(fold(query)))
            .map((name) => (
              <Row
                key={name}
                name={name}
                icon={chosen === name ? 'checkmark-circle' : 'barbell-outline'}
                onPress={() => {
                  setExercise(name);
                  toggle(false);
                }}
              />
            ))}
          {!names.some((name) => fold(name).includes(fold(query))) ? (
            <Hint>Nema vežbi za ovu pretragu.</Hint>
          ) : null}
        </DiarySheet>
      ) : null}
      {draft ? (
        <DiarySheet title="Izaberi blokove" close={() => pick(null)}>
          <View style={split}>
            <Link onPress={() => pick(data.blocks.map((b) => b.id))}>Izaberi sve</Link>
            <Link onPress={() => pick([])}>Poništi izbor</Link>
          </View>
          {data.blockFolders?.map((f) =>
            f.blockIds.length >= 2 ? (
              <Link key={f.id} icon="folder-outline" onPress={() => pick(f.blockIds)}>
                {f.name}
              </Link>
            ) : null,
          )}
          <BlockGrid blocks={data.blocks} selected={draft} choose={pick} />
          <Hint>Izaberi najmanje dva bloka. Izabrano · {draft.length}</Hint>
          <Cta
            title="Prikaži poređenje"
            icon="checkmark"
            disabled={draft.length < 2}
            onPress={() => {
              select(draft);
              pick(null);
            }}
          />
        </DiarySheet>
      ) : null}
    </Page>
  );
}
