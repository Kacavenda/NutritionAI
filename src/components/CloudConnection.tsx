import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useAI } from '../ai/AIProvider';
import { getSupabaseClient, supabaseConfigStatus } from '../config/supabase';
import { checkCloud, type CloudStatus } from '../repositories/cloudRepository';
import { useApp } from '../state/AppProvider';
import { useJournalSync } from '../sync/JournalSync';
import type { Item } from '../sync/records';
import { Button, Card, Icon, Label, Notice, styles } from './ui';

const messages: Record<CloudStatus, string> = {
  online: 'Veza sa bazom je potvrđena.',
  auth: 'Pristup bazi je odbijen. Proveri prijavu i podešavanja veze.',
  schema: 'Na serveru nije pronađena očekivana NutritionAI šema.',
  unavailable: 'Baza trenutno nije dostupna. Proveri internet vezu i pokušaj ponovo.',
};
const labels = { food:'Unos', weight:'Merenje', symptom:'Simptom', profile:'Profil', goals:'Ciljevi',
  turn:'Razgovor', memory:'Beleška', insight:'Uvid' };

function describe({ kind,body:b }: Item) {
  if (b.deleted_at || b.removed) return 'Obrisano';
  switch (kind) {
    case 'food': return [b.local_date,b.title,b.quantity,b.unit,b.energy_kcal ?? '?','kcal'].join(' ');
    case 'weight': return [b.local_date,b.weight_kg,'kg',b.period].join(' ');
    case 'goals': return ['kcal','P','UH','M','ml'].map((unit,i) =>
      String([b.energy,b.protein,b.carbs,b.fat,b.fluids][i] ?? '∅') + ' ' + unit).join(' · ');
    case 'profile': return [b.sport,b.preferences,b.target_weight_kg,b.target_date].filter(Boolean).join(' · ') || 'Profil';
    default: return String(b.original_text ?? b.userText ?? b.text ?? '').slice(0,160);
  }
}

export function CloudConnection() {
  const { session } = useAI();
  const { mode } = useApp();
  const sync = useJournalSync();
  const [status,setStatus] = useState<CloudStatus | null>(null);
  const [checking,setChecking] = useState(false);
  const config = supabaseConfigStatus();
  const check = async () => {
    const db = getSupabaseClient();
    if (!db || checking) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),12000);
    setChecking(true);
    try { setStatus(await checkCloud(db,controller.signal,!!session)); }
    finally { clearTimeout(timer); setChecking(false); }
  };
  const conflict = sync.conflict;
  return (
    <Card>
      <View style={styles.row}>
        <Icon name="cloud-outline" />
        <Label style={[styles.title, { flexShrink: 1 }]}>Supabase baza</Label>
      </View>
      {config !== 'ready' ? (
        <Label muted>{config === 'invalid' ? 'Proveri URL i javni ključ projekta.' : 'Supabase još nije podešen.'}</Label>
      ) : sync.state === 'inactive' ? (
        <>
          <Label muted>{!session ? 'Prijavi se za automatsko čuvanje ličnog dnevnika u bazi.' :
            mode === 'demo' ? 'Za sinhronizaciju izaberi Moji podaci. Demo ostaje na uređaju.' : 'Proveravam nalog…'}</Label>
          {status ? <Label accessibilityLiveRegion="polite">{messages[status]}</Label> : null}
          <Button compact secondary icon="cloud-outline" disabled={checking}
            title={checking ? 'Proveravam vezu…' : 'Proveri vezu sa bazom'} onPress={() => void check()} />
        </>
      ) : (
        <>
          <Label style={styles.title}>Automatska sinhronizacija</Label>
          {conflict ? (
            <>
              <Notice>{labels[conflict.device.kind]} · Postoje dve izmene. Izaberi verziju koju želiš da zadržiš.</Notice>
              <Label>Na uređaju · {describe(conflict.device)}</Label>
              <Label>U bazi · {describe(conflict.cloud)}</Label>
              <Button compact title="Zadrži verziju sa uređaja" onPress={() => sync.retry({ ...conflict, keep:'device' })} />
              <Button compact secondary title="Zadrži verziju iz baze" onPress={() => sync.retry({ ...conflict, keep:'cloud' })} />
            </>
          ) : (
            <>
              <Label accessibilityLiveRegion="polite">{
                sync.state === 'denied' ? 'Nalog nema pristup. Proveri prijavu.' :
                sync.state === 'offline' ? 'Sinhronizacija nije potvrđena. Podaci su na uređaju. Pokušaću ponovo.' :
                sync.state === 'saved' && sync.savedAt ? 'Poslednja provera · ' + new Date(sync.savedAt).toLocaleTimeString('sr-Latn-RS') :
                'Usklađujem dnevnik…'
              }</Label>
              <Button compact secondary icon="sync-outline" title="Sinhronizuj sada"
                disabled={sync.state === 'running' || sync.state === 'pending'} onPress={() => sync.retry()} />
            </>
          )}
        </>
      )}
      <Button secondary title={config === 'ready' && !session ? 'Prijavi se' : 'Nalog i AI podešavanja'}
        icon="person-circle-outline" onPress={() => router.push('/ai-settings')} />
      <Label muted style={{ fontSize: 12 }}>
        Prenose se obroci, napici, merenja, simptomi, ciljevi, profil i istorija asistenta.
        Izmene bez interneta šalju se kada aplikacija ponovo bude aktivna i povezana.
      </Label>
    </Card>
  );
}
