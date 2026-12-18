import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import {
  addReady,
  batchLimit,
  blockCount,
  blockSummary,
  checkSheets,
  readyBlocks,
  sheetLines,
  type CheckedSheet,
  type SheetInput,
} from '../../training/blockBatch';
import { selectedBlock } from '../../training/blocks';
import { Card, Label, Notice } from '../../components/ui';
import { DiarySheet } from '../../components/DiarySheet';
import { Field } from '../../components/JournalControls';
import { Page, Title, Badge, Link, Row, Panel, Cta, Hint, split } from '../../components/JournalUI';

export default function BlockAdd() {
  const { data, save } = useTraining();
  const { colors } = useApp();
  const [text, change] = useState('');
  const [rows, show] = useState<CheckedSheet[]>([]);
  const [saved, finish] = useState(false);
  const [replaced, replace] = useState<Record<number, string>>({});
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  const [all, expand] = useState(false);
  const [edit, modify] = useState<(SheetInput & { index: number }) | null>(null);
  const operation = useRef<AbortController | null>(null);
  useEffect(() => () => operation.current?.abort(), []);
  const lines = sheetLines(text);
  const ready = readyBlocks(rows).length;
  const issues = rows.filter((row) => row.status === 'issue');
  const skipped = rows.length - ready - issues.length;
  const active = selectedBlock(data);
  const review = busy || rows.length > 0;
  const valid = lines.length > 0 && lines.length <= batchLimit;
  const stop = () => {
    operation.current?.abort();
    operation.current = null;
    wait(false);
    finish(false);
    replace({});
    show([]);
    fail('');
    expand(false);
  };
  async function check(inputs: SheetInput[], cached: CheckedSheet[] = []) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    show([]);
    finish(false);
    wait(true);
    fail('');
    try {
      await checkSheets(inputs, data.blocks, controller.signal, randomUUID, show, undefined, cached);
    } catch {
      if (!controller.signal.aborted) fail('Provera je prekinuta. Pokušaj ponovo.');
    } finally {
      if (operation.current === controller) {
        operation.current = null;
        wait(false);
      }
    }
  }
  function commit() {
    if (busy || !ready) return;
    const corrected = rows.flatMap((r, i) => (r.status === 'ready' && replaced[i] ? [replaced[i]] : []));
    if (save((current) => addReady(current, rows, corrected))) {
      finish(true);
      expand(false);
      fail('');
      replace({});
    } else fail('Lista se promenila ili nema mesta na uređaju. Ponovi proveru pre dodavanja.');
  }
  function correct() {
    if (!edit) return;
    const inputs = lines.map((line, i) =>
      i === edit.index ? { name: edit.name.trim(), link: edit.link.trim() } : line,
    );
    const previous = lines[edit.index].link;
    if (previous !== edit.link.trim())
      replace({ ...replaced, [edit.index]: replaced[edit.index] ?? previous });
    modify(null);
    change(inputs.map((line) => line.name + ' ' + line.link).join('\n'));
    void check(inputs, saved ? [] : rows);
  }
  const counts: [string, number, string][] = [
    ['Spremno za dodavanje', ready, colors.positive],
    ['Već postoji ili se ponavlja', skipped, colors.accent],
    ['Za proveru', issues.length, colors.warning],
  ];
  return (
    <Page
      title={saved ? 'Blokovi su dodati' : 'Dodavanje blokova'}
      tag="Google Sheets"
      keyboard
      fallback="/blocks"
      right={
        <Badge good icon="lock-closed-outline">
          Samo čitanje
        </Badge>
      }
      footer={
        saved ? (
          <Cta title="Otvori blokove" icon="folder-outline" onPress={() => router.dismissTo('/blocks')} />
        ) : busy ? (
          <Cta title="Prekini proveru" icon="close" onPress={stop} />
        ) : review && ready ? (
          <Cta title={'Dodaj ' + blockCount(ready)} icon="add" onPress={commit} />
        ) : (
          <Cta
            title={review ? 'Izmeni spisak' : 'Proveri linkove'}
            disabled={!review && !valid}
            icon={review ? 'pencil' : 'link'}
            onPress={review ? stop : () => void check(lines)}
          />
        )
      }
    >
      {!review ? (
        <>
          {data.pendingSheets?.length ? (
            <Panel>
              {data.pendingSheets.map((p, i) => (
                <View key={p.link} style={split}>
                  <View style={{ flex: 1 }}>
                    <Row
                      first={!i}
                      name={p.name + ' · Na čekanju'}
                      detail="Ponovi proveru ili promeni link"
                      onPress={() => {
                        replace({});
                        change(p.name + ' ' + p.link);
                        modify({ ...p, index: 0 });
                      }}
                    />
                  </View>
                  <Link
                    icon="close"
                    label={'Ukloni sa čekanja · ' + p.name}
                    onPress={() =>
                      save((current) => ({
                        pendingSheets: current.pendingSheets?.filter((item) => item.link !== p.link),
                      }))
                    }
                  />
                </View>
              ))}
            </Panel>
          ) : null}
          <Card hero>
            <Title
              icon="link-outline"
              end={
                <Badge>
                  {lines.length} od {batchLimit}
                </Badge>
              }
            >
              Google Sheets
            </Title>
            <Field
              label="Linkovi Google tabela"
              value={text}
              onChangeText={change}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={'Blok 24 https://…\nBlok 25 https://…'}
              style={{ height: 180, textAlignVertical: 'top' }}
            />
            <Hint>
              Po jedan link u svakom redu. Ispred linka možeš da upišeš naziv. Bez naziva, blokovi se broje od
              1 po redosledu u spisku.
            </Hint>
          </Card>
          {lines.length > batchLimit ? (
            <Notice>Proveri najviše 25 tabela odjednom. Preostale možeš dodati kasnije.</Notice>
          ) : null}
          <Card>
            <Title icon="checkmark-circle-outline">Šta se proverava?</Title>
            <Hint>
              Proveravamo pristup, vidljive nedelje, dane i serije. Ista tabela se preskače. Pregledaj
              rezultate pa potvrdi dodavanje na telefon.
            </Hint>
            <Hint>Provera i dodavanje ne menjaju Google tabele.</Hint>
          </Card>
        </>
      ) : (
        <>
          {saved ? (
            <Card hero>
              <Title icon="checkmark-circle-outline">Sačuvano na telefonu</Title>
              <View style={split}>
                <Label>Novi blokovi</Label>
                <Label>{ready}</Label>
              </View>
              <View style={split}>
                <Label>Preskočeni linkovi</Label>
                <Label>{skipped}</Label>
              </View>
              <View style={split}>
                <Label>Za proveru</Label>
                <Label>{issues.length}</Label>
              </View>
              <Hint>Izabrani plan · {active?.source.name ?? 'Lokalni plan'}</Hint>
            </Card>
          ) : (
            <Card hero>
              <Title
                icon="link-outline"
                end={
                  <Badge>
                    {rows.length} od {lines.length}
                  </Badge>
                }
              >
                Provera linkova
              </Title>
              <View
                style={{
                  height: 8,
                  borderRadius: 8,
                  overflow: 'hidden',
                  flexDirection: 'row',
                  backgroundColor: colors.track,
                }}
              >
                {counts.map(([label, n, color]) => (
                  <View
                    key={label}
                    style={{ width: `${(100 * n) / lines.length}%`, backgroundColor: color }}
                  />
                ))}
              </View>
              {counts.map(([label, n, color]) => (
                <View key={label} style={split}>
                  <Label style={{ color, flexShrink: 1 }}>{label}</Label>
                  <Label style={{ color, fontWeight: '600' }}>{n}</Label>
                </View>
              ))}
              {busy ? (
                <Hint>Čitam tabelu „{lines[rows.length]?.name}“…</Hint>
              ) : (
                <Link icon="list" onPress={stop}>
                  Izmeni spisak linkova
                </Link>
              )}
            </Card>
          )}
          {!busy && (
            <>
              {issues.length && !all ? (
                <Panel>
                  {issues.map((row, i) => (
                    <Row
                      first={!i}
                      key={rows.indexOf(row)}
                      icon="warning-outline"
                      name={row.name + ' · Za proveru'}
                      detail={row.status === 'issue' ? row.reason : ''}
                      onPress={() => modify({ ...row, index: rows.indexOf(row) })}
                    />
                  ))}
                </Panel>
              ) : null}
              <Panel>
                {skipped && !saved ? (
                  <Row
                    first
                    icon="grid-outline"
                    name={rows
                      .filter((r) => r.status === 'existing' || r.status === 'repeated')
                      .map((r) => r.name)
                      .join(', ')}
                    detail="Postojeće kopije ostaju sačuvane. Ponovljeni linkovi se preskaču."
                  />
                ) : null}
                <Row
                  first={saved || !skipped}
                  icon="list"
                  name={all ? 'Sakrij pregled' : 'Pregled svih tabela'}
                  detail="Nedelje, dani, serije i izmena naziva"
                  onPress={() => expand(!all)}
                />
              </Panel>
              {all ? (
                <Panel>
                  {rows.map((row, i) => {
                    const stats = row.status === 'ready' ? blockSummary(row.block) : null;
                    return (
                      <Row
                        key={i}
                        first={!i}
                        icon={
                          stats
                            ? 'checkmark-circle-outline'
                            : row.status === 'issue'
                              ? 'warning-outline'
                              : 'copy-outline'
                        }
                        name={row.name}
                        detail={
                          row.status !== 'ready'
                            ? row.reason
                            : 'Nedelje ' +
                              stats?.weeks +
                              ' · Dani ' +
                              stats?.days +
                              ' · Planirane serije ' +
                              stats?.planned +
                              ' · Rezultati ' +
                              stats?.results
                        }
                        onPress={
                          saved && row.status !== 'issue'
                            ? undefined
                            : () => modify({ ...lines[i], index: i })
                        }
                      />
                    );
                  })}
                </Panel>
              ) : null}
              {issues.length && ready && !saved ? (
                <Hint>
                  Dodaju se samo spremni blokovi. Nedostupne Google tabele ostaju na čekanju na telefonu.
                </Hint>
              ) : null}
              <Hint>
                {!saved && active ? active.source.name + ' ostaje izabran. ' : ''}Bez upisa u tabele.
              </Hint>
            </>
          )}
        </>
      )}
      {error ? <Notice>{error}</Notice> : null}
      {edit ? (
        <DiarySheet title="Izmeni tabelu" close={() => modify(null)}>
          <Field
            label="Naziv bloka"
            value={edit.name}
            maxLength={80}
            onChangeText={(name) => modify({ ...edit, name })}
          />
          <Field
            label="Link tabele"
            autoCorrect={false}
            autoCapitalize="none"
            value={edit.link}
            onChangeText={(link) => modify({ ...edit, link })}
          />
          <Cta
            title="Ponovi proveru"
            icon="refresh"
            disabled={!edit.link.trim() || !edit.name.trim() || /https?:\/\//i.test(edit.name)}
            onPress={correct}
          />
        </DiarySheet>
      ) : null}
    </Page>
  );
}
