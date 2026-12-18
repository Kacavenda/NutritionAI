import React, { useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { useApp } from '../state/AppProvider';
import { BackLink, Card, Icon, Label, Screen, styles } from '../components/ui';
import { Choice, Field } from '../components/JournalControls';
import { Badge, Cta, Head, Hint, Link, Metric, Row, Title, dense, fmt, split } from '../components/JournalUI';
import { DiarySheet } from '../components/DiarySheet';
import {
  adjust,
  bounds,
  distribute,
  estimate,
  type Measures,
  type Ratios,
  type Suggestion,
} from '../domain/calorieCalculator';

const activityLabels = ['Uglavnom sedim', 'Blago aktivan dan', 'Aktivan dan', 'Vrlo aktivan dan'];
const activities = [
  'Najveći deo dana sedim, uz uobičajene obaveze.',
  'Uz redovne obaveze i šetnje, povremeno vežbam.',
  'Dosta se krećem i redovno treniram.',
  'Imam fizički zahtevan posao ili dugotrajne, intenzivne treninge.',
];
const indices = [0, 1, 2] as const;
const dri =
  'https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/';

export function CalorieCalculator({
  measures,
  update,
  custom,
  change,
  close,
  transfer,
  count,
}: {
  measures: Measures;
  update: (next: Measures) => void;
  custom?: Ratios;
  change: (next?: Ratios) => void;
  close: () => void;
  transfer: (value: Suggestion) => void;
  count: number | null;
}) {
  const { colors } = useApp();
  const [picker, pick] = useState(false);
  const [step2, next] = useState(false);
  const [more, expand] = useState(false);
  const { sex, activity, aim } = measures;
  const result = estimate(measures);
  const set = (value: Partial<Measures>) => {
    change();
    update({ ...measures, ...value });
  };
  if (!step2 || 'error' in result) {
    const ready = !('error' in result);
    return (
      <Screen
        key="measures"
        standalone
        keyboard
        contentStyle={{ gap: 12 }}
        footer={
          <Cta title="Podesi makroe" icon="arrow-forward" disabled={!ready} onPress={() => next(true)} />
        }
      >
        <BackLink title="Ciljevi" onPress={close} />
        <Head tag="Kalkulator · 1 od 2" title="Mere i cilj" />
        <Card style={dense} hero>
          <Title icon="body-outline">Tvoje mere</Title>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['cm', 'kg', 'age'] as const).map((key, i) => (
              <View key={key} style={{ flex: 1, minWidth: 0 }}>
                <Field
                  label={['Visina', 'Kilaža', 'Godine'][i]}
                  value={measures[key]}
                  onChangeText={(v) => set({ [key]: v })}
                  maxLength={6}
                  keyboardType={i === 2 ? 'number-pad' : 'decimal-pad'}
                  decimalPoint={i !== 2}
                  suffix={['cm', 'kg', ''][i]}
                  placeholder="–"
                  selectTextOnFocus
                  style={{
                    paddingLeft: 4,
                    paddingRight: i === 2 ? 4 : 37,
                    textAlign: 'center',
                    fontSize: 16,
                    fontWeight: '600',
                  }}
                />
              </View>
            ))}
          </View>
          <Choice<Measures['sex']>
            value={sex}
            options={[
              { value: 'male', label: 'Muški' },
              { value: 'female', label: 'Ženski' },
            ]}
            onChange={(sex) => set({ sex })}
          />
          <Hint>
            Visina i godine su iz profila, a kilaža iz poslednjeg jutarnjeg merenja, ako postoji. Izmene ovde
            služe samo za računanje.
          </Hint>
        </Card>
        <Card style={dense}>
          <Title icon="walk-outline">Aktivnost</Title>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Prosečna aktivnost"
            onPress={() => pick(true)}
            style={[
              split,
              {
                flexWrap: 'nowrap',
                minHeight: 46,
                backgroundColor: colors.subtle,
                borderRadius: 15,
                paddingHorizontal: 12,
              },
            ]}
          >
            <Label style={[styles.title, { flexShrink: 1 }]}>
              {activity === null ? 'Izaberi aktivnost' : activityLabels[activity]}
            </Label>
            <Icon name="chevron-down" size={17} />
          </Pressable>
          <Hint>Izaberi prosek cele nedelje, uključujući treninge i kretanje van teretane.</Hint>
        </Card>
        <Card style={dense}>
          <Title icon="flag-outline">Promena težine</Title>
          <Choice<Measures['aim']>
            value={aim}
            options={[
              { value: 'lose', label: 'Mršavljenje' },
              { value: 'maintain', label: 'Održavanje' },
              { value: 'gain', label: 'Gojenje' },
            ]}
            onChange={(aim) => set({ aim })}
          />
          <View style={split}>
            <Label muted>Procenjeno održavanje</Label>
            <Label style={styles.title}>{ready ? fmt(result.maintenance) + ' kcal' : '–'}</Label>
          </View>
          <View style={split}>
            <Label muted>Dnevna razlika</Label>
            <Label style={styles.title}>
              {ready ? (result.delta > 0 ? '+' : '') + fmt(result.delta) + ' kcal' : '–'}
            </Label>
          </View>
          {'error' in result ? (
            <Label accessibilityLiveRegion="polite" style={{ fontSize: 13, color: colors.warning }}>
              {result.error}
            </Label>
          ) : null}
        </Card>
        <Hint>
          Procena za odrasle od 19 godina. Za trudnoću, dojenje i medicinske dijete potreban je individualni
          savet.
        </Hint>
        {picker ? (
          <DiarySheet title="Aktivnost" close={() => pick(false)}>
            {([0, 1, 2, 3] as const).map((i) => (
              <Row
                first={i === 0}
                key={i}
                name={activityLabels[i]}
                label={activityLabels[i]}
                detail={activities[i]}
                tail={<Icon name={activity === i ? 'checkmark-circle' : 'radio-button-off-outline'} />}
                onPress={() => {
                  set({ activity: i });
                  pick(false);
                }}
              />
            ))}
          </DiarySheet>
        ) : null}
      </Screen>
    );
  }
  const ratios = custom ?? result.ratios;
  const value = { energy: result.energy, ratios };
  const daily = distribute(value, count ?? 0);
  const tints = [colors.blue, colors.purple, colors.orange];
  const names = ['Proteini', 'Ugljeni hidrati', 'Masti'];
  return (
    <Screen
      key="split"
      standalone
      contentStyle={{ gap: 12 }}
      footer={<Cta title="Prenesi u ciljeve" icon="arrow-forward" onPress={() => transfer(value)} />}
    >
      <View style={split}>
        <BackLink title="Mere i cilj" onPress={() => next(false)} />
        <Link onPress={() => change()}>Vrati predlog</Link>
      </View>
      <Head tag="Kalkulator · 2 od 2" title="Kalorije i makroi" />
      <Card hero style={dense}>
        <Title icon="flame-outline" end={<Badge good>Procena</Badge>}>
          Dnevni prosek
        </Title>
        <Metric unit="kcal / dan">{fmt(result.energy)}</Metric>
        <View style={{ height: 10, flexDirection: 'row', overflow: 'hidden', borderRadius: 8, gap: 2 }}>
          {indices.map((i) => (
            <View key={i} style={{ flex: ratios[i], backgroundColor: tints[i] }} />
          ))}
        </View>
        {indices.map((i) => (
          <View key={i}>
            <View style={[styles.row, { gap: 6 }]}>
              <View style={{ width: 9, height: 9, borderRadius: 6, backgroundColor: tints[i] }} />
              <Label style={{ flex: 1, fontWeight: '600' }}>{names[i]}</Label>
              <Label style={styles.title}>
                {fmt([daily.base.protein, daily.base.carbs, daily.base.fat][i]!)} g
              </Label>
              <Label
                testID={'ratio-' + i}
                style={{ color: colors.accent, fontWeight: '600', minWidth: 43, textAlign: 'right' }}
              >
                {ratios[i]}%
              </Label>
            </View>
            {Platform.OS === 'web' ? (
              <input
                type="range"
                data-testid={'slider-' + i}
                aria-label={names[i]}
                min={bounds[i][0]}
                max={bounds[i][1]}
                step={1}
                style={{ width: '100%', height: 44, margin: 0, accentColor: tints[i], cursor: 'pointer' }}
                value={ratios[i]}
                onChange={(event) => change(adjust(ratios, i, Number(event.target.value)))}
              />
            ) : (
              <Slider
                style={{ height: 44, width: '100%' }}
                testID={'slider-' + i}
                accessibilityLabel={names[i]}
                minimumValue={bounds[i][0]}
                maximumValue={bounds[i][1]}
                step={1}
                value={ratios[i]}
                minimumTrackTintColor={tints[i]}
                maximumTrackTintColor={colors.track}
                thumbTintColor={tints[i]}
                onValueChange={(v) => change(adjust(ratios, i, v))}
                onSlidingComplete={(v) => change(adjust(ratios, i, v))}
              />
            )}
          </View>
        ))}
        <Hint>Kada povećaš UH, prvo se smanjuju masti, pa po potrebi proteini. Kalorije ostaju iste.</Hint>
      </Card>
      <Card style={dense}>
        <Title icon="calendar-outline" end={<Badge>{count === null ? 'Isti cilj' : count + ' od 7'}</Badge>}>
          Raspodela po danima
        </Title>
        <View style={styles.row}>
          {(count === null ? (['base'] as const) : (['train', 'rest'] as const)).map((k) => (
            <View
              key={k}
              style={{ flex: 1, gap: 6, padding: 11, borderRadius: 16, backgroundColor: colors.subtle }}
            >
              <View style={[styles.row, { gap: 5 }]}>
                <Icon
                  size={17}
                  color={k === 'rest' ? colors.positive : colors.accent}
                  name={
                    k === 'base' ? 'calendar-outline' : k === 'train' ? 'barbell-outline' : 'moon-outline'
                  }
                />
                <Label
                  style={{
                    color: k === 'rest' ? colors.positive : colors.accent,
                    fontWeight: '600',
                    fontSize: 14,
                  }}
                >
                  {k === 'base' ? 'Svaki dan' : k === 'train' ? 'Trening' : 'Odmor'}
                </Label>
              </View>
              <Label style={styles.title}>{fmt(daily[k].energy!)} kcal</Label>
            </View>
          ))}
        </View>
        <Hint>
          {daily.spread && count !== null && count > 0 && count < 7
            ? 'Razlika od ' + daily.spread + ' kcal čuva nedeljni prosek.'
            : 'Raspored biraš u dnevnim ciljevima.'}{' '}
          Predlog možeš da izmeniš pre čuvanja.
        </Hint>
      </Card>
      <Link icon={more ? 'chevron-down' : 'chevron-forward'} onPress={() => expand(!more)}>
        Kako se računa?
      </Link>
      {more ? (
        <Card style={dense}>
          <Hint>
            Procena održavanja po EER jednačini za tvoj pol, godine, visinu, težinu i aktivnost iznosi{' '}
            {fmt(result.maintenance)} kcal. Treninzi su već uračunati.
          </Hint>
          <Hint>
            Za mršavljenje ili gojenje aplikacija predlaže promenu od 10%, najviše 300 kcal dnevno. Kod podele
            po danima predlaže razliku oko 12% proseka, do 399 kcal.
          </Hint>
          <Hint>
            Početna podela polazi od 1,6 g proteina po kg, uz ograničenje na 15–30% kalorija. Masti kreću od
            najviše 28%, a ostatak ide na UH. P i UH daju oko 4 kcal/g, a masti 9 kcal/g. Grami su zaokruženi
            na jednu decimalu.
          </Hint>
          <Link onPress={() => void Linking.openURL(dri + 'equations-estimate-energy-requirement.html')}>
            Health Canada · EER
          </Link>
          <Link onPress={() => void Linking.openURL(dri + 'reference-values-macronutrients.html')}>
            Health Canada · Rasponi makroa
          </Link>
        </Card>
      ) : null}
    </Screen>
  );
}
