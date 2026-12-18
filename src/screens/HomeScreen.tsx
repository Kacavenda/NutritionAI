import { useGoalPlan } from '../state/useGoalPlan';
import { DaySwitch } from './DaySwitch';
import { useTraining } from '../training/TrainingProvider';
import React, { useEffect, useState } from 'react';
import { AppState, Pressable, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../state/AppProvider';
import { Button, Card, DemoNote, Icon, IconButton, Label, Screen, styles } from '../components/ui';
import { useMetric, feedback } from '../theme/motion';
import { typography } from '../theme/tokens';
import { CalorieRing, Sparkline, Meter } from '../components/Charts';
import { dailySummary, localDate, morningSummary, number, weekDates } from '../domain/summary';
import { Link, split } from '../components/JournalUI';

export default function HomeScreen() {
  const { colors, data, mode } = useApp();
  const { data: local } = useTraining();
  const { width, height } = useWindowDimensions();
  const [cardWidth, setCardWidth] = useState(0);
  const [today, setToday] = useState(localDate());
  const [selected, setSelected] = useState(today);
  useEffect(() => {
    const refresh = () => {
      const next = localDate();
      setToday(next);
      setSelected((old) => (old === today ? next : old));
    };
    const interval = setInterval(refresh, 60_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [today]);
  const { goals, type } = useGoalPlan()(selected);
  const summary = dailySummary(data.consumption, selected, local.doses);
  const weight = morningSummary(data.weights, selected);
  const remaining = goals.energy === null ? null : goals.energy - summary.energy.known;
  // Size against the actual card (including safe-area/page padding), not a device model.
  // Dynamic Type must not turn a wide phone's calorie panel into a tall column.
  const panelWidth = (cardWidth || Math.min(width, 540) - 40) - 30;
  const ringSize = Math.min(176, Math.max(0, (panelWidth - 10) * 0.5));
  const compact = width < 380;
  const displayedRemaining = useMetric(remaining ?? 0);
  const dateLabel = new Intl.DateTimeFormat('sr-Latn-RS', {
    day: 'numeric',
    month: 'long',
    weekday: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${selected}T12:00:00Z`));
  return (
    <Screen
      contentStyle={{ paddingTop: height > 900 ? 18 : 12, paddingBottom: 16, gap: height > 900 ? 14 : 12 }}
      footer={
        <Button
          compact
          title="Piši AI asistentu"
          icon="chatbubble-ellipses-outline"
          onPress={() => router.push('/ai-modal')}
        />
      }
    >
      <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 2 }]}>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={[styles.row, { gap: 6 }]}>
            <Icon name="pulse-outline" size={19} />
            <Label style={[styles.eyebrow, { color: colors.accent }]}>NUTRITION AI</Label>
          </View>
          <Label accessibilityRole="header" style={[styles.heading, compact && { fontSize: 26 }]}>
            Tvoj dan, u balansu.
          </Label>
          <Label muted style={typography.caption}>
            {dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}
          </Label>
        </View>
        <IconButton
          label="Obaveštenja"
          icon="notifications-outline"
          onPress={() => router.push('/notifications')}
        />
      </View>
      <View
        style={{
          flexDirection: 'row',
          gap: width < 370 ? 0 : 4,
          marginHorizontal: width < 356 ? -14 : 0,
          paddingVertical: 2,
        }}
      >
        {weekDates(today).map((date, i) => (
          <Pressable
            key={date}
            accessibilityRole="button"
            accessibilityLabel={`${['Ponedeljak', 'Utorak', 'Sreda', 'Četvrtak', 'Petak', 'Subota', 'Nedelja'][i]}, ${date}`}
            aria-pressed={date === selected}
            accessibilityState={{ selected: date === selected }}
            onPress={() => {
              feedback();
              setSelected(date);
            }}
            style={{ flex: 1, minWidth: 0 }}
          >
            <LinearGradient
              colors={date === selected ? colors.primary : ['transparent', 'transparent']}
              style={{
                minHeight: 58,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                paddingVertical: 6,
              }}
            >
              <Label style={{ color: date === selected ? colors.white : colors.muted, fontSize: 11 }}>
                {['Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub', 'Ned'][i]}
              </Label>
              <Label
                style={{
                  color: date === selected ? colors.white : colors.text,
                  fontSize: 17,
                  fontWeight: '600',
                }}
              >
                {Number(date.slice(-2))}
              </Label>
              <View
                style={{
                  width: 3,
                  height: 3,
                  borderRadius: 2,
                  backgroundColor:
                    date === today ? (date === selected ? colors.white : colors.blue) : 'transparent',
                }}
              />
            </LinearGradient>
          </Pressable>
        ))}
      </View>
      {mode === 'demo' ? <DemoNote /> : null}
      <Card
        hero
        testID="calorie-card"
        onLayout={(event) => setCardWidth(event.nativeEvent.layout.width)}
        style={{ padding: 15, gap: 12 }}
      >
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Icon name="flame-outline" size={20} />
          <Label style={[styles.title, { flex: 1 }]}>
            {selected === today ? 'Kalorije danas' : 'Dnevne kalorije'}
          </Label>
          {type ? <DaySwitch key={selected} day={selected} /> : goals.energy && !summary.energy.missing ? (
            <Label style={[typography.caption, { color: colors.accent }]}>
              {number((summary.energy.known / goals.energy) * 100)}% cilja
            </Label>
          ) : null}
        </View>
        <View testID="calorie-panel" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <CalorieRing
            value={summary.energy.known}
            goal={goals.energy}
            showPercentage={!!type}
            size={ringSize}
            incomplete={summary.energy.missing > 0}
          />
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <View
              testID="remaining-calories"
              style={{ alignItems: 'center', paddingVertical: 3, minHeight: 64, justifyContent: 'center' }}
            >
              <Label
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1.2}
                style={{ ...typography.metric, fontSize: compact ? 33 : 40, lineHeight: compact ? 40 : 46 }}
              >
                {remaining === null ? '—' : number(Math.abs(displayedRemaining))}
              </Label>
              <Label
                muted
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1.2}
                style={{ fontSize: 11, lineHeight: 16 }}
              >
                {remaining === null
                  ? 'Cilj nije postavljen'
                  : summary.energy.missing
                    ? remaining >= 0
                      ? 'Preostalo*'
                      : 'Preko cilja*'
                    : remaining >= 0
                      ? 'kcal preostalo'
                      : 'kcal preko cilja'}
              </Label>
            </View>
            <Pressable
              testID="hydration-card"
              accessibilityRole="button"
              disabled={selected > today}
              accessibilityLabel={`Tečnosti: ${number(summary.fluidMl / 1000, 1)} litara ukupno, ${goals.fluids === null ? 'bez cilja' : `cilj ${number(goals.fluids / 1000, 1)} litara`}, ${number(summary.waterMl / 1000, 1)} litara vode. Otvori tečnosti.`}
              onPress={() =>
                router.push({ pathname: '/hydration', params: { date: selected, origin: 'home' } })
              }
              style={({ pressed }) => ({ opacity: selected > today ? 0.55 : pressed ? 0.7 : 1 })}
            >
              <LinearGradient
                colors={colors.pool}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ paddingHorizontal: compact ? 9 : 13, paddingVertical: 9, borderRadius: 20, gap: 4 }}
              >
                <View style={[styles.row, { gap: 4 }]}>
                  <Icon name="water-outline" size={16} />
                  <Label
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    maxFontSizeMultiplier={1.2}
                    style={{ fontSize: 11, lineHeight: 16, fontWeight: '600', flex: 1 }}
                  >
                    Tečnosti
                  </Label>
                  <Icon name="chevron-forward" size={12} />
                </View>
                <Label
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  maxFontSizeMultiplier={1.2}
                  style={{ fontSize: 19, lineHeight: 23, fontWeight: '600' }}
                >
                  {number(summary.fluidMl / 1000, 1)}{' '}
                  <Label muted style={{ fontSize: 11 }}>
                    {goals.fluids === null ? 'l' : `/ ${number(goals.fluids / 1000, 1)} l`}
                  </Label>
                </Label>
                <Meter amount={summary.fluidMl} goal={goals.fluids} />
                <Label
                  muted
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  maxFontSizeMultiplier={1.2}
                  style={{ fontSize: 11, lineHeight: 15 }}
                >
                  Voda {number(summary.waterMl / 1000, 1)} l
                </Label>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
        <View
          testID="macro-row"
          style={{ flexDirection: 'row', alignItems: 'stretch', gap: compact ? 10 : 16 }}
        >
          {[
            {
              label: 'Proteini',
              short: 'P',
              amount: summary.protein,
              goal: goals.protein,
              color: colors.blue,
            },
            {
              label: compact ? 'Hidrati' : 'Uglj. hidrati',
              short: 'UH',
              amount: summary.carbs,
              goal: goals.carbs,
              color: colors.purple,
            },
            { label: 'Masti', short: 'M', amount: summary.fat, goal: goals.fat, color: colors.orange },
          ].map((macro) => (
            <View
              testID={`macro-${macro.short}`}
              key={macro.short}
              style={{ flex: 1, minWidth: 0, paddingTop: 3, paddingBottom: 5, gap: 5 }}
            >
              <Label
                testID={`macro-label-${macro.short}`}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.73}
                maxFontSizeMultiplier={1.2}
                style={{
                  fontSize: compact ? 11 : 12,
                  color: colors.muted,
                  lineHeight: 17,
                  fontWeight: '500',
                }}
              >
                {macro.label}
              </Label>
              <Label
                testID={`macro-value-${macro.short}`}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                maxFontSizeMultiplier={1.2}
                style={{
                  fontSize: compact ? 16 : 18,
                  lineHeight: 22,
                  fontWeight: '600',
                  fontVariant: ['tabular-nums'],
                }}
              >
                {macro.amount.missing === summary.count && summary.count > 0
                  ? '?'
                  : number(macro.amount.known)}
                <Label muted style={{ fontSize: 10, fontWeight: '400' }}>
                  {macro.goal === null ? ' g' : ` / ${number(macro.goal, Number.isInteger(macro.goal) ? 0 : 1)} g`}
                </Label>
              </Label>
              <Meter
                testID={`macro-bar-${macro.short}`}
                amount={macro.amount.known}
                goal={macro.amount.missing ? null : macro.goal}
                tint={macro.color}
              />
            </View>
          ))}
        </View>
        {summary.energy.missing ? (
          <Label muted style={{ fontSize: 12 }}>
            * Obračun samo na osnovu poznatih kalorija.
          </Label>
        ) : null}
        {[summary.protein, summary.carbs, summary.fat].some((macro) => macro.missing > 0) ? (
          <Label muted style={{ fontSize: 12 }}>
            Makroi prikazuju samo poznate vrednosti.
          </Label>
        ) : null}
        {summary.count === 0 ? (
          <Label muted style={{ fontSize: 12 }}>
            {mode === 'demo' ? 'Za ovaj dan nema demo unosa.' : 'Za ovaj dan još nema unosa.'}
          </Label>
        ) : null}
      </Card>
      <Card testID="weight-card" style={{ padding: 17, gap: 7 }}>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <View style={[styles.row, { flex: 1, minWidth: 0 }]}>
            <Icon name="scale-outline" color={colors.purple} size={20} />
            <Label maxFontSizeMultiplier={1.3} style={[styles.title, { flexShrink: 1 }]}>
              Jutarnja kilaža
            </Label>
          </View>
          <IconButton
            icon="chevron-forward"
            label="Otvori ekran kilaže"
            onPress={() => router.navigate({ pathname: '/weight', params: { view: 'weight' } })}
          />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Label
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.3}
              style={{ ...typography.metric, fontSize: compact ? 28 : 34 }}
            >
              {weight.latest ? number(weight.latest.weight_kg, 1) : '—'}{' '}
              <Label style={{ fontSize: 15 }}>kg</Label>
            </Label>
            <Label
              maxFontSizeMultiplier={1.3}
              style={{ fontSize: 12, lineHeight: 17, color: colors.positive }}
            >
              {weight.change === null
                ? 'Još nema trenda'
                : `${weight.change <= 0 ? '↓' : '↑'} ${number(Math.abs(weight.change), 1)} kg za 7 dana`}
            </Label>
            <Label muted maxFontSizeMultiplier={1.3} style={{ fontSize: 11, lineHeight: 15 }}>
              Jutarnja merenja · {weight.week.length}/7 dana
            </Label>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Sparkline rows={weight.week} />
          </View>
        </View>
      </Card>
      <View style={split}>
        {selected > today ? (
          <Label muted style={{ flex: 1 }}>
            Unos je moguć do danas.
          </Label>
        ) : (
          <Link
            icon="add-circle-outline"
            onPress={() => router.push({ pathname: '/search', params: { date: selected } })}
          >
            Dodaj hranu
          </Link>
        )}
        <Link
          icon="barbell-outline"
          onPress={() => router.navigate({ pathname: '/training', params: { date: selected } })}
        >
          {today === selected ? 'Trening danas' : 'Trening za taj dan'}
        </Link>
      </View>
    </Screen>
  );
}
