import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import { sortedHistory } from '../../training/model';
import { Card, Label, Button, Notice, Icon, IconButton } from '../../components/ui';
import { selectedBlock, hasVisibleRows } from '../../training/blocks';
import {
  Title,
  Page,
  Panel,
  Row,
  Link,
  Hint,
  Badge,
  Cta,
  open,
  dense,
  back,
} from '../../components/JournalUI';
import { useJournalSync } from '../../sync/JournalSync';
import { CloudConnection } from '../../components/CloudConnection';

const plan = () => router.dismissTo('/training');
export function Sync() {
  const { data } = useTraining();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const w = id
    ? data.history.find((entry) => entry.id === id)
    : (data.active ?? sortedHistory(data.history)[0]);
  const src = id ? w?.sourceRef : data.source;
  const block = selectedBlock(data);
  const week = block?.weeks[block.week ?? 0];
  const days = block ? (hasVisibleRows(week) ? (week?.days ?? {}) : {}) : data.plan;
  const cnt = w?.moves.reduce((n, m) => n + m.sets.length, 0) ?? 0;
  return (
    <Page
      title="Sinhronizacija"
      tag="Povezivanje"
      sub="Status plana treninga"
      fallback="/training"
      footer={<Cta title="Blokovi treninga" to="/blocks" icon="link" />}
    >
      <Card hero style={dense}>
        <Title icon="grid-outline" end={<Badge icon="phone-portrait-outline">Na uređaju</Badge>}>
          {id ? (w?.source ?? 'Trening nije pronađen') : (src?.name ?? 'Moj plan')}
        </Title>
        <Hint>
          {id
            ? 'Pregled sačuvanog treninga na uređaju.'
            : block
              ? block.source.provider + (block.live ? ' · upis uključen' : ' · samo čitanje')
              : 'Nema aktivne veze sa tabelom.'}
        </Hint>
        <View>
          <Row
            icon="calendar-outline"
            name="Nedeljni plan"
            detail={Object.values(days).filter((x) => x.length).length + ' dana treninga'}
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
          Otvoren plan sa linka se osvežava na 20 sekundi. Upis se uključuje za svaki Google Sheets blok
          zasebno. Rezultat ide u „Klijent“. Kilaža ide i u prazan „Trener → LOAD“. Formule i zadate
          kilaže ostaju sačuvane. Preuzeti fajl ostaje na uređaju.
        </Hint>
        <Link icon="git-compare-outline" to="/mapping">
          Pregled izabranog bloka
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
      <Button title="Izaberi drugu tabelu" secondary icon="link" onPress={() => open('/blocks')} />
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
              detail={(i ? '117.5' : '120') + ' kg × 5 · RPE 8'}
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
