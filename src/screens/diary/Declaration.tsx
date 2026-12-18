import React, { useEffect, useRef, useState } from 'react';
import { Image, Keyboard, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import * as Picker from 'expo-image-picker';
import { randomUUID } from 'expo-crypto';
import { useFoodCatalog } from '../../state/FoodCatalog';
import { useApp } from '../../state/AppProvider';
import { isDrink, byPiece, basisText, sourceLabel, type Food } from '../../catalog/foods';
import {
  blank,
  keys,
  labelFields,
  pastedLabel,
  productFromLabel,
  type Basis,
  type LabelText,
  type Product,
} from '../../catalog/personal';
import { publicProduct } from '../../catalog/openFoodFacts';
import { intakeFacts } from '../../domain/micronutrients';
import { DiarySheet } from '../../components/DiarySheet';
import { Field } from '../../components/JournalControls';
import {
  Hint,
  Title,
  Page,
  Row,
  Cta,
  Link,
  Badge,
  Segments,
  split,
  fmt,
  dense,
} from '../../components/JournalUI';
import { Card, Label, Notice, Icon } from '../../components/ui';

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Proveri podatke.');
function knownValues(food: Food, products: Product[]): LabelText {
  const facts = intakeFacts(
    {
      title: food[0],
      item_kind: isDrink(food) ? 'beverage' : 'food',
      unit: isDrink(food) ? 'ml' : byPiece(food) ? 'portion' : 'g',
      quantity: byPiece(food) ? 1 : 100,
    },
    products,
  );
  const str = (n?: number | null) => (n == null ? '' : String(Number(n.toFixed(5))));
  return {
    energy: str(food[5]),
    protein: str(food[2]),
    carbs: str(food[3]),
    fat: str(food[4]),
    sugar: str(facts['Šećeri']?.amount),
    salt: str(facts.So?.amount),
  };
}

function LabelImage({ warn }: { warn: (s: string) => void }) {
  const { colors } = useApp();
  const [photo, show] = useState('');
  const [zoom, enlarge] = useState(false);
  const [busy, lock] = useState(false);
  const choose = async (camera: boolean) => {
    if (busy) return;
    Keyboard.dismiss();
    warn('');
    lock(true);
    try {
      if (camera && Platform.OS !== 'web' && !(await Picker.requestCameraPermissionsAsync()).granted) {
        warn('Dozvoli kameru u podešavanjima ili izaberi sliku iz galerije.');
        return;
      }
      const options: Picker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.95, exif: false };
      const result = await (camera
        ? Picker.launchCameraAsync(options)
        : Picker.launchImageLibraryAsync(options));
      if (!result.canceled && result.assets[0]) show(result.assets[0].uri);
    } catch {
      warn('Slika nije otvorena. Pokušaj ponovo ili unesi podatke ručno.');
    } finally {
      lock(false);
    }
  };
  return (
    <View style={{ gap: 4 }}>
      {photo ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Uvećaj sliku" onPress={() => enlarge(true)}>
          <Image
            source={{ uri: photo }}
            resizeMode="contain"
            style={{ width: '100%', height: 178, backgroundColor: colors.subtle, borderRadius: 20 }}
          />
          <View
            style={{
              position: 'absolute',
              right: 8,
              bottom: 8,
              borderRadius: 18,
              backgroundColor: colors.surface,
              padding: 8,
            }}
          >
            <Icon name="expand-outline" size={18} />
          </View>
        </Pressable>
      ) : null}
      <View style={split}>
        <Link icon="camera-outline" onPress={() => void choose(true)}>
          {photo ? 'Slikaj ponovo' : 'Slikaj deklaraciju'}
        </Link>
        <Link icon="image-outline" onPress={() => void choose(false)}>
          Iz galerije
        </Link>
      </View>
      {zoom && (
        <DiarySheet title="Deklaracija" close={() => enlarge(false)}>
          <ScrollView maximumZoomScale={5} minimumZoomScale={1} centerContent>
            <Image source={{ uri: photo }} resizeMode="contain" style={{ width: '100%', height: 460 }} />
          </ScrollView>
        </DiarySheet>
      )}
    </View>
  );
}

function Paste({
  close,
  apply,
}: {
  close: () => void;
  apply: (result: ReturnType<typeof pastedLabel>) => void;
}) {
  const [raw, setRaw] = useState('');
  const [error, fail] = useState('');
  return (
    <DiarySheet title="Nalepi tekst" close={close}>
      <Hint>
        Navedi osnovu i svaku vrednost u svom redu. Popunjavanje zamenjuje trenutne vrednosti u obrascu.
        Proveri ih pre čuvanja.
      </Hint>
      <Field
        label="Tekst deklaracije"
        multiline
        maxLength={5000}
        placeholder={'100 ml\nEnergija 43 kcal\nProteini 3 g\nUgljeni hidrati 4,5 g\nMasti 1,5 g'}
        style={{ minHeight: 172 }}
        value={raw}
        onChangeText={(v) => {
          setRaw(v);
          fail('');
        }}
      />
      {!!error && <Notice>{error}</Notice>}
      <Cta
        title="Popuni polja"
        icon="arrow-forward"
        onPress={() => {
          try {
            apply(pastedLabel(raw));
            close();
          } catch (e) {
            fail(errorText(e));
          }
        }}
      />
    </DiarySheet>
  );
}

export function Declaration({
  code,
  onSave,
  reset,
}: {
  code: string;
  onSave: (id: string) => void;
  reset: () => void;
}) {
  const catalog = useFoodCatalog();
  const [name, setName] = useState('');
  const [basis, setBasis] = useState<Basis>('100g');
  const [values, setValues] = useState<LabelText>(blank);
  const [error, fail] = useState('');
  const [info, notify] = useState('');
  const [limit, more] = useState(30);
  const [paste, openPaste] = useState(false);
  const [check, review] = useState<Product>();
  const [checking, start] = useState(false);
  const [external, fromOff] = useState(false);
  const [needsBasis, askBasis] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const submitted = useRef(false);
  useEffect(
    () => () => {
      pending.current?.abort();
      pending.current = null;
    },
    [],
  );
  const selected = catalog.indexOf(name);
  const food: Food | undefined = catalog.foods[selected];
  const results = !food && name.trim().length ? catalog.findFoods(name) : [];
  const fields = food ? knownValues(food, catalog.products) : values;
  const unit = food ? food[1] : basis;
  const editName = (v: string) => {
    setName(v);
    more(30);
    fail('');
    notify('');
    if (pending.current) {
      pending.current.abort();
      pending.current = null;
      start(false);
    }
    if (external && (!v.trim() || catalog.indexOf(v) >= 0)) {
      setValues(blank);
      fromOff(false);
      askBasis(false);
    }
  };
  const search = async () => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    start(true);
    fail('');
    notify('');
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const product = await publicProduct(code, controller.signal);
      if (pending.current !== controller) return;
      if (!product) {
        notify('Nema pouzdanog rezultata. Pronađi proizvod po nazivu ili unesi novi.');
        return;
      }
      setName(product.name);
      if (catalog.indexOf(product.name) < 0) {
        setValues(product.fields);
        fromOff(true);
      }
      if (product.basis) setBasis(product.basis);
      askBasis(!product.basis && catalog.indexOf(product.name) < 0);
      notify(
        catalog.indexOf(product.name) < 0
          ? 'Open Food Facts · Proveri naziv, jedinicu i vrednosti na pakovanju.'
          : 'Open Food Facts je pronašao isti naziv. Prikazane su vrednosti iz tvog kataloga.',
      );
    } catch {
      if (pending.current === controller) notify('Javna baza trenutno nije dostupna. Možeš nastaviti ručno.');
    } finally {
      clearTimeout(timer);
      if (pending.current === controller) {
        pending.current = null;
        start(false);
      }
    }
  };
  const commit = (fresh?: Product) => {
    if (submitted.current) return;
    try {
      submitted.current = true;
      const id = catalog.saveProduct(code, fresh?.name ?? food![0], fresh);
      review(undefined);
      onSave(id);
    } catch (e) {
      submitted.current = false;
      review(undefined);
      fail(errorText(e));
    }
  };
  const prepare = () => {
    Keyboard.dismiss();
    fail('');
    if (food) {
      if (code) commit();
      else onSave(catalog.ids[selected]);
      return;
    }
    try {
      if (needsBasis) throw Error('Izaberi 100 g ili 100 ml prema pakovanju.');
      review(productFromLabel(randomUUID(), name, basis, values, external ? code : undefined));
    } catch (e) {
      fail(errorText(e));
    }
  };
  const canLookup = !!code && !name.trim() && !keys.some((k) => values[k]);
  return (
    <Page
      title="Proveri deklaraciju"
      tag="Dodaj proizvod"
      keyboard
      fallback="/search"
      footer={
        <View style={{ gap: 6 }}>
          {!!error && <Notice>{error}</Notice>}
          <Cta
            icon={food && code ? 'link-outline' : 'checkmark'}
            disabled={checking}
            onPress={prepare}
            title={food ? (code ? 'Poveži barkod' : 'Izaberi količinu') : 'Sačuvaj proizvod'}
          />
        </View>
      }
    >
      {!!code && (
        <View style={split}>
          <Badge icon="barcode-outline">{code}</Badge>
          <Link icon="scan-outline" onPress={reset}>
            Drugi barkod
          </Link>
        </View>
      )}
      {canLookup && (
        <View>
          <Hint>Nepoznat barkod. Upiši naziv ili proveri Open Food Facts. Šalje se samo broj barkoda.</Hint>
          <Link icon="globe-outline" onPress={() => void search()}>
            {checking ? 'Pretraga u toku…' : 'Proveri javnu bazu'}
          </Link>
        </View>
      )}
      {!!info && <Hint>{info}</Hint>}
      <LabelImage warn={fail} />
      <Card hero style={dense}>
        <Title icon="reader-outline">Sa pakovanja</Title>
        <Field
          label="Naziv proizvoda"
          placeholder="Npr. Moja Kravica mleko"
          value={name}
          onChangeText={editName}
          maxLength={120}
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
        {!!results.length && (
          <View>
            <Hint>Izaberi postojeći proizvod ili nastavi da pišeš novi naziv.</Hint>
            <ScrollView
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              style={{ maxHeight: 186, marginVertical: 6 }}
              persistentScrollbar
            >
              {results.slice(0, limit).map((i) => {
                const f = catalog.foods[i];
                return (
                  <Row
                    key={catalog.ids[i]}
                    name={f[0]}
                    detail={basisText(f)}
                    value={f[5] == null ? 'Nepoznato' : fmt(f[5], 2) + ' kcal'}
                    onPress={() => {
                      Keyboard.dismiss();
                      editName(f[0]);
                    }}
                  />
                );
              })}
              {limit < results.length && <Link onPress={() => more(limit + 30)}>Prikaži još</Link>}
            </ScrollView>
            {results.length > 3 && <Hint>Pronađeno {results.length} · Prevuci listu ili dodaj brend.</Hint>}
          </View>
        )}
        {food ? (
          <View style={{ gap: 5 }}>
            <View style={split}>
              <Badge good icon="checkmark-circle">
                Već u katalogu
              </Badge>
              <Link onPress={() => editName('')}>Promeni izbor</Link>
            </View>
            <Hint>
              {food[0]} · {sourceLabel(food)} · {basisText(food)}.{' '}
              {code ? 'Potvrdom povezuješ barkod sa ovim proizvodom.' : 'Proizvod je već sačuvan.'}
            </Hint>
            {food[6]?.source !== 'label' && food[6]?.source !== 'water' && (
              <Hint>Prikazane vrednosti iz kataloga mogu da uključuju procene.</Hint>
            )}
          </View>
        ) : (
          <>
            {!!name.trim() && !results.length && !external && <Hint>Novi proizvod u tvom katalogu</Hint>}
            <View style={split}>
              <Label style={{ fontSize: 14 }}>Vrednosti za</Label>
              <View style={{ flex: 1, minWidth: 164 }}>
                <Segments
                  index={needsBasis ? -1 : unit === '100ml' ? 1 : 0}
                  options={['100 g', '100 ml']}
                  choose={(i) => {
                    setBasis(i ? '100ml' : '100g');
                    askBasis(false);
                    fail('');
                  }}
                />
              </View>
            </View>
            {needsBasis && <Hint>Proveri da li su vrednosti za grame ili mililitre.</Hint>}
          </>
        )}
        {[0, 2, 4].map((j) => (
          <View key={j} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
            {keys.slice(j, j + 2).map((k) => (
              <View key={k} style={{ flex: 1, minWidth: 0 }}>
                <Field
                  label={labelFields[k]}
                  suffix={k === 'energy' ? 'kcal' : 'g'}
                  maxLength={12}
                  value={fields[k]}
                  editable={!food && !checking}
                  keyboardType="decimal-pad"
                  placeholder="–"
                  onChangeText={(v) => {
                    setValues({ ...values, [k]: v });
                    fail('');
                  }}
                />
              </View>
            ))}
          </View>
        ))}
        {!food && !checking && (
          <Link
            icon="clipboard-outline"
            onPress={() => {
              Keyboard.dismiss();
              openPaste(true);
            }}
          >
            Nalepi tekst
          </Link>
        )}
        {external && (
          <Link
            icon="open-outline"
            onPress={() =>
              void Linking.openURL('https://world.openfoodfacts.org/product/' + code).catch(() =>
                fail('Izvor trenutno nije dostupan.'),
              )
            }
          >
            Open Food Facts · ODbL
          </Link>
        )}
      </Card>
      <Hint>
        {food
          ? 'Za drugu varijantu upiši njen pun naziv.'
          : 'Prepiši vrednosti sa slike ili nalepi tekst. Nepoznato ostavi prazno. Čuvanje proizvoda ne dodaje porciju u dnevnik.'}
      </Hint>
      {paste && (
        <Paste
          close={() => openPaste(false)}
          apply={(result) => {
            setValues(result.fields);
            setBasis(result.basis);
            askBasis(false);
            fail('');
            notify(
              'Popunjeno ' +
                keys.filter((k) => result.fields[k]).length +
                ' od 6 polja. Proveri brojeve i jedinice.',
            );
          }}
        />
      )}
      {check && (
        <DiarySheet title="Sačuvaj u katalogu" close={() => review(undefined)}>
          <Title icon="nutrition-outline">{check.name}</Title>
          <Hint>
            {check.basis === '100ml' ? '100 ml' : '100 g'}
            {code ? ' · Barkod ' + code : ''}
          </Hint>
          <View>
            {keys.map((k) => (
              <Row
                key={k}
                name={labelFields[k]}
                value={check[k] == null ? 'Nepoznato' : fmt(check[k], 5) + (k === 'energy' ? ' kcal' : ' g')}
              />
            ))}
          </View>
          <Hint>
            Proizvod ćeš moći da pronađeš po nazivu{code ? ' i barkodu' : ''} na ovom uređaju. Porciju dodaješ
            posebno.
          </Hint>
          <Cta title="Potvrdi i sačuvaj" icon="checkmark" onPress={() => commit(check)} />
        </DiarySheet>
      )}
    </Page>
  );
}
