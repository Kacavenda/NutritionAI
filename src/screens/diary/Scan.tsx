import React, { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { retailCode } from '../../catalog/personal';
import {
  amountFor,
  basisText,
  byPiece,
  catalogDraft,
  isDrink,
  portionFor,
  sourceLabel,
  type Food,
} from '../../catalog/foods';
import { useFoodCatalog } from '../../state/FoodCatalog';
import { useApp } from '../../state/AppProvider';
import { buildEntry, decimal, draftFor } from '../../domain/journal';
import { Field, ModeNotice } from '../../components/JournalControls';
import {
  Badge,
  Title,
  Amount,
  Page,
  Link,
  Cta,
  Hint,
  dayOrToday,
  dense,
  fmt,
  split,
} from '../../components/JournalUI';
import { Button, Card, Label, Notice } from '../../components/ui';
import { MicroPreview } from '../../components/MicroPreview';
import { MacroLine } from './Meals';
import { Declaration } from './Declaration';
import { MealPhotoPreview } from './MealPhotoPreview';

function Reader({ accept }: { accept: (code: string) => void }) {
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState !== 'background');
  const [permission, request, refresh] = useCameraPermissions();
  const [error, fail] = useState('');
  const locked = useRef(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setActive(state === 'active');
      if (state === 'active') void refresh().catch(() => fail('Proveri pristup kameri.'));
    });
    return () => sub.remove();
  }, [refresh]);
  const retry = async () => {
    try {
      fail('');
      if (permission && !permission.granted && !permission.canAskAgain) await Linking.openSettings();
      else await request();
    } catch {
      fail('Kamera nije dostupna. Unesi broj ručno.');
    }
  };
  return (
    <View style={{ gap: 8 }}>
      {error || !permission?.granted ? (
        <Card hero style={dense}>
          <Title icon="barcode-outline">Kamera</Title>
          <Hint>{error || 'Za očitavanje barkoda dozvoli pristup kameri ili unesi broj ispod koda.'}</Hint>
          <Button
            secondary
            compact
            icon="camera-outline"
            onPress={() => void retry()}
            title={
              permission && !permission.granted && !permission.canAskAgain
                ? 'Otvori podešavanja'
                : 'Uključi kameru'
            }
          />
        </Card>
      ) : (
        <View style={{ height: 210, borderRadius: 24, backgroundColor: '#101529', overflow: 'hidden' }}>
          {active && focused && (
            <CameraView
              facing="back"
              style={StyleSheet.absoluteFill}
              barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'itf14'] }}
              onMountError={() => fail('Kamera nije dostupna. Probaj ručni unos.')}
              onBarcodeScanned={({ data }) => {
                const code = retailCode(data);
                if (code && !locked.current) {
                  locked.current = true;
                  accept(code);
                }
              }}
            />
          )}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 36,
              bottom: 36,
              left: 26,
              right: 26,
              borderWidth: 2,
              borderRadius: 17,
              borderColor: 'white',
              justifyContent: 'center',
            }}
          >
            <View style={{ height: 2, marginHorizontal: 10, backgroundColor: '#68ead7' }} />
          </View>
        </View>
      )}
    </View>
  );
}

function ScanResult({
  food,
  code,
  reset,
  initialMeal,
  date,
  origin,
  returnTo,
}: {
  food: Food;
  code: string;
  reset: () => void;
  initialMeal: string;
  date: string;
  origin?: string;
  returnTo?: string;
}) {
  const { busy, mode, saveEntry } = useApp();
  const [qty, setQty] = useState(String(amountFor(food)));
  const [meal, setMeal] = useState(initialMeal);
  const [error, fail] = useState('');
  const [op] = useState(() => randomUUID());
  const [id] = useState(() => randomUUID());
  const saving = useRef(false);
  const drink = isDrink(food),
    piece = byPiece(food);
  const amount = Number(qty.replace(',', '.'));
  const valid = amount > 0 && Number.isFinite(amount) && (!piece || Number.isInteger(amount));
  const macros = portionFor(food, valid ? amount : 0);
  const log = async () => {
    if (saving.current) return;
    try {
      decimal(qty, 'Količina', false);
      if (!valid) throw Error(piece ? 'Upiši ceo broj komada.' : 'Proveri količinu.');
      const draft = catalogDraft(food, { ...draftFor(undefined, date), meal }, qty);
      saving.current = true;
      await saveEntry(buildEntry(draft, id), op, 0);
      router.dismissTo(
        drink && origin === 'hydration'
          ? { pathname: '/hydration', params: { date, origin: returnTo ?? '' } }
          : { pathname: '/nutrition', params: { date } },
      );
    } catch (e) {
      saving.current = false;
      fail(e instanceof Error ? e.message : 'Nije sačuvano. Proveri unos.');
    }
  };
  return (
    <Page
      keyboard
      tag="Dodaj hranu"
      title={code ? 'Skeniraj barkod' : 'Izaberi količinu'}
      fallback="/search"
      footer={
        <View style={{ gap: 6 }}>
          {!!error && <Notice>{error}</Notice>}
          <Cta
            title="Dodaj u dnevnik"
            icon="add"
            disabled={busy || mode === 'demo'}
            onPress={() => void log()}
          />
        </View>
      }
    >
      <Card hero style={dense}>
        <View style={split}>
          <Badge good icon="checkmark-circle">
            Moj katalog
          </Badge>
          {!!code && <Hint>{code}</Hint>}
        </View>
        <Title icon={drink ? 'water-outline' : 'nutrition-outline'}>{food[0]}</Title>
        <Hint>
          {sourceLabel(food)} · {food[5] == null ? 'Nepoznata energija' : fmt(food[5], 2) + ' kcal'} na{' '}
          {basisText(food)}
        </Hint>
        <Label>Količina · {drink ? 'ml' : piece ? 'kom.' : 'g'}</Label>
        <Amount label="Količina" step={piece ? 1 : drink ? 50 : 10} min={1} value={qty} change={setQty} />
        <View style={split}>
          <Label>Za unos</Label>
          <Label style={{ fontSize: 21, fontWeight: '600' }}>
            {valid && macros.energy != null ? fmt(macros.energy, 2) + ' kcal' : '–'}
          </Label>
        </View>
        {valid && <MacroLine totals={macros} />}
      </Card>
      {drink && <Hint>Ulazi i u tečnosti. Kalorije se računaju jednom.</Hint>}
      <Field
        label="Obrok (opciono)"
        placeholder="Npr. Doručak"
        maxLength={60}
        value={meal}
        onChangeText={setMeal}
      />
      {valid && (
        <MicroPreview
          intake={{
            title: food[0],
            quantity: amount,
            item_kind: drink ? 'beverage' : 'food',
            unit: drink ? 'ml' : piece ? 'portion' : 'g',
          }}
        />
      )}
      <Link icon="barcode-outline" onPress={reset}>
        Skeniraj drugi barkod
      </Link>
    </Page>
  );
}

export default function Scan() {
  const {
    method,
    date,
    meal = '',
    origin,
    returnTo,
  } = useLocalSearchParams<{
    method?: string;
    date?: string;
    meal?: string;
    origin?: string;
    returnTo?: string;
  }>();
  const { mode } = useApp();
  const catalog = useFoodCatalog();
  const [code, accept] = useState('');
  const [digits, setDigits] = useState('');
  const [manual, setManual] = useState(Platform.OS === 'web');
  const [saved, setSaved] = useState('');
  const [labelOnly, direct] = useState(method === 'label');
  const [error, fail] = useState('');
  const reset = () => {
    accept('');
    setSaved('');
    setDigits('');
    fail('');
    direct(false);
    setManual(Platform.OS === 'web');
  };
  if (method === 'photo') return <MealPhotoPreview />;
  if (mode === 'demo')
    return (
      <Page title="Skeniraj" tag="Dodaj hranu" fallback="/search">
        <ModeNotice />
      </Page>
    );
  if (catalog.error)
    return (
      <Page title="Skeniraj" tag="Dodaj hranu" fallback="/search">
        <Notice>{catalog.error}</Notice>
      </Page>
    );
  const food = saved ? catalog.resolve(saved) : catalog.foods[catalog.forCode(code)];
  if (food)
    return (
      <ScanResult
        key={food[0]}
        food={food}
        code={code}
        reset={reset}
        initialMeal={meal}
        date={dayOrToday(date)}
        origin={origin}
        returnTo={returnTo}
      />
    );
  if (code || labelOnly) return <Declaration code={code} onSave={setSaved} reset={reset} />;
  const check = () => {
    const result = retailCode(digits);
    if (!result) {
      fail('Proveri broj i kontrolnu cifru barkoda.');
      return;
    }
    accept(result);
  };
  return (
    <Page
      keyboard
      tag="Dodaj hranu"
      title="Skeniraj barkod"
      fallback="/search"
      footer={
        <View style={{ gap: 6 }}>
          {!!error && <Notice>{error}</Notice>}
          {manual ? (
            <Cta title="Pronađi proizvod" icon="search-outline" onPress={check} />
          ) : (
            <Cta title="Unesi broj" icon="keypad-outline" onPress={() => setManual(true)} />
          )}
        </View>
      }
    >
      {manual ? (
        <Card hero style={dense}>
          <Title icon="barcode-outline">Ručni unos barkoda</Title>
          <Field
            label="Broj ispod barkoda"
            placeholder="8, 12, 13 ili 14 cifara"
            keyboardType="number-pad"
            value={digits}
            maxLength={24}
            onChangeText={(s) => {
              setDigits(s);
              fail('');
            }}
            onSubmitEditing={check}
          />
          {Platform.OS !== 'web' && (
            <Link icon="camera-outline" onPress={reset}>
              Uključi kameru
            </Link>
          )}
        </Card>
      ) : (
        <>
          <Reader accept={accept} />
          <Hint>Usmeri kameru prema barkodu na pakovanju.</Hint>
        </>
      )}
      <Link icon="reader-outline" onPress={() => direct(true)}>
        Unesi deklaraciju bez barkoda
      </Link>
    </Page>
  );
}
