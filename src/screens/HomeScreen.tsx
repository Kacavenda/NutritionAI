import React, { useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../state/AppProvider';
import { Button, Card, DemoNote, Icon, IconButton, Label, Screen, styles } from '../components/ui';
import { CalorieRing, Sparkline } from '../components/Charts';
import { dailySummary, localDate, morningSummary, number, weekDates } from '../domain/summary';
import { DEMO_GOALS } from '../domain/demo';

export default function HomeScreen() {
  const { colors, data } = useApp();
  const goals = DEMO_GOALS;
  const { width } = useWindowDimensions();
  const [cardWidth, setCardWidth] = useState(0);
  const [today, setToday] = useState(localDate());
  const [selected, setSelected] = useState(today);
  useEffect(() => {
    const refresh = () => { const next = localDate(); setToday(next); setSelected((old) => old === today ? next : old); };
    const interval = setInterval(refresh, 60_000);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => { clearInterval(interval); sub.remove(); };
  }, [today]);
  const summary = dailySummary(data.consumption, selected);
  const weight = morningSummary(data.weights, selected);
  const remaining = goals.energy === null ? null : goals.energy - summary.energy.known;
  // Size against the actual card (including safe-area/page padding), not a device model.
  // Dynamic Type must not turn a wide phone's calorie panel into a tall column.
  const panelWidth = (cardWidth || Math.min(width, 540) - 40) - 30;
  const ringSize = Math.min(176, Math.max(0, (panelWidth - 10) * 0.5));
  const shortMacroLabels = (panelWidth - 16) / 3 < 108;
  const dateLabel = new Intl.DateTimeFormat('sr-Latn-RS', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${selected}T12:00:00Z`));
  return <Screen contentStyle={{ paddingTop: 12, paddingBottom: 12, gap: 12 }} footer={<Button compact title="Pregled AI asistenta" icon="sparkles" onPress={() => router.push('/ai')} />}>
    <View style={[styles.row, { justifyContent: 'space-between', marginBottom: 2 }]}>
      <View style={{ flex: 1, gap: 3 }}>
        <Label muted style={styles.eyebrow}>NUTRITION AI</Label>
        <Label accessibilityRole="header" style={styles.heading}>Tvoj dan, u balansu.</Label>
        <Label muted style={{ fontSize: 13 }}>{dateLabel}</Label>
      </View>
    </View>
    <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
      {weekDates(today).map((date, i) => <Pressable key={date} accessibilityRole="button" accessibilityLabel={`${['Ponedeljak', 'Utorak', 'Sreda', 'Četvrtak', 'Petak', 'Subota', 'Nedelja'][i]}, ${date}`} aria-pressed={date === selected} accessibilityState={{ selected: date === selected }} onPress={() => setSelected(date)} style={{ width: Math.max(44, (Math.min(width, 540) - 70) / 7) }}>
        <LinearGradient colors={date === selected ? ['#3F63DB', '#7955D2'] : [colors.surface, colors.surface]} style={{ minHeight: 61, borderRadius: 17, alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: 1, borderColor: date === selected ? 'transparent' : colors.border, paddingVertical: 7 }}>
          <Label style={{ color: date === selected ? '#FFFFFF' : colors.muted, fontSize: 11 }}>{['Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub', 'Ned'][i]}</Label>
          <Label style={{ color: date === selected ? '#FFFFFF' : colors.text, fontSize: 17, fontWeight: '600' }}>{Number(date.slice(-2))}</Label>
          <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: date === today ? date === selected ? '#FFFFFF' : colors.blue : 'transparent' }} />
        </LinearGradient>
      </Pressable>)}
    </ScrollView>
    <DemoNote />
    <Card testID="calorie-card" onLayout={(event) => setCardWidth(event.nativeEvent.layout.width)} style={{ padding: 14, gap: 10 }}>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <View style={styles.row}><Icon name="flame-outline" color={colors.orange} size={20} /><Label style={styles.title}>{selected === today ? 'Kalorije danas' : 'Dnevne kalorije'}</Label></View>
        <Label muted style={{ fontSize: 11 }}>kcal</Label>
      </View>
      <View testID="calorie-panel" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <CalorieRing value={summary.energy.known} goal={goals.energy} size={ringSize} incomplete={summary.energy.missing > 0} />
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <View testID="remaining-calories" style={{ backgroundColor: colors.subtle, borderRadius: 17, padding: 10, alignItems: 'center', gap: 0 }}>
            <Label numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={{ fontSize: 25, lineHeight: 30, fontWeight: '700', letterSpacing: -0.6 }}>{remaining === null ? '—' : number(Math.abs(remaining))}</Label>
            <Label muted numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={{ fontSize: 11, lineHeight: 16 }}>{remaining === null ? 'Cilj nije postavljen' : summary.energy.missing ? 'Prema poznatom zbiru' : remaining >= 0 ? 'kcal preostalo' : 'kcal preko cilja'}</Label>
          </View>
          <Pressable testID="hydration-card" accessibilityRole="button" accessibilityLabel={`Tečnosti: ${number(summary.fluidMl / 1000, 1)} litara ukupno, ${goals.fluids === null ? 'bez cilja' : `cilj ${number(goals.fluids / 1000, 1)} litara`}, ${number(summary.waterMl / 1000, 1)} litara vode. Otvori tečnosti.`} onPress={() => router.push({ pathname: '/hydration', params: { date: selected } })} style={({ pressed }) => ({ padding: 10, borderRadius: 17, backgroundColor: colors.subtle, opacity: pressed ? 0.7 : 1, gap: 3 })}>
            <View style={[styles.row, { gap: 4 }]}><Icon name="water-outline" size={14} /><Label numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={{ fontSize: 11, lineHeight: 16, fontWeight: '600', flex: 1 }}>Tečnosti</Label><Icon name="chevron-forward" size={12} /></View>
            <Label numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={{ fontSize: 17, lineHeight: 22, fontWeight: '700' }}>{number(summary.fluidMl / 1000, 1)} <Label muted style={{ fontSize: 11 }}>{goals.fluids === null ? 'l' : `/ ${number(goals.fluids / 1000, 1)} l`}</Label></Label>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.track, overflow: 'hidden' }}><View style={{ width: `${goals.fluids ? Math.min(100, summary.fluidMl / goals.fluids * 100) : 0}%`, height: 4, backgroundColor: colors.blue }} /></View>
            <Label muted numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={{ fontSize: 11, lineHeight: 15 }}>Voda {number(summary.waterMl / 1000, 1)} l</Label>
          </Pressable>
        </View>
      </View>
      <View testID="macro-row" style={{ flexDirection: 'row', alignItems: 'stretch', gap: 8 }}>
        {[
          { label: 'Proteini', short: 'P', amount: summary.protein, goal: goals.protein, color: colors.blue },
          { label: shortMacroLabels ? 'Hidrati' : 'Uglj. hidrati', short: 'UH', amount: summary.carbs, goal: goals.carbs, color: colors.purple },
          { label: 'Masti', short: 'M', amount: summary.fat, goal: goals.fat, color: colors.orange },
        ].map((macro) => <View testID={`macro-${macro.short}`} key={macro.short} style={{ flex: 1, minWidth: 0, backgroundColor: colors.subtle, paddingVertical: 9, paddingHorizontal: 8, borderRadius: 16, gap: 6 }}>
          <Label testID={`macro-label-${macro.short}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.2} style={{ fontSize: 11, lineHeight: 17, fontWeight: '600' }}><Label style={{ color: colors.accent, fontSize: 11, fontWeight: '800' }}>{macro.short}</Label> · {macro.label}</Label>
          <Label testID={`macro-value-${macro.short}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.2} style={{ fontSize: 17, lineHeight: 22, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{number(macro.amount.known)}<Label muted style={{ fontSize: 10, fontWeight: '400' }}>{macro.goal === null ? ' g' : ` / ${macro.goal} g`}</Label></Label>
          <View testID={`macro-bar-${macro.short}`} style={{ height: 5, backgroundColor: colors.track, borderRadius: 4, overflow: 'hidden' }}><View style={{ width: `${macro.goal ? Math.min(100, macro.amount.known / macro.goal * 100) : 0}%`, height: 5, borderRadius: 4, backgroundColor: macro.color }} /></View>
        </View>)}
      </View>
      {[summary.protein, summary.carbs, summary.fat].some((macro) => macro.missing > 0) ? <Label muted style={{ fontSize: 12 }}>Makroi: nepotpuni podaci.</Label> : null}
      {summary.count === 0 ? <Label muted style={{ fontSize: 12 }}>Za ovaj dan nema demo unosa.</Label> : null}
    </Card>
    <Card testID="weight-card" style={{ padding: 14, gap: 6 }}>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <View style={[styles.row, { flex: 1, minWidth: 0 }]}><Icon name="scale-outline" color={colors.purple} size={20} /><Label maxFontSizeMultiplier={1.3} style={[styles.title, { flexShrink: 1 }]}>Jutarnja kilaža</Label></View>
        <IconButton icon="add" label="Otvori ekran kilaže" onPress={() => router.push('/weight')} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Label numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3} style={{ fontSize: 30, lineHeight: 35, fontWeight: '700', letterSpacing: -0.8 }}>{weight.latest ? number(weight.latest.weight_kg, 1) : '—'} <Label style={{ fontSize: 15 }}>kg</Label></Label>
          <Label maxFontSizeMultiplier={1.3} style={{ fontSize: 11, lineHeight: 16, color: colors.positive }}>{weight.change === null ? 'Još nema trenda' : `${weight.change <= 0 ? '↓' : '↑'} ${number(Math.abs(weight.change), 1)} kg za 7 dana`}</Label>
          <Label muted maxFontSizeMultiplier={1.3} style={{ fontSize: 10, lineHeight: 14 }}>Jutarnja merenja · {weight.week.length}/7 dana</Label>
        </View>
        <Sparkline rows={weight.week} />
      </View>
      <View style={{ backgroundColor: colors.subtle, borderRadius: 12, paddingVertical: 7, paddingHorizontal: 10, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 }}>
        <Label muted maxFontSizeMultiplier={1.3} style={{ fontSize: 11, lineHeight: 16 }}>{`Demo cilj: ${number(DEMO_GOALS.weight, 1)} kg`}</Label>
        <Label muted maxFontSizeMultiplier={1.3} style={{ fontSize: 11, lineHeight: 16 }}>{weight.latest ? `Poslednje: ${weight.latest.local_date.slice(8)}.${weight.latest.local_date.slice(5, 7)}.` : 'Bez jutarnjeg merenja'}</Label>
      </View>
    </Card>
  </Screen>;
}
