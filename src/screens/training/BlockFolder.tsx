import React, { useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import { useReducedMotion, useTransition } from '../../theme/motion';
import { blockOrder } from '../../training/blocks';
import { blockCount } from '../../training/blockBatch';
import { otherMembers, saveFolder, removeFolder, folderError } from '../../training/blockFolders';
import { shortBlock } from '../../training/comparison';
import type { Block, BlockFolder } from '../../training/model';
import { Card, Label, Notice, Icon } from '../../components/ui';
import { Field } from '../../components/JournalControls';
import { DiarySheet } from '../../components/DiarySheet';
import { Page, Link, Cta, Hint, open, split } from '../../components/JournalUI';
import BlockGrid from './BlockGrid';

function Reveal({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const progress = useTransition(1, 280, 0);
  return (
    <Animated.View
      style={{
        gap: 14,
        opacity: reduced ? 1 : progress.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] }),
        transform: reduced
          ? []
          : [
              { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
              { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
            ],
      }}
    >
      {children}
    </Animated.View>
  );
}

function FolderItem({ index, children }: React.PropsWithChildren<{ index: number }>) {
  const reduced = useReducedMotion();
  const progress = useTransition(1, 540, 0);
  const delay = (60 + Math.min(index, 7) * 28) / 540;
  const value = progress.interpolate({
    inputRange: [delay, delay + 0.51],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  return (
    <Animated.View
      style={{
        width: '33.33%',
        opacity: reduced ? 1 : value,
        transform: reduced
          ? []
          : [
              { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
              { scale: value.interpolate({ inputRange: [0, 0.77, 1], outputRange: [0.74, 1.045, 1] }) },
            ],
      }}
    >
      {children}
    </Animated.View>
  );
}

function Tile({ children, small = false }: { children: React.ReactNode; small?: boolean }) {
  const { colors } = useApp();
  const size = small ? 41 : 58;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: small ? 12 : 16,
        backgroundColor: colors.track,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Label numberOfLines={1} style={{ fontSize: small ? 16 : 21, fontWeight: '700' }}>
        {children}
      </Label>
    </View>
  );
}

function tiles(blocks: Block[], folder: BlockFolder) {
  return blocks.filter((b) => folder.blockIds.includes(b.id)).sort((a, b) => blockOrder(b, a));
}

export function FolderList() {
  const { data } = useTraining();
  const { colors } = useApp();
  return (
    <>
      <View style={split}>
        <Label style={{ fontSize: 19, fontWeight: '600' }}>Moji folderi</Label>
        <Link icon="add" to="/block-folder">
          Novi folder
        </Link>
      </View>
      {data.blockFolders?.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 }}>
          {data.blockFolders.map((folder) => {
            const blocks = tiles(data.blocks, folder);
            return (
              <Pressable
                key={folder.id}
                accessibilityRole="button"
                accessibilityLabel={folder.name}
                onPress={() => open('/block-folder', { id: folder.id })}
                style={({ pressed }) => ({
                  width: '50%',
                  alignItems: 'center',
                  gap: 5,
                  opacity: pressed ? 0.75 : 1,
                  paddingHorizontal: 4,
                })}
              >
                <View
                  style={{
                    width: 116,
                    height: 116,
                    borderRadius: 28,
                    padding: 11,
                    alignContent: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: 6,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    marginBottom: 4,
                  }}
                >
                  {blocks.length ? (
                    blocks.slice(0, 4).map((block, i) => (
                      <Tile small key={block.id}>
                        {i === 3 && blocks.length > 4
                          ? '+' + (blocks.length - 3)
                          : shortBlock(block).slice(0, 3)}
                      </Tile>
                    ))
                  ) : (
                    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="folder-outline" size={34} />
                    </View>
                  )}
                </View>
                <Label style={{ textAlign: 'center', fontWeight: '600' }}>{folder.name}</Label>
                <Hint>{blockCount(blocks.length)}</Hint>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Hint>Grupiši blokove po pripremama ili takmičenju.</Hint>
      )}
    </>
  );
}

export default function Folder() {
  const { id, block } = useLocalSearchParams<{ id?: string; block?: string }>();
  const { data, save } = useTraining();
  const [key] = useState(() => id ?? randomUUID());
  const folder = data.blockFolders?.find((f) => f.id === key);
  const [editing, edit] = useState(!id);
  const [name, rename] = useState(folder?.name ?? '');
  const [selected, select] = useState(
    folder?.blockIds ?? (block && data.blocks.some((b) => b.id === block) ? [block] : []),
  );
  const [notice, notify] = useState('');
  const [deleting, confirm] = useState(false);
  const draft = { id: key, name, blockIds: selected };
  const error = folderError(data, draft);
  const close = () => router.dismissTo('/blocks');
  function apply() {
    if (save((current) => saveFolder(current, draft))) {
      notify(folder ? 'Izmene su sačuvane.' : 'Folder je napravljen.');
      edit(false);
    }
  }
  if (!folder && !editing)
    return (
      <Page title="Folder" tag="Blokovi" fallback="/blocks">
        <Hint>Folder više nije dostupan.</Hint>
      </Page>
    );
  if (editing || !folder)
    return (
      <Page
        title={folder ? 'Uredi folder' : 'Novi folder'}
        tag="Blokovi"
        keyboard
        fallback="/blocks"
        backTitle="Odustani"
        footer={
          <Cta
            title={folder ? 'Sačuvaj izmene' : 'Napravi folder'}
            icon="checkmark"
            disabled={!!error || (!folder && !selected.length)}
            onPress={apply}
          />
        }
      >
        <Reveal key="edit">
          <Field
            label="Naziv foldera"
            value={name}
            onChangeText={rename}
            maxLength={50}
            placeholder="Npr. Pre takmičenja"
          />
          <View style={split}>
            <Label style={{ fontSize: 18, fontWeight: '600' }}>Izaberi blokove</Label>
            <Hint>{blockCount(selected.length)}</Hint>
          </View>
          <BlockGrid
            blocks={data.blocks}
            selected={selected}
            choose={select}
            unavailable={otherMembers(data, key)}
          />
          <Hint>Bledi brojevi su u drugim folderima. Kada ukloniš blok iz foldera, ostaje u listi.</Hint>
          {name.trim() && error ? <Notice>{error}</Notice> : null}
          {folder ? (
            <Link icon="trash-outline" onPress={() => confirm(true)}>
              Ukloni folder
            </Link>
          ) : null}
        </Reveal>
        {deleting ? (
          <DiarySheet title="Ukloni folder" close={() => confirm(false)}>
            <Hint>Ukloni folder „{folder?.name}“? Svi blokovi i rezultati ostaju sačuvani.</Hint>
            <Cta
              title="Ukloni samo folder"
              icon="trash-outline"
              onPress={() => {
                if (save((current) => removeFolder(current, key))) close();
              }}
            />
          </DiarySheet>
        ) : null}
      </Page>
    );
  const blocks = tiles(data.blocks, folder);
  return (
    <Page
      title={folder.name}
      tag={'Folder · ' + blockCount(blocks.length)}
      backTitle="Blokovi"
      fallback="/blocks"
    >
      <Reveal key="detail">
        <Card hero>
          {blocks.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 }}>
              {blocks.map((b, i) => (
                <FolderItem index={i} key={b.id}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={b.source.name}
                    onPress={() => open('/mapping', { id: b.id })}
                    style={({ pressed }) => ({
                      width: '100%',
                      alignItems: 'center',
                      gap: 7,
                      paddingHorizontal: 3,
                      opacity: pressed ? 0.75 : 1,
                    })}
                  >
                    <Tile>{shortBlock(b).slice(0, 3)}</Tile>
                    <Label style={{ fontSize: 14, textAlign: 'center' }}>{b.source.name}</Label>
                  </Pressable>
                </FolderItem>
              ))}
            </View>
          ) : (
            <Hint>Folder je prazan.</Hint>
          )}
          <Link
            icon="add"
            onPress={() => {
              rename(folder.name);
              select(folder.blockIds);
              edit(true);
            }}
          >
            Dodaj ili ukloni blokove
          </Link>
        </Card>
        <Cta
          title="Poredi blokove iz foldera"
          icon="stats-chart-outline"
          disabled={blocks.length < 2}
          onPress={() => open('/block-compare', { folder: folder.id })}
        />
        {blocks.length < 2 ? <Hint>Za poređenje su potrebna najmanje dva bloka.</Hint> : null}
        {notice ? <Notice success>{notice}</Notice> : null}
      </Reveal>
    </Page>
  );
}
