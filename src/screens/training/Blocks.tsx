import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { useApp } from '../../state/AppProvider';
import { useBlockTransfer } from '../../training/useBlockTransfer';
import { useTraining } from '../../training/TrainingProvider';
import type { Block } from '../../training/model';
import {
  blockMoves,
  blockOrder,
  dayLabel,
  hasVisibleRows,
  duplicate,
  removeBlock,
  selectedBlock,
  setCount,
  stepLabel,
  storeBlock,
  weekCount,
} from '../../training/blocks';
import { pair, paired, permission } from '../../training/service';
import { fileKey } from '../../training/live';
import { download, resolveLink } from '../../training/source';
import { importPlan } from '../../training/importPlan';
import { ImportError, maxFile } from '../../training/workbook';
import { BlockBests } from './BlockCompare';
import { FolderList } from './BlockFolder';
import { otherMembers } from '../../training/blockFolders';
import { fold } from '../../catalog/foods';
import { Button, Card, Label, Notice, Icon, styles } from '../../components/ui';
import { Field } from '../../components/JournalControls';
import {
  Title,
  Page,
  Panel,
  Segments,
  Row,
  Link,
  Hint,
  Badge,
  Cta,
  open,
  split,
  dense,
} from '../../components/JournalUI';

const description = (block: Block) => block.source.provider + ' · ' + weekCount(block.weeks.length);
const plan = () => router.dismissTo('/training');
const library = () => router.dismissTo('/blocks');

export function Blocks() {
  useBlockTransfer();
  const { data, save } = useTraining();
  const { colors, mode } = useApp();
  const [query, search] = useState('');
  const active = selectedBlock(data);
  const others = data.blocks.filter((b) => b !== active).sort(blockOrder);
  const [tab, switchTab] = useState(0);
  const [page, turn] = useState(0);
  const grouped = new Set(otherMembers(data));
  const folders = !tab && !query.trim();
  const matches = others.filter(
    (b) => (!folders || !grouped.has(b.id)) && fold(b.source.name).includes(fold(query)),
  );
  const pageSize = 3;
  const start = folders
    ? Math.min(page, Math.max(0, Math.ceil(matches.length / pageSize) - 1)) * pageSize
    : 0;
  const shown = folders ? matches.slice(start, start + pageSize) : matches;
  const legacy = !active && (data.draft?.link || data.source?.link);
  const add = () => open('/file', { add: '1' });
  return (
    <Page
      title="Blokovi treninga"
      tag={mode === 'demo' ? 'Demo' : 'Moj plan'}
      keyboard
      right={
        <Link icon="link" to="/block-add">
          Dodaj blokove
        </Link>
      }
      fallback="/training"
      footer={
        data.blocks.length >= 2 ? (
          <Cta title="Poredi blokove" icon="stats-chart-outline" to="/block-compare" />
        ) : (
          <Cta title="Dodaj blok" onPress={add} icon="add" />
        )
      }
    >
      {active ? (
        <Card hero style={dense}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={active.source.name}
            style={[styles.row, { gap: 10, paddingVertical: 6 }]}
            onPress={() => open('/mapping', { id: active.id })}
          >
            <Icon name="grid-outline" size={24} />
            <View style={{ flex: 1, gap: 4 }}>
              <Label style={{ fontSize: 22, lineHeight: 28, fontWeight: '600' }}>{active.source.name}</Label>
              <Hint>{description(active)}</Hint>
            </View>
            <Badge good icon="checkmark-circle">
              Izabran
            </Badge>
          </Pressable>
          <View style={[split, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 4 }]}>
            <Link icon="open-outline" onPress={plan}>
              Otvori plan
            </Link>
            <Link icon="refresh" onPress={() => open('/file', { id: active.id, refresh: '1' })}>
              Učitaj ponovo
            </Link>
          </View>
        </Card>
      ) : (
        <Card hero style={dense}>
          <Title icon="grid-outline">{others.length ? 'Lokalni plan' : 'Dodaj prvu tabelu'}</Title>
          <Hint>
            {others.length
              ? 'Izaberi blok ispod za pregled treninga iz tabele.'
              : 'Prvi blok će biti izabran čim potvrdiš dodavanje. Kasnije možeš da dodaš i prethodne blokove.'}
          </Hint>
          {legacy ? (
            <Link icon="link" to="/file">
              Učitaj ranije sačuvan link
            </Link>
          ) : null}
        </Card>
      )}
      {data.pendingSheets?.length ? (
        <Link icon="warning-outline" to="/block-add">
          {'Tabele na čekanju · ' + data.pendingSheets.length}
        </Link>
      ) : null}
      {data.blocks.length ? (
        <Segments
          options={['Folderi', 'Svi blokovi · ' + data.blocks.length]}
          index={tab}
          choose={(i) => {
            search('');
            switchTab(i);
            turn(0);
          }}
        />
      ) : null}
      {data.blocks.length && folders ? <FolderList /> : null}
      {others.length ? (
        <>
          <View
            style={[
              styles.row,
              {
                paddingHorizontal: 15,
                borderRadius: 16,
                gap: 10,
                backgroundColor: colors.subtle,
                borderWidth: 1,
                borderColor: colors.border,
              },
            ]}
          >
            <Icon name="search-outline" color={colors.muted} size={20} />
            <TextInput
              accessibilityLabel="Pretraži blokove"
              value={query}
              onChangeText={search}
              placeholder="Pretraži blokove"
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              style={{ minHeight: 48, flex: 1, minWidth: 0, color: colors.text, fontSize: 16 }}
            />
          </View>
          <View style={split}>
            <Label style={{ fontSize: 19, fontWeight: '600' }}>
              {folders ? 'Van foldera' : active ? 'Ostali blokovi' : 'Sačuvani blokovi'}
            </Label>
            <Hint>{matches.length}</Hint>
          </View>
          {matches.length ? (
            <Panel>
              {shown.map((block, i) => (
                <Row
                  key={block.id}
                  first={!i}
                  icon="grid-outline"
                  name={block.source.name}
                  detail={description(block)}
                  onPress={() => open('/mapping', { id: block.id })}
                />
              ))}
            </Panel>
          ) : (
            <Hint>{folders ? 'Svi ostali blokovi su u folderima.' : 'Nema bloka sa tim nazivom.'}</Hint>
          )}
          {folders && matches.length > pageSize ? (
            <View style={split}>
              <Link
                icon="chevron-back"
                onPress={() => turn(start ? start / pageSize - 1 : Math.ceil(matches.length / pageSize) - 1)}
              >
                Prethodni
              </Link>
              <Hint>
                {start + 1}–{start + shown.length} od {matches.length}
              </Hint>
              <Link
                icon="chevron-forward"
                onPress={() => turn(start + pageSize < matches.length ? start / pageSize + 1 : 0)}
              >
                Sledeći
              </Link>
            </View>
          ) : null}
        </>
      ) : active ? (
        <Hint>Dodaj prethodne blokove bez promene izabranog plana.</Hint>
      ) : null}
      {data.blocks.length >= 2 ? (
        <Link icon="add" onPress={add}>
          Dodaj blok
        </Link>
      ) : null}
      {data.blocks.length ? (
        <Link icon="pulse" to="/analysis">
          AI analiza blokova
        </Link>
      ) : null}
      {active ? (
        <Link
          icon="phone-portrait-outline"
          onPress={() => {
            if (save({ source: undefined })) plan();
          }}
        >
          Koristi lokalni plan
        </Link>
      ) : null}
      <Link icon="sync-outline" to="/sync">
        Pregled sinhronizacije
      </Link>
    </Page>
  );
}

function Summary({ block, choose }: { block: Block; choose: (wi: number) => void }) {
  const wi = block.week ?? 0;
  const week = block.weeks[wi] ?? block.weeks[0];
  const first = Object.values(week.days)[0]?.[0];
  const moves = blockMoves(block);
  const results = moves.reduce((n, m) => n + m.results.length, 0);
  const count = moves.reduce((n, m) => n + setCount(m), 0);
  if (!hasVisibleRows(week)) return <Hint>Ponovo učitaj blok da vidiš ažuriran plan.</Hint>;
  return (
    <>
      <Card hero style={dense}>
        <Title icon="grid-outline" end={<Badge>{block.live ? 'Upis uključen' : 'Samo čitanje'}</Badge>}>
          {block.source.name}
        </Title>
        <Hint>
          {description(block)} · {block.source.link ? new URL(block.source.link).hostname : 'Datoteke'}
        </Hint>
        <Hint>
          Planirane serije · {count}
          {'\n'}Serije sa rezultatom · {results}
        </Hint>
        <Hint>Učitano {new Date(block.readAt).toLocaleString('sr-Latn-RS')}</Hint>
      </Card>
      {block.weeks.length > 1 ? (
        <Panel>
          {block.weeks.map((w, i) => (
            <Row
              key={i}
              first={!i}
              name={w.name}
              onPress={() => choose(i)}
              tail={<Icon name={wi === i ? 'radio-button-on' : 'radio-button-off'} />}
            />
          ))}
        </Panel>
      ) : null}
      <Card style={dense}>
        <Title icon="calendar-outline">{week.name}</Title>
        {Object.entries(week.days).map(([d, list]) => (
          <Row
            key={d}
            name={dayLabel(week, Number(d))}
            detail={[
              list.map((m) => m.name).join(' · '),
              week.info?.[Number(d)]?.notes,
              week.info?.[Number(d)]?.feedback,
            ]
              .filter(Boolean)
              .join('\n')}
            value={list.reduce((n, m) => n + setCount(m), 0) + ' ser.'}
          />
        ))}
        {week.numbered ? <Hint>U tabeli su označeni samo brojevi treninga. Izaberi dan ručno.</Hint> : null}
        {first?.steps.length ? (
          <Hint>
            {first.name}
            {'\n'}
            {first.steps.map(stepLabel).join('\n')}
          </Hint>
        ) : null}
      </Card>
    </>
  );
}

async function pickExcel() {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    copyToCacheDirectory: true,
    base64: false,
  });
  if (result.canceled) return;
  const asset = result.assets[0];
  const file = asset.file ? undefined : new File(asset.uri);
  try {
    if ((asset.size ?? file?.size ?? 0) > maxFile) throw new ImportError('Izaberi fajl manji od 12 MB.');
    const bytes = asset.file ? new Uint8Array(await asset.file.arrayBuffer()) : await file!.bytes();
    return { name: asset.name.replace(/\.xlsx$/i, '').slice(0, 80), bytes };
  } finally {
    if (asset.file) URL.revokeObjectURL(asset.uri);
    // Only the temporary picker copy, never the user's source document.
    if (
      file &&
      file.uri.startsWith(Paths.cache.uri + (Paths.cache.uri.endsWith('/') ? '' : '/') + 'DocumentPicker/')
    )
      file.delete();
  }
}

export function FilePicker() {
  const { data, save } = useTraining();
  const { id, refresh, add } = useLocalSearchParams<{ id?: string; refresh?: string; add?: string }>();
  const { mode } = useApp();
  const existing = data.blocks.find((b) => b.id === id);
  const init = existing?.source ?? (!add && !data.blocks.length ? (data.draft ?? data.source) : undefined);
  const [link, write] = useState(init?.link ?? '');
  const [name, rename] = useState(init?.name ?? '');
  const [error, fail] = useState('');
  const [preview, show] = useState<Block>();
  const [busy, wait] = useState(false);
  const operation = useRef<AbortController | null>(null);
  const resolved = resolveLink(link);
  const load = async (local: boolean) => {
    if (operation.current) return;
    fail('');
    if (!local && !resolved) return fail('Unesi HTTPS link za Google Sheets, OneDrive ili .xlsx fajl.');
    const same = !local && duplicate(data.blocks, link, id);
    if (same)
      return fail(
        'Ova tabela već postoji u bloku „' +
          same.source.name +
          '“. Otvori taj blok i izaberi „Učitaj ponovo“.',
      );
    const control = new AbortController();
    operation.current = control;
    wait(true);
    let timedOut = false;
    const timer = !local
      ? setTimeout(() => {
          timedOut = true;
          control.abort();
        }, 30000)
      : undefined;
    try {
      const picked = local ? await pickExcel() : undefined;
      if (local && !picked) return;
      const bytes = picked?.bytes ?? (await download(link, control.signal));
      if (control.signal.aborted) return;
      const weeks = importPlan(bytes);
      const blockId = existing?.id ?? randomUUID();
      const lastNumber = Math.max(
        0,
        ...data.blocks.map((b) => Number(b.source.name.match(/^blok\s*(\d{1,5})\b/i)?.[1] ?? 0)),
      );
      const label = name.trim() || picked?.name || 'Blok ' + (lastNumber + 1);
      rename(label);
      show({
        id: blockId,
        weeks,
        readAt: Date.now(),
        ...(existing && !local && fileKey(existing) === resolved?.key
          ? { live: existing.live, grant: existing.grant }
          : {}),
        week: Math.min(existing?.week ?? 0, weeks.length - 1),
        source: {
          name: label,
          blockId,
          link: local ? '' : link.trim(),
          provider: local ? 'Excel' : resolved!.provider,
        },
      });
    } catch (e) {
      if (!control.signal.aborted)
        fail(e instanceof ImportError ? e.message : 'Učitavanje nije uspelo. Proveri fajl i pokušaj ponovo.');
    } finally {
      clearTimeout(timer);
      if (operation.current === control) {
        operation.current = null;
        wait(false);
        if (timedOut) fail('Učitavanje je predugo trajalo. Pokušaj ponovo.');
      }
    }
  };
  const cancel = () => {
    operation.current?.abort();
    operation.current = null;
    wait(false);
  };
  useEffect(() => {
    const timer =
      refresh === '1' && existing?.source.link ? setTimeout(() => void load(false), 0) : undefined;
    return () => {
      clearTimeout(timer);
      operation.current?.abort();
      operation.current = null;
    };
    // Re-read only on explicit navigation from the block library.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const commit = (select: boolean) => {
    if (!preview || !name.trim()) return fail('Upiši naziv bloka.');
    const source = { ...preview.source, name: name.trim() };
    if (data.blocks.some((b) => b.id !== preview.id && fold(b.source.name) === fold(source.name)))
      return fail('Ovaj naziv već postoji. Izaberi drugi naziv.');
    const patch = storeBlock(data, { ...preview, source }, select);
    if (save(patch)) {
      if (select || !data.blocks.length) plan();
      else library();
    }
  };
  const first = !data.blocks.length;
  return (
    <Page
      title={preview ? 'Pregled bloka' : existing ? 'Ažuriraj blok' : 'Dodaj blok'}
      tag="Blokovi treninga"
      fallback="/blocks"
      keyboard
      footer={
        <View style={{ gap: 5 }}>
          {error ? <Notice>{error}</Notice> : null}
          {busy ? (
            <Cta title="Prekini učitavanje" icon="close" onPress={cancel} />
          ) : preview ? (
            <Cta
              title={first ? 'Sačuvaj i otvori plan' : existing ? 'Sačuvaj izmene' : 'Sačuvaj blok'}
              onPress={() => commit(first)}
              icon="checkmark"
            />
          ) : (
            <Cta title="Učitaj preko linka" onPress={() => void load(false)} icon="download-outline" />
          )}
        </View>
      }
    >
      {busy ? (
        <Card hero>
          <ActivityIndicator />
          <Hint>Učitavam listove i proveravam serije…</Hint>
        </Card>
      ) : (
        <>
          <Card hero style={dense}>
            {mode === 'demo' ? (
              <Hint>Demo prikaz je odvojen. Za lične blokove pređi na „Moji podaci“.</Hint>
            ) : null}
            <Field
              label="Naziv bloka"
              placeholder="Npr. Blok 25"
              maxLength={80}
              value={name}
              onChangeText={(s) => {
                rename(s);
                fail('');
              }}
            />
            {!preview ? (
              <>
                <Field
                  label="Link tabele"
                  value={link}
                  placeholder="https://"
                  maxLength={2048}
                  keyboardType="url"
                  autoCapitalize="none"
                  autoCorrect={false}
                  onChangeText={(s) => {
                    write(s);
                    fail('');
                  }}
                />
                <Hint>
                  {resolved
                    ? resolved.provider === 'Google Sheets'
                      ? 'Google Sheets · Sve vidljive nedelje'
                      : 'Prepoznat izvor · ' + resolved.provider
                    : 'Google Sheets, OneDrive ili direktan Excel link.'}
                </Hint>
              </>
            ) : null}
          </Card>
          {!preview && !existing ? (
            <Link icon="link" to="/block-add">
              Dodaj više Google tabela
            </Link>
          ) : null}
          {preview ? (
            <>
              <Link
                icon="create-outline"
                onPress={() => {
                  show(undefined);
                  fail('');
                }}
              >
                Promeni izvor
              </Link>
              {!first && selectedBlock(data)?.id !== preview.id ? (
                <Button secondary title="Sačuvaj i izaberi blok" onPress={() => commit(true)} />
              ) : null}
              <Summary block={preview} choose={(week) => show({ ...preview, week })} />
              <Hint>
                {existing
                  ? 'Potvrdom menjaš sačuvanu kopiju ovog bloka.'
                  : first
                    ? 'Ovo će biti tvoj prvi izabrani blok.'
                    : 'Čuvanje novog bloka ne menja izabrani plan.'}{' '}
                Započeti trening ostaje isti.
              </Hint>
            </>
          ) : (
            <>
              <Button
                secondary
                icon="folder-open-outline"
                title="Izaberi .xlsx iz Datoteka"
                onPress={() => void load(true)}
              />
              <Card style={dense}>
                <Title icon="lock-closed-outline">Privatna tabela</Title>
                <Hint>
                  Ako link zahteva prijavu, preuzmi tabelu kao Excel fajl pa je izaberi iz Datoteka. Nema
                  potrebe da menjaš dozvole.
                </Hint>
                <Hint>
                  Dodavanje samo čita tabelu. Za upis rezultata u Google Sheets posebno upari telefon i
                  izaberi blok.
                </Hint>
              </Card>
            </>
          )}
        </>
      )}
    </Page>
  );
}

export function Mapping() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, save } = useTraining();
  const [confirm, ask] = useState(false);
  const [pickedWeek, choose] = useState<number>();
  const block = id ? data.blocks.find((b) => b.id === id) : selectedBlock(data);
  if (!block)
    return (
      <Page
        title="Pregled veze"
        tag="Blokovi treninga"
        fallback="/blocks"
        footer={<Cta title="Blokovi treninga" to="/blocks" />}
      >
        <Hint>Izaberi sačuvani blok ili učitaj novu tabelu.</Hint>
      </Page>
    );
  const current = selectedBlock(data) === block;
  const view = { ...block, week: pickedWeek ?? block.week };
  const weekForAccess = view.weeks[view.week ?? 0];
  return (
    <Page
      title={block.source.name}
      tag={current ? 'Izabrani blok' : 'Pregled bloka'}
      keyboard
      fallback="/blocks"
      footer={
        <Cta
          title={current ? 'Otvori plan' : 'Izaberi blok'}
          icon="calendar-outline"
          onPress={() => {
            if (save({ source: block.source, blocks: data.blocks.map((b) => (b === block ? view : b)) }))
              plan();
          }}
        />
      }
    >
      {block.source.provider === 'Google Sheets' &&
      block.source.link &&
      (block.live || hasVisibleRows(weekForAccess)) ? (
        <Access key={block.id} block={block} />
      ) : null}
      <Summary block={view} choose={choose} />
      <BlockBests block={block} />
      <Button
        secondary
        disabled={!!block.live}
        title="Promeni link ili fajl"
        icon="link"
        onPress={() => open('/file', { id: block.id })}
      />
      {block.source.link ? (
        <Link icon="refresh" onPress={() => open('/file', { id: block.id, refresh: '1' })}>
          Učitaj ponovo
        </Link>
      ) : null}
      {block.live ? (
        <Hint>Pre uklanjanja isključi upis za ovaj blok.</Hint>
      ) : confirm ? (
        <Card>
          <Hint>
            Ukloniti blok „{block.source.name}“ i njegove sačuvane rezultate sa uređaja? Originalna tabela i
            treninzi iz dnevnika ostaju sačuvani.
          </Hint>
          <Button
            secondary
            title="Ukloni sa uređaja"
            onPress={() => {
              if (save(removeBlock(data, block.id))) library();
            }}
          />
          <Link onPress={() => ask(false)}>Odustani</Link>
        </Card>
      ) : (
        <Link icon="trash-outline" onPress={() => ask(true)}>
          Ukloni blok
        </Link>
      )}
    </Page>
  );
}
function Access({ block }: { block: Block }) {
  const { mode } = useApp();
  const { save } = useTraining();
  const [ready, setReady] = useState(false);
  const [url, setUrl] = useState(process.env.EXPO_PUBLIC_TRAINING_SCRIPT_URL ?? '');
  const [code, setCode] = useState('');
  const [message, say] = useState('');
  const [busy, wait] = useState(false);
  const [pairing, show] = useState(false);
  useEffect(() => {
    void paired()
      .then(setReady)
      .catch(() => setReady(false));
  }, []);
  if (mode !== 'personal' || Platform.OS === 'web')
    return <Hint>Upis u tabelu je dostupan u ličnom dnevniku na telefonu.</Hint>;
  const run = async (connect: boolean) => {
    if (busy) return;
    wait(true);
    say('');
    try {
      if (connect) {
        await pair(url.trim(), code);
        // A fresh pairing replaces the server device and invalidates every old grant.
        const cleared = save((current) => ({
          blocks: current.blocks.map((b) =>
            b.live || b.grant ? { ...b, live: false, grant: undefined } : b,
          ),
        }));
        setReady(true);
        setCode('');
        show(false);
        say(
          cleared
            ? 'Telefon je uparen. Uključi upis za željeni blok.'
            : 'Telefon je uparen. Dozvole na uređaju nisu osvežene.',
        );
      } else {
        const grant = await permission(block, !block.live);
        if (
          save((current) => ({
            blocks: current.blocks.map((b) =>
              b.id === block.id && fileKey(b) === fileKey(block) ? { ...b, live: !!grant, grant } : b,
            ),
          }))
        )
          say(grant ? 'Upis u „Klijent“ i „Trener → LOAD“ je uključen.' : 'Upis je isključen.');
      }
    } catch (e) {
      say(e instanceof Error ? e.message : 'Proveri vezu.');
    } finally {
      wait(false);
    }
  };
  return (
    <Card style={dense}>
      <Title icon="shield-checkmark-outline">Google Sheets</Title>
      <Hint>
        {block.live ? 'Upis je uključen.' : 'Upis je isključen.'} Rezultati i komentari idu u „Klijent“.
        Kilaža se upisuje i u prazan „Trener → LOAD“. Zadate kilaže i formule ostaju sačuvane.
      </Hint>
      {!ready || pairing ? (
        <>
          {!process.env.EXPO_PUBLIC_TRAINING_SCRIPT_URL ? (
            <Field
              label="Adresa servisa"
              value={url}
              onChangeText={setUrl}
              autoCorrect={false}
              autoCapitalize="none"
              keyboardType="url"
            />
          ) : null}
          <Hint>
            U privatnom Google Apps Script projektu pokreni „upariTelefon“. Kod važi 10 minuta. Novo
            uparivanje isključuje upis za sve blokove.
          </Hint>
          <Field
            label="Jednokratni kod za uparivanje"
            value={code}
            onChangeText={setCode}
            secureTextEntry
            autoCorrect={false}
            autoCapitalize="none"
          />
          <Button
            title="Upari telefon"
            onPress={() => void run(true)}
            disabled={busy || !url.trim() || !/^[a-f0-9]{16}$/i.test(code.trim())}
          />
        </>
      ) : (
        <>
          <Button
            title={block.live ? 'Isključi upis u tabelu' : 'Dozvoli upis u tabelu'}
            disabled={busy}
            onPress={() => void run(false)}
          />
          <Link onPress={() => show(true)}>Ponovo upari telefon</Link>
        </>
      )}
      {busy ? <ActivityIndicator /> : null}
      {message ? <Hint>{message}</Hint> : null}
    </Card>
  );
}
