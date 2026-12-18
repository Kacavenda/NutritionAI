import React, { memo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { catalogDraft, foods } from '../../catalog/foods';
import { decimal, draftFor } from '../../domain/journal';
import { mealTotals, scaledIngredient, type Ingredient } from '../../domain/meals';
import { DiarySheet } from '../../components/DiarySheet';
import { Badge, Hint, Title, Page, Row, Link, Cta, dense, fmt, split } from '../../components/JournalUI';
import { Card, IconButton, Label, Notice } from '../../components/ui';
import { PointInput } from '../../components/PointInput';
import { useApp } from '../../state/AppProvider';
import { IngredientSheet, MacroLine } from './Meals';

// Local illustration for the preview. Never open the camera or interpret a real meal.
const ExamplePhoto = memo(function ExamplePhoto() {
  const { colors } = useApp();
  return (
    <View style={{ height: 172, borderRadius: 22, overflow: 'hidden' }}>
      <Svg viewBox="0 0 374 172" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <RadialGradient id="fruit" cx="35%" cy="23%" r="78%">
            <Stop offset="0" stopColor="#b6ccee" />
            <Stop offset=".5" stopColor="#495e92" />
            <Stop offset="1" stopColor="#192041" />
          </RadialGradient>
          <RadialGradient id="silver" cx="35%" cy="22%" r="80%">
            <Stop offset="0" stopColor="#778384" />
            <Stop offset=".54" stopColor="#f9f8f6" />
            <Stop offset="1" stopColor="#8f9096" />
          </RadialGradient>
        </Defs>
        <Rect width={374} height={172} fill="#d6a06b" />
        {Array.from({ length: 23 }, (_, i) => (
          <Path key={i} d={'M0 ' + i * 8 + ' q200 -9 390 3'} stroke="#996134" opacity={0.18} fill="none" />
        ))}
        <Path d="M0 0H110L77 172H0Z" fill="#657d90" />
        <Path d="M90 0L57 172" stroke="#bdcad4" strokeWidth={6} />
        <G rotation={-16} origin="313,49" fill="url(#silver)">
          <Path d="M309 70L317 70L323 230H304Z" />
          <Ellipse cx={313} cy={49} rx={23} ry={37} stroke="#eeeae4" strokeWidth={3} />
        </G>
        <Circle cx={169} cy={92} r={116} fill="#69472d" opacity={0.32} />
        <Circle cx={165} cy={86} r={114} fill="#f6f4e9" />
        <Circle cx={165} cy={86} r={104} fill="#e2c69c" stroke="#c9bda8" strokeWidth={3} />
        {Array.from({ length: 195 }, (_, j) => {
          const t = j * 2.4,
            r = Math.sqrt(j) * 7;
          return (
            <Ellipse
              key={j}
              cx={165 + Math.cos(t) * r}
              cy={86 + Math.sin(t) * r}
              rx={3.6}
              ry={2.3}
              fill={j % 3 ? '#fae1b2' : '#c6986f'}
              stroke="#b68a60"
              strokeWidth={0.4}
            />
          );
        })}
        {[
          [140, 20],
          [113, 42],
          [103, 72],
          [111, 100],
          [130, 124],
          [159, 139],
        ].map(([x, y]) => (
          <G key={x} x={x} y={y}>
            <Circle r={23} cy={2} fill="#c69953" />
            <Circle r={22} fill="#ffe9ab" stroke="#ffe2a2" strokeWidth={2} />
            <Circle r={14} fill="#fff1c1" />
            <Path d="M0 0L-3 -8L0 0L-6 5L0 0L7 3" stroke="#d39a55" strokeWidth={1.5} />
          </G>
        ))}
        {[
          [165, 25],
          [181, 39],
          [208, 36],
          [192, 21],
          [215, 17],
          [227, 32],
          [230, 55],
          [205, 59],
          [186, 61],
          [159, 47],
          [170, 67],
          [196, 42],
          [221, 80],
          [239, 73],
          [201, 82],
          [217, 49],
          [189, 74],
        ].map(([x, y]) => (
          <G key={x} x={x} y={y}>
            <Circle r={11} fill="url(#fruit)" />
            <Path d="M0 -4L1 -1L4 0L1 1L0 4L-1 1L-4 0L-1 -1Z" fill="#1b2444" />
          </G>
        ))}
      </Svg>
      <View
        style={{
          position: 'absolute',
          left: 12,
          bottom: 12,
          backgroundColor: colors.surface,
          borderRadius: 20,
        }}
      >
        <Badge singleLine icon="image-outline">
          Probna slika
        </Badge>
      </View>
    </View>
  );
});
const example = (name: string, amount: number) =>
  catalogDraft(
    foods.find((f) => f[0] === name)!,
    draftFor(),
    String(amount),
  );
const samples = [
  {
    title: 'Voćna ovsena kaša',
    items: [
      example('Ovsene pahuljice', 60),
      example('Banana', 100),
      example('Borovnica', 40),
      example('Moja Kravica mleko 1,5%', 200),
    ],
  },
  {
    title: 'Ovas sa mlekom',
    items: [example('Ovsene pahuljice', 70), example('Moja Kravica sveže mleko 2,8%', 200)],
  },
];
const draftItem = (base: Ingredient) => ({ base, qty: base.quantity });
function adjusted({ base, qty }: ReturnType<typeof draftItem>) {
  const n = decimal(qty, 'Količina', false)!;
  if (!n || (base.unit === 'portion' && !Number.isInteger(n))) throw Error();
  return scaledIngredient(base, n / Number(base.quantity.replace(',', '.')));
}
export function MealPhotoPreview() {
  const { colors } = useApp();
  const [rows, setRows] = useState(() => samples[0].items.map(draftItem));
  const [sheet, show] = useState<'recipe' | 'ingredient' | 'preview'>();
  const close = () => show(undefined);
  let totals: ReturnType<typeof mealTotals> | undefined;
  try {
    if (rows.length) totals = mealTotals(rows.map(adjusted));
  } catch {
    /* empty or partial input */
  }
  const energy = totals?.energy != null ? fmt(totals.energy, 2) + ' kcal' : '–';
  return (
    <Page
      title="Obrok sa slike"
      tag="Interaktivni primer"
      keyboard
      fallback="/search"
      footer={
        <Cta title="Pregled obroka" disabled={!totals} icon="checkmark" onPress={() => show('preview')} />
      }
    >
      <ExamplePhoto />
      <Hint>Probni obrok. Izmene ostaju na ovom ekranu i ne ulaze u dnevnik.</Hint>
      <Card hero style={dense}>
        <Title
          icon="nutrition-outline"
          end={
            <Link icon="book-outline" onPress={() => show('recipe')}>
              Recepti
            </Link>
          }
        >
          Sastojci
        </Title>
        <View>
          {rows.map(({ base, qty }, i) => (
            <View
              key={base.title + '-' + i}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}
            >
              <Label style={{ flex: 1, fontWeight: '600' }}>{base.title}</Label>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderRadius: 14,
                  backgroundColor: colors.subtle,
                  paddingHorizontal: 10,
                  gap: 6,
                }}
              >
                <PointInput
                  accessibilityLabel={'Količina · ' + base.title}
                  keyboardType="decimal-pad"
                  value={qty}
                  selectTextOnFocus
                  style={{ fontSize: 16, minHeight: 44, color: colors.text, width: 57, textAlign: 'right' }}
                  onChangeText={(v) => setRows(rows.map((row, j) => (i === j ? { ...row, qty: v } : row)))}
                />
                <Hint>{base.unit === 'portion' ? 'kom.' : base.unit}</Hint>
              </View>
              <IconButton
                icon="remove-circle-outline"
                label={'Ukloni ' + base.title}
                onPress={() => setRows(rows.filter((_, j) => i !== j))}
              />
            </View>
          ))}
        </View>
        <Link icon="add-circle-outline" onPress={() => show('ingredient')}>
          Dodaj namirnicu
        </Link>
        <View style={split}>
          <Label>Ceo obrok</Label>
          <Label style={{ fontSize: 20, fontWeight: '600' }}>{energy}</Label>
        </View>
        {totals ? (
          <MacroLine totals={totals} />
        ) : (
          <Hint>Izaberi namirnice i unesi količine veće od nule.</Hint>
        )}
      </Card>
      {sheet === 'recipe' && (
        <DiarySheet title="Probni recepti" close={close}>
          <Hint>Odabrani recept zamenjuje sastojke primera.</Hint>
          {samples.map((s) => (
            <Row
              key={s.title}
              icon="book-outline"
              name={s.title}
              detail={s.items.map((r) => r.title).join(' · ')}
              onPress={() => {
                setRows(s.items.map(draftItem));
                close();
              }}
            />
          ))}
        </DiarySheet>
      )}
      {sheet === 'ingredient' && (
        <IngredientSheet
          close={close}
          submit={(item) => {
            setRows([...rows, draftItem(item)]);
            close();
          }}
          remove={close}
        />
      )}
      {sheet === 'preview' && totals && (
        <DiarySheet title="Pregled obroka" close={close}>
          <Notice success>Primer nije upisan u dnevnik.</Notice>
          <View>
            {rows.map(({ base, qty }, i) => (
              <Row
                key={i}
                name={base.title}
                value={qty + ' ' + (base.unit === 'portion' ? 'kom.' : base.unit)}
              />
            ))}
          </View>
          <Title icon="nutrition-outline">{energy}</Title>
          <MacroLine totals={totals} />
          <Cta title="Zatvori pregled" icon="checkmark" onPress={close} />
        </DiarySheet>
      )}
    </Page>
  );
}
