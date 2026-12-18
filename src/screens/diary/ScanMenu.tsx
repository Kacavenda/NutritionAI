import React, { useState } from 'react';
import { Keyboard, View } from 'react-native';
import { DiarySheet } from '../../components/DiarySheet';
import { Row, open, Panel, Hint } from '../../components/JournalUI';
import { Button } from '../../components/ui';

export function ScanMenu({ params }: { params: Record<string, string> }) {
  const [shown, show] = useState(false);
  function start(method: string) {
    show(false);
    open('/scan', { ...params, method });
  }
  return (
    <View>
      <Button
        title="Skeniraj"
        secondary
        compact
        icon="scan-outline"
        onPress={() => {
          Keyboard.dismiss();
          show(true);
        }}
      />
      {shown && (
        <DiarySheet title="Skeniraj" close={() => show(false)}>
          <Panel>
            <Row
              first
              icon="barcode-outline"
              name="Barkod"
              detail="Pronađi proizvod po kodu"
              onPress={() => start('barcode')}
            />
            <Row
              icon="reader-outline"
              name="Deklaracija"
              detail="Prepiši sa slike ili nalepi tekst"
              onPress={() => start('label')}
            />
            <Row
              icon="camera-outline"
              name="Fotografija obroka"
              detail="Interaktivni primer bez čuvanja"
              onPress={() => start('photo')}
            />
          </Panel>
          <Hint>
            Fotografiju deklaracije vidiš samo tokom unosa. Za javnu pretragu koristi se broj barkoda.
          </Hint>
        </DiarySheet>
      )}
    </View>
  );
}
