import React, { useState } from 'react';
import { View, Switch } from 'react-native';
import { useApp } from '../../state/AppProvider';
import { sortedHistory } from '../../training/model';
import { useTraining } from '../../training/TrainingProvider';
import { useJournalSync } from '../../sync/JournalSync';
import { localDate, dailySummary } from '../../domain/summary';
import { profileSchema } from '../../ai/profileSchema';
import { canonical } from '../../sync/records';
import { decimal } from '../../domain/journal';
import { Card, Label, Notice, styles } from '../../components/ui';
import { Field, ModeNotice } from '../../components/JournalControls';
import { Page, Title, Hint, Row, Cta, Link, open, back, dateText, fmt } from '../../components/JournalUI';

export function Profile() {
  const { mode } = useApp();
  if (mode === 'demo')
    return (
      <Page title="Profil" tag="Lični podaci" fallback="/settings">
        <ModeNotice />
      </Page>
    );
  return <PersonalProfile />;
}
function PersonalProfile() {
  const { personal, busy, applyAI } = useApp();
  const p = personal.ai.profile;
  const [initial] = useState(() => canonical(p));
  const [error, fail] = useState('');
  const [sport, setSport] = useState(p.sport);
  const [target, setTarget] = useState(p.target_date ?? '');
  const [numbers, change] = useState<Record<string, string>>({});
  const fields = {
    training_days: 'Treninga nedeljno',
    steps_min: 'Koraci od',
    steps_max: 'Koraci do',
    height_cm: 'Visina (cm)',
    age: 'Godine',
    target_weight_kg: 'Ciljna kilaža (kg)',
    reference_start_weight_kg: 'Početna referenca (kg)',
  };
  function num(key: keyof typeof fields) {
    return (
      <View
        key={key}
        style={{
          flex: key === 'training_days' || key === 'reference_start_weight_kg' ? undefined : 1,
          minWidth: 0,
        }}
      >
        <Field
          label={fields[key]}
          decimalPoint={key.endsWith('_kg')}
          keyboardType="decimal-pad"
          maxLength={8}
          value={numbers[key] ?? String(p[key] ?? '')}
          onChangeText={(v) => change({ ...numbers, [key]: v })}
        />
      </View>
    );
  }
  const submit = async () => {
    if (initial !== canonical(p)) return fail('Profil je promenjen. Otvori ekran ponovo.');
    try {
      const values = Object.fromEntries(Object.entries(numbers).map(([k, v]) => [k, decimal(v, k)]));
      const profile = profileSchema.parse({
        ...p,
        ...values,
        sport,
        age_as_of: numbers.age === undefined ? p.age_as_of : numbers.age.trim() ? localDate() : '',
        target_date: target.trim() || null,
      });
      if (profile.steps_min != null && profile.steps_max != null && profile.steps_min > profile.steps_max)
        return fail('Donja granica koraka je veća od gornje.');
      await applyAI({ type: 'profile', profile });
      back('/settings');
    } catch {
      fail('Proveri mere, broj treninga, godine i format datuma.');
    }
  };
  return (
    <Page
      keyboard
      title="Profil"
      tag="Lični podaci"
      sub="Aktivnost, mere i ciljevi"
      fallback="/settings"
      footer={
        <View style={{ gap: 5 }}>
          {error ? <Notice>{error}</Notice> : null}
          <Cta title="Sačuvaj profil" icon="checkmark" disabled={busy} onPress={() => void submit()} />
        </View>
      }
    >
      <Card hero>
        <Title icon="barbell-outline">Aktivnost</Title>
        <Field
          label="Sport i prioritet"
          maxLength={500}
          value={sport}
          onChangeText={setSport}
          placeholder="Npr. trening snage"
        />
        {num('training_days')}
        <View style={styles.row}>
          {num('steps_min')}
          {num('steps_max')}
        </View>
      </Card>
      <Card>
        <Title icon="body-outline">Mere i cilj</Title>
        <View style={styles.row}>
          {num('height_cm')}
          {num('age')}
        </View>
        <View style={styles.row}>
          {num('target_weight_kg')}
          <View style={{ flex: 1 }}>
            <Field
              label="Datum cilja"
              placeholder="GGGG-MM-DD"
              maxLength={10}
              value={target}
              onChangeText={setTarget}
            />
          </View>
        </View>
        {num('reference_start_weight_kg')}
        <Hint>Početna referenca ne ulazi u jutarnji prosek.</Hint>
        <Link to="/calorie-calculator" icon="calculator-outline">Kalkulator kalorija</Link>
      </Card>
      <Link to="/ai-settings" icon="shield-checkmark-outline">
        AI kontekst i privatnost
      </Link>
    </Page>
  );
}
export function Notifications() {
  const { data: training, save } = useTraining();
  const { data, colors, goals } = useApp();
  const { state } = useJournalSync();
  const [choices, toggle] = useState(training.notices);
  const day = localDate(),
    water = dailySummary(data.consumption, day).fluidMl;
  const latest = data.weights
    .filter((w) => !w.deleted_at && w.period === 'morning')
    .sort((a, b) => b.measured_at.localeCompare(a.measured_at))[0];
  const active = training.active ?? sortedHistory(training.history)[0];
  const hasAlert = choices.alerts && ['conflict', 'denied', 'offline'].includes(state);
  return (
    <Page
      title="Obaveštenja"
      tag="Pregled"
      sub={dateText(day, true)}
      fallback="/settings"
      footer={
        <Cta
          title="Sačuvaj izbor"
          icon="checkmark"
          onPress={() => {
            if (save({ notices: choices })) back('/settings');
          }}
        />
      }
    >
      <Card hero>
        <Title icon="notifications-outline">Nedavno</Title>
        <View>
          {hasAlert ? (
            <Row
              name="Proveri sinhronizaciju"
              icon="cloud-offline-outline"
              detail={state === 'conflict' ? 'Dve različite izmene' : 'Proveri nalog i vezu'}
              to={state === 'denied' ? '/settings' : '/' + state}
            />
          ) : null}
          {choices.updates && active ? (
            <Row
              name={training.active ? 'Trening u toku' : 'Poslednji trening'}
              icon="barbell-outline"
              detail={active.name + ' · ' + dateText(active.day)}
              onPress={() => (training.active ? open('/session') : open('/finish', { id: active.id }))}
            />
          ) : null}
          {latest ? (
            <Row
              name="Jutarnja kilaža"
              detail={dateText(latest.local_date) + ' · ' + fmt(latest.weight_kg) + ' kg'}
              icon="scale-outline"
              onPress={() => open('/weight', { view: 'weight' })}
            />
          ) : null}
          {choices.water ? (
            <Row
              name="Unos tečnosti"
              icon="water-outline"
              detail={fmt(water) + ' ml' + (goals.fluids ? ' od ' + fmt(goals.fluids) + ' ml' : '')}
              to="/hydration"
            />
          ) : null}
          {!latest && !hasAlert && !choices.water && (!choices.updates || !active) ? (
            <Hint>Još nema novih obaveštenja.</Hint>
          ) : null}
          <Row icon="bed-outline" name="Nedeljni pregled" detail="Oporavak i san" to="/recovery" />
        </View>
      </Card>
      <Card>
        <Title icon="options-outline">Šta želiš da pratiš?</Title>
        {(['updates', 'alerts', 'water'] as const).map((key, i) => {
          const label = ['Aktivnost treninga', 'Problemi pri upisu', 'Podsetnik za vodu'][i];
          return (
            <View key={key} style={[styles.row, { minHeight: 44 }]}>
              <Label style={{ flex: 1 }}>{label}</Label>
              <Switch
                accessibilityLabel={label}
                value={choices[key]}
                trackColor={{ true: colors.primary[0], false: colors.track }}
                onValueChange={(v) => toggle({ ...choices, [key]: v })}
              />
            </View>
          );
        })}
        <Hint>Prikazuju se samo u aplikaciji. Ne šalju se sistemska obaveštenja.</Hint>
      </Card>
    </Page>
  );
}
