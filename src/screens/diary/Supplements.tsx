import React, { useEffect, useState } from 'react';
import { AppState, Keyboard, Switch, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { foods, fold } from '../../catalog/foods';
import { localDate } from '../../domain/summary';
import { routineList, toggleTaken, type Routine } from '../../domain/supplements';
import { alertsSupported, setAlert } from '../../notifications/supplements';
import { useTraining } from '../../training/TrainingProvider';
import { useApp } from '../../state/AppProvider';
import { Page, Panel, Row, Title, Hint, Link, Cta, dense, split } from '../../components/JournalUI';
import { Button, Card, Label, Notice, Icon, styles } from '../../components/ui';
import { Field } from '../../components/JournalControls';

const options = foods
  .filter((f) => f[6]?.source === 'tablet' || f[6]?.aliases?.includes('suplement'))
  .map((f) => f[0]);
export default function Supplements() {
  const { data, save } = useTraining();
  const { colors, mode, personal } = useApp();
  const list = data.supplements ?? [];
  const [today, day] = useState(() => localDate());
  const [edit, select] = useState<Routine>();
  const [name, setName] = useState('');
  const [clock, setClock] = useState('09:00');
  const [notify, setNotify] = useState(false);
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const [removing, remove] = useState(false);
  const supported = alertsSupported && mode === 'personal';
  const suggestions = [
    ...new Set([mode === 'personal' ? personal.ai.profile.supplement?.name : '', ...options].filter(Boolean)),
  ];
  useEffect(() => {
    const refresh = () => day(localDate());
    const timer = setInterval(refresh, 30000);
    const listener = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, []);
  const change = (item?: Routine) => {
    select(item);
    setName(item?.name ?? '');
    setClock(item?.time ?? '09:00');
    setNotify(item?.notify ?? false);
    fail('');
    remove(false);
  };
  const commit = async (deleting = false) => {
    if (busy) return;
    fail('');
    wait(true);
    Keyboard.dismiss();
    try {
      const id = edit?.id ?? randomUUID();
      const next = deleting
        ? list.filter((r) => r.id !== id)
        : routineList(list, {
            ...edit,
            id,
            name,
            time: clock,
            notify: supported && notify,
            takenOn: edit?.name === name.trim() ? list.find((r) => r.id === id)?.takenOn : undefined,
          });
      const item = next.find((r) => r.id === id);
      const schedule = supported && (edit?.notify || item?.notify);
      if (schedule) await setAlert(item ?? { ...edit!, notify: false });
      if (!save({ supplements: next })) {
        if (schedule) await setAlert(edit ?? { ...item!, notify: false });
        throw Error('Promena nije sačuvana. Proveri slobodan prostor na telefonu.');
      }
      change();
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Podsetnik nije sačuvan. Proveri dozvolu za obaveštenja.');
    } finally {
      wait(false);
    }
  };
  const taken = list.filter((r) => r.takenOn === today).length;
  return (
    <Page
      title="Suplementi"
      tag="Ishrana"
      fallback="/nutrition"
      keyboard
      sub="Dnevni raspored na ovom uređaju"
      footer={
        <View style={{ gap: 6 }}>
          {error ? <Notice>{error}</Notice> : null}
          <Cta
            title={busy ? 'Čuvam…' : edit ? 'Sačuvaj izmene' : 'Dodaj suplement'}
            icon={edit ? 'checkmark' : 'add'}
            disabled={busy || !name.trim() || removing}
            onPress={() => void commit()}
          />
        </View>
      }
    >
      {list.length ? (
        <Card hero style={dense}>
          <Title
            icon="calendar-outline"
            end={
              <Hint>
                {taken} od {list.length}
              </Hint>
            }
          >
            Danas
          </Title>
          {list.map((r) => {
            const done = r.takenOn === today;
            return (
              <View key={r.id} style={styles.row}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Row
                    name={r.name}
                    first
                    icon={done ? 'checkmark-circle' : 'ellipse-outline'}
                    label={(done ? 'Poništi oznaku za ' : 'Označi kao uzeto ') + r.name + ' u ' + r.time}
                    detail={
                      r.time + ' · ' + (done ? 'Uzeto' : r.notify ? 'Podsetnik uključen' : 'Bez obaveštenja')
                    }
                    tail={<View />}
                    onPress={
                      busy
                        ? undefined
                        : () => {
                            if (!save({ supplements: toggleTaken(list, r.id, localDate()) }))
                              fail('Oznaka nije sačuvana.');
                          }
                    }
                  />
                </View>
                {!busy ? (
                  <Link label={'Izmeni ' + r.name + ' u ' + r.time} onPress={() => change(r)}>
                    Izmeni
                  </Link>
                ) : null}
              </View>
            );
          })}
          <Hint>Dodirni suplement kada ga uzmeš. Ponovnim dodirom poništavaš oznaku.</Hint>
        </Card>
      ) : null}
      <Card hero={!list.length} style={dense}>
        <Title
          icon="medkit-outline"
          end={edit && !busy ? <Link onPress={() => change()}>Odustani</Link> : null}
        >
          {edit ? 'Izmeni raspored' : 'Novi suplement'}
        </Title>
        <Field
          label="Naziv suplementa"
          value={name}
          editable={!busy}
          maxLength={100}
          placeholder="Izaberi ili upiši naziv"
          onChangeText={(v) => {
            setName(v);
            fail('');
          }}
        />
        <Field
          label="Vreme (HH:MM)"
          value={clock}
          editable={!busy}
          maxLength={5}
          selectTextOnFocus
          keyboardType="number-pad"
          onChangeText={(v) => {
            const digits = v.replace(/\D/g, '').slice(0, 4);
            setClock(digits.length > 2 ? digits.slice(0, -2) + ':' + digits.slice(-2) : digits);
            fail('');
          }}
        />
        {supported ? (
          <View style={split}>
            <View style={{ flex: 1, gap: 3 }}>
              <Label>Dnevni podsetnik</Label>
              <Hint>Po vremenu telefona, bez naziva na zaključanom ekranu.</Hint>
            </View>
            <Switch
              disabled={busy}
              accessibilityLabel="Dnevni podsetnik"
              value={notify}
              onValueChange={(v) => {
                setNotify(v);
                fail('');
              }}
              trackColor={{ true: colors.primary[0], false: colors.track }}
            />
          </View>
        ) : (
          <Hint>
            {mode === 'demo'
              ? 'Probni raspored je odvojen od tvog dnevnika.'
              : 'Obaveštenja možeš uključiti u aplikaciji na iPhone-u.'}
          </Hint>
        )}
        {edit && !busy ? (
          removing ? (
            <>
              <Hint>Ukloni „{edit.name}“ iz rasporeda i isključi njegov podsetnik?</Hint>
              <Button title="Ukloni iz rasporeda" secondary compact onPress={() => void commit(true)} />
              <Link onPress={() => remove(false)}>Zadrži suplement</Link>
            </>
          ) : (
            <Link icon="trash-outline" onPress={() => remove(true)}>
              Ukloni suplement
            </Link>
          )
        ) : null}
      </Card>
      {!edit && !busy && suggestions.some((n) => fold(n).includes(fold(name)) && n !== name) ? (
        <Panel>
          {suggestions
            .filter((n) => fold(n).includes(fold(name)) && n !== name)
            .map((n, i) => (
              <Row
                key={n}
                first={!i}
                name={n}
                tail={<Icon name="add-circle-outline" />}
                onPress={() => {
                  setName(n);
                  fail('');
                }}
              />
            ))}
        </Panel>
      ) : null}
      <Hint>
        Oznaka „Uzeto“ važi za danas. Količine iz suplemenata još se ne dodaju vitaminima i mineralima.
      </Hint>
    </Page>
  );
}
