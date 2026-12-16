import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, DemoNote, Icon, Label, PageHeading, Screen, type IconName } from '../components/ui';
import { useApp } from '../state/AppProvider';
const content = {
  nutrition: {
    title: 'Ishrana',
    icon: 'restaurant-outline',
    headline: 'Svaki obrok na svom mestu.',
    description: 'Ovde ćeš beležiti obroke, čuvati omiljene namirnice i pratiti makronutrijente.',
    items: [
      'Ručni unos i sačuvani obroci',
      'Fotografije hrane i deklaracija',
      'Vitamini i minerali na jednom mestu',
    ],
  },
  ai: {
    title: 'Tvoj AI asistent',
    icon: 'pulse-outline',
    headline: 'Više jasnoće. Manje nagađanja.',
    description: 'Asistent će koristiti tvoje zabeležene podatke i prikazati predlog pre svake izmene dnevnika.',
    items: ['Razgovor o zabeleženim obrocima', 'Predlozi koje ti potvrđuješ', 'Memorija pod tvojom kontrolom'],
  },
  weight: {
    title: 'Kilaža',
    icon: 'scale-outline',
    headline: 'Napredak, jutro po jutro.',
    description: 'Jutarnja merenja određuju trend. Večernja ostaju zasebna referenca.',
    items: ['Odvojeni jutarnji i večernji unosi', 'Sedmodnevni jutarnji prosek', 'Tvoj cilj i istorija merenja'],
  },
  hydration: {
    title: 'Tečnosti',
    icon: 'water-outline',
    headline: 'Svaka čaša se računa.',
    description: 'Voda i ostali napici na jednom mestu. Kalorije iz napitaka biće deo istog unosa u dnevniku.',
    items: [
      'Voda odvojeno od ukupnih tečnosti',
      'Brzi unos količine i dnevni cilj',
      'Kalorije svakog napitka samo jednom',
    ],
  },
} as const;
export default function PlannedScreen({ kind }: { kind: keyof typeof content }) {
  const value = content[kind];
  const { colors, mode } = useApp();
  return (
    <Screen>
      <PageHeading eyebrow="NUTRITION AI" title={value.title} subtitle="Pregled sledeće faze" />
      <Card hero style={{ padding: 26, paddingVertical: 32, gap: 22 }}>
        <View
          style={{
            backgroundColor: colors.subtle,
            width: 64,
            height: 64,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={value.icon as IconName} size={29} />
        </View>
        <Label
          accessibilityRole="header"
          style={{ fontSize: 24, lineHeight: 32, fontWeight: '600', letterSpacing: -0.7 }}
        >
          {value.headline}
        </Label>
        <Label muted style={{ fontSize: 15, lineHeight: 24 }}>
          {value.description}
        </Label>
        <View style={{ gap: 17 }}>
          {value.items.map((item) => (
            <View key={item} style={{ flexDirection: 'row', gap: 12 }}>
              <Icon name="ellipse-outline" size={17} />
              <Label style={{ flex: 1 }}>{item}</Label>
            </View>
          ))}
        </View>
        <View style={{ borderTopWidth: 1, borderColor: colors.border, paddingTop: 18 }}>
          <Label muted style={{ fontSize: 12 }}>
            Planirano za narednu iteraciju. Unos, razgovor i analiza još nisu dostupni.
          </Label>
        </View>
      </Card>
      <Button secondary title="Nazad na početnu" icon="arrow-back" onPress={() => router.replace('/')} />
      {mode === 'demo' ? <DemoNote /> : null}
    </Screen>
  );
}
