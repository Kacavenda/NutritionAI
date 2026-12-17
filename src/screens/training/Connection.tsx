import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import { safeSource, sortedHistory, type Source } from '../../training/model';
import { Card, Label, Button, Notice, Icon, IconButton } from '../../components/ui';
import { Field } from '../../components/JournalControls';
import {
  Title,
  Page,
  Panel,
  Row,
  Link,
  Hint,
  Badge,
  Cta,
  Segments,
  open,
  split,
  dense,
  back,
} from '../../components/JournalUI';
import { useJournalSync } from '../../sync/JournalSync';
import { CloudConnection } from '../../components/CloudConnection';

const plan = () => router.dismissTo('/training');
export function FilePicker() {
  const { data, save } = useTraining();
  const { mode } = useApp();
  const init = data.draft ?? data.source;
  const [provider, choose] = useState<Source['provider']>(init?.provider ?? 'Google Sheets');
  const [link, write] = useState(init?.link ?? '');
  const [name, rename] = useState(init?.name ?? '');
  const [err, fail] = useState('');
  const preview = () => {
    if (!safeSource(link, provider)) return fail('Unesi ispravan HTTPS link za ' + provider + '.');
    if (save({ draft: { name: name.trim() || 'Moj plan', link: link.trim(), provider } })) open('/mapping');
  };
  return (
    <Page
      title="Tabela treninga"
      tag="Povezivanje"
      sub="Izaberi fajl koji će se prikazivati u planu."
      fallback="/training"
      keyboard
      footer={
        <View style={{ gap: 5 }}>
          {err ? <Notice>{err}</Notice> : null}
          <Cta title="Proveri link i pregledaj plan" icon="link" onPress={preview} />
        </View>
      }
    >
      <Card hero style={dense}>
        <Title icon="grid-outline">Aktivna tabela</Title>
        <Row
          name={data.source?.name ?? 'Moj plan'}
          detail={
            data.source
              ? data.source.provider + ' · ' + (mode === 'demo' ? 'primer' : 'sačuvan link')
              : 'Lokalni plan bez tabele'
          }
          icon="document-text-outline"
          to="/sync"
        />
        <Hint>Započeti treninzi ostaju vezani za prethodni plan.</Hint>
      </Card>
      <Card>
        <Title icon="link">Poveži putem linka</Title>
        <Segments
          options={['Google Sheets', 'Excel']}
          index={provider === 'Excel' ? 1 : 0}
          choose={(i) => {
            choose(i ? 'Excel' : 'Google Sheets');
            fail('');
          }}
        />
        <Field
          label="Naziv plana"
          placeholder="Npr. Blok 01 · Snaga"
          maxLength={80}
          value={name}
          onChangeText={rename}
        />
        <Field
          label="Link tabele"
          value={link}
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={(v) => {
            write(v);
            fail('');
          }}
          keyboardType="url"
          placeholder="https://"
          maxLength={2048}
        />
        <Hint>Link se čuva na ovom uređaju. Provera formata ne otvara tabelu i ne menja njene ćelije.</Hint>
      </Card>
      <Panel>
        <Row first icon="sync-outline" name="Pregled sinhronizacije" to="/sync" />
        {init ? <Row icon="git-compare-outline" name="Pregled veze" to="/mapping" /> : null}
      </Panel>
    </Page>
  );
}
export function Mapping() {
  const { data, save } = useTraining();
  const src = data.draft ?? data.source;
  const confirm = () => {
    if (!src?.link) return router.dismissTo('/file');
    if (save({ source: src, draft: undefined })) plan();
  };
  return (
    <Page
      title="Pregled veze"
      sub="Proveri izvor i predviđena polja za upis."
      tag="Povezivanje"
      fallback="/file"
      footer={
        <Cta title={src?.link ? 'Izaberi ovu tabelu' : 'Izaberi link'} icon="checkmark" onPress={confirm} />
      }
    >
      <Card hero>
        <Title icon="grid-outline" end={<Badge>Lokalno</Badge>}>
          {src?.name ?? 'Moj plan'}
        </Title>
        <Hint>
          {src?.provider ?? 'Bez tabele'} · {src?.link ? new URL(src.link).hostname : 'Link nije unet'}
        </Hint>
        <View>
          <Row
            icon="download-outline"
            name="Plan treninga"
            detail="Vežbe, opterećenje, tempo i RPE"
            value="Čitanje"
          />
          <Row
            name="Tvoji rezultati"
            detail="Serije, kg, ponavljanja i RPE"
            icon="cloud-upload-outline"
            value="Upis"
          />
          <Row name="Komentari" detail="Po vežbi i na kraju treninga" icon="chatbox-outline" value="Upis" />
        </View>
      </Card>
      <Card>
        <Title icon="shield-checkmark-outline">Zaštita plana</Title>
        <Hint>
          Ovo je raspored buduće razmene podataka. Za sada se čuva samo izbor tabele. Rezultati ostaju na
          telefonu.
        </Hint>
        <Link icon="create-outline" onPress={() => router.dismissTo('/file')}>
          Uredi link
        </Link>
      </Card>
      <Hint>Primeri stanja veze</Hint>
      <View style={split}>
        <Link to="/readonly" icon="lock-closed-outline">
          Samo čitanje
        </Link>
        <Link to="/loading" icon="refresh">
          Učitavanje
        </Link>
      </View>
    </Page>
  );
}
export function Sync() {
  const { data } = useTraining();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const w = id
    ? data.history.find((entry) => entry.id === id)
    : (data.active ?? sortedHistory(data.history)[0]);
  const src = data.source;
  const cnt = w?.moves.reduce((n, m) => n + m.sets.length, 0) ?? 0;
  return (
    <Page
      title="Sinhronizacija"
      tag="Povezivanje"
      sub="Status plana treninga"
      fallback="/training"
      footer={<Cta title="Izaberi tabelu" to="/file" icon="link" />}
    >
      <Card hero style={dense}>
        <Title icon="grid-outline" end={<Badge icon="phone-portrait-outline">Na uređaju</Badge>}>
          {id ? (w?.source ?? 'Trening nije pronađen') : (src?.name ?? 'Moj plan')}
        </Title>
        <Hint>
          {id
            ? 'Pregled sačuvanog treninga na uređaju.'
            : src?.link
              ? src.provider + ' · link je sačuvan'
              : 'Nema aktivne veze sa tabelom.'}
        </Hint>
        <View>
          <Row
            icon="calendar-outline"
            name="Nedeljni plan"
            detail={Object.values(data.plan).filter((x) => x.length).length + ' dana treninga'}
            onPress={plan}
          />
          <Row
            icon="barbell-outline"
            name="Rezultati"
            detail={w ? w.source + ' · ' + cnt + ' serija' : 'Još nema serija'}
            onPress={() => (id && w ? back('/log') : open('/log'))}
          />
          <Row icon="chatbox-outline" name="Komentar" detail={w?.note || 'Nema sačuvanog komentara'} />
        </View>
      </Card>
      <Card>
        <Title icon="shield-checkmark-outline">Šta se čuva?</Title>
        <Hint>
          Plan i rezultati treninga su lokalni. Uživo čitanje i upis u Google Sheets i Excel još nisu
          uključeni. Sinhronizacija dnevnika ishrane radi zasebno.
        </Hint>
        <Link icon="git-compare-outline" to="/mapping">
          Prikaži mapiranje
        </Link>
      </Card>
      <Panel>
        <Row first name="Bez mreže" detail="Primer stanja" icon="cloud-offline-outline" to="/offline" />
        <Row
          name="Sukob izmena"
          detail="Primer izbora verzije"
          icon="swap-horizontal-outline"
          to="/conflict"
        />
      </Panel>
    </Page>
  );
}
export function Loading() {
  const { colors } = useApp();
  const { data } = useTraining();
  return (
    <Page
      tag="Povezivanje · primer"
      title="Učitavanje plana"
      sub="Pregled izgleda tokom provere tabele."
      fallback="/file"
      footer={<Cta title="Odustani" icon="close" onPress={() => back('/file')} />}
    >
      {[0, 1].map((i) => (
        <Card key={i} hero={!i}>
          {!i ? <Title icon="hourglass-outline">{data.draft?.name ?? 'Moj plan'}</Title> : null}
          {[86, 57, 100, 72].map((n) => (
            <View
              key={n}
              style={{
                height: 17,
                borderRadius: 8,
                width: ((i ? 110 - n / 2 : n) + '%') as `${number}%`,
                backgroundColor: colors.track,
              }}
            />
          ))}
        </Card>
      ))}
      <Hint>Prikaz učitavanja. Stvarna tabela se ne otvara.</Hint>
    </Page>
  );
}
export function ReadOnly() {
  const { data } = useTraining();
  const file = data.draft ?? data.source;
  return (
    <Page
      tag="Sinhronizacija · primer"
      title="Pristup tabeli"
      sub="Povezivanje sa planom"
      fallback="/file"
      footer={<Cta title="Nazad na pregled" icon="arrow-back" onPress={() => back('/mapping')} />}
    >
      <Card hero>
        <Title icon="lock-closed-outline">Samo za čitanje</Title>
        <Row icon="grid-outline" name={file?.name ?? 'Moj plan'} detail={file?.provider ?? 'Primer tabele'} />
        <Hint>Ako imaš samo pravo čitanja, za upis rezultata biće ti potreban pristup za uređivanje.</Hint>
      </Card>
      <Card>
        <Title icon="shield-checkmark-outline">Šta ostaje sačuvano?</Title>
        <Hint>Rezultati ostaju na uređaju. Nova tabela se bira tek nakon potvrde.</Hint>
      </Card>
      <Button title="Izaberi drugu tabelu" secondary icon="link" onPress={() => open('/file')} />
    </Page>
  );
}
export function Offline() {
  const { data } = useTraining();
  const journal = useJournalSync();
  const live = journal.state === 'offline';
  return (
    <Page
      tag={live ? 'Sinhronizacija' : 'Sinhronizacija · primer'}
      title="Bez mreže"
      sub={live ? 'Dnevnik čeka vezu sa bazom.' : 'Kako izgleda rad bez mreže'}
      fallback="/sync"
      footer={
        <Cta
          title={live ? 'Pokušaj ponovo' : 'Pregled sinhronizacije'}
          icon="refresh"
          onPress={() => {
            if (live) journal.retry();
            back('/sync');
          }}
        />
      }
    >
      <Card hero>
        <Title icon="cloud-offline-outline" end={<Badge>Na uređaju</Badge>}>
          Lokalni podaci
        </Title>
        <Hint>
          Trening možeš da nastaviš i bez interneta. Veza sa tabelom je zasebna od sinhronizacije dnevnika.
        </Hint>
        <Row
          icon="grid-outline"
          name={data.active?.source ?? 'Moj plan'}
          detail="Na ovom telefonu"
          to="/log"
        />
      </Card>
      <Card>
        <Title icon="cloud-upload-outline">Za slanje</Title>
        <Hint>
          Izmene ličnog dnevnika sinhronizuju se kada se veza sa bazom obnovi i aplikacija bude aktivna.
        </Hint>
      </Card>
      <Button
        secondary
        title={data.active ? 'Nastavi trening' : 'Otvori plan'}
        onPress={data.active ? () => open('/session') : plan}
      />
      <Link icon="swap-horizontal-outline" to="/conflict">
        Prikaži sukob izmena
      </Link>
    </Page>
  );
}
export function Conflict() {
  const { conflict } = useJournalSync();
  const { colors } = useApp();
  const [choice, choose] = useState(0);
  const [done, setDone] = useState(false);
  return (
    <Page
      tag={conflict ? 'Dnevnik' : 'Primer · bez upisa'}
      title="Dve verzije rezultata"
      sub={conflict ? 'Proveri obe verzije pre potvrde.' : 'Kako se odlučuje pri sukobu izmena'}
      right={<IconButton icon="close" label="Odustani" onPress={() => back('/sync')} />}
      footer={<Cta title="Odluči kasnije" onPress={() => back('/sync')} />}
    >
      {conflict ? (
        <CloudConnection />
      ) : (
        <Card hero>
          <Title icon="swap-horizontal-outline">High bar čučanj · Serija 3</Title>
          {['Na telefonu', 'U tabeli'].map((label, i) => (
            <Row
              key={label}
              icon={i ? 'grid-outline' : 'phone-portrait-outline'}
              name={label}
              detail={(i ? '117,5' : '120') + ' kg × 5 · RPE 8'}
              onPress={() => {
                choose(i);
                setDone(false);
              }}
              tail={<Icon name={i === choice ? 'radio-button-on' : 'radio-button-off'} />}
            />
          ))}
          <Label style={{ color: colors.muted }}>
            Ovo su probne vrednosti. Izbor ne menja ni dnevnik ni tabelu.
          </Label>
          {done ? (
            <Notice success>
              {choice ? 'Izabrana je verzija iz tabele.' : 'Izabrana je verzija sa telefona.'}
            </Notice>
          ) : null}
          <Button
            title={choice ? 'Izaberi verziju iz tabele' : 'Izaberi verziju sa telefona'}
            onPress={() => setDone(true)}
          />
        </Card>
      )}
    </Page>
  );
}
