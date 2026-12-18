import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useGoalPlan } from '../state/useGoalPlan';
import { useApp } from '../state/AppProvider';
import { useTraining } from '../training/TrainingProvider';
import { goalRevision, type DayType } from '../domain/goalPlan';
import { dailySummary } from '../domain/summary';
import { DiarySheet } from '../components/DiarySheet';
import { Card, Label, Icon, Notice, styles } from '../components/ui';
import { Cta, Link, Hint, Row, Panel, dense, split, dateText, fmt } from '../components/JournalUI';
import { Macros } from './diary/Stats';

const names = { train: 'Trening', rest: 'Odmor', auto: 'Automatski' };
const icons = { train: 'barbell-outline', rest: 'moon-outline', auto: 'calendar-outline' } as const;
const kcal = (v: number | null) => (v === null ? 'Bez cilja' : fmt(v) + ' kcal');

export function DaySwitch({ day }: { day: string }) {
  const { colors, personal, data, busy, saveGoals } = useApp();
  const {
    data: { doses },
  } = useTraining();
  const { type, automatic, override, workout, goals, plan } = useGoalPlan()(day);
  const [draft, set] = useState<{ expected: string; choice: DayType | 'auto' }>();
  const [error, fail] = useState('');
  if (!type) return null;
  const close = () => {
    if (!busy) set(undefined);
  };
  async function confirm() {
    if (!draft) return;
    try {
      await saveGoals({ ...draft, day });
      set(undefined);
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Izbor nije sačuvan.');
    }
  }
  const tint = type === 'train' ? colors.accent : colors.positive;
  const preview = plan[draft && draft.choice !== 'auto' ? draft.choice : automatic];
  const sum = draft ? dailySummary(data.consumption, day, doses) : null;
  const left = preview.energy && sum && !sum.energy.missing ? preview.energy - sum.energy.known : null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={'Promeni tip dana · ' + names[type]}
        onPress={() => {
          fail('');
          set({ expected: goalRevision(personal), choice: override ?? 'auto' });
        }}
        style={{ minHeight: 44, justifyContent: 'center' }}
      >
        <View
          style={[
            styles.row,
            {
              gap: 5,
              paddingVertical: 7,
              paddingHorizontal: 10,
              backgroundColor: tint + '1A',
              borderRadius: 22,
            },
          ]}
        >
          <Icon name={icons[type]} color={tint} size={16} />
          <Label style={{ fontSize: 13, fontWeight: '600', color: tint }}>{names[type]}</Label>
          <Icon name="chevron-down" color={tint} size={14} />
        </View>
      </Pressable>
      {draft && sum ? (
        <DiarySheet title="Tip dana" close={close}>
          <Hint>{dateText(day, true)}</Hint>
          <Panel>
            {(['auto', 'train', 'rest'] as const).map((choice) => {
              const g = plan[choice === 'auto' ? automatic : choice];
              const detail =
                choice === 'auto'
                  ? workout
                    ? 'Zabeležen trening'
                    : names[automatic] + ' po rasporedu'
                  : 'UH ' +
                    (g.carbs ? fmt(g.carbs) + ' g' : '–') +
                    ' · P ' +
                    (g.protein ? fmt(g.protein) + ' g' : '–');
              return (
                <Row
                  key={choice}
                  first={choice === 'auto'}
                  name={names[choice]}
                  icon={icons[choice]}
                  detail={detail}
                  value={kcal(g.energy)}
                  tail={
                    <Icon
                      name={draft.choice === choice ? 'checkmark-circle' : 'radio-button-off-outline'}
                      size={20}
                    />
                  }
                  onPress={() => set({ ...draft, choice })}
                />
              );
            })}
          </Panel>
          <Card hero style={dense}>
            <View style={split}>
              <View>
                <Hint>Trenutni cilj</Hint>
                <Label style={styles.title}>{kcal(goals.energy)}</Label>
              </View>
              <Icon name="arrow-forward" size={19} />
              <View>
                <Hint>Izabrani cilj</Hint>
                <Label style={[styles.title, { color: colors.accent }]}>{kcal(preview.energy)}</Label>
              </View>
            </View>
            <View style={split}>
              <Hint>{sum.energy.missing ? 'Nepotpuni podaci' : 'Uneto ' + kcal(sum.energy.known)}</Hint>
              {left !== null ? (
                <Label
                  style={{
                    color: left < 0 ? colors.warning : colors.positive,
                    fontSize: 14,
                    fontWeight: '600',
                  }}
                >
                  {kcal(Math.abs(left))}
                  {left < 0 ? ' preko cilja' : ' preostalo'}
                </Label>
              ) : null}
            </View>
            <Macros day={day} preview={preview} />
          </Card>
          <Hint>Promena važi samo za ovaj datum. Obroci i plan treninga ostaju isti.</Hint>
          {error ? <Notice>{error}</Notice> : null}
          <Cta
            title={draft.choice === 'auto' ? 'Vrati automatski izbor' : 'Primeni samo za ' + dateText(day)}
            disabled={busy}
            icon="checkmark"
            onPress={() => void confirm()}
          />
          <View style={{ alignItems: 'center' }}>
            <Link onPress={close}>Odustani</Link>
          </View>
        </DiarySheet>
      ) : null}
    </>
  );
}
