import React, { useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../state/AppProvider';
import { aiEndpoint, getSupabaseClient, publicProjectKey } from '../config/supabase';
import { useAI } from '../ai/AIProvider';
import { BackLink, Button, Card, Notice, Label, PageHeading, Screen, styles } from '../components/ui';
import { Choice, Field, goBack, ModeNotice } from '../components/JournalControls';
import type { UserAIContext } from '../ai/models';
import {Link,Title} from '../components/JournalUI';
import { canonical } from '../sync/records';
import { profileSchema } from '../ai/profileSchema';

export default function AISettingsScreen() {
  const {mode}=useApp();
  if(mode==='demo')return <Screen standalone><BackLink title="Nazad" onPress={goBack}/><PageHeading eyebrow="PRIVATNI ASISTENT" title="AI podešavanja" subtitle="Otvori lični dnevnik za pristup nalogu i kontekstu."/><ModeNotice/></Screen>;
  return <PersonalAISettings/>;
}
function PersonalAISettings() {
  const { personal, applyAI, busy } = useApp();
  const ai = useAI();
  const [openedProfile, setOpenedProfile] = useState(() => canonical(personal.ai.profile));
  const [profile, setProfile] = useState<UserAIContext>(() => JSON.parse(JSON.stringify(personal.ai.profile)));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [working, setWorking] = useState(false);
  const [probe, setProbe] = useState('');
  const [checking, setChecking] = useState(false);
  const checkConnection = async () => {
    const endpoint = aiEndpoint();
    const client = getSupabaseClient();
    if (!endpoint || !client || checking) return;
    setChecking(true);
    setProbe('');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const { data } = await client.auth.getSession();
      if (!data.session) { setProbe('Prijavi se ponovo pa proveri vezu.'); return; }
      const result = await fetch(endpoint, {
        headers: { apikey: publicProjectKey(), Authorization: `Bearer ${data.session.access_token}` },
        signal: controller.signal,
      });
      const body = await result.json();
      setProbe(result.ok && body?.ready === true ? 'Baza je dostupna i model je vidljiv. Stanje API kredita se proverava zasebno.'
        : typeof body?.error === 'string' ? body.error : 'AI servis nije dostupan. Proveri prijavu i vezu.');
    } catch { setProbe('Provera veze nije uspela. Pokušaj ponovo.'); }
    finally { clearTimeout(timer); setChecking(false); }
  };
  const [message, setMessage] = useState('');
  const save = async () => {
    try {
      if (openedProfile !== canonical(personal.ai.profile)) {
        setMessage('Profil je osvežen iz baze. Ponovo otvori podešavanja pre izmene.');
        return;
      }
      const next = profileSchema.parse({
        ...profile,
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
        <Title icon="cloud-outline">Supabase nalog</Title>
            <Link icon="person-outline" to="/profile">Profil i aktivnost</Link>
        {ai.connection !== 'ready' ? (
          <Label muted>
            Supabase još nije podešen. Dnevnik možeš da koristiš lokalno.
          </Label>
        ) : ai.session ? (
          <>
            <Label>Prijavljen: {ai.session.user.email}</Label>
            {aiEndpoint() && personal.mode === 'personal' ? <>
              <Button compact secondary title={checking ? 'Proveravam vezu…' : 'Proveri AI vezu'}
                disabled={checking || working} onPress={() => void checkConnection()} />
              <Label muted>{probe || 'Provera ne šalje poruku ni sadržaj dnevnika OpenAI-ju.'}</Label>
            </> : null}
            <Button
              compact
              secondary
              title="Odjavi se"
              disabled={working || checking}
              onPress={() => {
                setWorking(true);
                void ai
                  .signOut()
                  .then(() => { setMessage(''); setProbe(''); })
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
        <Title icon="book-outline">Kontekst</Title>
        <Label muted>
          Dnevni zbir vode i tečnosti možeš da dobiješ direktno iz baze. Za razgovor sa modelom Supabase funkcija prosleđuje OpenAI-ju profil, ciljeve, poslednje poruke i odabrane unose iz dnevnika, uključujući težinu i simptome ako su upisani.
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
      <Card><Title icon="shield-checkmark-outline">Memorija</Title><Label muted>Izmene, brisanja i čuvanje obrazaca traže tvoju potvrdu. Pojedinačan unos možeš da poništiš.</Label></Card>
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
