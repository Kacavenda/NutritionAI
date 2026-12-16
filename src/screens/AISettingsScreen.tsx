import React, { useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../state/AppProvider';
import { useAI } from '../ai/AIProvider';
import { BackLink, Button, Card, Notice, Label, PageHeading, Screen, styles } from '../components/ui';
import { Choice, Field, goBack } from '../components/JournalControls';
import { decimal } from '../domain/journal';
import type { UserAIContext } from '../ai/models';
import { canonical } from '../sync/records';
import { profileSchema } from '../ai/profileSchema';

export default function AISettingsScreen() {
  const { personal, applyAI, busy } = useApp();
  const ai = useAI();
  const [openedProfile, setOpenedProfile] = useState(() => canonical(personal.ai.profile));
  const [profile, setProfile] = useState<UserAIContext>(() => JSON.parse(JSON.stringify(personal.ai.profile)));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [numbers, setNumbers] = useState(() => ({
    age: String(profile.age ?? ''),
    height_cm: String(profile.height_cm ?? ''),
    training_days: String(profile.training_days ?? ''),
    steps_min: String(profile.steps_min ?? ''),
    steps_max: String(profile.steps_max ?? ''),
    target_weight_kg: String(profile.target_weight_kg ?? ''),
    reference_start_weight_kg: String(profile.reference_start_weight_kg ?? ''),
  }));
  const save = async () => {
    try {
      if (openedProfile !== canonical(personal.ai.profile)) {
        setMessage('Profil je osvežen iz baze. Ponovo otvori podešavanja pre izmene.');
        return;
      }
      const parsedNumbers = Object.fromEntries(
        Object.entries(numbers).map(([key, value]) => [key, decimal(value, key)]),
      );
      const next = profileSchema.parse({
        ...profile,
        ...parsedNumbers,
        target_date: profile.target_date?.trim() || null,
      });
      await applyAI({ type: 'profile', profile: next });
      setMessage('AI kontekst je sačuvan.');
      const saved = { ...next, revision: next.revision + 1 };
      setOpenedProfile(canonical(saved));
      setProfile(saved);
    } catch {
      setMessage(
        'Kontekst nije sačuvan. Proveri vrednosti ili ponovo otvori ekran ako je kontekst u međuvremenu promenjen.',
      );
    }
  };
  return (
    <Screen
      standalone
      keyboard
      footer={
        <View style={{ gap: 5 }}>
          {message ? (
            <Notice success={message === 'AI kontekst je sačuvan.' || message === 'Supabase nalog je povezan.'}>
              {message}
            </Notice>
          ) : null}
          <Button compact title="Sačuvaj AI kontekst" disabled={busy || working} onPress={() => void save()} />
        </View>
      }
    >
      <BackLink title="Nazad" onPress={goBack} />
      <PageHeading
        eyebrow="PRIVATNI ASISTENT"
        title="AI podešavanja"
        subtitle="Veza i podaci koje koristi za tvoje preporuke."
      />
      <Card hero>
        <Label style={styles.section}>Supabase nalog</Label>
        {ai.connection !== 'ready' ? (
          <Label muted>
            Supabase još nije podešen. Dnevnik možeš da koristiš lokalno.
          </Label>
        ) : ai.session ? (
          <>
            <Label>Prijavljen: {ai.session.user.email}</Label>
            <Button
              compact
              secondary
              title="Odjavi se"
              disabled={working}
              onPress={() => {
                setWorking(true);
                void ai
                  .signOut()
                  .then(() => setMessage(''))
                  .catch((error: Error) => setMessage(error.message))
                  .finally(() => setWorking(false));
              }}
            />
            <Label muted>Odjava zaključava dnevnik u aplikaciji. Lokalna kopija ostaje na uređaju.</Label>
          </>
        ) : (
          <>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
            />
            <Field
              label="Lozinka"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="current-password"
            />
            <Button
              title="Prijavi se"
              disabled={working || !email || !password}
              onPress={() => {
                setWorking(true);
                void ai
                  .signIn(email, password)
                  .then(() => {
                    setPassword('');
                    setMessage('Supabase nalog je povezan.');
                  })
                  .catch((error: Error) => setMessage(error.message))
                  .finally(() => setWorking(false));
              }}
            />
            <Label muted>
              Koristi email i lozinku svog privatnog NutritionAI naloga. Prva prijava vezuje lokalni dnevnik za taj nalog.
              U režimu Moji podaci prijava pokreće sinhronizaciju dnevnika, profila i razgovora sa Supabase bazom. Kada je AI servis uključen, slanjem poruke deliš relevantne unose
              sa Supabase funkcijom i OpenAI-jem.
            </Label>
          </>
        )}
      </Card>
      <Card>
        <Label style={styles.section}>Tvoj kontekst</Label>
        <Label muted>
          Proveri početne podatke pre prve preporuke. Asistent koristi ovaj profil i tvoj dnevnik.
        </Label>
        <Field
          label="Sport i prioritet"
          value={profile.sport}
          onChangeText={(sport) => setProfile({ ...profile, sport })}
          multiline
          maxLength={500}
        />
        {(
          [
            { key: 'age', label: 'Godine' },
            { key: 'height_cm', label: 'Visina (cm)' },
            { key: 'training_days', label: 'Treninga nedeljno' },
            { key: 'steps_min', label: 'Koraci, donja granica' },
            { key: 'steps_max', label: 'Koraci, gornja granica' },
            { key: 'target_weight_kg', label: 'Ciljna kilaža (kg)' },
            { key: 'reference_start_weight_kg', label: 'Početna referenca (kg)' },
          ] as const
        ).map(({ key, label }) => (
          <Field
            key={key}
            label={label}
            value={numbers[key]}
            keyboardType="decimal-pad"
            onChangeText={(value) => setNumbers({ ...numbers, [key]: value })}
          />
        ))}
        <Field
          label="Datum cilja (GGGG-MM-DD)"
          value={profile.target_date ?? ''}
          onChangeText={(target_date) => setProfile({ ...profile, target_date })}
          maxLength={10}
        />
        <Label muted style={{ fontSize: 12 }}>
          Početna referenca nije jutarnje merenje. Zvanični trend koristi samo eksplicitno jutarnje unose.
        </Label>
        <Field
          label="Preference za preporuke"
          value={profile.preferences}
          multiline
          onChangeText={(preferences) => setProfile({ ...profile, preferences })}
          maxLength={1500}
        />
      </Card>
      <Card>
        <Label style={styles.section}>Poznati obroci</Label>
        <Label muted>Ovde menjaš sastav obroka. To ga neće dodati u dnevnik.</Label>
        <Button secondary compact title="Dodaj poznati obrok" onPress={() => setProfile({
          ...profile, aliases: [...profile.aliases, { id: 'meal-' + Date.now(), name: '', ingredients: [{ title: '', quantity: 1, unit: 'portion' }] }],
        })} />
        {profile.aliases.map((alias, aliasIndex) => (
          <View key={alias.id} style={{ gap: 10 }}>
            <Field
              label="Naziv poznatog obroka"
              value={alias.name}
              onChangeText={(name) =>
                setProfile({
                  ...profile,
                  aliases: profile.aliases.map((row, i) => (i === aliasIndex ? { ...row, name } : row)),
                })
              }
            />
            <Button secondary compact title="Dodaj sastojak" onPress={() => setProfile({
              ...profile, aliases: profile.aliases.map((row, i) => i === aliasIndex
                ? { ...row, ingredients: [...row.ingredients, { title: '', quantity: 1, unit: 'portion' }] } : row),
            })} />
            {alias.ingredients.map((item, itemIndex) => (
              <View key={itemIndex} style={{ gap: 6 }}>
                <Field
                  label={`Sastojak ${itemIndex + 1}`}
                  value={item.title}
                  onChangeText={(title) =>
                    setProfile({
                      ...profile,
                      aliases: profile.aliases.map((row, i) =>
                        i === aliasIndex
                          ? {
                              ...row,
                              ingredients: row.ingredients.map((old, n) =>
                                n === itemIndex ? { ...old, title } : old,
                              ),
                            }
                          : row,
                      ),
                    })
                  }
                />
                <Field
                  label={`Količina sastojka ${itemIndex + 1}`}
                  value={String(item.quantity || '')}
                  keyboardType="decimal-pad"
                  onChangeText={(value) =>
                    setProfile({
                      ...profile,
                      aliases: profile.aliases.map((row, i) =>
                        i === aliasIndex
                          ? {
                              ...row,
                              ingredients: row.ingredients.map((old, n) =>
                                n === itemIndex ? { ...old, quantity: Number(value.replace(',', '.')) } : old,
                              ),
                            }
                          : row,
                      ),
                    })
                  }
                />
                <Choice
                  value={item.unit}
                  options={[
                    { value: 'g', label: 'g' },
                    { value: 'ml', label: 'ml' },
                    { value: 'portion', label: 'Komad / merica' },
                  ]}
                  onChange={(unit) =>
                    setProfile({
                      ...profile,
                      aliases: profile.aliases.map((row, i) =>
                        i === aliasIndex
                          ? {
                              ...row,
                              ingredients: row.ingredients.map((old, n) =>
                                n === itemIndex ? { ...old, unit } : old,
                              ),
                            }
                          : row,
                      ),
                    })
                  }
                />
              </View>
            ))}
          </View>
        ))}
      </Card>
      <Card>
        <Label style={styles.section}>Suplement rutina</Label>
        <Field
          label="Naziv suplementa"
          value={profile.supplement.name}
          onChangeText={(name) => setProfile({ ...profile, supplement: { ...profile.supplement, name } })}
        />
        <Field
          label="Tableta dnevno"
          value={String(profile.supplement.tablets_per_day)}
          keyboardType="number-pad"
          onChangeText={(value) =>
            setProfile({ ...profile, supplement: { ...profile.supplement, tablets_per_day: Number(value) } })
          }
        />
        <Label muted>
          Količine minerala su nepoznate dok deklaracija i porcija nisu potvrđene. Rutina se ne upisuje automatski.
        </Label>
      </Card>
      {personal.ai.memories.length ? (
        <Card>
          <Label style={styles.section}>Potvrđene beleške o obrascima</Label>
          {personal.ai.memories.map((row) => (
            <Label key={row.id}>{row.text}</Label>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
